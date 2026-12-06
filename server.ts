import 'dotenv/config';
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import {
  KALASIN_DISTRICTS,
  ROLE_LABELS,
  SERVICE_CATALOG,
  STATUS_TRANSITIONS,
  appendAuditLog,
  auditLogsStore,
  enterprisesStore,
  generateStagingDryRunReport,
  knowledgeStore,
  requestsStore,
  usersStore,
} from './server/store.ts';
import {
  canAccessKnowledgeDoc,
  canAccessRequest,
  canProcessRequest,
  canReadBusinessData,
  createMfaChallenge,
  rateLimitMiddleware,
  resolveSessionUser,
  revokeSessionToken,
  sanitizeAttachmentMeta,
  verifyMfaAndIssueSession,
} from './server/rbac.ts';
import { queryApprovedKnowledgeRag } from './server/rag.ts';
import type {
  KnowledgeAccessLevel,
  RequestStatus,
  ServiceRequest,
  ServiceType,
  UserRole,
} from './src/types/otop.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (preserving iframe embedding compatibility for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public metadata & reference catalog (no PII)
  app.get('/api/meta', (_req, res) => {
    res.json({
      province: 'กาฬสินธุ์',
      districts: KALASIN_DISTRICTS,
      services: SERVICE_CATALOG,
      roles: ROLE_LABELS,
      officialContactNotice: {
        officeName: 'สำนักงานพัฒนาชุมชนจังหวัดกาฬสินธุ์ (OTOP One Stop Service)',
        addressStatus: 'รอยืนยันที่ตั้งจุดบริการทางการ',
        phoneStatus: 'รอยืนยันหมายเลขโทรศัพท์ทางการ',
        emailStatus: 'รอยืนยันอีเมลหน่วยงานทางการ',
        officeHoursStatus: 'รอยืนยันเวลาทำการและเกณฑ์ SLA',
      },
      ohkShopBoundaryNotice: {
        separated: true,
        status: 'รอยืนยันการเชื่อมต่อ API ของ OHK Shop',
        description:
          'บริการให้คำปรึกษา OTOP One Stop Service แยกออกจากระบบร้านค้า OHK Shop อย่างชัดเจน การเชื่อมสถานะสินค้า คำสั่งซื้อ หรือการชำระเงินจะแสดงผลเมื่อมีการเชื่อมต่อที่ได้รับอนุญาตและตรวจสอบได้เท่านั้น',
      },
      environmentBanner:
        'ระบบต้นแบบเพื่อการพัฒนา (ข้อมูลตัวอย่างทั้งหมด — ห้ามใช้ข้อมูลส่วนบุคคลจริง)',
    });
  });

  // Dev sandbox accounts directory (non-production only, zero passwords)
  app.get('/api/auth/sandbox-accounts', (_req, res) => {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'ปิดใช้งานบัญชีทดสอบในโหมด Production' });
    }
    res.json({
      accounts: usersStore.map((u) => ({
        id: u.id,
        displayName: u.displayName,
        role: u.role,
        roleLabelTh: u.roleLabelTh,
        assignedDistrictCode: u.assignedDistrictCode,
        allowedDistrictCodes: u.allowedDistrictCodes,
        mfaRequired: u.mfaRequired,
        active: u.active,
      })),
    });
  });

  app.post('/api/auth/challenge', rateLimitMiddleware(25, 60_000), (req, res) => {
    const accountId = String(req.body?.accountId || '').trim();
    const user = usersStore.find((u) => u.id === accountId && u.active);
    if (!user) {
      return res.status(404).json({ error: 'ไม่พบบัญชีที่เลือกหรือบัญชีถูกระงับการใช้งาน' });
    }
    const challenge = createMfaChallenge(user);
    return res.json({
      challengeId: challenge.challengeId,
      accountId: user.id,
      displayName: user.displayName,
      roleLabelTh: user.roleLabelTh,
      mfaRequired: user.mfaRequired,
      expiresInSeconds: challenge.expiresInSeconds,
      sandboxCode: challenge.sandboxCode,
    });
  });

  app.post('/api/auth/verify', rateLimitMiddleware(25, 60_000), (req, res) => {
    const challengeId = String(req.body?.challengeId || '').trim();
    const otpCode = String(req.body?.otpCode || '').trim();
    const result = verifyMfaAndIssueSession(challengeId, otpCode);
    if (!result.ok) {
      return res.status(401).json({ error: result.error });
    }
    return res.json({
      token: result.token,
      expiresAt: result.expiresAt,
      user: result.user,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user) {
      return res.json({ user: null, role: 'public' as UserRole });
    }
    return res.json({ user, role: user.role });
  });

  app.post('/api/auth/logout', (req, res) => {
    const revoked = revokeSessionToken(req);
    return res.json({ ok: true, revoked });
  });

  // Public tracking summary (strictly masked: zero PII, zero internal notes)
  app.get('/api/public/track', rateLimitMiddleware(40, 60_000), (req, res) => {
    const code = String(req.query.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ error: 'กรุณาระบุเลขที่คำขอ (เช่น KSN-2569-0001)' });
    }
    const found = requestsStore.find((r) => r.trackingCode.toUpperCase() === code);
    if (!found) {
      return res.status(404).json({ error: 'ไม่พบคำขอตามรหัสอ้างอิงที่ระบุ' });
    }
    return res.json({
      trackingCode: found.trackingCode,
      serviceType: found.serviceType,
      serviceTitleTh: found.serviceTitleTh,
      districtNameTh: found.districtNameTh,
      status: found.status,
      slaLabel: found.slaLabel,
      updatedAt: found.updatedAt,
      isSampleData: found.isSampleData,
      maskedTimeline: found.history.map((h) => ({
        id: h.id,
        toStatus: h.toStatus,
        timestamp: h.timestamp,
      })),
      privacyNotice:
        'การค้นหาแบบสาธารณะแสดงเฉพาะสถานะและไทม์ไลน์โดยย่อ หากต้องการดูรายละเอียดคำขอ เอกสารแนบ หรือตอบข้อซักถาม กรุณาเข้าสู่ระบบด้วยบัญชีผู้ประกอบการเจ้าของคำขอ',
    });
  });

  // Entrepreneur linked enterprises (deny-by-default)
  app.get('/api/enterprises/mine', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || user.role !== 'entrepreneur') {
      return res.status(403).json({
        error: 'เฉพาะผู้ประกอบการที่ยืนยันตัวตนแล้วเท่านั้นจึงจะเข้าถึงข้อมูลกิจการของตนได้',
      });
    }
    const list = enterprisesStore.filter((e) => e.ownerUserId === user.id);
    return res.json({ enterprises: list });
  });

  // Service Requests (Server-side RBAC + Area Scoping)
  app.get('/api/requests', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนเข้าถึงรายการคำขอ' });
    }
    if (!canReadBusinessData(user)) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DENIED_BUSINESS_DATA_READ',
        targetType: 'security',
        targetId: '/api/requests',
        outcome: 'DENIED',
        detail: `บทบาท ${user.roleLabelTh} ไม่มีสิทธิ์เข้าถึงข้อมูลคำขอและข้อมูลธุรกิจโดยอัตโนมัติ`,
      });
      return res.status(403).json({
        error: `บทบาท "${user.roleLabelTh}" ไม่มีสิทธิ์อ่านข้อมูลคำขอธุรกิจของผู้ประกอบการตามหลักสิทธิ์เท่าที่จำเป็น`,
      });
    }

    const districtFilter = String(req.query.districtCode || '').trim();
    const statusFilter = String(req.query.status || '').trim();
    const serviceFilter = String(req.query.serviceType || '').trim();

    const scoped = requestsStore
      .filter((item) => canAccessRequest(user, item))
      .filter((item) => (!districtFilter || districtFilter === 'all' ? true : item.districtCode === districtFilter))
      .filter((item) => (!statusFilter || statusFilter === 'all' ? true : item.status === statusFilter))
      .filter((item) => (!serviceFilter || serviceFilter === 'all' ? true : item.serviceType === serviceFilter));

    return res.json({ requests: scoped });
  });

  app.post('/api/requests', rateLimitMiddleware(20, 60_000), (req, res) => {
    const user = resolveSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบผู้ประกอบการก่อนยื่นคำขอ' });
    }
    if (user.role !== 'entrepreneur') {
      return res.status(403).json({ error: 'เฉพาะบัญชีผู้ประกอบการเท่านั้นที่สามารถยื่นคำขอรับบริการได้' });
    }

    const serviceType = req.body?.serviceType as ServiceType;
    if (!serviceType || !SERVICE_CATALOG[serviceType]) {
      return res.status(400).json({ error: 'ประเภทบริการไม่ถูกต้อง' });
    }

    const enterpriseId = String(req.body?.enterpriseId || '').trim();
    const enterprise = enterprisesStore.find(
      (e) => e.id === enterpriseId && e.ownerUserId === user.id && e.verified
    );
    if (!enterprise) {
      return res.status(403).json({ error: 'ไม่พบกิจการที่ยืนยันและผูกกับบัญชีของท่าน' });
    }

    const districtCode = String(req.body?.districtCode || enterprise.districtCode).trim();
    const district = KALASIN_DISTRICTS.find((d) => d.code === districtCode);
    if (!district) {
      return res.status(400).json({ error: 'รหัสอำเภอไม่อยู่ใน 18 อำเภอของจังหวัดกาฬสินธุ์' });
    }

    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    if (title.length < 5 || title.length > 160) {
      return res.status(400).json({ error: 'หัวข้อคำขอต้องมีความยาวระหว่าง 5 ถึง 160 ตัวอักษร' });
    }
    if (description.length < 10 || description.length > 2000) {
      return res.status(400).json({ error: 'รายละเอียดคำขอต้องมีความยาวระหว่าง 10 ถึง 2,000 ตัวอักษร' });
    }

    const asDraft = Boolean(req.body?.asDraft);
    const initialStatus: RequestStatus = asDraft ? 'ฉบับร่าง' : 'ส่งคำขอแล้ว';

    const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments.slice(0, 5) : [];
    const validatedAttachments = [];
    for (const att of rawAttachments) {
      const check = sanitizeAttachmentMeta(att);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      validatedAttachments.push({
        id: `att-${crypto.randomBytes(4).toString('hex')}`,
        fileName: check.fileName,
        mimeType: check.mimeType,
        sizeBytes: check.sizeBytes,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user.id,
        scanStatus: 'validated_metadata' as const,
      });
    }

    const formPayloadInput =
      req.body?.formPayload && typeof req.body.formPayload === 'object' ? req.body.formPayload : {};
    const sanitizedPayload: Record<string, string> = {};
    for (const [k, v] of Object.entries(formPayloadInput).slice(0, 12)) {
      sanitizedPayload[String(k).slice(0, 50)] = String(v ?? '').slice(0, 500);
    }

    const seqNum = String(requestsStore.length + 1).padStart(4, '0');
    const nowIso = new Date().toISOString();
    const newReq: ServiceRequest = {
      id: `req-${crypto.randomBytes(4).toString('hex')}`,
      trackingCode: `KSN-2569-${seqNum}`,
      serviceType,
      serviceTitleTh: SERVICE_CATALOG[serviceType].titleTh,
      title,
      description,
      districtCode: district.code,
      districtNameTh: district.nameTh,
      enterpriseId: enterprise.id,
      enterpriseNameTh: enterprise.nameTh,
      ownerUserId: user.id,
      status: initialStatus,
      slaLabel: 'รอยืนยันเกณฑ์ SLA จากจังหวัด',
      formPayload: sanitizedPayload,
      attachments: validatedAttachments,
      history: [
        {
          id: `hist-${crypto.randomBytes(4).toString('hex')}`,
          fromStatus: null,
          toStatus: initialStatus,
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          reason: asDraft ? 'บันทึกฉบับร่างคำขอรับบริการ' : 'ยื่นคำขอรับบริการเข้าสู่ระบบ',
          timestamp: nowIso,
        },
      ],
      comments: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      isSampleData: true,
    };

    requestsStore.unshift(newReq);
    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: asDraft ? 'CREATE_REQUEST_DRAFT' : 'SUBMIT_REQUEST',
      targetType: 'request',
      targetId: newReq.trackingCode,
      outcome: 'SUCCESS',
      detail: `${newReq.serviceTitleTh} · อ.${newReq.districtNameTh}`,
    });

    return res.status(201).json({ request: newReq });
  });

  app.post('/api/requests/:id/transition', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' });
    }
    const target = requestsStore.find((r) => r.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
    }

    const toStatus = req.body?.toStatus as RequestStatus;
    const reason = String(req.body?.reason || '').trim();
    const assignOfficerId = String(req.body?.assignOfficerId || '').trim();

    const allowedNext = STATUS_TRANSITIONS[target.status] || [];
    if (!allowedNext.includes(toStatus)) {
      return res.status(400).json({
        error: `ไม่สามารถเปลี่ยนสถานะจาก "${target.status}" เป็น "${toStatus}" ได้ตามขั้นตอนที่กำหนด`,
      });
    }

    // Entrepreneur may only submit own draft or respond to รอข้อมูลเพิ่มเติม -> รอตรวจสอบ
    if (user.role === 'entrepreneur') {
      if (target.ownerUserId !== user.id) {
        return res.status(403).json({ error: 'ไม่มีสิทธิ์แก้ไขคำขอของผู้ประกอบการรายอื่น' });
      }
      const entAllowed =
        (target.status === 'ฉบับร่าง' && toStatus === 'ส่งคำขอแล้ว') ||
        (target.status === 'รอข้อมูลเพิ่มเติม' && toStatus === 'รอตรวจสอบ');
      if (!entAllowed) {
        return res.status(403).json({ error: 'ผู้ประกอบการไม่มีสิทธิ์เปลี่ยนสถานะนี้' });
      }
    } else if (!canProcessRequest(user, target)) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DENIED_REQUEST_TRANSITION',
        targetType: 'request',
        targetId: target.trackingCode,
        outcome: 'DENIED',
        detail: `พยายามเปลี่ยนสถานะคำขอข้ามเขตพื้นที่หรือไม่มีสิทธิ์ (${user.roleLabelTh})`,
      });
      return res.status(403).json({
        error: 'ไม่มีสิทธิ์ดำเนินการคำขอในพื้นที่หรือประเภทบริการนี้',
      });
    }

    if (
      ['รอข้อมูลเพิ่มเติม', 'ไม่รับคำขอ', 'ปิดคำขอ', 'มอบหมายแล้ว'].includes(toStatus) &&
      reason.length < 4
    ) {
      return res.status(400).json({ error: 'กรุณาระบุเหตุผลประกอบการเปลี่ยนสถานะอย่างน้อย 4 ตัวอักษร' });
    }

    if (toStatus === 'มอบหมายแล้ว') {
      const officer = usersStore.find(
        (u) =>
          u.id === (assignOfficerId || user.id) &&
          ['district_officer', 'provincial_officer', 'central_officer'].includes(u.role)
      );
      if (!officer) {
        return res.status(400).json({ error: 'ไม่พบเจ้าหน้าที่ผู้รับมอบหมายที่ถูกต้อง' });
      }
      if (
        officer.role === 'district_officer' &&
        officer.assignedDistrictCode !== target.districtCode
      ) {
        return res.status(400).json({
          error: 'ไม่สามารถมอบหมายเจ้าหน้าที่อำเภอที่ไม่ตรงกับอำเภอของคำขอได้',
        });
      }
      target.assignedOfficerId = officer.id;
      target.assignedOfficerName = officer.displayName;
    }

    const fromStatus = target.status;
    target.status = toStatus;
    target.updatedAt = new Date().toISOString();
    target.history.push({
      id: `hist-${crypto.randomBytes(4).toString('hex')}`,
      fromStatus,
      toStatus,
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      reason: reason || `เปลี่ยนสถานะเป็น ${toStatus}`,
      timestamp: target.updatedAt,
    });

    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'REQUEST_STATUS_TRANSITION',
      targetType: 'request',
      targetId: target.trackingCode,
      outcome: 'SUCCESS',
      detail: `${fromStatus} -> ${toStatus}${reason ? ` (${reason})` : ''}`,
    });

    return res.json({ request: target });
  });

  app.post('/api/requests/:id/comments', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
    const target = requestsStore.find((r) => r.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'ไม่พบคำขอ' });
    if (!canAccessRequest(user, target)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์แสดงความคิดเห็นในคำขอนี้' });
    }
    const message = String(req.body?.message || '').trim();
    if (message.length < 2 || message.length > 1000) {
      return res.status(400).json({ error: 'ข้อความต้องมีความยาว 2 ถึง 1,000 ตัวอักษร' });
    }
    const internalOnly =
      user.role !== 'entrepreneur' && Boolean(req.body?.internalOnly);

    const createdAt = new Date().toISOString();
    target.comments.push({
      id: `cmt-${crypto.randomBytes(4).toString('hex')}`,
      authorId: user.id,
      authorName: user.displayName,
      authorRole: user.role,
      message,
      internalOnly,
      createdAt,
    });
    target.updatedAt = createdAt;

    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'REQUEST_COMMENT_ADDED',
      targetType: 'request',
      targetId: target.trackingCode,
      outcome: 'SUCCESS',
      detail: internalOnly ? 'บันทึกหมายเหตุภายในเจ้าหน้าที่' : 'ส่งข้อความตอบกลับคำขอ',
    });

    return res.json({ request: target });
  });

  app.post('/api/requests/:id/evaluate', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || user.role !== 'entrepreneur') {
      return res.status(403).json({ error: 'เฉพาะผู้ประกอบการเจ้าของคำขอเท่านั้นที่ประเมินได้' });
    }
    const target = requestsStore.find((r) => r.id === req.params.id);
    if (!target || target.ownerUserId !== user.id) {
      return res.status(403).json({ error: 'ไม่พบคำขอหรือไม่มีสิทธิ์ประเมินคำขอนี้' });
    }
    if (!['เสร็จสิ้น', 'ปิดคำขอ'].includes(target.status)) {
      return res.status(400).json({ error: 'ประเมินได้เมื่อคำขออยู่ในสถานะเสร็จสิ้นหรือปิดคำขอเท่านั้น' });
    }
    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'คะแนนความพึงพอใจต้องอยู่ระหว่าง 1 ถึง 5' });
    }
    target.evaluation = {
      rating,
      comment: String(req.body?.comment || '').trim().slice(0, 500),
      submittedAt: new Date().toISOString(),
    };
    target.updatedAt = target.evaluation.submittedAt;
    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'REQUEST_EVALUATION_SUBMITTED',
      targetType: 'request',
      targetId: target.trackingCode,
      outcome: 'SUCCESS',
      detail: `ประเมินความพึงพอใจ ${rating}/5`,
    });
    return res.json({ request: target });
  });

  // Knowledge Base (Role & Area Scoped + Draft/Approve Separation)
  app.get('/api/knowledge', (req, res) => {
    const user = resolveSessionUser(req);
    const includeDrafts = req.query.includeDrafts === 'true';
    const serviceFilter = String(req.query.serviceType || 'all');
    const q = String(req.query.q || '').trim().toLowerCase();

    const docs = knowledgeStore.filter((doc) => {
      if (!canAccessKnowledgeDoc(user, doc, includeDrafts)) return false;
      if (serviceFilter !== 'all' && doc.serviceType !== serviceFilter) return false;
      if (
        q &&
        !doc.title.toLowerCase().includes(q) &&
        !doc.summary.toLowerCase().includes(q) &&
        !doc.content.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return res.json({ documents: docs });
  });

  app.post('/api/knowledge', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || !['content_editor', 'provincial_officer'].includes(user.role)) {
      return res.status(403).json({ error: 'เฉพาะผู้ดูแลเนื้อหาหรือเจ้าหน้าที่จังหวัดเท่านั้นที่สร้างเนื้อหาได้' });
    }
    const title = String(req.body?.title || '').trim();
    const summary = String(req.body?.summary || '').trim();
    const content = String(req.body?.content || '').trim();
    const sourceName = String(req.body?.sourceName || '').trim();
    const effectiveDate = String(req.body?.effectiveDate || '2569-12-05').trim();
    const serviceType = req.body?.serviceType as ServiceType;
    const accessLevel = (req.body?.accessLevel || 'public') as KnowledgeAccessLevel;
    const districtScope = String(req.body?.districtScope || 'all').trim();

    if (!title || !summary || !content || !sourceName || !SERVICE_CATALOG[serviceType]) {
      return res.status(400).json({ error: 'กรุณากรอกข้อมูลเอกสารความรู้และแหล่งอ้างอิงให้ครบถ้วน' });
    }

    const nowIso = new Date().toISOString();
    const created = {
      id: `doc-${crypto.randomBytes(3).toString('hex')}`,
      title,
      serviceType,
      districtScope,
      sourceName,
      effectiveDate,
      accessLevel,
      // Always created as pending_approval or draft — never auto-approved!
      status: req.body?.submitForApproval ? ('pending_approval' as const) : ('draft' as const),
      summary,
      content,
      authorId: user.id,
      authorName: user.displayName,
      updatedAt: nowIso,
      isSampleData: true,
    };
    knowledgeStore.unshift(created);
    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'CREATE_KNOWLEDGE_DRAFT',
      targetType: 'knowledge',
      targetId: created.id,
      outcome: 'SUCCESS',
      detail: `สร้างเอกสารฉบับร่าง (${created.status}): ${created.title}`,
    });

    return res.status(201).json({ document: created });
  });

  app.patch('/api/knowledge/:id', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || !['content_editor', 'provincial_officer'].includes(user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์แก้ไขเอกสารความรู้' });
    }
    const doc = knowledgeStore.find((d) => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสาร' });

    if (req.body?.status === 'approved' && user.role === 'content_editor') {
      appendAuditLog({
        actorId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DENIED_SELF_APPROVAL',
        targetType: 'knowledge',
        targetId: doc.id,
        outcome: 'DENIED',
        detail: 'ผู้ดูแลเนื้อหาพยายามอนุมัติเผยแพร่เนื้อหาด้วยตนเอง (ถูกปฏิเสธตามนโยบายแยกหน้าที่)',
      });
      return res.status(403).json({
        error: 'ผู้ดูแลเนื้อหาไม่มีสิทธิ์อนุมัติเผยแพร่ด้วยตนเอง ต้องส่งให้เจ้าหน้าที่จังหวัดตรวจสอบและอนุมัติ',
      });
    }

    if (req.body?.title) doc.title = String(req.body.title).trim();
    if (req.body?.summary) doc.summary = String(req.body.summary).trim();
    if (req.body?.content) doc.content = String(req.body.content).trim();
    if (req.body?.submitForApproval) doc.status = 'pending_approval';
    doc.updatedAt = new Date().toISOString();

    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'UPDATE_KNOWLEDGE_DRAFT',
      targetType: 'knowledge',
      targetId: doc.id,
      outcome: 'SUCCESS',
      detail: `ปรับปรุงเอกสาร (${doc.status})`,
    });

    return res.json({ document: doc });
  });

  app.post('/api/knowledge/:id/approve', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || user.role !== 'provincial_officer') {
      if (user) {
        appendAuditLog({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'DENIED_KNOWLEDGE_APPROVAL',
          targetType: 'knowledge',
          targetId: req.params.id,
          outcome: 'DENIED',
          detail: `บทบาท ${user.roleLabelTh} ไม่มีสิทธิ์อนุมัติเผยแพร่ความรู้`,
        });
      }
      return res.status(403).json({
        error: 'เฉพาะเจ้าหน้าที่จังหวัดผู้อนุมัติเท่านั้นที่สามารถเผยแพร่เอกสารเข้าสู่คลัง RAG ได้',
      });
    }

    const doc = knowledgeStore.find((d) => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสาร' });

    doc.status = 'approved';
    doc.approvedById = user.id;
    doc.approvedByName = user.displayName;
    doc.approvedAt = new Date().toISOString();
    doc.updatedAt = doc.approvedAt;

    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'APPROVE_KNOWLEDGE_DOC',
      targetType: 'knowledge',
      targetId: doc.id,
      outcome: 'SUCCESS',
      detail: `อนุมัติเผยแพร่เอกสาร: ${doc.title}`,
    });

    return res.json({ document: doc });
  });

  // Grounded RAG endpoint powered by Gemini 4 Hydrogen (server-side only)
  app.post('/api/rag/query', rateLimitMiddleware(15, 60_000), async (req, res) => {
    const user = resolveSessionUser(req);
    const question = String(req.body?.question || '').trim();
    const serviceType = (req.body?.serviceType || 'all') as ServiceType | 'all';

    if (question.length < 3) {
      return res.status(400).json({ error: 'กรุณาพิมพ์คำถามอย่างน้อย 3 ตัวอักษร' });
    }

    try {
      const result = await queryApprovedKnowledgeRag({ question, serviceType, user });
      return res.json(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'MISSING_GEMINI_API_KEY') {
        return res.status(503).json({
          error:
            'ยังไม่ได้ตั้งค่า GEMINI_API_KEY สำหรับผู้ช่วยตอบคำถาม AI ใน Settings > Secrets ท่านยังสามารถค้นหาและอ่านเอกสารที่ผ่านการอนุมัติได้ตามปกติในรายการเอกสารด้านล่าง',
        });
      }
      console.error('[RAG Error]', msg);
      return res.status(500).json({
        error: 'ไม่สามารถประมวลผลคำถามผ่านบริการ AI ได้ในขณะนี้ กรุณาตรวจสอบคีย์หรือใช้งานการค้นหาเอกสารโดยตรง',
      });
    }
  });

  // Admin & Audit Routes (No automatic access to entrepreneur business requests!)
  app.get('/api/admin/users', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || !['system_admin', 'provincial_officer'].includes(user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงรายชื่อบัญชีผู้ใช้' });
    }
    return res.json({ users: usersStore });
  });

  app.patch('/api/admin/users/:id/scope', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || user.role !== 'system_admin') {
      return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่ปรับปรุงสิทธิ์บัญชีได้' });
    }
    const target = usersStore.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });

    if (typeof req.body?.active === 'boolean') {
      target.active = req.body.active;
    }
    if (req.body?.assignedDistrictCode) {
      const district = KALASIN_DISTRICTS.find((d) => d.code === req.body.assignedDistrictCode);
      if (!district) return res.status(400).json({ error: 'รหัสอำเภอไม่ถูกต้อง' });
      target.assignedDistrictCode = district.code;
      target.allowedDistrictCodes = [district.code];
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'UPDATE_USER_SCOPE',
      targetType: 'user_role',
      targetId: target.id,
      outcome: 'SUCCESS',
      detail: `ปรับปรุงสิทธิ์/สถานะบัญชี ${target.displayName} (active=${target.active}, district=${target.assignedDistrictCode || '-'})`,
    });

    return res.json({ user: target });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || !['system_admin', 'provincial_officer'].includes(user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงบันทึก Audit Log' });
    }
    return res.json({ logs: auditLogsStore });
  });

  app.post('/api/admin/staging-dry-run', (req, res) => {
    const user = resolveSessionUser(req);
    if (!user || !['system_admin', 'provincial_officer'].includes(user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์รันการตรวจสอบ Staging Import' });
    }
    const report = generateStagingDryRunReport();
    appendAuditLog({
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'STAGING_IMPORT_DRY_RUN',
      targetType: 'staging_import',
      targetId: 'snapshot-2569-12-03',
      outcome: 'SUCCESS',
      detail: `รัน dry-run ${report.totalRowsScanned} รายการ (พบต้องตรวจทาน ${report.flaggedDuplicateCandidates + report.flaggedInvalidDistrict + report.flaggedAbnormalDate} รายการ, autoMerged=0)`,
    });
    return res.json({ report });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OTOP One Stop Service Kalasin running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
