const BrandLogo = ({ compact = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
    <img
      src="/streamkart-mark.png"
      alt=""
      aria-hidden="true"
      className={`sk-brand-logo ${
        compact ? 'h-8 w-8' : 'h-9 w-9 sm:h-10 sm:w-10'
      } object-contain flex-shrink-0`}
    />
    <span
      className={`font-['Plus_Jakarta_Sans'] font-bold tracking-[-0.03em] leading-none ${
        compact ? 'text-[19px]' : 'text-[22px] sm:text-[24px]'
      }`}
    >
      <span className="text-[#F4F4F5]">Stream</span>
      <span className="sk-brand-kart text-[#00C853]">Kart</span>
    </span>
  </span>
);

export default BrandLogo;
