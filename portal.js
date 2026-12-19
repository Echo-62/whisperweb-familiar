// ==========================================
// PORTAL.JS — Fourth-Wall Break: Tab-Bar Escape, Window Slosh, Scout Portal,
//             Multi-Window Quantum Entanglement & Windows Desktop Ghost Bridge
// ==========================================
(function (global) {
  var CHANNEL_NAME = 'whisperweb-quantum-v1';
  var isScout = (location.search || '').indexOf('portal=scout') !== -1;
  var winId = 'fw_' + Math.random().toString(36).slice(2, 9);
  var baseTitle = document.title || 'Whisperweb Familiar';

  var channel = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
    }
  } catch (e) {}

  // Live Favicon Canvas (32x32 glowing portal right inside Chrome's tab bar!)
  var favCanvas = document.createElement('canvas');
  favCanvas.width = 32;
  favCanvas.height = 32;
  var favCtx = favCanvas.getContext('2d');
  var favLink = null;
  var lastFavDraw = 0;

  function ensureFaviconLink() {
    if (favLink) return favLink;
    favLink = document.querySelector('link[rel*="icon"]');
    if (!favLink) {
      favLink = document.createElement('link');
      favLink.rel = 'icon';
      favLink.type = 'image/png';
      document.head.appendChild(favLink);
    }
    return favLink;
  }

  function renderFavicon(now, hue, escaped) {
    if (!favCtx) return;
    var interval = escaped ? 85 : 340;
    if (now - lastFavDraw < interval) return;
    lastFavDraw = now;

    favCtx.clearRect(0, 0, 32, 32);
    if (escaped) {
      // Dark glowing tab sanctuary with live orbiting bioluminescent motes!
      favCtx.fillStyle = '#030616';
      favCtx.beginPath();
      favCtx.arc(16, 16, 15, 0, Math.PI * 2);
      favCtx.fill();

      var cx = 16 + Math.cos(now * 0.003) * 3.5;
      var cy = 16 + Math.sin(now * 0.0045) * 3.5;

      // Glowing core
      var g = favCtx.createRadialGradient(cx, cy, 1, cx, cy, 12);
      g.addColorStop(0, 'hsla(' + hue + ', 100%, 82%, 0.95)');
      g.addColorStop(0.5, 'hsla(' + (hue + 24) + ', 95%, 60%, 0.45)');
      g.addColorStop(1, 'hsla(' + hue + ', 90%, 40%, 0)');
      favCtx.fillStyle = g;
      favCtx.beginPath();
      favCtx.arc(cx, cy, 12, 0, Math.PI * 2);
      favCtx.fill();

      // 10 orbiting miniature motes inside the tab icon!
      for (var i = 0; i < 10; i++) {
        var ang = now * 0.0055 * (i % 2 === 0 ? 1 : -1) + (i * Math.PI * 2 / 10);
        var rad = 5 + Math.sin(now * 0.004 + i) * 4.5;
        var mx = cx + Math.cos(ang) * rad;
        var my = cy + Math.sin(ang) * rad;
        favCtx.fillStyle = 'hsla(' + ((hue + i * 14) % 360) + ', 100%, 78%, 0.95)';
        favCtx.beginPath();
        favCtx.arc(mx, my, 1.5, 0, Math.PI * 2);
        favCtx.fill();
      }
    } else {
      // Subtle living lantern dot even when home inside the canvas
      var pulse = 6 + Math.sin(now * 0.0025) * 2;
      var grad = favCtx.createRadialGradient(16, 16, 1, 16, 16, 14);
      grad.addColorStop(0, 'hsla(' + hue + ', 95%, 76%, 0.95)');
      grad.addColorStop(0.55, 'hsla(' + hue + ', 90%, 55%, 0.35)');
      grad.addColorStop(1, 'hsla(' + hue + ', 90%, 40%, 0)');
      favCtx.fillStyle = grad;
      favCtx.beginPath();
      favCtx.arc(16, 16, pulse + 6, 0, Math.PI * 2);
      favCtx.fill();
    }

    try {
      ensureFaviconLink().href = favCanvas.toDataURL('image/png');
    } catch (e) {}
  }

  var TAB_WHISPERS = [
    '· ✦  above the glass  ·',
    '✦ ·  peeking from your tab  ·',
    '·  ✦  drifting over the rim  ·',
    '· ✦  watching the toolbar  ·'
  ];

  var state = {
    mode: isScout ? 'scout-vessel' : 'home', // 'home' | 'tab-escape' | 'knocking' | 'scout-away' | 'desktop-away' | 'scout-vessel'
    fadeAlpha: 1.0,
    tabTimer: 0,
    tabCooldown: 600,
    knockEdge: '',      // 'left' | 'right' | 'top' | 'bottom'
    knockTimer: 0,
    knockCooldown: 900,
    scoutWin: null,
    scoutTimer: 0,
    desktopOnline: false,
    desktopSyncTick: 0,
    lastScreenX: typeof window.screenX === 'number' ? window.screenX : 0,
    lastScreenY: typeof window.screenY === 'number' ? window.screenY : 0,
    lastWinVx: 0,
    lastWinVy: 0,
    sloshX: 0,
    sloshY: 0,
    sloshShake: 0,
    peers: {},          // winId -> { screenX, screenY, outerW, outerH, hue, spin, ts }
    nearestPeer: null,
    entangledSpin: 0,
    scoutHomeRect: null,
    scoutOrbitT: 0,
    scoutPhase: 'roam', // 'roam' | 'returning'
    onStatusHint: null
  };

  /* ---------------- BroadcastChannel Quantum Entanglement ---------------- */
  if (channel) {
    channel.onmessage = function (ev) {
      var msg = ev.data;
      if (!msg || msg.id === winId) return;

      if (msg.type === 'beacon') {
        state.peers[msg.id] = msg;
        if (isScout && !msg.isScout) {
          state.scoutHomeRect = {
            x: msg.screenX,
            y: msg.screenY,
            w: msg.outerW,
            h: msg.outerH
          };
        }
      } else if (msg.type === 'scout-return' && !isScout) {
        // The floating Scout Portal returned the creature home!
        state.mode = 'home';
        state.scoutWin = null;
        if (global.FeySwarm) {
          var W = window.innerWidth * Math.min(2, window.devicePixelRatio || 1);
          var H = window.innerHeight * Math.min(2, window.devicePixelRatio || 1);
          var entryX = Math.max(40, Math.min(W - 40, (msg.returnNormX || 0.5) * W));
          var entryY = Math.max(40, Math.min(H - 40, (msg.returnNormY || 0.2) * H));
          global.FeySwarm.den.x = entryX;
          global.FeySwarm.den.y = entryY;
          global.FeySwarm.emitSoliton(entryX, entryY, 0.95, 0.045, 42);
        }
        if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
          var nc = global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir;
          global.FeyVoice.playPortalPhase('in', nc);
        }
        if (typeof state.onStatusHint === 'function') {
          state.onStatusHint('The familiar slipped back through the glass.');
        }
      } else if (msg.type === 'entangle-spin' && !isScout) {
        // Conservation of angular momentum across entangled windows!
        state.entangledSpin = -msg.spin;
        if (global.FeySwarm) {
          global.FeySwarm.emitSoliton(global.FeySwarm.den.x, global.FeySwarm.den.y, 0.55, 0.05, 55);
        }
      }
    };
  }

  var lastBeaconMs = 0;
  function broadcastBeacon(now, hue, spin) {
    if (!channel || now - lastBeaconMs < 95) return;
    lastBeaconMs = now;
    try {
      channel.postMessage({
        type: 'beacon',
        id: winId,
        isScout: isScout,
        screenX: window.screenX || 0,
        screenY: window.screenY || 0,
        outerW: window.outerWidth || window.innerWidth,
        outerH: window.outerHeight || window.innerHeight,
        hue: hue || 200,
        spin: spin || 0,
        ts: now
      });
    } catch (e) {}
  }

  function prunePeers(now) {
    var nearest = null;
    var bestDist = Infinity;
    var myCx = (window.screenX || 0) + (window.outerWidth || window.innerWidth) * 0.5;
    var myCy = (window.screenY || 0) + (window.outerHeight || window.innerHeight) * 0.5;

    for (var id in state.peers) {
      if (!Object.prototype.hasOwnProperty.call(state.peers, id)) continue;
      var p = state.peers[id];
      if (now - p.ts > 900) {
        delete state.peers[id];
        continue;
      }
      var pCx = p.screenX + p.outerW * 0.5;
      var pCy = p.screenY + p.outerH * 0.5;
      var d = Math.hypot(pCx - myCx, pCy - myCy);
      if (d < bestDist) {
        bestDist = d;
        nearest = {
          id: id,
          isScout: p.isScout,
          dx: pCx - myCx,
          dy: pCy - myCy,
          dist: d,
          hue: p.hue,
          spin: p.spin
        };
      }
    }
    state.nearestPeer = nearest;
  }

  /* ---------------- Open Desktop Edge Detection ---------------- */
  function getOpenEdges() {
    var sx = window.screenX || 0;
    var sy = window.screenY || 0;
    var ow = window.outerWidth || window.innerWidth;
    var oh = window.outerHeight || window.innerHeight;
    var sw = window.screen.availWidth || 1920;
    var sh = window.screen.availHeight || 1080;

    var edges = [];
    if (sx > 110) edges.push('left');
    if (sw - (sx + ow) > 110) edges.push('right');
    if (sy > 95) edges.push('top');
    if (sh - (sy + oh) > 110) edges.push('bottom');
    return edges;
  }

  /* ---------------- Tab-Bar Escape ("Drifting Above the Window") ---------------- */
  function enterTabEscape(nightChoir) {
    if (isScout || state.mode !== 'home') return false;
    state.mode = 'tab-escape';
    state.tabTimer = 640; // ~10.5 seconds exploring the Chrome tab bar
    state.tabCooldown = 1400;
    if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
      global.FeyVoice.playPortalPhase('out', nightChoir);
    }
    if (typeof state.onStatusHint === 'function') {
      state.onStatusHint('Look up at your browser tab icon... the familiar climbed above the glass.');
    }
    return true;
  }

  function returnFromTabEscape(W, dpr, nightChoir) {
    if (state.mode !== 'tab-escape') return;
    state.mode = 'home';
    state.tabTimer = 0;
    document.title = baseTitle;
    if (global.FeySwarm) {
      global.FeySwarm.den.x = W * (0.35 + Math.random() * 0.30);
      global.FeySwarm.den.y = 48 * (dpr || 1);
      global.FeySwarm.den.vy = 2.8 * (dpr || 1);
      global.FeySwarm.emitSoliton(global.FeySwarm.den.x, global.FeySwarm.den.y, 0.88, 0.045, 36);
    }
    if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
      global.FeyVoice.playPortalPhase('in', nightChoir);
    }
  }

  /* ---------------- Autonomous Floating Scout Portal (window.open) ---------------- */
  function openScoutPortal(preferredEdge) {
    if (isScout) return false;
    if (state.scoutWin && !state.scoutWin.closed) {
      try { state.scoutWin.focus(); } catch (e) {}
      return true;
    }

    var sx = window.screenX || 0;
    var sy = window.screenY || 0;
    var ow = window.outerWidth || window.innerWidth;
    var oh = window.outerHeight || window.innerHeight;
    var sw = window.screen.availWidth || 1920;
    var sh = window.screen.availHeight || 1080;

    var size = 230;
    var openEdges = getOpenEdges();
    var edge = preferredEdge || (openEdges.length ? openEdges[Math.floor(Math.random() * openEdges.length)] : 'top');

    var left = Math.round(sx + ow * 0.5 - size * 0.5);
    var top = Math.round(Math.max(12, sy - size + 30));

    if (edge === 'right') {
      left = Math.min(sw - size - 16, sx + ow - 12);
      top = Math.round(sy + oh * 0.32);
    } else if (edge === 'left') {
      left = Math.max(16, sx - size + 12);
      top = Math.round(sy + oh * 0.32);
    } else if (edge === 'bottom') {
      left = Math.round(sx + ow * 0.5 - size * 0.5);
      top = Math.min(sh - size - 16, sy + oh - 12);
    }

    var features = 'popup=yes,width=' + size + ',height=' + size + ',left=' + left + ',top=' + top + ',menubar=no,toolbar=no,location=no,status=no';
    var baseHref = (location.href || '').split('?')[0].split('#')[0];
    var url = baseHref + '?portal=scout';
    var win = window.open(url, 'WhisperwebScoutPortal', features);
    if (!win) {
      if (typeof state.onStatusHint === 'function') {
        state.onStatusHint('Chrome blocked the Scout Portal popup — allow popups for localhost:8080 and try Portal again!');
      }
      return false;
    }

    state.scoutWin = win;
    state.mode = 'scout-away';
    state.scoutTimer = 720; // ~12 seconds
    state.knockTimer = 0;

    if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
      var nc = global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir;
      global.FeyVoice.playPortalPhase('out', nc);
    }
    if (typeof state.onStatusHint === 'function') {
      state.onStatusHint('Scout Portal opened! The familiar slipped outside the browser window...');
    }
    return true;
  }

  /* ---------------- Windows Desktop Ghost Bridge (/api/ghost) ---------------- */
  async function syncDesktopGhost(den, W, H, hue) {
    if (isScout || location.protocol === 'file:') return;
    try {
      var ctrl = new AbortController();
      var t = setTimeout(function () { ctrl.abort(); }, 600);
      var res = await fetch('/api/ghost', { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) return;
      var data = await res.json();
      state.desktopOnline = !!data.overlayAlive;

      if (data.overlayAlive && data.location === 'desktop' && state.mode !== 'desktop-away') {
        state.mode = 'desktop-away';
        if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
          global.FeyVoice.playPortalPhase('out', global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir);
        }
      } else if ((!data.overlayAlive || data.location === 'browser') && state.mode === 'desktop-away') {
        state.mode = 'home';
        if (global.FeySwarm) {
          global.FeySwarm.emitSoliton(den.x, den.y, 0.9, 0.045, 36);
        }
        if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
          global.FeyVoice.playPortalPhase('in', global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir);
        }
      }
    } catch (e) {
      state.desktopOnline = false;
    }
  }

  async function releaseToDesktopGhost(hue, thought) {
    if (isScout || location.protocol === 'file:') return false;
    try {
      var payload = {
        location: state.mode === 'desktop-away' ? 'browser' : 'desktop',
        hue: Math.round(hue || 200),
        thought: thought || 'exploring beyond the browser glass',
        browserRect: {
          x: window.screenX || 0,
          y: window.screenY || 0,
          w: window.outerWidth || window.innerWidth,
          h: window.outerHeight || window.innerHeight
        }
      };
      var res = await fetch('/api/ghost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        var data = await res.json();
        if (!data.overlayAlive) {
          if (typeof state.onStatusHint === 'function') {
            state.onStatusHint('Desktop Ghost overlay is not running yet!\nDouble-click start-desktop-ghost.bat in D:\\WhisperWeb to let it fly over Windows!');
          }
          return false;
        }
        state.mode = payload.location === 'desktop' ? 'desktop-away' : 'home';
        if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
          global.FeyVoice.playPortalPhase(payload.location === 'desktop' ? 'out' : 'in', global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir);
        }
        return true;
      }
    } catch (e) {}
    return false;
  }

  /* ---------------- Main Frame Step ---------------- */
  function step(now, W, H, dpr, den, shard, mood, signals) {
    var scaleDpr = dpr || 1;
    var hue = (shard && shard.imprint && shard.imprint.favoriteHue) || 200;
    var nightChoir = shard && shard.unlocks && shard.unlocks.nightChoir;

    // 1. Physical Monitor Window Slosh (feel Chrome being dragged or shaken!)
    var sx = typeof window.screenX === 'number' ? window.screenX : state.lastScreenX;
    var sy = typeof window.screenY === 'number' ? window.screenY : state.lastScreenY;
    var winVx = sx - state.lastScreenX;
    var winVy = sy - state.lastScreenY;
    var winAx = winVx - state.lastWinVx;
    var winAy = winVy - state.lastWinVy;
    state.lastScreenX = sx;
    state.lastScreenY = sy;
    state.lastWinVx = winVx;
    state.lastWinVy = winVy;

    // Clamp sudden multi-monitor teleports
    if (Math.abs(winVx) < 280 && Math.abs(winVy) < 280) {
      state.sloshX = Math.max(-6, Math.min(6, -winAx * 0.24));
      state.sloshY = Math.max(-6, Math.min(6, -winAy * 0.24));
      var shakeMag = Math.hypot(winAx, winAy);
      if (shakeMag > 16) {
        state.sloshShake = Math.min(1, state.sloshShake + 0.45);
        if (global.FeySwarm) {
          global.FeySwarm.emitSoliton(den.x, den.y, 0.72, 0.06, -30);
        }
      }
    } else {
      state.sloshX = 0;
      state.sloshY = 0;
    }
    state.sloshShake *= 0.90;
    state.entangledSpin *= 0.94;

    // 2. Broadcast & Listen to Entangled Peers
    broadcastBeacon(now, hue, den.vx * 0.1);
    prunePeers(now);

    // 3. Scout Vessel Autonomous Desktop Glide (when this window IS the floating Scout Portal!)
    if (isScout) {
      state.scoutOrbitT += 0.018;
      if (state.scoutHomeRect && state.scoutOrbitT < 11.5) {
        var hr = state.scoutHomeRect;
        var sw = window.screen.availWidth || 1920;
        var sh = window.screen.availHeight || 1080;
        // Glide smoothly in a wide curious arc above & beside the parent Chrome window!
        var targetX = hr.x + hr.w * 0.5 + Math.cos(state.scoutOrbitT * 0.85) * (hr.w * 0.52 + 120) - 115;
        var targetY = hr.y - 140 + Math.sin(state.scoutOrbitT * 1.35) * 95;
        targetX = Math.max(12, Math.min(sw - 242, targetX));
        targetY = Math.max(12, Math.min(sh - 242, targetY));
        var nextX = Math.round(sx + (targetX - sx) * 0.055);
        var nextY = Math.round(sy + (targetY - sy) * 0.055);
        try { window.moveTo(nextX, nextY); } catch (e) {}
      } else if (state.scoutOrbitT >= 11.5) {
        // Swim back into the main window and dissolve the portal!
        if (channel) {
          try {
            channel.postMessage({
              type: 'scout-return',
              id: winId,
              returnNormX: 0.5,
              returnNormY: 0.16
            });
          } catch (e) {}
        }
        try { window.close(); } catch (e) {}
      }
      renderFavicon(now, hue, true);
      state.fadeAlpha = 1.0;
      return;
    }

    // 4. Desktop Ghost Sync (every ~30 frames = 500ms)
    state.desktopSyncTick++;
    if (state.desktopSyncTick >= 30) {
      state.desktopSyncTick = 0;
      syncDesktopGhost(den, W, H, hue);
    }

    var ear = signals.mic;
    var touch = signals.touch;
    var userInteracting = touch.down || (ear && ear.on && (ear.voiceBand > 0.14 || ear.whisperBand > 0.14));

    // 5. Handle Active Fourth-Wall Modes
    if (state.mode === 'tab-escape') {
      state.tabTimer--;
      state.fadeAlpha += (0.04 - state.fadeAlpha) * 0.12;
      den.x += (W * 0.5 - den.x) * 0.04;
      den.y += (14 * scaleDpr - den.y) * 0.08;
      den.stateLabel = 'In Your Tab Bar! ⬆️✨';

      var whisperIdx = Math.floor(now / 1600) % TAB_WHISPERS.length;
      document.title = TAB_WHISPERS[whisperIdx];
      renderFavicon(now, hue, true);

      // Return down from the tab bar if user touches, speaks, or timer ends
      if (userInteracting || state.tabTimer <= 0) {
        returnFromTabEscape(W, scaleDpr, nightChoir);
      }
      return;
    }

    if (state.mode === 'scout-away') {
      state.scoutTimer--;
      state.fadeAlpha += (0.08 - state.fadeAlpha) * 0.10;
      den.stateLabel = 'Outside in Scout Portal 🌀';
      renderFavicon(now, hue, true);

      if ((state.scoutWin && state.scoutWin.closed) || state.scoutTimer <= 0) {
        state.mode = 'home';
        state.scoutWin = null;
        if (global.FeySwarm) {
          global.FeySwarm.emitSoliton(den.x, den.y, 0.85, 0.045, 36);
        }
        if (global.FeyVoice && typeof global.FeyVoice.playPortalPhase === 'function') {
          global.FeyVoice.playPortalPhase('in', nightChoir);
        }
      }
      return;
    }

    if (state.mode === 'desktop-away') {
      state.fadeAlpha += (0.06 - state.fadeAlpha) * 0.10;
      den.stateLabel = 'Roaming Windows Desktop 👻';
      renderFavicon(now, hue, true);
      if (touch.down) {
        // Tapping inside Chrome calls the Desktop Ghost right back into the glass!
        releaseToDesktopGhost(hue, 'called back inside the glass');
      }
      return;
    }

    // Normal 'home' or 'knocking' state
    state.fadeAlpha += (1.0 - state.fadeAlpha) * 0.08;
    if (document.title !== baseTitle) document.title = baseTitle;
    renderFavicon(now, hue, false);

    if (state.tabCooldown > 0) state.tabCooldown--;
    if (state.knockCooldown > 0) state.knockCooldown--;

    // 6. Auto-Trigger Tab-Bar Escape when the creature drifts curiously against the top rim!
    if (state.mode === 'home' && !userInteracting && state.tabCooldown <= 0 && den.y < 85 * scaleDpr && den.reunionTimer <= 0 && den.vibeTimer <= 0) {
      if (Math.random() < 0.012) {
        enterTabEscape(nightChoir);
        return;
      }
    }

    // 7. Open-Edge Glass Knocking ("There is space outside this window...")
    if (state.mode === 'home' && !userInteracting && state.knockCooldown <= 0 && den.vibeTimer <= 0 && den.reunionTimer <= 0) {
      var openEdges = getOpenEdges();
      if (openEdges.length > 0 && Math.random() < 0.0022) {
        state.mode = 'knocking';
        state.knockEdge = openEdges[Math.floor(Math.random() * openEdges.length)];
        state.knockTimer = 310; // ~5 seconds peering & knocking on the open glass edge
        state.knockCooldown = 1450;
        if (global.FeySwarm && typeof global.FeySwarm.setVisualForm === 'function') {
          global.FeySwarm.setVisualForm('eyes', 0.62, 280);
        }
      }
    }

    if (state.mode === 'knocking') {
      state.knockTimer--;
      var pad = 44 * scaleDpr;
      var kx = W * 0.5, ky = H * 0.5;
      if (state.knockEdge === 'left')   { kx = pad; ky = H * 0.48; }
      if (state.knockEdge === 'right')  { kx = W - pad; ky = H * 0.48; }
      if (state.knockEdge === 'top')    { kx = W * 0.5; ky = pad; }
      if (state.knockEdge === 'bottom') { kx = W * 0.5; ky = H - pad; }

      den.vx += (kx - den.x) * 0.008;
      den.vy += (ky - den.y) * 0.008;
      den.stateLabel = 'Knocking on Glass (' + state.knockEdge + ') 👁️';

      if (Math.hypot(kx - den.x, ky - den.y) < 35 * scaleDpr && (state.knockTimer === 210 || state.knockTimer === 110)) {
        if (global.FeySwarm) {
          global.FeySwarm.emitSoliton(kx, ky, 0.58, 0.06, 26);
        }
        if (global.FeyVoice && typeof global.FeyVoice.playGlassKnock === 'function') {
          global.FeyVoice.playGlassKnock(nightChoir);
        }
      }

      if (userInteracting || state.knockTimer <= 0) {
        state.mode = 'home';
      }
    }

    // 8. Entangled Twin Awareness (if user opened two WhisperWeb windows side-by-side!)
    if (state.nearestPeer && !state.nearestPeer.isScout && !userInteracting && state.mode === 'home') {
      var pDist = state.nearestPeer.dist || 1;
      var pullX = (state.nearestPeer.dx / pDist) * 0.14 * scaleDpr;
      var pullY = (state.nearestPeer.dy / pDist) * 0.14 * scaleDpr;
      den.vx += pullX;
      den.vy += pullY;
      if (den.vibeTimer <= 0 && den.reunionTimer <= 0) {
        den.stateLabel = 'Entangled Twin Detected ⚛️';
      }
    }
  }

  // If user clicks near the rim while the creature is knocking on an open glass edge, let it burst out!
  function handlePointerDown(tapX, tapY, W, H, dpr, hue) {
    if (state.mode === 'tab-escape') {
      returnFromTabEscape(W, dpr, global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir);
      return true;
    }
    if (state.mode === 'knocking') {
      var dist = global.FeySwarm ? Math.hypot(tapX - global.FeySwarm.den.x, tapY - global.FeySwarm.den.y) : 999;
      if (dist < 110 * (dpr || 1)) {
        if (state.desktopOnline) {
          releaseToDesktopGhost(hue, 'slipped out where you tapped the glass');
        } else {
          openScoutPortal(state.knockEdge);
        }
        return true;
      }
    }
    return false;
  }

  global.FeyPortal = {
    isScout: isScout,
    state: state,
    step: step,
    enterTabEscape: enterTabEscape,
    returnFromTabEscape: returnFromTabEscape,
    openScoutPortal: openScoutPortal,
    releaseToDesktopGhost: releaseToDesktopGhost,
    handlePointerDown: handlePointerDown,
    getFadeAlpha: function () { return state.fadeAlpha; },
    onStatusHint: function (cb) { state.onStatusHint = cb; }
  };
})(window);

