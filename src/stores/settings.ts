import { create } from 'zustand';
import { globalStorage as storage } from '../services/storage';

interface State {
  theme: 'dark' | 'light';
  sidebarWidth: number;
  responseHeight: number;
  serverUrl: string;
  loaded: boolean;
  load: () => Promise<void>;
  setTheme: (t: 'dark' | 'light') => void;
  setSidebarWidth: (w: number) => void;
  setResponseHeight: (h: number) => void;
  setServerUrl: (u: string) => void;
  save: () => Promise<void>;
}

export const useSettings = create<State>((set, get) => ({
  theme: 'dark',
  sidebarWidth: 280,
  responseHeight: 40,
  serverUrl: (import.meta as any).env?.VITE_API_URL || 'http://149.50.144.215:3022',
  loaded: false,
  load: async () => {
    const d = await storage.get<any>('settings');
    if (d) set({ theme: d.theme || 'dark', sidebarWidth: d.sidebarWidth || 280, responseHeight: d.responseHeight || 40, serverUrl: d.serverUrl || get().serverUrl, loaded: true });
    else set({ loaded: true });
  },
  setTheme: (t) => { set({ theme: t }); get().save(); },
  setSidebarWidth: (w) => { set({ sidebarWidth: w }); get().save(); },
  setResponseHeight: (h) => { set({ responseHeight: h }); get().save(); },
  setServerUrl: (u) => { set({ serverUrl: u }); get().save(); },
  save: async () => {
    const { theme, sidebarWidth, responseHeight, serverUrl } = get();
    await storage.set('settings', { theme, sidebarWidth, responseHeight, serverUrl });
  },
}));