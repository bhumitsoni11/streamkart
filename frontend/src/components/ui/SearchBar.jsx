import { useState } from 'react';
import { HiSearch, HiX } from 'react-icons/hi';
import { useNavigate } from 'react-router-dom';

const SearchBar = ({
  onSearch,
  placeholder = 'Search products, tools, bundles',
  initialValue = '',
  className = '',
  compact = false,
}) => {
  const [query, setQuery] = useState(initialValue);
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (onSearch) onSearch(trimmed);
    else navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <form onSubmit={handleSubmit} className={`relative ${className}`}>
      <div className="flex items-center bg-[#1F1F26] border border-white/10 rounded-[8px] focus-within:border-[#8B5CF6] focus-within:ring-2 focus-within:ring-[#8B5CF6]/20 transition-[border-color,box-shadow] duration-150">
        <span className="pl-3 text-[#71717A] flex items-center">
          <HiSearch className="w-4 h-4" />
        </span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={`flex-1 min-w-0 bg-transparent px-2.5 text-[#F4F4F5] text-sm placeholder-[#71717A] focus:outline-none ${
            compact ? 'h-9' : 'h-11'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="p-1.5 text-[#71717A] hover:text-[#F4F4F5] transition-colors"
          >
            <HiX className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          className={`mr-1 px-3.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium rounded-[6px] transition-colors flex-shrink-0 ${
            compact ? 'h-7' : 'h-9'
          }`}
        >
          Search
        </button>
      </div>
    </form>
  );
};

export default SearchBar;
