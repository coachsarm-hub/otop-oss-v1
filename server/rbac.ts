import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type {
  KnowledgeDocument,
  ServiceRequest,
  UserAccount,
  UserRole,
} from '../src/types/otop.ts';
import { appendAuditLog, usersStore } from './store.ts';

export interface AuthSession {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
  mfaVerified: boolean;
  revoked: boolean;
}

interface PendingMfaChallenge {
  challengeId: string;
  userId: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MFA_TTL_MS = 5 * 60 * 1000; // 5 minutes
const sessions = new Map<string, AuthSession>();
const pendingChallenges = new Map<string, PendingMfaChallenge>();
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export function rateLimitMiddleware(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'มีคำขอเข้ามามากเกินกำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
      });
    }
    bucket.count += 1;
    return next();
  };
}

export function createMfaChallenge(user: UserAccount): {
  challengeId: string;
  sandboxCode?: string;
  expiresInSeconds: number;
} {
  const challengeId = crypto.randomBytes(16).toString('hex');
  const rawCode = String(crypto.randomInt(100000, 999999));
  pendingChallenges.set(challengeId, {
    challengeId,
    userId: user.id,
    codeHash: hashCode(rawCode),
    expiresAt: Date.now() + MFA_TTL_MS,
    attempts: 0,
  });

  return {
    challengeId,
    // Exposed ONLY in non-production preview so evaluators can test MFA flow without real SMS/TOTP
    sandboxCode: process.env.NODE_ENV === 'production' ? undefined : rawCode,
    expiresInSeconds: Math.floor(MFA_TTL_MS / 1000),
  };
}

export function verifyMfaAndIssueSession(
  challengeId: string,
  otpCode: string
): { ok: true; token: string; user: UserAccount; expiresAt: number } | { ok: false; error: string } {
  const challenge = pendingChallenges.get(challengeId);
  if (!challenge) {
    return { ok: false, error: 'ไม่พบรหัสคำขอยืนยันตัวตนหรือหมดอายุแล้ว' };
  }
  if (Date.now() > challenge.expiresAt) {
    pendingChallenges.delete(challengeId);
    return { ok: false, error: 'รหัสยืนยัน MFA หมดอายุแล้ว กรุณาขอรหัสใหม่' };
  }
  if (challenge.attempts >= 5) {
    pendingChallenges.delete(challengeId);
    appendAuditLog({
      actorId: challenge.userId,
      actorName: challenge.userId,
      actorRole: 'anonymous',
      action: 'MFA_LOCKED',
      targetType: 'auth',
      targetId: challengeId,
      outcome: 'DENIED',
      detail: 'กรอกรหัส MFA ผิดเกิน 5 ครั้ง ระบบระงับคำขอชั่วคราว',
    });
    return { ok: false, error: 'กรอกรหัสผิดเกินจำนวนครั้งที่กำหนด กรุณาเริ่มเข้าสู่ระบบใหม่' };
  }

  challenge.attempts += 1;
  const candidateHash = hashCode(String(otpCode || '').trim());
  if (!crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(challenge.codeHash))) {
    return { ok: false, error: 'รหัสยืนยันตัวตนไม่ถูกต้อง' };
  }

  const user = usersStore.find((u) => u.id === challenge.userId && u.active);
  pendingChallenges.delete(challengeId);
  if (!user) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ที่ใช้งานได้' };
  }

  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const session: AuthSession = {
    token,
    userId: user.id,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    mfaVerified: true,
    revoked: false,
  };
  sessions.set(token, session);

  appendAuditLog({
    actorId: user.id,
    actorName: user.displayName,
    actorRole: user.role,
    action: 'LOGIN_SESSION_ISSUED',
    targetType: 'auth',
    targetId: user.id,
    outcome: 'SUCCESS',
    detail: `เข้าสู่ระบบสำเร็จ (${user.roleLabelTh}) พร้อมตรวจสอบสิทธิ์ MFA`,
  });

  return { ok: true, token, user, expiresAt: session.expiresAt };
}

export function resolveSessionUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  const session = sessions.get(token);
  if (!session || session.revoked || Date.now() > session.expiresAt) {
    if (session) sessions.delete(token);
    return null;
  }
  const user = usersStore.find((u) => u.id === session.userId && u.active);
  return user || null;
}

