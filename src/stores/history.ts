import { create } from 'zustand';
import { uid } from '../utils/id';
import type { HistoryEntry } from '../types/models';
import { storage } from '../services/storage';

interface State {
  entries: HistoryEntry[];
  loaded: boolean;
  load: () => Promise<void>;
  save: () => Promise<void>;
  add: (e: Omit<HistoryEntry,'id'>) => void;
  clear: () => void;
  remove: (id: string) => void;
}

export const useHistory = create<State>((set, get) => ({
  entries: [],
  loaded: false,
  load: async () => {
    const data = await storage.get<any>('history');
    if (data) set({ entries: data.entries || [], loaded: true });
    else set({ loaded: true });
  },
  save: async () => { await storage.set('history', { entries: get().entries }); },
  add: (e) => {
    const entry: HistoryEntry = { id: uid(), ...e };
    set(s => ({ entries: [entry, ...s.entries].slice(0, 500) }));
    get().save();
  },
  clear: () => { set({ entries: [] }); get().save(); },
  remove: (id) => { set(s => ({ entries: s.entries.filter(e => e.id !== id) })); get().save(); },
}));