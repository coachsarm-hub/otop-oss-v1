import { useEffect, useState } from 'react';
import { ShieldCheck, LogOut, X, KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import type { UserAccount } from '../types/otop';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  token: string | null;
  onAuthenticated: (token: string, user: UserAccount) => void;
  onLogout: () => void;
}

export function AuthModal({
  open,
  onClose,
  currentUser,
  token,
  onAuthenticated,
  onLogout,
}: AuthModalProps) {
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [challenge, setChallenge] = useState<{
    challengeId: string;
    displayName: string;
    roleLabelTh: string;
    mfaRequired: boolean;
    sandboxCode?: string;
  } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setChallenge(null);
    setOtpInput('');
    setLoadingAccounts(true);
    api
      .getSandboxAccounts()
      .then((res) => {
        setAccounts(res.accounts);
        if (res.accounts.length > 0 && !selectedId) {
          setSelectedId(res.accounts[0].id);
        }
      })
      .catch((err: unknown) => {
        setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดบัญชีตัวอย่างได้');
      })
      .finally(() => setLoadingAccounts(false));
  }, [open]);

  if (!open) return null;

  const handleStartChallenge = async () => {
    if (!selectedId) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await api.createChallenge(selectedId);
      setChallenge({
        challengeId: res.challengeId,
        displayName: res.displayName,
        roleLabelTh: res.roleLabelTh,
        mfaRequired: res.mfaRequired,
        sandboxCode: res.sandboxCode,
      });
      if (res.sandboxCode) {
        setOtpInput(res.sandboxCode);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถสร้างคำขอยืนยันตัวตนได้');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await api.verifyChallenge(challenge.challengeId, otpInput);
      onAuthenticated(res.token, res.user);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'การยืนยันตัวตนไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    try {
      await api.logout(token);
    } catch {
      // Clear local state regardless
    } finally {
      onLogout();
      setSubmitting(false);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B2A4A]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-xl bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFD3C3] bg-[#FAF6EE]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#882020]" />
            <h2 id="auth-modal-title" className="font-display text-lg font-semibold text-[#1B2A4A]">
              ยืนยันตัวตนและจัดการสิทธิ์การใช้งาน
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างยืนยันตัวตน"
            className="p-1.5 rounded-lg text-[#3D4A61] hover:bg-[#F2EADF]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="p-3.5 rounded-lg bg-[#FAF6EE] border border-[#DFD3C3] text-xs text-[#3D4A61] leading-relaxed">
            <strong>หมายเหตุด้านความปลอดภัย:</strong> บัญชีด้านล่างเป็นข้อมูลตัวอย่างเพื่อทดสอบระบบ
            RBAC และขอบเขตพื้นที่ฝั่งเซิร์ฟเวอร์เท่านั้น ไม่ใช้รหัสผ่านเก่าจากไฟล์ต้นทาง
            และเก็บ Session Token ในหน่วยความจำชั่วคราว (ไม่บันทึกใน localStorage)
            เมื่อขึ้นระบบจริงให้เชื่อม ThaiD / SSO ของหน่วยงานและ MFA ระดับเจ้าหน้าที่
          </div>

          {currentUser && (
            <div className="p-4 rounded-lg border border-[#DFD3C3] bg-[#FFFDF9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#646D7A]">สถานะปัจจุบัน (ตรวจสอบสิทธิ์ฝั่งเซิร์ฟเวอร์แล้ว)</p>
                <p className="font-semibold text-[#1B2A4A] mt-0.5">{currentUser.displayName}</p>
                <p className="text-xs text-[#3D4A61] mt-0.5">
                  บทบาท: {currentUser.roleLabelTh}
                  {currentUser.assignedDistrictCode
                    ? ` · เขตอำเภอรหัส ${currentUser.assignedDistrictCode}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSignOut}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#882020] text-[#882020] hover:bg-[#882020]/5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                ออกจากระบบ
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#882020]/10 border border-[#882020]/30 text-sm text-[#882020]"
            >
              {errorMsg}
            </div>
          )}

          {!challenge ? (
            <div className="space-y-4">
              <label className="block text-sm font-semibold text-[#1B2A4A]">
                เลือกบัญชีตัวอย่างเพื่อทดสอบสิทธิ์ตามบทบาทและพื้นที่
              </label>
              {loadingAccounts ? (
                <p className="text-sm text-[#646D7A]">กำลังโหลดรายการบัญชี...</p>
              ) : (
                <div className="space-y-2">
                  {accounts.map((acc) => (
                    <label
                      key={acc.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        selectedId === acc.id
                          ? 'border-[#B84A24] bg-[#FAF6EE]'
                          : 'border-[#DFD3C3] hover:bg-[#FAF6EE]/60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="sandbox-account"
                        value={acc.id}
                        checked={selectedId === acc.id}
                        onChange={() => setSelectedId(acc.id)}
                        className="mt-1 accent-[#B84A24]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#1B2A4A]">
                          {acc.roleLabelTh}
                        </div>
                        <div className="text-xs text-[#3D4A61] mt-0.5">{acc.displayName}</div>
                        <div className="text-xs text-[#646D7A] mt-0.5">
                          {acc.mfaRequired ? 'ต้องยืนยัน MFA' : 'ยืนยัน OTP แบบจำลอง'}
                          {acc.assignedDistrictCode
                            ? ` · พื้นที่อำเภอ ${acc.assignedDistrictCode}`
                            : acc.allowedDistrictCodes
                              ? ` · ขอบเขต ${acc.allowedDistrictCodes.length} อำเภอ`
                              : ' · ไม่มีสิทธิ์อ่านข้อมูลธุรกิจผู้ประกอบการ'}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-[#DFD3C3] text-sm font-medium text-[#3D4A61] hover:bg-[#F2EADF]"
                >
                  ใช้งานแบบบุคคลทั่วไป
                </button>
                <button
                  type="button"
                  disabled={!selectedId || submitting}
                  onClick={handleStartChallenge}
                  className="px-5 py-2 rounded-lg bg-[#B84A24] hover:bg-[#9C3D1C] text-[#FFFDF9] text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'กำลังสร้างรหัสยืนยัน...' : 'ขอรหัสยืนยันเข้าสู่ระบบ'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="p-4 rounded-lg bg-[#FAF6EE] border border-[#DFD3C3] space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1B2A4A]">
                  <KeyRound className="w-4 h-4 text-[#B84A24]" />
                  <span>ยืนยันรหัสผ่านครั้งเดียว (MFA Challenge)</span>
                </div>
                <p className="text-xs text-[#3D4A61]">
                  บัญชี: {challenge.displayName} ({challenge.roleLabelTh})
                </p>
                {challenge.sandboxCode && (
                  <p className="text-xs font-mono text-[#882020] pt-1">
                    รหัสจำลองสำหรับโหมดพัฒนา: <strong>{challenge.sandboxCode}</strong>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="otp-input" className="block text-sm font-medium text-[#1B2A4A] mb-1.5">
                  กรอกรหัสยืนยัน 6 หลัก
                </label>
                <input
                  id="otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DFD3C3] bg-[#FFFDF9] font-mono text-base tracking-widest text-[#1B2A4A]"
                />
              </div>

              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={() => setChallenge(null)}
                  className="text-sm text-[#3D4A61] hover:text-[#1B2A4A] underline"
                >
                  เปลี่ยนบัญชี
                </button>
                <button
                  type="submit"
                  disabled={submitting || otpInput.trim().length < 6}
                  className="px-5 py-2 rounded-lg bg-[#1B2A4A] hover:bg-[#263B66] text-[#FFFDF9] text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'กำลังตรวจสอบ...' : 'ยืนยันเข้าสู่ระบบ'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
