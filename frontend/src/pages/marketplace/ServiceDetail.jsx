import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  HiArrowLeft,
  HiCheckCircle,
  HiChevronDown,
  HiOutlineBriefcase,
  HiOutlineClock,
  HiOutlineCloudUpload,
  HiOutlineDocumentText,
  HiOutlineTrash,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select, { Textarea } from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import {
  createServiceEnquiry,
  getPublicServiceDetail,
  uploadEnquiryAttachment,
} from '../../services/serviceCatalog.service';
import useAuthStore from '../../store/authStore';
import { ImageClipReveal, MaskedReveal } from '../../components/motion/KineticMotion';

const ServiceDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  // Quote Enquiry Form State
  const [projectTitle, setProjectTitle] = useState('');
  const [requirementsSummary, setRequirementsSummary] = useState('');
  const [targetTimeline, setTargetTimeline] = useState('');
  const [budgetPreference, setBudgetPreference] = useState('');
  const [dynamicAnswers, setDynamicAnswers] = useState({});
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedEnquiry, setSubmittedEnquiry] = useState(null);

  const {
    data: res,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['publicServiceDetail', slug],
    queryFn: async () => await getPublicServiceDetail(slug),
    enabled: Boolean(slug),
  });

  const service = res?.data;

  const handleDynamicChange = (key, value) => {
    setDynamicAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const handleFilePick = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    const combined = [...pendingFiles, ...picked].slice(0, 10);
    setPendingFiles(combined);
  };

  const handleSubmitEnquiry = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast('Please sign in to submit a service enquiry.');
      navigate(`/login?redirect=${encodeURIComponent(`/services/${slug}`)}`);
      return;
    }

    if (!service?._id) return;

    if (projectTitle.trim().length < 3) {
      return toast.error('Project title must be at least 3 characters.');
    }
    if (requirementsSummary.trim().length < 10) {
      return toast.error('Please describe your requirements (at least 10 characters).');
    }

    for (const field of service.enquiryFieldSchema || []) {
      const val = dynamicAnswers[field.key];
      if (field.required && (val === undefined || val === null || String(val).trim() === '')) {
        return toast.error(`Please fill required field: ${field.label}`);
      }
    }

    setIsSubmitting(true);
    try {
      const createRes = await createServiceEnquiry({
        serviceId: service._id,
        projectTitle: projectTitle.trim(),
        requirementsSummary: requirementsSummary.trim(),
        targetTimeline: targetTimeline.trim(),
        budgetPreference: budgetPreference.trim(),
        dynamicAnswers,
      });

      const created = createRes?.data;
      if (!created?._id) {
        throw new Error('Enquiry creation failed.');
      }

      const failedAttachments = [];
      for (const file of pendingFiles) {
        try {
          await uploadEnquiryAttachment(created._id, file);
        } catch (attErr) {
          failedAttachments.push(
            `${file.name}: ${attErr?.response?.data?.message || 'upload failed'}`
          );
        }
      }

      setSubmittedEnquiry(created);
      setProjectTitle('');
      setRequirementsSummary('');
      setTargetTimeline('');
      setBudgetPreference('');
      setDynamicAnswers({});
      setPendingFiles([]);

      if (failedAttachments.length > 0) {
        toast.error(
          `Enquiry saved, but ${failedAttachments.length} attachment(s) failed to upload. You can retry from Enquiry Details.`
        );
      } else {
        toast.success(`Enquiry ${created.enquiryNumber} submitted.`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Unable to submit enquiry');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Spinner size="xl" />
      </div>
    );
  }

  if (isError || !service) {
    return (
      <div className="max-w-lg mx-auto text-center py-28 px-4 space-y-4">
        <h1 className="text-2xl font-semibold text-[#F4F4F5]">Service not available</h1>
        <p className="text-sm text-[#A1A1AA]">
          This service listing may have been unpublished or moved.
        </p>
        <Link to="/services">
          <Button size="md">Back to Services</Button>
        </Link>
      </div>
    );
  }

  const images = Array.isArray(service.images) ? service.images : [];
  const activeImg = images[activeImageIdx] || images[0] || '';
  const dynamicFields = service.enquiryFieldSchema || [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <Link
        to="/services"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
      >
        <HiArrowLeft className="w-3.5 h-3.5" /> Back to Services
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left — Service Overview, Deliverables, Process & FAQs */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">{service.category?.name || 'Service'}</Badge>
              {service.estimatedTimeline && (
                <Badge variant="default">
                  <HiOutlineClock className="w-3.5 h-3.5" />
                  Est. {service.estimatedTimeline}
                </Badge>
              )}
              <Badge variant="default">Custom Quotation</Badge>
            </div>

            <MaskedReveal>
              <h1 className="text-3xl sm:text-4xl font-bold text-[#F4F4F5] tracking-tight">
                {service.title}
              </h1>
            </MaskedReveal>

            {service.shortDescription && (
              <p className="text-base text-[#A1A1AA] leading-relaxed">
                {service.shortDescription}
              </p>
            )}
          </div>

          {/* Gallery */}
          {images.length > 0 && (
            <ImageClipReveal className="space-y-3">
              <div className="aspect-[16/9] bg-[#0F0F12] border border-white/[0.08] rounded-xl overflow-hidden">
                <img
                  src={activeImg}
                  alt={service.title}
                  className="w-full h-full object-cover"
                />
              </div>
              {images.length > 1 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {images.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`h-16 w-24 rounded-lg border overflow-hidden shrink-0 ${
                        idx === activeImageIdx
                          ? 'border-[#00C853]'
                          : 'border-white/[0.08] opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </ImageClipReveal>
          )}

          {/* Description */}
          {service.description && (
            <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-2">
              <h2 className="text-base font-semibold text-[#F4F4F5]">Overview &amp; Scope</h2>
              <p className="text-sm text-[#A1A1AA] whitespace-pre-line leading-relaxed">
                {service.description}
              </p>
            </section>
          )}

          {/* Deliverables & Scope Highlights */}
          {(service.deliverables?.length > 0 || service.scopeHighlights?.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {service.deliverables?.length > 0 && (
                <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-3">
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">Included Deliverables</h2>
                  <ul className="space-y-2">
                    {service.deliverables.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#A1A1AA]">
                        <HiCheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {service.scopeHighlights?.length > 0 && (
                <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-3">
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">Scope Coverage</h2>
                  <ul className="space-y-2">
                    {service.scopeHighlights.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#A1A1AA]">
                        <HiOutlineBriefcase className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Delivery Process */}
          {service.processSteps?.length > 0 && (
            <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
              <h2 className="text-sm font-semibold text-[#F4F4F5]">Execution Process</h2>
              <div className="space-y-3">
                {service.processSteps.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3.5 p-3.5 rounded-lg bg-[#0F0F12] border border-white/[0.06]"
                  >
                    <span className="w-6 h-6 rounded-md bg-[#00C853]/15 border border-[#00C853]/30 text-[#86EFAC] text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                      {step.stepNumber || idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[#F4F4F5]">{step.title}</p>
                      <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">{step.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* What We Need From You */}
          {service.customerRequirements?.length > 0 && (
            <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-3">
              <h2 className="text-sm font-semibold text-[#F4F4F5]">Prerequisites From Customer</h2>
              <ul className="space-y-1.5 text-xs text-[#A1A1AA] list-disc pl-5">
                {service.customerRequirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </section>
          )}

          {/* FAQs */}
          {service.faqs?.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-[#F4F4F5]">Frequently Asked Questions</h2>
              <div className="divide-y divide-white/[0.08] bg-[#16161A] border border-white/[0.08] rounded-xl overflow-hidden">
                {service.faqs.map((faq, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div key={idx}>
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-sm font-medium text-[#F4F4F5] hover:bg-[#1F1F26]/50 transition-colors"
                      >
                        <span>{faq.question}</span>
                        <HiChevronDown
                          className={`w-4 h-4 text-[#71717A] transition-transform ${
                            open ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {open && (
                        <div className="px-5 pb-4 text-xs text-[#A1A1AA] leading-relaxed">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right — Request a Quote Form */}
        <aside className="lg:col-span-5 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-7 sticky top-24 space-y-5">
          <div className="pb-4 border-b border-white/[0.08]">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-1">
              Request a Quote
            </p>
            <h2 className="text-lg font-semibold text-[#F4F4F5]">
              Submit Project Requirements
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-1">
              Our team reviews your brief and prepares an itemized custom quotation.
            </p>
          </div>

          {submittedEnquiry ? (
            <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-4">
              <div className="flex items-start gap-3">
                <HiCheckCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#F4F4F5]">
                    Enquiry {submittedEnquiry.enquiryNumber} Submitted
                  </p>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                    We have notified the StreamKart team. Track quotation updates inside your dashboard.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/dashboard/services/enquiries/${submittedEnquiry._id}`} className="flex-1">
                  <Button size="sm" className="w-full">View Enquiry Status</Button>
                </Link>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSubmittedEnquiry(null)}
                >
                  New Enquiry
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitEnquiry} className="space-y-4">
              <Input
                label="Project Title"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g. SaaS Marketing Site & Admin Portal"
                required
              />

              <Textarea
                label="Requirements Summary"
                rows={4}
                value={requirementsSummary}
                onChange={(e) => setRequirementsSummary(e.target.value)}
                placeholder="Describe goals, key user workflows, integrations, or problem statement..."
                required
              />

              {/* Dynamically Rendered Service Fields */}
              {dynamicFields.map((field) => {
                const value = dynamicAnswers[field.key] ?? '';
                if (field.type === 'textarea') {
                  return (
                    <Textarea
                      key={field.key}
                      label={`${field.label}${field.required ? ' *' : ''}`}
                      rows={3}
                      value={value}
                      onChange={(e) => handleDynamicChange(field.key, e.target.value)}
                      placeholder={field.placeholder || ''}
                      required={field.required}
                    />
                  );
                }
                if (field.type === 'select') {
                  return (
                    <Select
                      key={field.key}
                      label={`${field.label}${field.required ? ' *' : ''}`}
                      value={value}
                      onChange={(e) => handleDynamicChange(field.key, e.target.value)}
                      required={field.required}
                    >
                      <option value="">Select an option</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </Select>
                  );
                }
                return (
                  <Input
                    key={field.key}
                    type={
                      field.type === 'number'
                        ? 'number'
                        : field.type === 'url'
                        ? 'url'
                        : 'text'
                    }
                    label={`${field.label}${field.required ? ' *' : ''}`}
                    value={value}
                    onChange={(e) => handleDynamicChange(field.key, e.target.value)}
                    placeholder={field.placeholder || ''}
                    helperText={field.helperText || undefined}
                    required={field.required}
                  />
                );
              })}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Target Timeline (Optional)"
                  value={targetTimeline}
                  onChange={(e) => setTargetTimeline(e.target.value)}
                  placeholder="e.g. Launch in 3 weeks"
                />
                <Input
                  label="Budget Note (Optional)"
                  value={budgetPreference}
                  onChange={(e) => setBudgetPreference(e.target.value)}
                  placeholder="e.g. Flexible / INR range"
                />
              </div>

              {/* Secure Private File Attachments */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-medium text-[#A1A1AA] block">
                  Supporting Brief / Files (PDF, ZIP, PNG, JPG, TXT — max 25 MB each)
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-white/[0.14] bg-[#0F0F12] hover:border-[#00C853] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors">
                  <HiOutlineCloudUpload className="w-4 h-4 text-[#4ADE80]" />
                  <span>Attach requirement documents</span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.zip,.png,.jpg,.jpeg,.webp,.txt,.json,.md"
                    onChange={handleFilePick}
                    className="hidden"
                  />
                </label>

                {pendingFiles.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {pendingFiles.map((file, idx) => (
                      <li
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate text-[#F4F4F5]">
                          <HiOutlineDocumentText className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                          <span className="truncate">{file.name}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#71717A] hover:text-[#EF4444]"
                          aria-label={`Remove ${file.name}`}
                        >
                          <HiOutlineTrash className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {!isAuthenticated ? (
                <Link
                  to={`/login?redirect=${encodeURIComponent(`/services/${slug}`)}`}
                  className="block pt-1"
                >
                  <Button type="button" size="lg" className="w-full">
                    Sign in to Submit Enquiry
                  </Button>
                </Link>
              ) : (
                <Button
                  type="submit"
                  size="lg"
                  loading={isSubmitting}
                  className="w-full"
                >
                  Submit Enquiry &amp; Request Quote
                </Button>
              )}
            </form>
          )}
        </aside>
      </div>
    </div>
  );
};

export default ServiceDetail;
