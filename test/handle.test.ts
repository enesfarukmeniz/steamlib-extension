import { describe, expect, it } from 'vitest';
import { handle } from '../src/handle';
import { isAppCommand, isPageMessage } from '../src/protocol';
import { steamIdOfToken } from '../src/steam';
import { fakeSteam, tokenFor } from './fakeSteam';

const ME = '76561198047206902';
const OTHER = '76561198000000002';
const version = '0.1.0';
const PC = {
  client_instanceid: '1234567890',
  machine_name: 'ENES-PC',
  os_name: 'Windows 11'
};

describe('hello', () => {
  it('names the browser’s Steam account and the protocol, and never returns the token', async () => {
    const steam = fakeSteam();
    const res = await handle(
      { type: 'hello' },
      {
        fetch: steam.fetch,
        version: version
      }
    );
    expect(res).toEqual({
      ok: true,
      data: {
        protocol: 1,
        version: version,
        steamId: ME
      }
    });
    expect(JSON.stringify(res)).not.toContain(tokenFor(ME));
  });

  it('says signed out with no Steam session', async () => {
    const res = await handle(
      { type: 'hello' },
      {
        fetch: fakeSteam({ steamId: null }).fetch,
        version: version
      }
    );
    expect(res).toEqual({
      ok: true,
      data: {
        protocol: 1,
        version: version,
        steamId: null
      }
    });
  });
});

describe('account match', () => {
  it('refuses everything but hello for another account, without calling the Web API', async () => {
    const steam = fakeSteam();
    for (const type of ['snapshot', 'nicknames', 'install', 'uninstall'] as const) {
      const res = await handle(
        {
          type: type,
          steamId: OTHER,
          payload: {
            machineName: 'ENES-PC',
            appId: 10
          }
        },
        {
          fetch: steam.fetch,
          version: version
        }
      );
      expect(res).toEqual({
        ok: false,
        error: 'account_mismatch',
        browserSteamId: ME
      });
    }
    expect(steam.calls.every((c) => c.url.startsWith('https://store.steampowered.com/'))).toBe(
      true
    );
  });

  it('refuses when signed out, or without a steamlib account to compare', async () => {
    expect(
      await handle(
        {
          type: 'snapshot',
          steamId: ME
        },
        {
          fetch: fakeSteam({ steamId: null }).fetch,
          version: version
        }
      )
    ).toEqual({
      ok: false,
      error: 'signed_out'
    });
    expect(
      await handle(
        { type: 'snapshot' },
        {
          fetch: fakeSteam().fetch,
          version: version
        }
      )
    ).toMatchObject({
      ok: false,
      error: 'bad_request'
    });
  });
});

describe('snapshot', () => {
  it('lists each computer’s games with their state, free disk and the refresh intervals', async () => {
    const steam = fakeSteam({
      sessions: [PC],
      apps: [
        {
          appid: 10,
          app_type: 'game',
          installed: true,
          running: true,
          bytes_required: '0'
        },
        {
          appid: 20,
          app_type: 'game',
          changing: true,
          update_percentage: 42,
          queue_position: 0,
          bytes_required: '1400000000',
          bytes_downloaded: '588000000',
          bytes_to_download: '1400000000',
          num_downloading: 1,
          bytes_download_rate: 6000000
        },
        {
          appid: 25,
          app_type: 'game',
          installed: true,
          changing: true,
          bytes_downloaded: '250',
          bytes_to_download: '1000'
        },
        {
          appid: 30,
          app_type: 'game',
          bytes_required: '500'
        },
        {
          appid: 40,
          app_type: 'tool',
          installed: true
        }
      ]
    });
    const res = await handle(
      {
        type: 'snapshot',
        steamId: ME
      },
      {
        fetch: steam.fetch,
        version: version
      }
    );
    expect(res).toEqual({
      ok: true,
      data: {
        refresh: {
          full: 3600,
          changing: 60,
          updating: 10
        },
        clients: [
          {
            machineName: 'ENES-PC',
            os: 'Windows 11',
            bytesAvailable: 230963023872,
            apps: [
              {
                appId: 10,
                installed: true,
                changing: false,
                downloading: false,
                queued: false,
                scheduled: false,
                running: true,
                progress: null,
                bytesRequired: 0,
                bytesDownloaded: null,
                bytesToDownload: null
              },
              {
                appId: 20,
                installed: false,
                changing: true,
                downloading: true,
                queued: true,
                scheduled: false,
                running: false,
                progress: 42,
                bytesRequired: 1400000000,
                bytesDownloaded: 588000000,
                bytesToDownload: 1400000000
              },
              {
                appId: 25,
                installed: true,
                changing: true,
                downloading: false,
                queued: false,
                scheduled: false,
                running: false,
                progress: 25,
                bytesRequired: null,
                bytesDownloaded: 250,
                bytesToDownload: 1000
              },
              {
                appId: 30,
                installed: false,
                changing: false,
                downloading: false,
                queued: false,
                scheduled: false,
                running: false,
                progress: null,
                bytesRequired: 500,
                bytesDownloaded: null,
                bytesToDownload: null
              }
            ]
          }
        ]
      }
    });
    // the token goes to the Web API as a parameter, without cookies
    const listCall = steam.calls.find((c) => c.url.includes('GetClientAppList'));
    if (listCall === undefined) {
      throw new Error('GetClientAppList was not called');
    }
    expect(new URL(listCall.url).searchParams.get('client_instanceid')).toBe('1234567890');
    expect(listCall.credentials).toBe('omit');
  });

  it('reports Steam errors without details of the request', async () => {
    const res = await handle(
      {
        type: 'snapshot',
        steamId: ME
      },
      {
        fetch: fakeSteam({
          sessions: [PC],
          failing: ['GetClientAppList']
        }).fetch,
        version: version
      }
    );
    expect(res).toEqual({
      ok: false,
      error: 'steam_error',
      detail: 'IClientCommService/GetClientAppList/v1/: HTTP 500'
    });
  });
});

