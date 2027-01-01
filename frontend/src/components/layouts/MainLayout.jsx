import { useOutlet, useLocation, ScrollRestoration } from 'react-router-dom';
import { motion } from 'framer-motion';
import Navbar from '../common/Navbar';
import Footer from '../common/Footer';
import GlobalLoginPrompt from '../common/GlobalLoginPrompt';
import PaymentApprovalHandler from '../../components/PaymentApprovalHandler';
import {
  DesktopCursorFollower,
  ScrollProgressBar,
  SideScrollRail,
} from '../motion/KineticMotion';
import { EASE_EDITORIAL } from '../motion/motionTokens';

const MainLayout = () => {
  const outlet = useOutlet();
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen sk-vantaui-footer flex flex-col overflow-x-clip">
      <ScrollProgressBar />
      <SideScrollRail />
      <DesktopCursorFollower />
      <Navbar />
      <PaymentApprovalHandler />

      {/* Main content forms a rounded curtain above the sticky VantaUI starry footer */}
      <main className="relative z-10 flex-1 pt-[84px] bg-[#0F0F12] text-[#F4F4F5] rounded-b-[28px] sm:rounded-b-[40px] border-b border-white/[0.08] overflow-x-clip shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: EASE_EDITORIAL }}
        >
          {outlet}
        </motion.div>
      </main>

      <Footer />
      <GlobalLoginPrompt />
      <ScrollRestoration />
    </div>
  );
};

export default MainLayout;
