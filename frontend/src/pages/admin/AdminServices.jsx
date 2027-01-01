import { useState, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import {
  HiPlus,
  HiSearch,
  HiOutlinePencil,
  HiOutlineTrash,
  HiOutlineUpload,
  HiOutlineDocumentDownload,
  HiOutlineBriefcase,
  HiOutlineTag,
  HiOutlineClipboardList,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select, { Textarea } from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable from '../../components/ui/DataTable';
import {
  createAdminService,
  createAdminServiceCategory,
  deleteAdminService,
  deleteAdminServiceCategory,
  getAdminServiceCategories,
  getAdminServiceEnquiries,
  getAdminServices,
  getEnquiryAttachmentDownloadUrl,
  updateAdminService,
  updateAdminServiceCategory,
  updateAdminServiceEnquiryStatus,
  updateAdminServiceStatus,
  uploadServiceCoverImage,
} from '../../services/serviceCatalog.service';

const emptyServiceForm = (defaultCatId = '') => ({
  title: '',
  slug: '',
  category: defaultCatId,
  shortDescription: '',
  description: '',
  estimatedTimeline: '',
  images: [],
  imageUrlInput: '',
  deliverablesText: '',
  scopeHighlightsText: '',
  customerRequirementsText: '',
  processSteps: [],
  faqs: [],
  enquiryFieldSchema: [],
  featured: false,
  isActive: true,
});

const emptyCategoryForm = () => ({
  name: '',
  slug: '',
  description: '',
  displayOrder: '0',
  isActive: true,
});

const ENQUIRY_STATUS_OPTIONS = [
  'submitted',
  'under_review',
  'info_requested',
  'quoted',
  'closed',
  'cancelled',
];

const AdminServices = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const imageInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState(
    ['catalogue', 'categories', 'enquiries'].includes(searchParams.get('tab'))
      ? searchParams.get('tab')
      : 'catalogue'
  );

  // Filters
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceCatFilter, setServiceCatFilter] = useState('');
  const [serviceStatusFilter, setServiceStatusFilter] = useState('all');

  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState('all');

  // Modals
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [serviceForm, setServiceForm] = useState(emptyServiceForm);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState(emptyCategoryForm);
  const [catToDelete, setCatToDelete] = useState(null);
  const [reassignTargetId, setReassignTargetId] = useState('');

  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [enqStatusInput, setEnqStatusInput] = useState('under_review');
  const [enqNoteInput, setEnqNoteInput] = useState('');
  const [enqAdminNotesInput, setEnqAdminNotesInput] = useState('');

  // Queries
  const { data: catRes, isLoading: catsLoading } = useQuery({
    queryKey: ['adminServiceCategories'],
    queryFn: async () => await getAdminServiceCategories(),
  });
  const categories = catRes?.data || [];

  const { data: svcRes, isLoading: svcsLoading } = useQuery({
    queryKey: ['adminServices', serviceSearch, serviceCatFilter, serviceStatusFilter],
    queryFn: async () =>
      await getAdminServices({
        limit: 100,
        ...(serviceSearch.trim() ? { search: serviceSearch.trim() } : {}),
        ...(serviceCatFilter ? { category: serviceCatFilter } : {}),
        ...(serviceStatusFilter !== 'all' ? { isActive: serviceStatusFilter } : {}),
      }),
  });
  const services = svcRes?.data || [];

  const { data: enqRes, isLoading: enqsLoading } = useQuery({
    queryKey: ['adminServiceEnquiries', enquirySearch, enquiryStatusFilter],
    queryFn: async () =>
      await getAdminServiceEnquiries({
        limit: 50,
        ...(enquirySearch.trim() ? { search: enquirySearch.trim() } : {}),
        ...(enquiryStatusFilter !== 'all' ? { status: enquiryStatusFilter } : {}),
      }),
  });
  const enquiries = enqRes?.data || [];

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  // Service Mutations
  const saveServiceMutation = useMutation({
    mutationFn: async ({ id, payload }) =>
      id ? await updateAdminService(id, payload) : await createAdminService(payload),
    onSuccess: () => {
      toast.success(editingService ? 'Service updated.' : 'Service published.');
      queryClient.invalidateQueries({ queryKey: ['adminServices'] });
      queryClient.invalidateQueries({ queryKey: ['adminServiceCategories'] });
      setServiceModalOpen(false);
      setEditingService(null);
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Failed to save service'),
  });

  const toggleServiceMutation = useMutation({
    mutationFn: async ({ id, isActive }) => await updateAdminServiceStatus(id, isActive),
    onSuccess: () => {
      toast.success('Service visibility updated.');
      queryClient.invalidateQueries({ queryKey: ['adminServices'] });
      queryClient.invalidateQueries({ queryKey: ['adminServiceCategories'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Status update failed'),
  });

  const deleteServiceMutation = useMutation({
    mutationFn: async (id) => await deleteAdminService(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Service updated.');
      setServiceToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['adminServices'] });
      queryClient.invalidateQueries({ queryKey: ['adminServiceCategories'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Delete failed'),
  });

  // Category Mutations
  const saveCatMutation = useMutation({
    mutationFn: async ({ id, payload }) =>
      id ? await updateAdminServiceCategory(id, payload) : await createAdminServiceCategory(payload),
    onSuccess: () => {
      toast.success(editingCat ? 'Category updated.' : 'Category created.');
      queryClient.invalidateQueries({ queryKey: ['adminServiceCategories'] });
      setCatModalOpen(false);
      setEditingCat(null);
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Failed to save category'),
  });

  const deleteCatMutation = useMutation({
    mutationFn: async ({ id, reassignTo }) =>
      await deleteAdminServiceCategory(id, reassignTo),
    onSuccess: (res) => {
      toast.success(res?.message || 'Category removed.');
      setCatToDelete(null);
      setReassignTargetId('');
      queryClient.invalidateQueries({ queryKey: ['adminServiceCategories'] });
      queryClient.invalidateQueries({ queryKey: ['adminServices'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Cannot delete category'),
  });

  // Enquiry Triage Mutation
  const updateEnqMutation = useMutation({
    mutationFn: async ({ id, payload }) => await updateAdminServiceEnquiryStatus(id, payload),
    onSuccess: (res) => {
      toast.success('Enquiry status updated.');
      setSelectedEnquiry(res?.data || null);
      queryClient.invalidateQueries({ queryKey: ['adminServiceEnquiries'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Failed to update enquiry'),
  });

  // Handlers
  const openCreateService = () => {
    setEditingService(null);
    setServiceForm(emptyServiceForm(categories[0]?._id || ''));
    setServiceModalOpen(true);
  };

  const openEditService = (svc) => {
    setEditingService(svc);
    setServiceForm({
      title: svc.title || '',
      slug: svc.slug || '',
      category: typeof svc.category === 'object' ? svc.category?._id || '' : svc.category || '',
      shortDescription: svc.shortDescription || '',
      description: svc.description || '',
      estimatedTimeline: svc.estimatedTimeline || '',
      images: Array.isArray(svc.images) ? svc.images : [],
      imageUrlInput: '',
      deliverablesText: (svc.deliverables || []).join('\n'),
      scopeHighlightsText: (svc.scopeHighlights || []).join('\n'),
      customerRequirementsText: (svc.customerRequirements || []).join('\n'),
      processSteps: Array.isArray(svc.processSteps) ? svc.processSteps : [],
      faqs: Array.isArray(svc.faqs) ? svc.faqs : [],
      enquiryFieldSchema: (svc.enquiryFieldSchema || []).map((f) => ({
        key: f.key || '',
        label: f.label || '',
        type: f.type || 'text',
        required: Boolean(f.required),
        optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
        placeholder: f.placeholder || '',
      })),
      featured: Boolean(svc.featured),
      isActive: svc.isActive !== false,
    });
    setServiceModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImg(true);
    try {
      const res = await uploadServiceCoverImage(file, editingService?._id || 'catalog');
      const url = res?.data?.publicUrl;
      if (!url) throw new Error('R2 did not return publicUrl');
      setServiceForm((prev) => ({ ...prev, images: [...prev.images, url] }));
      toast.success('Service image uploaded to Cloudflare R2');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleServiceSubmit = (e) => {
    e.preventDefault();
    if (!serviceForm.title.trim()) return toast.error('Service title is required');
    if (!serviceForm.category) return toast.error('Select a service category');

    const splitLines = (txt) =>
      txt
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

    const payload = {
      title: serviceForm.title.trim(),
      ...(serviceForm.slug.trim() ? { slug: serviceForm.slug.trim() } : {}),
      category: serviceForm.category,
      shortDescription: serviceForm.shortDescription.trim(),
      description: serviceForm.description.trim(),
      estimatedTimeline: serviceForm.estimatedTimeline.trim(),
      images: serviceForm.images,
      deliverables: splitLines(serviceForm.deliverablesText),
      scopeHighlights: splitLines(serviceForm.scopeHighlightsText),
      customerRequirements: splitLines(serviceForm.customerRequirementsText),
      processSteps: serviceForm.processSteps
        .filter((s) => s.title?.trim() && s.description?.trim())
        .map((s, idx) => ({
          stepNumber: idx + 1,
          title: s.title.trim(),
          description: s.description.trim(),
        })),
      faqs: serviceForm.faqs
        .filter((f) => f.question?.trim() && f.answer?.trim())
        .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })),
      enquiryFieldSchema: serviceForm.enquiryFieldSchema
        .filter((f) => f.key?.trim() && f.label?.trim())
        .map((f) => ({
          key: f.key.trim(),
          label: f.label.trim(),
          type: f.type,
          required: Boolean(f.required),
          placeholder: f.placeholder?.trim() || '',
          options:
            f.type === 'select'
              ? String(f.optionsText || '')
                  .split(',')
                  .map((o) => o.trim())
                  .filter(Boolean)
              : [],
        })),
      featured: serviceForm.featured,
      isActive: serviceForm.isActive,
    };

    saveServiceMutation.mutate({ id: editingService?._id, payload });
  };

  const handleEnquiryDownload = async (enquiryId, att) => {
    try {
      const res = await getEnquiryAttachmentDownloadUrl(enquiryId, att._id);
      const url = res?.data?.downloadUrl;
      if (!url) throw new Error('Download URL unavailable');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to download attachment');
    }
  };

  // Columns
  const serviceColumns = [
    {
      key: 'service',
      label: 'Service',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#F4F4F5] truncate max-w-[240px]">
            {row.title}
          </p>
          <p className="text-xs font-mono text-[#71717A]">/{row.slug}</p>
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (row) => (
        <Badge variant="default">{row.category?.name || 'Uncategorized'}</Badge>
      ),
    },
    {
      key: 'fields',
      label: 'Custom Fields',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA] sk-tabular">
          {(row.enquiryFieldSchema || []).length} fields
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Visibility',
      render: (row) => (
        <button
          type="button"
          onClick={() =>
            toggleServiceMutation.mutate({ id: row._id, isActive: !row.isActive })
          }
        >
          <Badge variant={row.isActive ? 'success' : 'warning'}>
            {row.isActive ? 'Published' : 'Draft / Hidden'}
          </Badge>
        </button>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEditService(row)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]"
            title="Edit service"
          >
            <HiOutlinePencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setServiceToDelete(row)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10"
            title="Delete or deactivate service"
          >
            <HiOutlineTrash className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const categoryColumns = [
    {
      key: 'name',
      label: 'Category Name',
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-[#F4F4F5]">{row.name}</p>
          <code className="text-xs font-mono text-[#71717A]">{row.slug}</code>
        </div>
      ),
    },
    {
      key: 'counts',
      label: 'Services',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA] sk-tabular">
          {row.activeServices || 0} active / {row.totalServices || 0} total
        </span>
      ),
    },
    {
      key: 'order',
      label: 'Order',
      render: (row) => (
        <span className="text-xs font-mono text-[#71717A]">{row.displayOrder || 0}</span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge variant={row.isActive ? 'success' : 'default'}>
          {row.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditingCat(row);
              setCatForm({
                name: row.name,
                slug: row.slug,
                description: row.description || '',
                displayOrder: String(row.displayOrder || 0),
                isActive: row.isActive !== false,
              });
              setCatModalOpen(true);
            }}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]"
          >
            <HiOutlinePencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setReassignTargetId('');
              setCatToDelete(row);
            }}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10"
          >
            <HiOutlineTrash className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const enquiryColumns = [
    {
      key: 'number',
      label: 'Enquiry',
      render: (row) => (
        <div>
          <code className="text-xs font-mono text-[#4ADE80] font-semibold">
            {row.enquiryNumber}
          </code>
          <p className="text-sm font-medium text-[#F4F4F5] truncate max-w-[220px]">
            {row.projectTitle}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-sm text-[#F4F4F5] truncate">{row.customer?.name || 'Customer'}</p>
          <p className="text-xs text-[#71717A] truncate">{row.customer?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'service',
      label: 'Service',
      render: (row) => (
        <span className="text-xs text-[#A1A1AA]">
          {row.service?.title || row.serviceTitleSnapshot}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'quoted' ? 'success' : 'info'}>
          {row.status?.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'created',
      label: 'Submitted',
      render: (row) => (
        <span className="text-xs font-mono text-[#71717A]">
          {dayjs(row.createdAt).format('MMM DD, YYYY')}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Inspect',
      align: 'right',
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setSelectedEnquiry(row);
            setEnqStatusInput(row.status);
            setEnqAdminNotesInput(row.adminNotes || '');
            setEnqNoteInput('');
          }}
        >
          Review
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-1">
            Freelancing Vertical
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Services &amp; Enquiries
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Manage service categories, custom-quote offerings, dynamic requirement forms, and incoming enquiries.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/services">
            <Button variant="secondary" size="sm">View Storefront</Button>
          </Link>
          {activeTab === 'catalogue' && (
            <Button size="sm" onClick={openCreateService}>
              <HiPlus className="w-4 h-4" /> New Service
            </Button>
          )}
          {activeTab === 'categories' && (
            <Button
              size="sm"
              onClick={() => {
                setEditingCat(null);
                setCatForm(emptyCategoryForm());
                setCatModalOpen(true);
              }}
            >
              <HiPlus className="w-4 h-4" /> New Category
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'catalogue', label: 'Service Catalogue', icon: HiOutlineBriefcase },
          { id: 'categories', label: 'Service Categories', icon: HiOutlineTag },
          { id: 'enquiries', label: 'Customer Enquiries', icon: HiOutlineClipboardList },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${
                active
                  ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                  : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SERVICE CATALOGUE */}
      {activeTab === 'catalogue' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Search service title or slug..."
                className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
              />
            </div>
            <div className="sm:col-span-3">
              <Select value={serviceCatFilter} onChange={(e) => setServiceCatFilter(e.target.value)}>
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Select value={serviceStatusFilter} onChange={(e) => setServiceStatusFilter(e.target.value)}>
                <option value="all">All Visibility</option>
                <option value="true">Published</option>
                <option value="false">Hidden / Draft</option>
              </Select>
            </div>
          </div>

          <DataTable
            columns={serviceColumns}
            data={services}
            isLoading={svcsLoading}
            emptyIcon={HiOutlineBriefcase}
            emptyTitle="No services created yet"
            emptyDescription="Create categories first, then publish StreamKart service offerings with custom enquiry schemas."
          />
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {activeTab === 'categories' && (
        <DataTable
          columns={categoryColumns}
          data={categories}
          isLoading={catsLoading}
          emptyIcon={HiOutlineTag}
          emptyTitle="No service categories yet"
          emptyDescription="Add categories (e.g. Website Development, AI Automation, UI/UX Design)."
        />
      )}

      {/* TAB 3: ENQUIRIES QUEUE */}
      {activeTab === 'enquiries' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={enquirySearch}
                onChange={(e) => setEnquirySearch(e.target.value)}
                placeholder="Search by enquiry number, project title, or service..."
                className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
              />
            </div>
            <div className="sm:col-span-4">
              <Select value={enquiryStatusFilter} onChange={(e) => setEnquiryStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                {ENQUIRY_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st.replace('_', ' ')}</option>
                ))}
              </Select>
            </div>
          </div>

          <DataTable
            columns={enquiryColumns}
            data={enquiries}
            isLoading={enqsLoading}
            emptyIcon={HiOutlineClipboardList}
            emptyTitle="No service enquiries received"
            emptyDescription="Customer requirement submissions appear here for review."
          />
        </div>
      )}

      {/* MODAL: CREATE / EDIT SERVICE */}
      <Modal
        isOpen={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title={editingService ? `Edit Service: ${editingService.title}` : 'Create StreamKart Service'}
        subtitle="Configure public scope, deliverables, FAQs, R2 images, and dynamic enquiry requirements."
        size="xl"
      >
        <form onSubmit={handleServiceSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Service Title"
              value={serviceForm.title}
              onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
              placeholder="e.g. Custom Web Application Development"
              required
            />
            <Select
              label="Service Category"
              value={serviceForm.category}
              onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })}
              required
            >
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} {!c.isActive ? '(Inactive)' : ''}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="URL Slug (Optional)"
              value={serviceForm.slug}
              onChange={(e) => setServiceForm({ ...serviceForm, slug: e.target.value })}
              placeholder="auto-generated if blank"
            />
            <Input
              label="Estimated Timeline"
              value={serviceForm.estimatedTimeline}
              onChange={(e) =>
                setServiceForm({ ...serviceForm, estimatedTimeline: e.target.value })
              }
              placeholder="e.g. 2–4 weeks"
            />
          </div>

          <Input
            label="Short Description"
            value={serviceForm.shortDescription}
            onChange={(e) =>
              setServiceForm({ ...serviceForm, shortDescription: e.target.value })
            }
            placeholder="Concise summary for service cards"
          />

          <Textarea
            label="Full Description"
            rows={3}
            value={serviceForm.description}
            onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Textarea
              label="Deliverables (1 per line)"
              rows={3}
              value={serviceForm.deliverablesText}
              onChange={(e) =>
                setServiceForm({ ...serviceForm, deliverablesText: e.target.value })
              }
            />
            <Textarea
              label="Scope Highlights (1 per line)"
              rows={3}
              value={serviceForm.scopeHighlightsText}
              onChange={(e) =>
                setServiceForm({ ...serviceForm, scopeHighlightsText: e.target.value })
              }
            />
            <Textarea
              label="Customer Requirements (1 per line)"
              rows={3}
              value={serviceForm.customerRequirementsText}
              onChange={(e) =>
                setServiceForm({ ...serviceForm, customerRequirementsText: e.target.value })
              }
            />
          </div>

          {/* R2 Image Upload */}
          <div className="space-y-2 pt-3 border-t border-white/[0.08]">
            <label className="text-xs font-mono uppercase tracking-[0.08em] text-[#4ADE80] block">
              Service Media (Cloudflare R2 `service_image`)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="file"
                accept="image/*"
                ref={imageInputRef}
                onChange={handleImageUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={uploadingImg}
                onClick={() => imageInputRef.current?.click()}
              >
                <HiOutlineUpload className="w-4 h-4" /> Upload Image
              </Button>
              <input
                type="url"
                value={serviceForm.imageUrlInput}
                onChange={(e) => setServiceForm({ ...serviceForm, imageUrlInput: e.target.value })}
                placeholder="Or paste HTTPS image URL..."
                className="flex-1 min-w-[200px] px-3 py-1.5 bg-[#0F0F12] border border-white/[0.1] rounded-lg text-xs text-[#F4F4F5]"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (!serviceForm.imageUrlInput.trim()) return;
                  setServiceForm((prev) => ({
                    ...prev,
                    images: [...prev.images, prev.imageUrlInput.trim()],
                    imageUrlInput: '',
                  }));
                }}
              >
                Add URL
              </Button>
            </div>
            {serviceForm.images.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {serviceForm.images.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative w-24 h-16 rounded-lg overflow-hidden border border-white/[0.08]">
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setServiceForm((prev) => ({
                          ...prev,
                          images: prev.images.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 bg-black/75 text-[10px] text-rose-400 px-1 rounded"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Dynamic Enquiry Field Builder */}
          <div className="space-y-3 pt-3 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-mono uppercase tracking-[0.08em] text-[#4ADE80]">
                  Dynamic Enquiry Field Schema
                </h4>
                <p className="text-xs text-[#71717A]">
                  Custom form inputs rendered &amp; validated on backend when customers request a quote.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setServiceForm((prev) => ({
                    ...prev,
                    enquiryFieldSchema: [
                      ...prev.enquiryFieldSchema,
                      { key: `field_${prev.enquiryFieldSchema.length + 1}`, label: '', type: 'text', required: false, optionsText: '', placeholder: '' },
                    ],
                  }))
                }
              >
                + Add Field
              </Button>
            </div>

            {serviceForm.enquiryFieldSchema.map((f, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-[#0F0F12] border border-white/[0.08] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <Input
                    label="Field Key"
                    value={f.key}
                    onChange={(e) =>
                      setServiceForm((prev) => ({
                        ...prev,
                        enquiryFieldSchema: prev.enquiryFieldSchema.map((item, i) =>
                          i === idx ? { ...item, key: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="domainName"
                  />
                  <Input
                    label="Label"
                    value={f.label}
                    onChange={(e) =>
                      setServiceForm((prev) => ({
                        ...prev,
                        enquiryFieldSchema: prev.enquiryFieldSchema.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Domain Name"
                  />
                  <Select
                    label="Type"
                    value={f.type}
                    onChange={(e) =>
                      setServiceForm((prev) => ({
                        ...prev,
                        enquiryFieldSchema: prev.enquiryFieldSchema.map((item, i) =>
                          i === idx ? { ...item, type: e.target.value } : item
                        ),
                      }))
                    }
                  >
                    <option value="text">Text</option>
                    <option value="textarea">Long Text</option>
                    <option value="select">Dropdown Select</option>
                    <option value="url">URL</option>
                    <option value="number">Number</option>
                  </Select>
                  <div className="flex items-end justify-between gap-2 pb-1">
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#F4F4F5] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={(e) =>
                          setServiceForm((prev) => ({
                            ...prev,
                            enquiryFieldSchema: prev.enquiryFieldSchema.map((item, i) =>
                              i === idx ? { ...item, required: e.target.checked } : item
                            ),
                          }))
                        }
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setServiceForm((prev) => ({
                          ...prev,
                          enquiryFieldSchema: prev.enquiryFieldSchema.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-xs text-[#EF4444] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {f.type === 'select' && (
                  <Input
                    label="Select Options (comma separated)"
                    value={f.optionsText}
                    onChange={(e) =>
                      setServiceForm((prev) => ({
                        ...prev,
                        enquiryFieldSchema: prev.enquiryFieldSchema.map((item, i) =>
                          i === idx ? { ...item, optionsText: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Option A, Option B"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-white/[0.08]">
            <label className="inline-flex items-center gap-2 text-sm text-[#F4F4F5] cursor-pointer">
              <input
                type="checkbox"
                checked={serviceForm.isActive}
                onChange={(e) => setServiceForm({ ...serviceForm, isActive: e.target.checked })}
              />
              Published (Visible to customers)
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-[#F4F4F5] cursor-pointer">
              <input
                type="checkbox"
                checked={serviceForm.featured}
                onChange={(e) => setServiceForm({ ...serviceForm, featured: e.target.checked })}
              />
              Featured Service
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
            <Button type="button" variant="secondary" onClick={() => setServiceModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveServiceMutation.isPending}>
              {editingService ? 'Save Service' : 'Create Service'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: CREATE / EDIT CATEGORY */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? `Edit Category: ${editingCat.name}` : 'Create Service Category'}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCatMutation.mutate({
              id: editingCat?._id,
              payload: {
                name: catForm.name.trim(),
                ...(catForm.slug.trim() ? { slug: catForm.slug.trim() } : {}),
                description: catForm.description.trim(),
                displayOrder: Number(catForm.displayOrder || 0),
                isActive: catForm.isActive,
              },
            });
          }}
          className="space-y-4"
        >
          <Input
            label="Category Name"
            value={catForm.name}
            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            placeholder="e.g. Website Development"
            required
          />
          <Input
            label="Slug (Optional)"
            value={catForm.slug}
            onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
          />
          <Textarea
            label="Description"
            rows={2}
            value={catForm.description}
            onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
          />
          <Input
            type="number"
            min="0"
            label="Display Order"
            value={catForm.displayOrder}
            onChange={(e) => setCatForm({ ...catForm, displayOrder: e.target.value })}
          />
          <label className="inline-flex items-center gap-2 text-sm text-[#F4F4F5] cursor-pointer">
            <input
              type="checkbox"
              checked={catForm.isActive}
              onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
            />
            Active Category
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveCatMutation.isPending}>
              Save Category
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ENQUIRY TRIAGE */}
      <Modal
        isOpen={!!selectedEnquiry}
        onClose={() => setSelectedEnquiry(null)}
        title={selectedEnquiry ? `${selectedEnquiry.enquiryNumber} — ${selectedEnquiry.projectTitle}` : 'Enquiry'}
        size="lg"
      >
        {selectedEnquiry && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-3.5 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
              <div>
                <span className="text-[#71717A] block">Customer</span>
                <span className="text-[#F4F4F5] font-medium">
                  {selectedEnquiry.customer?.name} ({selectedEnquiry.customer?.email})
                </span>
              </div>
              <div>
                <span className="text-[#71717A] block">Service</span>
                <span className="text-[#F4F4F5] font-medium">
                  {selectedEnquiry.service?.title || selectedEnquiry.serviceTitleSnapshot}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-xs font-mono uppercase tracking-[0.08em] text-[#71717A]">
                Customer Summary
              </h4>
              <p className="text-sm text-[#A1A1AA] whitespace-pre-line">
                {selectedEnquiry.requirementsSummary}
              </p>
            </div>

            {Object.keys(selectedEnquiry.dynamicAnswers || {}).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-[0.08em] text-[#71717A]">
                  Dynamic Inputs
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(selectedEnquiry.dynamicAnswers).map(([k, v]) => (
                    <div key={k} className="p-2.5 rounded-lg bg-[#0F0F12] border border-white/[0.06] text-xs">
                      <span className="text-[#71717A] block">{k}</span>
                      <span className="text-[#F4F4F5] break-words">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedEnquiry.attachments?.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-[0.08em] text-[#71717A]">
                  Attachments ({selectedEnquiry.attachments.length})
                </h4>
                <div className="space-y-1.5">
                  {selectedEnquiry.attachments.map((att) => (
                    <div
                      key={att._id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#0F0F12] border border-white/[0.06] text-xs"
                    >
                      <span className="text-[#F4F4F5] truncate">{att.originalFilename}</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleEnquiryDownload(selectedEnquiry._id, att)}
                      >
                        <HiOutlineDocumentDownload className="w-4 h-4" /> Download
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateEnqMutation.mutate({
                  id: selectedEnquiry._id,
                  payload: {
                    status: enqStatusInput,
                    note: enqNoteInput.trim(),
                    adminNotes: enqAdminNotesInput.trim(),
                  },
                });
              }}
              className="space-y-3 pt-4 border-t border-white/[0.08]"
            >
              <Select
                label="Update Enquiry Status"
                value={enqStatusInput}
                onChange={(e) => setEnqStatusInput(e.target.value)}
              >
                {ENQUIRY_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st.replace('_', ' ')}</option>
                ))}
              </Select>
              <Input
                label="Customer-Facing Status Note (Sent via notification)"
                value={enqNoteInput}
                onChange={(e) => setEnqNoteInput(e.target.value)}
                placeholder="Optional note explaining info needed or review status"
              />
              <Textarea
                label="Internal Admin Notes (Private)"
                rows={2}
                value={enqAdminNotesInput}
                onChange={(e) => setEnqAdminNotesInput(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setSelectedEnquiry(null)}>
                  Close
                </Button>
                <Button type="submit" loading={updateEnqMutation.isPending}>
                  Update Enquiry
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* Delete / Deactivate Service Confirm */}
      <ConfirmDialog
        isOpen={!!serviceToDelete}
        onClose={() => setServiceToDelete(null)}
        onConfirm={() => deleteServiceMutation.mutate(serviceToDelete._id)}
        title="Remove Service"
        description={`Remove "${serviceToDelete?.title}"? Services linked to existing customer enquiries are safely deactivated instead of permanently deleted.`}
        confirmLabel="Confirm"
        loading={deleteServiceMutation.isPending}
      />

      {/* Delete Category Modal with Optional Reassignment */}
      <Modal
        isOpen={!!catToDelete}
        onClose={() => setCatToDelete(null)}
        title={`Delete Category: ${catToDelete?.name || ''}`}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#A1A1AA]">
            Categories with active services cannot be removed unless reassigned to another category first.
          </p>
          {catToDelete?.activeServices > 0 && (
            <Select
              label="Reassign Services To"
              value={reassignTargetId}
              onChange={(e) => setReassignTargetId(e.target.value)}
            >
              <option value="">Select target category (required)</option>
              {categories
                .filter((c) => c._id !== catToDelete._id)
                .map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCatToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteCatMutation.isPending}
              onClick={() =>
                deleteCatMutation.mutate({
                  id: catToDelete._id,
                  reassignTo: reassignTargetId,
                })
              }
            >
              Delete Category
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminServices;
