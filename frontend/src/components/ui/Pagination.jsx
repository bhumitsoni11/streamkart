import { HiChevronLeft, HiChevronRight } from 'react-icons/hi';

const Pagination = ({ currentPage, totalPages, onPageChange }) => {
  if (!totalPages || totalPages <= 1) return null;

  const getPages = () => {
    const pages = [];
    const delta = 1;
    const start = Math.max(2, currentPage - delta);
    const end = Math.min(totalPages - 1, currentPage + delta);

    pages.push(1);
    if (start > 2) pages.push('...');
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < totalPages - 1) pages.push('...');
    if (totalPages > 1) pages.push(totalPages);

    return pages;
  };

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-1.5 py-4">
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        aria-label="Previous page"
        className="flex items-center justify-center h-9 w-9 rounded-[8px] border border-white/[0.08] bg-[#16161A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
      >
        <HiChevronLeft className="w-4 h-4" />
      </button>

      {getPages().map((page, i) =>
        page === '...' ? (
          <span key={`dots-${i}`} className="flex items-center justify-center h-9 w-7 text-[#71717A] text-xs">
            ...
          </span>
        ) : (
          <button
            type="button"
            key={page}
            onClick={() => onPageChange(page)}
            aria-current={page === currentPage ? 'page' : undefined}
            className={`flex items-center justify-center h-9 min-w-[36px] px-2.5 rounded-[8px] text-xs font-mono sk-tabular border transition-colors ${
              page === currentPage
                ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                : 'bg-[#16161A] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]'
            }`}
          >
            {page}
          </button>
        )
      )}

      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        aria-label="Next page"
        className="flex items-center justify-center h-9 w-9 rounded-[8px] border border-white/[0.08] bg-[#16161A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
      >
        <HiChevronRight className="w-4 h-4" />
      </button>
    </nav>
  );
};

export default Pagination;
