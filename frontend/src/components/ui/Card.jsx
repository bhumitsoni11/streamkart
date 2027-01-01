const Card = ({ children, className = '', hover = false, padding = true, onClick, ...props }) => (
  <div
    onClick={onClick}
    className={`bg-[#16161A] border border-white/[0.08] rounded-[12px] ${
      padding ? 'p-5 sm:p-6' : ''
    } ${
      hover
        ? 'transition-[border-color,background-color] duration-150 hover:border-white/[0.16] hover:bg-[#19191F] cursor-pointer'
        : ''
    } ${className}`}
    {...props}
  >
    {children}
  </div>
);

export default Card;
