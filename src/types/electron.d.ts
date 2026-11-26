export interface StorageAPI {
  get: (name: string) => Promise<any>;
  set: (name: string, data: any) => Promise<boolean>;
  delete: (name: string) => Promise<boolean>;
}
export interface HttpAPI {
  send: (req: any) => Promise<any>;
}
export interface RequestAPI {
  build: (req: any) => Promise<any>;
}
export interface DialogAPI {
  openFile: (opts?: any) => Promise<string[] | null>;
  saveFile: (opts?: any) => Promise<string | null>;
}
export interface FileAPI {
  read: (p: string) => Promise<string | null>;
  write: (p: string, c: string) => Promise<boolean>;
}
export interface ShellAPI {
  openExternal: (url: string) => Promise<void>;
}
export interface CryptoAPI {
  hashPassword: (p: string) => Promise<{ hash: string; salt: string }>;
  verifyPassword: (p: string, h: string, s: string) => Promise<boolean>;
}
declare global {
  interface Window {
    api: {
      storage: StorageAPI;
      http: HttpAPI;
      request: RequestAPI;
      dialog: DialogAPI;
      file: FileAPI;
      crypto: CryptoAPI;
      shell: ShellAPI;
    };
  }
}
export {};