import { create } from 'zustand';

interface ThemeStore {
  ready: boolean;
  isDayMode: boolean;
  toggleDayMode: () => void;
}

export const useThemeStore = create<ThemeStore>((set) => ({
  ready: false,
  isDayMode: false,
  toggleDayMode: () => set((state) => ({ isDayMode: !state.isDayMode })),
}));