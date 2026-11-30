import { isPageMessage, type ExtensionReply, type ExtensionResult } from './protocol';

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window || event.origin !== window.location.origin) {
    return;
  }
  const msg = event.data as unknown;
  if (!isPageMessage(msg)) {
    return;
  }
  const reply = (result: ExtensionResult) =>
    window.postMessage(
      {
        source: 'steamlib-extension',
        id: msg.id,
        ...result
      } satisfies ExtensionReply,
      window.location.origin
    );
  chrome.runtime
    .sendMessage({
      type: msg.type,
      steamId: msg.steamId,
      payload: msg.payload
    })
    .then((result: ExtensionResult | undefined) => {
      if (!result) {
        reply({
          ok: false,
          error: 'steam_error',
          detail: 'no answer'
        });
        return;
      }
      reply(result);
    })
    .catch(() =>
      reply({
        ok: false,
        error: 'steam_error',
        detail: 'extension unavailable'
      })
    );
});
