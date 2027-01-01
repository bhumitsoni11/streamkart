const BrandLogo = ({ compact = false, className = '' }) => (
  <span className={`inline-flex items-center shrink-0 select-none ${className}`}>
    <img
      src="/streamkart-logo-nav.png"
      alt="StreamKart"
      className={`sk-brand-logo ${
        compact ? 'h-9' : 'h-11 sm:h-12'
      } w-auto object-contain flex-shrink-0`}
    />
  </span>
);

export default BrandLogo;
