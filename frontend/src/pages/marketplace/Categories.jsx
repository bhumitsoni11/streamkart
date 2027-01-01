import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { HiArrowRight, HiTag } from 'react-icons/hi';
import ProductCard from '../../components/cards/ProductCard';
import Pagination from '../../components/ui/Pagination';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useProducts } from '../../hooks/useProducts';
import { getPublicStats } from '../../services/public.service';
import { D2C_CATEGORY_CATALOG, getCategoryMeta } from '../../utils/catalog';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';

const Categories = () => {
  const { slug } = useParams();
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('createdAt_desc');

  const { data: statsRes, isLoading: statsLoading } = useQuery({
    queryKey: ['publicStats'],
    queryFn: async () => await getPublicStats(),
  });

  const categoryCounts = statsRes?.data?.categories || {};

  const { data: prodRes, isLoading: productsLoading } = useProducts(
    slug ? `category=${encodeURIComponent(slug)}&page=${page}&limit=12&sort=${sortBy}` : 'limit=1',
    { enabled: Boolean(slug) }
  );

  if (slug) {
    const meta = getCategoryMeta(slug);
    const products = prodRes?.data || [];
    const totalPages = prodRes?.pagination?.pages || 1;

    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
          <div>
            <Link to="/categories" className="text-xs text-[#4ADE80] hover:underline">
              ← All categories
            </Link>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5] mt-2">
              {meta.label}
            </h1>
            <p className="text-sm text-[#A1A1AA] mt-1">{meta.description}</p>
          </div>

          <select
            aria-label="Sort category products"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-[8px] bg-[#16161A] border border-white/10 text-xs font-medium text-[#F4F4F5] focus:outline-none focus:border-[#00C853] self-start sm:self-auto"
          >
            <option value="createdAt_desc">Newest first</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
          </select>
        </div>

        {productsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <CardSkeleton key={n} />
            ))}
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            icon={HiTag}
            title={`No products in ${meta.label}`}
            description="This category does not have active products yet."
            action={
              <Link to="/products">
                <Button variant="secondary" size="sm">
                  Browse all products
                </Button>
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {products.map((product) => (
                <ProductCard key={product._id} product={product} />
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
    );
  }

  const activeCategories = D2C_CATEGORY_CATALOG.map((cat) => ({
    ...cat,
    count: Number(categoryCounts[cat.value] || 0),
  })).filter((c) => c.count > 0);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-white/[0.08]">
        <MaskedReveal>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">Categories</h1>
        </MaskedReveal>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Explore active direct-to-consumer digital categories managed by StreamKart.
        </p>
      </div>

      {statsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : activeCategories.length === 0 ? (
        <EmptyState
          icon={HiTag}
          title="No active categories populated yet"
          description="Categories appear automatically as products are published."
          action={
            <Link to="/products">
              <Button variant="secondary" size="sm">
                View catalog
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {activeCategories.map((cat, idx) => (
            <ScrollReveal key={cat.value} delay={Math.min(idx * 0.04, 0.2)}>
              <Link
                to={`/categories/${cat.value}`}
                className="group h-full bg-[#16161A] border border-white/[0.08] hover:border-[#00C853]/50 rounded-[12px] p-6 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-1"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <h2 className="text-base font-semibold text-[#F4F4F5] group-hover:text-[#4ADE80] transition-colors">{cat.label}</h2>
                    <span className="font-mono sk-tabular text-xs px-2.5 py-0.5 rounded-[4px] bg-[#1F1F26] border border-white/[0.08] text-[#A1A1AA]">
                      {cat.count}
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">{cat.description}</p>
                </div>
                <span className="text-xs font-medium text-[#4ADE80] inline-flex items-center gap-1">
                  Browse category <HiArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </ScrollReveal>
          ))}
        </div>
      )}
    </div>
  );
};

export default Categories;