describe('nicknames', () => {
  it('turns account ids into SteamID64s', async () => {
    const steam = fakeSteam({
      nicknames: [
        {
          accountid: 81940975,
          nickname: 'enes'
        }
      ]
    });
    expect(
      await handle(
        {
          type: 'nicknames',
          steamId: ME
        },
        {
          fetch: steam.fetch,
          version: version
        }
      )
    ).toEqual({
      ok: true,
      data: [
        {
          steamId: '76561198042206703',
          nickname: 'enes'
        }
      ]
    });
  });
});

describe('install and uninstall', () => {
  it('finds the computer’s current instance id by name and sends the command', async () => {
    const steam = fakeSteam({ sessions: [PC] });
    expect(
      await handle(
        {
          type: 'install',
          steamId: ME,
          payload: {
            machineName: 'ENES-PC',
            appId: 20
          }
        },
        {
          fetch: steam.fetch,
          version: version
        }
      )
    ).toEqual({
      ok: true,
      data: null
    });
    const post = steam.calls.find((c) => c.url.endsWith('/InstallClientApp/v1/'));
    if (post === undefined) {
      throw new Error('InstallClientApp was not called');
    }
    expect(post.method).toBe('POST');
    expect(Object.fromEntries(new URLSearchParams(post.body))).toMatchObject({
      client_instanceid: '1234567890',
      appid: '20'
    });
    await handle(
      {
        type: 'uninstall',
        steamId: ME,
        payload: {
          machineName: 'ENES-PC',
          appId: 20
        }
      },
      {
        fetch: steam.fetch,
        version: version
      }
    );
    expect(steam.calls.some((c) => c.url.endsWith('/UninstallClientApp/v1/'))).toBe(true);
  });

  it('says so when the computer isn’t signed in, and rejects a malformed command', async () => {
    const steam = fakeSteam({ sessions: [] });
    expect(
      await handle(
        {
          type: 'install',
          steamId: ME,
          payload: {
            machineName: 'ENES-PC',
            appId: 20
          }
        },
        {
          fetch: steam.fetch,
          version: version
        }
      )
    ).toEqual({
      ok: false,
      error: 'steam_error',
      detail: "ENES-PC isn't signed in to Steam right now"
    });
    expect(
      await handle(
        {
          type: 'install',
          steamId: ME,
          payload: { appId: 'x' }
        },
        {
          fetch: steam.fetch,
          version: version
        }
      )
    ).toMatchObject({
      ok: false,
      error: 'bad_request'
    });
  });
});

describe('protocol guards', () => {
  it('accepts only well-formed page messages and commands', () => {
    expect(
      isPageMessage({
        source: 'steamlib-page',
        id: '1',
        type: 'hello'
      })
    ).toBe(true);
    expect(
      isPageMessage({
        source: 'steamlib-page',
        id: '1',
        type: 'token'
      })
    ).toBe(false);
    expect(
      isPageMessage({
        source: 'other',
        id: '1',
        type: 'hello'
      })
    ).toBe(false);
    expect(
      isAppCommand({
        machineName: 'ENES-PC',
        appId: 10
      })
    ).toBe(true);
    expect(
      isAppCommand({
        machineName: '',
        appId: 10
      })
    ).toBe(false);
    expect(steamIdOfToken('not-a-jwt')).toBeNull();
  });
});
