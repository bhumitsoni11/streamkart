const Badge = ({ children, variant = 'default', className = '' }) => {
  const variants = {
    default: 'bg-[#1F1F26] text-[#A1A1AA] border-white/10',
    success: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    warning: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
    danger: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    info: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    primary: 'bg-[#00C853]/14 text-[#86EFAC] border-[#00C853]/35',
    purple: 'bg-[#00C853]/14 text-[#86EFAC] border-[#00C853]/35',
    verified: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${
        variants[variant] || variants.default
      } ${className}`}
    >
      {children}
    </span>
  );
};

export default Badge;
