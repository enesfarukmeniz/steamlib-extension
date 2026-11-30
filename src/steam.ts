import type { Client, ClientApp, Nickname, Snapshot } from './protocol';

export type Fetch = typeof fetch;

const STORE = 'https://store.steampowered.com';
const API = 'https://api.steampowered.com';
const STEAM_ID_BASE = 76561197960265728n;

export class SteamError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = 'SteamError';
  }
}

export async function getAccessToken(fetchFn: Fetch): Promise<string | null> {
  const res = await fetchFn(`${STORE}/pointssummary/ajaxgetasyncconfig`, {
    credentials: 'include'
  });
  if (!res.ok) {
    throw new SteamError(`token: HTTP ${res.status}`, res.status);
  }
  const body = (await res.json().catch(() => null)) as { data?: { webapi_token?: unknown } } | null;
  const token = body?.data?.webapi_token;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

export function steamIdOfToken(token: string): string | null {
  const part = token.split('.')[1];
  if (!part) {
    return null;
  }
  try {
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown };
    return typeof json.sub === 'string' && /^7656119\d{10}$/.test(json.sub) ? json.sub : null;
  } catch {
    return null;
  }
}

async function call<T>(
  fetchFn: Fetch,
  token: string,
  path: string,
  params: Record<string, string>,
  method: 'GET' | 'POST' = 'GET'
): Promise<T> {
  const query = new URLSearchParams({
    access_token: token,
    ...params
  });
  // the token is the only credential; no cookies go to the API host
  const res =
    method === 'GET'
      ? await fetchFn(`${API}/${path}?${query}`, { credentials: 'omit' })
      : await fetchFn(`${API}/${path}`, {
          method: 'POST',
          body: query,
          credentials: 'omit'
        });
  if (!res.ok) {
    throw new SteamError(`${path}: HTTP ${res.status}`, res.status);
  }
  const body = (await res.json().catch(() => null)) as { response?: T } | null;
  if (!body || typeof body !== 'object' || !('response' in body)) {
    throw new SteamError(`${path}: unexpected answer`);
  }
  return body.response as T;
}

interface RawSession {
  client_instanceid?: string | number;
  machine_name?: string;
  os_name?: string;
}
interface RawApp {
  appid?: number;
  app_type?: string;
  installed?: boolean;
  changing?: boolean;
  queue_position?: number;
  running?: boolean;
  update_percentage?: number;
  bytes_required?: string;
}
interface RawAppList {
  apps?: RawApp[];
  bytes_available?: string;
  refetch_interval_sec_full?: number;
  refetch_interval_sec_changing?: number;
  refetch_interval_sec_updating?: number;
}

const bytes = (v: unknown): number | null => {
  const n = typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export async function getSessions(
  fetchFn: Fetch,
  token: string
): Promise<{ instanceId: string; machineName: string; os: string | null }[]> {
  const res = await call<{ sessions?: RawSession[] }>(
    fetchFn,
    token,
    'IClientCommService/GetAllClientLogonInfo/v1/',
    {}
  );
  return (res.sessions ?? [])
    .filter((s) => s.client_instanceid !== undefined && s.machine_name)
    .map((s) => ({
      instanceId: String(s.client_instanceid),
      machineName: s.machine_name!,
      os: s.os_name ?? null
    }));
}

function toApp(a: RawApp): ClientApp | null {
  if (!Number.isSafeInteger(a.appid) || a.app_type !== 'game') {
    return null;
  }
  return {
    appId: a.appid!,
    installed: a.installed === true,
    changing: a.changing === true,
    queued: typeof a.queue_position === 'number' && a.queue_position >= 0,
    running: a.running === true,
    progress: a.changing && typeof a.update_percentage === 'number' ? a.update_percentage : null,
    bytesRequired: bytes(a.bytes_required)
  };
}

export async function getSnapshot(fetchFn: Fetch, token: string): Promise<Snapshot> {
  const sessions = await getSessions(fetchFn, token);
  const refresh = {
    full: 3600,
    changing: 60,
    updating: 10
  };
  const clients: Client[] = [];
  for (const s of sessions) {
    const list = await call<RawAppList>(fetchFn, token, 'IClientCommService/GetClientAppList/v1/', {
      client_instanceid: s.instanceId,
      fields: 'games',
      language: 'english'
    });
    refresh.full = list.refetch_interval_sec_full ?? refresh.full;
    refresh.changing = list.refetch_interval_sec_changing ?? refresh.changing;
    refresh.updating = list.refetch_interval_sec_updating ?? refresh.updating;
    clients.push({
      machineName: s.machineName,
      os: s.os,
      bytesAvailable: bytes(list.bytes_available),
      apps: (list.apps ?? []).map(toApp).filter((a): a is ClientApp => a !== null)
    });
  }
  return {
    clients: clients,
    refresh: refresh
  };
}

export async function getNicknames(fetchFn: Fetch, token: string): Promise<Nickname[]> {
  const res = await call<{ nicknames?: { accountid?: number; nickname?: string }[] }>(
    fetchFn,
    token,
    'IPlayerService/GetNicknameList/v1/',
    {}
  );
  return (res.nicknames ?? [])
    .filter(
      (n) =>
        Number.isSafeInteger(n.accountid) && typeof n.nickname === 'string' && n.nickname.length > 0
    )
    .map((n) => ({
      steamId: String(STEAM_ID_BASE + BigInt(n.accountid!)),
      nickname: n.nickname!
    }));
}

export async function commandApp(
  fetchFn: Fetch,
  token: string,
  action: 'install' | 'uninstall',
  machineName: string,
  appId: number
): Promise<void> {
  const session = (await getSessions(fetchFn, token)).find((s) => s.machineName === machineName);
  if (!session) {
    throw new SteamError(`${machineName} isn't signed in to Steam right now`);
  }
  const path =
    action === 'install'
      ? 'IClientCommService/InstallClientApp/v1/'
      : 'IClientCommService/UninstallClientApp/v1/';
  await call(
    fetchFn,
    token,
    path,
    {
      client_instanceid: session.instanceId,
      appid: String(appId)
    },
    'POST'
  );
}
