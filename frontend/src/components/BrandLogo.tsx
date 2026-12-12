export function BrandLogo() {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="#0f0f0d" />
        {/* Architectural open-gate C + clearance tick in acid lime */}
        <path
          d="M19.2 9.2A6.5 6.5 0 1 0 19.2 18.8"
          stroke="#e4f222"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M12.6 14.1L15.1 16.5L21.4 10.2"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="font-semibold tracking-[-0.025em] text-[17px] text-fg leading-none">
        Cleared
      </span>
    </div>
  );
}
