export function KalasinPhraeWaDivider() {
  return (
    <div className="w-full overflow-hidden py-1" aria-hidden="true">
      <svg
        viewBox="0 0 1200 18"
        className="w-full h-3.5 text-[#A67721]/60"
        preserveAspectRatio="none"
      >
        <pattern id="phrae-wa-motif" x="0" y="0" width="48" height="18" patternUnits="userSpaceOnUse">
          <path
            d="M0 9 L12 2 L24 9 L12 16 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="12" cy="9" r="1.8" fill="#882020" />
          <path d="M24 9 L36 2 L48 9 L36 16 Z" fill="none" stroke="#B84A24" strokeWidth="1" />
          <circle cx="36" cy="9" r="1.5" fill="#1B2A4A" />
        </pattern>
        <rect x="0" y="0" width="1200" height="18" fill="url(#phrae-wa-motif)" />
      </svg>
    </div>
  );
}

export function KalasinCulturalMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="สัญลักษณ์ลายทอแพรวากาฬสินธุ์ (ตัวอย่างอัตลักษณ์ท้องถิ่น)"
    >
      <rect x="2" y="2" width="44" height="44" rx="8" fill="#1B2A4A" />
      <path d="M24 8 L40 24 L24 40 L8 24 Z" fill="none" stroke="#C9932E" strokeWidth="2" />
      <path d="M24 14 L34 24 L24 34 L14 24 Z" fill="#882020" stroke="#FAF6EE" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="3.5" fill="#C9932E" />
    </svg>
  );
}
