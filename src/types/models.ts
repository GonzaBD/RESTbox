export type HttpMethod = 'GET'|'POST'|'PUT'|'PATCH'|'DELETE'|'HEAD'|'OPTIONS'|string;

export interface KV {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  description?: string;
}

export interface AuthConfig {
  type: 'none'|'basic'|'bearer'|'jwt'|'apikey'|'oauth1'|'oauth2'|'digest'|'aws'|'custom';
  username?: string;
  password?: string;
  token?: string;
  key?: string;
  value?: string;
  in?: 'header'|'query';
  header?: string;
  // oauth/custom extras
  [k: string]: any;
}

export interface BodyField extends KV {
  type?: 'text'|'file';
  filePath?: string;
}

export interface RequestBody {
  type: 'none'|'raw'|'json'|'xml'|'text'|'js'|'html'|'form'|'multipart'|'binary';
  raw?: string;
  form?: BodyField[];
  multipart?: BodyField[];
  binary?: { filePath?: string };
}

export interface RequestConfig {
  verifySSL?: boolean;
  followRedirects?: boolean;
  timeout?: number;
  ssl?: any;
  proxy?: { enabled: boolean; protocol?: string; host?: string; port?: number; auth?: {username:string;password:string} };
}

export interface ApiRequest {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KV[]; // query params
  pathParams?: KV[];
  headers: KV[];
  auth: AuthConfig;
  body: RequestBody;
  config: RequestConfig;
  // scripts
  preScript?: string;
  postScript?: string;
  tests?: string;
  // meta
  collectionId?: string;
  folderId?: string;
  order?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  collectionId: string;
  parentId?: string;
  order: number;
}

export interface Collection {
  id: string;
  name: string;
  parentId?: string;
  description?: string;
  variables?: KV[];
  auth?: AuthConfig;
  createdBy?: string;
  createdByName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Environment {
  id: string;
  name: string;
  variables: KV[];
  active: boolean;
  createdBy?: string;
  createdByName?: string;
}

export interface Workspace {
  id: string;
  name: string;
}

export interface HistoryEntry {
  id: string;
  method: string;
  url: string;
  status: number;
  duration: number;
  size: number;
  timestamp: string;
  request: ApiRequest;
  response?: any;
}

export interface Tab {
  id: string;
  requestId?: string; // if saved request
  request: ApiRequest;
  response?: any;
  dirty: boolean;
}

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface User {
  id: string;
  username: string;
  displayName?: string;
  role: UserRole;
  passwordHash: string;
  salt: string;
  createdAt: number;
}