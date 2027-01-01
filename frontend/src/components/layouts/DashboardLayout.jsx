import { useOutlet, ScrollRestoration } from 'react-router-dom';
import Navbar from '../common/Navbar';
import Sidebar from '../common/Sidebar';
import PaymentApprovalHandler from '../../components/PaymentApprovalHandler';

const DashboardLayout = () => {
  const outlet = useOutlet();

  return (
    <div className="min-h-screen bg-[#0F0F12] text-[#F4F4F5]">
      <Navbar />
      <PaymentApprovalHandler />
      <Sidebar />
      <main className="pt-[72px] min-h-screen overflow-x-hidden lg:pl-[256px]">
        <div className="max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-8">{outlet}</div>
      </main>
      <ScrollRestoration />
    </div>
  );
};

export default DashboardLayout;
