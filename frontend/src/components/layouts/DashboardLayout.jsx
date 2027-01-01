import { useOutlet, useLocation, ScrollRestoration } from 'react-router-dom';
import { motion } from 'framer-motion';
import Navbar from '../common/Navbar';
import Sidebar from '../common/Sidebar';
import PaymentApprovalHandler from '../../components/PaymentApprovalHandler';
import { EASE_OUT_EXPO } from '../motion/motionTokens';

const DashboardLayout = () => {
  const outlet = useOutlet();
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen bg-[#0F0F12] text-[#F4F4F5]">
      <Navbar />
      <PaymentApprovalHandler />
      <Sidebar />
      <main className="pt-[72px] min-h-screen overflow-x-hidden lg:pl-[256px]">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          className="max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-8"
        >
          {outlet}
        </motion.div>
      </main>
      <ScrollRestoration />
    </div>
  );
};

export default DashboardLayout;
