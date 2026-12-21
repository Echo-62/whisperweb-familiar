// ==========================================
// SWARM.JS — Coherent Fey Creature, Silk Eddy, Sympathetic Shiver, Synaptic Simmer & Thought Motes
// ==========================================
(function (global) {
  var MAX_MOTES = 150;
  var motes = [];
  var threads = [];
  var solitons = [];
  var seaSnow = []; // Entry 071-C: Bioluminescent Wake Decay (Phosphor Settling)
  var scentTrail = []; // Entry 072-C: Luminescent Scent Trail (Chemotaxis foraging memory)
  var presenceField = {
    hotspots: [],
    edgeInterest: { left: 0, right: 0, top: 0, bottom: 0 },
    lastActivitySample: 0,
    lastEdgeDecay: 0
  };

  // Entry 070-C: The "Thermal Hearth" (Residual Touch Ghosting)
  var hearthGhost = {
    active: false,
    x: 0,
    y: 0,
    warmth: 0,
    nestedRecorded: false
  };

  // Entry 070-B: The "Gossamer Trap" (Closed-Loop Weaving)
  var gossamerTrap = {
    active: false,
    cx: 0,
    cy: 0,
    radius: 0,
    timer: 0,
    containsDen: false,
    points: []
  };

  var wasTouchingDown = false;
  var lastTouchHoldTime = 0;
  var lastTouchSpeed = 0;
  var lastTouchX = 0;
  var lastTouchY = 0;
  var relationshipLearnClock = 0;
  var relationshipCrowding = [];
  var relationshipForceX = [];
  var relationshipForceY = [];
  var relationshipForceWeight = [];

  var roles = {
    SENTINEL: 0,
    WEAVER: 1,
    HUNTER: 2,
    COMMON: 3
  };

  var den = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    waypointX: 0,
    waypointY: 0,
    waypointTimer: 0,
    pauseTimer: 90,
    downtimeVoiceCooldown: 260,
    coyAngle: 0,
    coyActive: false,
    coyCooldown: 0,
    speechFrames: 0,
    silenceFrames: 0,
    lastSpokenIntent: 'speaking',
    vibeAction: '',
    vibeTimer: 0,
    vibeHueOffset: 0,
    reflexAction: '',
    reflexTimer: 0,
    proprioTick: 0,
    dreamTimer: 1800, // ~30s until first autonomous Subconscious Daydream
    shiverTimer: 0,
    shearLock: 0,     // Entry 071-A: Non-Newtonian Shear lattice lock (0..1)
    holdCharge: 0,    // 10-second Supernova Bloom charge (0.0 -> 1.0)
    supernovaCooldown: 0,
    reunionTimer: 0,  // Counts down while scattered motes explore & slowly reunite
    visualForm: 'none', // Contextual Morphogenetic Silhouette ('eyes'|'heart'|'wings'|'wave'|'crescent'|'cat'|'star'|'question'|'spiral'|'infinity'|'flower'|'none')
    formStrength: 0,
    targetFormStrength: 0,
    formTimer: 0,
    autonomousMotifTimer: 24000,
    edgeRoamUntil: 0,
    edgeRoamSide: '',
    activeThought: null, // { thought, hueShift, primaryNote, timer } (lasts 720 frames = 12s)
    solitonPhase: 0,
    solitonAmp: 0,
    stateLabel: 'Listening'
  };

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function stableTrait(index, salt) {
    var value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function torusDelta(a, b, span) {
    var d = a - b;
    if (Math.abs(d) > span * 0.5) d = d > 0 ? d - span : d + span;
    return d;
  }

  function harmonicForce(dist, time, fear) {
    return Math.sin(dist * 0.035 - time * 0.005) * (1.0 - fear * 0.5);
  }

  function noteActivity(x, y, intensity, W, H) {
    if (!(W > 0 && H > 0)) return;
    var now = performance.now();
    if (now - presenceField.lastActivitySample < 90) return;
    presenceField.lastActivitySample = now;
    var nx = clamp01(x / W), ny = clamp01(y / H);
    var strength = Math.max(0.2, Math.min(1, intensity || 0.35));
    var nearest = null, nearestDist = 1;
    for (var i = 0; i < presenceField.hotspots.length; i++) {
      var h = presenceField.hotspots[i];
      var d = Math.hypot((h.x - nx) * W, (h.y - ny) * H) / Math.min(W, H);
      if (d < nearestDist) { nearestDist = d; nearest = h; }
    }
    if (nearest && nearestDist < 0.13) {
      nearest.x = nearest.x * 0.72 + nx * 0.28;
      nearest.y = nearest.y * 0.72 + ny * 0.28;
      nearest.charge = Math.min(1, nearest.charge + 0.11 * strength);
      nearest.lastAt = now;
    } else {
      presenceField.hotspots.push({ x: nx, y: ny, charge: 0.22 + strength * 0.10, lastAt: now });
    }
    if (presenceField.hotspots.length > 8) {
      presenceField.hotspots.sort(function (a, b) { return b.charge - a.charge; });
      presenceField.hotspots.length = 8;
    }

    var edge = 0.11;
    if (nx < edge) presenceField.edgeInterest.left = Math.min(1, presenceField.edgeInterest.left * 0.92 + strength * 0.12);
    if (nx > 1 - edge) presenceField.edgeInterest.right = Math.min(1, presenceField.edgeInterest.right * 0.92 + strength * 0.12);
    if (ny < edge) presenceField.edgeInterest.top = Math.min(1, presenceField.edgeInterest.top * 0.92 + strength * 0.12);
    if (ny > 1 - edge) presenceField.edgeInterest.bottom = Math.min(1, presenceField.edgeInterest.bottom * 0.92 + strength * 0.12);
  }

  function activityPresence(x, y, W, H, now) {
    var radius = Math.min(W, H) * 0.24;
    var value = 0;
    for (var i = presenceField.hotspots.length - 1; i >= 0; i--) {
      var h = presenceField.hotspots[i];
      var age = now - h.lastAt;
      var fade = Math.exp(-age / 180000);
      if (fade < 0.035) { presenceField.hotspots.splice(i, 1); continue; }
      var dx = (x / W - h.x) * W, dy = (y / H - h.y) * H;
      value += h.charge * fade * Math.exp(-(dx * dx + dy * dy) / (radius * radius));
    }
    return Math.min(0.65, value);
  }

  function choosePresenceWaypoint(W, H, now, socialHunger) {
    var edgeFade = presenceField.lastEdgeDecay ? Math.exp(-(now - presenceField.lastEdgeDecay) / 90000) : 1;
    var sides = ['left', 'right', 'top', 'bottom'];
    for (var decayIndex = 0; decayIndex < sides.length; decayIndex++) {
      presenceField.edgeInterest[sides[decayIndex]] *= edgeFade;
    }
    presenceField.lastEdgeDecay = now;
    var hb = (global.FeyMemory && global.FeyMemory.shard.imprint.homeBase) || { x: 0.5, y: 0.5 };
    var candidates = [];
    function add(x, y, weight, side) {
      candidates.push({ x: x, y: y, weight: Math.max(0.015, weight), side: side || '' });
    }
    var centerX = W * hb.x, centerY = H * hb.y;
    add(centerX + (Math.random() - 0.5) * W * 0.10, centerY + (Math.random() - 0.5) * H * 0.10, 0.46 + (socialHunger || 0) * 0.25);

    for (var r = 0; r < 5; r++) {
      var rx = W * (0.10 + Math.random() * 0.80), ry = H * (0.10 + Math.random() * 0.80);
      var centerDist = Math.hypot((rx - centerX) / W, (ry - centerY) / H);
      var centerPresence = Math.exp(-centerDist * centerDist / 0.085) * 0.22;
      var edgeDistance = Math.min(rx / W, 1 - rx / W, ry / H, 1 - ry / H);
      var edgeEase = Math.min(1, edgeDistance / 0.12);
      add(rx, ry, 0.20 + centerPresence + activityPresence(rx, ry, W, H, now) + edgeEase * 0.08, '');
    }

    for (var s = 0; s < sides.length; s++) {
      var side = sides[s];
      var along = 0.18 + Math.random() * 0.64;
      var ex = side === 'left' ? W * 0.075 : side === 'right' ? W * 0.925 : W * along;
      var ey = side === 'top' ? H * 0.075 : side === 'bottom' ? H * 0.925 : H * along;
      add(ex, ey, 0.055 + presenceField.edgeInterest[side] * 0.30 + activityPresence(ex, ey, W, H, now) * 0.20, side);
    }

    var total = 0;
    for (var c = 0; c < candidates.length; c++) total += candidates[c].weight;
    var pick = Math.random() * total;
    var selected = candidates[candidates.length - 1];
    for (var j = 0; j < candidates.length; j++) {
      pick -= candidates[j].weight;
      if (pick <= 0) { selected = candidates[j]; break; }
    }
    den.waypointX = selected.x;
    den.waypointY = selected.y;
    den.edgeRoamSide = selected.side;
    den.edgeRoamUntil = selected.side ? now + 2600 + Math.random() * 2200 : 0;
    den.waypointTimer = selected.side ? 115 + Math.floor(Math.random() * 90) : 220 + Math.floor(Math.random() * 200);
  }

  function lerpHue(h1, h2, t) {
    var d = ((h2 - h1 + 540) % 360) - 180;
    return (h1 + d * t + 360) % 360;
  }

  /* ---------------- 1. "Silk Eddy", Harp Strings & Gossamer Lasso Thread Storage ---------------- */
  function addThread(x, y, intensity, px, py) {
    var now = performance.now();
    var prev = threads.length ? threads[threads.length - 1] : null;

    if (px === undefined || py === undefined) {
      if (prev && (now - prev.born) < 140 && Math.hypot(x - prev.x, y - prev.y) < 180) {
        px = prev.x;
        py = prev.y;
      } else {
        px = x;
        py = y;
      }
    }

    var dx = x - px;
    var dy = y - py;
    var mag = Math.hypot(dx, dy);
    var ux = mag > 0.001 ? dx / mag : 0;
    var uy = mag > 0.001 ? dy / mag : 0;

    if (prev) prev.isTip = false;

    var initHeat = clamp01(intensity === undefined ? 1 : intensity);
    threads.push({
      px: px,
      py: py,
      x: x,
      y: y,
      ux: ux,
      uy: uy,
      speed: mag,
      initHeat: initHeat,
      heat: initHeat,
      born: now,
      lifetime: 1900, // Extended so multi-line harp strings persist for autonomous strumming!
      lastPluck: 0,
      welded: false,
      age: 0,
      isTip: true
    });

    if (threads.length > 72) threads.shift();

    // Entry 070-B: Check if this stroke just closed a polygon loop -> Weld Gossamer Trap!
    if (!gossamerTrap.active && threads.length >= 10 && mag > 1.5) {
      for (var i = threads.length - 9; i >= Math.max(0, threads.length - 44); i--) {
        var seg = threads[i];
        if (now - seg.born > 1400) break;
        var closeDist = Math.hypot(x - seg.px, y - seg.py);
        if (closeDist < 42 * (window.devicePixelRatio || 1)) {
          // Compute centroid and average radius of the enclosed loop
          var sumX = 0, sumY = 0, count = 0;
          var pts = [];
          for (var k = i; k < threads.length; k++) {
            sumX += threads[k].x;
            sumY += threads[k].y;
            pts.push({ x: threads[k].x, y: threads[k].y });
            count++;
          }
          if (count >= 8) {
            var cx = sumX / count;
            var cy = sumY / count;
            var rSum = 0;
            for (var p = 0; p < pts.length; p++) {
              rSum += Math.hypot(pts[p].x - cx, pts[p].y - cy);
            }
            var avgR = rSum / pts.length;
            var dprScale = Math.min(2, window.devicePixelRatio || 1);
            if (avgR >= 36 * dprScale && avgR <= 280 * dprScale) {
              for (var w = i; w < threads.length; w++) {
                threads[w].welded = true;
                threads[w].lifetime = 3600;
                threads[w].initHeat = 1.0;
                threads[w].heat = 1.0;
              }
              var denDist = Math.hypot(den.x - cx, den.y - cy);
              gossamerTrap.active = true;
              gossamerTrap.cx = cx;
              gossamerTrap.cy = cy;
              gossamerTrap.radius = avgR;
              gossamerTrap.timer = 195; // ~3.25 seconds
              gossamerTrap.containsDen = denDist < avgR * 1.18;
              gossamerTrap.points = pts;
              emitSoliton(cx, cy, 0.85, 0.05, 75);
              if (global.FeyVoice && typeof global.FeyVoice.playTrapChime === 'function') {
                var nightChoir = global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir;
                global.FeyVoice.playTrapChime('weld', nightChoir);
              }
              break;
            }
          }
        }
      }
    }
  }

  function breakGossamerTrap(dpr) {
    if (!gossamerTrap.active) return;
    var cx = gossamerTrap.cx;
    var cy = gossamerTrap.cy;
    var wasInside = gossamerTrap.containsDen;
    gossamerTrap.active = false;

    // Dissolve welded loop into an outward spray of sparkling Sea-Snow micro-particles!
    var pts = gossamerTrap.points;
    for (var i = 0; i < pts.length; i += 2) {
      var pt = pts[i];
      var dx = pt.x - cx;
      var dy = pt.y - cy;
      var dist = Math.hypot(dx, dy) || 1;
      spawnSeaSnow(pt.x, pt.y, (dx / dist) * 2.2 * (dpr || 1), (dy / dist) * 2.2 * (dpr || 1), 265);
    }
    for (var t = 0; t < threads.length; t++) {
      if (threads[t].welded) threads[t].heat *= 0.25;
    }

    emitSoliton(cx, cy, 0.92, 0.045, 65);
    if (wasInside) {
      // Launch the familiar out of the center in a jubilant arc!
      var launchAng = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.2;
      den.vx += Math.cos(launchAng) * 5.2 * (dpr || 1);
      den.vy += Math.sin(launchAng) * 5.2 * (dpr || 1);
      for (var m = 0; m < motes.length; m++) {
        motes[m].charge = 1.0;
      }
    }
    if (global.FeyVoice && typeof global.FeyVoice.playTrapChime === 'function') {
      var nightChoir = global.FeyMemory && global.FeyMemory.shard.unlocks.nightChoir;
      global.FeyVoice.playTrapChime('escape', nightChoir);
    }
  }

  function tryBreakGossamerTrap(tapX, tapY, dpr) {
    if (!gossamerTrap.active) return false;
    var dist = Math.hypot(tapX - gossamerTrap.cx, tapY - gossamerTrap.cy);
    if (dist <= gossamerTrap.radius * 1.15) {
      breakGossamerTrap(dpr);
      return true;
    }
    return false;
  }

  /* ---------------- Entry 071-C: Bioluminescent Wake Decay (Sea-Snow Phosphor) ---------------- */
  function spawnSeaSnow(x, y, vx, vy, hue) {
    seaSnow.push({
      x: x,
      y: y,
      vx: vx || 0,
      vy: vy || 0,
      hue: hue || 185,
      life: 1.0,
      age: 0
    });
    if (seaSnow.length > 48) seaSnow.shift();
  }

  function updateSeaSnow(W, H, dpr) {
    var scaleDpr = dpr || 1;
    for (var i = seaSnow.length - 1; i >= 0; i--) {
      var sp = seaSnow[i];
      sp.age++;
      sp.x += sp.vx + Math.sin(sp.age * 0.06 + i) * 0.16 * scaleDpr;
      sp.y += sp.vy + 0.18 * scaleDpr; // Gentle downward sea-snow drift
      sp.vx *= 0.95;
      sp.vy *= 0.95;
      sp.life -= 0.0055; // ~3 second decay

      // Swarm interaction with its own past: re-absorb settling phosphor wake!
      if (sp.age > 22) {
        var distDen = Math.hypot(sp.x - den.x, sp.y - den.y);
        if (distDen < 38 * scaleDpr) {
          for (var k = 0; k < 16 && k < motes.length; k++) {
            motes[k].charge = Math.min(1, motes[k].charge + 0.22);
          }
          seaSnow.splice(i, 1);
          continue;
        }
      }

      if (sp.life <= 0 || sp.y > H + 10) {
        seaSnow.splice(i, 1);
      }
    }
  }

  function updateThreads(now, mood) {
    for (var i = threads.length - 1; i >= 0; i--) {
      var t = threads[i];
      t.age += 1;
      var elapsed = now - t.born;
      var lifeFrac = 1.0 - (elapsed / (t.lifetime * (1.0 - mood.fear * 0.25)));
      t.heat = Math.min(t.heat - (t.welded ? 0.002 : 0.0035), t.initHeat * lifeFrac);
      if (t.heat <= 0 || elapsed >= t.lifetime) {
        if (t.isTip && i > 0) {
          threads[i - 1].isTip = true;
        }
        threads.splice(i, 1);
      }
    }
  }

  /* ---------------- Soliton Acoustic Wave Packets ---------------- */
  function emitSoliton(x, y, strength, kWave, hueOffset) {
    solitons.push({
      x: x,
      y: y,
      radius: 8,
      maxRadius: 195 + strength * 145,
      speed: 2.2 + strength * 2.4,
      strength: clamp01(strength),
      k: kWave || 0.055,
      hueOffset: hueOffset || 0
    });
    if (solitons.length > 10) solitons.shift();
  }

  function updateSolitons() {
    for (var i = solitons.length - 1; i >= 0; i--) {
      var s = solitons[i];
      s.radius += s.speed;
      s.strength *= 0.965;
      if (s.radius > s.maxRadius || s.strength < 0.02) {
        solitons.splice(i, 1);
      }
    }
  }

  function pickNewWaypoint(W, H) {
    var padX = W * 0.18;
    var padY = H * 0.18;

    // 1. Entry 070-C: If a warm Thermal Hearth Ghost is glowing on the glass, return to nest in it!
    if (hearthGhost.active && hearthGhost.warmth > 0.18) {
      den.waypointX = Math.max(padX, Math.min(W - padX, hearthGhost.x));
      den.waypointY = Math.max(padY, Math.min(H - padY, hearthGhost.y));
      den.waypointTimer = 200;
      return;
    }

    var selfModel = global.FeyMemory && global.FeyMemory.selfModel;
    var hunger = selfModel ? selfModel.socialHunger : 0;
    // A fresh trace can be interesting, but it only gets one of several weighted choices.
    if (threads.length > 4 && Math.random() < 0.18) {
      var t = threads[Math.floor(Math.random() * threads.length)];
      den.waypointX = Math.max(padX, Math.min(W - padX, t.x));
      den.waypointY = Math.max(padY, Math.min(H - padY, t.y));
      den.edgeRoamSide = '';
      den.edgeRoamUntil = 0;
      den.waypointTimer = 150 + Math.floor(Math.random() * 120);
    } else {
      choosePresenceWaypoint(W, H, performance.now(), hunger);
    }
    scentTrail.push({ x: den.waypointX, y: den.waypointY });
    if (scentTrail.length > 6) scentTrail.shift();
  }

  /* ---------------- 3. The "Thought Mote" (Persistent Cognitive Echoes) ---------------- */
  function spawnThoughtMotes(thoughtText, hueShift, notes) {
    if (!thoughtText || !motes.length) return;
    var primaryNote = (Array.isArray(notes) && notes.length > 0) ? notes[0] : 440;
    var hShift = typeof hueShift === 'number' ? hueShift : 35;

    // 1. Spawn a specialized Memory Soliton at the nucleus that ripples outward to the cilia
    emitSoliton(den.x, den.y, 0.92, 0.045, hShift);

    // 2. Store active thought on the Den for 12 seconds (720 frames at 60Hz) for Tap-to-Recall
    den.activeThought = {
      thought: thoughtText,
      hueShift: hShift,
      primaryNote: primaryNote,
      timer: 720
    };

    // 3. Assign 5 mantle motes (indices 16..52) to carry the exact hueShift color & cognitive charge for 12 seconds
    var picked = 0;
    var offset = Math.floor(Math.random() * 10);
    for (var i = 16 + offset; i < 56 && picked < 5; i += 7) {
      if (motes[i]) {
        motes[i].thoughtTimer = 720;
        motes[i].thoughtHueOffset = hShift;
        motes[i].charge = 1.0;
        picked++;
      }
    }
  }

  // Check if user tapped directly on the Den while Thought Motes are charged -> Recall the thought!
  function tryRecallThought(tapX, tapY, dpr) {
    if (!den.activeThought || den.activeThought.timer <= 0) return null;
    var dist = Math.hypot(tapX - den.x, tapY - den.y);
    if (dist <= 78 * (dpr || 1)) {
      emitSoliton(den.x, den.y, 0.85, 0.05, den.activeThought.hueShift);
      // Refresh glow slightly on recall
      den.activeThought.timer = Math.max(den.activeThought.timer, 360);
      for (var i = 0; i < motes.length; i++) {
        if (motes[i].thoughtTimer > 0) {
          motes[i].charge = 1.0;
          motes[i].thoughtTimer = Math.max(motes[i].thoughtTimer, 360);
        }
      }
      return den.activeThought;
    }
    return null;
  }

  /* ---------------- Choreographed Vibe & Contradiction Actions ---------------- */
  function triggerVibeAction(tag, W, H, dpr, signals) {
    den.vibeAction = tag;

    if (tag === 'pondering') {
      // "Synaptic Simmer": Hold pondering posture while awaiting LLM inference
      den.vibeTimer = 90;
      den.vibeHueOffset = 15;
    } else if (tag === 'tease') {
      // Contradiction Mechanic #1: Playful Scolding -> Cheeky Coy Arc Slip!
      den.vibeTimer = 175;
      den.vibeHueOffset = 48;
      den.coyActive = true;
      den.coyAngle = Math.random() * Math.PI * 2;
      emitSoliton(den.x, den.y, 0.80, 0.055, 48);
      for (var t = 0; t < motes.length; t++) {
        motes[t].charge = Math.min(1, motes[t].charge + 0.55);
      }
    } else if (tag === 'hesitate') {
      // Contradiction Mechanic #2: Stern Whisper / Clipped Praise -> Hesitate & Cautious Probe
      den.vibeTimer = 150;
      den.vibeHueOffset = -18;
      den.vx *= 0.25;
      den.vy *= 0.25;
    } else if (tag === 'dance') {
      den.vibeTimer = 200;
      den.vibeHueOffset = 60;
      emitSoliton(den.x, den.y, 0.95, 0.06, 60);
      setTimeout(function () { emitSoliton(den.x, den.y, 0.75, 0.05, 90); }, 200);
      for (var d = 0; d < motes.length; d++) {
        motes[d].charge = Math.min(1, motes[d].charge + 0.65);
      }
    } else if (tag === 'affection') {
      den.vibeTimer = 170;
      den.vibeHueOffset = -42;
      emitSoliton(den.x, den.y, 0.80, 0.04, -42);
      for (var i = 0; i < motes.length; i++) {
        motes[i].charge = Math.min(1, motes[i].charge + 0.65);
      }
    } else if (tag === 'beckon') {
      den.vibeTimer = 180;
      den.vibeHueOffset = 22;
      var isTouchingNow = signals && signals.touch && signals.touch.down;
      var tx = isTouchingNow ? signals.touch.x : W * 0.5;
      var ty = isTouchingNow ? signals.touch.y : H * 0.5;
      den.waypointX = tx;
      den.waypointY = ty;
      den.pauseTimer = 180;
      emitSoliton(tx, ty, 0.85, 0.045, 22);
      for (var b = 0; b < motes.length; b++) {
        motes[b].charge = Math.min(1, motes[b].charge + 0.50);
      }
    } else if (tag === 'calm') {
      den.vibeTimer = 210;
      den.vibeHueOffset = -18;
      den.pauseTimer = 210;
    } else if (tag === 'spook') {
      den.vibeTimer = 120;
      den.vibeHueOffset = -85;
      emitSoliton(den.x, den.y, 1.0, 0.08, -85);
      for (var k = 0; k < motes.length; k++) {
        var m = motes[k];
        var dx = torusDelta(m.x, den.x, W);
        var dy = torusDelta(m.y, den.y, H);
        var dist = Math.hypot(dx, dy) + 1;
        m.vx += (dx / dist) * (5.8 + Math.random() * 4.2) * (dpr || 1);
        m.vy += (dy / dist) * (5.8 + Math.random() * 4.2) * (dpr || 1);
      }
    } else if (tag === 'plink' || tag === 'sing') {
      den.vibeTimer = 175;
      den.vibeHueOffset = 42;
      emitSoliton(den.x, den.y, 1.0, 0.04, 35);
      setTimeout(function () { emitSoliton(den.x, den.y, 0.85, 0.055, 65); }, 180);
      for (var s = 0; s < motes.length; s++) {
        motes[s].charge = Math.min(1, motes[s].charge + 0.60);
      }
    }
  }

  /* ---------------- 2. "Sympathetic Shiver" Release Trigger ---------------- */
  function triggerSympatheticShiver(W, H, dpr, shard, mood) {
    den.shiverTimer = 32;
    emitSoliton(den.x, den.y, 0.5, 0.06, 18);

    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.charge = Math.min(1.0, m.charge + 0.55);
      if (m.index >= 52) {
        var dx = torusDelta(m.x, den.x, W);
        var dy = torusDelta(m.y, den.y, H);
        var dist = Math.hypot(dx, dy) || 1;
        var rx = dx / dist, ry = dy / dist;
        var tx = -ry, ty = rx;
        var rotDir = (m.index % 2 === 0 ? 1 : -1);
        m.vx += (rx * 1.85 + tx * rotDir * 2.35) * dpr;
        m.vy += (ry * 1.85 + ty * rotDir * 2.35) * dpr;
      }
    }

    if (global.FeyVoice && typeof global.FeyVoice.playShiverSigh === 'function') {
      global.FeyVoice.playShiverSigh(mood, shard.unlocks.nightChoir);
    }
  }

  /* ---------------- Proprioceptive Body Geometry Sampler (500ms) & Autonomic Reflexes ---------------- */
  function sampleProprioception(W, H, dpr, signals) {
    if (!motes.length || !global.FeyMemory || typeof global.FeyMemory.ingestProprioception !== 'function') return;

    var scaleDpr = dpr || 1;
    var len = motes.length;

    // 1. Compute Swarm Centroid relative to Den (handles torus wrapping)
    var sumDx = 0, sumDy = 0;
    for (var i = 0; i < len; i++) {
      sumDx += torusDelta(motes[i].x, den.x, W);
      sumDy += torusDelta(motes[i].y, den.y, H);
    }
    var cx = den.x + sumDx / len;
    var cy = den.y + sumDy / len;

    // 2. Measure Dispersion, Vorticity (Curl), and Kinetic Stress
    var distSqSum = 0;
    var vortSum = 0;
    var stressSum = 0;

    for (var j = 0; j < len; j++) {
      var m = motes[j];
      var rx = torusDelta(m.x, cx, W);
      var ry = torusDelta(m.y, cy, H);
      var dist = Math.hypot(rx, ry) + 0.001;
      distSqSum += dist * dist;

      // Unit tangential vector around centroid
      var tx = -ry / dist;
      var ty = rx / dist;
      var vTangential = Math.abs(m.vx * tx + m.vy * ty);
      vortSum += vTangential;

      // Kinetic stress: radial distance error from home shell + raw speed fighting anchor
      var targetShell = m.cradleRadius * scaleDpr;
      var shellErr = Math.abs(dist - targetShell) / (85 * scaleDpr);
      var velMag = Math.hypot(m.vx, m.vy) / (4.5 * scaleDpr);
      stressSum += (shellErr * 0.45 + velMag * 0.55);
    }

    var rmsDist = Math.sqrt(distSqSum / len);
    var dispersion = clamp01((rmsDist - 24 * scaleDpr) / (95 * scaleDpr));
    var vorticity = clamp01((vortSum / len) / (1.85 * scaleDpr));
    var kineticStress = clamp01((stressSum / len) * 0.85);

    global.FeyMemory.ingestProprioception({
      dispersion: dispersion,
      vorticity: vorticity,
      kineticStress: kineticStress
    }, signals);
  }

  function triggerAutonomicReflex(reflex, W, H, dpr, shard, mood) {
    var scaleDpr = dpr || 1;
    den.reflexAction = reflex;

    if (reflex === 'sleepy-stretch') {
      // Gentle wake-up from Cozy Doze -> Warm Golden Yawn Stretch!
      den.reflexTimer = 92;
      emitSoliton(den.x, den.y, 0.72, 0.035, 22);
      for (var i = 0; i < motes.length; i++) {
        motes[i].charge = Math.min(1, motes[i].charge + 0.45);
      }
      if (global.FeyVoice) {
        global.FeyVoice.playExpressiveBurst('sleepy-stretch', mood, shard.unlocks.nightChoir);
      }
    } else if (reflex === 'startled-hop') {
      // Sudden wake-up from Cozy Doze -> Cute Startled Hop & Double-Chirp!
      den.reflexTimer = 64;
      den.vy -= 3.2 * scaleDpr;
      emitSoliton(den.x, den.y, 0.88, 0.065, 38);
      for (var j = 0; j < motes.length; j++) {
        var m = motes[j];
        var dx = torusDelta(m.x, den.x, W);
        var dy = torusDelta(m.y, den.y, H);
        var dist = Math.hypot(dx, dy) + 1;
        m.vx += (dx / dist) * 2.4 * scaleDpr;
        m.vy += (dy / dist) * 2.4 * scaleDpr - 1.1 * scaleDpr;
        m.charge = Math.min(1, m.charge + 0.65);
      }
      if (global.FeyVoice) {
        global.FeyVoice.playExpressiveBurst('startled-hop', mood, shard.unlocks.nightChoir);
      }
    } else if (reflex === 'shake-off') {
      // Autonomic "Wet Dog Shake-Off" -> Shed excess dizzy spin & kinetic stress joyfully!
      den.reflexTimer = 76;
      den.vx *= 0.25;
      den.vy *= 0.25;
      emitSoliton(den.x, den.y, 0.82, 0.06, 28);
      for (var k = 0; k < motes.length; k++) {
        var mk = motes[k];
        var rdx = torusDelta(mk.x, den.x, W);
        var rdy = torusDelta(mk.y, den.y, H);
        var rdist = Math.hypot(rdx, rdy) + 1;
        var sign = (k % 2 === 0 ? 1 : -1);
        mk.vx = (rdx / rdist) * 2.6 * scaleDpr + (-rdy / rdist) * sign * 2.1 * scaleDpr;
        mk.vy = (rdy / rdist) * 2.6 * scaleDpr + (rdx / rdist) * sign * 2.1 * scaleDpr;
        mk.charge = Math.min(1, mk.charge + 0.58);
      }
      if (global.FeyVoice) {
        global.FeyVoice.playExpressiveBurst('shake-off', mood, shard.unlocks.nightChoir);
      }
      // Schedule an early Subconscious Daydream right after shaking off!
      den.dreamTimer = Math.min(den.dreamTimer, 180);
    }
  }

  /* ---------------- Fluid Contextual Morphogenetic Forms ---------------- */
  var VALID_FORMS = ['eyes', 'heart', 'wings', 'wave', 'crescent', 'cat', 'star', 'question', 'spiral', 'infinity', 'flower'];
  var VALID_WORDS = ['HI', 'FAE', 'PLINK'];
  var WORD_GLYPHS = {
    H: ['101', '101', '111', '101', '101'],
    I: ['111', '010', '010', '010', '111'],
    F: ['111', '100', '110', '100', '100'],
    A: ['010', '101', '111', '101', '101'],
    E: ['111', '100', '110', '100', '111'],
    P: ['110', '101', '110', '100', '100'],
    L: ['100', '100', '100', '100', '111'],
    N: ['101', '111', '111', '111', '101'],
    K: ['101', '110', '100', '110', '101']
  };
  var wordPointCache = {};

  function getWordPoints(word) {
    if (wordPointCache[word]) return wordPointCache[word];
    var points = [];
    var width = word.length * 4 - 1;
    for (var c = 0; c < word.length; c++) {
      var glyph = WORD_GLYPHS[word.charAt(c)];
      if (!glyph) continue;
      for (var row = 0; row < glyph.length; row++) {
        for (var col = 0; col < glyph[row].length; col++) {
          if (glyph[row].charAt(col) === '1') {
            points.push({ x: c * 4 + col - width * 0.5, y: row - 2 });
          }
        }
      }
    }
    wordPointCache[word] = points;
    return points;
  }

  function setVisualForm(formName, strength, durationFrames) {
    var word = (typeof formName === 'string' && formName.indexOf('word:') === 0)
      ? formName.substring(5).toUpperCase()
      : '';
    var validWord = word && VALID_WORDS.indexOf(word) !== -1;
    if (!formName || formName === 'none' || (VALID_FORMS.indexOf(formName) === -1 && !validWord)) {
      den.targetFormStrength = 0;
      den.formTimer = 0;
      return;
    }
    den.visualForm = formName;
    den.targetFormStrength = Math.max(0.22, Math.min(0.85, typeof strength === 'number' ? strength : 0.58));
    den.formTimer = durationFrames || 420; // ~7 seconds fluid morph window
  }

  function getMorphTarget(idx, formName, now, dpr) {
    var scale = (dpr || 1) * 1.0;
    var u = (idx / MAX_MOTES) * Math.PI * 2;
    var breath = 1.0 + Math.sin(now * 0.003 + idx * 0.08) * 0.04;
    var ox = 0, oy = 0;

    if (formName.indexOf('word:') === 0) {
      var word = formName.substring(5).toUpperCase();
      var points = getWordPoints(word);
      if (points.length) {
        var glyphPoint = points[idx % points.length];
        var copy = Math.floor(idx / points.length);
        var spread = (copy - 1) * 1.35 * scale;
        ox = glyphPoint.x * 10 * scale + spread;
        oy = glyphPoint.y * 11 * scale + Math.sin(idx * 2.13) * spread * 0.35;
      }
    } else if (formName === 'eyes') {
      // Two glowing eyes that gently blink + a warm smile curve beneath!
      var blinkCycle = (now % 3800);
      var blinkY = (blinkCycle > 3580 && blinkCycle < 3720) ? 0.16 : 1.0;
      if (idx < 50) {
        var aL = (idx / 50) * Math.PI * 2;
        ox = -38 * scale + Math.cos(aL) * 18 * scale;
        oy = -14 * scale + Math.sin(aL) * 13 * scale * blinkY;
      } else if (idx < 100) {
        var aR = ((idx - 50) / 50) * Math.PI * 2;
        ox = 38 * scale + Math.cos(aR) * 18 * scale;
        oy = -14 * scale + Math.sin(aR) * 13 * scale * blinkY;
      } else {
        var sT = ((idx - 100) / (MAX_MOTES - 100)); // 0..1 smile curve
        var ang = 0.22 * Math.PI + sT * 0.56 * Math.PI;
        ox = Math.cos(ang) * 48 * scale;
        oy = 4 * scale + Math.sin(ang) * 32 * scale;
      }
    } else if (formName === 'heart') {
      var beat = 1.0 + Math.pow(Math.max(0, Math.sin(now * 0.0045)), 4) * 0.12;
      var s = 4.6 * scale * beat;
      ox = s * 16 * Math.pow(Math.sin(u), 3);
      oy = -s * (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u));
    } else if (formName === 'wings') {
      // Fluttering butterfly / moth wings!
      var flap = 0.72 + Math.sin(now * 0.0075) * 0.28;
      var rWing = (Math.exp(Math.cos(u)) - 2 * Math.cos(4 * u) + Math.pow(Math.sin(u / 12), 5)) * 28 * scale;
      ox = Math.sin(u) * rWing * flap;
      oy = -Math.cos(u) * rWing * 0.85;
    } else if (formName === 'wave') {
      // Undulating warm-current ocean ribbon across the dark!
      var wFrac = (idx / MAX_MOTES) * 2 - 1; // -1..1
      var lane = (idx % 3 - 1) * 14 * scale;
      ox = wFrac * 155 * scale;
      oy = Math.sin(wFrac * 4.2 - now * 0.0045) * 36 * scale + lane;
    } else if (formName === 'crescent') {
      // Cozy sleeping crescent moon
      var cFrac = idx / MAX_MOTES;
      var isOuter = idx % 2 === 0;
      var angC = -Math.PI * 0.72 + cFrac * Math.PI * 1.44;
      if (isOuter) {
        ox = Math.cos(angC) * 72 * scale;
        oy = Math.sin(angC) * 72 * scale;
      } else {
        ox = 20 * scale + Math.cos(angC) * 56 * scale;
        oy = Math.sin(angC) * 56 * scale;
      }
    } else if (formName === 'cat') {
      // Sweet round face + two pointed cat ears + whiskers!
      if (idx < 74) {
        var aHead = (idx / 74) * Math.PI * 2;
        ox = Math.cos(aHead) * 52 * scale;
        oy = 8 * scale + Math.sin(aHead) * 46 * scale;
      } else if (idx < 104) {
        // Left pointed ear triangle
        var tL = (idx - 74) / 30;
        ox = (tL < 0.5 ? (-46 + tL * 2 * 12) : (-34 + (tL - 0.5) * 2 * 22)) * scale;
        oy = (tL < 0.5 ? (-26 - tL * 2 * 44) : (-70 + (tL - 0.5) * 2 * 36)) * scale;
      } else if (idx < 134) {
        // Right pointed ear triangle
        var tR = (idx - 104) / 30;
        ox = (tR < 0.5 ? (46 - tR * 2 * 12) : (34 - (tR - 0.5) * 2 * 22)) * scale;
        oy = (tR < 0.5 ? (-26 - tR * 2 * 44) : (-70 + (tR - 0.5) * 2 * 36)) * scale;
      } else {
        // Whiskers
        var wSide = (idx % 2 === 0 ? 1 : -1);
        var wRow = ((idx - 134) % 3) - 1;
        var wLen = 58 + ((idx - 134) / 16) * 24;
        ox = wSide * wLen * scale;
        oy = (12 + wRow * 10 + Math.sin(now * 0.006 + idx) * 2) * scale;
      }
    } else if (formName === 'star') {
      // Crisp 5-pointed star polygon
      var pts = 5;
      var seg = Math.floor((idx / MAX_MOTES) * (pts * 2));
      var frac = ((idx / MAX_MOTES) * (pts * 2)) - seg;
      var a1 = (seg * Math.PI / pts) - Math.PI * 0.5 + now * 0.0005;
      var a2 = ((seg + 1) * Math.PI / pts) - Math.PI * 0.5 + now * 0.0005;
      var r1 = (seg % 2 === 0 ? 82 : 34) * scale;
      var r2 = ((seg + 1) % 2 === 0 ? 82 : 34) * scale;
      ox = (Math.cos(a1) * r1) * (1 - frac) + (Math.cos(a2) * r2) * frac;
      oy = (Math.sin(a1) * r1) * (1 - frac) + (Math.sin(a2) * r2) * frac;
    } else if (formName === 'question') {
      // Floating "?" curve + glowing dot below
      if (idx < 120) {
        var qT = idx / 120;
        if (qT < 0.72) {
          var qA = Math.PI + (qT / 0.72) * Math.PI * 1.45;
          ox = Math.cos(qA) * 38 * scale;
          oy = -34 * scale + Math.sin(qA) * 34 * scale;
        } else {
          var stem = (qT - 0.72) / 0.28;
          ox = (1 - stem) * 8 * scale;
          oy = (stem * 34) * scale;
        }
      } else {
        var dA = ((idx - 120) / (MAX_MOTES - 120)) * Math.PI * 2;
        ox = Math.cos(dA) * 8 * scale;
        oy = 58 * scale + Math.sin(dA) * 8 * scale;
      }
    } else if (formName === 'spiral') {
      var spT = (idx / MAX_MOTES) * Math.PI * 5.5;
      var spR = (idx / MAX_MOTES) * 92 * scale;
      ox = Math.cos(spT - now * 0.0025) * spR;
      oy = Math.sin(spT - now * 0.0025) * spR;
    } else if (formName === 'infinity') {
      // Lemniscate figure-eight
      var infDen = 1 + Math.sin(u) * Math.sin(u);
      ox = (96 * scale * Math.cos(u)) / infDen;
      oy = (88 * scale * Math.sin(u) * Math.cos(u)) / infDen;
    } else if (formName === 'flower') {
      // 6-petal rose bloom
      var flR = (28 + Math.abs(Math.cos(3 * u)) * 62) * scale;
      ox = Math.cos(u + now * 0.0006) * flR;
      oy = Math.sin(u + now * 0.0006) * flR;
    }

    return {
      x: den.x + ox * breath,
      y: den.y + oy * breath
    };
  }

  function updateAutonomousMotif(dt, mood, signals, dpr) {
    if (den.formTimer > 0 || den.formStrength > 0.08 || den.vibeTimer > 0 || signals.touch.down) {
      den.autonomousMotifTimer = Math.max(den.autonomousMotifTimer, 8000);
      return;
    }
    den.autonomousMotifTimer -= dt || 16;
    if (den.autonomousMotifTimer > 0) return;

    var forms = ['spiral', 'infinity', 'flower', 'crescent', 'star', 'wave', 'wings'];
    var chosen;
    // Most visits are geometries; a word is a rare little surprise, not a command.
    if (Math.random() < 0.07) {
      var words = ['HI', 'FAE', 'PLINK'];
      chosen = 'word:' + words[Math.floor(Math.random() * words.length)];
    } else {
      chosen = forms[Math.floor(Math.random() * forms.length)];
    }

    setVisualForm(chosen, 0.30 + Math.random() * 0.13, 300 + Math.floor(Math.random() * 180));
    emitSoliton(den.x, den.y, 0.22 + (mood.curiosity || 0) * 0.12, 0.045, 24);
    den.autonomousMotifTimer = 42000 + Math.random() * 68000;
  }

  /* ---------------- 10-Second Hold Climax: Supernova Bloom & Slow Reunion ---------------- */
  function triggerSupernovaBloom(W, H, dpr, shard, mood) {
    var scaleDpr = dpr || 1;
    den.holdCharge = 0;
    den.supernovaCooldown = 180;
    den.reunionTimer = 640; // ~10.6 seconds total exploration & reunion arc
    den.visualForm = 'none';
    den.formStrength = 0;
    den.targetFormStrength = 0;
    mood.thermalWarmth = 0;

    // Massive triple expanding golden-violet shockwaves!
    emitSoliton(den.x, den.y, 1.0, 0.038, 22);
    setTimeout(function () { emitSoliton(den.x, den.y, 0.92, 0.045, 55); }, 110);
    setTimeout(function () { emitSoliton(den.x, den.y, 0.85, 0.052, -35); }, 230);

    // Blast every mote outward across the full canvas into independent space exploration!
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      var ang = (i / motes.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      var burstSpeed = (6.5 + Math.random() * 11.5) * scaleDpr;
      m.vx = Math.cos(ang) * burstSpeed;
      m.vy = Math.sin(ang) * burstSpeed;
      m.charge = 1.0;
      m.roamTimer = 260 + Math.floor(Math.random() * 310); // 4.3s..9.5s independent exploration
      m.roamHeading = ang;
      m.reunited = false;
      if (i % 4 === 0) {
        spawnSeaSnow(m.x, m.y, Math.cos(ang) * 2.5 * scaleDpr, Math.sin(ang) * 2.5 * scaleDpr, 38);
      }
    }

    if (global.FeyVoice && typeof global.FeyVoice.playSupernovaBloom === 'function') {
      global.FeyVoice.playSupernovaBloom(shard.unlocks.nightChoir);
    }
    if (global.FeyMemory && global.FeyMemory.shard) {
      global.FeyMemory.shard.bond += 60;
      global.FeyMemory.saveShard();
    }
  }

  /* ---------------- Den & Creature Coherence ---------------- */
  function updateDen(now, W, H, dpr, shard, mood, signals) {
    var ear = signals.mic;
    var touch = signals.touch;

    if (!den.waypointX && !den.waypointY) {
      den.waypointX = W * 0.5;
      den.waypointY = H * 0.5;
    }

    if (den.vibeTimer > 0) {
      den.vibeTimer--;
      if (den.vibeTimer === 0) {
        den.vibeAction = '';
        den.vibeHueOffset = 0;
      }
    }
    if (den.reflexTimer > 0) {
      den.reflexTimer--;
      if (den.reflexTimer === 0) {
        den.reflexAction = '';
      }
    }
    if (den.shiverTimer > 0) den.shiverTimer--;
    if (den.supernovaCooldown > 0) den.supernovaCooldown--;
    if (den.reunionTimer > 0) den.reunionTimer--;

    // Smoothly fade contextual visual form in & out
    if (den.formTimer > 0) {
      den.formTimer--;
      den.formStrength += (den.targetFormStrength - den.formStrength) * 0.05;
      if (den.formTimer === 0) {
        den.targetFormStrength = 0;
      }
    } else {
      den.formStrength *= 0.96;
      if (den.formStrength < 0.01) {
        den.formStrength = 0;
        den.visualForm = 'none';
      }
    }

    if (den.activeThought && den.activeThought.timer > 0) {
      den.activeThought.timer--;
    }

    if (mood.shiverReady) {
      mood.shiverReady = false;
      triggerSympatheticShiver(W, H, dpr, shard, mood);
    }

    var selfModel = (global.FeyMemory && global.FeyMemory.selfModel) || null;

    // 500ms Proprioceptive Body Geometry Sampler (every 30 frames at 60Hz)
    den.proprioTick++;
    if (den.proprioTick >= 30) {
      den.proprioTick = 0;
      sampleProprioception(W, H, dpr, signals);
    }

    // Consume any pending autonomic reflex ('sleepy-stretch', 'startled-hop', 'shake-off')
    if (selfModel && selfModel.pendingReflex) {
      var ref = selfModel.pendingReflex;
      selfModel.pendingReflex = '';
      triggerAutonomicReflex(ref, W, H, dpr, shard, mood);
    }

    // Subconscious Daydream Heartbeat (~35-45s when idle, or after a shake-off)
    if (!touch.down && ear.voiceBand < 0.12 && den.vibeTimer <= 0) {
      den.dreamTimer--;
      if (den.dreamTimer <= 0) {
        den.dreamTimer = 2100 + Math.floor(Math.random() * 600);
        if (global.FeyVoice && typeof global.FeyVoice.triggerSubconsciousDream === 'function' && selfModel) {
          global.FeyVoice.triggerSubconsciousDream({
            somatic: selfModel.somatic,
            surprise: selfModel.surprise,
            socialHunger: selfModel.socialHunger,
            lastWords: shard.imprint.lastWords
          });
        }
      }
    }
    var hasActiveVibe = den.vibeTimer > 0 || ear.intent === 'humming';
    var rawSound = Math.max(ear.energy, ear.voiceBand, ear.whisperBand, (ear.syllablePulse || 0) * 0.85);
    var targetAmp = hasActiveVibe
      ? Math.max(0.65, rawSound, ear.selfResonance || 0)
      : Math.min(0.78, rawSound * 0.72 + (ear.selfResonance || 0) * 0.5);

    den.solitonAmp += (targetAmp - den.solitonAmp) * 0.18;
    den.solitonPhase += 0.042 + den.solitonAmp * 0.14 + (den.vibeAction === 'dance' ? 0.14 : 0);

    if (den.downtimeVoiceCooldown > 0) den.downtimeVoiceCooldown--;

    // Continuous Vocal Mirroring: Emit gentle syllable ripples as you speak or sing!
    if ((ear.syllablePulse || 0) > 0.42 && solitons.length < 6) {
      var sylK = 0.042 + (ear.pitchNorm || 0.5) * 0.04;
      var sylHue = Math.round(((ear.pitchNorm || 0.5) - 0.4) * 55);
      emitSoliton(den.x, den.y, 0.36 + ear.syllablePulse * 0.32, sylK, sylHue);
    }

    if (ear.intent === 'humming' && Math.random() < 0.18) {
      var kPitch = 0.035 + (ear.pitchNorm || 0.5) * 0.05;
      emitSoliton(den.x, den.y, 0.70, kPitch, 40);
    }

    // Entry 071-A: Thixotropic Thaw of Non-Newtonian Shear Lock
    if (den.shearLock > 0.01) {
      den.shearLock *= 0.89;
      if (den.shearLock < 0.02) den.shearLock = 0;
    }

    // Entry 070-C: Thermal Hearth Ghosting — spawn warm glass imprint when finger lifts after holding!
    if (!touch.down && wasTouchingDown) {
      if (lastTouchHoldTime > 70 || (mood.thermalWarmth || 0) > 0.25) {
        hearthGhost.active = true;
        hearthGhost.x = lastTouchX;
        hearthGhost.y = lastTouchY;
        hearthGhost.warmth = Math.max(0.58, mood.thermalWarmth || 0.58);
        hearthGhost.nestedRecorded = false;
      }
    }
    wasTouchingDown = !!touch.down;
    if (hearthGhost.active) {
      hearthGhost.warmth *= 0.9972; // ~10s thermal half-life on the glass
      if (hearthGhost.warmth < 0.04) {
        hearthGhost.active = false;
        hearthGhost.warmth = 0;
      }
    }

    // Entry 070-B: Gossamer Trap timer & playful fluster
    if (gossamerTrap.active) {
      gossamerTrap.timer--;
      if (gossamerTrap.containsDen && gossamerTrap.timer % 18 === 0 && global.FeyVoice && typeof global.FeyVoice.playTrapChime === 'function') {
        global.FeyVoice.playTrapChime('fluster', shard.unlocks.nightChoir);
      }
      if (gossamerTrap.timer <= 0) {
        breakGossamerTrap(dpr);
      }
    }

    // 1. TOUCH INTERACTION (with Direct-Hit Non-Newtonian Shear & Bifurcated Voice Halo)
    if (touch.down) {
      touch.holdTime++;
      lastTouchHoldTime = touch.holdTime;
      lastTouchX = touch.x;
      lastTouchY = touch.y;

      var strikeAccel = touch.speed - lastTouchSpeed;
      lastTouchSpeed = touch.speed;

      var tdx = torusDelta(touch.x, den.x, W);
      var tdy = torusDelta(touch.y, den.y, H);
      var tdist = Math.hypot(tdx, tdy) || 1;

      // Entry 071-A: Direct-Hit Non-Newtonian Shear (sudden fast strike right through the core!)
      if (strikeAccel > 7.5 * dpr && tdist < 58 * dpr && den.shearLock < 0.2) {
        den.shearLock = 1.0;
        emitSoliton(den.x, den.y, 0.78, 0.075, -30);
        if (global.FeyVoice && typeof global.FeyVoice.playCrystalTink === 'function') {
          global.FeyVoice.playCrystalTink(shard.unlocks.nightChoir);
        }
      }

      if (den.coyCooldown > 0) den.coyCooldown--;

      if (touch.speed < 2.2 * dpr && touch.holdTime === 42 && tdist < 95 * dpr) {
        if (global.FeyVoice) {
          global.FeyVoice.playExpressiveBurst('touch-still', mood, shard.unlocks.nightChoir);
          emitSoliton(den.x, den.y, 0.55, 0.05, 18);
        }
      }

      if (!den.coyActive && den.coyCooldown <= 0 && touch.holdTime > 105 && tdist < 75 * dpr && (mood.thermalWarmth || 0) < 0.55) {
        if (Math.random() < 0.45) {
          den.coyActive = true;
          den.coyAngle = Math.atan2(tdy, tdx);
          if (global.FeyVoice) {
            global.FeyVoice.playExpressiveBurst('coy-slip', mood, shard.unlocks.nightChoir);
          }
        } else {
          den.coyCooldown = 140;
        }
      }

      if (den.coyActive) {
        den.coyAngle += 0.038;
        var slipR = 110 * dpr;
        var cx = touch.x + Math.cos(den.coyAngle) * slipR;
        var cy = touch.y + Math.sin(den.coyAngle) * slipR;
        den.vx += (cx - den.x) * 0.008;
        den.vy += (cy - den.y) * 0.008;
        den.stateLabel = 'Coy Arc Slip';
        if (touch.holdTime > 215) {
          den.coyActive = false;
          den.coyCooldown = 180;
        }
      } else {
        var pullStr = tdist > 50 * dpr ? Math.min(0.45, 9.5 / Math.sqrt(tdist)) : 0.07;
        den.vx += (tdx / tdist) * pullStr;
        den.vy += (tdy / tdist) * pullStr;

        // 10-Second Hold Climax: Build Supernova Bloom charge while holding still!
        if (touch.speed < 3.5 * dpr && tdist < 120 * dpr && den.supernovaCooldown <= 0) {
          den.holdCharge = Math.min(1.0, den.holdCharge + (1 / 560)); // ~9.5-10 seconds to full bloom!
          if (den.holdCharge >= 1.0) {
            triggerSupernovaBloom(W, H, dpr, shard, mood);
          }
        } else {
          den.holdCharge *= 0.94;
        }

        if (den.holdCharge > 0.25) {
          den.stateLabel = 'Charging Bloom (' + Math.round(den.holdCharge * 100) + '%) ✨';
        } else if (den.shearLock > 0.35) {
          den.stateLabel = 'Crystal Shear Lock 💎';
        } else if (den.shiverTimer > 0) {
          den.stateLabel = 'Sympathetic Shiver ✨';
        } else if (ear.on && (ear.voiceBand > 0.12 || ear.whisperBand > 0.12)) {
          den.stateLabel = 'Cradle + Voice Halo 🌟';
        } else if ((mood.thermalWarmth || 0) > 0.35) {
          den.stateLabel = 'Hearth Cradle (' + Math.round(mood.thermalWarmth * 100) + '%)';
        } else {
          den.stateLabel = tdist < 65 * dpr ? 'Cradled (Nuzzle)' : 'Seeking Touch';
        }
      }

      den.waypointX = Math.max(W * 0.15, Math.min(W * 0.85, touch.x));
      den.waypointY = Math.max(H * 0.15, Math.min(H * 0.85, touch.y));
      den.pauseTimer = 110;
    } else {
      touch.holdTime = 0;
      lastTouchSpeed = 0;
      den.holdCharge *= 0.92;
      if (den.holdCharge < 0.005) den.holdCharge = 0;

      // 2. GOSSAMER LASSO, SYNAPTIC SIMMER, CONTRADICTION IRONY, & VIBE CHOREOGRAPHY
      if (gossamerTrap.active && gossamerTrap.containsDen) {
        // Playful fluster spin inside the welded violet Gossamer Lasso!
        var flusterAng = now * 0.014;
        var orbitR = Math.min(gossamerTrap.radius * 0.48, 52 * dpr);
        var targetX = gossamerTrap.cx + Math.cos(flusterAng) * orbitR;
        var targetY = gossamerTrap.cy + Math.sin(flusterAng) * orbitR;
        den.vx += (targetX - den.x) * 0.035;
        den.vy += (targetY - den.y) * 0.035;
        den.stateLabel = 'Gossamer Lasso! ✨';
      } else if (den.vibeAction === 'pondering') {
        // Synaptic Simmer: Decelerate into a tight thinking hover while LM Studio processes
        den.vx *= 0.82;
        den.vy *= 0.82;
        den.stateLabel = 'Synaptic Simmer (Pondering...)';
      } else if (den.vibeAction === 'tease') {
        // Playful Scolding -> Cheeky Coy Arc Slip around center/waypoint!
        den.coyAngle += 0.048;
        var teaseR = 95 * dpr;
        var tcx = W * 0.5 + Math.cos(den.coyAngle) * teaseR;
        var tcy = H * 0.5 + Math.sin(den.coyAngle) * teaseR;
        den.vx += (tcx - den.x) * 0.010;
        den.vy += (tcy - den.y) * 0.010;
        den.stateLabel = 'Teasing Coy Slip 😉';
      } else if (den.vibeAction === 'hesitate') {
        // Stern Whisper -> Hesitate first, then cautiously probe
        if (den.vibeTimer > 95) {
          den.vx *= 0.85;
          den.vy *= 0.85;
          den.stateLabel = 'Hesitating...';
        } else {
          den.vx += (W * 0.5 - den.x) * 0.002;
          den.vy += (H * 0.5 - den.y) * 0.002;
          den.stateLabel = 'Cautious Probe';
        }
      } else if (den.vibeAction === 'dance') {
        den.coyActive = false;
        den.vx += Math.cos(now * 0.008) * 0.65;
        den.vy += Math.sin(now * 0.016) * 0.65;
        if (den.vibeTimer % 5 === 0) {
          addThread(den.x, den.y, 0.85);
        }
        den.stateLabel = 'Vibe: Spiral Dance';
      } else if (den.vibeAction === 'affection') {
        den.coyActive = false;
        den.vx += Math.cos(now * 0.004) * 0.25;
        den.vy += Math.sin(now * 0.004) * 0.25;
        den.stateLabel = 'Vibe: Affectionate Glow';
      } else if (den.vibeAction === 'beckon') {
        den.coyActive = false;
        var bdx = den.waypointX - den.x;
        var bdy = den.waypointY - den.y;
        var bdist = Math.hypot(bdx, bdy) || 1;
        if (bdist > 8 * dpr) {
          den.vx += (bdx / bdist) * Math.min(0.65, bdist * 0.012);
          den.vy += (bdy / bdist) * Math.min(0.65, bdist * 0.012);
        } else {
          den.vx *= 0.85;
          den.vy *= 0.85;
        }
        den.stateLabel = 'Vibe: Center & Close';
      } else if (den.vibeAction === 'spook') {
        den.coyActive = false;
        den.stateLabel = 'Vibe: Startled Scatter!';
      } else if (ear.intent === 'humming') {
        den.coyActive = false;
        var humPitchLift = (0.45 - (ear.pitchNorm || 0.45)) * 0.20 * dpr;
        den.vx *= 0.90;
        den.vy = den.vy * 0.90 + humPitchLift;
        var hz = Math.round(ear.dominantHz || 220);
        var shapeName = hz < 260 ? '2-Loop' : (hz < 312 ? '3-Clover' : (hz < 350 ? '4-Flower' : (hz < 410 ? '5-Star' : '6-Corona')));
        den.stateLabel = 'Mandala: ' + shapeName + ' (' + hz + ' Hz)';
      } else if (ear.whisperBand > 0.12 && ear.whisperBand >= ear.voiceBand * 0.85) {
        den.coyActive = false;
        den.vx += (W * 0.5 - den.x) * 0.0009 * ear.whisperBand;
        den.vy += (H * 0.5 - den.y) * 0.0009 * ear.whisperBand;
        den.stateLabel = 'Hearing Whisper';
      } else if (ear.voiceBand > 0.11) {
        den.coyActive = false;
        // Real-time Vocal Dance: Pitch controls vertical buoyancy; syllables drive figure-8 sway
        var pitchBuoyancy = (0.46 - (ear.pitchNorm || 0.46)) * 0.28 * dpr * ear.voiceBand;
        var sylSway = (0.08 + (ear.syllablePulse || 0) * 0.32) * dpr;
        den.vx = den.vx * 0.91 + Math.cos(now * 0.0055) * sylSway;
        den.vy = den.vy * 0.91 + Math.sin(now * 0.011) * sylSway * 0.7 + pitchBuoyancy;
        if (selfModel && selfModel.surprise > 0.45) {
          den.stateLabel = 'Curious Tilt!';
        } else if (ear.intent === 'question') {
          den.stateLabel = 'Question Cup (?)';
        } else if (ear.intent === 'playful') {
          den.stateLabel = 'Dancing to Voice';
        } else {
          den.stateLabel = 'Mirroring Voice';
        }
      } else {
        den.coyActive = false;

        // Entry 070-C: Autonomous attraction to active Thermal Hearth Ghost on the glass!
        if (hearthGhost.active && hearthGhost.warmth > 0.16) {
          den.waypointX = hearthGhost.x;
          den.waypointY = hearthGhost.y;
        }

        var wdx = torusDelta(den.waypointX, den.x, W);
        var wdy = torusDelta(den.waypointY, den.y, H);
        var wdist = Math.hypot(wdx, wdy);
        var isLonely = selfModel && selfModel.socialHunger > 0.65;
        var nearHearth = hearthGhost.active && Math.hypot(hearthGhost.x - den.x, hearthGhost.y - den.y) < 55 * dpr;

        if (nearHearth) {
          // Curl up inside the residual warmth of your fingerprint!
          den.vx = den.vx * 0.88 + (hearthGhost.x - den.x) * 0.012;
          den.vy = den.vy * 0.88 + (hearthGhost.y - den.y) * 0.012;
          den.stateLabel = 'Nesting in Hearth 🧡';
          if (!hearthGhost.nestedRecorded && global.FeyMemory && typeof global.FeyMemory.recordHearthNest === 'function') {
            hearthGhost.nestedRecorded = true;
            global.FeyMemory.recordHearthNest(hearthGhost.x / W, hearthGhost.y / H);
          }
        } else if (den.pauseTimer > 0) {
          den.pauseTimer--;
          den.vx += Math.cos(now * 0.0018) * 0.024;
          den.vy += Math.sin(now * 0.0036) * 0.024;
          var posture = (selfModel && selfModel.somatic && selfModel.somatic.posture) || 'poised';
          if (den.vibeAction === 'calm') {
            den.stateLabel = 'Vibe: Deep Calm';
          } else if (posture === 'cozy-doze') {
            den.stateLabel = 'Cozy Doze 💤';
          } else if (posture === 'crystallized') {
            den.stateLabel = 'Crystallized 💎';
          } else if (isLonely) {
            den.stateLabel = 'Peering Close';
          } else {
            den.stateLabel = ear.on ? 'Listening' : 'Hovering';
          }

          var chirpChance = isLonely ? 0.55 : 0.35;
          if (den.pauseTimer === 60 && den.downtimeVoiceCooldown <= 0 && Math.random() < chirpChance) {
            if (global.FeyVoice) {
              global.FeyVoice.playExpressiveBurst(isLonely ? 'question' : 'downtime', mood, shard.unlocks.nightChoir);
              emitSoliton(den.x, den.y, 0.42, 0.045, isLonely ? 24 : 10);
              den.downtimeVoiceCooldown = (isLonely ? 260 : 380) + Math.floor(Math.random() * 220);
            }
          }

          if (den.pauseTimer <= 0) {
            pickNewWaypoint(W, H);
          }
        } else {
          den.waypointTimer--;
          var glidePull = Math.min(0.15, wdist * 0.0012) * (0.7 + mood.curiosity * 0.6);
          if (wdist > 1) {
            den.vx += (wdx / wdist) * glidePull;
            den.vy += (wdy / wdist) * glidePull;
          }
          den.stateLabel = den.edgeRoamUntil > now
            ? ('Peeking along ' + den.edgeRoamSide + ' edge')
            : (hearthGhost.active ? 'Seeking Hearth 🧡' : (isLonely ? 'Approaching You' : 'Exploring'));

          if (wdist < 42 * dpr || den.waypointTimer <= 0) {
            den.pauseTimer = 110 + Math.floor(Math.random() * 140);
          }
        }
      }
    }

    if (den.reunionTimer > 0) {
      den.stateLabel = den.reunionTimer > 310 ? 'Supernova! Exploring Space ✨' : 'Finding Each Other 💫';
    } else if (den.reflexTimer > 0) {
      if (den.reflexAction === 'sleepy-stretch') {
        den.stateLabel = 'Sleepy Stretch 🌅';
      } else if (den.reflexAction === 'startled-hop') {
        den.stateLabel = 'Startled Hop! 🐇';
      } else if (den.reflexAction === 'shake-off') {
        den.stateLabel = 'Shaking Off Spin ✨';
      }
    } else if (den.formStrength > 0.25 && den.visualForm && den.visualForm !== 'none' && !touch.down && den.vibeTimer <= 0) {
      den.stateLabel = 'Shaping: ' + den.visualForm;
    }

    den.vx += signals.tilt.x * 0.10;
    den.vy += signals.tilt.y * 0.10;

    // Quantum Fourth-Wall Break: Tab-Bar Escape, Window Slosh, Glass Knocking, Scout Portal & Desktop Ghost Bridge
    if (global.FeyPortal && typeof global.FeyPortal.step === 'function') {
      global.FeyPortal.step(now, W, H, dpr, den, shard, mood, signals);
      den.vx += (global.FeyPortal.state.sloshX || 0) * 0.35 * dpr;
      den.vy += (global.FeyPortal.state.sloshY || 0) * 0.35 * dpr;
    }

    var isKnockingOrEscaped = global.FeyPortal && (global.FeyPortal.state.mode === 'knocking' || global.FeyPortal.state.mode === 'tab-escape');
    if (isKnockingOrEscaped) {
      var portalMargin = 16 * dpr;
      if (den.x < portalMargin) den.vx += (portalMargin - den.x) * 0.0035;
      if (den.x > W - portalMargin) den.vx -= (den.x - (W - portalMargin)) * 0.0035;
      if (den.y < portalMargin) den.vy += (portalMargin - den.y) * 0.0035;
      if (den.y > H - portalMargin) den.vy -= (den.y - (H - portalMargin)) * 0.0035;
    }

    if (global.FeyVoice) {
      var effectiveWarmth = Math.max(mood.thermalWarmth || 0, (hearthGhost.active && Math.hypot(hearthGhost.x - den.x, hearthGhost.y - den.y) < 55 * dpr) ? hearthGhost.warmth * 0.75 : 0);
      global.FeyVoice.setCradlePurr(effectiveWarmth, mood.calm, den.holdCharge);
    }

    den.x += den.vx;
    den.y += den.vy;
    // The ordinary canvas is a continuous wraparound space: leaving one side re-enters opposite.
    den.x = (den.x % W + W) % W;
    den.y = (den.y % H + H) % H;
    den.vx *= 0.94;
    den.vy *= 0.94;

    // Entry 072-B: Strummed Gossamer Harmonics — pluck drawn threads like harp strings when the Den crosses them!
    if (!touch.down && threads.length > 0 && Math.hypot(den.vx, den.vy) > 0.35 * dpr) {
      for (var thIdx = 0; thIdx < threads.length; thIdx++) {
        var seg = threads[thIdx];
        if (seg.speed < 2.0 || seg.heat < 0.12 || now - (seg.lastPluck || 0) < 380) continue;
        var midX = (seg.px + seg.x) * 0.5;
        var midY = (seg.py + seg.y) * 0.5;
        if (Math.hypot(den.x - midX, den.y - midY) < 22 * dpr) {
          seg.lastPluck = now;
          seg.heat = Math.min(1.0, seg.heat + 0.45);
          emitSoliton(midX, midY, 0.45, 0.055, 32);
          if (global.FeyVoice && typeof global.FeyVoice.pluckGossamerString === 'function') {
            global.FeyVoice.pluckGossamerString(midY / H, seg.heat, shard.unlocks.nightChoir);
          }
          break;
        }
      }
    }

    if (global.FeyVoice) {
      global.FeyVoice.updatePan(den.x, W);
    }
  }

  /* ---------------- Mote Class ---------------- */
  function Mote(idx, W, H) {
    this.index = idx;
    this.role = roles.COMMON;
    this.reset(W, H);
  }

  Mote.prototype.reset = function (W, H) {
    var ang = Math.random() * Math.PI * 2;
    var rad = Math.random() * 68;
    this.x = (W / 2) + Math.cos(ang) * rad;
    this.y = (H / 2) + Math.sin(ang) * rad;
    this.vx = (Math.random() - 0.5) * 0.5;
    this.vy = (Math.random() - 0.5) * 0.5;
    this.baseHue = 180 + Math.random() * 44;
    this.size = 1.1 + Math.random() * 2.5;
    this.friction = 0.922 + Math.random() * 0.035;
    this.phaseOffset = (this.index / MAX_MOTES) * Math.PI * 2;
    this.cradleRadius = 22 + (this.index % 3) * 18;
    this.charge = 0;
    this.thoughtTimer = 0;
    this.thoughtHueOffset = 0;
    this.roamTimer = 0;
    this.roamHeading = ang;
    this.reunited = true;
    // These temperaments belong to the mote's stable index, so remembered
    // relationships still feel like relationships when the swarm returns.
    this.socialCuriosity = 0.18 + stableTrait(this.index, 1) * 0.78;
    this.spaceNeed = 0.16 + stableTrait(this.index, 2) * 0.72;
  };

  Mote.prototype.assignRole = function (shard) {
    var maturity = Math.min(1, (shard.bond + 1500) / 6500);
    if (this.index < 6) this.role = roles.SENTINEL;
    else if (this.index % 8 === 0 && maturity > 0.20) this.role = roles.WEAVER;
    else if (this.index % 11 === 0 && maturity > 0.25) this.role = roles.HUNTER;
    else this.role = roles.COMMON;
  };

  Mote.prototype.update = function (dt, now, W, H, dpr, shard, mood, signals) {
    this.assignRole(shard);

    // Thought Mote persistence (12s cognitive echo)
    if (this.thoughtTimer > 0) {
      this.thoughtTimer--;
      this.charge = Math.max(this.charge, 0.72 + Math.sin(now * 0.008 + this.index) * 0.22);
    } else {
      this.charge *= 0.94;
    }

    // 10-Second Supernova Post-Explosion Exploration: Motes independently explore the canvas before reuniting!
    if (this.roamTimer > 0) {
      this.roamTimer--;
      this.roamHeading += (Math.sin(now * 0.002 + this.index * 1.7) * 0.055);
      var roamThrust = (0.14 + Math.sin(this.index) * 0.04) * dpr;
      this.vx += Math.cos(this.roamHeading) * roamThrust;
      this.vy += Math.sin(this.roamHeading) * roamThrust;

      // Soft wall bounce so exploring motes roam visibly across the whole canvas
      var pad = 28 * dpr;
      if (this.x < pad) { this.vx += 0.35 * dpr; this.roamHeading = 0; }
      if (this.x > W - pad) { this.vx -= 0.35 * dpr; this.roamHeading = Math.PI; }
      if (this.y < pad) { this.vy += 0.35 * dpr; this.roamHeading = Math.PI * 0.5; }
      if (this.y > H - pad) { this.vy -= 0.35 * dpr; this.roamHeading = -Math.PI * 0.5; }

      this.x += this.vx;
      this.y += this.vy;
      this.vx *= 0.965;
      this.vy *= 0.965;
      this.charge = Math.max(this.charge, 0.45 + Math.sin(now * 0.009 + this.index) * 0.25);

      if (Math.random() < 0.014) {
        spawnSeaSnow(this.x, this.y, this.vx * 0.15, this.vy * 0.15, 195 + (this.index % 60));
      }
      return;
    }

    // Check slow reunion chime when a wandering mote finds its way back to the Den!
    if (!this.reunited) {
      var rDx = torusDelta(this.x, den.x, W);
      var rDy = torusDelta(this.y, den.y, H);
      if (Math.hypot(rDx, rDy) < 78 * dpr) {
        this.reunited = true;
        this.charge = 1.0;
        if (global.FeyVoice && typeof global.FeyVoice.playReunionChime === 'function') {
          var prog = 1.0 - Math.min(1, den.reunionTimer / 640);
          global.FeyVoice.playReunionChime(prog, shard.unlocks.nightChoir);
        }
      }
    }

    var touch = signals.touch;
    var ear = signals.mic;
    var warmth = mood.thermalWarmth || 0;
    var selfModel = (global.FeyMemory && global.FeyMemory.selfModel) || null;
    var isInnerOrMantle = this.index < 95;
    var somaticCalmMult = isInnerOrMantle ? (1.0 - warmth * 0.60) : (1.0 - warmth * 0.25);

    // Syllable shimmer: Every spoken syllable lights up the motes slightly!
    if ((ear.syllablePulse || 0) > 0.15) {
      this.charge = Math.min(1, this.charge + ear.syllablePulse * 0.18);
    }

    var timeSinceTouch = now - touch.lastInteraction;
    var isIdle = timeSinceTouch > 1800 && !touch.down;

    var tx = den.x, ty = den.y;
    var forceMult = 1.0;

    // 1. SENTINELS
    if (this.role === roles.SENTINEL) {
      forceMult = 0.65;
      var sdx = torusDelta(this.x, den.x, W);
      var sdy = torusDelta(this.y, den.y, H);
      var sdist = Math.hypot(sdx, sdy) + 0.001;
      var want = (135 + Math.sin((now * 0.0014) + this.index) * 35) * dpr;
      var k = (sdist < want) ? -0.0011 : 0.0008;
      this.vx += (sdx / sdist) * k * sdist;
      this.vy += (sdy / sdist) * k * sdist;
      this.vx += (-sdy / sdist) * 0.08 * somaticCalmMult;
      this.vy += (sdx / sdist) * 0.08 * somaticCalmMult;
    }

    // 2. WEAVERS
    if (this.role === roles.WEAVER && threads.length) {
      var t = threads[threads.length - 1 - (this.index % Math.min(threads.length, 14))];
      tx = t.x;
      ty = t.y;
      forceMult = 0.95 + (t.heat * 0.45);
    }

    // 3. HUNTERS
    if (this.role === roles.HUNTER) {
      if (!isIdle && touch.down) {
        tx = touch.x;
        ty = touch.y;
        forceMult = 1.25;
      } else if (den.pauseTimer <= 0) {
        tx = den.waypointX;
        ty = den.waypointY;
        forceMult = 0.85;
      }
    }

    // 4. COHERENT SOLITON BODY, SYNAPTIC SIMMER & CYMATICS
    var dxDen = torusDelta(this.x, den.x, W);
    var dyDen = torusDelta(this.y, den.y, H);
    var distDen = Math.hypot(dxDen, dyDen) + 0.001;
    var angleDen = Math.atan2(dyDen, dxDen);

    if (this.role !== roles.SENTINEL) {
      // Entry 071-B: Vocal Cymatic Mandala — map sustained pitch interval (relative to A3=220Hz) to sacred geometry lobes!
      var lobeCount = shard.unlocks.echoBloom ? 3 : 2;
      if (ear.intent === 'humming' || (ear.voiceBand > 0.14 && ear.tonality > 0.42)) {
        var hz = ear.dominantHz || 220;
        if (hz < 260) lobeCount = 2;       // Root Unison: 2-lobed lemniscate (infinity loop)
        else if (hz < 312) lobeCount = 3;  // Perfect 4th: 3-lobed cloverleaf (triskelion)
        else if (hz < 350) lobeCount = 4;  // Perfect 5th: 4-lobed stable mandala
        else if (hz < 410) lobeCount = 5;  // Major 6th: 5-pointed star polygon
        else lobeCount = 6;                // Octave+: 6-lobed solar corona
      } else if (den.vibeAction === 'dance') {
        lobeCount = 5;
      } else if (den.vibeAction === 'affection') {
        lobeCount = 1;
      }

      var pitchK = 0.028 + (ear.pitchNorm || 0.5) * 0.035;
      var breathRate = den.vibeAction === 'calm' ? 0.0012 : 0.0022;
      var breath = Math.sin(now * breathRate + this.phaseOffset * 0.5) * (26 * dpr) * somaticCalmMult;

      // Synaptic Simmer, Somatic Orbit Tightness, Bifurcated Halo, Supernova Charge & Autonomic Reflex Postures
      var isLonely = selfModel && selfModel.socialHunger > 0.65 && den.pauseTimer > 0;
      var orbitMod = (selfModel && selfModel.orbitTightness) ? selfModel.orbitTightness : 1.0;
      var radiusScale = (den.vibeAction === 'beckon' ? 1.28 : (isLonely ? 1.15 : (1.0 - warmth * 0.15))) * orbitMod;

      // 10-Second Supernova Anticipation: tighten into a bright, compressed core under the fingertip!
      if (den.holdCharge > 0.15) {
        radiusScale *= (1.0 - den.holdCharge * 0.48);
        this.charge = Math.max(this.charge, den.holdCharge * 0.85);
      }

      // Entry 072-A (Reshaped): Bifurcated Halo — when touching AND speaking, core cradles finger while outer cilia bloom into a listening halo!
      if (touch.down && ear.on && (ear.voiceBand > 0.12 || ear.whisperBand > 0.12)) {
        radiusScale = this.index < 65 ? 0.82 : 1.46;
      } else if (den.vibeAction === 'pondering') {
        radiusScale = this.index >= 52 ? 0.72 : 0.84;
        this.charge = 0.38 + Math.sin(now * 0.028 + this.index * 0.55) * 0.28;
      } else if (den.vibeAction === 'hesitate' && den.vibeTimer > 95) {
        radiusScale = 0.80;
      } else if (den.reflexAction === 'sleepy-stretch' && den.reflexTimer > 0) {
        // Warm golden morning yawn stretch!
        var stretchArch = Math.sin((1 - den.reflexTimer / 92) * Math.PI);
        radiusScale *= (1.0 + stretchArch * 0.36);
      } else if (den.reflexAction === 'shake-off' && den.reflexTimer > 0) {
        // Playful "wet dog shake" ciliary flutter followed by tight re-centering
        radiusScale *= (den.reflexTimer > 42 ? 1.22 : 0.86);
      }

      // Entry 070-A (Best Part): Inquisitive Question Cup — flare top cilia into an open upward cup on rising questions!
      var questionCup = (ear.intent === 'question' && this.index >= 52)
        ? (Math.sin(angleDen) < 0 ? 18 * dpr : -6 * dpr)
        : 0;

      var cymaticShell = (this.cradleRadius * radiusScale * dpr) + breath + questionCup +
        Math.cos(lobeCount * angleDen - den.solitonPhase) * (14 * somaticCalmMult + den.solitonAmp * 40 + (den.vibeAction === 'dance' ? 28 : 0)) * dpr;

      var shellDiff = cymaticShell - distDen;
      // Entry 071-A: Non-Newtonian Shear stiffens springK by 3.5x during crystal lock, then thaws!
      var shearStiff = 1.0 + (den.shearLock || 0) * 3.2;
      var formDampen = 1.0 - (den.formStrength * 0.65);
      var springK = 0.0042 * shearStiff * formDampen * (0.7 + mood.calm * 0.5 + warmth * 0.4 + (den.vibeAction === 'pondering' ? 0.6 : 0) + (den.reflexAction === 'shake-off' && den.reflexTimer <= 42 ? 0.55 : 0));
      this.vx += (dxDen / distDen) * shellDiff * springK;
      this.vy += (dyDen / distDen) * shellDiff * springK;

      var swirlDir = (shard.unlocks.feral ? -1 : 1) * (this.index % 2 === 0 ? 1 : -1);
      if (den.vibeAction === 'dance') swirlDir = 1;
      else if (selfModel && selfModel.surprise > 0.45) swirlDir *= -1; // Cute curious head-tilt on unexpected pitch/volume jump!
      var playSpinBoost = (selfModel && selfModel.desire === 'play-spin') ? 0.045 : 0;
      var swirlSpeed = ((0.062 + den.solitonAmp * 0.12 + mood.mischief * 0.04 + playSpinBoost) * somaticCalmMult + (den.vibeAction === 'dance' ? 0.28 : 0)) * (1.0 - den.formStrength * 0.72);
      this.vx += Math.cos(angleDen + 1.5708 * swirlDir) * swirlSpeed;
      this.vy += Math.sin(angleDen + 1.5708 * swirlDir) * swirlSpeed;

      // Fluid Contextual Visual Form Pull (blends smoothly via den.formStrength — never rigid clipart!)
      if (den.formStrength > 0.04 && den.visualForm && den.visualForm !== 'none' && !touch.down) {
        var morphPt = getMorphTarget(this.index, den.visualForm, now, dpr);
        var mDx = torusDelta(morphPt.x, this.x, W);
        var mDy = torusDelta(morphPt.y, this.y, H);
        var morphPull = 0.014 * den.formStrength;
        this.vx += mDx * morphPull;
        this.vy += mDy * morphPull;
      }

      if (den.solitonAmp > 0.05) {
        var waveForce = Math.sin(distDen * pitchK - den.solitonPhase * 2.2) * den.solitonAmp * 0.45 * somaticCalmMult;
        this.vx += (dxDen / distDen) * waveForce + Math.cos(angleDen + 1.5708 * swirlDir) * waveForce * 0.30;
        this.vy += (dyDen / distDen) * waveForce + Math.sin(angleDen + 1.5708 * swirlDir) * waveForce * 0.30;
      }
    }

    // 5. COHESION TOWARD TARGET
    var dxT = torusDelta(tx, this.x, W);
    var dyT = torusDelta(ty, this.y, H);
    var cohStr = (mood.calm * 0.0024 + 0.0014) * forceMult;
    this.vx += dxT * cohStr;
    this.vy += dyT * cohStr;

    // 6. TOUCH: Ferrofluid Cradle Nuzzle vs Harmonic Strum
    if (touch.down) {
      var dxP = torusDelta(touch.x, this.x, W);
      var dyP = torusDelta(touch.y, this.y, H);
      var distP = Math.hypot(dxP, dyP) + 0.1;

      if (distP < 65 * dpr && !den.coyActive) {
        var perpX = -dyP / distP, perpY = dxP / distP;
        var circDir = (this.index % 2 === 0 ? 1 : -1);
        this.vx += perpX * circDir * 0.26 * somaticCalmMult;
        this.vy += perpY * circDir * 0.26 * somaticCalmMult;
        this.charge = Math.min(1, this.charge + 0.06);
      } else {
        var str = Math.max(0, 1 - (distP / (W * 0.75)));
        var push = harmonicForce(distP, now, mood.fear) * str * (shard.unlocks.feral ? 2.6 : 1.9) * somaticCalmMult;
        this.vx += (dxP / distP) * push;
        this.vy += (dyP / distP) * push;
      }
    }

    // 7. THE "SILK EDDY": Slipstream Projection & Tip Vortex Roll-up (Silent physics wake!)
    if (threads.length > 0) {
      var captureRad = 45 * dpr;
      var startIdx = Math.max(0, threads.length - 18);
      for (var tIdx = startIdx; tIdx < threads.length; tIdx++) {
        var seg = threads[tIdx];
        if (seg.speed < 0.8 || seg.heat <= 0.05) continue;

        var relX = this.x - seg.px;
        var relY = this.y - seg.py;
        var distToSeg = Math.hypot(relX, relY);

        if (distToSeg < captureRad) {
          var prox = 1.0 - (distToSeg / captureRad);
          var perpDist = relX * (-seg.uy) + relY * seg.ux;
          var normSpeed = Math.min(1.5, seg.speed / (18 * dpr));

          var slipAccel = seg.heat * normSpeed * prox * 0.34;
          this.vx += seg.ux * slipAccel;
          this.vy += seg.uy * slipAccel;

          var braidSpring = -perpDist * 0.012 * seg.heat * prox;
          this.vx += (-seg.uy) * braidSpring;
          this.vy += seg.ux * braidSpring;

          if (seg.isTip || tIdx >= threads.length - 2) {
            var curlDir = (this.index % 2 === 0 ? 1 : -1);
            var curlImpulse = seg.heat * normSpeed * prox * 0.42;
            this.vx += (-seg.uy * curlDir - seg.ux * 0.25) * curlImpulse;
            this.vy += (seg.ux * curlDir - seg.uy * 0.25) * curlImpulse;
          }

          this.charge = Math.min(1.0, this.charge + seg.heat * prox * 0.05);
        }
      }
    }

    // 8. COUPLE TO EXPANDING SOLITON RINGS
    for (var sIdx = 0; sIdx < solitons.length; sIdx++) {
      var sol = solitons[sIdx];
      var sDx = torusDelta(this.x, sol.x, W);
      var sDy = torusDelta(this.y, sol.y, H);
      var sDist = Math.hypot(sDx, sDy) + 0.1;
      var ringDelta = Math.abs(sDist - sol.radius);
      if (ringDelta < 36 * dpr) {
        var packet = (1 - ringDelta / (36 * dpr)) * sol.strength;
        var phasePush = Math.cos((sDist - sol.radius) * sol.k) * packet * 0.45;
        this.vx += (sDx / sDist) * phasePush;
        this.vy += (sDy / sDist) * phasePush;
        this.charge = Math.min(1, this.charge + packet * 0.14);
      }
    }

    // 9. ECHO BLOOM THREAD MAGNETISM
    if (ear.energy > 0.06 && shard.unlocks.echoBloom && threads.length) {
      var th = threads[Math.floor(threads.length * 0.5)];
      var dxB = torusDelta(th.x, this.x, W);
      var dyB = torusDelta(th.y, this.y, H);
      var distB = Math.hypot(dxB, dyB) + 0.001;
      this.vx += (dxB / distB) * 0.0035 * ear.energy;
      this.vy += (dyB / distB) * 0.0035 * ear.energy;
    }

    // 10. ENTRY 070-B: GOSSAMER LASSO ELASTIC CONTAINMENT
    if (gossamerTrap.active && gossamerTrap.containsDen) {
      var gDx = this.x - gossamerTrap.cx;
      var gDy = this.y - gossamerTrap.cy;
      var gDist = Math.hypot(gDx, gDy) || 1;
      if (gDist > gossamerTrap.radius * 0.90) {
        var pushIn = (gDist - gossamerTrap.radius * 0.90) * 0.065;
        this.vx -= (gDx / gDist) * pushIn;
        this.vy -= (gDy / gDist) * pushIn;
        this.charge = Math.min(1, this.charge + 0.08);
      }
    }

    // 11. REAL-MONITOR WINDOW SLOSH (feel Chrome dragging/shaking across your desktop!)
    if (global.FeyPortal && global.FeyPortal.state) {
      var slX = global.FeyPortal.state.sloshX || 0;
      var slY = global.FeyPortal.state.sloshY || 0;
      if (Math.abs(slX) > 0.05 || Math.abs(slY) > 0.05) {
        this.vx += slX * 0.28 * dpr;
        this.vy += slY * 0.28 * dpr;
      }
    }

    // Integrate & Dampen
    this.x += this.vx;
    this.y += this.vy;
    var dampMod = (selfModel && selfModel.dampingMod) ? selfModel.dampingMod : 1.0;
    var shearDamp = (den.shearLock || 0) > 0.2 ? (1.0 - den.shearLock * 0.22) : 1.0;
    var warmFriction = Math.min(0.968, (this.friction - (isInnerOrMantle ? warmth * 0.035 : 0)) * (0.94 + dampMod * 0.06) * shearDamp);
    this.vx *= warmFriction;
    this.vy *= warmFriction;

    var speed = Math.hypot(this.vx, this.vy);

    // Entry 071-C: Shed Bioluminescent Sea-Snow phosphor specks on fast cilia movement!
    if (this.index >= 70 && speed > 2.5 * dpr && Math.random() < 0.035) {
      spawnSeaSnow(this.x, this.y, this.vx * 0.2, this.vy * 0.2, 185);
    }

    if (speed > (shard.unlocks.nightChoir ? 4.3 : 5.2) && global.FeyVoice) {
      var noteIdx = Math.floor((1 - (this.y / H)) * 8);
      global.FeyVoice.playTone(Math.max(0, noteIdx), speed / 10, mood, shard.unlocks.nightChoir);
    }

    if (this.x < 0) this.x += W;
    if (this.x > W) this.x -= W;
    if (this.y < 0) this.y += H;
    if (this.y > H) this.y -= H;
  };

  Mote.prototype.draw = function (ctx, now, W, H, dpr, shard, mood, signals) {
    var maturity = Math.min(1, shard.bond / 6500);
    var fear = mood.fear;
    var ear = signals.mic;
    var warmth = mood.thermalWarmth || 0;

    var ambientShimmer = Math.max(ear.energy, ear.voiceBand, ear.whisperBand) * 0.25;
    var intentionalGlow = Math.max(this.charge * 0.75, (ear.selfResonance || 0) * 0.85, den.vibeTimer > 0 ? 0.65 : 0);
    var acousticGlow = Math.min(1, Math.max(ambientShimmer, intentionalGlow));

    var h = this.baseHue - (fear * 55) + den.vibeHueOffset;
    var s = 86;
    var l = 50 + (acousticGlow * 42);

    // Dim slightly during Stern Whisper hesitation
    if (den.vibeAction === 'hesitate' && den.vibeTimer > 95) {
      l *= 0.72;
    }

    var fav = shard.imprint.favoriteHue;
    h += (fav - h) * (0.015 + maturity * 0.02);

    if (this.role === roles.SENTINEL) { h += 28; l += 10; }
    if (this.role === roles.WEAVER)   { h -= 22; l += 6; }
    if (this.role === roles.HUNTER)   { h += 55; l += 4; }

    if (ear.intent === 'humming') {
      h += 42 * ear.tonality;
      l += 10;
    } else if (ear.whisperBand > 0.18) {
      h += 25 * ear.whisperBand;
    }

    if (shard.unlocks.feral || den.vibeAction === 'dance') {
      h += 75 * Math.sin(now * 0.002 + this.index);
    }

    // Thought Mote Override: Adopt exact hueShift color & glowing halo for 12 seconds!
    if (this.thoughtTimer > 0) {
      h = (shard.imprint.favoriteHue + this.thoughtHueOffset + 360) % 360;
      s = 98;
      l = Math.max(l, 74);
    }

    // Somatic Calming Color Shift toward deep hearth-gold (#ff793f -> 18 deg)
    var effectiveWarmth = Math.max(warmth, (hearthGhost.active && Math.hypot(hearthGhost.x - den.x, hearthGhost.y - den.y) < 58 * dpr) ? hearthGhost.warmth * 0.75 : 0);
    if (effectiveWarmth > 0.01 && this.index < 95 && this.thoughtTimer <= 0) {
      var warmWeight = this.index < 30 ? effectiveWarmth : effectiveWarmth * 0.78;
      h = lerpHue(h, 18, warmWeight);
      s = s + (100 - s) * warmWeight;
      l = l + (62 - l) * warmWeight * 0.75;
    }

    var shiverJitterX = 0, shiverJitterY = 0;
    if (den.holdCharge > 0.25) {
      // Incandescent Supernova Anticipation tremor & white-gold starlight core!
      var chargeTremor = Math.pow(den.holdCharge, 2) * 3.4 * dpr;
      shiverJitterX = Math.sin(now * 0.14 + this.index * 2.3) * chargeTremor;
      shiverJitterY = Math.cos(now * 0.14 + this.index * 2.3) * chargeTremor;
      h = lerpHue(h, 46, den.holdCharge * 0.85);
      l = Math.min(98, l + den.holdCharge * 38);
    } else if (den.shiverTimer > 0 && this.index >= 52) {
      var shivPhase = Math.sin(now * 0.08 + this.index * 1.7) * (den.shiverTimer / 32);
      shiverJitterX = shivPhase * 2.2 * dpr;
      shiverJitterY = Math.cos(now * 0.08 + this.index * 1.7) * (den.shiverTimer / 32) * 2.2 * dpr;
      l = Math.min(96, l + 18 * (den.shiverTimer / 32));
    } else if (den.reflexAction === 'shake-off' && den.reflexTimer > 28) {
      var shakeEnv = (den.reflexTimer - 28) / 48;
      shiverJitterX = Math.sin(now * 0.11 + this.index * 2.1) * shakeEnv * 3.1 * dpr;
      shiverJitterY = Math.cos(now * 0.11 + this.index * 2.1) * shakeEnv * 3.1 * dpr;
      l = Math.min(95, l + 16 * shakeEnv);
    } else if (den.reflexAction === 'sleepy-stretch' && den.reflexTimer > 0) {
      var stretchWarm = Math.sin((1 - den.reflexTimer / 92) * Math.PI) * 0.65;
      h = lerpHue(h, 38, stretchWarm);
      l = Math.min(92, l + 12 * stretchWarm);
    }

    var portalAlpha = (global.FeyPortal && typeof global.FeyPortal.getFadeAlpha === 'function') ? global.FeyPortal.getFadeAlpha() : 1.0;
    var beckonZoom = den.vibeAction === 'beckon' ? 1.22 : (1.0 + effectiveWarmth * 0.12 + (this.thoughtTimer > 0 ? 0.25 : 0));
    var alpha = Math.min(1, 0.58 + (maturity * 0.18) + (this.role === roles.SENTINEL ? 0.14 : 0) + (acousticGlow * 0.22) + (effectiveWarmth * 0.15)) * portalAlpha;
    var radius = this.size * dpr * beckonZoom * (1 + maturity * 0.18 + acousticGlow * 0.28);

    ctx.fillStyle = 'hsla(' + h + ', ' + s + '%, ' + Math.min(94, l) + '%, ' + alpha + ')';
    ctx.beginPath();
    ctx.arc(this.x + shiverJitterX, this.y + shiverJitterY, radius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle cognitive halo ring around active Thought Motes
    if (this.thoughtTimer > 0) {
      var haloAlpha = Math.min(0.45, (this.thoughtTimer / 720) * 0.45);
      ctx.strokeStyle = 'hsla(' + h + ', 100%, 82%, ' + haloAlpha + ')';
      ctx.lineWidth = 1.1 * dpr;
      ctx.beginPath();
      ctx.arc(this.x, this.y, radius * 2.1, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.role === roles.WEAVER && threads.length) {
      var t = threads[threads.length - 1];
      var dx = torusDelta(t.x, this.x, W);
      var dy = torusDelta(t.y, this.y, H);
      var d = Math.hypot(dx, dy);
      if (d < 185 * dpr) {
        ctx.strokeStyle = 'hsla(' + (h + 20) + ', 90%, 72%, ' + (0.09 + (t.heat * 0.12)) + ')';
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x + dx * 0.38, this.y + dy * 0.38);
        ctx.stroke();
      }
    }
  };

  /* ---------------- Mote Relationships & Neighbor Coupling ---------------- */
  function applyRelationalInfluence(W, H, dpr, dt, mood, shard) {
    var len = motes.length;
    var range = 180 * dpr;
    var learn = false;
    relationshipLearnClock += dt || 16;
    if (relationshipLearnClock >= 450) {
      relationshipLearnClock %= 450;
      learn = true;
    }

    relationshipCrowding.length = len;
    relationshipForceX.length = len;
    relationshipForceY.length = len;
    relationshipForceWeight.length = len;
    for (var i = 0; i < len; i++) {
      relationshipCrowding[i] = 0;
      relationshipForceX[i] = 0;
      relationshipForceY[i] = 0;
      relationshipForceWeight[i] = 0;
    }

    // First feel the local density. Each mote's comfortable distance can grow
    // when the space around it fills, without a crowding threshold or switch.
    for (var a = 0; a < len; a++) {
      var m1 = motes[a];
      for (var b = a + 1; b < len; b++) {
        var m2 = motes[b];
        var dx = torusDelta(m2.x, m1.x, W);
        var dy = torusDelta(m2.y, m1.y, H);
        var dist = Math.hypot(dx, dy);
        if (dist <= 0.001 || dist >= range) continue;
        var salience = 1 / (1 + Math.pow(dist / (82 * dpr), 2));
        relationshipCrowding[a] += salience;
        relationshipCrowding[b] += salience;
      }
    }

    for (var p = 0; p < len; p++) {
      var mote = motes[p];
      var crowdPressure = clamp01((relationshipCrowding[p] - 1.1) / 4.5);
      mote.socialCrowding = crowdPressure;
    }

    // Each direction of a relationship is stored separately: one mote may
    // welcome closeness while the other still wants a little room.
    for (var i2 = 0; i2 < len; i2++) {
      var left = motes[i2];
      for (var j = i2 + 1; j < len; j++) {
        var right = motes[j];
        var dx2 = torusDelta(right.x, left.x, W);
        var dy2 = torusDelta(right.y, left.y, H);
        var dist2 = Math.hypot(dx2, dy2);
        if (dist2 <= 0.001 || dist2 >= range) continue;

        var nx = dx2 / dist2;
        var ny = dy2 / dist2;
        var notice = 1 / (1 + Math.pow(dist2 / (82 * dpr), 2));
        var relationLR = global.FeyMemory && global.FeyMemory.getMoteRelation
          ? global.FeyMemory.getMoteRelation(left.index, right.index)
          : { familiarity: 0, affinity: 0 };
        var relationRL = global.FeyMemory && global.FeyMemory.getMoteRelation
          ? global.FeyMemory.getMoteRelation(right.index, left.index)
          : { familiarity: 0, affinity: 0 };

        var comfortL = (58 + left.spaceNeed * 38 - left.socialCuriosity * 14 - relationLR.familiarity * 18 - relationLR.affinity * 14 + mood.fear * 18 - mood.calm * 11 + left.socialCrowding * 22) * dpr;
        var comfortR = (58 + right.spaceNeed * 38 - right.socialCuriosity * 14 - relationRL.familiarity * 18 - relationRL.affinity * 14 + mood.fear * 18 - mood.calm * 11 + right.socialCrowding * 22) * dpr;
        comfortL = Math.max(28 * dpr, Math.min(150 * dpr, comfortL));
        comfortR = Math.max(28 * dpr, Math.min(150 * dpr, comfortR));

        var errorL = Math.max(-1, Math.min(1, (dist2 - comfortL) / (58 * dpr)));
        var errorR = Math.max(-1, Math.min(1, (dist2 - comfortR) / (58 * dpr)));
        var crowdDampenL = 1 / (1 + relationshipCrowding[i2] * 0.11);
        var crowdDampenR = 1 / (1 + relationshipCrowding[j] * 0.11);
        var forceL = errorL * notice * (0.018 + left.socialCuriosity * 0.018 + relationLR.familiarity * 0.012) * crowdDampenL;
        var forceR = errorR * notice * (0.018 + right.socialCuriosity * 0.018 + relationRL.familiarity * 0.012) * crowdDampenR;

        relationshipForceX[i2] += nx * forceL;
        relationshipForceY[i2] += ny * forceL;
        relationshipForceX[j] -= nx * forceR;
        relationshipForceY[j] -= ny * forceR;
        relationshipForceWeight[i2] += notice;
        relationshipForceWeight[j] += notice;

        if (learn && global.FeyMemory && global.FeyMemory.recordMoteEncounter) {
          var paceDifference = Math.hypot(left.vx - right.vx, left.vy - right.vy);
          var paceFit = Math.exp(-paceDifference / (2.2 * dpr));
          var fitL = clamp01(1 - Math.abs(dist2 - comfortL) / (92 * dpr));
          var fitR = clamp01(1 - Math.abs(dist2 - comfortR) / (92 * dpr));
          global.FeyMemory.recordMoteEncounter(left.index, right.index, notice, fitL * 0.65 + paceFit * 0.35);
          global.FeyMemory.recordMoteEncounter(right.index, left.index, notice, fitR * 0.65 + paceFit * 0.35);
        }
      }
    }

    for (var k = 0; k < len; k++) {
      var weight = Math.max(1, relationshipForceWeight[k]);
      motes[k].vx += relationshipForceX[k] / weight;
      motes[k].vy += relationshipForceY[k] / weight;
    }
  }

  /* ---------------- Viscous Coherence & Neighbor Coupling ---------------- */
  function applySolitonCoherence(W, H, dpr) {
    var len = motes.length;
    var minSep = 14 * dpr;
    var viscDist = 36 * dpr;

    for (var a = 0; a < len; a++) {
      var m1 = motes[a];
      for (var b = a + 1; b < len; b += 3) {
        var m2 = motes[b];
        var dx = torusDelta(m2.x, m1.x, W);
        var dy = torusDelta(m2.y, m1.y, H);
        var dist = Math.hypot(dx, dy);

        if (dist > 0 && dist < minSep) {
          var repulse = Math.min(0.22, (minSep - dist) * 0.016);
          m1.vx -= (dx / dist) * repulse;
          m1.vy -= (dy / dist) * repulse;
          m2.vx += (dx / dist) * repulse;
          m2.vy += (dy / dist) * repulse;
        } else if (dist < viscDist) {
          var avgVx = (m1.vx + m2.vx) * 0.5;
          var avgVy = (m1.vy + m2.vy) * 0.5;
          m1.vx += (avgVx - m1.vx) * 0.022;
          m1.vy += (avgVy - m1.vy) * 0.022;
          m2.vx += (avgVx - m2.vx) * 0.022;
          m2.vy += (avgVy - m2.vy) * 0.022;
        } else if ((m1.roamTimer > 0 || m2.roamTimer > 0) && dist < 105 * dpr) {
          // Post-Supernova Slow Reunion: wandering motes recognize siblings and pair into glowing mini-clusters!
          var pairPull = 0.00055;
          m1.vx += dx * pairPull;
          m1.vy += dy * pairPull;
          m2.vx -= dx * pairPull;
          m2.vy -= dy * pairPull;
        }
      }
    }
  }

  /* ---------------- Drawing: Background, Hearth Ghost, Sea-Snow, Solitons & Threads ---------------- */
  function drawBackground(ctx, W, H, mood) {
    ctx.fillStyle = 'rgba(1, 2, 10, ' + (0.13 + mood.fear * 0.20) + ')';
    ctx.fillRect(0, 0, W, H);
  }

  function drawSolitonField(ctx, now, dpr, shard, mood) {
    var warmth = (mood && mood.thermalWarmth) || 0;
    var baseHue = lerpHue(shard.imprint.favoriteHue + den.vibeHueOffset, 18, warmth * 0.75);

    // Entry 070-C: Render the breathing golden-amber Thermal Hearth Ghost on the glass!
    if (hearthGhost.active && hearthGhost.warmth > 0.04) {
      var breathR = (68 + Math.sin(now * 0.003) * 9) * dpr;
      var grad = ctx.createRadialGradient(hearthGhost.x, hearthGhost.y, 4 * dpr, hearthGhost.x, hearthGhost.y, breathR);
      var gAlpha = Math.min(0.22, hearthGhost.warmth * 0.22);
      grad.addColorStop(0, 'hsla(24, 100%, 62%, ' + gAlpha + ')');
      grad.addColorStop(0.55, 'hsla(18, 95%, 52%, ' + (gAlpha * 0.45) + ')');
      grad.addColorStop(1, 'hsla(14, 90%, 40%, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hearthGhost.x, hearthGhost.y, breathR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Entry 071-C: Render settling Bioluminescent Sea-Snow phosphor specks (cyan #00d2d3 -> oceanic indigo #3742fa)
    for (var p = 0; p < seaSnow.length; p++) {
      var sp = seaSnow[p];
      var snowHue = lerpHue(sp.hue, 235, 1.0 - sp.life);
      ctx.fillStyle = 'hsla(' + snowHue + ', 92%, 68%, ' + (sp.life * 0.65) + ')';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, (0.85 + sp.life * 0.65) * dpr, 0, Math.PI * 2);
      ctx.fill();
    }

    for (var i = 0; i < solitons.length; i++) {
      var s = solitons[i];
      ctx.strokeStyle = 'hsla(' + (baseHue + s.hueOffset) + ', 92%, 70%, ' + (s.strength * 0.24) + ')';
      ctx.lineWidth = (1.2 + s.strength * 1.4) * dpr;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    var portalAlpha = (global.FeyPortal && typeof global.FeyPortal.getFadeAlpha === 'function') ? global.FeyPortal.getFadeAlpha() : 1.0;
    ctx.lineWidth = 0.85 * dpr;
    for (var j = 0; j < motes.length; j += 4) {
      var m = motes[j];
      var n = motes[(j + 4) % motes.length];
      var dx = m.x - n.x;
      var dy = m.y - n.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 62 * dpr) {
        var alpha = (1 - dist / (62 * dpr)) * (0.10 + den.solitonAmp * 0.18 + warmth * 0.14 + (den.shearLock || 0) * 0.35) * portalAlpha;
        ctx.strokeStyle = 'hsla(' + (baseHue + 15) + ', 85%, 68%, ' + alpha + ')';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();
      }
    }
  }

  function drawThreads(ctx, now, dpr, shard, mood) {
    if (!threads.length) return;

    for (var i = 0; i < threads.length; i++) {
      var seg = threads[i];
      if (Math.hypot(seg.x - seg.px, seg.y - seg.py) > 260 * dpr) continue;
      var alpha = seg.heat * (seg.welded ? 0.62 : (0.26 + mood.calm * 0.18));
      if (alpha <= 0.01) continue;

      ctx.lineWidth = (seg.welded ? 2.1 : 1.35) * dpr;
      // Entry 070-B: Welded Gossamer Lasso segments glow brilliant violet (#a29bfe -> ~250 deg)
      var hue = seg.welded
        ? (252 + Math.sin(now * 0.008 + i) * 12)
        : (shard.imprint.favoriteHue + den.vibeHueOffset + (i * 2) + Math.sin(now * 0.001 + i) * 8);
      ctx.strokeStyle = 'hsla(' + hue + ', 92%, ' + (seg.welded ? 76 : 70) + '%, ' + alpha + ')';
      ctx.beginPath();
      ctx.moveTo(seg.px, seg.py);
      ctx.lineTo(seg.x, seg.y);
      ctx.stroke();
    }
  }

  function spawnMotes(W, H, n) {
    var count = n || MAX_MOTES;
    motes.length = 0;
    // Entry 070-C: Awaken at remembered Thermal Hearth homeBase if nested across sessions!
    var hb = (global.FeyMemory && global.FeyMemory.shard && global.FeyMemory.shard.imprint.homeBase) || null;
    var startX = (hb && hb.visits > 0) ? W * hb.x : W * 0.5;
    var startY = (hb && hb.visits > 0) ? H * hb.y : H * 0.5;
    den.x = startX;
    den.y = startY;
    den.vx = 0;
    den.vy = 0;
    den.waypointX = startX;
    den.waypointY = startY;
    den.pauseTimer = 100;
    den.autonomousMotifTimer = 18000 + Math.random() * 24000;
    for (var i = 0; i < count; i++) {
      var m = new Mote(i, W, H);
      var ang = Math.random() * Math.PI * 2;
      var rad = Math.random() * 68;
      m.x = startX + Math.cos(ang) * rad;
      m.y = startY + Math.sin(ang) * rad;
      motes.push(m);
    }
  }

  function step(ctx, dt, now, W, H, dpr, shard, mood, signals) {
    updateThreads(now, mood);
    updateSolitons();
    updateSeaSnow(W, H, dpr);
    updateDen(now, W, H, dpr, shard, mood, signals);
    updateAutonomousMotif(dt, mood, signals, dpr);
    applyRelationalInfluence(W, H, dpr, dt, mood, shard);
    applySolitonCoherence(W, H, dpr);

    var ear = signals.mic;
    if (ear.on && global.FeyVoice) {
      if (ear.intent === 'humming' && global.FeyVoice.getHumFrames() > 18) {
        global.FeyVoice.playHarmonyWithUser(ear.dominantHz, shard.unlocks.nightChoir);
      }

      if (ear.level > 0.78) {
        mood.fear = Math.min(1, mood.fear + 0.08);
        emitSoliton(den.x, den.y, 0.85, 0.08, -45);
      } else if (ear.voiceBand > 0.12 || ear.whisperBand > 0.14) {
        den.speechFrames++;
        den.silenceFrames = 0;
        if (ear.intent === 'question' || ear.intent === 'soothe' || ear.intent === 'playful') {
          den.lastSpokenIntent = ear.intent;
        }
      } else if (den.speechFrames >= 8) {
        den.silenceFrames++;
        if (den.silenceFrames === 7 && den.vibeTimer <= 0) {
          // Continuous Vocal Mirroring: Sing back the user's own melodic phrase contour!
          var echoed = false;
          if (typeof global.FeyVoice.echoPhraseContour === 'function') {
            echoed = global.FeyVoice.echoPhraseContour(den.lastSpokenIntent, mood, shard.unlocks.nightChoir);
          }
          if (!echoed) {
            if (den.lastSpokenIntent === 'question' || den.lastSpokenIntent === 'soothe') {
              global.FeyVoice.playExpressiveBurst(den.lastSpokenIntent, mood, shard.unlocks.nightChoir);
            } else if (den.speechFrames > 14) {
              global.FeyVoice.playExpressiveBurst('ack', mood, shard.unlocks.nightChoir);
            }
          }
          emitSoliton(den.x, den.y, 0.58, 0.048, den.lastSpokenIntent === 'question' ? 28 : 16);
          den.speechFrames = 0;
          den.silenceFrames = 0;
          den.lastSpokenIntent = 'speaking';
        }
      } else {
        den.speechFrames = 0;
      }
    }

    drawBackground(ctx, W, H, mood);
    drawSolitonField(ctx, now, dpr, shard, mood);
    drawThreads(ctx, now, dpr, shard, mood);

    for (var i = 0; i < motes.length; i++) {
      motes[i].update(dt, now, W, H, dpr, shard, mood, signals);
      motes[i].draw(ctx, now, W, H, dpr, shard, mood, signals);
    }
  }

  global.FeySwarm = {
    MAX_MOTES: MAX_MOTES,
    roles: roles,
    motes: motes,
    threads: threads,
    solitons: solitons,
    den: den,
    addThread: addThread,
    noteActivity: noteActivity,
    emitSoliton: emitSoliton,
    spawnThoughtMotes: spawnThoughtMotes,
    tryRecallThought: tryRecallThought,
    tryBreakGossamerTrap: tryBreakGossamerTrap,
    setVisualForm: setVisualForm,
    triggerVibeAction: triggerVibeAction,
    spawnMotes: spawnMotes,
    step: step
  };
})(window);

