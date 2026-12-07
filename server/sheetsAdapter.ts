import type { ServiceLogEntry } from '../src/types/otop.ts';
import {
  KALASIN_DISTRICTS,
  auditLogsStore,
  enterprisesStore,
  knowledgeStore,
  otopProductsStore,
  usersStore,
} from './store.ts';

export const serviceLogsStore: ServiceLogEntry[] = [
  {
    id: 'LOG-2569-001',
    createdAt: '2026-12-06T09:15:00+07:00',
    applicantType: 'entrepreneur',
    otopCode: 'SAMPLE-4610-001',
    contactNameMasked: 'ผู้ประกอบการ ก*** (ตัวอย่าง)',
    phoneMasked: '080-xxx-0001',
    districtCode: '4610',
    districtNameTh: 'คำม่วง',
    serviceCategory: 'knowledge_product',
    serviceTitleTh: 'องค์ความรู้และพัฒนาผลิตภัณฑ์',
    chatSummary: 'สอบถามแนวทางการออกแบบบรรจุภัณฑ์ของขวัญสำหรับผ้าไหมแพรวาและการเล่าเรื่องภูมิปัญญา',
    messageCount: 4,
    pdpaConsentAt: '2026-12-06T09:10:00+07:00',
    sheetSyncStatus: 'synced_local_mirror',
  },
  {
    id: 'LOG-2569-002',
    createdAt: '2026-12-06T10:30:00+07:00',
    applicantType: 'citizen',
    contactNameMasked: 'ประชาชน ข*** (ตัวอย่าง)',
    phoneMasked: '081-xxx-2233',
    districtCode: '4601',
    districtNameTh: 'เมืองกาฬสินธุ์',
    serviceCategory: 'standards_certification',
    serviceTitleTh: 'มาตรฐานและการรับรอง',
    chatSummary: 'สอบถามรายการเอกสารเบื้องต้นเพื่อเตรียมยื่นขอรับรองมาตรฐาน มผช. และ อย.',
    messageCount: 3,
    pdpaConsentAt: '2026-12-06T10:25:00+07:00',
    sheetSyncStatus: 'synced_local_mirror',
  },
  {
    id: 'LOG-2569-003',
    createdAt: '2026-12-06T14:20:00+07:00',
    applicantType: 'officer_assisted',
    assistedTargetType: 'entrepreneur',
    otopCode: 'SAMPLE-4601-002',
    contactNameMasked: 'กลุ่มแปรรูปอาหาร*** (ตัวอย่าง)',
    phoneMasked: '089-xxx-4455',
    districtCode: '4601',
    districtNameTh: 'เมืองกาฬสินธุ์',
    serviceCategory: 'benefits_funding',
    serviceTitleTh: 'สิทธิประโยชน์และแหล่งทุน',
    chatSummary: 'เจ้าหน้าที่อำเภอช่วยตรวจสอบรายการเอกสารบัญชีรายรับ-รายจ่ายเพื่อเตรียมข้อมูลแหล่งทุน',
    messageCount: 2,
    handledByOfficerId: 'usr-dist-4601',
    handledByOfficerName: 'ตัวอย่างเจ้าหน้าที่พัฒนาชุมชน อ.เมืองกาฬสินธุ์',
    pdpaConsentAt: '2026-12-06T14:15:00+07:00',
    sheetSyncStatus: 'synced_local_mirror',
  },
  {
    id: 'LOG-2569-004',
    createdAt: '2026-12-07T08:40:00+07:00',
    applicantType: 'entrepreneur',
    otopCode: 'SAMPLE-4613-003',
    contactNameMasked: 'ผู้ประกอบการ ค*** (ตัวอย่าง)',
    phoneMasked: '082-xxx-7788',
    districtCode: '4613',
    districtNameTh: 'สมเด็จ',
    serviceCategory: 'marketing_pr',
    serviceTitleTh: 'การตลาดและประชาสัมพันธ์',
    chatSummary: 'ขอคำแนะนำการถ่ายภาพสินค้าและเตรียมรายละเอียดสำหรับการจำหน่ายออนไลน์',
    messageCount: 3,
    pdpaConsentAt: '2026-12-07T08:35:00+07:00',
    sheetSyncStatus: 'synced_local_mirror',
  },
];

