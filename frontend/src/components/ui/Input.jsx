import { forwardRef, useState } from 'react';
import { HiEye, HiEyeOff } from 'react-icons/hi';

const Input = forwardRef(
  ({ label, hint, error, icon: Icon, className = '', type = 'text', id, ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false);
    const isPassword = type === 'password';
    const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={id} className="block text-[13px] font-medium text-[#A1A1AA] mb-1.5">
            {label}
          </label>
        )}
        <div className="relative group">
          {Icon && (
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Icon className="h-[17px] w-[17px] text-[#71717A] group-focus-within:text-[#4ADE80] transition-colors duration-150" />
            </div>
          )}
          <input
            ref={ref}
            id={id}
            type={inputType}
            className={`w-full bg-[#1F1F26] border border-white/10 rounded-[8px] px-3.5 py-2.5 text-[#F4F4F5] text-sm placeholder-[#71717A] focus:outline-none focus:border-[#00C853] focus:ring-2 focus:ring-[#00C853]/20 transition-[border-color,box-shadow] duration-150 hover:border-white/15 disabled:opacity-50 disabled:cursor-not-allowed ${
              Icon ? 'pl-10' : ''
            } ${isPassword ? 'pr-10' : ''} ${
              error ? 'border-[#F87171]/60 focus:border-[#F87171] focus:ring-[#F87171]/20' : ''
            } ${className}`}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#71717A] hover:text-[#F4F4F5] transition-colors"
              tabIndex={-1}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <HiEyeOff className="h-[17px] w-[17px]" />
              ) : (
                <HiEye className="h-[17px] w-[17px]" />
              )}
            </button>
          )}
        </div>
        {hint && !error && <p className="mt-1.5 text-xs text-[#71717A]">{hint}</p>}
        {error && <p className="mt-1.5 text-xs text-[#F87171] font-medium">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;
