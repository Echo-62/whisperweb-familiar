# Whisperweb Familiar — V10

This is a mobile-friendly web package of the existing Whisperweb V10 files. The canvas swarm keeps its own rules and movement; voice and LLM features remain optional. It does not need an AI service to animate.

## Memory and what persists

- The current V10 memory shard is saved in the browser's `localStorage` under `Feyling_Shard_v2` and autosaves every five seconds.
- Motes now keep individual, directional familiarity and affinity with nearby motes. Encounters gently shape each mote's preferred distance; curiosity, personal space, mood, and local crowding blend into the existing motion. This small relationship memory is saved in that same browser shard.
- Touch and drawing create temporary spatial presence hotspots. Waypoint selection weighs the remembered home area, ordinary exploration, recent activity, and occasional edge visits probabilistically; hotspots fade over minutes, while repeated edge activity briefly makes that side more likely. The local canvas wraps at its edges, so crossing the right edge reappears on the left (and top reappears at bottom). Presence hotspots are session-only and are not saved to the memory shard or cloud snapshot.
- When left undisturbed, the Fey occasionally explores one of its existing geometries. A short word shape (`HI`, `FAE`, or `PLINK`) is a much rarer autonomous motif. Touch and voice can still shape it, but are not the only source of forms.
- The service worker caches the app shell after the first online visit, so it can reopen offline. The browser can be used to install it to an Android home screen.
- Each browser keeps its own detailed touch, voice, and mote-relationship shard. Relationship memory resumes on that browser, but the swarm does not simulate while its tab is closed.
- A small, separate cloud terrarium state is stored in the public repo and the app reads it when it opens. A GitHub Actions workflow is configured for five-minute ticks, but only a manual tick has been confirmed so far; continuous automatic updates are not verified.
- The cloud snapshot is public and contains only generated swarm state, no conversation text or microphone data. Detailed local memory is still per browser/device; clearing site data removes it.
- Even when enabled, GitHub says scheduled Actions can be delayed or dropped under load, and disables scheduled workflows in public repositories after 60 days without repository activity. Since automatic runs have not been confirmed, treat the cloud snapshot as a saved shared seed for now, not an always-running creature.
- Microphone and browser speech recognition depend on browser support and permission. The LM Studio connection (`localhost:1234`) and Windows Desktop Ghost bridge are optional local-only features and will not be available on a static host.

## Free web hosting

Upload the contents of this folder (not its parent) as a static site to a free HTTPS host such as Cloudflare Pages. No build command or dependencies are needed. HTTPS is required for service workers and microphone access. A public site means anyone with its URL can view the app; each visitor's memory stays in their own browser.

This repository includes a GitHub Pages workflow and a separate scheduled heartbeat workflow. GitHub Pages serves the app; GitHub Actions is configured to advance `state/world.json`. The state file is served from GitHub's raw file host, while the page itself is published through Pages.

GitHub Pages is another free static option when the source repository is public. Do not include the desktop ghost scripts, installers, or `.crdownload` files in the hosted site; they are not required by the web app.

## Voice recognition choices

The **Words: Browser** option uses the speech recognition built into a visitor's browser. It needs no model download, though support and whether audio is processed on-device or by the browser vendor depend on that browser.

The play controls are gathered behind the bottom-left **Play controls** button to leave more canvas visible. The top-right fullscreen button uses the browser Fullscreen API where supported; mobile browsers that do not support page fullscreen can hide more browser chrome by installing the page to the home screen.

The optional **Words: Cloud** path sends independent 4.5-second microphone clips to a Cloudflare Worker running Cloudflare-hosted Whisper. Visitors do not install or download a speech model. Audio is sent to Cloudflare while the mic is live; Cloudflare currently marks its Whisper model as zero data retention. The Worker has a 2 MiB clip limit and browser CORS restricted to the GitHub Pages origin. Cloudflare Workers AI's free allowance is shared with other models and requests stop when the free daily allowance is exhausted on the free plan. If the Cloudflare account is later moved to paid usage, requests above that allowance are billable.

To activate hosted recognition, deploy the worker in `cloudflare-worker/` with a Cloudflare account (`npx wrangler login`, then `npx wrangler deploy --config cloudflare-worker/wrangler.toml`). Set `window.FEY_ASR_ENDPOINT` in `asr-config.js` to the resulting `https://<worker>.<account>.workers.dev` URL and publish that change to GitHub Pages. Until then the browser mode remains available and Cloud mode stays disabled. Do not put an API token in the app: the worker uses its Cloudflare AI binding.

## Next persistence step

For a richer shared ecosystem, Antigravity can evolve the cloud motes and interaction rules while keeping the Pages site as the observer. Google Drive can archive exported snapshots and experiment notes; it is not needed to keep the heartbeat alive.

## Source

The five original application files were copied from `D:\WhisperWeb` for this deployable package. Keep the original project there intact; this folder is the publish-ready copy.

