import { Link } from 'react-router-dom';
import { HiArrowRight, HiBriefcase, HiCheck } from 'react-icons/hi';
import Button from '../../components/ui/Button';
import { PLANNED_SERVICES } from '../../utils/catalog';

const Services = () => (
  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
    <div className="max-w-3xl space-y-4">
      <span className="inline-block px-2.5 py-1 rounded-[6px] bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-[#C4B5FD] text-xs font-mono">
        Upcoming vertical · Quotation workflow releasing next
      </span>
      <h1 className="text-3xl sm:text-4xl font-semibold text-[#F4F4F5]">
        StreamKart Engineering & Creative Services
      </h1>
      <p className="text-base text-[#A1A1AA] leading-relaxed">
        In addition to ready-to-deploy digital tools, StreamKart will offer scope-driven custom services delivered with transparent admin-controlled quotations and milestone payments.
      </p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {PLANNED_SERVICES.map((service) => (
        <div
          key={service.slug}
          className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 flex flex-col justify-between gap-4"
        >
          <div className="space-y-2">
            <div className="h-9 w-9 rounded-[8px] bg-[#1F1F26] border border-white/[0.08] flex items-center justify-center text-[#A78BFA]">
              <HiBriefcase className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[#F4F4F5] pt-1">{service.title}</h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{service.summary}</p>
          </div>
          <span className="text-xs font-mono text-[#71717A]">Custom quotation pricing</span>
        </div>
      ))}
    </div>

    <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-[#F4F4F5]">
          Structured delivery workflow
        </h2>
        <div className="flex flex-wrap gap-4 text-xs text-[#A1A1AA] pt-1">
          {['Enquiry', 'Admin Quotation', 'Customer Approval', 'Razorpay Milestone', 'Project Delivery'].map(
            (step) => (
              <span key={step} className="inline-flex items-center gap-1.5">
                <HiCheck className="w-3.5 h-3.5 text-emerald-400" />
                {step}
              </span>
            )
          )}
        </div>
      </div>

      <Link to="/contact" className="flex-shrink-0">
        <Button size="md" variant="primary">
          <span>Reach out for early inquiries</span>
          <HiArrowRight className="w-4 h-4" />
        </Button>
      </Link>
    </div>
  </div>
);

export default Services;
