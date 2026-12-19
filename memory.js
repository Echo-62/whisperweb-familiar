// ==========================================
// MEMORY.JS — Persistent Shard, Homeostatic Self-Model, Mood & Thought Echoes
// ==========================================
(function (global) {
  var MEMORY_KEY = 'Feyling_Shard_v2';
  var isResetting = false;
  var keyBuffer = '';
  var KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  var konamiIdx = 0;

  var shard = {
    bond: 0,
    moteRelations: { version: 1, pairs: {} },
    imprint: {
      curiosityRadius: 0.65,
      favoriteHue: 200,
      homeBase: { x: 0.5, y: 0.5, visits: 0 },
      lastWords: [],
      recentUtterances: [],
      recentThoughts: []
    },
    unlocks: {
      nightChoir: false,
      echoBloom: false,
      feral: false
    },
    mood: {
      curiosity: 0.5,
      fear: 0.15,
      mischief: 0.3,
      calm: 0.8
    }
  };

  function loadShard() {
    try {
      var saved = localStorage.getItem(MEMORY_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        if (typeof parsed.bond === 'number') shard.bond = parsed.bond;
        if (parsed.imprint) Object.assign(shard.imprint, parsed.imprint);
        if (!Array.isArray(shard.imprint.lastWords)) shard.imprint.lastWords = [];
        if (!Array.isArray(shard.imprint.recentUtterances)) shard.imprint.recentUtterances = [];
        if (!Array.isArray(shard.imprint.recentThoughts)) shard.imprint.recentThoughts = [];
        if (parsed.unlocks) Object.assign(shard.unlocks, parsed.unlocks);
        if (parsed.mood) Object.assign(shard.mood, parsed.mood);
        if (parsed.moteRelations && parsed.moteRelations.pairs && typeof parsed.moteRelations.pairs === 'object') {
          shard.moteRelations = parsed.moteRelations;
          shard.moteRelations.version = 1;
        }
      }
    } catch (e) {}
  }

  loadShard();

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function getMoteRelation(fromIndex, toIndex) {
    var low = Math.min(fromIndex, toIndex);
    var high = Math.max(fromIndex, toIndex);
    var key = low + ':' + high;
    var pairs = shard.moteRelations.pairs;
    var pair = pairs[key];
    if (!pair) {
      pair = pairs[key] = {
        lowToHigh: { familiarity: 0, affinity: 0 },
        highToLow: { familiarity: 0, affinity: 0 },
        lastSeen: Date.now()
      };
    }
    var relation = fromIndex === low ? pair.lowToHigh : pair.highToLow;
    if (!relation || typeof relation !== 'object') {
      relation = fromIndex === low
        ? (pair.lowToHigh = { familiarity: 0, affinity: 0 })
        : (pair.highToLow = { familiarity: 0, affinity: 0 });
    }
    if (typeof relation.familiarity !== 'number') relation.familiarity = 0;
    if (typeof relation.affinity !== 'number') relation.affinity = 0;
    return relation;
  }

  function recordMoteEncounter(fromIndex, toIndex, exposure, quality) {
    if (fromIndex === toIndex) return;
    var relation = getMoteRelation(fromIndex, toIndex);
    var amount = Math.max(0, Math.min(1, exposure || 0));
    var encounterQuality = Math.max(0, Math.min(1, quality || 0));
    relation.familiarity = clamp01(relation.familiarity + (1 - relation.familiarity) * amount * 0.008);
    relation.affinity = Math.max(-1, Math.min(1, relation.affinity + (encounterQuality - 0.5) * amount * 0.012));

    var low = Math.min(fromIndex, toIndex);
    var high = Math.max(fromIndex, toIndex);
    shard.moteRelations.pairs[low + ':' + high].lastSeen = Date.now();
  }

  // The Creature's Internal Self-Model & Proprioceptive Active Inference Engine
  var selfModel = {
    socialHunger: 0.45,   // 0 = deeply content, 1 = longing for voice/touch (peers closer to glass)
    playEnergy: 0.70,     // 0 = sleepy/dreamy, 1 = bouncy/ready to zoom & dance
    resonanceSync: 0.0,   // 0..1 how attuned/locked-in it currently feels to your voice or touch
    surprise: 0.0,        // 0..1 novelty / prediction error (triggers curious head-tilt, startled hop, & sparkles)
    expectedPitch: 0.5,   // internal rolling expectation of your vocal pitch
    expectedEnergy: 0.1,  // internal rolling expectation of room/voice energy
    stateSummary: 'Curious',

    // Proprioceptive Somatic State (sampled every 500ms from actual particle geometry)
    somatic: {
      dispersion: 0.25,     // 0.0 = tight singularity/crystal, 1.0 = scattered/stretched across screen
      vorticity: 0.10,      // 0.0 = linear/still, 1.0 = high-spin vortex around centroid
      kineticStress: 0.12,  // 0.0 = relaxed in shell, 1.0 = fighting against home anchors
      expectedDispersion: 0.25,
      expectedVorticity: 0.10,
      expectedStress: 0.12,
      posture: 'poised',    // 'cozy-doze' | 'crystallized' | 'dizzy-vortex' | 'stretched' | 'restless' | 'poised'
      cozyTicks: 0,         // how many 500ms ticks spent in peaceful high coherence
      dizzyTicks: 0,        // how many 500ms ticks spent in high vorticity / kinetic stress
      shakeCooldown: 0      // cooldown ticks between autonomic shake-offs
    },
    somaticHistory: [],     // rolling 10-sample buffer (5 seconds) of { dispersion, vorticity, kineticStress }

    // Autonomous Subconscious Desire & Physics Modifiers (shifted by proprioception & LM Studio dreams)
    desire: 'investigate',  // 'crystallize' | 'investigate' | 'play-spin' | 'daydream'
    dampingMod: 1.0,        // 0.85..1.12 multiplier on mote damping
    orbitTightness: 1.0,    // 0.78..1.25 multiplier on cymatic shell radius
    pendingReflex: ''       // 'sleepy-stretch' | 'startled-hop' | 'shake-off' | ''
  };

  // Called every 500ms by swarm.js with measured particle geometry
  function ingestProprioception(measured, signals) {
    if (!measured) return;
    var som = selfModel.somatic;
    var hist = selfModel.somaticHistory;

    // 1. Linear extrapolation from rolling 10-sample buffer to predict what body state SHOULD be
    if (hist.length >= 2) {
      var prev = hist[hist.length - 1];
      var older = hist[Math.max(0, hist.length - 3)];
      var slopeD = (prev.dispersion - older.dispersion) * 0.5;
      var slopeV = (prev.vorticity - older.vorticity) * 0.5;
      var slopeS = (prev.kineticStress - older.kineticStress) * 0.5;
      som.expectedDispersion = clamp01(prev.dispersion + slopeD);
      som.expectedVorticity = clamp01(prev.vorticity + slopeV);
      som.expectedStress = clamp01(prev.kineticStress + slopeS);

      // Somatic prediction error: how much did our own body geometry deviate from trajectory?
      var bodyErr = Math.abs(measured.dispersion - som.expectedDispersion) * 0.8 +
                    Math.abs(measured.vorticity - som.expectedVorticity) * 0.9 +
                    Math.abs(measured.kineticStress - som.expectedStress) * 0.9;
      if (bodyErr > 0.22) {
        selfModel.surprise = clamp01(selfModel.surprise + bodyErr * 0.45);
      }
    }

    som.dispersion = measured.dispersion;
    som.vorticity = measured.vorticity;
    som.kineticStress = measured.kineticStress;

    hist.push({
      dispersion: som.dispersion,
      vorticity: som.vorticity,
      kineticStress: som.kineticStress
    });
    if (hist.length > 10) hist.shift();

    if (som.shakeCooldown > 0) som.shakeCooldown--;

    var isInteracting = (signals && signals.touch && signals.touch.down) ||
                        (signals && signals.mic && signals.mic.on && (signals.mic.voiceBand > 0.12 || signals.mic.whisperBand > 0.12));

    // 2. Track Cozy Coherence vs. Dizzy/Stressed overload
    if (som.dispersion < 0.30 && som.kineticStress < 0.24 && !isInteracting) {
      som.cozyTicks = Math.min(40, som.cozyTicks + 1);
    } else if (!isInteracting && som.dispersion < 0.36) {
      som.cozyTicks = Math.max(0, som.cozyTicks - 1);
    }

    if (som.vorticity > 0.44 || som.kineticStress > 0.48) {
      som.dizzyTicks++;
      // Autonomic "Wet Dog Shake-Off": shed excess spin/stress joyfully on its own!
      if (som.dizzyTicks >= 5 && som.shakeCooldown <= 0 && !selfModel.pendingReflex) {
        selfModel.pendingReflex = 'shake-off';
        som.dizzyTicks = 0;
        som.shakeCooldown = 18; // ~9 seconds cooldown
      }
    } else {
      som.dizzyTicks = Math.max(0, som.dizzyTicks - 1);
    }

    // 3. Classify Somatic Posture
    if (som.vorticity > 0.42) {
      som.posture = 'dizzy-vortex';
    } else if (som.dispersion > 0.56) {
      som.posture = 'stretched';
    } else if (som.kineticStress > 0.45) {
      som.posture = 'restless';
    } else if (som.cozyTicks >= 6) {
      som.posture = 'cozy-doze';
    } else if (selfModel.desire === 'crystallize' && som.dispersion < 0.32) {
      som.posture = 'crystallized';
    } else {
      som.posture = 'poised';
    }
  }

  // Apply autonomous dream / desire mutation from Subconscious Tick (LM Studio or local dream)
  function applyDreamMutation(mutation) {
    if (!mutation) return;
    var validDesires = ['crystallize', 'investigate', 'play-spin', 'daydream'];
    if (mutation.desire && validDesires.indexOf(mutation.desire) !== -1) {
      selfModel.desire = mutation.desire;
    }
    if (typeof mutation.dampingMod === 'number') {
      selfModel.dampingMod = Math.max(0.88, Math.min(1.08, mutation.dampingMod));
    }
    if (typeof mutation.orbitTightness === 'number') {
      selfModel.orbitTightness = Math.max(0.76, Math.min(1.26, mutation.orbitTightness));
    }
  }

  var mood = {
    curiosity: shard.mood.curiosity,
    fear: shard.mood.fear,
    mischief: shard.mood.mischief,
    calm: shard.mood.calm,
    thermalWarmth: 0.0,
    shiverReady: false,

    applyDelta: function (delta, hueShift) {
      if (!delta) return;
      if (delta.curiosity) this.curiosity = clamp01(this.curiosity + delta.curiosity);
      if (delta.fear)      this.fear      = clamp01(this.fear + delta.fear);
      if (delta.mischief)  this.mischief  = clamp01(this.mischief + delta.mischief);
      if (delta.calm)      this.calm      = clamp01(this.calm + delta.calm);
      if (hueShift) {
        shard.imprint.favoriteHue = (shard.imprint.favoriteHue + hueShift * 0.25 + 360) % 360;
      }
      // Words and attention satisfy social hunger and boost resonance sync
      selfModel.socialHunger = clamp01(selfModel.socialHunger - 0.18);
      selfModel.resonanceSync = clamp01(selfModel.resonanceSync + 0.25);
    },

    update: function (dt, now, signals, dpr) {
      var scaleDpr = dpr || 1;
      shard.imprint.favoriteHue = (shard.imprint.favoriteHue + Math.sin(now * 0.00013) * 0.02 + 360) % 360;

      // Ongoing philosophical mood drift from recent thoughts
      if (shard.imprint.recentThoughts && shard.imprint.recentThoughts.length > 0) {
        var latest = shard.imprint.recentThoughts[shard.imprint.recentThoughts.length - 1];
        if (latest.tag === 'calm' || latest.tag === 'affection') {
          this.calm = clamp01(this.calm + 0.0008);
        } else if (latest.tag === 'dance' || latest.tag === 'tease') {
          this.mischief = clamp01(this.mischief + 0.0008);
        }
      }

      var ear = signals.mic;
      var voiceActive = ear && ear.on && (ear.voiceBand > 0.10 || ear.whisperBand > 0.10);

      // --- COZY DOZE WAKE-UP: Sleepy Stretch vs. Startled Hop (No Cold Ignoring!) ---
      if (selfModel.somatic.cozyTicks >= 6 && (voiceActive || signals.touch.down)) {
        var suddenVoice = voiceActive && ear.energy > 0.36;
        var suddenTouch = signals.touch.down && signals.touch.speed > 10 * scaleDpr;
        if (suddenVoice || suddenTouch) {
          selfModel.surprise = 0.88;
          selfModel.pendingReflex = 'startled-hop';
        } else {
          selfModel.pendingReflex = 'sleepy-stretch';
        }
        selfModel.somatic.cozyTicks = 0;
        selfModel.somatic.posture = 'poised';
      }

      // --- SELF-MODEL HOMEOSTASIS & PREDICTION ERROR ---
      if (voiceActive) {
        // Compute vocal surprise (prediction error when pitch or energy shifts unexpectedly)
        var pitchDiff = Math.abs((ear.pitchNorm || 0.5) - selfModel.expectedPitch);
        var energyDiff = Math.max(0, ear.energy - selfModel.expectedEnergy);
        var rawSurprise = clamp01(pitchDiff * 1.4 + energyDiff * 1.2);
        if (rawSurprise > 0.25) {
          selfModel.surprise = clamp01(selfModel.surprise + rawSurprise * 0.22);
        }
        // Adapt internal model expectations toward your voice
        selfModel.expectedPitch += ((ear.pitchNorm || 0.5) - selfModel.expectedPitch) * 0.06;
        selfModel.expectedEnergy += (ear.energy - selfModel.expectedEnergy) * 0.08;

        // Hearing your voice satisfies social hunger and builds attunement (resonanceSync)
        selfModel.socialHunger = clamp01(selfModel.socialHunger - 0.0035);
        selfModel.resonanceSync = clamp01(selfModel.resonanceSync + 0.012);
        selfModel.playEnergy = clamp01(selfModel.playEnergy + (ear.cadence > 0.35 ? 0.004 : 0.001));
      } else if (signals.touch.down) {
        selfModel.socialHunger = clamp01(selfModel.socialHunger - 0.004);
        selfModel.resonanceSync = clamp01(selfModel.resonanceSync + 0.010);
        selfModel.expectedEnergy *= 0.96;
      } else {
        // During quiet downtime, social hunger slowly rises (wants your attention!) and playEnergy recharges
        selfModel.socialHunger = clamp01(selfModel.socialHunger + 0.0006);
        selfModel.resonanceSync *= 0.994;
        selfModel.playEnergy = clamp01(selfModel.playEnergy + (0.65 - selfModel.playEnergy) * 0.003);
        selfModel.expectedEnergy *= 0.95;
      }

      selfModel.surprise *= 0.93;

      // Touch & Thermal Warmth ("The Sympathetic Shiver")
      if (signals.touch.down) {
        signals.touch.lastInteraction = now;

        if (signals.touch.speed < 2.5 * scaleDpr) {
          this.thermalWarmth = Math.min(1.0, this.thermalWarmth + 0.008);
          if (this.thermalWarmth >= 1.0) {
            this.shiverReady = true;
            this.thermalWarmth = 0.65;
            shard.bond += 25;
            saveShard();
          }
        } else {
          this.thermalWarmth = Math.max(0, this.thermalWarmth - 0.004);
        }

        if (signals.touch.speed > 18 * scaleDpr) {
          this.fear = Math.min(1, this.fear + 0.025);
          this.calm = Math.max(0, this.calm - 0.025);
        } else {
          this.curiosity = Math.min(1, this.curiosity + 0.02);
          this.fear = Math.max(0, this.fear - 0.02);
          this.calm = Math.min(1, this.calm + 0.01);
        }
      } else {
        this.thermalWarmth *= 0.985;
        if (this.thermalWarmth < 0.002) this.thermalWarmth = 0;

        this.curiosity = (0.35 + selfModel.socialHunger * 0.35) + (this.curiosity - (0.35 + selfModel.socialHunger * 0.35)) * 0.992;
        this.fear *= 0.988;
        this.mischief = 0.22 + Math.sin(now * 0.0005) * 0.10 + selfModel.playEnergy * 0.12;
        this.calm = Math.min(1, this.calm + 0.005);
      }

      // Continuous Vocal Prosody Coupling into Mood
      if (voiceActive) {
        if (ear.whisperBand > 0.12) {
          this.fear = Math.max(0, this.fear - 0.02);
          this.curiosity = Math.min(1, this.curiosity + 0.018);
        }
        if (ear.intent === 'question') {
          this.curiosity = Math.min(1, this.curiosity + 0.015);
        } else if (ear.intent === 'soothe' || ear.intent === 'humming') {
          this.calm = Math.min(1, this.calm + 0.018);
          this.fear = Math.max(0, this.fear - 0.025);
        } else if (ear.intent === 'playful') {
          this.mischief = Math.min(1, this.mischief + 0.018);
        }
      }

      // Summarize internal self-model state
      if (selfModel.resonanceSync > 0.55) selfModel.stateSummary = 'Attuned';
      else if (selfModel.socialHunger > 0.72) selfModel.stateSummary = 'Seeking You';
      else if (selfModel.playEnergy > 0.78) selfModel.stateSummary = 'Playful';
      else if (this.calm > 0.75) selfModel.stateSummary = 'Content';
      else selfModel.stateSummary = 'Curious';
    }
  };

  function rememberWord(word, fullUtterance) {
    if (fullUtterance && typeof fullUtterance === 'string') {
      var u = fullUtterance.trim().slice(0, 90);
      if (u && (!shard.imprint.recentUtterances.length || shard.imprint.recentUtterances[shard.imprint.recentUtterances.length - 1] !== u)) {
        shard.imprint.recentUtterances.push(u);
        if (shard.imprint.recentUtterances.length > 5) {
          shard.imprint.recentUtterances.shift();
        }
      }
    }
    if (!word) return;
    var w = word.toLowerCase().trim();
    if (!w) return;
    shard.imprint.lastWords.push(w);
    if (shard.imprint.lastWords.length > 12) {
      shard.imprint.lastWords.shift();
    }
    shard.bond += 25;
    saveShard();
  }

  function rememberThought(thoughtObj) {
    if (!thoughtObj || !thoughtObj.thought) return;
    shard.imprint.recentThoughts.push({
      thought: thoughtObj.thought,
      tag: thoughtObj.tag || 'curious',
      hueShift: thoughtObj.hueShift || 0,
      primaryNote: thoughtObj.primaryNote || 440,
      time: Date.now()
    });
    if (shard.imprint.recentThoughts.length > 3) {
      shard.imprint.recentThoughts.shift();
    }
    shard.bond += 35;
    saveShard();
  }

  function recordHearthNest(normX, normY) {
    if (typeof normX !== 'number' || typeof normY !== 'number') return;
    if (!shard.imprint.homeBase) {
      shard.imprint.homeBase = { x: 0.5, y: 0.5, visits: 0 };
    }
    var hb = shard.imprint.homeBase;
    hb.x = Math.max(0.18, Math.min(0.82, hb.x * 0.78 + normX * 0.22));
    hb.y = Math.max(0.18, Math.min(0.82, hb.y * 0.78 + normY * 0.22));
    hb.visits = (hb.visits || 0) + 1;
    shard.bond += 15;
    saveShard();
  }

  function saveShard() {
    if (isResetting) return;
    shard.mood = {
      curiosity: mood.curiosity,
      fear: mood.fear,
      mischief: mood.mischief,
      calm: mood.calm
    };
    try {
      localStorage.setItem(MEMORY_KEY, JSON.stringify(shard));
    } catch (e) {}
  }

  function wipeShard() {
    isResetting = true;
    try {
      localStorage.removeItem(MEMORY_KEY);
    } catch (e) {}
  }

  function bindPersistenceAndSecrets(callbacks) {
    window.addEventListener('pagehide', saveShard);
    setInterval(saveShard, 5000);

    window.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();

      if (k === KONAMI[konamiIdx]) {
        konamiIdx++;
        if (konamiIdx >= KONAMI.length) {
          shard.unlocks.feral = true;
          konamiIdx = 0;
          saveShard();
          if (callbacks && callbacks.onUnlock) {
            callbacks.onUnlock('feral', 'FERAL unlocked. Gravity goes sideways (politely).');
          }
        }
      } else {
        konamiIdx = 0;
      }

      if (k.length === 1) {
        keyBuffer = (keyBuffer + k).slice(-16);
        if (keyBuffer.indexOf('plink') !== -1) {
          shard.unlocks.echoBloom = true;
          keyBuffer = '';
          saveShard();
          if (callbacks && callbacks.onUnlock) {
            callbacks.onUnlock('echoBloom', 'Echo Bloom unlocked. The swarm will answer your voice.');
          }
        }
      }
    });
  }

  function unlockNightChoir(callbacks) {
    shard.unlocks.nightChoir = true;
    saveShard();
    if (callbacks && callbacks.onUnlock) {
      callbacks.onUnlock('nightChoir', 'Night Choir unlocked. The swarm sings lower, longer, stranger.');
    }
  }

  function unlockEchoBloom(callbacks) {
    var wasUnlocked = shard.unlocks.echoBloom;
    shard.unlocks.echoBloom = true;
    saveShard();
    if (callbacks && callbacks.onUnlock) {
      callbacks.onUnlock('echoBloom', wasUnlocked
        ? 'Plink! The Echo Bloom ripples with recognition.'
        : 'Spoken "Plink" heard! Echo Bloom unlocked.');
    }
  }

  function getActiveUnlocksList() {
    return Object.entries(shard.unlocks)
      .filter(function (entry) { return entry[1]; })
      .map(function (entry) { return entry[0]; });
  }

  global.FeyMemory = {
    MEMORY_KEY: MEMORY_KEY,
    shard: shard,
    mood: mood,
    selfModel: selfModel,
    ingestProprioception: ingestProprioception,
    applyDreamMutation: applyDreamMutation,
    rememberWord: rememberWord,
    rememberThought: rememberThought,
    recordHearthNest: recordHearthNest,
    saveShard: saveShard,
    getMoteRelation: getMoteRelation,
    recordMoteEncounter: recordMoteEncounter,
    wipeShard: wipeShard,
    bindPersistenceAndSecrets: bindPersistenceAndSecrets,
    unlockNightChoir: unlockNightChoir,
    unlockEchoBloom: unlockEchoBloom,
    getActiveUnlocksList: getActiveUnlocksList
  };
})(window);

