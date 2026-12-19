import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../state/world.json', import.meta.url);
const now = new Date();
const roles = ['scout', 'weaver', 'sentinel'];

function createWorld() {
  return {
    schemaVersion: 1,
    tick: 0,
    updatedAt: null,
    seed: 49734321,
    phase: 'waking',
    mood: { curiosity: 0.56, fear: 0.12, mischief: 0.38, calm: 0.72 },
    cohesion: 0.5,
    motes: Array.from({ length: 48 }, (_, i) => {
      const angle = i * 2.399963229728653;
      const radius = 0.08 + (i % 8) * 0.012;
      return {
        id: i,
        role: roles[i % roles.length],
        x: clamp(0.5 + Math.cos(angle) * radius),
        y: clamp(0.5 + Math.sin(angle) * radius),
        vx: Math.cos(angle + Math.PI / 2) * 0.002,
        vy: Math.sin(angle + Math.PI / 2) * 0.002,
        curiosity: 0.35 + ((i * 17) % 60) / 100,
        bond: 0.25 + ((i * 23) % 65) / 100
      };
    }),
    observations: []
  };
}

function clamp(n, low = 0, high = 1) { return Math.max(low, Math.min(high, n)); }
function wrap(n) { return (n % 1 + 1) % 1; }
function rngFor(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let n = value;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

let world;
try { world = JSON.parse(await readFile(path, 'utf8')); }
catch { world = createWorld(); }
if (!Array.isArray(world.motes) || world.motes.length === 0) world = createWorld();

const previous = world.updatedAt ? Date.parse(world.updatedAt) : now.getTime() - 300000;
const elapsed = Math.max(300000, now.getTime() - (Number.isFinite(previous) ? previous : now.getTime()));
const steps = Math.max(1, Math.min(12, Math.floor(elapsed / 300000)));

for (let step = 0; step < steps; step++) {
  const random = rngFor((world.seed + world.tick * 2654435761) >>> 0);
  world.tick++;
  world.mood.curiosity = clamp(world.mood.curiosity + (random() - 0.49) * 0.08);
  world.mood.fear = clamp(world.mood.fear + (random() - 0.55) * 0.035);
  world.mood.mischief = clamp(world.mood.mischief + (random() - 0.47) * 0.055);
  world.mood.calm = clamp(world.mood.calm + (random() - 0.52) * 0.045);

  let centerX = 0, centerY = 0;
  for (const mote of world.motes) { centerX += mote.x; centerY += mote.y; }
  centerX /= world.motes.length; centerY /= world.motes.length;

  let spread = 0;
  for (const mote of world.motes) {
    const dx = centerX - mote.x, dy = centerY - mote.y;
    const distance = Math.hypot(dx, dy) || 0.001;
    const direction = mote.role === 'scout' ? 1 : mote.role === 'sentinel' ? -0.42 : 0.24;
    const swirl = mote.role === 'weaver' ? 1 : mote.role === 'sentinel' ? -0.22 : 0.38;
    const push = 0.0007 + world.mood.curiosity * 0.0008;
    mote.vx = mote.vx * 0.91 + (dx / distance * direction - dy * swirl) * push + (random() - 0.5) * 0.0016;
    mote.vy = mote.vy * 0.91 + (dy / distance * direction + dx * swirl) * push + (random() - 0.5) * 0.0016;
    const speed = Math.hypot(mote.vx, mote.vy) || 1;
    if (speed > 0.009) { mote.vx *= 0.009 / speed; mote.vy *= 0.009 / speed; }
    mote.x = wrap(mote.x + mote.vx);
    mote.y = wrap(mote.y + mote.vy);
    mote.curiosity = clamp(mote.curiosity + (random() - 0.5) * 0.04);
    mote.bond = clamp(mote.bond + (distance < 0.22 ? 0.004 : -0.001));
    spread += distance;
  }
  world.cohesion = clamp(1 - spread / world.motes.length * 1.4);
  world.phase = world.cohesion > 0.78 ? 'nesting' : world.mood.mischief > 0.64 ? 'playing' : world.mood.fear > 0.48 ? 'startled' : 'wandering';
  world.seed = (world.seed + Math.floor(random() * 0x7fffffff)) >>> 0;
}

world.updatedAt = now.toISOString();
world.observations = Array.isArray(world.observations) ? world.observations : [];
world.observations.push({ tick: world.tick, at: world.updatedAt, phase: world.phase, cohesion: Number(world.cohesion.toFixed(3)) });
world.observations = world.observations.slice(-36);
await writeFile(path, `${JSON.stringify(world, null, 2)}\n`, 'utf8');
console.log(`Terrarium tick ${world.tick}: ${world.phase}, cohesion ${world.cohesion.toFixed(3)}`);

