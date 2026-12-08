# Arc-style Cmd+T for Zen

In Arc, pressing Cmd+T and then Enter took you straight back to the page you were just on. This add-on brings that habit to [Zen Browser](https://zen-browser.app).

When you open the Cmd+T command bar and haven't typed anything, it lists only the recent tabs of the space you're in, plus your Essentials. They're ordered most recent first, with the previous tab already highlighted:

- **Cmd+T, Enter** takes you back to the last tab you used.
- **Cmd+T, Down, Enter** takes you one tab further back, and so on.
- **Start typing** to get Zen's normal results.

The bar shows no suggested sites, no top sites and no tabs from other spaces.

## Install

The add-on adds its own results to the URL bar through a Firefox *experiment API*, which regular extensions can't do. Mozilla doesn't sign experiments from third parties, so Zen needs two settings changed first.

1. Open `about:config` in Zen and set:
   - `xpinstall.signatures.required` to `false`
   - `extensions.experiments.enabled` to `true`
2. Restart Zen.
3. Download `arc-cmdt.xpi` from the [latest release](../../releases/latest), or build it yourself with `./build.sh`. Open it with Zen, or go to `about:addons`, click the gear and choose *Install Add-on From File…*. Click **Add**.

Zen updates don't remove it, because it's installed in your profile, not in the app.

> **Know what you're turning on.** With these settings, Zen installs add-ons that Mozilla hasn't reviewed, and experiments run with the browser's full privileges. Only install experiments whose code you've read. All of this one is in [`extension/parent.js`](extension/parent.js), about 230 lines.

Cmd+T has to open Zen's command bar, which it does by default (`zen.urlbar.replace-newtab` = `true`).

## How it works

The add-on registers a URL bar provider. It runs only when the bar was opened with Cmd+T (Zen marks it with a `zen-newtab` attribute) and nothing is typed yet. Its priority is above top sites, so while it runs no other provider adds results.

- It lists the tabs of the active space and Essentials by `lastAccessed`, at most 8.
- The first tab is the *heuristic* result. The bar pre-selects that result without changing the text, so Enter switches to it.
- It switches tabs by URL and container, so duplicate tabs appear once and the tab you're on is never listed.

## Debugging

Set `zen.arc-cmdt.debug` to `true` in `about:config`. Messages appear in the Browser Console (Cmd+Shift+J).

## Compatibility

Built and tested on Zen 1.24.3b (Firefox 160) on macOS. On Windows and Linux, Ctrl+T should behave the same way, but that hasn't been tested.

The add-on relies on Firefox and Zen internals (the URL bar modules and `gZenWorkspaces`), so a large Zen update can break it. If Cmd+T starts showing the default suggestions again, that's probably what happened. Please open an issue.

## Build from source

```sh
./build.sh   # writes dist/arc-cmdt.xpi
```

## Uninstall

Remove the add-on in `about:addons`. You can then set the two settings back to their defaults.

## License

[MIT](LICENSE)
