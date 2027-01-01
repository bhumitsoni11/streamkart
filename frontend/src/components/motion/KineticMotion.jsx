import { useRef } from 'react';
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useReducedMotion,
} from 'framer-motion';

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1];

/**
 * Masked upward typography reveal inspired by editorial sports/brand motion.
 */
export const MaskedReveal = ({ children, delay = 0, className = '' }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: '100%', opacity: 0 }}
        whileInView={{ y: '0%', opacity: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.65, delay, ease: EASE_OUT_EXPO }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Smooth viewport section/card entrance without bouncy spring overshoot.
 */
export const ScrollReveal = ({
  children,
  delay = 0,
  y = 24,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.6, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Scroll-scrubbed vertical parallax & subtle scale container.
 */
export const ParallaxContainer = ({ children, offset = 32, className = '' }) => {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const rawY = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  const y = useSpring(rawY, { stiffness: 120, damping: 24, mass: 0.4 });

  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
};

/**
 * Top scroll progress hairline indicator along viewport top edge.
 */
export const ScrollProgressBar = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2px] bg-[#7C3AED] origin-left z-50 pointer-events-none"
    />
  );
};

/**
 * High-speed editorial ticker strip inspired by motorsport telemetry banners.
 */
export const KineticMarquee = ({ items = [], className = '' }) => {
  if (!items.length) return null;
  const repeated = [...items, ...items, ...items];

  return (
    <div
      className={`overflow-hidden border-y border-white/[0.08] bg-[#0A0A0C] py-3 select-none ${className}`}
      aria-hidden="true"
    >
      <div className="sk-marquee-track flex items-center gap-8 w-max">
        {repeated.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A1A1AA] whitespace-nowrap"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
            <span>{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

/**
 * Subtle cursor spotlight card border/surface interaction (no floating neon blobs).
 */
export const InteractivePanel = ({ children, className = '', onClick }) => {
  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      onClick={onClick}
      className={`transition-[border-color,box-shadow] duration-200 ${className}`}
    >
      {children}
    </motion.div>
  );
};
