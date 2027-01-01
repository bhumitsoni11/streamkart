import { forwardRef } from 'react';

export const Select = forwardRef(({ label, error, options = [], children, className = '', id, ...props }, ref) => (
  <div className="w-full">
    {label && (
      <label htmlFor={id} className="block text-[13px] font-medium text-[#A1A1AA] mb-1.5">
        {label}
      </label>
    )}
    <select
      ref={ref}
      id={id}
      className={`w-full bg-[#1F1F26] border border-white/10 rounded-[8px] px-3.5 py-2.5 text-[#F4F4F5] text-sm focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 transition-[border-color] duration-150 ${
        error ? 'border-[#F87171]/60' : ''
      } ${className}`}
      {...props}
    >
      {children ||
        options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
    </select>
    {error && <p className="mt-1.5 text-xs text-[#F87171] font-medium">{error}</p>}
  </div>
));

Select.displayName = 'Select';

export const Textarea = forwardRef(({ label, error, className = '', id, rows = 4, ...props }, ref) => (
  <div className="w-full">
    {label && (
      <label htmlFor={id} className="block text-[13px] font-medium text-[#A1A1AA] mb-1.5">
        {label}
      </label>
    )}
    <textarea
      ref={ref}
      id={id}
      rows={rows}
      className={`w-full bg-[#1F1F26] border border-white/10 rounded-[8px] px-3.5 py-2.5 text-[#F4F4F5] text-sm placeholder-[#71717A] focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 transition-[border-color] duration-150 resize-y ${
        error ? 'border-[#F87171]/60' : ''
      } ${className}`}
      {...props}
    />
    {error && <p className="mt-1.5 text-xs text-[#F87171] font-medium">{error}</p>}
  </div>
));

Textarea.displayName = 'Textarea';

export default Select;
