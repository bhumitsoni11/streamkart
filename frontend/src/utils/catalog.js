export const D2C_CATEGORY_CATALOG = [
  {
    value: 'software',
    label: 'Software & Applications',
    shortLabel: 'Software',
    description: 'Desktop utilities, licensed apps, and productivity binaries.',
  },
  {
    value: 'ai-tools',
    label: 'AI Tools & Productivity',
    shortLabel: 'AI Tools',
    description: 'AI workflows, prompt systems, and automation toolkits.',
  },
  {
    value: 'codebases',
    label: 'Developer Tools & Codebases',
    shortLabel: 'Developer Tools',
    description: 'Production boilerplates, SDKs, CLI packages, and scripts.',
  },
  {
    value: 'ui-kits',
    label: 'Design & Creative Tools',
    shortLabel: 'Design Kits',
    description: 'Component libraries, design systems, and Figma systems.',
  },
  {
    value: 'templates',
    label: 'Templates & Starters',
    shortLabel: 'Templates',
    description: 'Ready-to-deploy web, dashboard, and documentation templates.',
  },
  {
    value: 'plugins',
    label: 'Plugins & Extensions',
    shortLabel: 'Plugins',
    description: 'IDE add-ons, CMS extensions, and browser utilities.',
  },
  {
    value: 'education',
    label: 'Education & Learning',
    shortLabel: 'Education',
    description: 'Engineering courses, technical handbooks, and cohorts.',
  },
  {
    value: 'ebooks',
    label: 'Ebooks & Guides',
    shortLabel: 'Ebooks',
    description: 'Self-paced PDF and EPUB technical manuals.',
  },
  {
    value: 'assets',
    label: 'Digital Resources',
    shortLabel: 'Resources',
    description: 'Icons, shaders, datasets, and downloadable digital packs.',
  },
  {
    value: 'other',
    label: 'Other Digital Products',
    shortLabel: 'Other',
    description: 'Specialized company-curated digital tools and passes.',
  },
];

export const LEGACY_CATEGORY_LABELS = {
  ott: 'OTT (Legacy)',
  vpn: 'VPN (Legacy)',
  'cloud-storage': 'Cloud Storage (Legacy)',
  music: 'Audio (Legacy)',
  gaming: 'Gaming (Legacy)',
  bundles: 'Curated Bundles',
};

export const DURATION_OPTIONS_META = {
  '1_week': {
    label: '1 Week',
    detail: '7 days of verified access from activation (UTC)',
  },
  '1_month': {
    label: '1 Month',
    detail: 'One calendar month of verified access from activation',
  },
  lifetime: {
    label: 'Lifetime',
    detail: 'Perpetual access with no automatic expiration',
  },
};

export const DELIVERY_TYPE_META = {
  file: 'Digital File Download',
  license: 'License Key',
  hosted_link: 'Hosted Access Link',
  external_access: 'External Access',
};

export const getCategoryLabel = (slug) => {
  const found = D2C_CATEGORY_CATALOG.find((c) => c.value === slug);
  if (found) return found.label;
  return LEGACY_CATEGORY_LABELS[slug] || String(slug || 'Digital Product').replace(/-/g, ' ');
};

export const getCategoryMeta = (slug) => {
  const found = D2C_CATEGORY_CATALOG.find((c) => c.value === slug);
  if (found) return found;
  return {
    value: slug,
    label: getCategoryLabel(slug),
    shortLabel: getCategoryLabel(slug),
    description: 'StreamKart direct-to-consumer digital products.',
  };
};

export const resolveProductDisplayPricing = (product, preferredDuration) => {
  const options = Array.isArray(product?.purchaseOptions)
    ? product.purchaseOptions.filter((o) => o.enabled !== false)
    : [];

  if (options.length > 0) {
    const matched =
      (preferredDuration && options.find((o) => o.durationType === preferredDuration)) ||
      options.reduce((min, cur) => (Number(cur.price) < Number(min.price) ? cur : min), options[0]);

    return {
      hasConfigurableOptions: true,
      enabledOptions: options,
      selectedOption: matched,
      startingPrice: Math.min(...options.map((o) => Number(o.price || 0))),
      displayPrice: Number(matched.price || 0),
      originalPrice: matched.originalPrice !== undefined ? Number(matched.originalPrice) : null,
      deliveryType: matched.deliveryType,
    };
  }

  return {
    hasConfigurableOptions: false,
    enabledOptions: [],
    selectedOption: null,
    startingPrice: Number(product?.price || 0),
    displayPrice: Number(product?.price || 0),
    originalPrice: product?.originalPrice !== undefined ? Number(product.originalPrice) : null,
    deliveryType: 'external_access',
  };
};

export const PLANNED_SERVICES = [
  {
    slug: 'website-development',
    title: 'Website Development',
    summary: 'Marketing and commerce storefronts engineered for fast load times and clean typography.',
  },
  {
    slug: 'web-application-development',
    title: 'Web Application Development',
    summary: 'Full-stack React, TypeScript, Node.js, and MongoDB applications built to production standards.',
  },
  {
    slug: 'ai-ml-development',
    title: 'AI / ML Development',
    summary: 'Custom model pipelines, evaluation harnesses, and domain-tuned retrieval workflows.',
  },
  {
    slug: 'automation-ai-integration',
    title: 'Automation & AI Integration',
    summary: 'Event-driven internal tooling, webhook orchestration, and LLM workflow automation.',
  },
  {
    slug: 'ui-ux-design',
    title: 'UI / UX Design',
    summary: 'Design systems, interactive prototypes, and high-craft product interfaces.',
  },
  {
    slug: 'custom-software-development',
    title: 'Custom Software Development',
    summary: 'Tailored internal platforms, API integrations, and scalable backend architecture.',
  },
];
