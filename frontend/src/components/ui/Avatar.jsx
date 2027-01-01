const Avatar = ({ src, name, size = 'md', className = '' }) => {
  const sizes = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-9 w-9 text-xs',
    lg: 'h-12 w-12 text-sm',
    xl: 'h-16 w-16 text-base',
  };

  const initial = name ? name.charAt(0).toUpperCase() : '?';

  if (src) {
    return (
      <div className={`relative inline-flex ${className}`}>
        <img
          src={src}
          alt={name || 'Avatar'}
          className={`${sizes[size] || sizes.md} rounded-[8px] object-cover border border-white/10`}
        />
      </div>
    );
  }

  return (
    <div className={`relative inline-flex ${className}`}>
      <div
        className={`${
          sizes[size] || sizes.md
        } rounded-[8px] bg-[#1F1F26] border border-white/10 flex items-center justify-center font-semibold text-[#F4F4F5]`}
      >
        {initial}
      </div>
    </div>
  );
};

export default Avatar;
