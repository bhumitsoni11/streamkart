const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  loading = false,
  onClick,
  type = 'button',
  ...props
}) => {
  const variants = {
    primary:
      'bg-[#00C853] hover:bg-[#38B24F] text-[#050A06] font-semibold border border-[#00C853]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    inverse:
      'bg-[#F4F4F5] hover:bg-white text-[#0A0A0C] border border-transparent',
    secondary:
      'bg-[#1F1F26] hover:bg-[#272730] text-[#F4F4F5] border border-white/10',
    danger:
      'bg-[#DC2626] hover:bg-[#B91C1C] text-white border border-white/10',
    success:
      'bg-[#059669] hover:bg-[#047857] text-white border border-white/10',
    ghost:
      'bg-transparent hover:bg-[#1F1F26] text-[#A1A1AA] hover:text-[#F4F4F5]',
    outline:
      'bg-transparent hover:bg-[#1F1F26] text-[#4ADE80] border border-[#00C853]/45 hover:border-[#00C853]',
  };

  const sizes = {
    sm: 'h-9 px-3.5 text-[13px]',
    md: 'h-10 px-4 text-sm',
    lg: 'h-11 px-6 text-[15px]',
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-medium rounded-[8px] transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3.5"
            fill="none"
          />
          <path
            className="opacity-85"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}
      {children}
    </button>
  );
};

export default Button;