export async function appendServiceLogToSheetMirror(
  entry: ServiceLogEntry
): Promise<ServiceLogEntry> {
  const webhookUrl = process.env.GOOGLE_APPS_SCRIPT_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.GOOGLE_SHEET_WEBHOOK_SECRET?.trim();

  if (webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(webhookSecret ? { 'X-Sheet-Secret': webhookSecret } : {}),
        },
        body: JSON.stringify({
          action: 'APPEND_SERVICE_LOG',
          tab: 'Service_Logs',
          row: entry,
        }),
      });
      if (resp.ok) {
        entry.sheetSyncStatus = 'synced_google_sheet';
      } else {
        entry.sheetSyncStatus = 'pending_sheet_webhook';
      }
    } catch {
      entry.sheetSyncStatus = 'pending_sheet_webhook';
    }
  }

  serviceLogsStore.unshift(entry);
  return entry;
}

export function getGoogleSheetBlueprintSnapshot() {
  return {
    mode: process.env.GOOGLE_APPS_SCRIPT_WEBHOOK_URL
      ? 'connected_webhook'
      : 'local_sheet_mirror',
    spreadsheetIdStatus: process.env.GOOGLE_SHEET_ID
      ? 'กำหนดรหัส Google Sheet แล้ว'
      : 'รอยืนยัน GOOGLE_SHEET_ID (ใช้ Sheet Mirror ในระบบพัฒนา)',
    tabs: [
      {
        tabName: 'Enterprises_Master',
        purpose: 'ทะเบียนผู้ประกอบการ 1,442 ราย (ใช้ค้นเลข OTOP -> อำเภอ ผ่าน Cache ฝั่ง Server)',
        rowCount: enterprisesStore.length,
        columns: [
          'otop_code',
          'enterprise_name',
          'district_code',
          'district_name',
          'category',
          'verified',
        ],
      },
      {
        tabName: 'Officers_Registry',
        purpose: 'ทะเบียนเจ้าหน้าที่และสิทธิ์ 18 อำเภอ (เก็บเฉพาะ password_hash ไม่เก็บ plaintext)',
        rowCount: usersStore.filter((u) => Boolean(u.username)).length,
        columns: ['officer_id', 'username', 'role', 'district_code', 'mfa_required', 'active'],
      },
      {
        tabName: 'Service_Logs',
        purpose: 'บันทึกการใช้บริการและสรุปแชทบอต 4 ด้าน สำหรับแดชบอร์ด Super Admin / Admin',
        rowCount: serviceLogsStore.length,
        columns: [
          'log_id',
          'created_at',
          'applicant_type',
          'otop_code',
          'contact_name_masked',
          'phone_masked',
          'district_code',
          'district_name',
          'service_category',
          'chat_summary',
          'handled_by_officer',
        ],
      },
      {
        tabName: 'Knowledge_Approved',
        purpose: 'คลังความรู้ที่ผ่านการอนุมัติแล้วสำหรับแชทบอต RAG',
        rowCount: knowledgeStore.filter((k) => k.status === 'approved').length,
        columns: [
          'doc_id',
          'title',
          'service_category',
          'district_scope',
          'source_name',
          'effective_date',
          'access_level',
        ],
      },
      {
        tabName: 'OTOP_Products',
        purpose: 'แค็ตตาล็อกสินค้า OTOP ทั้ง 5 หมวด (18 อำเภอ) เชื่อมโยงร้านค้า https://ohk-shop.com/',
        rowCount: otopProductsStore.length,
        columns: [
          'product_id',
          'otop_code',
          'product_name_th',
          'category',
          'enterprise_name_th',
          'district_code',
          'district_name_th',
          'star_level',
          'image_url',
          'external_shop_url',
          'status',
        ],
      },
      {
        tabName: 'Audit_Logs',
        purpose: 'บันทึกการเข้าถึง การเปลี่ยนสิทธิ์ และการปฏิเสธสิทธิ์ข้ามเขตอำเภอ',
        rowCount: auditLogsStore.length,
        columns: ['timestamp', 'actor_id', 'role', 'action', 'target_id', 'outcome', 'detail'],
      },
    ],
    districtsCount: KALASIN_DISTRICTS.length,
  };
}
