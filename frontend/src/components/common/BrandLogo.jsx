const BrandLogo = ({ compact = false, className = '' }) => (
  <span className={`inline-flex items-center select-none ${className}`}>
    <img
      src="/streamkart-logo-nav.png"
      alt="StreamKart"
      className={`${
        compact ? 'h-7' : 'h-8 sm:h-9'
      } w-auto max-w-[165px] object-contain flex-shrink-0`}
    />
  </span>
);

export default BrandLogo;
