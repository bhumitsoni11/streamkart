import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HiCollection, HiRefresh } from 'react-icons/hi';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import BundleCard from '../../components/cards/BundleCard';
import Pagination from '../../components/ui/Pagination';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';

const Bundles = () => {
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('createdAt_desc');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['publicBundles', page, sortBy],
    queryFn: async () => await api.get(`/bundles?page=${page}&limit=12&sort=${sortBy}`),
  });

  const bundles = data?.data || [];
  const totalPages = data?.pagination?.pages || 1;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div>
          <MaskedReveal>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">Curated bundles</h1>
          </MaskedReveal>
          <p className="text-sm text-[#A1A1AA] mt-1">
            StreamKart-packaged digital product suites with unified duration pricing.
          </p>
        </div>

        <select
          aria-label="Sort bundles"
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

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={HiRefresh}
          title="Unable to load bundles"
          description="Could not fetch bundle catalog right now."
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      ) : bundles.length === 0 ? (
        <EmptyState
          icon={HiCollection}
          title="No active bundles published yet"
          description="Explore individual software, developer utilities, and digital resources instead."
          action={
            <Link to="/products">
              <Button size="sm">Browse products</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {bundles.map((bundle, idx) => (
              <ScrollReveal key={bundle._id} delay={Math.min(idx * 0.05, 0.2)}>
                <BundleCard bundle={bundle} />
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
  );
};

export default Bundles;
