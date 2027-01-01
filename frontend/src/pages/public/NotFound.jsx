import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button';

const NotFound = () => (
  <div className="min-h-[80vh] bg-[#0A0A0C] flex items-center justify-center px-4">
    <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-8 sm:p-10 max-w-md w-full text-center">
      <p className="text-5xl font-bold font-mono text-[#8B5CF6] mb-3">404</p>
      <h1 className="text-xl font-semibold text-[#F4F4F5] mb-2">Page Not Found</h1>
      <p className="text-sm text-[#A1A1AA] mb-6">
        The route you requested does not exist or has been retired.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Link to="/">
          <Button className="w-full sm:w-auto">Go Home</Button>
        </Link>
        <Link to="/products">
          <Button variant="secondary" className="w-full sm:w-auto">Browse Products</Button>
        </Link>
      </div>
    </div>
  </div>
);

export default NotFound;
