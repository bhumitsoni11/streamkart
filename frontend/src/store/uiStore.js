import { create } from 'zustand';

const STORAGE_KEY = 'streamkart_theme';

export const resolveThemeMode = (theme) => {
  if (theme === 'light' || theme === 'dark') return theme;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
};

export const applyThemeToDocument = (theme) => {
  if (typeof document === 'undefined') return;
  const resolved = resolveThemeMode(theme);
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(resolved);
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
};

const getInitialTheme = () => {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage read restrictions
  }
  return 'system';
};

const initialTheme = getInitialTheme();
applyThemeToDocument(initialTheme);

const useUiStore = create((set) => ({
  sidebarOpen: false,
  theme: initialTheme,
  activeModal: null,

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  setTheme: (theme) => {
    const next = theme === 'dark' || theme === 'light' || theme === 'system' ? theme : 'system';
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage write restrictions
    }
    applyThemeToDocument(next);
    set({ theme: next });
  },

  openModal: (modalName) => set({ activeModal: modalName }),
  closeModal: () => set({ activeModal: null }),
}));

export default useUiStore;
