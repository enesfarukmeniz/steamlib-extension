# steamlib extension

A browser extension for [steamlib](https://steamlib.meniz.io), the Steam library organizer. It
adds what steamlib can't get on its own, because it needs your own signed-in Steam session:

- where your games are installed: each computer signed in to your Steam account, with its
  installed, downloading and queued games;
- remote download and uninstall: start downloading a game on, or uninstall it from, one of
  your computers, from steamlib's game panel;
- your friends' nicknames: the ones you gave them on Steam, shown in steamlib like Steam does
  (`enes*`).

## What it does, and what it doesn't

The extension only does something while a steamlib page is open and asks for it.

- It reads from Steam, with your session in this browser (you must be signed in on
  store.steampowered.com):
  - an access token for your account, from Steam's store page (the same one Steam's website
    uses);
  - your Steam clients and the games on each (`IClientCommService`);
  - your friend nicknames (`IPlayerService/GetNicknameList`).
- It sends to steamlib (to the open steamlib page, which saves it to your steamlib account):
  - your computers' names, free disk space, and their installed / downloading / queued /
    running games;
  - your friend nicknames.
- It never sends your Steam access token or cookies anywhere but Steam. The token stays in
  the extension's memory while a request runs. Nothing is stored.
- It only acts on your own account: if the Steam account signed in to the browser isn't your
  steamlib account, it refuses and does nothing.
- It changes nothing on Steam by itself: downloads and uninstalls happen only when you click
  them in steamlib.

### Permissions

- `https://store.steampowered.com/*`: to get your session's access token.
- `https://api.steampowered.com/*`: to call Steam's Web API with that token.
- Content script on `https://steamlib.meniz.io/*` only: a small bridge (`src/bridge.ts`) that
  passes steamlib's requests to the extension. It runs on no other site.

No access to your tabs, history or other sites, no storage, no remote code.

## Installing it from GitHub

You can install it by hand. It works in Chrome, Edge, Brave, Opera,
Vivaldi and other Chromium browsers.

1. Download `steamlib-extension-<version>.zip` from the
   [latest release](https://github.com/enesfarukmeniz/steamlib-extension/releases/latest) and
   unzip it into a folder you'll keep (the browser loads it from there).
2. Open `chrome://extensions` (in Edge: `edge://extensions`, in Brave: `brave://extensions`).
3. Turn on Developer mode (top right).
4. Click Load unpacked and choose the unzipped folder.
5. Make sure you're signed in on [store.steampowered.com](https://store.steampowered.com) in this
   browser, then open steamlib. Settings → Steam extension shows whether it's connected.

To update: download the new release, replace the folder's contents, and press the reload
button on the extension's card in `chrome://extensions`.

## Building it yourself

Needs Node 26 and pnpm.

```bash
pnpm install
pnpm lint
pnpm test
pnpm build
pnpm zip
```

`pnpm build:dev` adds development origins (`ORIGINS="http://localhost:5173,…"`); it's for working
on steamlib and is never released.

Releases are built by this repository's CI from a `v*` tag and attached to the GitHub release.

## License

MIT
