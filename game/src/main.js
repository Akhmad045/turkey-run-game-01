// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, caught and escaped.
// ?seed=N fixes the run's pattern. ?shot=start|play|chase|end|escape (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__turkey exposes the live state and the
// autopilot's suggestion so a playtest can drive the real game through real keys.
import { BEST_KEY, CONFIG, STEP } from './config.js';
import { createRandom } from './random.js';
import { createParticles } from './particles.js';
import {
  createWorld, EVENT_CAUGHT, EVENT_DOG, EVENT_ESCAPED, EVENT_FEATHER,
  EVENT_HIT, EVENT_NEAR_MISS, EVENT_PHASE, EVENT_PICKUP,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_ESCAPED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot, suggestMove } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const particles = createParticles();
const renderer = createRenderer(canvas, particles);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let sparkTimer = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    particles.pool.forEach((p) => { p.active = false; });
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.ensure();
    audio.gobble();
    audio.startMusic();
    announce(`Playing. ${CONFIG.lives} lives. Run 1300 metres to the river.`);
  }

  function endGame(escaped) {
    screen = escaped ? SCREEN_ESCAPED : SCREEN_OVER;
    audio.stopMusic();
    if (escaped) {
      audio.win();
      particles.burst('splash', world.state.turkey.x + 30, world.state.turkey.y + 40, 24);
      announce(`Escaped! Score ${Math.floor(world.state.score)}. Best ${Math.floor(best)}.`);
    } else {
      audio.caught();
      particles.burst('feather', world.state.turkey.x + 30, world.state.turkey.y + 20, 18);
      announce(`Caught for dinner at ${Math.floor(world.state.distance)} metres. Score ${Math.floor(world.state.score)}.`);
    }
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.setMuted(!muted);
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    // On a menu screen a jump press (Space / Up / W) also starts the game,
    // as the panels promise; in play the jump is read by step() instead.
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_ESCAPED) {
      if ((actions & ACTION_CONFIRM) || input.takeJump()) startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.stopMusic();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      audio.startMusic();
      announce('Playing.');
    }
  }

  function react(events) {
    const t = world.state.turkey;
    if (events & EVENT_HIT) {
      audio.thud();
      particles.burst('feather', t.x + 30, t.y + 20, 14);
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_PICKUP) {
      audio.pickup(world.state.combo);
      particles.burst('dust', t.x + 30, t.y + t.height, 4);
    }
    if (events & EVENT_FEATHER) {
      audio.phaseFanfare();
      particles.burst('feather', t.x + 30, t.y + 10, 10);
      announce('Feather shield! Nothing can stop you for a moment.');
    }
    if (events & EVENT_NEAR_MISS) {
      audio.nearMiss();
      announce('Near miss! +25.');
    }
    if (events & EVENT_PHASE) {
      audio.phaseFanfare();
      announce(`Now entering the ${['Barnyard', 'Cornfield', 'Forest', 'Riverbank'][world.state.phase]}.`);
    }
    if (events & EVENT_DOG) {
      audio.bark();
      announce('The farm dog is loose!');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { jump: false, slide: false, sprint: false }, true);
      particles.step(STEP);
      return;
    }
    const move = {
      jump: input.takeJump(),
      slide: input.slideHeld(),
      sprint: input.sprintHeld(),
    };
    const events = world.step(STEP, move, false);
    react(events);
    // Oven sparks and running dust, from the world as it stands.
    sparkTimer -= STEP;
    if (sparkTimer <= 0) {
      sparkTimer = 0.12;
      for (const item of world.state.obstacles) {
        if (item.active && item.kind === 2 && item.x > 0 && item.x < 1280) {
          particles.burst('spark', item.x + item.width / 2, item.y + 40, 2);
        }
      }
      if (world.state.turkey.onGround && screen === SCREEN_PLAY) {
        particles.burst('dust', world.state.turkey.x + 10, world.state.turkey.y + world.state.turkey.height, 1);
      }
    }
    particles.step(STEP);
    if (events & EVENT_ESCAPED) endGame(true);
    else if (events & EVENT_CAUGHT) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { muted });
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch up unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.stopMusic();
      announce('Paused.');
    }
  });

  // The playtest's handle: live state, the screen, the autopilot's suggestion,
  // and a way to start the game exactly as a player would.
  window.__turkey = {
    get state() { return world.state; },
    get screen() { return screen; },
    get best() { return best; },
    suggest() { return suggestMove(world.state); },
    start: startGame,
  };

  announce('Turkey Run. Press Space or click to run for your life.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
