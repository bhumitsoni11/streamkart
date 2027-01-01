import { useEffect } from 'react';
import { HiX } from 'react-icons/hi';

const Modal = ({ isOpen, onClose, title, subtitle, children, footer, size = 'md' }) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative ${
          sizes[size] || sizes.md
        } w-full max-h-[90vh] bg-[#16161A] border border-white/[0.1] rounded-[16px] shadow-[0_24px_64px_rgba(0,0,0,0.6)] flex flex-col my-auto z-10 overflow-hidden animate-scaleIn`}
      >
        {title ? (
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-white/[0.08] flex-shrink-0 bg-[#16161A]">
            <div>
              <h3 className="text-[16px] font-semibold text-[#F4F4F5]">{title}</h3>
              {subtitle && <p className="text-xs text-[#A1A1AA] mt-0.5">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="text-[#71717A] hover:text-[#F4F4F5] transition-colors p-1.5 rounded-[8px] hover:bg-[#1F1F26]"
            >
              <HiX className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="absolute top-3.5 right-3.5 z-10 text-[#71717A] hover:text-[#F4F4F5] transition-colors p-1.5 rounded-[8px] hover:bg-[#1F1F26]"
          >
            <HiX className="w-4 h-4" />
          </button>
        )}

        <div className="p-5 sm:p-6 overflow-y-auto flex-1 overscroll-contain">{children}</div>

        {footer && (
          <div className="px-6 py-4 bg-[#0A0A0C] border-t border-white/[0.08] flex-shrink-0 flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
