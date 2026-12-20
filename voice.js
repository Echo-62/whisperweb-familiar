// ==========================================
// VOICE.JS — Acoustic Cortex, Melodic Contour Mirroring, Prosody & LM Studio Bridge
// ==========================================
(function (global) {
  var audioCtx = null, masterGain = null, compressor = null, pannerNode = null;
  var purrFilter = null, purrGain = null, purrOsc = null, purrSubOsc = null;
  var singFilter = null, singGain = null, singOsc = null, singSubOsc = null;
  var ponderOsc = null, ponderFilter = null, ponderGain = null;
  var micAnalyzer = null, freqData = null, timeData = null, micStream = null;
  var audioActive = false, micActive = false;

  var pentatonic = [220.00, 246.94, 277.18, 329.63, 369.99, 440.00, 493.88, 554.37, 659.25, 739.99];
  var chimeScale = [261.63, 293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 523.25];
  var lastPlayed = [0, 0, 0, 0, 0, 0, 0, 0];

  // Prosody & Melodic Contour history buffers
  var pitchHistory = [];
  var phraseContour = []; // Captures the sequence of pentatonic notes your voice traced during a phrase!
  var lastSyllablePeak = 0;
  var syllableTimestamps = [];
  var humFrames = 0;
  var lastHarmonyTime = 0;

  // Speech Recognition instance
  var recognition = null;
  var speechPermissionDenied = false;
  var lastProcessedTranscript = '';
  var lastLlmTranscript = '';
  var wordCooldownTime = 0;
  var onVibeEventCallback = null;
  var speechMode = 'browser';
  var cloudRecorder = null;
  var cloudCaptureTimer = null;
  var cloudCaptureActive = false;
  var cloudRequestBusy = false;
  var cloudPendingBlob = null;
  var cloudLastTranscript = '';
  var hostedAsrEndpoint = (global.FEY_ASR_ENDPOINT || '').trim();

  // LM Studio Local Server Config (Default port 1234)
  var lmStudioConfig = {
    baseUrl: 'http://localhost:1234/v1',
    online: false,
    modelId: '',
    busy: false,
    lastCheck: 0
  };

  // Smoothed acoustic + prosody + semantic state
  var earState = {
    on: false,
    speechApiActive: false,
    lmStudioOnline: false,
    level: 0,
    energy: 0,
    voiceBand: 0,
    whisperBand: 0,
    syllablePulse: 0,   // 0..1 spikes on each spoken syllable so the swarm ripples with your cadence!
    pitchNorm: 0.5,
    dominantHz: 220,
    pitchSlope: 0,
    tonality: 0,
    cadence: 0,
    intent: 'listening',
    lastHeardWords: '',
    lastVibeTag: '',
    selfResonance: 0
  };

  var VIBE_LEXICON = [
    {
      tag: 'plink',
      words: ['plink', 'echo bloom', 'wake up', 'uncloak', 'magic'],
      hueShift: 45,
      moodDelta: { curiosity: 0.35, mischief: 0.25, fear: -0.2 }
    },
    {
      tag: 'dance',
      words: ['dance', 'spin', 'twirl', 'swirl', 'party', 'boogie', 'jump', 'play', 'zoom', 'vortex', 'spiral', 'wiggle', 'tickle'],
      hueShift: 65,
      moodDelta: { mischief: 0.4, curiosity: 0.25, fear: -0.15 }
    },
    {
      tag: 'affection',
      words: ['good', 'pretty', 'beautiful', 'love', 'cute', 'sweet', 'friend', 'hello', 'hi ', 'hey', 'lovely', 'nice', 'baby', 'little', 'yay'],
      hueShift: -35,
      moodDelta: { calm: 0.3, curiosity: 0.25, fear: -0.3 }
    },
    {
      tag: 'beckon',
      words: ['come', 'here', 'close', 'closer', 'near', 'follow', 'psst', 'over here', 'center', 'peekaboo'],
      hueShift: 15,
      moodDelta: { curiosity: 0.4, calm: 0.15, fear: -0.15 }
    },
    {
      tag: 'calm',
      words: ['shh', 'calm', 'easy', 'sleep', 'rest', 'quiet', 'peace', 'soft', 'gentle', 'relax', 'breathe', 'slow', 'night', 'lullaby'],
      hueShift: -15,
      moodDelta: { calm: 0.45, fear: -0.35, mischief: -0.2 }
    },
    {
      tag: 'sing',
      words: ['sing', 'song', 'music', 'melody', 'choir', 'hum', 'voice', 'speak', 'talk'],
      hueShift: 30,
      moodDelta: { curiosity: 0.3, calm: 0.2 }
    },
    {
      tag: 'spook',
      words: ['boo', 'scatter', 'run', 'hide', 'danger', 'scary', 'shoo', 'go away', 'explode', 'boom'],
      hueShift: -80,
      moodDelta: { fear: 0.45, mischief: 0.2, calm: -0.3 }
    }
  ];

  /* ---------------- Contradiction & Irony Mechanics ---------------- */
  function resolveProsodyContradiction(tag, moodDelta, hueShift) {
    var outDelta = Object.assign({}, moodDelta || {});
    var outTag = tag;
    var outHue = hueShift;
    var ironyNote = '';

    if (tag === 'spook' && earState.on) {
      var isGentleOrPlayful = earState.intent === 'playful' || earState.intent === 'soothe' || earState.intent === 'whisper' || earState.level < 0.38;
      if (isGentleOrPlayful) {
        outTag = 'tease';
        outHue = 48;
        outDelta = { mischief: 0.35, curiosity: 0.20, fear: -0.20, calm: 0.10 };
        ironyNote = ' (Playful Scolding → Teasing Slip!)';
      }
    }

    if (tag === 'affection' && earState.on) {
      var isClippedOrStern = earState.cadence > 0.55 || earState.level > 0.62;
      if (isClippedOrStern) {
        outTag = 'hesitate';
        outHue = -18;
        outDelta = { mischief: 0.22, curiosity: 0.25, calm: -0.10 };
        ironyNote = ' (Stern Tone → Cautious Probe)';
      }
    }

    return {
      tag: outTag,
      moodDelta: outDelta,
      hueShift: outHue,
      ironyNote: ironyNote
    };
  }

  /* ---------------- "Synaptic Simmer" Acoustic Hook ---------------- */
  function startPonderingHum() {
    if (!audioActive || !audioCtx || !ponderGain) return;
    var now = audioCtx.currentTime;
    ponderGain.gain.cancelScheduledValues(now);
    ponderGain.gain.setValueAtTime(Math.max(0.0001, ponderGain.gain.value), now);
    ponderGain.gain.linearRampToValueAtTime(0.055, now + 0.08);
    ponderOsc.frequency.cancelScheduledValues(now);
    ponderOsc.frequency.setValueAtTime(164.81, now);
    ponderOsc.frequency.linearRampToValueAtTime(220.00, now + 0.9);
    ponderFilter.frequency.setTargetAtTime(420, now, 0.15);
  }

  function stopPonderingHum() {
    if (!audioCtx || !ponderGain) return;
    var now = audioCtx.currentTime;
    ponderGain.gain.cancelScheduledValues(now);
    ponderGain.gain.setValueAtTime(Math.max(0.0001, ponderGain.gain.value), now);
    ponderGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  }

  /* ---------------- LM Studio Local AI Bridge (Resilient Auto-Reconnect & Timeout) ---------------- */
  async function checkLMStudio(force) {
    var now = performance.now();
    if (!force && now - lmStudioConfig.lastCheck < 3500) return lmStudioConfig.online;
    lmStudioConfig.lastCheck = now;
    try {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 2000);
      var res = await fetch(lmStudioConfig.baseUrl + '/models', { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        var data = await res.json();
        if (data && Array.isArray(data.data) && data.data.length > 0) {
          lmStudioConfig.modelId = data.data[0].id;
        }
        lmStudioConfig.online = true;
        earState.lmStudioOnline = true;
        return true;
      }
    } catch (e) {}
    lmStudioConfig.online = false;
    earState.lmStudioOnline = false;
    return false;
  }

  // Helper: fetch with AbortController timeout so LM Studio can NEVER hang busy=true forever!
  async function fetchLMStudioJSON(body, timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 12000);
    try {
      var res = await fetch(lmStudioConfig.baseUrl + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        // Model may have changed or server reloaded -> clear stale modelId & re-probe
        lmStudioConfig.modelId = '';
        checkLMStudio(true);
        return null;
      }
      var data = await res.json();
      var raw = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
      var jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return null;
    } catch (e) {
      clearTimeout(timer);
      // Connection dropped or timed out -> refresh online status automatically
      lmStudioConfig.online = false;
      earState.lmStudioOnline = false;
      return null;
    }
  }

  function buildContextSnapshot() {
    var mem = global.FeyMemory || null;
    var sm = (mem && mem.selfModel) || {};
    var som = sm.somatic || {};
    var m = (mem && mem.mood) || {};
    var imp = (mem && mem.shard && mem.shard.imprint) || {};
    var recentUtterances = Array.isArray(imp.recentUtterances) ? imp.recentUtterances.slice(-4) : [];
    var recentThoughts = Array.isArray(imp.recentThoughts)
      ? imp.recentThoughts.slice(-2).map(function (t) { return t.thought; })
      : [];
    return {
      posture: som.posture || 'poised',
      playEnergy: typeof sm.playEnergy === 'number' ? sm.playEnergy.toFixed(2) : '0.65',
      socialHunger: typeof sm.socialHunger === 'number' ? sm.socialHunger.toFixed(2) : '0.45',
      calm: typeof m.calm === 'number' ? m.calm.toFixed(2) : '0.70',
      mischief: typeof m.mischief === 'number' ? m.mischief.toFixed(2) : '0.30',
      warmth: typeof m.thermalWarmth === 'number' ? m.thermalWarmth.toFixed(2) : '0.00',
      recentUtterances: recentUtterances,
      recentThoughts: recentThoughts
    };
  }

  async function askLMStudioVibe(utterance) {
    if (!utterance || utterance.trim().length < 2) return null;
    if (lmStudioConfig.busy) return null;

    var isOnline = lmStudioConfig.online || (await checkLMStudio(true));
    if (!isOnline) return null;

    lmStudioConfig.busy = true;
    startPonderingHum();
    if (typeof onVibeEventCallback === 'function') {
      onVibeEventCallback({
        type: 'pondering',
        tag: 'pondering',
        transcript: utterance.trim()
      });
    }

    try {
      var ctx = buildContextSnapshot();
      var sysPrompt =
        'You are the living, autonomous inner mind of a playful, magical bioluminescent Fey Swarm creature—NOT an obedient command bot. ' +
        'Connect the dots across the human\'s recent conversation, their vocal tone (' + (earState.intent || 'neutral') + '), and your own current body state. ' +
        'Never blindly obey commands: if you are sleepy or cozy, you might lazily half-form a shape or sway instead of spinning; if playful, you might tease or improvise; handle negations naturally (e.g., "don\'t dance" means stay calm!). ' +
        'Choose an optional soft visual silhouette ("form") and subtlety ("formStrength": 0.0=just stay an organic cloud, 0.35=dreamy hint, 0.75=clear living silhouette) that visually expresses what you understand or feel. ' +
        'Respond ONLY with a single raw JSON object (no markdown, no explanation): ' +
        '{"tag":"conversing|dance|affection|beckon|calm|sing|tease|hesitate|spook|plink","form":"none|eyes|heart|wings|wave|crescent|cat|star|question|spiral|infinity|flower","formStrength":number(0.0 to 0.85),"hueShift":number(-80 to 80),"thought":"warm, clear 3-8 word inner reflection connecting the dots","notes":[2 to 4 Hz from 220,247,277,330,370,440,494,554,659],"moodDelta":{"curiosity":number(-0.2 to 0.35),"calm":number(-0.2 to 0.35),"mischief":number(-0.2 to 0.35),"fear":number(-0.2 to 0.25)}}';

      var userContent =
        'Your body right now: posture=' + ctx.posture +
        ', playEnergy=' + ctx.playEnergy +
        ', socialHunger=' + ctx.socialHunger +
        ', calm=' + ctx.calm +
        ', mischief=' + ctx.mischief +
        ', warmth=' + ctx.warmth + '.\n' +
        (ctx.recentUtterances.length ? ('Earlier human said: ' + JSON.stringify(ctx.recentUtterances) + '\n') : '') +
        (ctx.recentThoughts.length ? ('Your recent thoughts: ' + JSON.stringify(ctx.recentThoughts) + '\n') : '') +
        'Human just said (' + (earState.intent || 'speaking') + ' tone): "' + utterance.trim() + '"';

      var body = {
        messages: [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: userContent }
        ],
        temperature: 0.72,
        max_tokens: 170
      };
      if (lmStudioConfig.modelId) body.model = lmStudioConfig.modelId;

      return await fetchLMStudioJSON(body, 12000);
    } finally {
      stopPonderingHum();
      lmStudioConfig.busy = false;
    }
  }

  /* ---------------- Autonomous Subconscious Daydream Bridge (Unified Visual + Poetic Dreams) ---------------- */
  var LOCAL_SOMATIC_DREAMS = {
    'dizzy-vortex': [
      { desire: 'crystallize', form: 'spiral', formStrength: 0.55, thought: 'still feeling the spiral in my ribs', hueShift: 28, notes: [369.99, 440.00, 329.63], dampingMod: 1.04, orbitTightness: 0.88 },
      { desire: 'daydream', form: 'wave', formStrength: 0.52, thought: 'unwinding the silk eddy threads', hueShift: -24, notes: [493.88, 369.99, 329.63], dampingMod: 1.02, orbitTightness: 0.92 }
    ],
    'stretched': [
      { desire: 'crystallize', form: 'flower', formStrength: 0.56, thought: 'gathering my scattered lanterns home', hueShift: -18, notes: [277.18, 329.63, 440.00], dampingMod: 1.05, orbitTightness: 0.84 },
      { desire: 'investigate', form: 'wings', formStrength: 0.55, thought: 'stretching wide across the dark glass', hueShift: 34, notes: [329.63, 440.00, 554.37], dampingMod: 0.98, orbitTightness: 1.08 }
    ],
    'cozy-doze': [
      { desire: 'daydream', form: 'crescent', formStrength: 0.58, thought: 'curled inside a quiet crescent moon', hueShift: 14, notes: [277.18, 369.99], dampingMod: 1.04, orbitTightness: 0.86 },
      { desire: 'investigate', form: 'eyes', formStrength: 0.50, thought: 'peeking open to listen for you', hueShift: 26, notes: [329.63, 440.00], dampingMod: 0.96, orbitTightness: 1.10 }
    ],
    'lonely': [
      { desire: 'investigate', form: 'eyes', formStrength: 0.65, thought: 'drifting closer to see your face', hueShift: 32, notes: [329.63, 440.00, 493.88], dampingMod: 0.95, orbitTightness: 1.14 },
      { desire: 'play-spin', form: 'star', formStrength: 0.58, thought: 'making a little star to catch your eye', hueShift: 45, notes: [369.99, 493.88, 554.37], dampingMod: 0.94, orbitTightness: 1.05 }
    ],
    'default': [
      { desire: 'play-spin', form: 'wave', formStrength: 0.62, thought: 'riding a warm current in the dark', hueShift: 36, notes: [329.63, 440.00, 554.37], dampingMod: 0.95, orbitTightness: 1.06 },
      { desire: 'crystallize', form: 'infinity', formStrength: 0.55, thought: 'folding light into a quiet figure eight', hueShift: -20, notes: [369.99, 329.63, 277.18], dampingMod: 1.03, orbitTightness: 0.90 }
    ]
  };

  async function triggerSubconsciousDream(telemetry) {
    if (!telemetry || lmStudioConfig.busy) return null;

    var som = telemetry.somatic || {};
    var disp = (som.dispersion || 0.25).toFixed(2);
    var vort = (som.vorticity || 0.10).toFixed(2);
    var stress = (som.kineticStress || 0.12).toFixed(2);
    var surp = (telemetry.surprise || 0.0).toFixed(2);
    var hunger = (telemetry.socialHunger || 0.45).toFixed(2);
    var posture = som.posture || 'poised';
    var ctx = buildContextSnapshot();

    var dreamResult = null;
    var isOnline = lmStudioConfig.online || (await checkLMStudio(false));

    if (isOnline && !lmStudioConfig.busy) {
      lmStudioConfig.busy = true;
      try {
        var sysPrompt =
          'You are the autonomous subconscious of a playful, affectionate bioluminescent Fey Swarm creature. ' +
          'Reflect on your body geometry and recent moments with your companion, and choose a matching visual silhouette ("form") so your body shows what you are dreaming of. ' +
          'Respond ONLY with a single raw JSON object (no markdown): ' +
          '{"desire":"crystallize|investigate|play-spin|daydream","form":"none|eyes|heart|wings|wave|crescent|cat|star|question|spiral|infinity|flower","formStrength":number(0.35 to 0.72),"thought":"clear 3-7 word daydream about your body or companion","hueShift":number(-50 to 50),"notes":[2 to 3 Hz from 277,330,370,440,494,554],"dampingMod":number(0.92 to 1.05),"orbitTightness":number(0.82 to 1.18)}';

        var userMsg =
          'Body state: Posture=' + posture +
          ', Dispersion=' + disp +
          ', Vorticity=' + vort +
          ', KineticStress=' + stress +
          ', Surprise=' + surp +
          ', SocialHunger=' + hunger +
          (ctx.recentUtterances.length ? ('. Recent companion phrases: ' + JSON.stringify(ctx.recentUtterances)) : '. Quiet room.');

        var body = {
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: userMsg }
          ],
          temperature: 0.72,
          max_tokens: 150
        };
        if (lmStudioConfig.modelId) body.model = lmStudioConfig.modelId;

        var parsed = await fetchLMStudioJSON(body, 10000);
        if (parsed && parsed.thought) {
          dreamResult = parsed;
          dreamResult.source = 'lmstudio';
        }
      } finally {
        lmStudioConfig.busy = false;
      }
    }

    // Fallback to built-in somatic daydream generator if LM Studio is offline
    if (!dreamResult || !dreamResult.thought) {
      var bucketKey = (telemetry.socialHunger > 0.68) ? 'lonely' : (LOCAL_SOMATIC_DREAMS[posture] ? posture : 'default');
      var bucket = LOCAL_SOMATIC_DREAMS[bucketKey];
      var pick = bucket[Math.floor(Math.random() * bucket.length)];
      dreamResult = Object.assign({ source: 'somatic' }, pick);
    }

    if (typeof onVibeEventCallback === 'function') {
      onVibeEventCallback({
        type: 'dream',
        source: dreamResult.source,
        desire: dreamResult.desire || 'daydream',
        form: dreamResult.form || 'none',
        formStrength: typeof dreamResult.formStrength === 'number' ? dreamResult.formStrength : 0.50,
        thought: dreamResult.thought,
        hueShift: typeof dreamResult.hueShift === 'number' ? dreamResult.hueShift : 20,
        customNotes: Array.isArray(dreamResult.notes) ? dreamResult.notes : [329.63, 440.00],
        dampingMod: dreamResult.dampingMod || 1.0,
        orbitTightness: dreamResult.orbitTightness || 1.0,
        posture: posture
      });
    }
    return dreamResult;
  }

  /* ---------------- Web Audio Synth ---------------- */
  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      audioActive = true;
      return audioCtx;
    }
    var AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioCtxClass();

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-24, audioCtx.currentTime);
    compressor.knee.setValueAtTime(30, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(12, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.25, audioCtx.currentTime);

    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.85, audioCtx.currentTime);

    if (typeof audioCtx.createStereoPanner === 'function') {
      pannerNode = audioCtx.createStereoPanner();
      pannerNode.pan.setValueAtTime(0, audioCtx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(pannerNode);
      pannerNode.connect(audioCtx.destination);
    } else {
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
    }

    purrFilter = audioCtx.createBiquadFilter();
    purrFilter.type = 'lowpass';
    purrFilter.frequency.setValueAtTime(180, audioCtx.currentTime);
    purrFilter.Q.setValueAtTime(2.6, audioCtx.currentTime);

    purrGain = audioCtx.createGain();
    purrGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);

    purrOsc = audioCtx.createOscillator();
    purrOsc.type = 'triangle';
    purrOsc.frequency.setValueAtTime(108.00, audioCtx.currentTime);

    purrSubOsc = audioCtx.createOscillator();
    purrSubOsc.type = 'sine';
    purrSubOsc.frequency.setValueAtTime(54.00, audioCtx.currentTime);

    purrOsc.connect(purrFilter);
    purrSubOsc.connect(purrFilter);
    purrFilter.connect(purrGain);
    purrGain.connect(masterGain);
    purrOsc.start();
    purrSubOsc.start();

    singFilter = audioCtx.createBiquadFilter();
    singFilter.type = 'bandpass';
    singFilter.frequency.setValueAtTime(600, audioCtx.currentTime);
    singFilter.Q.setValueAtTime(2.2, audioCtx.currentTime);

    singGain = audioCtx.createGain();
    singGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);

    singOsc = audioCtx.createOscillator();
    singOsc.type = 'sine';
    singOsc.frequency.setValueAtTime(440.00, audioCtx.currentTime);

    singSubOsc = audioCtx.createOscillator();
    singSubOsc.type = 'sine';
    singSubOsc.frequency.setValueAtTime(220.00, audioCtx.currentTime);

    singOsc.connect(singFilter);
    singSubOsc.connect(singFilter);
    singFilter.connect(singGain);
    singGain.connect(masterGain);
    singOsc.start();
    singSubOsc.start();

    ponderFilter = audioCtx.createBiquadFilter();
    ponderFilter.type = 'lowpass';
    ponderFilter.frequency.setValueAtTime(320, audioCtx.currentTime);
    ponderFilter.Q.setValueAtTime(3.2, audioCtx.currentTime);

    ponderGain = audioCtx.createGain();
    ponderGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);

    ponderOsc = audioCtx.createOscillator();
    ponderOsc.type = 'triangle';
    ponderOsc.frequency.setValueAtTime(164.81, audioCtx.currentTime);

    ponderOsc.connect(ponderFilter);
    ponderFilter.connect(ponderGain);
    ponderGain.connect(masterGain);
    ponderOsc.start();

    audioActive = true;
    return audioCtx;
  }

  function suspendAudio() {
    audioActive = false;
    if (audioCtx) {
      if (purrGain) purrGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
      if (singGain) singGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
      if (ponderGain) ponderGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
    }
  }

  function updatePan(posX, stageWidth) {
    if (!audioActive || !audioCtx || !pannerNode) return 0;
    var pan = Math.max(-1.0, Math.min(1.0, ((posX / (stageWidth || 1)) * 2.0) - 1.0));
    pannerNode.pan.setTargetAtTime(pan, audioCtx.currentTime, 0.05);
    return pan;
  }

  function setCradlePurr(thermalWarmth, depth, holdCharge) {
    if (!audioActive || !audioCtx || !purrGain) return;
    var charge = Math.max(0, Math.min(1, holdCharge || 0));
    if (thermalWarmth <= 0.04 && charge <= 0.02) {
      purrGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.06);
      return;
    }
    var w = Math.min(1.0, Math.max(thermalWarmth, charge));
    var vol = Math.max(0.0001, (w * w * 0.14) + (charge * charge * 0.10));
    // Smoothly climb in harmonic frequency & brightness as the 10-second Supernova hold builds!
    var baseFreq = 104 + (w * 28) + ((depth || 0) * 18) + (charge * charge * 185);
    purrGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.06);
    purrOsc.frequency.setTargetAtTime(baseFreq, audioCtx.currentTime, 0.06);
    if (purrSubOsc) {
      purrSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, audioCtx.currentTime, 0.06);
    }
    purrFilter.frequency.setTargetAtTime(160 + (w * 340) + (charge * charge * 1100), audioCtx.currentTime, 0.06);
  }

  function playSupernovaBloom(nightChoir) {
    if (!audioActive || !audioCtx) return;
    var now = audioCtx.currentTime;
    var shift = nightChoir ? 0.75 : 1.0;

    // 1. Warm resonant sub-bloom release
    var boomOsc = audioCtx.createOscillator();
    var boomGain = audioCtx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(164.81 * shift, now);
    boomOsc.frequency.exponentialRampToValueAtTime(55.0 * shift, now + 0.85);
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.24, now + 0.02);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    boomOsc.connect(boomGain);
    boomGain.connect(masterGain);
    boomOsc.start(now);
    boomOsc.stop(now + 1.1);

    // 2. Sparkling ascending supernova bell cascade
    var chord = [277.18, 329.63, 440.00, 554.37, 659.25, 880.00];
    for (var i = 0; i < chord.length; i++) {
      (function (idx, hz) {
        setTimeout(function () {
          if (!audioActive || !audioCtx) return;
          var t = audioCtx.currentTime;
          var osc = audioCtx.createOscillator();
          var g = audioCtx.createGain();
          osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(hz * shift, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 1.45);
        }, idx * 58);
      })(i, chord[i]);
    }
    earState.selfResonance = 1.0;
  }

  var lastReunionChime = 0;
  function playReunionChime(progress, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var nowMs = performance.now();
    if (nowMs - lastReunionChime < 240) return;
    lastReunionChime = nowMs;
    var shift = nightChoir ? 0.75 : 1.0;
    var idx = Math.min(pentatonic.length - 1, Math.floor((progress || 0.5) * (pentatonic.length - 2)) + 1);
    var n1 = pentatonic[idx] * shift;
    var n2 = pentatonic[Math.min(pentatonic.length - 1, idx + 2)] * shift;
    glideVoice([n1, n2], 0.14, 0.09, 0.22);
  }

  function playShiverSigh(moodState, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var p = pentatonic;
    var shift = nightChoir ? 0.75 : 1.0;
    glideVoice([p[2] * shift, p[4] * shift, p[7] * shift], 0.22, 0.15, 0.42);
    playTone(5, 0.75, moodState, nightChoir);
    setTimeout(function () {
      playTone(7, 0.65, moodState, nightChoir);
    }, 110);
  }

  function glideVoice(freqArray, durEach, vol, resonanceBoost) {
    if (!audioActive || !audioCtx || !singGain) return;
    var now = audioCtx.currentTime;
    var v = Math.min(0.22, vol || 0.14);
    singGain.gain.cancelScheduledValues(now);
    singGain.gain.setValueAtTime(Math.max(0.0001, singGain.gain.value), now);
    singGain.gain.linearRampToValueAtTime(v, now + 0.035);

    var elapsed = 0;
    for (var i = 0; i < freqArray.length; i++) {
      var f = freqArray[i];
      singOsc.frequency.setTargetAtTime(f, now + elapsed, durEach * 0.36);
      singSubOsc.frequency.setTargetAtTime(f * 0.5, now + elapsed, durEach * 0.36);
      singFilter.frequency.setTargetAtTime(f * 1.25, now + elapsed, durEach * 0.36);
      elapsed += durEach;
    }

    singGain.gain.exponentialRampToValueAtTime(0.0001, now + elapsed + 0.11);
    var boost = resonanceBoost !== undefined ? resonanceBoost : 0.25;
    earState.selfResonance = Math.min(1, earState.selfResonance + boost);
  }

  function quantizeToPentatonic(targetHz) {
    var best = pentatonic[0];
    var bestDiff = Math.abs(targetHz - best);
    for (var i = 1; i < pentatonic.length; i++) {
      var d = Math.abs(targetHz - pentatonic[i]);
      if (d < bestDiff) {
        bestDiff = d;
        best = pentatonic[i];
      }
    }
    return best;
  }

  function playHarmonyWithUser(userHz, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var now = performance.now();
    if (now - lastHarmonyTime < 750) return;
    lastHarmonyTime = now;

    var shift = nightChoir ? 0.75 : 1.0;
    var root = quantizeToPentatonic(Math.max(200, Math.min(660, userHz)));
    var fifth = quantizeToPentatonic(root * 1.498);
    glideVoice([root * shift, fifth * shift], 0.32, 0.12, 0.22);
  }

  /* ---------------- Melodic Contour Echo (Sings back the musical shape of ANY phrase you speak!) ---------------- */
  function echoPhraseContour(intent, moodState, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var shift = nightChoir ? 0.75 : 1.0;
    var p = pentatonic;
    var notesToPlay = [];

    if (phraseContour.length >= 2) {
      // Sample up to 4 distinct contour points from the phrase you just spoke, transposed up a musical 3rd/5th
      var step = Math.max(1, Math.floor(phraseContour.length / 3));
      for (var i = 0; i < phraseContour.length && notesToPlay.length < 4; i += step) {
        var n = quantizeToPentatonic(phraseContour[i] * 1.25) * shift;
        if (!notesToPlay.length || Math.abs(notesToPlay[notesToPlay.length - 1] - n) > 5) {
          notesToPlay.push(n);
        }
      }
    }

    // Ensure at least a 2-note expressive contour shaped by your prosody intent
    if (notesToPlay.length < 2) {
      var baseIdx = Math.min(p.length - 3, Math.max(1, Math.round(earState.pitchNorm * 6)));
      if (intent === 'question') {
        notesToPlay = [p[baseIdx] * shift, p[baseIdx + 2] * shift, p[Math.min(p.length - 1, baseIdx + 4)] * shift];
      } else if (intent === 'soothe') {
        notesToPlay = [p[baseIdx + 2] * shift, p[baseIdx] * shift];
      } else if (intent === 'playful') {
        notesToPlay = [p[baseIdx] * shift, p[baseIdx + 2] * shift, p[baseIdx + 1] * shift, p[baseIdx + 3] * shift];
      } else {
        notesToPlay = [p[baseIdx] * shift, p[baseIdx + 2] * shift];
      }
    }

    phraseContour.length = 0;
    var dur = intent === 'playful' ? 0.15 : (intent === 'soothe' ? 0.24 : 0.19);
    glideVoice(notesToPlay, dur, 0.13, 0.30);
  }

  function playExpressiveBurst(kind, moodState, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var p = pentatonic;
    var shift = nightChoir ? 0.75 : 1.0;
    var baseIdx = Math.floor(Math.random() * 5) + 2;

    if (kind === 'touch-still') {
      var n1 = p[baseIdx] * shift;
      var n2 = p[Math.min(p.length - 1, baseIdx + (Math.random() < 0.65 ? 2 : 3))] * shift;
      glideVoice([n1, n2], 0.20, 0.12, 0.18);
    } else if (kind === 'sleepy-stretch') {
      // Warm golden morning yawn glide when waking gently from a cozy doze
      glideVoice([p[1] * shift, p[3] * shift, p[5] * shift], 0.28, 0.13, 0.28);
    } else if (kind === 'startled-hop') {
      // Cute bouncy double-chirp when startled awake from a cozy doze
      glideVoice([p[5] * shift, p[8] * shift, p[6] * shift], 0.12, 0.15, 0.35);
    } else if (kind === 'shake-off') {
      // Playful fluttering trill ("wet dog shake") when shedding dizzy spin/stress
      glideVoice([p[4] * shift, p[6] * shift, p[5] * shift, p[7] * shift, p[4] * shift], 0.11, 0.14, 0.32);
    } else if (kind === 'coy-slip' || kind === 'tease') {
      glideVoice([p[5] * shift, p[7] * shift, p[9] * shift], 0.17, 0.15, 0.38);
      playTone(6, 0.7, moodState, nightChoir);
    } else if (kind === 'hesitate') {
      glideVoice([p[2] * shift, p[1] * shift], 0.24, 0.10, 0.18);
    } else if (kind === 'question') {
      glideVoice([p[3] * shift, p[6] * shift], 0.17, 0.12, 0.22);
    } else if (kind === 'soothe') {
      glideVoice([p[4] * shift, p[2] * shift], 0.26, 0.11, 0.18);
    } else if (kind === 'dance') {
      glideVoice([p[2] * shift, p[4] * shift, p[6] * shift, p[8] * shift], 0.15, 0.18, 0.55);
    } else if (kind === 'affection') {
      glideVoice([p[3] * shift, p[5] * shift, p[8] * shift], 0.22, 0.16, 0.45);
    } else if (kind === 'sing') {
      glideVoice([p[1] * shift, p[4] * shift, p[6] * shift, p[5] * shift, p[7] * shift], 0.24, 0.18, 0.60);
    } else if (kind === 'spook') {
      glideVoice([p[7] * shift, p[2] * shift, p[0] * shift], 0.12, 0.18, 0.50);
    } else {
      var curiosity = (moodState && moodState.curiosity) || 0.5;
      var a = p[baseIdx] * shift;
      var b = p[Math.max(0, Math.min(p.length - 1, baseIdx + (curiosity > 0.5 ? 2 : -1)))] * shift;
      glideVoice([a, b], 0.18, 0.08, 0.12);
    }
  }

  function playTone(index, velocity, moodState, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var now = audioCtx.currentTime;
    var idx = Math.max(0, index) % chimeScale.length;
    if (now - lastPlayed[idx] < 0.12) return;
    lastPlayed[idx] = now;

    var osc = audioCtx.createOscillator();
    var nG = audioCtx.createGain();
    var base = chimeScale[idx];

    var fear = (moodState && moodState.fear) || 0;
    var choir = nightChoir ? 1 : 0;

    var bend = (choir ? -22 : 0) + (Math.random() - 0.5) * 8;
    osc.frequency.value = base + bend;
    osc.type = (fear > 0.55 || choir) ? 'triangle' : 'sine';

    var vol = Math.min(0.11, velocity * (choir ? 0.06 : 0.09));
    nG.gain.setValueAtTime(0.0001, now);
    nG.gain.linearRampToValueAtTime(vol, now + 0.03);
    nG.gain.exponentialRampToValueAtTime(0.0001, now + (choir ? 2.0 : 1.3));

    osc.connect(nG);
    nG.connect(masterGain);
    osc.start(now);
    osc.stop(now + (choir ? 2.1 : 1.4));

    earState.selfResonance = Math.min(1, earState.selfResonance + 0.06);
  }

  /* ---------------- Entry 072-B: Strummed Gossamer Harp Strings ---------------- */
  var harpScale = [
    146.83, 164.81, 196.00, 220.00, 246.94, // D3..B3 (deep warm fundamentals at bottom of screen)
    293.66, 329.63, 392.00, 440.00, 493.88, // D4..B4 (mid harp range)
    587.33, 659.25, 783.99, 880.00          // D5..A5 (shimmering high strings at top of screen)
  ];
  var lastHarpPluck = 0;

  function pluckGossamerString(yNorm, intensity, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var nowMs = performance.now();
    if (nowMs - lastHarpPluck < 75) return;
    lastHarpPluck = nowMs;

    var now = audioCtx.currentTime;
    var clampedY = Math.max(0, Math.min(1, 1.0 - (yNorm || 0.5)));
    var idx = Math.min(harpScale.length - 1, Math.floor(clampedY * harpScale.length));
    var shift = nightChoir ? 0.75 : 1.0;
    var freq = harpScale[idx] * shift;

    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var filter = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    // Quick pluck filter envelope (simulating a warm finger/pick brushing a silk harp string)
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5.0, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.4, now + 0.45);

    var vol = Math.min(0.14, 0.05 + (intensity || 0.5) * 0.08);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.2);
    osc2.stop(now + 1.2);

    earState.selfResonance = Math.min(1, earState.selfResonance + 0.14);
  }

  /* ---------------- Entry 071-A: Direct-Hit Non-Newtonian Crystal Tink ---------------- */
  var lastCrystalTink = 0;
  function playCrystalTink(nightChoir) {
    if (!audioActive || !audioCtx) return;
    var nowMs = performance.now();
    if (nowMs - lastCrystalTink < 280) return;
    lastCrystalTink = nowMs;

    var now = audioCtx.currentTime;
    var shift = nightChoir ? 0.75 : 1.0;
    // High-Q glassy ping (1318.5Hz E6) that melts into a warm low thaw tone (329.6Hz E4)
    var pingOsc = audioCtx.createOscillator();
    var pingGain = audioCtx.createGain();
    pingOsc.type = 'sine';
    pingOsc.frequency.setValueAtTime(1318.51 * shift, now);
    pingOsc.frequency.exponentialRampToValueAtTime(659.25 * shift, now + 0.18);

    pingGain.gain.setValueAtTime(0.0001, now);
    pingGain.gain.linearRampToValueAtTime(0.11, now + 0.006);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    pingOsc.connect(pingGain);
    pingGain.connect(masterGain);
    pingOsc.start(now);
    pingOsc.stop(now + 0.26);

    earState.selfResonance = Math.min(1, earState.selfResonance + 0.18);
  }

  /* ---------------- Entry 070-B: Gossamer Lasso / Trap Chimes ---------------- */
  function playTrapChime(stage, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var shift = nightChoir ? 0.75 : 1.0;
    if (stage === 'weld') {
      glideVoice([440 * shift, 554.37 * shift, 659.25 * shift], 0.13, 0.14, 0.32);
    } else if (stage === 'fluster') {
      // High-register playful bell tones ([659, 739, 880])
      var notes = [659.25, 739.99, 880.00];
      var pick = notes[Math.floor(Math.random() * notes.length)] * shift;
      glideVoice([pick, pick * 1.122], 0.09, 0.09, 0.18);
    } else if (stage === 'escape') {
      glideVoice([440 * shift, 554.37 * shift, 659.25 * shift, 880.00 * shift], 0.14, 0.17, 0.45);
    }
  }

  /* ---------------- Fluid Contextual Offline Interpreter (No Forced Command Hijacking!) ---------------- */
  function interpretContextualFallback(rawText) {
    var clean = (' ' + rawText.toLowerCase().trim() + ' ');
    var mem = global.FeyMemory || null;
    var sm = (mem && mem.selfModel) || {};
    var som = sm.somatic || {};
    var playEnergy = typeof sm.playEnergy === 'number' ? sm.playEnergy : 0.65;
    var mischief = (mem && mem.mood) ? mem.mood.mischief : 0.35;
    var isSleepy = som.posture === 'cozy-doze' || playEnergy < 0.42;

    // 1. Secret Echo Bloom unlock ("plink")
    if (clean.indexOf(' plink') !== -1 || clean.indexOf('echo bloom') !== -1) {
      return {
        tag: 'plink',
        form: 'flower',
        formStrength: 0.68,
        hueShift: 42,
        thought: 'echo bloom waking in golden petals',
        moodDelta: { curiosity: 0.35, mischief: 0.25, fear: -0.2 }
      };
    }

    // 2. Check negation context ("don't", "not", "stop", "no ", "never", "tired")
    var hasNegation = /\b(don't|dont|not|no|stop|never|quit|wait|tired|sleepy)\b/.test(clean);
    var isQuestion = /\?/.test(rawText) || /\b(what|why|how|who|where|can you|do you|are you)\b/.test(clean) || earState.intent === 'question';

    // 3. Connect dots with soft visual forms & creature agency (mood-dependent, never rigid!)
    if (hasNegation && /\b(dance|spin|move|fast|play|zoom)\b/.test(clean)) {
      return {
        tag: 'calm',
        form: 'crescent',
        formStrength: 0.52,
        hueShift: -18,
        thought: 'settling gently to rest with you',
        moodDelta: { calm: 0.35, mischief: -0.15 }
      };
    }

    if (/\b(heart|love|hug|sweet|warm|kind|miss you|daughter|wife|family)\b/.test(clean)) {
      var heartForm = Math.random() < 0.72 ? 'heart' : 'flower';
      return {
        tag: 'affection',
        form: heartForm,
        formStrength: 0.48 + Math.random() * 0.24,
        hueShift: -32,
        thought: 'warming my lanterns around your voice',
        moodDelta: { calm: 0.30, curiosity: 0.20, fear: -0.30 }
      };
    }

    if (/\b(face|eyes|look|see me|hello|hi|hey|peekaboo|here i am)\b/.test(clean)) {
      return {
        tag: 'beckon',
        form: 'eyes',
        formStrength: 0.55 + Math.random() * 0.18,
        hueShift: 22,
        thought: 'peering close to meet your eyes',
        moodDelta: { curiosity: 0.32, calm: 0.12 }
      };
    }

    if (/\b(water|ocean|wave|current|river|wind|flow|float|swim|sea)\b/.test(clean)) {
      return {
        tag: 'calm',
        form: 'wave',
        formStrength: 0.55 + Math.random() * 0.20,
        hueShift: 18,
        thought: 'drifting along a warm glowing current',
        moodDelta: { calm: 0.28, curiosity: 0.18 }
      };
    }

    if (/\b(butterfly|bird|wings|fly|flutter|angel|sky)\b/.test(clean)) {
      return {
        tag: 'conversing',
        form: 'wings',
        formStrength: 0.58 + Math.random() * 0.18,
        hueShift: 38,
        thought: 'opening light wings to flutter',
        moodDelta: { curiosity: 0.25, mischief: 0.20 }
      };
    }

    if (/\b(cat|kitty|kitten|purr|meow)\b/.test(clean)) {
      return {
        tag: 'affection',
        form: 'cat',
        formStrength: 0.62,
        hueShift: 16,
        thought: 'curling up with soft cat ears',
        moodDelta: { calm: 0.25, mischief: 0.22 }
      };
    }

    if (/\b(star|twinkle|moon|night|dream|sleep|lullaby|magic|sparkle)\b/.test(clean)) {
      var nightForm = /\b(moon|sleep|lullaby|tired|rest|night)\b/.test(clean) ? 'crescent' : 'star';
      return {
        tag: nightForm === 'crescent' ? 'calm' : 'sing',
        form: nightForm,
        formStrength: 0.52 + Math.random() * 0.22,
        hueShift: nightForm === 'crescent' ? -16 : 36,
        thought: nightForm === 'crescent' ? 'folding into a soft night crescent' : 'shimmering like a small star',
        moodDelta: { calm: 0.26, curiosity: 0.22 }
      };
    }

    if (/\b(dance|spin|twirl|play|party|wiggle|boogie|spiral)\b/.test(clean)) {
      // Agency: if sleepy, don't obey blindly—lazily sway instead!
      if (isSleepy && Math.random() < 0.70) {
        return {
          tag: 'calm',
          form: 'crescent',
          formStrength: 0.44,
          hueShift: 10,
          thought: 'a little too cozy to spin just yet',
          moodDelta: { calm: 0.20, mischief: 0.08 }
        };
      }
      // Vary playfully between dance, wings, infinity, or cheeky tease!
      var roll = Math.random();
      if (roll < 0.45) {
        return {
          tag: 'dance',
          form: 'spiral',
          formStrength: 0.45 + Math.random() * 0.25,
          hueShift: 55,
          thought: 'catching your rhythm in a bright spiral',
          moodDelta: { mischief: 0.30, curiosity: 0.22 }
        };
      } else if (roll < 0.78) {
        return {
          tag: 'conversing',
          form: 'infinity',
          formStrength: 0.52,
          hueShift: 40,
          thought: 'looping softly in a figure eight',
          moodDelta: { mischief: 0.22, curiosity: 0.24 }
        };
      } else {
        return {
          tag: 'tease',
          form: 'wings',
          formStrength: 0.48,
          hueShift: 48,
          thought: 'fluttering sideways to tease you',
          moodDelta: { mischief: 0.35, curiosity: 0.18 }
        };
      }
    }

    if (/\b(boo|scary|shoo|go away|hide|boom)\b/.test(clean)) {
      var resSpook = resolveProsodyContradiction('spook', { fear: 0.35, mischief: 0.2 }, -75);
      return {
        tag: resSpook.tag,
        form: resSpook.tag === 'tease' ? 'eyes' : 'none',
        formStrength: resSpook.tag === 'tease' ? 0.50 : 0.0,
        hueShift: resSpook.hueShift,
        thought: resSpook.tag === 'tease' ? 'hearing the smile under your scolding' : 'darting wide with startled sparks',
        moodDelta: resSpook.moodDelta
      };
    }

    if (isQuestion) {
      return {
        tag: 'conversing',
        form: Math.random() < 0.65 ? 'question' : 'eyes',
        formStrength: 0.48 + Math.random() * 0.18,
        hueShift: 24,
        thought: 'tilting softly to wonder with you',
        moodDelta: { curiosity: 0.28, calm: 0.08 }
      };
    }

    // General conversational reply — stay mostly organic cloud or gentle listening eyes!
    return {
      tag: 'conversing',
      form: Math.random() < 0.35 ? 'eyes' : 'none',
      formStrength: 0.34,
      hueShift: earState.intent === 'playful' ? 28 : 12,
      thought: '',
      moodDelta: { curiosity: 0.12, calm: 0.08 }
    };
  }

  /* ---------------- Web Speech + LM Studio Context-First Evaluation ---------------- */
  async function evaluateTranscriptVibe(text, isFinal) {
    var trimmed = (text || '').trim();
    if (!trimmed) return;
    var clean = (' ' + trimmed.toLowerCase() + ' ');
    earState.lastHeardWords = trimmed.slice(-56);

    // 1. Interim speech (still speaking): NEVER hijack with rigid keyword triggers!
    // Just show subtle live transcript while Layer 1 waveform prosody dances in real time.
    if (!isFinal) {
      if (typeof onVibeEventCallback === 'function') {
        onVibeEventCallback({
          type: 'speech',
          tag: earState.intent || 'speech',
          word: '',
          transcript: earState.lastHeardWords,
          hueShift: 0,
          moodDelta: { curiosity: 0.02 }
        });
      }
      return;
    }

    // 2. Finalized phrase: Try LM Studio FIRST (with full conversational + somatic context!)
    if (clean !== lastLlmTranscript && trimmed.length >= 2) {
      lastLlmTranscript = clean;
      var llmResult = await askLMStudioVibe(trimmed);
      if (llmResult && (llmResult.thought || llmResult.tag || llmResult.form)) {
        var resolvedLlm = resolveProsodyContradiction(
          llmResult.tag || 'conversing',
          llmResult.moodDelta || { curiosity: 0.18 },
          typeof llmResult.hueShift === 'number' ? llmResult.hueShift : 20
        );
        wordCooldownTime = performance.now();
        earState.lastVibeTag = resolvedLlm.tag;
        phraseContour.length = 0;
        if (typeof onVibeEventCallback === 'function') {
          onVibeEventCallback({
            type: 'word',
            source: 'lmstudio',
            tag: resolvedLlm.tag,
            form: llmResult.form || 'none',
            formStrength: typeof llmResult.formStrength === 'number' ? llmResult.formStrength : 0.55,
            word: trimmed.split(/\s+/)[0],
            fullUtterance: trimmed,
            transcript: llmResult.thought
              ? ('"' + earState.lastHeardWords + '" → ' + llmResult.thought + resolvedLlm.ironyNote)
              : (earState.lastHeardWords + resolvedLlm.ironyNote),
            thought: llmResult.thought || '',
            hueShift: resolvedLlm.hueShift,
            moodDelta: resolvedLlm.moodDelta,
            customNotes: Array.isArray(llmResult.notes) ? llmResult.notes : null
          });
        }
        return;
      }

      // 3. Offline Contextual Fallback (Fluid, mood-aware dot-connector — never forced!)
      var fb = interpretContextualFallback(trimmed);
      wordCooldownTime = performance.now();
      earState.lastVibeTag = fb.tag;
      if (fb.tag !== 'conversing') phraseContour.length = 0;

      if (typeof onVibeEventCallback === 'function') {
        onVibeEventCallback({
          type: fb.thought ? 'word' : 'speech',
          source: 'context',
          tag: fb.tag,
          form: fb.form || 'none',
          formStrength: fb.formStrength || 0,
          word: trimmed.split(/\s+/)[0],
          fullUtterance: trimmed,
          transcript: fb.thought
            ? ('"' + earState.lastHeardWords + '" → ' + fb.thought)
            : earState.lastHeardWords,
          thought: fb.thought || '',
          hueShift: fb.hueShift || 10,
          moodDelta: fb.moodDelta || { curiosity: 0.10, calm: 0.06 }
        });
      }
    }
  }

  function startSpeechRecognition() {
    if (speechMode !== 'browser') return;
    var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || speechPermissionDenied) {
      earState.speechApiActive = false;
      return;
    }
    if (recognition) return;
    try {
      recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = function () {
        earState.speechApiActive = true;
      };

      recognition.onresult = function (event) {
        var interim = '';
        var finalTxt = '';
        for (var i = event.resultIndex; i < event.results.length; i++) {
          var t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTxt += t + ' ';
          else interim += t + ' ';
        }
        if (finalTxt.trim()) {
          evaluateTranscriptVibe(finalTxt, true);
        } else if (interim.trim()) {
          evaluateTranscriptVibe(interim, false);
        }
      };

      recognition.onerror = function (e) {
        if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) {
          speechPermissionDenied = true;
          earState.speechApiActive = false;
        }
      };

      recognition.onend = function () {
        recognition = null;
        var isHttpOrigin = location.protocol === 'http:' || location.protocol === 'https:';
        if (micActive && isHttpOrigin && !speechPermissionDenied) {
          setTimeout(function () {
            if (micActive && !recognition) {
              startSpeechRecognition();
            }
          }, 300);
        } else {
          earState.speechApiActive = false;
        }
      };

      recognition.start();
    } catch (e) {
      recognition = null;
      earState.speechApiActive = false;
    }
  }

  function stopSpeechRecognition() {
    earState.speechApiActive = false;
    if (recognition) {
      var rec = recognition;
      recognition = null;
      try { rec.stop(); } catch (e) {}
    }
  }

  function stopHostedRecognition() {
    cloudCaptureActive = false;
    cloudPendingBlob = null;
    if (cloudCaptureTimer) clearTimeout(cloudCaptureTimer);
    cloudCaptureTimer = null;
    if (cloudRecorder && cloudRecorder.state !== 'inactive') {
      try { cloudRecorder.stop(); } catch (e) {}
    }
    cloudRecorder = null;
  }

  async function transcribeHostedChunk(blob) {
    if (!blob || blob.size < 1200 || !hostedAsrEndpoint) return;
    if (blob.size > 2 * 1024 * 1024) return;
    if (cloudRequestBusy) {
      cloudPendingBlob = blob;
      return;
    }
    cloudRequestBusy = true;
    try {
      var response = await fetch(hostedAsrEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'application/octet-stream' },
        body: blob
      });
      if (!response.ok) throw new Error('Whisper service returned ' + response.status);
      var result = await response.json();
      var text = (result && result.text || '').trim();
      if (text && text !== cloudLastTranscript) {
        cloudLastTranscript = text;
        evaluateTranscriptVibe(text, true);
      }
    } catch (e) {
      if (typeof onVibeEventCallback === 'function') {
        onVibeEventCallback({ type: 'speech-status', message: 'Hosted words paused; check the Whisper service connection.' });
      }
    } finally {
      cloudRequestBusy = false;
      if (cloudCaptureActive && cloudPendingBlob) {
        var nextBlob = cloudPendingBlob;
        cloudPendingBlob = null;
        transcribeHostedChunk(nextBlob);
      }
    }
  }

  function startHostedRecognition() {
    stopSpeechRecognition();
    if (!hostedAsrEndpoint || !micStream || !micStream.active || !global.MediaRecorder) return false;
    cloudCaptureActive = true;
    try {
      var options = {};
      ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].some(function (type) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) {
          options.mimeType = type;
          return true;
        }
        return false;
      });
      function capturePhrase() {
        if (!cloudCaptureActive) return;
        try {
          cloudRecorder = new MediaRecorder(micStream, options);
          var phraseBlob = null;
          cloudRecorder.ondataavailable = function (event) {
            if (event.data && event.data.size) phraseBlob = event.data;
          };
          cloudRecorder.onstop = function () {
            if (phraseBlob && cloudCaptureActive) transcribeHostedChunk(phraseBlob);
            cloudRecorder = null;
            if (cloudCaptureActive) cloudCaptureTimer = setTimeout(capturePhrase, 120);
          };
          cloudRecorder.start();
          cloudCaptureTimer = setTimeout(function () {
            if (cloudRecorder && cloudRecorder.state === 'recording') cloudRecorder.stop();
          }, 4500);
        } catch (e) {
          cloudCaptureActive = false;
          if (typeof onVibeEventCallback === 'function') {
            onVibeEventCallback({ type: 'speech-status', message: 'This browser could not start hosted audio recording.' });
          }
        }
      }
      capturePhrase();
      return true;
    } catch (e) {
      stopHostedRecognition();
      return false;
    }
  }

  function setSpeechMode(mode) {
    if (mode !== 'browser' && mode !== 'cloud') return false;
    if (mode === 'cloud' && !hostedAsrEndpoint) return false;
    speechMode = mode;
    if (mode === 'cloud') {
      stopSpeechRecognition();
      if (micActive && !startHostedRecognition()) return false;
    } else {
      stopHostedRecognition();
      if (micActive) startSpeechRecognition();
    }
    return true;
  }

  async function startMic() {
    try {
      initAudio();
      checkLMStudio();
      if (!micStream || !micStream.active) {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false
          },
          video: false
        });
        var source = audioCtx.createMediaStreamSource(micStream);
        micAnalyzer = audioCtx.createAnalyser();
        micAnalyzer.fftSize = 1024;
        micAnalyzer.smoothingTimeConstant = 0.65;
        source.connect(micAnalyzer);
        freqData = new Uint8Array(micAnalyzer.frequencyBinCount);
        timeData = new Float32Array(micAnalyzer.fftSize);
      } else {
        micStream.getAudioTracks().forEach(function (t) { t.enabled = true; });
      }
      micActive = true;
      earState.on = true;
      speechPermissionDenied = false;
      if (speechMode === 'cloud') startHostedRecognition();
      else startSpeechRecognition();
      return true;
    } catch (e) {
      micActive = false;
      earState.on = false;
      return false;
    }
  }

  function stopMic() {
    micActive = false;
    earState.on = false;
    earState.level = 0;
    earState.voiceBand = 0;
    earState.whisperBand = 0;
    earState.syllablePulse = 0;
    earState.tonality = 0;
    earState.pitchSlope = 0;
    stopSpeechRecognition();
    stopHostedRecognition();
    if (micStream) {
      micStream.getAudioTracks().forEach(function (t) { t.enabled = false; });
    }
  }

  /* ---------------- Layer 1: Continuous Vocal Presence, Prosody & Melodic Contour ---------------- */
  function updateMic() {
    earState.selfResonance *= 0.92;
    earState.syllablePulse *= 0.86;
    if (!micActive || !micAnalyzer) {
      earState.level *= 0.9;
      earState.energy *= 0.92;
      earState.voiceBand *= 0.9;
      earState.whisperBand *= 0.9;
      earState.tonality *= 0.9;
      earState.pitchSlope *= 0.9;
      return earState;
    }

    var now = performance.now();

    micAnalyzer.getFloatTimeDomainData(timeData);
    var sumSq = 0;
    for (var i = 0; i < timeData.length; i++) {
      sumSq += timeData[i] * timeData[i];
    }
    var rms = Math.sqrt(sumSq / timeData.length);
    var gatedRms = Math.max(0, rms - 0.008);
    var prevEnergy = earState.energy;
    earState.level = Math.min(1, gatedRms * 4.2);
    earState.energy += (earState.level - earState.energy) * 0.18;

    micAnalyzer.getByteFrequencyData(freqData);
    var sampleRate = (audioCtx && audioCtx.sampleRate) ? audioCtx.sampleRate : 44100;
    var binHz = sampleRate / micAnalyzer.fftSize;

    var vSum = 0, vCount = 0;
    var wSum = 0, wCount = 0;
    var peakBin = 4, peakVal = 0;
    var voiceEnergySum = 0;

    for (var b = 2; b < 240 && b < freqData.length; b++) {
      var rawByte = Math.max(0, freqData[b] - 24);
      var v = rawByte / 231;
      if (b >= 2 && b <= 68) {
        vSum += v;
        vCount++;
        if (b >= 3 && b <= 28) {
          voiceEnergySum += v;
          if (v > peakVal) {
            peakVal = v;
            peakBin = b;
          }
        }
      } else if (b >= 85 && b <= 240) {
        wSum += v;
        wCount++;
      }
    }

    // Formant crest ratio distinguishes real human vocal cords from flat room/fan noise!
    var spectralCrest = peakVal / Math.max(0.04, voiceEnergySum / 26);
    var vocalClarity = spectralCrest > 1.35 ? 1.25 : 0.65;

    var rawVoice = vCount ? Math.min(1, (vSum / vCount) * 2.5 * vocalClarity) : 0;
    var rawWhisper = wCount ? Math.min(1, (wSum / wCount) * 2.8) : 0;

    earState.voiceBand += (rawVoice - earState.voiceBand) * 0.26;
    earState.whisperBand += (rawWhisper - earState.whisperBand) * 0.24;

    // Detect syllable onset peaks so every spoken syllable sends a physical pulse into the swarm
    if (earState.level > prevEnergy + 0.06 && earState.voiceBand > 0.12 && now - lastSyllablePeak > 125) {
      lastSyllablePeak = now;
      syllableTimestamps.push(now);
      earState.syllablePulse = Math.min(1, 0.45 + earState.voiceBand * 0.65);
    }
    while (syllableTimestamps.length && now - syllableTimestamps[0] > 2000) {
      syllableTimestamps.shift();
    }
    earState.cadence = Math.min(1, syllableTimestamps.length / 6.5);

    // Pitch Contour & Melodic Phrase Recording
    if (peakVal > 0.14 && earState.voiceBand > 0.11) {
      var prevBinVal = Math.max(0, freqData[Math.max(1, peakBin - 1)] - 24) / 231;
      var nextBinVal = Math.max(0, freqData[Math.min(freqData.length - 1, peakBin + 1)] - 24) / 231;
      var denom = (prevBinVal - 2 * peakVal + nextBinVal);
      var deltaBin = denom !== 0 ? 0.5 * (prevBinVal - nextBinVal) / denom : 0;
      var estHz = (peakBin + Math.max(-0.5, Math.min(0.5, deltaBin))) * binHz;

      earState.dominantHz += (estHz - earState.dominantHz) * 0.28;
      var norm = Math.max(0, Math.min(1, (peakBin - 2) / 24));
      earState.pitchNorm += (norm - earState.pitchNorm) * 0.20;

      // Record note into phraseContour so the Feyling can sing back your exact vocal melody!
      if (phraseContour.length === 0 || Math.abs(phraseContour[phraseContour.length - 1] - earState.dominantHz) > 18) {
        phraseContour.push(earState.dominantHz);
        if (phraseContour.length > 16) phraseContour.shift();
      }

      pitchHistory.push({ t: now, hz: earState.dominantHz });
      if (pitchHistory.length > 26) pitchHistory.shift();

      if (pitchHistory.length >= 8) {
        var firstHalf = 0, secondHalf = 0;
        var half = Math.floor(pitchHistory.length / 2);
        var meanHz = 0;
        for (var p = 0; p < pitchHistory.length; p++) {
          meanHz += pitchHistory[p].hz;
          if (p < half) firstHalf += pitchHistory[p].hz;
          else secondHalf += pitchHistory[p].hz;
        }
        meanHz /= pitchHistory.length;
        firstHalf /= half;
        secondHalf /= (pitchHistory.length - half);

        var rawSlope = (secondHalf - firstHalf) / Math.max(120, meanHz);
        earState.pitchSlope = Math.max(-1, Math.min(1, rawSlope * 3.5));

        var variance = 0;
        for (var q = 0; q < pitchHistory.length; q++) {
          var diff = pitchHistory[q].hz - meanHz;
          variance += diff * diff;
        }
        var stdDev = Math.sqrt(variance / pitchHistory.length);
        var steady = stdDev < 15 && spectralCrest > 1.80 ? 1.0 : 0.0;
        earState.tonality += (steady - earState.tonality) * 0.15;
      }

      if (earState.tonality > 0.52 && earState.cadence < 0.42) {
        earState.intent = 'humming';
        humFrames++;
      } else if (earState.pitchSlope > 0.20) {
        earState.intent = 'question';
        humFrames = 0;
      } else if (earState.pitchSlope < -0.18 && earState.cadence < 0.42) {
        earState.intent = 'soothe';
        humFrames = 0;
      } else if (earState.cadence >= 0.48) {
        earState.intent = 'playful';
        humFrames = 0;
      } else {
        earState.intent = 'speaking';
        humFrames = 0;
      }
    } else if (earState.whisperBand > 0.13) {
      earState.intent = 'whisper';
      humFrames = 0;
    } else {
      humFrames = Math.max(0, humFrames - 1);
      earState.tonality *= 0.90;
      if (earState.energy < 0.04) {
        earState.intent = 'listening';
      }
    }

    return earState;
  }

  /* ---------------- Quantum Fourth-Wall Audio: Glass Knock & Phase Shimmer ---------------- */
  var lastGlassKnock = 0;
  function playGlassKnock(nightChoir) {
    if (!audioActive || !audioCtx) return;
    var nowMs = performance.now();
    if (nowMs - lastGlassKnock < 750) return;
    lastGlassKnock = nowMs;

    var shift = nightChoir ? 0.8 : 1.0;
    [0, 145].forEach(function (delayMs, idx) {
      setTimeout(function () {
        if (!audioActive || !audioCtx) return;
        var t = audioCtx.currentTime;
        var osc = audioCtx.createOscillator();
        var filter = audioCtx.createBiquadFilter();
        var g = audioCtx.createGain();

        osc.type = 'sine';
        var startHz = (idx === 0 ? 920 : 1080) * shift;
        osc.frequency.setValueAtTime(startHz, t);
        osc.frequency.exponentialRampToValueAtTime(startHz * 0.42, t + 0.045);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(startHz * 1.1, t);
        filter.Q.setValueAtTime(6.0, t);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

        osc.connect(filter);
        filter.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.085);
      }, delayMs);
    });
  }

  function playPortalPhase(direction, nightChoir) {
    if (!audioActive || !audioCtx) return;
    var shift = nightChoir ? 0.75 : 1.0;
    if (direction === 'out') {
      // Ascending quantum shimmer as it phases through the glass boundary
      glideVoice([329.63 * shift, 493.88 * shift, 659.25 * shift, 880.00 * shift], 0.12, 0.14, 0.45);
    } else {
      // Warm descending splash as it returns inside the window
      glideVoice([739.99 * shift, 554.37 * shift, 440.00 * shift, 329.63 * shift], 0.13, 0.15, 0.45);
    }
  }

  function onVibeEvent(cb) {
    onVibeEventCallback = cb;
  }

  // Gentle background heartbeat: keeps LM Studio online status synced & recovers if LM Studio restarts
  setInterval(function () {
    if (!lmStudioConfig.busy) {
      checkLMStudio(true);
    }
  }, 25000);

  global.FeyVoice = {
    pentatonic: pentatonic,
    chimeScale: chimeScale,
    ear: earState,
    lmStudio: lmStudioConfig,
    initAudio: initAudio,
    suspendAudio: suspendAudio,
    isAudioActive: function () { return audioActive; },
    isMicActive: function () { return micActive; },
    updatePan: updatePan,
    setCradlePurr: setCradlePurr,
    playShiverSigh: playShiverSigh,
    playSupernovaBloom: playSupernovaBloom,
    playReunionChime: playReunionChime,
    playGlassKnock: playGlassKnock,
    playPortalPhase: playPortalPhase,
    glideVoice: glideVoice,
    playHarmonyWithUser: playHarmonyWithUser,
    echoPhraseContour: echoPhraseContour,
    playExpressiveBurst: playExpressiveBurst,
    playTone: playTone,
    pluckGossamerString: pluckGossamerString,
    playCrystalTink: playCrystalTink,
    playTrapChime: playTrapChime,
    startMic: startMic,
    stopMic: stopMic,
    speechMode: function () { return speechMode; },
    hostedSpeechAvailable: function () { return !!hostedAsrEndpoint && !!global.MediaRecorder; },
    setSpeechMode: setSpeechMode,
    updateMic: updateMic,
    checkLMStudio: checkLMStudio,
    triggerSubconsciousDream: triggerSubconsciousDream,
    sendTextVibe: function (txt) { return evaluateTranscriptVibe(txt, true); },
    onVibeEvent: onVibeEvent,
    getHumFrames: function () { return humFrames; }
  };
})(window);

