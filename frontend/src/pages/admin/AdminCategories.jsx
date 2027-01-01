import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { HiOutlineInformationCircle, HiArrowRight, HiOutlineTag } from 'react-icons/hi';
import { getPublicCategoryStats } from '../../services/admin.service';
import { D2C_CATEGORY_CATALOG } from '../../utils/catalog';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

const AdminCategories = () => {
  const { data: stats, isLoading } = useQuery({
    queryKey: ['publicStats'],
    queryFn: async () => {
      const res = await getPublicCategoryStats();
      return res.data || {};
    },
  });

  const countMap = stats?.categories || {};

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
            Taxonomy
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Product Categories
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            StreamKart D2C taxonomy and live active product counts served by `/api/public/stats`.
          </p>
        </div>

        <Link to="/admin/products">
          <Button size="sm">Manage Products</Button>
        </Link>
      </div>

      {/* Honest Backend Scope Notice */}
      <div className="p-4 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-start gap-3 text-xs text-[#BFDBFE]">
        <HiOutlineInformationCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Category slugs are currently validated against the backend D2C enum (`D2C_CATEGORIES` in `backend/src/utils/d2c.ts`). Dedicated dynamic category create/rename endpoints (`POST/PUT/DELETE /api/categories`) are not yet implemented in the backend API.
        </p>
      </div>

      {/* Category Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {D2C_CATEGORY_CATALOG.map((cat) => {
          const activeCount = Number(countMap[cat.value] || 0);
          return (
            <div
              key={cat.value}
              className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="inline-flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center">
                      <HiOutlineTag className="w-4 h-4" />
                    </div>
                    <code className="text-xs font-mono text-[#71717A]">{cat.value}</code>
                  </div>
                  <Badge variant={activeCount > 0 ? 'success' : 'neutral'} size="sm">
                    {isLoading ? '...' : `${activeCount} active`}
                  </Badge>
                </div>

                <h2 className="text-base font-semibold text-[#F4F4F5]">{cat.label}</h2>
                <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">{cat.description}</p>
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
                <Link
                  to={`/admin/products?category=${cat.value}`}
                  className="text-[#A78BFA] hover:text-[#C4B5FD] font-medium inline-flex items-center gap-1"
                >
                  Filter in Products <HiArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to={`/categories/${cat.value}`}
                  className="text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
                >
                  Storefront
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AdminCategories;
