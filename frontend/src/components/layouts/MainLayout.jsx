import { useOutlet, ScrollRestoration } from 'react-router-dom';
import Navbar from '../common/Navbar';
import Footer from '../common/Footer';
import GlobalLoginPrompt from '../common/GlobalLoginPrompt';
import PaymentApprovalHandler from '../../components/PaymentApprovalHandler';

const MainLayout = () => {
  const outlet = useOutlet();

  return (
    <div className="min-h-screen bg-[#0F0F12] text-[#F4F4F5] flex flex-col">
      <Navbar />
      <PaymentApprovalHandler />
      <main className="flex-1 pt-[72px] overflow-x-hidden">{outlet}</main>
      <Footer />
      <GlobalLoginPrompt />
      <ScrollRestoration />
    </div>
  );
};

export default MainLayout;
