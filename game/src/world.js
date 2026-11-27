// The game's rules and state, with no drawing and no browser in it: the turkey, the
// chasing farmer and his dog, the pool of obstacles and pickups, spawning, collisions,
// score, combo, stamina, phases and the win/lose verdicts. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.

import { CONFIG, ESCAPE_DISTANCE, FIELD, PHASES, PX_PER_M, TURKEY } from './config.js';

export const KIND_HAY = 0;
export const KIND_FENCE = 1;
export const KIND_OVEN = 2;
export const KIND_KNIFE = 3;
export const KIND_MUD = 4;
export const KIND_CORN = 5;
export const KIND_GOLDEN = 6;
export const KIND_FEATHER = 7;
export const KIND_PIE = 8;

/** True for the kinds that live in the obstacle pool (they can hurt or slow the turkey). */
export function isObstacleKind(kind) {
  return kind <= KIND_MUD;
}

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_FEATHER = 4;
export const EVENT_CAUGHT = 8;
export const EVENT_ESCAPED = 16;
export const EVENT_PHASE = 32;
export const EVENT_DOG = 64;
export const EVENT_NEAR_MISS = 128;
export const EVENT_PIE = 256;

const POOL_OBSTACLES = 24;
const POOL_PICKUPS = 24;

/** Dimensions of each obstacle kind: width, height above the ground (0 = flat). */
const OBSTACLE_SIZE = {
  [KIND_HAY]: { width: 70, height: 64 },
  [KIND_FENCE]: { width: 46, height: 84 },
  [KIND_OVEN]: { width: 80, height: 96 },
  [KIND_KNIFE]: { width: 60, height: 0 },
  [KIND_MUD]: { width: 120, height: 18 },
};

/** The swinging carving knife: a blade hanging from a branch, its tip sweeping low. */
const KNIFE = {
  bladeWidth: 26,
  bladeHeight: 70,
  topBase: 420,
  swingAmp: 80,
  swingSpeed: 2.2,
};

