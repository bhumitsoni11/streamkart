import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { HiSearch } from 'react-icons/hi';
import ProductCard from '../../components/cards/ProductCard';
import BundleCard from '../../components/cards/BundleCard';
import SearchBar from '../../components/ui/SearchBar';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useProducts } from '../../hooks/useProducts';
import api from '../../services/api';

const Search = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const q = searchParams.get('q') || '';

  const { data: prodData, isLoading: loadingProds } = useProducts(
    `search=${encodeURIComponent(q)}&limit=24`,
    { enabled: Boolean(q.trim()) }
  );

  const { data: bundleData, isLoading: loadingBundles } = useQuery({
    queryKey: ['searchBundles', q],
    queryFn: async () => await api.get(`/bundles?search=${encodeURIComponent(q)}&limit=12`),
    enabled: Boolean(q.trim()),
  });

  const products = prodData?.data || [];
  const bundles = bundleData?.data || [];
  const isLoading = loadingProds || loadingBundles;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="max-w-2xl space-y-4">
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">Search catalog</h1>
        <SearchBar
          initialValue={q}
          onSearch={(next) => navigate(`/search?q=${encodeURIComponent(next)}`)}
          placeholder="Search products, tools, bundles"
        />
      </div>

      {!q.trim() ? (
        <EmptyState
          icon={HiSearch}
          title="Enter a search term"
          description="Search by product name, tool category, or bundle keyword."
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : products.length === 0 && bundles.length === 0 ? (
        <EmptyState
          icon={HiSearch}
          title={`No results for "${q}"`}
          description="Try another keyword or browse all categories."
        />
      ) : (
        <div className="space-y-10">
          {products.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[#F4F4F5]">
                Products ({products.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {products.map((product) => (
                  <ProductCard key={product._id} product={product} />
                ))}
              </div>
            </section>
          )}

          {bundles.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[#F4F4F5]">
                Bundles ({bundles.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {bundles.map((bundle) => (
                  <BundleCard key={bundle._id} bundle={bundle} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default Search;
