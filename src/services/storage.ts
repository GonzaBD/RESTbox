async function currentUserId(): Promise<string | null> {
  try {
    const { useAuth } = await import('../stores/auth');
    return useAuth.getState().currentUser?.id || null;
  } catch {
    return null;
  }
}

function scope(name: string, userId: string | null) {
  return userId ? `u_${userId}_${name}` : name;
}

export const globalStorage = {
  async get<T>(name: string): Promise<T | null> {
    if (window?.api?.storage) return window.api.storage.get(name);
    try { return JSON.parse(localStorage.getItem(name) || 'null'); } catch { return null; }
  },
  async set(name: string, data: any): Promise<void> {
    if (window?.api?.storage) { await window.api.storage.set(name, data); return; }
    localStorage.setItem(name, JSON.stringify(data));
  },
  async delete(name: string): Promise<void> {
    if (window?.api?.storage) { await window.api.storage.delete(name); return; }
    localStorage.removeItem(name);
  },
};

export const storage = {
  async get<T>(name: string): Promise<T | null> {
    const uid = await currentUserId();
    const key = scope(name, uid);
    if (window?.api?.storage) return window.api.storage.get(key);
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
  },
  async set(name: string, data: any): Promise<void> {
    const uid = await currentUserId();
    const key = scope(name, uid);
    if (window?.api?.storage) { await window.api.storage.set(key, data); return; }
    localStorage.setItem(key, JSON.stringify(data));
  },
  async delete(name: string): Promise<void> {
    const uid = await currentUserId();
    const key = scope(name, uid);
    if (window?.api?.storage) { await window.api.storage.delete(key); return; }
    localStorage.removeItem(key);
  },
};