const PICKUP_POINTS = {
  [KIND_CORN]: 10,
  [KIND_GOLDEN]: 50,
  [KIND_FEATHER]: 0,
  [KIND_PIE]: 0,
};

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const turkey = {
    x: TURKEY.x,
    y: FIELD.groundY - TURKEY.standHeight,
    width: TURKEY.width,
    height: TURKEY.standHeight,
    vy: 0,
    onGround: true,
    sliding: false,
    slideTimer: 0,
    invulnerable: 0,
    feather: 0,
    stumble: 0,
  };
  const obstacles = [];
  for (let index = 0; index < POOL_OBSTACLES; index += 1) {
    obstacles.push({ active: false, kind: KIND_HAY, x: 0, y: 0, width: 0, height: 0, swing: 0, counted: false, nearMiss: false });
  }
  const pickups = [];
  for (let index = 0; index < POOL_PICKUPS; index += 1) {
    pickups.push({ active: false, kind: KIND_CORN, x: 0, y: 0, width: 0, height: 0, bob: 0 });
  }
  const dog = { active: false, timer: 0, duration: 5, x: 0 };
  const state = {
    turkey, obstacles, pickups, dog,
    score: 0, lives: CONFIG.lives, distance: 0, speed: 0,
    farmerGap: CONFIG.farmer.startGap, stamina: CONFIG.stamina.max, sprinting: false,
    combo: 1, comboTimer: 0, phase: 0, elapsed: 0,
    obstacleTimer: 1.2, pickupTimer: 1.6, status: 'play', inMud: false,
  };

  function reset() {
    turkey.x = TURKEY.x;
    turkey.y = FIELD.groundY - TURKEY.standHeight;
    turkey.height = TURKEY.standHeight;
    turkey.vy = 0;
    turkey.onGround = true;
    turkey.sliding = false;
    turkey.slideTimer = 0;
    turkey.invulnerable = 0;
    turkey.feather = 0;
    turkey.stumble = 0;
    for (const item of obstacles) item.active = false;
    for (const item of pickups) item.active = false;
    dog.active = false;
    dog.timer = 0;
    state.score = 0;
    state.lives = CONFIG.lives;
    state.distance = 0;
    state.speed = 0;
    state.farmerGap = CONFIG.farmer.startGap;
    state.stamina = CONFIG.stamina.max;
    state.sprinting = false;
    state.combo = 1;
    state.comboTimer = 0;
    state.phase = 0;
    state.elapsed = 0;
    state.obstacleTimer = 1.2;
    state.pickupTimer = 1.6;
    state.status = 'play';
    state.inMud = false;
  }

  function freeSlot(pool) {
    for (let index = 0; index < pool.length; index += 1) {
      if (!pool[index].active) return pool[index];
    }
    return null;
  }

  /** Put an obstacle of `kind` at world x (its left edge). Returns the slot, or null. */
  function spawnObstacle(kind, x) {
    const item = freeSlot(obstacles);
    if (item === null) return null;
    const size = OBSTACLE_SIZE[kind];
    item.active = true;
    item.kind = kind;
    item.x = x;
    item.width = size.width;
    item.height = size.height;
    item.y = FIELD.groundY - size.height;
    item.swing = kind === KIND_KNIFE ? -Math.PI / 2 : 0;
    item.counted = false;
    item.nearMiss = false;
    return item;
  }

  /** Put a pickup of `kind` at (x, y). Returns the slot, or null. */
  function spawnPickup(kind, x, y) {
    const item = freeSlot(pickups);
    if (item === null) return null;
    item.active = true;
    item.kind = kind;
    item.x = x;
    item.y = y;
    item.width = 34;
    item.height = 34;
    item.bob = random() * Math.PI * 2;
    return item;
  }

  function pickObstacleKind() {
    const roll = random();
    const phase = state.phase;
    if (roll < 0.26) return KIND_HAY;
    if (roll < 0.48) return KIND_FENCE;
    if (roll < 0.66) return KIND_OVEN;
    if (roll < 0.84) return KIND_KNIFE;
    if (phase >= 1 && roll < 0.92) return KIND_MUD;
    return KIND_HAY;
  }

  function pickPickupKind() {
    const roll = random();
    if (roll < 0.52) return KIND_CORN;
    if (roll < 0.64) return KIND_GOLDEN;
    if (roll < 0.84) return KIND_FEATHER;
    return KIND_PIE;
  }

  function spawnFromTimers(dt) {
    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0) {
      const kind = pickObstacleKind();
      // Fair spacing: a knife needs a clear landing zone after it and before
      // it, or the turkey would have to jump and slide at the same instant.
      // If the previous obstacle is still too close to the spawn point, wait.
      let rightmost = null;
      for (let index = 0; index < obstacles.length; index += 1) {
        const item = obstacles[index];
        if (item.active && (rightmost === null || item.x > rightmost.x)) rightmost = item;
      }
      const spawnX = FIELD.width + 40 + random() * 40;
      const neededGap = (kind === KIND_KNIFE || (rightmost !== null && rightmost.kind === KIND_KNIFE)) ? 520 : 340;
      if (rightmost !== null && spawnX - rightmost.x < neededGap) {
        state.obstacleTimer += 0.35;
      } else {
        // Spawn just past the right edge: a wide x jitter would let two obstacles
        // bunch up closer than one jump covers, so keep the jitter small.
        spawnObstacle(kind, spawnX);
        // A corn arc over a jumpable obstacle teaches the jump; otherwise flat corn.
        if ((kind === KIND_HAY || kind === KIND_FENCE || kind === KIND_OVEN) && random() < 0.55) {
          const baseX = FIELD.width + 40;
          for (let i = 0; i < 3; i += 1) {
            spawnPickup(KIND_CORN, baseX + 30 + i * 44, FIELD.groundY - 150 + Math.abs(i - 1) * 36);
          }
        }
        // The interval always exceeds one jump's air time, so the turkey can land
        // and jump again before the next obstacle arrives.
        const interval = PHASES[state.phase].spawnInterval;
        state.obstacleTimer += interval * (0.9 + random() * 0.25);
      }
    }
    state.pickupTimer -= dt;
    if (state.pickupTimer <= 0) {
      const kind = pickPickupKind();
      const high = random() < 0.4;
      spawnPickup(kind, FIELD.width + 40, high ? FIELD.groundY - 170 : FIELD.groundY - 44);
      state.pickupTimer += 1.7 + random() * 0.9;
    }
  }

  function phaseFor(distance) {
    let phase = 0;
    for (let index = 0; index < PHASES.length; index += 1) {
      if (distance >= PHASES[index].distance) phase = index;
    }
    return phase;
  }

  function loseLife(events) {    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    turkey.stumble = TURKEY.stumbleTime;
    turkey.invulnerable = TURKEY.invulnerable;
    if (state.lives <= 0) {
      state.status = 'caught';
      return events | EVENT_HIT | EVENT_CAUGHT;
    }
    return events | EVENT_HIT;
  }

  function knifeBlade(item) {
    const top = KNIFE.topBase + Math.sin(item.swing) * KNIFE.swingAmp;
    return {
      x: item.x + (item.width - KNIFE.bladeWidth) / 2,
      y: top,
      width: KNIFE.bladeWidth,
      height: KNIFE.bladeHeight,
    };
  }

  /**
   * One fixed step. `input` is { jump (pressed this step), slide (held), sprint (held) }.
   * With `harmless` set (the title screen's backdrop) things scroll but nothing touches
   * the turkey and nothing scores.
   */
  function step(dt, input, harmless) {
    if (state.status !== 'play') return 0;
    let events = 0;
    state.elapsed += dt;

    // --- turkey vertical motion ---
    if (input.jump && turkey.onGround && !turkey.sliding) {
      turkey.vy = -TURKEY.jumpVelocity;
      turkey.onGround = false;
    }
    if (!turkey.onGround) {
      turkey.vy += TURKEY.gravity * dt;
      turkey.y += turkey.vy * dt;
      if (turkey.y >= FIELD.groundY - turkey.height) {
        turkey.y = FIELD.groundY - turkey.height;
        turkey.vy = 0;
        turkey.onGround = true;
      }
    }
    if (input.slide && turkey.onGround && turkey.slideTimer <= 0) {
      turkey.sliding = true;
      turkey.slideTimer = TURKEY.slideTime;
      turkey.height = TURKEY.slideHeight;
      turkey.y = FIELD.groundY - turkey.height;
    }
    if (turkey.slideTimer > 0) {
      turkey.slideTimer -= dt;
      if (turkey.slideTimer <= 0) {
        turkey.sliding = false;
        turkey.height = TURKEY.standHeight;
        turkey.y = FIELD.groundY - turkey.height;
      }
    }
    if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - dt);
    if (turkey.feather > 0) turkey.feather = Math.max(0, turkey.feather - dt);
    if (turkey.stumble > 0) turkey.stumble = Math.max(0, turkey.stumble - dt);

    // --- mud check (from where things stand now) before speed is set ---
    state.inMud = false;
    for (let index = 0; index < obstacles.length; index += 1) {
      const item = obstacles[index];
      if (item.active && item.kind === KIND_MUD && overlaps(turkey, item)) {
        state.inMud = true;
        break;
      }
    }

    // --- speed, stamina, distance ---
    const phase = PHASES[state.phase];
    let speedM = CONFIG.speed.base + phase.speedBonus;
    // Sprint needs a little stamina in the tank to start; once going it runs dry.
    if (input.sprint && state.stamina > CONFIG.stamina.engage && turkey.stumble <= 0) {
      state.sprinting = true;
    }
    if (!input.sprint || state.stamina <= 0) state.sprinting = false;
    const sprinting = state.sprinting;
    if (sprinting) {
      speedM += CONFIG.speed.sprintBonus;
      state.stamina = Math.max(0, state.stamina - CONFIG.stamina.drain * dt);
    } else {
      state.stamina = Math.min(CONFIG.stamina.max, state.stamina + CONFIG.stamina.refill * dt);
    }
    if (turkey.feather > 0) speedM += CONFIG.speed.featherBonus;
    if (turkey.stumble > 0) speedM = CONFIG.speed.stumble;
    else if (state.inMud) speedM = Math.min(speedM, CONFIG.speed.mud);
    state.speed = speedM;
    if (!harmless) {
      state.distance += speedM * dt;
      state.score += speedM * dt;
    }
    const scrollPx = speedM * PX_PER_M * dt;

    // --- farmer chase ---
    const farmerSpeed = CONFIG.farmer.baseSpeed + CONFIG.farmer.perPhase * state.phase
      + (dog.active ? CONFIG.farmer.dogBonus : 0);
    if (!harmless) {
      state.farmerGap += (speedM - farmerSpeed) * dt;
      state.farmerGap = Math.min(CONFIG.farmer.maxGap, state.farmerGap);
      if (state.farmerGap <= 0) {
        state.farmerGap = 0;
        state.status = 'caught';
        return events | EVENT_CAUGHT;
      }
    }

    // --- phases and the farm dog ---
    if (!harmless) {
      const nextPhase = phaseFor(state.distance);
      if (nextPhase !== state.phase) {
        state.phase = nextPhase;
        events |= EVENT_PHASE;
        dog.active = true;
        dog.timer = 0;
        dog.x = turkey.x - state.farmerGap * PX_PER_M - 60;
        events |= EVENT_DOG;
      }
    }
    if (dog.active) {
      dog.timer += dt;
      dog.x += (speedM * PX_PER_M + 60) * dt;
      if (dog.timer > 0.35 && state.farmerGap < 8 && turkey.invulnerable <= 0 && turkey.feather <= 0 && !harmless) {
        dog.active = false;
        events = loseLife(events);
        if (state.status !== 'play') return events;
      } else if (dog.timer > dog.duration || dog.x > turkey.x + turkey.width + 400) {
        dog.active = false;
      }
    }

    // --- combo clock ---
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    if (!harmless) spawnFromTimers(dt);

    // --- obstacles: scroll, swing, collide ---
    for (let index = 0; index < obstacles.length; index += 1) {
      const item = obstacles[index];
      if (!item.active) continue;
      item.x -= scrollPx;
      if (item.kind === KIND_KNIFE) item.swing += KNIFE.swingSpeed * dt;
      if (item.x + item.width < -80) {
        item.active = false;
        continue;
      }
      if (harmless) continue;
      const box = item.kind === KIND_KNIFE ? knifeBlade(item) : item;
      if (item.kind === KIND_MUD) continue;
      // Near-miss tracking: airborne over the obstacle, close above its top.
      const xOverlap = item.x < turkey.x + turkey.width && item.x + item.width > turkey.x;
      if (xOverlap && !turkey.onGround && !item.nearMiss) {
        // clearance < 0 means the turkey's feet are above the obstacle's top;
        // a small gap is a near miss.
        const clearance = (turkey.y + turkey.height) - box.y;
        if (clearance < 0 && -clearance < CONFIG.nearMissGap) item.nearMiss = true;
      }
      if (item.x + item.width < turkey.x && !item.counted) {
        item.counted = true;
        if (item.nearMiss) {
          state.score += CONFIG.nearMissPoints;
          events |= EVENT_NEAR_MISS;
        }
      }
      if (!overlaps(turkey, box)) continue;
      if (turkey.invulnerable > 0 || turkey.feather > 0) {
        // A shielded turkey smashes straight through: the obstacle is gone.
        item.active = false;
        continue;
      }
      item.active = false;
      events = loseLife(events);
      if (state.status !== 'play') return events;
    }

    // --- pickups: scroll, bob, collect ---
    for (let index = 0; index < pickups.length; index += 1) {
      const item = pickups[index];
      if (!item.active) continue;
      item.x -= scrollPx;
      item.bob += dt * 4;
      if (item.x + item.width < -40) {
        item.active = false;
        continue;
      }
      if (harmless || !overlaps(turkey, item)) continue;
      item.active = false;
      if (item.kind === KIND_FEATHER) {
        turkey.feather = CONFIG.featherTime;
        turkey.invulnerable = Math.max(turkey.invulnerable, CONFIG.featherTime);
        events |= EVENT_FEATHER;
      } else if (item.kind === KIND_PIE) {
        state.lives = Math.min(CONFIG.lives, state.lives + 1);
        events |= EVENT_PIE | EVENT_PICKUP;
      } else {
        const points = PICKUP_POINTS[item.kind] * state.combo;
        state.score += points;
        state.combo = Math.min(CONFIG.combo.max, state.combo + 1);
        state.comboTimer = CONFIG.combo.window;
        events |= EVENT_PICKUP;
      }
    }

    // --- escape ---
    if (!harmless && state.distance >= ESCAPE_DISTANCE) {
      state.status = 'escaped';
      state.score += state.lives * CONFIG.escapeBonusPerLife;
      return events | EVENT_ESCAPED;
    }
    return events;
  }

  reset();
  return { state, reset, step, spawnObstacle, spawnPickup, knifeBlade };
}
