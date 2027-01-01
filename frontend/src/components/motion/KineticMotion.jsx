import { useEffect, useRef, useState } from 'react';
import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

import { EASE_EDITORIAL, EASE_OUT_EXPO } from './motionTokens';

/**
 * Masked upward typography reveal inspired by LandoNorris SplitType lines.
 * Attaches IntersectionObserver to the outer non-translated container so clipped
 * children never starve the observer at initial y=100%.
 */
export const MaskedReveal = ({ children, delay = 0, className = '' }) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 'some' });
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: '100%', opacity: 0 }}
        animate={isInView ? { y: '0%', opacity: 1 } : { y: '100%', opacity: 0 }}
        transition={{ duration: 0.72, delay, ease: EASE_EDITORIAL }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Word-by-word masked staggered heading reveal while keeping accessible label.
 */
export const SplitWordReveal = ({
  text,
  as: Tag = 'h2',
  className = '',
  delay = 0,
  stagger = 0.04,
}) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 'some' });
  const prefersReduced = useReducedMotion();
  if (!text) return null;
  if (prefersReduced) return <Tag className={className}>{text}</Tag>;

  const words = text.split(' ');
  return (
    <Tag ref={ref} className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-bottom mr-[0.26em] last:mr-0"
        >
          <motion.span
            className="inline-block"
            initial={{ y: '110%', opacity: 0 }}
            animate={isInView ? { y: '0%', opacity: 1 } : { y: '110%', opacity: 0 }}
            transition={{
              duration: 0.68,
              delay: delay + idx * stagger,
              ease: EASE_EDITORIAL,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
};

/**
 * VantaUI-style blur-to-sharp viewport reveal for editorial section headings and blocks.
 */
export const BlurFadeReveal = ({
  children,
  delay = 0,
  y = 16,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial={{ opacity: 0, y, filter: 'blur(8px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.65, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Smooth viewport section/card entrance without bouncy overshoot.
 */
export const ScrollReveal = ({
  children,
  delay = 0,
  y = 22,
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
 * Clip-path media wipe inspired by LandoNorris showcase reveals.
 */
export const ImageClipReveal = ({
  children,
  delay = 0,
  className = '',
}) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 'some' });
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <div ref={ref} className={className}>
      <motion.div
        initial={{ clipPath: 'inset(10% 0% 10% 0% round 14px)', opacity: 0.35, scale: 1.04 }}
        animate={
          isInView
            ? { clipPath: 'inset(0% 0% 0% 0% round 14px)', opacity: 1, scale: 1 }
            : { clipPath: 'inset(10% 0% 10% 0% round 14px)', opacity: 0.35, scale: 1.04 }
        }
        transition={{ duration: 0.78, delay, ease: EASE_EDITORIAL }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Clipped dual-line vertical text-roll swap on hover (LandoNorris [data-anim="text-hover"]).
 */
export const RollingTextHover = ({ label, className = '' }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <span className={className}>{label}</span>;

  return (
    <span className={`group/roll relative inline-flex overflow-hidden leading-tight ${className}`}>
      <span className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.65,0.05,0,1)] group-hover/roll:-translate-y-full">
        {label}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-0 inline-block translate-y-full transition-transform duration-300 ease-[cubic-bezier(0.65,0.05,0,1)] group-hover/roll:translate-y-0"
      >
        {label}
      </span>
    </span>
  );
};

/**
 * Subtle magnetic pointer attraction for primary storefront CTA actions.
 */
export const MagneticButton = ({
  children,
  className = '',
  strength = 6,
}) => {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 20, mass: 0.25 });
  const springY = useSpring(y, { stiffness: 260, damping: 20, mass: 0.25 });

  const handleMouseMove = (e) => {
    if (prefersReduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    x.set(Math.max(-1, Math.min(1, relX)) * strength);
    y.set(Math.max(-1, Math.min(1, relY)) * strength);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  if (prefersReduced) return <div className={`inline-block ${className}`}>{children}</div>;

  return (
    <motion.div
      ref={ref}
      style={{ x: springX, y: springY }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
};

/**
 * Scroll-scrubbed vertical parallax container.
 */
export const ParallaxContainer = ({ children, offset = 28, className = '' }) => {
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
 * Scroll-scrubbed horizontal drift gallery track (overflow-safe).
 */
export const HorizontalScrollShowcase = ({ children, className = '' }) => {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const rawX = useTransform(scrollYProgress, [0, 1], ['2%', '-6%']);
  const x = useSpring(rawX, { stiffness: 110, damping: 24, mass: 0.45 });

  return (
    <div ref={ref} className={`w-full overflow-hidden ${className}`}>
      {prefersReduced ? (
        <div className="flex gap-5 overflow-x-auto pb-2">{children}</div>
      ) : (
        <motion.div style={{ x }} className="flex gap-5 will-change-transform">
          {children}
        </motion.div>
      )}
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
      className="fixed top-0 left-0 right-0 h-[2px] bg-[#00C853] origin-left z-50 pointer-events-none"
    />
  );
};

/**
 * Fixed right-edge vertical scroll track indicator inspired by LandoNorris.
 */
export const SideScrollRail = () => {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleY = useSpring(scrollYProgress, {
    stiffness: 200,
    damping: 28,
    restDelta: 0.001,
  });

  if (prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="hidden xl:flex fixed right-2.5 top-1/2 -translate-y-1/2 z-30 h-36 w-[3px] rounded-full bg-white/[0.08] pointer-events-none overflow-hidden"
    >
      <motion.div
        style={{ scaleY }}
        className="w-full h-full bg-[#00C853] origin-top rounded-full"
      />
    </div>
  );
};

/**
 * Subtle desktop cursor follower ring (auto-disabled on touch and reduced-motion).
 */
export const DesktopCursorFollower = () => {
  const prefersReduced = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);
  const smoothX = useSpring(cursorX, { stiffness: 360, damping: 28, mass: 0.25 });
  const smoothY = useSpring(cursorY, { stiffness: 360, damping: 28, mass: 0.25 });

  useEffect(() => {
    if (prefersReduced || typeof window === 'undefined') return undefined;
    const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return undefined;

    const frame = window.requestAnimationFrame(() => setEnabled(true));

    const handleMove = (e) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
      const target = e.target;
      const isControl =
        target &&
        typeof target.closest === 'function' &&
        Boolean(target.closest('a, button, [role="button"], input, select'));
      setInteractive(isControl);
    };

    const handleLeave = () => {
      cursorX.set(-100);
      cursorY.set(-100);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
    };
  }, [prefersReduced, cursorX, cursorY]);

  if (!enabled || prefersReduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x: smoothX,
        y: smoothY,
        translateX: '-50%',
        translateY: '-50%',
      }}
      animate={{
        scale: interactive ? 1.55 : 1,
        opacity: interactive ? 0.65 : 0.32,
      }}
      transition={{ duration: 0.16 }}
      className="hidden lg:block fixed top-0 left-0 z-50 pointer-events-none w-5 h-5 rounded-full border border-[#00C853]/70 mix-blend-difference"
    />
  );
};

/**
 * High-speed editorial ticker strip clamped against horizontal page overflow.
 */
export const KineticMarquee = ({ items = [], className = '' }) => {
  if (!items.length) return null;
  const repeated = [...items, ...items, ...items];

  return (
    <div
      className={`w-full max-w-full overflow-hidden border-y border-white/[0.08] bg-[#0A0A0C] py-3 select-none ${className}`}
      aria-hidden="true"
    >
      <div className="sk-marquee-track flex items-center gap-8 w-max">
        {repeated.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A1A1AA] whitespace-nowrap"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#00C853]" />
            <span>{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

/**
 * Subtle elevation panel interaction (no floating neon blobs).
 */
export const InteractivePanel = ({ children, className = '', onClick }) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <div onClick={onClick} className={className}>
        {children}
      </div>
    );
  }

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
