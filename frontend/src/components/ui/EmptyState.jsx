const EmptyState = ({ icon: Icon, title, description, action, className = '' }) => (
  <div
    className={`bg-[#16161A] border border-white/[0.08] rounded-[12px] p-10 text-center flex flex-col items-center justify-center ${className}`}
  >
    {Icon && (
      <div className="h-11 w-11 rounded-[10px] bg-[#1F1F26] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] mb-4">
        <Icon className="w-5 h-5" />
      </div>
    )}
    <h3 className="text-base font-semibold text-[#F4F4F5]">{title}</h3>
    {description && <p className="text-sm text-[#A1A1AA] mt-1.5 max-w-md">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export default EmptyState;
