import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  HiArrowRight,
  HiOutlineBriefcase,
  HiOutlineClock,
  HiOutlineExclamationCircle,
  HiSearch,
  HiCheckCircle,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Pagination from '../../components/ui/Pagination';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import {
  getPublicServiceCategories,
  getPublicServices,
} from '../../services/serviceCatalog.service';
import useAuthStore from '../../store/authStore';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';

const Services = () => {
  const { isAuthenticated } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get('category') || ''
  );
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(parseInt(searchParams.get('page'), 10) || 1);

  const { data: catRes, isLoading: catsLoading } = useQuery({
    queryKey: ['publicServiceCategories'],
    queryFn: async () => await getPublicServiceCategories(),
  });

  const {
    data: svcRes,
    isLoading: servicesLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['publicServices', selectedCategory, searchInput, page],
    queryFn: async () =>
      await getPublicServices({
        page,
        limit: 9,
        ...(selectedCategory ? { category: selectedCategory } : {}),
        ...(searchInput.trim() ? { search: searchInput.trim() } : {}),
      }),
  });

  const categories = catRes?.data || [];
  const services = svcRes?.data || [];
  const pagination = svcRes?.pagination || { page: 1, pages: 1, total: 0 };

  const handleCategoryChange = (slug) => {
    setSelectedCategory(slug);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (slug) next.set('category', slug);
    else next.delete('category');
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleSearchChange = (value) => {
    setSearchInput(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('search', value.trim());
    else next.delete('search');
    next.set('page', '1');
    setSearchParams(next);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      {/* Header */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pb-8 border-b border-white/[0.08]">
        <div className="lg:col-span-8 space-y-3">
          <MaskedReveal>
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853]">
              StreamKart Custom Engineering
            </p>
          </MaskedReveal>
          <MaskedReveal delay={0.04}>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#F4F4F5] tracking-tight leading-[1.15]">
              Technical &amp; Creative Services
            </h1>
          </MaskedReveal>
          <ScrollReveal delay={0.08} y={12}>
            <p className="text-sm sm:text-base text-[#A1A1AA] max-w-2xl leading-relaxed">
              Submit custom requirements directly to the StreamKart engineering team. Every service engagement moves from enquiry to a custom admin-prepared quotation tailored to your exact scope.
            </p>
          </ScrollReveal>
        </div>

        <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
          {isAuthenticated ? (
            <Link to="/dashboard/services/enquiries">
              <Button variant="secondary" size="md">
                My Service Enquiries
              </Button>
            </Link>
          ) : (
            <Link to="/login?redirect=/services">
              <Button variant="secondary" size="md">
                Sign in to track enquiries
              </Button>
            </Link>
          )}
        </div>
      </section>

      {/* Workflow Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          '1. Select Service',
          '2. Submit Requirements',
          '3. Receive Custom Quote',
          '4. Approve & Pay',
          '5. Track Project Delivery',
        ].map((step) => (
          <div
            key={step}
            className="bg-[#16161A] border border-white/[0.08] rounded-lg px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#A1A1AA]"
          >
            <HiCheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-medium truncate">{step}</span>
          </div>
        ))}
      </section>

      {/* Search + Category Pills */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search services (e.g. website, AI, domain setup)..."
              className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
            />
          </div>
          <span className="text-xs font-mono text-[#71717A] sk-tabular">
            {servicesLoading ? 'Loading...' : `${pagination.total || 0} active services`}
          </span>
        </div>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleCategoryChange('')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              selectedCategory === ''
                ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
            }`}
          >
            All Categories
          </button>

          {!catsLoading &&
            categories.map((cat) => {
              const active = selectedCategory === cat.slug || selectedCategory === cat._id;
              return (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.slug)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                      : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
                  }`}
                >
                  {cat.name}
                  {typeof cat.activeServiceCount === 'number' && (
                    <span className="ml-1.5 font-mono opacity-75">
                      ({cat.activeServiceCount})
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </section>

      {/* Service Grid */}
      {servicesLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : isError ? (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-8 text-center space-y-4">
          <HiOutlineExclamationCircle className="w-8 h-8 text-[#EF4444] mx-auto" />
          <p className="text-sm text-[#FCA5A5]">Unable to load StreamKart services.</p>
          <Button variant="secondary" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          icon={HiOutlineBriefcase}
          title="No services match your filters"
          description="No active service listings matched this category or search term. Admins can publish services from the Admin Console."
          action={
            selectedCategory || searchInput ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchInput('');
                  setSelectedCategory('');
                  setSearchParams(new URLSearchParams());
                }}
              >
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {services.map((service, idx) => {
              const cover = service.images?.[0] || '';
              return (
                <ScrollReveal key={service._id} delay={Math.min(idx * 0.05, 0.25)}>
                  <Link
                    to={`/services/${service.slug}`}
                    className="group h-full bg-[#16161A] border border-white/[0.08] hover:border-[#00C853]/45 rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-1"
                  >
                    <div>
                      <div className="aspect-[16/9] bg-[#0F0F12] border-b border-white/[0.06] overflow-hidden relative">
                        {cover ? (
                          <img
                            src={cover}
                            alt={service.title}
                            className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#4ADE80]">
                            <HiOutlineBriefcase className="w-8 h-8 opacity-65" />
                          </div>
                        )}
                        {service.featured && (
                          <span className="absolute top-3 left-3 px-2 py-0.5 rounded-[6px] bg-[#00C853] text-[#050A06] font-semibold text-[11px] font-medium">
                            Featured
                          </span>
                        )}
                      </div>

                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="default">
                            {service.category?.name || 'Service'}
                          </Badge>
                          {service.estimatedTimeline && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#71717A]">
                              <HiOutlineClock className="w-3.5 h-3.5" />
                              {service.estimatedTimeline}
                            </span>
                          )}
                        </div>

                        <h2 className="text-lg font-semibold text-[#F4F4F5] group-hover:text-[#4ADE80] transition-colors">
                          {service.title}
                        </h2>

                        <p className="text-sm text-[#A1A1AA] line-clamp-2 leading-relaxed">
                          {service.shortDescription || service.description}
                        </p>

                        {Array.isArray(service.deliverables) && service.deliverables.length > 0 && (
                          <p className="text-xs font-mono text-[#71717A] pt-1">
                            {service.deliverables.length} deliverables · Custom quotation
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-5 py-3.5 border-t border-white/[0.06] flex items-center justify-between text-xs font-medium text-[#4ADE80]">
                      <span>View scope &amp; request quote</span>
                      <HiArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </div>
                  </Link>
                </ScrollReveal>
              );
            })}
          </div>

          {pagination.pages > 1 && (
            <Pagination
              currentPage={pagination.page}
              totalPages={pagination.pages}
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </div>
  );
};

export default Services;
