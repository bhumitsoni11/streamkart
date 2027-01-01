export const SkeletonBlock = ({ className = '' }) => (
  <div className={`bg-[#1F1F26] rounded-[8px] animate-pulse ${className}`} />
);

export const CardSkeleton = () => (
  <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-5 space-y-4">
    <div className="flex items-center gap-3">
      <SkeletonBlock className="w-12 h-12 rounded-[10px]" />
      <div className="flex-1 space-y-2">
        <SkeletonBlock className="h-4 w-2/3" />
        <SkeletonBlock className="h-3 w-1/3" />
      </div>
    </div>
    <SkeletonBlock className="h-10 w-full" />
  </div>
);

export const TableSkeleton = ({ rows = 5 }) => (
  <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] overflow-hidden">
    <div className="p-4 border-b border-white/[0.08] flex gap-4">
      <SkeletonBlock className="h-4 w-28" />
      <SkeletonBlock className="h-4 w-24" />
      <SkeletonBlock className="h-4 w-20 ml-auto" />
    </div>
    <div className="divide-y divide-white/[0.06]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-4 flex items-center gap-4">
          <SkeletonBlock className="h-9 w-9 rounded-[8px]" />
          <div className="flex-1 space-y-2">
            <SkeletonBlock className="h-3.5 w-48" />
            <SkeletonBlock className="h-3 w-32" />
          </div>
          <SkeletonBlock className="h-6 w-20" />
        </div>
      ))}
    </div>
  </div>
);

export default SkeletonBlock;
