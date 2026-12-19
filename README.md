# Whisperweb Familiar — V10

This is a mobile-friendly web package of the existing Whisperweb V10 files. The canvas swarm keeps its own rules and movement; voice and LLM features remain optional. It does not need an AI service to animate.

## Memory and what persists

- The current V10 memory shard is saved in the browser's `localStorage` under `Feyling_Shard_v2` and autosaves every five seconds.
- The service worker caches the app shell after the first online visit, so it can reopen offline. The browser can be used to install it to an Android home screen.
- Memory is per browser/device. Clearing site data removes it. This package does not yet sync memory between devices or keep the simulation ticking while every browser is closed.
- Microphone and browser speech recognition depend on browser support and permission. The LM Studio connection (`localhost:1234`) and Windows Desktop Ghost bridge are optional local-only features and will not be available on a static host.

## Free web hosting

Upload the contents of this folder (not its parent) as a static site to a free HTTPS host such as Cloudflare Pages. No build command or dependencies are needed. HTTPS is required for service workers and microphone access. A public site means anyone with its URL can view the app; each visitor's memory stays in their own browser.

GitHub Pages is another free static option when the source repository is public. Do not include the desktop ghost scripts, installers, or `.crdownload` files in the hosted site; they are not required by the web app.

## Next persistence step

For one shared memory and an ecosystem that advances while no phone is open, add a server-side runtime and persistent storage, then have this UI observe its snapshots. That needs a deployed backend and account setup. A static host alone cannot do that; this package deliberately does not imply that it can.

## Source

The five original application files were copied from `D:\WhisperWeb` for this deployable package. Keep the original project there intact; this folder is the publish-ready copy.

