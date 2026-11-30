import { vi } from 'vitest';

export const tokenFor = (steamId: string) =>
  `x.${btoa(
    JSON.stringify({
      sub: steamId,
      aud: ['web']
    })
  )
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')}.sig`;

export interface FakeSteamOptions {
  steamId?: string | null;
  sessions?: { client_instanceid: string; machine_name: string; os_name?: string }[];
  apps?: Record<string, unknown>[];
  nicknames?: { accountid: number; nickname: string }[];
  failing?: string[];
}

export const fakeSteam = ({
  steamId = '76561198047206902',
  sessions = [],
  apps = [],
  nicknames = [],
  failing = []
}: FakeSteamOptions = {}) => {
  const calls: { url: string; method: string; body?: string; credentials?: string }[] = [];
  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status: status }));
  const fetch = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    let method = 'GET';
    let body: string | undefined = undefined;
    let credentials: string | undefined = undefined;
    if (init) {
      if (init.method) {
        method = init.method;
      }
      if (init.body) {
        body = init.body.toString();
      }
      credentials = init.credentials;
    }
    calls.push({
      url: url,
      method: method,
      body: body,
      credentials: credentials
    });
    const path = new URL(url).pathname;
    if (failing.some((f) => path.includes(f))) {
      return json({}, 500);
    }
    if (path === '/pointssummary/ajaxgetasyncconfig') {
      let data = {};
      if (steamId) {
        data = { webapi_token: tokenFor(steamId) };
      }
      return json({
        success: 1,
        data: data
      });
    }
    if (path.endsWith('/GetAllClientLogonInfo/v1/')) {
      return json({
        response: {
          sessions: sessions,
          refetch_interval_sec: 300
        }
      });
    }
    if (path.endsWith('/GetClientAppList/v1/')) {
      return json({
        response: {
          apps: apps,
          bytes_available: '230963023872',
          refetch_interval_sec_full: 3600,
          refetch_interval_sec_changing: 60,
          refetch_interval_sec_updating: 10
        }
      });
    }
    if (path.endsWith('/GetNicknameList/v1/')) {
      return json({ response: { nicknames: nicknames } });
    }
    if (path.endsWith('/InstallClientApp/v1/') || path.endsWith('/UninstallClientApp/v1/')) {
      return json({ response: {} });
    }
    return json({}, 404);
  }) as unknown as typeof globalThis.fetch;
  return {
    fetch: fetch,
    calls: calls
  };
};
