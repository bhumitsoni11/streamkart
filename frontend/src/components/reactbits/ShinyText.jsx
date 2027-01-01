export const ShinyText = ({ text, disabled = false, speed = 3.5, className = '' }) => {
  return (
    <span
      className={`inline-block bg-clip-text text-transparent bg-gradient-to-r from-[#00C853] via-[#00C853] via-50% to-[#00C853] bg-[length:200%_auto] ${
        !disabled ? 'animate-shine' : ''
      } ${className}`}
      style={{
        animationDuration: `${speed}s`,
      }}
    >
      {text}
    </span>
  );
};

export default ShinyText;
