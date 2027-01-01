import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  HiArrowRight,
  HiOutlineBriefcase,
  HiOutlineExclamationCircle,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Pagination from '../../components/ui/Pagination';
import EmptyState from '../../components/ui/EmptyState';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { MaskedReveal } from '../../components/motion/KineticMotion';
import { getMyServiceEnquiries } from '../../services/serviceCatalog.service';

const STATUS_FILTERS = [
  { id: 'all', label: 'All Enquiries' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'under_review', label: 'Under Review' },
  { id: 'info_requested', label: 'Info Requested' },
  { id: 'quoted', label: 'Quoted' },
  { id: 'closed', label: 'Closed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const STATUS_VARIANTS = {
  submitted: 'info',
  under_review: 'primary',
  info_requested: 'warning',
  quoted: 'success',
  closed: 'default',
  cancelled: 'danger',
};

const ServiceEnquiries = () => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const { data: res, isLoading, isError, refetch } = useQuery({
    queryKey: ['myServiceEnquiries', statusFilter, page],
    queryFn: async () =>
      await getMyServiceEnquiries({ status: statusFilter, page, limit: 15 }),
  });

  const enquiries = res?.data || [];
  const pagination = res?.pagination || { page: 1, pages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
            Custom Services
          </p>
          <MaskedReveal>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
              My Service Enquiries
            </h1>
          </MaskedReveal>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Track submitted project briefs, uploaded documents, and review status.
          </p>
        </div>

        <Link to="/services">
          <Button size="sm">Request New Service Quote</Button>
        </Link>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setStatusFilter(f.id);
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              statusFilter === f.id
                ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} />
      ) : isError ? (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-8 text-center space-y-3">
          <HiOutlineExclamationCircle className="w-8 h-8 text-[#EF4444] mx-auto" />
          <p className="text-sm text-[#FCA5A5]">Failed to load your service enquiries.</p>
          <Button variant="secondary" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : enquiries.length === 0 ? (
        <EmptyState
          icon={HiOutlineBriefcase}
          title="No service enquiries yet"
          description="Browse StreamKart engineering & creative services and submit a project brief to request a custom quotation."
          action={
            <Link to="/services">
              <Button size="md">Explore Services</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
            {enquiries.map((enq) => (
              <Link
                key={enq._id}
                to={`/dashboard/services/enquiries/${enq._id}`}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1F1F26]/60 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-xs font-mono text-[#4ADE80]">
                      {enq.enquiryNumber}
                    </code>
                    <Badge variant={STATUS_VARIANTS[enq.status] || 'default'}>
                      {enq.status?.replace('_', ' ')}
                    </Badge>
                  </div>
                  <h2 className="text-base font-semibold text-[#F4F4F5] truncate">
                    {enq.projectTitle}
                  </h2>
                  <p className="text-xs text-[#A1A1AA]">
                    Service: {enq.service?.title || enq.serviceTitleSnapshot}
                    {enq.targetTimeline ? ` · Target: ${enq.targetTimeline}` : ''}
                    {enq.attachments?.length > 0
                      ? ` · ${enq.attachments.length} file${enq.attachments.length > 1 ? 's' : ''}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-mono text-[#71717A] sk-tabular">
                    {dayjs(enq.createdAt).format('MMM DD, YYYY')}
                  </span>
                  <HiArrowRight className="w-4 h-4 text-[#4ADE80]" />
                </div>
              </Link>
            ))}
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

export default ServiceEnquiries;
