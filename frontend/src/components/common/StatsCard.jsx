const StatsCard = ({ label, value, meta, trend, alert = false }) => (
  <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-5">
    <div className="flex items-center justify-between gap-2 mb-2">
      <p className="text-[13px] text-[#A1A1AA] font-medium">{label}</p>
      {trend !== undefined && (
        <span
          className={`text-[11px] font-mono sk-tabular px-2 py-0.5 rounded-[4px] border ${
            alert
              ? 'bg-rose-500/12 text-rose-400 border-rose-500/25'
              : trend >= 0
              ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25'
              : 'bg-rose-500/12 text-rose-400 border-rose-500/25'
          }`}
        >
          {trend > 0 ? `+${trend}%` : `${trend}%`}
        </span>
      )}
    </div>
    <p className="text-[28px] leading-none font-semibold text-[#F4F4F5] font-mono sk-tabular tracking-[-0.02em]">
      {value}
    </p>
    {meta && <p className="text-xs text-[#71717A] mt-2">{meta}</p>}
  </div>
);

export default StatsCard;
