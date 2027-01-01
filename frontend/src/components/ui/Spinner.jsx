const Spinner = ({ size = 'md', className = '' }) => {
  const sizes = {
    sm: 'h-4 w-4 border-2',
    md: 'h-6 w-6 border-2',
    lg: 'h-9 w-9 border-[3px]',
    xl: 'h-12 w-12 border-[3px]',
  };

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${
        sizes[size] || sizes.md
      } rounded-full border-white/15 border-t-[#8B5CF6] animate-spin ${className}`}
    />
  );
};

export default Spinner;
