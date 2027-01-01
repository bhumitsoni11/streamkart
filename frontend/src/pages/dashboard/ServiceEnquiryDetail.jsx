import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import {
  HiArrowLeft,
  HiOutlineCloudUpload,
  HiOutlineDocumentDownload,
  HiOutlineExclamationCircle,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { SkeletonBlock } from '../../components/ui/Skeleton';
import { MaskedReveal } from '../../components/motion/KineticMotion';
import {
  getEnquiryAttachmentDownloadUrl,
  getMyServiceEnquiryDetail,
  uploadEnquiryAttachment,
} from '../../services/serviceCatalog.service';

const STATUS_VARIANTS = {
  submitted: 'info',
  under_review: 'primary',
  info_requested: 'warning',
  quoted: 'success',
  closed: 'default',
  cancelled: 'danger',
};

const ServiceEnquiryDetail = () => {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingAttId, setDownloadingAttId] = useState(null);

  const { data: res, isLoading, isError } = useQuery({
    queryKey: ['myServiceEnquiryDetail', id],
    queryFn: async () => await getMyServiceEnquiryDetail(id),
    enabled: Boolean(id),
  });

  const enquiry = res?.data;

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !enquiry?._id) return;

    setUploading(true);
    try {
      await uploadEnquiryAttachment(enquiry._id, file);
      toast.success('Attachment uploaded securely.');
      queryClient.invalidateQueries({ queryKey: ['myServiceEnquiryDetail', id] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Attachment upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadAttachment = async (att) => {
    try {
      setDownloadingAttId(att._id);
      const urlRes = await getEnquiryAttachmentDownloadUrl(enquiry._id, att._id);
      const { downloadUrl, filename } = urlRes?.data || {};
      if (!downloadUrl) throw new Error('Download URL unavailable');

      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      if (filename) anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to download attachment');
    } finally {
      setDownloadingAttId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-10 w-64" />
        <SkeletonBlock className="h-44 w-full" />
        <SkeletonBlock className="h-36 w-full" />
      </div>
    );
  }

  if (isError || !enquiry) {
    return (
      <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-8 text-center space-y-4">
        <HiOutlineExclamationCircle className="w-8 h-8 text-[#EF4444] mx-auto" />
        <p className="text-sm text-[#FCA5A5]">Unable to load enquiry details.</p>
        <Link to="/dashboard/services/enquiries">
          <Button variant="secondary" size="sm">Back to Service Enquiries</Button>
        </Link>
      </div>
    );
  }

  const dynamicEntries = Object.entries(enquiry.dynamicAnswers || {});
  const fieldLabels = new Map(
    (enquiry.service?.enquiryFieldSchema || []).map((f) => [f.key, f.label])
  );
  const canAttachMore = !['closed', 'cancelled'].includes(enquiry.status);

  return (
    <div className="space-y-6 max-w-5xl">
      <Link
        to="/dashboard/services/enquiries"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
      >
        <HiArrowLeft className="w-3.5 h-3.5" /> Back to My Service Enquiries
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-xs font-mono text-[#A78BFA] mb-1">{enquiry.enquiryNumber}</p>
          <MaskedReveal>
            <h1 className="text-2xl font-bold text-[#F4F4F5] tracking-tight">
              {enquiry.projectTitle}
            </h1>
          </MaskedReveal>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Service:{' '}
            <Link
              to={`/services/${enquiry.service?.slug || enquiry.serviceSlugSnapshot}`}
              className="text-[#A78BFA] hover:underline"
            >
              {enquiry.service?.title || enquiry.serviceTitleSnapshot}
            </Link>{' '}
            · Submitted {dayjs(enquiry.createdAt).format('MMM DD, YYYY HH:mm')}
          </p>
        </div>

        <Badge variant={STATUS_VARIANTS[enquiry.status] || 'default'}>
          {enquiry.status?.replace('_', ' ')}
        </Badge>
      </div>

      {/* Summary & Metadata */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#F4F4F5]">Requirements Summary</h2>
        <p className="text-sm text-[#A1A1AA] whitespace-pre-line leading-relaxed">
          {enquiry.requirementsSummary}
        </p>

        {(enquiry.targetTimeline || enquiry.budgetPreference) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.06] text-xs">
            {enquiry.targetTimeline && (
              <div>
                <span className="text-[#71717A] block mb-0.5">Target Timeline</span>
                <span className="text-[#F4F4F5] font-medium">{enquiry.targetTimeline}</span>
              </div>
            )}
            {enquiry.budgetPreference && (
              <div>
                <span className="text-[#71717A] block mb-0.5">Budget Preference</span>
                <span className="text-[#F4F4F5] font-medium">{enquiry.budgetPreference}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dynamic Service-Specific Answers */}
      {dynamicEntries.length > 0 && (
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Service Specification Inputs</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {dynamicEntries.map(([key, val]) => (
              <div
                key={key}
                className="p-3.5 rounded-lg bg-[#0F0F12] border border-white/[0.06] text-xs"
              >
                <span className="text-[#71717A] block mb-1">
                  {fieldLabels.get(key) || key}
                </span>
                <p className="text-[#F4F4F5] break-words">{String(val)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Private Attachments */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F4F5]">
              Private Requirement Files ({enquiry.attachments?.length || 0})
            </h2>
            <p className="text-xs text-[#71717A] mt-0.5">
              Stored privately in Cloudflare R2 and served via temporary signed links.
            </p>
          </div>
          {canAttachMore && (
            <>
              <input
                type="file"
                ref={fileInputRef}
                accept=".pdf,.zip,.png,.jpg,.jpeg,.webp,.txt,.json,.md"
                onChange={handleUploadAttachment}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                loading={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <HiOutlineCloudUpload className="w-4 h-4" /> Attach File
              </Button>
            </>
          )}
        </div>

        {!enquiry.attachments || enquiry.attachments.length === 0 ? (
          <p className="text-xs text-[#71717A]">No attachments uploaded for this enquiry.</p>
        ) : (
          <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-lg bg-[#0F0F12]">
            {enquiry.attachments.map((att) => (
              <div
                key={att._id}
                className="p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#F4F4F5] truncate">{att.originalFilename}</p>
                  <p className="text-[#71717A] font-mono">
                    {(Number(att.fileSize || 0) / 1024).toFixed(1)} KB · {att.mimeType}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={downloadingAttId === att._id}
                  onClick={() => handleDownloadAttachment(att)}
                >
                  <HiOutlineDocumentDownload className="w-4 h-4" /> Download
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Status Timeline */}
      {enquiry.statusHistory?.length > 0 && (
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Status Timeline</h2>
          <div className="space-y-2.5">
            {enquiry.statusHistory.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-[#0F0F12] border border-white/[0.06] text-xs"
              >
                <div>
                  <span className="font-semibold text-[#F4F4F5] capitalize">
                    {String(item.status || '').replace('_', ' ')}
                  </span>
                  {item.note && <p className="text-[#A1A1AA] mt-0.5">{item.note}</p>}
                </div>
                <span className="font-mono text-[#71717A]">
                  {dayjs(item.changedAt).format('MMM DD, YYYY HH:mm')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ServiceEnquiryDetail;
