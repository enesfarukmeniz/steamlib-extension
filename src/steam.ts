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

export const getAccessToken = async (fetchFn: Fetch): Promise<string | null> => {
  const res = await fetchFn(`${STORE}/pointssummary/ajaxgetasyncconfig`, {
    credentials: 'include'
  });
  if (!res.ok) {
    throw new SteamError(`token: HTTP ${res.status}`, res.status);
  }
  const body = (await res.json().catch(() => null)) as { data?: { webapi_token?: unknown } } | null;
  if (!body || !body.data) {
    return null;
  }
  const token = body.data.webapi_token;
  if (!token || typeof token !== 'string') {
    return null;
  }
  return token;
};

export const steamIdOfToken = (token: string): string | null => {
  const part = token.split('.')[1];
  if (!part) {
    return null;
  }
  try {
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown };
    if (typeof json.sub !== 'string' || !/^7656119\d{10}$/.test(json.sub)) {
      return null;
    }
    return json.sub;
  } catch {
    return null;
  }
};

const call = async <T>(
  fetchFn: Fetch,
  token: string,
  path: string,
  params: Record<string, string>,
  method: 'GET' | 'POST' = 'GET'
): Promise<T> => {
  const query = new URLSearchParams({
    access_token: token,
    ...params
  });
  // the token is the only credential; no cookies go to the API host
  let res: Response;
  if (method === 'GET') {
    res = await fetchFn(`${API}/${path}?${query}`, { credentials: 'omit' });
  } else {
    res = await fetchFn(`${API}/${path}`, {
      method: 'POST',
      body: query,
      credentials: 'omit'
    });
  }
  if (!res.ok) {
    throw new SteamError(`${path}: HTTP ${res.status}`, res.status);
  }
  const body = (await res.json().catch(() => null)) as { response?: T } | null;
  if (!body || !body.response) {
    throw new SteamError(`${path}: unexpected answer`);
  }
  return body.response as T;
};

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
  bytes_downloaded?: string;
  bytes_to_download?: string;
  num_downloading?: number;
  bytes_download_rate?: number;
  rt_time_scheduled?: number;
}
interface RawAppList {
  apps?: RawApp[];
  bytes_available?: string;
  refetch_interval_sec_full?: number;
  refetch_interval_sec_changing?: number;
  refetch_interval_sec_updating?: number;
}

const bytes = (value: string | undefined): number | null => {
  if (!value) {
    return null;
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    return null;
  }
  return n;
};

interface Session {
  instanceId: string;
  machineName: string;
  os: string | null;
}

export const getSessions = async (fetchFn: Fetch, token: string): Promise<Session[]> => {
  const res = await call<{ sessions?: RawSession[] }>(
    fetchFn,
    token,
    'IClientCommService/GetAllClientLogonInfo/v1/',
    {}
  );
  const sessions: Session[] = [];
  if (!res.sessions) {
    return sessions;
  }
  for (const s of res.sessions) {
    if (!s.client_instanceid || !s.machine_name) {
      continue;
    }
    let os: string | null = null;
    if (s.os_name) {
      os = s.os_name;
    }
    sessions.push({
      instanceId: String(s.client_instanceid),
      machineName: s.machine_name,
      os: os
    });
  }
  return sessions;
};

const toApp = (a: RawApp): ClientApp | null => {
  if (!a.appid || a.app_type !== 'game') {
    return null;
  }
  const changing = a.changing === true;
  let downloading = false;
  if (changing && (a.num_downloading || a.bytes_download_rate)) {
    downloading = true;
  }
  let progress: number | null = null;
  if (changing) {
    progress = progressOf(a);
  }
  let queued = false;
  if (a.queue_position !== undefined && a.queue_position >= 0) {
    queued = true;
  }
  return {
    appId: a.appid,
    installed: a.installed === true,
    changing: changing,
    downloading: downloading,
    queued: queued,
    scheduled: Boolean(a.rt_time_scheduled),
    running: a.running === true,
    progress: progress,
    bytesRequired: bytes(a.bytes_required),
    bytesDownloaded: bytes(a.bytes_downloaded),
    bytesToDownload: bytes(a.bytes_to_download)
  };
};

const progressOf = (a: RawApp): number | null => {
  if (a.update_percentage !== undefined) {
    return a.update_percentage;
  }
  const done = bytes(a.bytes_downloaded);
  const total = bytes(a.bytes_to_download);
  if (done === null || !total) {
    return null;
  }
  return Math.min(100, (done / total) * 100);
};

export const getSnapshot = async (fetchFn: Fetch, token: string): Promise<Snapshot> => {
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
    if (list.refetch_interval_sec_full) {
      refresh.full = list.refetch_interval_sec_full;
    }
    if (list.refetch_interval_sec_changing) {
      refresh.changing = list.refetch_interval_sec_changing;
    }
    if (list.refetch_interval_sec_updating) {
      refresh.updating = list.refetch_interval_sec_updating;
    }
    let apps: ClientApp[] = [];
    if (list.apps) {
      apps = list.apps.map(toApp).filter((app) => app !== null);
    }
    clients.push({
      machineName: s.machineName,
      os: s.os,
      bytesAvailable: bytes(list.bytes_available),
      apps: apps
    });
  }
  return {
    clients: clients,
    refresh: refresh
  };
};

export const getNicknames = async (fetchFn: Fetch, token: string): Promise<Nickname[]> => {
  const res = await call<{ nicknames?: { accountid?: number; nickname?: string }[] }>(
    fetchFn,
    token,
    'IPlayerService/GetNicknameList/v1/',
    {}
  );
  const nicknames: Nickname[] = [];
  if (!res.nicknames) {
    return nicknames;
  }
  for (const n of res.nicknames) {
    if (!n.accountid || !n.nickname) {
      continue;
    }
    nicknames.push({
      steamId: String(STEAM_ID_BASE + BigInt(n.accountid)),
      nickname: n.nickname
    });
  }
  return nicknames;
};

export const commandApp = async (
  fetchFn: Fetch,
  token: string,
  action: 'install' | 'uninstall',
  machineName: string,
  appId: number
): Promise<void> => {
  const session = (await getSessions(fetchFn, token)).find((s) => s.machineName === machineName);
  if (!session) {
    throw new SteamError(`${machineName} isn't signed in to Steam right now`);
  }
  let path = 'IClientCommService/UninstallClientApp/v1/';
  if (action === 'install') {
    path = 'IClientCommService/InstallClientApp/v1/';
  }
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
};
