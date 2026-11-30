import { REQUEST_TYPES, type ExtensionRequest, type RequestType } from './protocol';
import { handle } from './handle';

chrome.runtime.onMessage.addListener((message: ExtensionRequest, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.tab) {
    return false;
  }
  if (!message) {
    return false;
  }
  if (!REQUEST_TYPES.includes(message.type as RequestType)) {
    return false;
  }
  void handle(message, {
    fetch: (...args) => fetch(...args),
    version: chrome.runtime.getManifest().version
  }).then(sendResponse);
  return true; // answering asynchronously
});
