import { HiOutlineMoon, HiOutlineSun, HiOutlineDesktopComputer } from 'react-icons/hi';
import useUiStore from '../../store/uiStore';

const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark', icon: HiOutlineMoon },
  { id: 'light', label: 'Light', icon: HiOutlineSun },
  { id: 'system', label: 'System', icon: HiOutlineDesktopComputer },
];

const ThemeToggle = ({ showLabels = false, className = '' }) => {
  const { theme, setTheme } = useUiStore();

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className={`inline-flex items-center p-0.5 rounded-[8px] bg-[#16161A] border border-white/[0.08] ${className}`}
    >
      {THEME_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            aria-pressed={active}
            aria-label={`Switch to ${opt.label} theme`}
            title={`${opt.label} theme`}
            className={`inline-flex items-center justify-center gap-1.5 h-7 ${
              showLabels ? 'px-2.5 text-xs font-medium' : 'w-7'
            } rounded-[6px] transition-colors cursor-pointer ${
              active
                ? 'bg-[#00C853] text-[#050A06]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {showLabels && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
};

export default ThemeToggle;
