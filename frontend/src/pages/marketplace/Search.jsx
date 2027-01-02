import { useSearchParams, useNavigate } from 'react-router-dom';
import { HiSearch } from 'react-icons/hi';
import ProductCard from '../../components/cards/ProductCard';
import SearchBar from '../../components/ui/SearchBar';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useProducts } from '../../hooks/useProducts';

const Search = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const q = searchParams.get('q') || '';

  const { data: prodData, isLoading } = useProducts(
    `search=${encodeURIComponent(q)}&limit=24`,
    { enabled: Boolean(q.trim()) }
  );

  const products = prodData?.data || [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="max-w-2xl space-y-4">
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">Search catalog</h1>
        <SearchBar
          initialValue={q}
          onSearch={(next) => navigate(`/search?q=${encodeURIComponent(next)}`)}
          placeholder="Search products, tools, software"
        />
      </div>

      {!q.trim() ? (
        <EmptyState
          icon={HiSearch}
          title="Enter a search term"
          description="Search by product name or software category."
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={HiSearch}
          title={`No results for "${q}"`}
          description="Try another keyword or browse all categories."
        />
      ) : (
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
    </div>
  );
};

export default Search;
