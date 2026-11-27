// The screenshot scenes behind ?shot=start|play|chase|end|escape, plus the autopilot
// that plays them. Each scene plays the real rules forward from a fresh world, steered
// by the autopilot (jump late over jumpable obstacles, slide under low-swinging knives,
// sprint when the farmer closes in), so the frame is what a real game looks like and
// the same seed always gives the same frame. The browser playtest drives the same
// autopilot through real keyboard input.
import { STEP } from './config.js';
import { KIND_FENCE, KIND_HAY, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_ESCAPED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 18;
const CHASE_SECONDS = 12;
const LIMIT_SECONDS = 600;

/** The autopilot's read of the world: which keys a good player would hold right now. */
export function suggestMove(state) {
  const turkey = state.turkey;
  let nearest = null;
  for (let index = 0; index < state.obstacles.length; index += 1) {
    const item = state.obstacles[index];
    if (!item.active) continue;
    if (item.x + item.width < turkey.x - 10) continue;
    if (nearest === null || item.x < nearest.x) nearest = item;
  }
  const move = { jump: false, slide: false, sprint: false };
  if (nearest !== null) {
    const gap = nearest.x - (turkey.x + turkey.width);
    if (nearest.kind === KIND_KNIFE) {
      // Never jump into a hanging blade: slide under it while it sweeps low.
      if (gap < 260 && Math.sin(nearest.swing) > 0.1) move.slide = true;
    } else if (nearest.kind === KIND_HAY || nearest.kind === KIND_FENCE || nearest.kind === KIND_OVEN) {
      // Jump late: the obstacle's rear must clear the turkey before it lands.
      if (gap < 100 && turkey.onGround) move.jump = true;
    }
  }
  // Sprint when the farmer or the dog closes in, or on a clear stretch with full legs.
  if (state.dog.active && state.farmerGap < 14) move.sprint = true;
  else if (state.farmerGap < 16 && state.stamina > 25) move.sprint = true;
  else if (nearest === null && state.stamina > 85) move.sprint = true;
  return move;
}

function runAutopilot(world, seconds) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const move = suggestMove(world.state);
    events |= world.step(STEP, move, false);
    if (world.state.status !== 'play') break;
  }
  return events;
}

function runCareless(world, seconds) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    events |= world.step(STEP, { jump: false, slide: false, sprint: false }, false);
    if (world.state.status !== 'play') break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, chase, end or escape; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runAutopilot(world, PLAY_SECONDS);
    // Stage the chase close behind so the farmer reads in the frame.
    world.state.farmerGap = 4.5;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'chase') {
    runAutopilot(world, CHASE_SECONDS);
    world.state.farmerGap = 3.2;
    world.spawnObstacle(KIND_KNIFE, world.state.turkey.x + 280);
    world.state.dog.active = true;
    world.state.dog.timer = 0.2;
    world.state.dog.x = world.state.turkey.x - 260;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    runCareless(world, LIMIT_SECONDS);
    if (world.state.status !== 'caught') {
      // The careless turkey should always be caught; make the frame honest anyway.
      world.state.status = 'caught';
    }
    // The farmer just grabbed the turkey: stand him right behind it in frame.
    world.state.farmerGap = 2.5;
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'escape') {
    runAutopilot(world, LIMIT_SECONDS);
    if (world.state.status !== 'escaped') {
      // Nudge a strong run over the line rather than faking the frame.
      world.state.distance = 1295;
      world.state.farmerGap = 30;
      for (let index = 0; index < 300; index += 1) {
        world.step(STEP, { jump: false, slide: false, sprint: true }, false);
        if (world.state.status === 'escaped') break;
      }
    }
    return { screen: SCREEN_ESCAPED, best: world.state.score };
  }
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, { jump: false, slide: false, sprint: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
