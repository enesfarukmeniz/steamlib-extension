export const PROTOCOL = 1;

export type RequestType = 'hello' | 'snapshot' | 'nicknames' | 'install' | 'uninstall';
export const REQUEST_TYPES: readonly RequestType[] = [
  'hello',
  'snapshot',
  'nicknames',
  'install',
  'uninstall'
];

export interface PageMessage {
  source: 'steamlib-page';
  id: string;
  type: RequestType;
  steamId?: string;
  payload?: unknown;
}

export interface ExtensionRequest {
  type: RequestType;
  steamId?: string;
  payload?: unknown;
}

export type ErrorCode = 'signed_out' | 'account_mismatch' | 'steam_error' | 'bad_request';

export type ExtensionResult =
  | { ok: true; data: unknown }
  | { ok: false; error: ErrorCode; detail?: string; browserSteamId?: string };

export type ExtensionReply = { source: 'steamlib-extension'; id: string } & ExtensionResult;

export interface Hello {
  protocol: number;
  version: string;
  steamId: string | null;
}

export interface ClientApp {
  appId: number;
  installed: boolean;
  changing: boolean;
  downloading: boolean;
  queued: boolean;
  scheduled: boolean;
  running: boolean;
  progress: number | null;
  bytesRequired: number | null;
  bytesDownloaded: number | null;
  bytesToDownload: number | null;
}

export interface Client {
  machineName: string;
  os: string | null;
  bytesAvailable: number | null;
  apps: ClientApp[];
}

export interface Snapshot {
  clients: Client[];
  refresh: { full: number; changing: number; updating: number };
}

export interface Nickname {
  steamId: string;
  nickname: string;
}

export interface AppCommand {
  machineName: string;
  appId: number;
}

const STEAM_ID = /^7656119\d{10}$/;
export const isSteamId = (v: unknown): v is string => typeof v === 'string' && STEAM_ID.test(v);

export const isPageMessage = (v: unknown): v is PageMessage => {
  if (!v || typeof v !== 'object') {
    return false;
  }
  const m = v as Record<string, unknown>;
  return (
    m.source === 'steamlib-page' &&
    typeof m.id === 'string' &&
    m.id.length > 0 &&
    m.id.length <= 100 &&
    REQUEST_TYPES.includes(m.type as RequestType)
  );
};

export const isAppCommand = (v: unknown): v is AppCommand => {
  if (!v || typeof v !== 'object') {
    return false;
  }
  const c = v as Record<string, unknown>;
  return (
    typeof c.machineName === 'string' &&
    c.machineName.length > 0 &&
    c.machineName.length <= 200 &&
    Number.isSafeInteger(c.appId) &&
    (c.appId as number) > 0
  );
};
