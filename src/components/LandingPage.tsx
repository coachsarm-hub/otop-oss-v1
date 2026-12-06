import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  MapPin,
  Search,
  ShieldAlert,
  Store,
} from 'lucide-react';
import type { MetaResponse } from '../lib/api';
import type { KnowledgeDocument, ServiceType } from '../types/otop';
import type { AppRoute } from './TopNav';
import { KalasinCulturalMark, KalasinPhraeWaDivider } from './KalasinEmblem';

interface LandingPageProps {
  meta: MetaResponse | null;
  publicDocs: KnowledgeDocument[];
  onNavigate: (route: AppRoute) => void;
  onSelectService: (serviceType: ServiceType) => void;
  onQuickTrack: (code: string) => void;
  fontScale: 'normal' | 'large' | 'xlarge';
  onChangeFontScale: (scale: 'normal' | 'large' | 'xlarge') => void;
}

const HERO_IMG = '/src/assets/images/hero_kalasin_otop_1796525771114.jpg';
const PACKAGING_IMG = '/src/assets/images/service_craft_packaging_1796525771489.jpg';
const MARKET_IMG = '/src/assets/images/kalasin_community_market_1796525771892.jpg';

function ResilientImage({
  src,
  alt,
  aspectClass,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  aspectClass: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${aspectClass} w-full rounded-xl bg-gradient-to-br from-[#F2EADF] via-[#FAF6EE] to-[#E6D7C3] border border-[#DFD3C3] flex flex-col items-center justify-center p-6 text-center`}
      >
        <KalasinCulturalMark className="w-12 h-12 mb-3" />
        <p className="font-display text-sm font-semibold text-[#1B2A4A]">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${aspectClass} w-full rounded-xl object-cover border border-[#DFD3C3]`}
    />
  );
}

export function LandingPage({
  meta,
  publicDocs,
  onNavigate,
  onSelectService,
  onQuickTrack,
  fontScale,
  onChangeFontScale,
}: LandingPageProps) {
  const [trackInput, setTrackInput] = useState('KSN-2569-0001');
  const [showDistricts, setShowDistricts] = useState(false);
  const [showOhkNotice, setShowOhkNotice] = useState(false);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackInput.trim()) return;
    onQuickTrack(trackInput.trim());
  };

  const serviceOrder: ServiceType[] = [
    'knowledge_product',
    'standards_certification',
    'benefits_funding',
    'marketing_pr',
  ];

  return (
    <div className="space-y-12 pb-12">
      {/* Utility & Accessibility Bar (below top nav, never cluttering header) */}
      <div className="bg-[#F2EADF]/70 border-b border-[#DFD3C3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#3D4A61]">
          <div className="flex items-center gap-2">
            <KalasinCulturalMark className="w-5 h-5 shrink-0" />
            <span>
              {meta?.environmentBanner ||
                'ระบบต้นแบบเพื่อการพัฒนา (ข้อมูลตัวอย่างทั้งหมด — ห้ามใช้ข้อมูลส่วนบุคคลจริง)'}
            </span>
          </div>
          <div className="flex items-center gap-2" role="group" aria-label="ปรับขนาดตัวอักษร">
            <span className="text-[#646D7A]">ขนาดอักษร:</span>
            {(['normal', 'large', 'xlarge'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onChangeFontScale(sz)}
                className={`px-2 py-0.5 rounded border text-xs transition-colors cursor-pointer ${
                  fontScale === sz
                    ? 'bg-[#1B2A4A] text-[#FFFDF9] border-[#1B2A4A]'
                    : 'bg-[#FFFDF9] text-[#3D4A61] border-[#DFD3C3] hover:bg-[#FAF6EE]'
                }`}
              >
                {sz === 'normal' ? 'ปกติ' : sz === 'large' ? 'ใหญ่' : 'ใหญ่พิเศษ'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Hero Section: Asymmetric Split with Clear Focal Anchor & Zero Text Over Image */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between bg-[#FFFDF9] border border-[#DFD3C3] rounded-2xl p-6 sm:p-10">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#882020]">
                <span>สำนักงานพัฒนาชุมชนจังหวัดกาฬสินธุ์</span>
                <span aria-hidden="true">·</span>
                <span>ครอบคลุม 18 อำเภอ</span>
                <span aria-hidden="true">·</span>
                <span>ข้อมูลตัวอย่างเพื่อการพัฒนา</span>
              </div>

              <h1
                className="font-display font-bold text-[#1B2A4A] leading-tight tracking-tight"
                style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.85rem)', textWrap: 'balance' }}
              >
                ศูนย์บริการเบ็ดเสร็จ OTOP One Stop Service จังหวัดกาฬสินธุ์
              </h1>

              <p className="text-base sm:text-lg text-[#3D4A61] leading-relaxed max-w-2xl">
                ช่องทางกลางสำหรับผู้ประกอบการ OTOP และเจ้าหน้าที่พัฒนาชุมชน
                เพื่อยื่นคำขอรับคำปรึกษา ติดตามสถานะการดำเนินงานแบบโปร่งใส
                และสืบค้นคลังความรู้ที่ผ่านการตรวจสอบและอนุมัติแล้ว
              </p>
            </div>

            <div className="pt-8 space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('request')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B84A24] hover:bg-[#9C3D1C] text-[#FFFDF9] font-semibold text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เริ่มรับบริการ
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowOhkNotice((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#1B2A4A] text-[#1B2A4A] hover:bg-[#1B2A4A]/5 font-semibold text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Store className="w-4 h-4" />
                  ดูสินค้า OTOP
                </button>
              </div>

              {showOhkNotice && (
                <div className="p-4 rounded-xl bg-[#FAF6EE] border border-[#DFD3C3] text-sm text-[#3D4A61] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1B2A4A]">
                      ขอบเขตการเชื่อมโยงกับระบบร้านค้า OHK Shop
                    </span>
                    <span className="font-mono text-xs text-[#882020]">
                      {meta?.ohkShopBoundaryNotice.status || 'รอยืนยันการเชื่อมต่อ API'}
                    </span>
                  </div>
                  <p className="leading-relaxed">
                    {meta?.ohkShopBoundaryNotice.description ||
                      'ระบบบริการ OTOP One Stop Service แยกจากระบบร้านค้า OHK Shop อย่างชัดเจน เพื่อความปลอดภัยของข้อมูลการสั่งซื้อและการชำระเงิน การแสดงสถานะสินค้าหรือคำสั่งซื้อจะทำได้เมื่อมีการเชื่อมต่อที่ได้รับอนุญาตและตรวจสอบได้เท่านั้น'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            <ResilientImage
              src={HERO_IMG}
              alt="ผ้าไหมแพรวาจังหวัดกาฬสินธุ์ทอมือบนกี่ไม้ สื่อถึงภูมิปัญญาท้องถิ่น OTOP กาฬสินธุ์"
              aspectClass="aspect-[16/10] lg:h-full"
              fallbackTitle="อัตลักษณ์ผ้าไหมแพรวากาฬสินธุ์"
            />
            <p className="text-xs text-[#646D7A] px-1">
              ภาพอัตลักษณ์ภูมิปัญญาผ้าไหมแพรวากาฬสินธุ์ · จัดวางแยกส่วนข้อความเพื่อความชัดเจนในการอ่าน
            </p>
          </div>
        </div>

        {/* Full-Width Provincial Strip Below Hero Split */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-5">
          <div>
            <p className="text-xs text-[#646D7A]">พื้นที่ให้บริการ</p>
            <p className="font-display text-xl font-bold text-[#1B2A4A] tabular-nums mt-0.5">
              18 อำเภอ
            </p>
            <button
              type="button"
              onClick={() => setShowDistricts((p) => !p)}
              className="text-xs text-[#B84A24] hover:underline mt-1 cursor-pointer"
            >
              {showDistricts ? 'ซ่อนรายชื่ออำเภอ' : 'ดูรายชื่อ 18 อำเภอ'}
            </button>
          </div>
          <div>
            <p className="text-xs text-[#646D7A]">กลุ่มงานบริการหลัก</p>
            <p className="font-display text-xl font-bold text-[#1B2A4A] tabular-nums mt-0.5">
              4 ด้าน
            </p>
            <p className="text-xs text-[#646D7A] mt-1">พัฒนาสินค้า · มาตรฐาน · ทุน · ตลาด</p>
          </div>
          <div>
            <p className="text-xs text-[#646D7A]">สถานะติดตามคำขอ</p>
            <p className="font-display text-xl font-bold text-[#1B2A4A] tabular-nums mt-0.5">
              9 สถานะ
            </p>
            <p className="text-xs text-[#646D7A] mt-1">บันทึกผู้ดำเนินการ เวลา และเหตุผล</p>
          </div>
          <div>
            <p className="text-xs text-[#646D7A]">เกณฑ์ระยะเวลา (SLA)</p>
            <p className="font-display text-base font-bold text-[#882020] mt-1">
              รอยืนยันจากจังหวัด
            </p>
            <p className="text-xs text-[#646D7A] mt-1">กำหนดหลังผู้รับผิดชอบยืนยันเท่านั้น</p>
          </div>
        </div>

        {showDistricts && meta && (
          <div className="mt-4 bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#1B2A4A] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#B84A24]" />
                รายชื่อ 18 อำเภอ จังหวัดกาฬสินธุ์
              </h2>
              <span className="text-xs text-[#882020]">
                หมายเหตุ: รหัสอำเภออ้างอิงต้องให้ผู้รับผิดชอบจังหวัดยืนยันก่อนเปิดใช้งานจริง
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-sm">
              {meta.districts.map((d) => (
                <div
                  key={d.code}
                  className="px-3 py-2 rounded-lg bg-[#FAF6EE] border border-[#DFD3C3] text-[#1B2A4A]"
                >
                  <div className="font-medium">อ.{d.nameTh}</div>
                  <div className="text-[11px] font-mono text-[#646D7A] tabular-nums">
                    รหัส {d.code} (รอยืนยัน)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <KalasinPhraeWaDivider />
      </div>

      {/* 4 Core Services */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#882020]">บริการ 4 ด้านหลัก</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1B2A4A] mt-1">
              เลือกบริการที่ตรงกับความต้องการของกิจการ
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('request')}
            className="text-sm font-semibold text-[#B84A24] hover:underline self-start sm:self-auto cursor-pointer"
          >
            เปิดหน้าแบบฟอร์มคำขอทั้งหมด →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {serviceOrder.map((key, idx) => {
            const svc = meta?.services[key];
            if (!svc) return null;
            return (
              <div
                key={key}
                className="bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="text-xs font-mono text-[#A67721] font-semibold">
                    0{idx + 1}. บริการให้คำปรึกษาและประสานงาน
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#1B2A4A]">{svc.titleTh}</h3>
                  <p className="text-sm sm:text-base text-[#3D4A61] leading-relaxed">
                    {svc.summaryTh}
                  </p>
                  {svc.disclaimerTh && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FAF6EE] border border-[#DFD3C3] text-xs text-[#882020] leading-relaxed">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{svc.disclaimerTh}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#DFD3C3]/70 flex items-center justify-between">
                  <span className="text-xs text-[#646D7A]">ค่าธรรมเนียม: รอยืนยัน / ไม่มีค่าบริการ</span>
                  <button
                    type="button"
                    onClick={() => onSelectService(key)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B2A4A] hover:bg-[#263B66] text-[#FFFDF9] text-sm font-medium transition-colors cursor-pointer"
                  >
                    ยื่นคำขอรับบริการนี้
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Visual Context + Quick Request Tracker */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#882020]">ติดตามความคืบหน้าคำขอ</p>
            <h2 className="font-display text-2xl font-bold text-[#1B2A4A]">
              ตรวจสอบสถานะด้วยเลขที่คำขอ
            </h2>
            <p className="text-sm text-[#3D4A61] leading-relaxed">
              ผู้ประกอบการและประชาชนที่ถือรหัสอ้างอิงสามารถตรวจสอบขั้นตอนปัจจุบันและประวัติการเปลี่ยนสถานะได้ทันที
              (หน้าสาธารณะไม่แสดงข้อมูลส่วนบุคคล)
            </p>
          </div>

          <form onSubmit={handleTrackSubmit} className="space-y-3">
            <label htmlFor="landing-track-code" className="block text-xs font-medium text-[#3D4A61]">
              เลขที่คำขอตัวอย่าง: <span className="font-mono">KSN-2569-0001</span> หรือ{' '}
              <span className="font-mono">KSN-2569-0002</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="landing-track-code"
                type="text"
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="ระบุเลขที่คำขอ เช่น KSN-2569-0001"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#DFD3C3] bg-[#FAF6EE] font-mono text-sm text-[#1B2A4A]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#B84A24] hover:bg-[#9C3D1C] text-[#FFFDF9] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                ติดตามสถานะ
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-4 space-y-3">
            <ResilientImage
              src={PACKAGING_IMG}
              alt="ตัวอย่างแนวทางพัฒนาบรรจุภัณฑ์สมุนไพรและหัตถกรรมชุมชน"
              aspectClass="aspect-[4/3]"
              fallbackTitle="พัฒนาผลิตภัณฑ์และบรรจุภัณฑ์"
            />
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-[#1B2A4A]">
                พัฒนาบรรจุภัณฑ์และมาตรฐานสินค้า
              </h3>
              <p className="text-xs text-[#646D7A] leading-relaxed">
                เตรียมความพร้อมฉลาก บรรจุภัณฑ์ และเอกสารประกอบก่อนยื่นขอรับรองจากหน่วยงานที่มีอำนาจ
              </p>
            </div>
          </div>

          <div className="bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-4 space-y-3">
            <ResilientImage
              src={MARKET_IMG}
              alt="นิทรรศการและจุดจัดแสดงผลิตภัณฑ์ชุมชนและงานฝีมือท้องถิ่น"
              aspectClass="aspect-[4/3]"
              fallbackTitle="ส่งเสริมตลาดและประชาสัมพันธ์"
            />
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-[#1B2A4A]">
                เชื่อมโยงโอกาสทางการตลาด
              </h3>
              <p className="text-xs text-[#646D7A] leading-relaxed">
                แนะแนวการจัดแสดงสินค้าและการเตรียมข้อมูลสินค้าสู่ช่องทางจำหน่ายออนไลน์และออฟไลน์
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Approved Knowledge Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#882020]">คลังความรู้ที่ผ่านการอนุมัติ</p>
            <h2 className="font-display text-2xl font-bold text-[#1B2A4A] mt-1">
              ข่าวสารและคู่มือแนะนำสำหรับผู้ประกอบการ
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('knowledge')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B84A24] hover:underline cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            ค้นหาในคลังความรู้ RAG
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {publicDocs.slice(0, 2).map((doc) => (
            <article
              key={doc.id}
              className="bg-[#FFFDF9] border border-[#DFD3C3] rounded-xl p-5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#646D7A]">
                <span>{meta?.services[doc.serviceType]?.shortTitleTh || doc.serviceType}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">มีผล {doc.effectiveDate}</span>
                <span aria-hidden="true">·</span>
                <span>อนุมัติแล้ว</span>
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1B2A4A] leading-snug">
                {doc.title}
              </h3>
              <p className="text-sm text-[#3D4A61] leading-relaxed">{doc.summary}</p>
              <p className="text-xs text-[#646D7A] pt-1">แหล่งที่มา: {doc.sourceName}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Verified Contact Channels & Blueprint Link */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#1B2A4A] text-[#FAF6EE] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              {meta?.officialContactNotice.officeName ||
                'สำนักงานพัฒนาชุมชนจังหวัดกาฬสินธุ์ (OTOP One Stop Service)'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-[#FAF6EE]/85 pt-2">
              <p>ที่ตั้งจุดบริการ: {meta?.officialContactNotice.addressStatus || 'รอยืนยัน'}</p>
              <p>โทรศัพท์หน่วยงาน: {meta?.officialContactNotice.phoneStatus || 'รอยืนยัน'}</p>
              <p>อีเมลทางการ: {meta?.officialContactNotice.emailStatus || 'รอยืนยัน'}</p>
              <p>เวลาทำการและ SLA: {meta?.officialContactNotice.officeHoursStatus || 'รอยืนยัน'}</p>
            </div>
            <p className="text-xs text-[#E6D7C3] pt-2">
              ระบบต้นแบบเพื่อการพัฒนาจะไม่แสดงข้อมูลติดต่อหรือข้อมูลส่วนบุคคลจริงจนกว่าผู้รับผิดชอบจังหวัดจะยืนยันข้อมูลทางการครบถ้วน
            </p>
          </div>
          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
            <button
              type="button"
              onClick={() => onNavigate('blueprint')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#C9932E] hover:bg-[#B48224] text-[#1B2A4A] font-semibold text-sm transition-colors cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              ดูพิมพ์เขียวระบบ, Wireframe & Schema
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
