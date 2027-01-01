import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/streamkart_test_unused';
process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'test-project';
process.env.FIREBASE_CLIENT_EMAIL =
  process.env.FIREBASE_CLIENT_EMAIL || 'test@test-project.iam.gserviceaccount.com';
process.env.FIREBASE_PRIVATE_KEY =
  process.env.FIREBASE_PRIVATE_KEY ||
  '-----BEGIN PRIVATE KEY-----\nMIIBVQIBADANBgkqhkiG9w0BAQEFAASCAT8wggE7AgEAAkEA0\n-----END PRIVATE KEY-----\n';
process.env.ADMIN_EMAIL = 'admin@streamkart.in';
process.env.CLIENT_URL = 'https://streamkart.in';
process.env.R2_ACCOUNT_ID = '8e9c2e23b8f6b7f97bedcde225697d5b';
process.env.R2_BUCKET_NAME = 'streamkart-assets';
process.env.R2_PUBLIC_URL = 'https://cdn.streamkart.in';

import app from '../app';
import { firebaseAuth } from '../config/firebase';
import { User } from '../models/User';
import { ServiceCategory } from '../models/ServiceCategory';
import { Service } from '../models/Service';
import { ServiceEnquiry } from '../models/ServiceEnquiry';
import { Notification } from '../models/Notification';
import { PushToken } from '../models/PushToken';
import { setR2TestOverrides } from '../services/r2.service';

let server: http.Server;
let baseUrl: string;

const makeObjectId = () => new mongoose.Types.ObjectId();

const stubMethod = <T extends object, K extends keyof T>(obj: T, key: K, impl: any): (() => void) => {
  const original = obj[key];
  (obj as any)[key] = impl;
  return () => {
    (obj as any)[key] = original;
  };
};

const VALID_PDF_BUFFER = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const FAKE_EXE_BUFFER = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

const requestJson = async (
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: any } = {}
) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
};

const uploadMultipart = async (
  path: string,
  token: string,
  fileBuffer: Buffer,
  filename: string,
  mimeType: string
) => {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(fileBuffer)], { type: mimeType }), filename);

  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
};

