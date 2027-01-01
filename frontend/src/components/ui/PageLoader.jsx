import Spinner from './Spinner';

const PageLoader = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-[#0F0F12]">
    <Spinner size="lg" />
    <span className="text-xs font-mono text-[#71717A]">Loading workspace</span>
  </div>
);

export default PageLoader;
