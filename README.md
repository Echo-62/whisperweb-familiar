# Whisperweb Familiar — V10

This is a mobile-friendly web package of the existing Whisperweb V10 files. The canvas swarm keeps its own rules and movement; voice and LLM features remain optional. It does not need an AI service to animate.

## Memory and what persists

- The current V10 memory shard is saved in the browser's `localStorage` under `Feyling_Shard_v2` and autosaves every five seconds.
- The service worker caches the app shell after the first online visit, so it can reopen offline. The browser can be used to install it to an Android home screen.
- Each browser keeps its own detailed touch and voice shard. A small, separate cloud terrarium state advances on GitHub's hosted runner every five minutes, so the cloud pulse continues when your PC and phone are off. The app reads that shared public pulse when it opens and lets it influence the local swarm mood.
- The cloud snapshot is public and contains only generated swarm state, no conversation text or microphone data. Detailed local memory is still per browser/device; clearing site data removes it.
- GitHub says scheduled Actions can be delayed or dropped under load, and disables scheduled workflows in public repositories after 60 days without repository activity. So this is an autonomous, best-effort heartbeat rather than a guaranteed real-time server.
- Microphone and browser speech recognition depend on browser support and permission. The LM Studio connection (`localhost:1234`) and Windows Desktop Ghost bridge are optional local-only features and will not be available on a static host.

## Free web hosting

Upload the contents of this folder (not its parent) as a static site to a free HTTPS host such as Cloudflare Pages. No build command or dependencies are needed. HTTPS is required for service workers and microphone access. A public site means anyone with its URL can view the app; each visitor's memory stays in their own browser.

This repository includes a GitHub Pages workflow and a separate scheduled heartbeat workflow. GitHub Pages serves the app; GitHub Actions advances `state/world.json` in the cloud. Both use GitHub's free offering for this public repository. The state file is served from GitHub's raw file host, while the page itself is published through Pages.

GitHub Pages is another free static option when the source repository is public. Do not include the desktop ghost scripts, installers, or `.crdownload` files in the hosted site; they are not required by the web app.

## Next persistence step

For a richer shared ecosystem, Antigravity can evolve the cloud motes and interaction rules while keeping the Pages site as the observer. Google Drive can archive exported snapshots and experiment notes; it is not needed to keep the heartbeat alive.

## Source

The five original application files were copied from `D:\WhisperWeb` for this deployable package. Keep the original project there intact; this folder is the publish-ready copy.

