import {
  isAppCommand,
  isSteamId,
  PROTOCOL,
  type ExtensionRequest,
  type ExtensionResult,
  type Hello
} from './protocol';
import {
  commandApp,
  getAccessToken,
  getNicknames,
  getSnapshot,
  steamIdOfToken,
  SteamError,
  type Fetch
} from './steam';

export async function handle(
  req: ExtensionRequest,
  deps: { fetch: Fetch; version: string }
): Promise<ExtensionResult> {
  try {
    const token = await getAccessToken(deps.fetch);
    const browserSteamId = token ? steamIdOfToken(token) : null;
    if (req.type === 'hello') {
      const hello: Hello = {
        protocol: PROTOCOL,
        version: deps.version,
        steamId: browserSteamId
      };
      return {
        ok: true,
        data: hello
      };
    }
    if (!token || !browserSteamId) {
      return {
        ok: false,
        error: 'signed_out'
      };
    }
    if (!isSteamId(req.steamId)) {
      return {
        ok: false,
        error: 'bad_request',
        detail: 'steamId'
      };
    }
    if (req.steamId !== browserSteamId) {
      return {
        ok: false,
        error: 'account_mismatch',
        browserSteamId: browserSteamId
      };
    }

    switch (req.type) {
      case 'snapshot':
        return {
          ok: true,
          data: await getSnapshot(deps.fetch, token)
        };
      case 'nicknames':
        return {
          ok: true,
          data: await getNicknames(deps.fetch, token)
        };
      case 'install':
      case 'uninstall':
        if (!isAppCommand(req.payload)) {
          return {
            ok: false,
            error: 'bad_request',
            detail: 'payload'
          };
        }
        await commandApp(deps.fetch, token, req.type, req.payload.machineName, req.payload.appId);
        return {
          ok: true,
          data: null
        };
      default:
        return {
          ok: false,
          error: 'bad_request',
          detail: 'type'
        };
    }
  } catch (err) {
    return {
      ok: false,
      error: 'steam_error',
      detail: err instanceof SteamError ? err.message : 'unexpected error'
    };
  }
}