describe('Freelancing Service Catalogue & Customer Enquiry Suite', () => {
  const restorers: Array<() => void> = [];

  const adminId = makeObjectId();
  const customerAId = makeObjectId();
  const customerBId = makeObjectId();

  const categoryStore = new Map<string, any>();
  const serviceStore = new Map<string, any>();
  const enquiryStore = new Map<string, any>();
  const notificationStore: any[] = [];
  const r2Objects = new Map<string, { buffer: Buffer; contentType: string }>();

  const usersByUid: Record<string, any> = {
    'uid-admin': {
      _id: adminId,
      firebaseUid: 'uid-admin',
      name: 'StreamKart Admin',
      email: 'admin@streamkart.in',
      role: 'admin',
    },
    'uid-cust-a': {
      _id: customerAId,
      firebaseUid: 'uid-cust-a',
      name: 'Customer A',
      email: 'a@example.com',
      role: 'user',
    },
    'uid-cust-b': {
      _id: customerBId,
      firebaseUid: 'uid-cust-b',
      name: 'Customer B',
      email: 'b@example.com',
      role: 'user',
    },
  };

  const attachSave = (doc: any, store: Map<string, any>) => {
    doc.save = async () => {
      doc.updatedAt = new Date();
      store.set(doc._id.toString(), doc);
      return doc;
    };
    doc.toObject = () => {
      const clone: any = {};
      for (const [k, v] of Object.entries(doc)) {
        if (typeof v !== 'function') clone[k] = v;
      }
      return clone;
    };
    return doc;
  };

  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address() as any;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Stub Firebase token verification
    restorers.push(
      stubMethod(firebaseAuth, 'verifyIdToken', async (token: string) => {
        if (token === 'token-admin') return { uid: 'uid-admin', email: 'admin@streamkart.in' };
        if (token === 'token-cust-a') return { uid: 'uid-cust-a', email: 'a@example.com' };
        if (token === 'token-cust-b') return { uid: 'uid-cust-b', email: 'b@example.com' };
        throw new Error('Invalid Firebase token');
      })
    );

    // Stub User lookups
    restorers.push(
      stubMethod(User, 'findOne', (query: any) => {
        const user = query?.firebaseUid ? usersByUid[query.firebaseUid] || null : null;
        return Promise.resolve(user);
      })
    );
    restorers.push(
      stubMethod(User, 'findById', (id: any) => {
        const match = Object.values(usersByUid).find((u) => u._id.toString() === String(id)) || null;
        return { lean: async () => match };
      })
    );
    restorers.push(
      stubMethod(User, 'find', (query: any) => {
        const rows = Object.values(usersByUid).filter(
          (u) => !query?.role || u.role === query.role
        );
        return {
          select: () => ({ lean: async () => rows }),
          lean: async () => rows,
        };
      })
    );

    // Stub Notification & PushToken
    restorers.push(
      stubMethod(Notification, 'create', async (payload: any) => {
        const doc = { _id: makeObjectId(), ...payload, createdAt: new Date() };
        notificationStore.push(doc);
        return doc;
      })
    );
    restorers.push(
      stubMethod(PushToken, 'find', () => ({ lean: async () => [] }))
    );

    // Stub R2 test client & presigner
    setR2TestOverrides({
      client: {
        send: async (cmd: any) => {
          const cmdName = cmd?.constructor?.name || '';
          const input = cmd?.input || {};
          if (cmdName === 'PutObjectCommand') {
            r2Objects.set(input.Key, { buffer: input.Body, contentType: input.ContentType });
            return { ETag: '"mock-etag"' };
          }
          if (cmdName === 'DeleteObjectCommand') {
            r2Objects.delete(input.Key);
            return {};
          }
          if (cmdName === 'HeadObjectCommand') {
            const found = r2Objects.get(input.Key);
            if (!found) {
              const err: any = new Error('NotFound');
              err.name = 'NotFound';
              throw err;
            }
            return { ContentType: found.contentType, ContentLength: found.buffer.length };
          }
          return {};
        },
      },
      signUrl: async (_client: any, cmd: any, opts: { expiresIn: number }) =>
        `https://r2-signed.test/${encodeURIComponent(cmd?.input?.Key || '')}?exp=${opts.expiresIn}`,
    });

    // Stub ServiceCategory Mongoose methods
    restorers.push(
      stubMethod(ServiceCategory, 'exists', async (filter: any) => {
        for (const cat of categoryStore.values()) {
          if (filter._id && typeof filter._id === 'object' && filter._id.$ne) {
            if (cat._id.toString() === filter._id.$ne.toString()) continue;
          } else if (filter._id && cat._id.toString() !== String(filter._id)) {
            continue;
          }
          if (filter.slug && cat.slug !== filter.slug) continue;
          return { _id: cat._id };
        }
        return null;
      })
    );
    restorers.push(
      stubMethod(ServiceCategory, 'create', async (data: any) => {
        const doc = attachSave(
          {
            _id: makeObjectId(),
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          categoryStore
        );
        categoryStore.set(doc._id.toString(), doc);
        return doc;
      })
    );
    restorers.push(
      stubMethod(ServiceCategory, 'findById', (id: any) => {
        const doc = categoryStore.get(String(id)) || null;
        const p: any = Promise.resolve(doc);
        p.lean = async () => (doc ? doc.toObject() : null);
        return p;
      })
    );
    restorers.push(
      stubMethod(ServiceCategory, 'deleteOne', async (filter: any) => {
        categoryStore.delete(String(filter._id));
        return { deletedCount: 1 };
      })
    );
    restorers.push(
      stubMethod(ServiceCategory, 'find', (filter: any = {}) => {
        const rows = Array.from(categoryStore.values())
          .filter((c) => (filter.isActive === undefined ? true : c.isActive === filter.isActive))
          .map((c) => c.toObject());
        return {
          sort: () => ({
            lean: async () => rows,
          }),
          select: () => ({
            lean: async () => rows,
          }),
          lean: async () => rows,
        };
      })
    );

    // Stub Service Mongoose methods
    const filterServices = (filter: any = {}) => {
      return Array.from(serviceStore.values()).filter((s) => {
        if (filter.isActive !== undefined && s.isActive !== filter.isActive) return false;
        if (filter.featured !== undefined && s.featured !== filter.featured) return false;
        if (filter._id) {
          if (typeof filter._id === 'object' && filter._id.$ne) {
            if (s._id.toString() === filter._id.$ne.toString()) return false;
          } else if (s._id.toString() !== String(filter._id)) {
            return false;
          }
        }
        if (filter.slug && s.slug !== filter.slug) return false;
        if (filter.category) {
          if (typeof filter.category === 'object' && filter.category.$in) {
            const allowed = filter.category.$in.map((id: any) => id.toString());
            if (!allowed.includes(s.category.toString())) return false;
          } else if (s.category.toString() !== String(filter.category)) {
            return false;
          }
        }
        if (filter.$or) {
          const matched = filter.$or.some((clause: any) =>
            Object.entries(clause).some(([k, regex]) => (regex as RegExp).test(String(s[k] || '')))
          );
          if (!matched) return false;
        }
        return true;
      });
    };

    const populateService = (s: any) => {
      if (!s) return null;
      const obj = s.toObject ? s.toObject() : { ...s };
      const cat = categoryStore.get(String(obj.category));
      return { ...obj, category: cat ? cat.toObject() : null };
    };

    restorers.push(
      stubMethod(Service, 'exists', async (filter: any) => {
        const list = filterServices(filter);
        return list.length > 0 ? { _id: list[0]._id } : null;
      })
    );
    restorers.push(
      stubMethod(Service, 'countDocuments', async (filter: any) => filterServices(filter).length)
    );
    restorers.push(
      stubMethod(Service, 'aggregate', async () => {
        const counts = new Map<string, { totalServices: number; activeServices: number; count: number }>();
        for (const s of serviceStore.values()) {
          const key = s.category.toString();
          const cur = counts.get(key) || { totalServices: 0, activeServices: 0, count: 0 };
          cur.totalServices += 1;
          if (s.isActive) {
            cur.activeServices += 1;
            cur.count += 1;
          }
          counts.set(key, cur);
        }
        return Array.from(counts.entries()).map(([_id, vals]) => ({ _id, ...vals }));
      })
    );
    restorers.push(
      stubMethod(Service, 'create', async (data: any) => {
        const doc = attachSave(
          {
            _id: makeObjectId(),
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          serviceStore
        );
        serviceStore.set(doc._id.toString(), doc);
        return doc;
      })
    );
    restorers.push(
      stubMethod(Service, 'findById', (id: any) => {
        const doc = serviceStore.get(String(id)) || null;
        const p: any = Promise.resolve(doc);
        p.populate = () => Promise.resolve(populateService(doc));
        p.lean = async () => (doc ? doc.toObject() : null);
        return p;
      })
    );
    restorers.push(
      stubMethod(Service, 'findOne', (filter: any) => {
        const doc = filterServices(filter)[0] || null;
        return {
          populate: () => ({
            lean: async () => populateService(doc),
          }),
          lean: async () => (doc ? doc.toObject() : null),
        };
      })
    );
    restorers.push(
      stubMethod(Service, 'findByIdAndUpdate', (id: any, update: any) => {
        const doc = serviceStore.get(String(id)) || null;
        if (doc && update?.$set) {
          Object.assign(doc, update.$set, { updatedAt: new Date() });
        }
        return {
          populate: async () => populateService(doc),
        };
      })
    );
    restorers.push(
      stubMethod(Service, 'updateMany', async (filter: any, update: any) => {
        for (const s of filterServices(filter)) {
          if (update?.$set) Object.assign(s, update.$set);
        }
        return { modifiedCount: 1 };
      })
    );
    restorers.push(
      stubMethod(Service, 'deleteOne', async (filter: any) => {
        serviceStore.delete(String(filter._id));
        return { deletedCount: 1 };
      })
    );
    restorers.push(
      stubMethod(Service, 'find', (filter: any = {}) => {
        const matches = filterServices(filter).map(populateService);
        return {
          populate: () => ({
            sort: () => ({
              skip: (n: number) => ({
                limit: (l: number) => ({
                  lean: async () => matches.slice(n, n + l),
                }),
              }),
            }),
          }),
        };
      })
    );

    // Stub ServiceEnquiry Mongoose methods
    const filterEnquiries = (filter: any = {}) => {
      return Array.from(enquiryStore.values()).filter((e) => {
        if (filter.customer && e.customer.toString() !== String(filter.customer)) return false;
        if (filter.service && e.service.toString() !== String(filter.service)) return false;
        if (filter.status && e.status !== filter.status) return false;
        return true;
      });
    };

    const populateEnquiry = (e: any) => {
      if (!e) return null;
      const obj = e.toObject ? e.toObject() : { ...e };
      const svc = serviceStore.get(String(obj.service));
      const cust = Object.values(usersByUid).find((u) => u._id.toString() === String(obj.customer));
      return {
        ...obj,
        customer: cust || obj.customer,
        service: svc ? svc.toObject() : null,
      };
    };

    restorers.push(
      stubMethod(ServiceEnquiry, 'exists', async (filter: any) => {
        const list = filterEnquiries(filter);
        return list.length > 0 ? { _id: list[0]._id } : null;
      })
    );
    restorers.push(
      stubMethod(ServiceEnquiry, 'countDocuments', async (filter: any) => filterEnquiries(filter).length)
    );
    restorers.push(
      stubMethod(ServiceEnquiry, 'create', async (data: any) => {
        const doc = attachSave(
          {
            _id: makeObjectId(),
            attachments: [],
            statusHistory: [],
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          enquiryStore
        );
        const origSave = doc.save;
        doc.save = async () => {
          doc.attachments = (doc.attachments || []).map((a: any) =>
            a._id ? a : { ...a, _id: makeObjectId() }
          );
          return origSave();
        };
        enquiryStore.set(doc._id.toString(), doc);
        return doc;
      })
    );
    restorers.push(
      stubMethod(ServiceEnquiry, 'findById', (id: any) => {
        const doc = enquiryStore.get(String(id)) || null;
        const p: any = Promise.resolve(doc);
        p.select = () => ({ lean: async () => (doc ? doc.toObject() : null) });
        p.populate = () => ({
          populate: () => ({
            lean: async () => populateEnquiry(doc),
          }),
          lean: async () => populateEnquiry(doc),
        });
        p.lean = async () => (doc ? doc.toObject() : null);
        return p;
      })
    );
    restorers.push(
      stubMethod(ServiceEnquiry, 'find', (filter: any = {}) => {
        const matches = filterEnquiries(filter).map(populateEnquiry);
        return {
          populate: () => {
            const chain: any = {
              populate: () => chain,
              sort: () => ({
                skip: (n: number) => ({
                  limit: (l: number) => ({
                    lean: async () => matches.slice(n, n + l),
                  }),
                }),
              }),
            };
            return chain;
          },
        };
      })
    );
  });

  after(async () => {
    setR2TestOverrides();
    for (const restore of restorers) restore();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  let webCategoryId: string;
  let otherCategoryId: string;
  let activeServiceId: string;
  let inactiveServiceId: string;
  let enquiryId: string;
  let attachmentId: string;

  test('Admin auth is enforced and Category CRUD prevents deleting categories with active services', async () => {
    const unauth = await requestJson('/api/admin/services/categories');
    assert.equal(unauth.status, 401);

    const nonAdmin = await requestJson('/api/admin/services/categories', {
      headers: { Authorization: 'Bearer token-cust-a' },
    });
    assert.equal(nonAdmin.status, 403);

    const cat1 = await requestJson('/api/admin/services/categories', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-admin' },
      body: { name: 'Web Engineering', description: 'Full-stack builds', displayOrder: 1 },
    });
    assert.equal(cat1.status, 201);
    webCategoryId = cat1.json.data._id;

    const cat2 = await requestJson('/api/admin/services/categories', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-admin' },
      body: { name: 'AI & Automation', description: 'Workflows & LLM integration', isActive: false },
    });
    assert.equal(cat2.status, 201);
    otherCategoryId = cat2.json.data._id;

    // Public category API only exposes active categories
    const pubCats = await requestJson('/api/services/categories');
    assert.equal(pubCats.status, 200);
    assert.equal(pubCats.json.data.length, 1);
    assert.equal(pubCats.json.data[0].slug, 'web-engineering');
  });

  test('Service CRUD, slug lookup, public visibility, search, pagination, and category deletion guard', async () => {
    const s1 = await requestJson('/api/admin/services', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-admin' },
      body: {
        title: 'Custom SaaS Web App',
        category: webCategoryId,
        shortDescription: 'React and Node architecture built for scale',
        description: 'Full lifecycle engineering with TypeScript and MongoDB.',
        deliverables: ['Source code repository', 'Deployment runbook'],
        scopeHighlights: ['API design', 'Responsive frontend'],
        estimatedTimeline: '3-5 weeks',
        featured: true,
        isActive: true,
        enquiryFieldSchema: [
          { key: 'targetStack', label: 'Preferred Tech Stack', type: 'select', required: true, options: ['React + Node', 'Next.js'] },
          { key: 'referenceUrl', label: 'Reference URL', type: 'url', required: false },
        ],
      },
    });
    assert.equal(s1.status, 201);
    activeServiceId = s1.json.data._id;

    const s2 = await requestJson('/api/admin/services', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-admin' },
      body: {
        title: 'Internal Draft Audit',
        category: webCategoryId,
        shortDescription: 'Hidden draft service',
        isActive: false,
      },
    });
    assert.equal(s2.status, 201);
    inactiveServiceId = s2.json.data._id;

    // Attempting to delete category with active service is blocked (409)
    const blockedDelete = await requestJson(`/api/admin/services/categories/${webCategoryId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(blockedDelete.status, 409);

    // Public list excludes inactive service & supports search/pagination
    const pubList = await requestJson('/api/services?search=SaaS&page=1&limit=5');
    assert.equal(pubList.status, 200);
    assert.equal(pubList.json.data.length, 1);
    assert.equal(pubList.json.data[0].slug, 'custom-saas-web-app');
    assert.equal(pubList.json.pagination.total, 1);

    // Slug detail lookup returns active service, but hides inactive service
    const detailOk = await requestJson('/api/services/custom-saas-web-app');
    assert.equal(detailOk.status, 200);
    assert.equal(detailOk.json.data._id, activeServiceId);

    const detailHidden = await requestJson('/api/services/internal-draft-audit');
    assert.equal(detailHidden.status, 404);
  });

  test('Enquiry submission validates dynamic fields, blocks inactive services, and creates notifications', async () => {
    // Inactive service rejected
    const inactiveAttempt = await requestJson('/api/service-enquiries', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-cust-a' },
      body: {
        serviceId: inactiveServiceId,
        projectTitle: 'Hidden service try',
        requirementsSummary: 'Trying to submit against an inactive service listing.',
      },
    });
    assert.equal(inactiveAttempt.status, 400);

    // Missing required dynamic field rejected
    const missingDynamic = await requestJson('/api/service-enquiries', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-cust-a' },
      body: {
        serviceId: activeServiceId,
        projectTitle: 'Client Portal Build',
        requirementsSummary: 'Need a customer portal with role-based permissions.',
        dynamicAnswers: {},
      },
    });
    assert.equal(missingDynamic.status, 400);

    // Invalid URL rejected
    const badUrl = await requestJson('/api/service-enquiries', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-cust-a' },
      body: {
        serviceId: activeServiceId,
        projectTitle: 'Client Portal Build',
        requirementsSummary: 'Need a customer portal with role-based permissions.',
        dynamicAnswers: { targetStack: 'React + Node', referenceUrl: 'ftp://invalid.test' },
      },
    });
    assert.equal(badUrl.status, 400);

    // Valid enquiry succeeds & triggers customer + admin notifications
    const notifBefore = notificationStore.length;
    const valid = await requestJson('/api/service-enquiries', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-cust-a' },
      body: {
        serviceId: activeServiceId,
        projectTitle: 'Client Portal Build',
        requirementsSummary: 'Need a production B2B portal with SSO and custom workflows.',
        dynamicAnswers: { targetStack: 'React + Node', referenceUrl: 'https://example.com' },
        targetTimeline: '4 weeks',
      },
    });
    assert.equal(valid.status, 201);
    enquiryId = valid.json.data._id;
    assert.ok(valid.json.data.enquiryNumber.startsWith('ENQ-'));
    assert.equal(valid.json.data.adminNotes, undefined);
    assert.ok(notificationStore.length >= notifBefore + 2);
  });

  test('Customer ownership, R2 attachment validation, signed download auth, and safe service deactivation', async () => {
    // Spoofed executable rejected on upload
    const badUpload = await uploadMultipart(
      `/api/service-enquiries/${enquiryId}/attachments`,
      'token-cust-a',
      FAKE_EXE_BUFFER,
      'payload.pdf',
      'application/pdf'
    );
    assert.equal(badUpload.status, 400);

    // Cross-customer upload rejected (403)
    const crossUpload = await uploadMultipart(
      `/api/service-enquiries/${enquiryId}/attachments`,
      'token-cust-b',
      VALID_PDF_BUFFER,
      'spec.pdf',
      'application/pdf'
    );
    assert.equal(crossUpload.status, 403);

    // Owner uploads valid PDF -> stored in private/enquiries/, objectKey stripped from response
    const okUpload = await uploadMultipart(
      `/api/service-enquiries/${enquiryId}/attachments`,
      'token-cust-a',
      VALID_PDF_BUFFER,
      'requirements-spec.pdf',
      'application/pdf'
    );
    assert.equal(okUpload.status, 201);
    assert.equal(okUpload.json.data.attachments.length, 1);
    assert.equal(okUpload.json.data.attachments[0].objectKey, undefined);
    attachmentId = okUpload.json.data.attachments[0]._id;
    assert.ok(Array.from(r2Objects.keys()).some((k) => k.startsWith('private/enquiries/')));

    // Admin service_image upload allowed, non-admin blocked (403)
    const uploadWithCategory = async (token: string) => {
      const form = new FormData();
      form.append('category', 'service_image');
      form.append('entityId', activeServiceId);
      form.append('file', new Blob([new Uint8Array(VALID_PNG_BUFFER)], { type: 'image/png' }), 'cover.png');
      const res = await fetch(`${baseUrl}/api/storage/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const parsedJson: any = await res.json();
      return { status: res.status, json: parsedJson };
    };

    const custImg = await uploadWithCategory('token-cust-a');
    assert.equal(custImg.status, 403);

    const adminImg = await uploadWithCategory('token-admin');
    assert.equal(adminImg.status, 201);
    assert.ok(adminImg.json.data.objectKey.startsWith('public/services/'));

    // Cross-customer detail & signed download rejected (403)
    const crossView = await requestJson(`/api/service-enquiries/${enquiryId}`, {
      headers: { Authorization: 'Bearer token-cust-b' },
    });
    assert.equal(crossView.status, 403);

    const crossDownload = await requestJson(
      `/api/service-enquiries/${enquiryId}/attachments/${attachmentId}/download`,
      { headers: { Authorization: 'Bearer token-cust-b' } }
    );
    assert.equal(crossDownload.status, 403);

    // Owner & admin receive signed download URL
    const ownerDownload = await requestJson(
      `/api/service-enquiries/${enquiryId}/attachments/${attachmentId}/download`,
      { headers: { Authorization: 'Bearer token-cust-a' } }
    );
    assert.equal(ownerDownload.status, 200);
    assert.ok(ownerDownload.json.data.downloadUrl.includes('exp=300'));

    // Admin updates enquiry status
    const adminStatus = await requestJson(`/api/admin/services/enquiries/${enquiryId}/status`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer token-admin' },
      body: { status: 'under_review', adminNotes: 'Scoping architecture' },
    });
    assert.equal(adminStatus.status, 200);
    assert.equal(adminStatus.json.data.status, 'under_review');

    // Deleting a service referenced by historical enquiry safely deactivates it
    const deleteUsedSvc = await requestJson(`/api/admin/services/${activeServiceId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(deleteUsedSvc.status, 200);
    assert.equal(deleteUsedSvc.json.data.deactivated, true);
    assert.equal(serviceStore.get(activeServiceId).isActive, false);

    // Unused/inactive category check cleanup (otherCategoryId is unused -> deletes cleanly)
    const deleteOtherCat = await requestJson(`/api/admin/services/categories/${otherCategoryId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(deleteOtherCat.status, 200);
  });
});
