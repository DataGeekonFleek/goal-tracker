import { create } from 'zustand';
import { ViewMode } from '@/types';

interface AppState {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  selectedDate: Date;
  setSelectedDate: (date: Date) => void;
}

export const useAppStore = create<AppState>((set) => ({
  viewMode: 'weekly',
  setViewMode: (mode) => set({ viewMode: mode }),
  selectedDate: new Date(),
  setSelectedDate: (date) => set({ selectedDate: date }),
}));
