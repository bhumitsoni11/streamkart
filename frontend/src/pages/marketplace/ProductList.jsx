import { useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { HiAdjustments, HiCube, HiRefresh, HiX } from 'react-icons/hi';
import ProductCard from '../../components/cards/ProductCard';
import Pagination from '../../components/ui/Pagination';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';
import { useProducts } from '../../hooks/useProducts';
import { getPublicStats } from '../../services/public.service';
import { D2C_CATEGORY_CATALOG, DURATION_OPTIONS_META } from '../../utils/catalog';

const PRICE_PRESETS = [
  { label: 'Any price', value: '' },
  { label: 'Under ₹500', value: '500' },
  { label: 'Under ₹1,500', value: '1500' },
  { label: 'Under ₹3,000', value: '3000' },
];

const ProductList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [selectedCats, setSelectedCats] = useState(
    searchParams.get('category') ? searchParams.get('category').split(',').filter(Boolean) : []
  );
  const [selectedDurations, setSelectedDurations] = useState(
    searchParams.get('duration') ? searchParams.get('duration').split(',').filter(Boolean) : []
  );
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'createdAt_desc');
  const [page, setPage] = useState(parseInt(searchParams.get('page'), 10) || 1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const { data: statsRes } = useQuery({
    queryKey: ['publicStats'],
    queryFn: async () => await getPublicStats(),
  });

  const categoryCounts = useMemo(
    () => statsRes?.data?.categories || {},
    [statsRes?.data?.categories]
  );

  const queryStr = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '12');
    if (sortBy) p.set('sort', sortBy);
    if (search.trim()) p.set('search', search.trim());
    if (selectedCats.length > 0) p.set('category', selectedCats.join(','));
    if (selectedDurations.length > 0) p.set('duration', selectedDurations.join(','));
    if (maxPrice) p.set('maxPrice', maxPrice);
    return p.toString();
  }, [page, sortBy, search, selectedCats, selectedDurations, maxPrice]);

  const { data, isLoading, isError, refetch } = useProducts(queryStr);
  const products = data?.data || [];
  const totalPages = data?.pagination?.pages || 1;
  const totalCount = data?.pagination?.total || 0;

  const activeCategoryChoices = useMemo(() => {
    return D2C_CATEGORY_CATALOG.map((cat) => ({
      ...cat,
      count: Number(categoryCounts[cat.value] || 0),
    })).filter((c) => c.count > 0 || selectedCats.includes(c.value));
  }, [categoryCounts, selectedCats]);

  const toggleCategory = (val) => {
    setPage(1);
    const next = selectedCats.includes(val)
      ? selectedCats.filter((c) => c !== val)
      : [...selectedCats, val];
    setSelectedCats(next);
    const sp = new URLSearchParams(searchParams);
    if (next.length > 0) sp.set('category', next.join(','));
    else sp.delete('category');
    sp.set('page', '1');
    setSearchParams(sp);
  };

  const toggleDuration = (dur) => {
    setPage(1);
    setSelectedDurations((prev) =>
      prev.includes(dur) ? prev.filter((d) => d !== dur) : [...prev, dur]
    );
  };

  const clearFilters = () => {
    setSearch('');
    setSelectedCats([]);
    setSelectedDurations([]);
    setMaxPrice('');
    setSortBy('createdAt_desc');
    setPage(1);
    setSearchParams({});
  };

  const filterPanel = (
    <div className="space-y-6">
      {/* Search within shop */}
      <div>
        <label className="block text-xs font-medium text-[#A1A1AA] mb-2">Filter by keyword</label>
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search products"
          className="w-full h-9 px-3 rounded-[8px] bg-[#1F1F26] border border-white/10 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
        />
      </div>

      {/* Categories */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-[#A1A1AA]">Categories</span>
          {selectedCats.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedCats([])}
              className="text-[11px] text-[#4ADE80] hover:underline"
            >
              Reset
            </button>
          )}
        </div>
        {activeCategoryChoices.length === 0 ? (
          <p className="text-xs text-[#71717A]">All configured categories will appear as products go live.</p>
        ) : (
          <div className="space-y-1.5">
            {activeCategoryChoices.map((cat) => {
              const checked = selectedCats.includes(cat.value);
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => toggleCategory(cat.value)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-xs border transition-colors ${
                    checked
                      ? 'bg-[#00C853]/15 border-[#00C853] text-[#F4F4F5]'
                      : 'bg-[#16161A] border-white/[0.06] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  <span className="truncate">{cat.shortLabel}</span>
                  <span className="font-mono sk-tabular text-[#71717A]">{cat.count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Purchase Durations */}
      <div>
        <span className="text-xs font-medium text-[#A1A1AA] block mb-2">Access durations</span>
        <div className="space-y-1.5">
          {Object.entries(DURATION_OPTIONS_META).map(([dur, meta]) => {
            const checked = selectedDurations.includes(dur);
            return (
              <button
                key={dur}
                type="button"
                onClick={() => toggleDuration(dur)}
                className={`w-full text-left px-3 py-2 rounded-[8px] text-xs border transition-colors ${
                  checked
                    ? 'bg-[#00C853]/15 border-[#00C853] text-[#F4F4F5]'
                    : 'bg-[#16161A] border-white/[0.06] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Price Ceiling */}
      <div>
        <span className="text-xs font-medium text-[#A1A1AA] block mb-2">Price ceiling</span>
        <div className="space-y-1.5">
          {PRICE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setMaxPrice(preset.value);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 rounded-[8px] text-xs border transition-colors ${
                maxPrice === preset.value
                  ? 'bg-[#00C853]/15 border-[#00C853] text-[#F4F4F5]'
                  : 'bg-[#16161A] border-white/[0.06] text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <Button variant="secondary" size="sm" className="w-full" onClick={clearFilters}>
        Clear all filters
      </Button>
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-white/[0.08]">
        <div>
          <MaskedReveal>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">
              Explore digital products
            </h1>
          </MaskedReveal>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Company-managed software, AI utilities, codebases, design kits, and educational resources.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden h-9 px-3 rounded-[8px] bg-[#16161A] border border-white/10 text-xs font-medium text-[#F4F4F5] inline-flex items-center gap-1.5"
          >
            <HiAdjustments className="w-4 h-4" />
            <span>Filters</span>
          </button>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-[8px] bg-[#16161A] border border-white/10 text-xs font-medium text-[#F4F4F5] focus:outline-none focus:border-[#00C853]"
          >
            <option value="createdAt_desc">Newest first</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 bg-[#16161A] border border-white/[0.08] rounded-[12px] p-5 sticky top-24">
          {filterPanel}
        </aside>

        {/* Results Grid */}
        <div className="lg:col-span-9 space-y-6">
          <div className="flex items-center justify-between text-xs text-[#71717A]">
            <span className="font-mono sk-tabular">
              {totalCount} {totalCount === 1 ? 'product' : 'products'} available
            </span>
            <Link to="/bundles" className="text-[#4ADE80] hover:underline">
              Looking for bundles? →
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <CardSkeleton key={n} />
              ))}
            </div>
          ) : isError ? (
            <EmptyState
              icon={HiRefresh}
              title="Unable to load catalog"
              description="Catalog request failed. Check your connection and retry."
              action={
                <Button size="sm" variant="secondary" onClick={() => refetch()}>
                  Retry
                </Button>
              }
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon={HiCube}
              title="No matching products"
              description="Try clearing active category, duration, or price filters."
              action={
                <Button size="sm" variant="secondary" onClick={clearFilters}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {products.map((product, idx) => (
                  <ScrollReveal key={product._id} delay={Math.min(idx * 0.04, 0.2)}>
                    <ProductCard product={product} />
                  </ScrollReveal>
                ))}
              </div>
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                onPageChange={(next) => {
                  setPage(next);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close filters"
            className="fixed inset-0 bg-black/70 cursor-default"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative ml-auto w-full max-w-xs bg-[#0A0A0C] border-l border-white/[0.1] h-full overflow-y-auto p-5 z-10">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-white/[0.08]">
              <span className="text-sm font-semibold text-[#F4F4F5]">Filters</span>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="p-1.5 rounded-[6px] text-[#71717A] hover:text-[#F4F4F5]"
              >
                <HiX className="w-4 h-4" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductList;
