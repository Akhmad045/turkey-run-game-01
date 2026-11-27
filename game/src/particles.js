// Pooled particles: dust kicked up by running feet, feathers bursting off a hit,
// autumn leaves drifting in the forest, sparks spitting from an oven, river splash.
// One fixed pool, allocated once; step() moves and fades them, dead slots are reused.

const POOL_SIZE = 128;

const KINDS = {
  dust: { count: 1, life: [0.4, 0.8], speed: [20, 70], size: [4, 9], gravity: -30, colors: ['#c9a227', '#b08d2a', '#d8c9a3'] },
  feather: { count: 1, life: [0.9, 1.6], speed: [40, 140], size: [5, 10], gravity: 60, colors: ['#f5f0e6', '#e8a33c', '#a0522d'] },
  leaf: { count: 1, life: [1.2, 2.4], speed: [15, 50], size: [6, 11], gravity: 45, colors: ['#d2691e', '#e8a33c', '#c1443c', '#6a994e'] },
  spark: { count: 1, life: [0.3, 0.7], speed: [60, 180], size: [3, 6], gravity: -120, colors: ['#ffd97a', '#ff9f1c', '#e85d04'] },
  splash: { count: 1, life: [0.5, 1.0], speed: [80, 220], size: [3, 7], gravity: 320, colors: ['#7ec8e3', '#2a6f97', '#e8f6ff'] },
};

export function createParticles() {
  const pool = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, color: '#fff', gravity: 0, spin: 0, angle: 0 });
  }
  let cursor = 0;

  function spawnOne(kind, x, y, random) {
    const def = KINDS[kind] || KINDS.dust;
    const slot = pool[cursor];
    cursor = (cursor + 1) % POOL_SIZE;
    const angle = random() * Math.PI * 2;
    const speed = def.speed[0] + random() * (def.speed[1] - def.speed[0]);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = Math.sin(angle) * speed - speed * 0.4;
    slot.maxLife = def.life[0] + random() * (def.life[1] - def.life[0]);
    slot.life = slot.maxLife;
    slot.size = def.size[0] + random() * (def.size[1] - def.size[0]);
    slot.color = def.colors[Math.floor(random() * def.colors.length)];
    slot.gravity = def.gravity;
    slot.spin = (random() - 0.5) * 8;
    slot.angle = random() * Math.PI * 2;
  }

  /** Burst `n` particles of `kind` at (x, y). `random` defaults to Math.random. */
  function burst(kind, x, y, n, random = Math.random) {
    for (let i = 0; i < n; i += 1) spawnOne(kind, x, y, random);
  }

  function step(dt) {
    for (let index = 0; index < POOL_SIZE; index += 1) {
      const p = pool[index];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
    }
  }

  function count() {
    let n = 0;
    for (let index = 0; index < POOL_SIZE; index += 1) if (pool[index].active) n += 1;
    return n;
  }

  return { burst, step, count, pool };
}