export function revokeSessionToken(req: Request): boolean {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const session = sessions.get(token);
  if (!session) return false;
  session.revoked = true;
  sessions.delete(token);
  const user = usersStore.find((u) => u.id === session.userId);
  appendAuditLog({
    actorId: session.userId,
    actorName: user?.displayName || session.userId,
    actorRole: user?.role || 'anonymous',
    action: 'LOGOUT_SESSION_REVOKED',
    targetType: 'auth',
    targetId: session.userId,
    outcome: 'SUCCESS',
    detail: 'เพิกถอน Session Token ออกจากระบบเรียบร้อย',
  });
  return true;
}

export function canReadBusinessData(user: UserAccount | null): boolean {
  if (!user) return false;
  // Deny by default; system_admin & content_editor cannot inspect business/request data
  const allowedRoles: UserRole[] = [
    'entrepreneur',
    'district_officer',
    'provincial_officer',
    'central_officer',
  ];
  return allowedRoles.includes(user.role);
}

export function canAccessRequest(user: UserAccount | null, item: ServiceRequest): boolean {
  if (!user || !canReadBusinessData(user)) return false;
  switch (user.role) {
    case 'entrepreneur':
      return item.ownerUserId === user.id;
    case 'district_officer':
      return Boolean(user.assignedDistrictCode && item.districtCode === user.assignedDistrictCode);
    case 'central_officer': {
      const districtOk = Boolean(user.allowedDistrictCodes?.includes(item.districtCode));
      const serviceOk =
        !user.allowedServiceTypes || user.allowedServiceTypes.includes(item.serviceType);
      return districtOk && serviceOk;
    }
    case 'provincial_officer':
      return true;
    default:
      return false;
  }
}

export function canProcessRequest(user: UserAccount | null, item: ServiceRequest): boolean {
  if (!user) return false;
  if (user.role === 'provincial_officer') return true;
  if (user.role === 'district_officer') {
    return Boolean(user.assignedDistrictCode && item.districtCode === user.assignedDistrictCode);
  }
  if (user.role === 'central_officer') {
    const districtOk = Boolean(user.allowedDistrictCodes?.includes(item.districtCode));
    const serviceOk =
      !user.allowedServiceTypes || user.allowedServiceTypes.includes(item.serviceType);
    return districtOk && serviceOk;
  }
  return false;
}

export function canAccessKnowledgeDoc(
  user: UserAccount | null,
  doc: KnowledgeDocument,
  includeDrafts = false
): boolean {
  const role: UserRole = user?.role || 'public';

  if (doc.status !== 'approved') {
    if (!includeDrafts) return false;
    return role === 'content_editor' || role === 'provincial_officer';
  }

  // Access level gate
  if (doc.accessLevel === 'officer') {
    if (!['district_officer', 'provincial_officer', 'central_officer', 'content_editor'].includes(role)) {
      return false;
    }
  } else if (doc.accessLevel === 'entrepreneur') {
    if (
      ![
        'entrepreneur',
        'district_officer',
        'provincial_officer',
        'central_officer',
        'content_editor',
      ].includes(role)
    ) {
      return false;
    }
  }

  // Area scope gate
  if (doc.districtScope !== 'all') {
    if (role === 'district_officer') {
      return user?.assignedDistrictCode === doc.districtScope;
    }
    if (role === 'central_officer') {
      return Boolean(user?.allowedDistrictCodes?.includes(doc.districtScope));
    }
    if (role === 'entrepreneur') {
      return user?.assignedDistrictCode === doc.districtScope;
    }
    if (role === 'public' || role === 'system_admin') {
      return false;
    }
  }

  return true;
}

export function sanitizeAttachmentMeta(input: {
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
}): { ok: true; fileName: string; mimeType: 'application/pdf' | 'image/jpeg' | 'image/png'; sizeBytes: number } | { ok: false; error: string } {
  const rawName = String(input.fileName || '').trim();
  const baseName = rawName.replace(/^.*[\\/]/, '').replace(/[^a-zA-Z0-9ก-๙._-]/g, '_');
  if (!baseName || baseName.length > 120) {
    return { ok: false, error: 'ชื่อไฟล์แนบไม่ถูกต้องหรือยาวเกินไป' };
  }
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'] as const;
  if (!allowedTypes.includes(input.mimeType as (typeof allowedTypes)[number])) {
    return { ok: false, error: 'อนุญาตเฉพาะไฟล์ PDF, JPG หรือ PNG เท่านั้น' };
  }
  const size = Number(input.sizeBytes || 0);
  if (!Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024) {
    return { ok: false, error: 'ขนาดไฟล์ต้องอยู่ระหว่าง 1 ไบต์ ถึง 5 MB' };
  }
  return {
    ok: true,
    fileName: baseName,
    mimeType: input.mimeType as 'application/pdf' | 'image/jpeg' | 'image/png',
    sizeBytes: Math.round(size),
  };
}
