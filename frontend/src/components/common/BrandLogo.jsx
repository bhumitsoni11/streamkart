const BrandLogo = ({ compact = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <img
      src="/favicon-icon.png"
      alt="StreamKart logo"
      className={`${compact ? 'h-6 w-6' : 'h-7 w-7'} object-contain flex-shrink-0`}
    />
    <span
      className={`${
        compact ? 'text-[15px]' : 'text-[17px]'
      } font-semibold tracking-tight text-[#F4F4F5] font-['Plus_Jakarta_Sans']`}
    >
      StreamKart
    </span>
  </span>
);

export default BrandLogo;
