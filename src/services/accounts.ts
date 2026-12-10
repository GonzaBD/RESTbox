import { globalStorage } from './storage';

export interface KnownAccount {
  userId: string;
  email: string;
  name: string;
  sealed: string;
  lastLogin: number;
}

const KEY = 'auth:accounts';

function secrets() {
  return (window as any)?.api?.secrets as { seal: (t: string) => Promise<string | null>; open: (s: string) => Promise<string | null> } | undefined;
}

export async function listAccounts(): Promise<KnownAccount[]> {
  const list = (await globalStorage.get<KnownAccount[]>(KEY)) || [];
  return [...list].sort((a, b) => b.lastLogin - a.lastLogin);
}

export async function rememberAccount(user: { id: string; email: string; name?: string }, refreshToken: string) {
  const s = secrets();
  if (!s) return;
  const sealed = await s.seal(refreshToken);
  if (!sealed) return;
  const rest = (await listAccounts()).filter(a => a.userId !== user.id);
  await globalStorage.set(KEY, [{ userId: user.id, email: user.email, name: user.name || user.email, sealed, lastLogin: Date.now() }, ...rest]);
}

export async function openRefreshToken(acc: KnownAccount): Promise<string | null> {
  return (await secrets()?.open(acc.sealed)) ?? null;
}

export async function forgetAccount(userId: string) {
  const rest = (await listAccounts()).filter(a => a.userId !== userId);
  await globalStorage.set(KEY, rest);
}
