import { create } from 'zustand';
import { uid } from '../utils/id';
import type { Tab, ApiRequest } from '../types/models';

interface State {
  tabs: Tab[];
  activeId: string | null;
  pendingCloseId: string | null;
  requestClose: (id: string) => void;
  confirmClose: () => void;
  cancelClose: () => void;
  openNew: (req?: Partial<ApiRequest>) => string;
  openSaved: (requestId: string, req: ApiRequest) => string;
  close: (id: string) => void;
  setActive: (id: string) => void;
  updateTab: (id: string, patch: Partial<Tab>) => void;
  updateRequest: (id: string, patch: Partial<ApiRequest>) => void;
  setResponse: (id: string, res: any) => void;
}

const blankRequest = (): ApiRequest => ({
  id: uid(),
  name: 'Nueva petición',
  method: 'GET',
  url: '',
  params: [],
  headers: [],
  auth: { type: 'none' },
  body: { type: 'none' },
  config: { timeout: 30000, followRedirects: true },
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

export const useTabs = create<State>((set, get) => ({
  tabs: [],
  activeId: null,
  pendingCloseId: null,
  openNew: (req) => {
    const r = { ...blankRequest(), ...(req || {}) };
    const t: Tab = { id: uid(), request: r, dirty: false };
    set(s => ({ tabs: [...s.tabs, t], activeId: t.id }));
    return t.id;
  },
  openSaved: (requestId, req) => {
    const existing = get().tabs.find(t => t.requestId === requestId);
    if (existing) { set({ activeId: existing.id }); return existing.id; }
    const t: Tab = { id: uid(), requestId, request: JSON.parse(JSON.stringify(req)), dirty: false };
    set(s => ({ tabs: [...s.tabs, t], activeId: t.id }));
    return t.id;
  },
  requestClose: (id) => {
    const t = get().tabs.find(x => x.id === id);
    if (t && t.dirty) set({ pendingCloseId: id });
    else get().close(id);
  },
  confirmClose: () => {
    const id = get().pendingCloseId;
    set({ pendingCloseId: null });
    if (id) get().close(id);
  },
  cancelClose: () => set({ pendingCloseId: null }),
  close: (id) => {
    set(s => {
      const tabs = s.tabs.filter(t => t.id !== id);
      let activeId = s.activeId;
      if (activeId === id) {
        activeId = tabs.length ? tabs[tabs.length - 1].id : null;
      }
      return { tabs, activeId };
    });
  },
  setActive: (id) => set({ activeId: id }),
  updateTab: (id, patch) => set(s => ({ tabs: s.tabs.map(t => t.id === id ? { ...t, ...patch } : t) })),
  updateRequest: (id, patch) => set(s => ({ tabs: s.tabs.map(t => t.id === id ? { ...t, request: { ...t.request, ...patch }, dirty: true } : t) })),
  setResponse: (id, res) => set(s => ({ tabs: s.tabs.map(t => t.id === id ? { ...t, response: res } : t) })),
}));