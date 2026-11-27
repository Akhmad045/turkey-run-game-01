// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is canvas-drawn original art: an autumn farm in four phases, a
// running turkey, a chasing farmer and his dog, ovens, swinging carving knives, pickups,
// particles, and the HUD. Animation is driven by the world's own elapsed time and
// distance, so a staged screenshot is deterministic.
import { FIELD, FONT, PALETTE, PHASES, PX_PER_M, TURKEY } from './config.js';
import { KIND_CORN, KIND_FENCE, KIND_FEATHER, KIND_GOLDEN, KIND_HAY, KIND_KNIFE, KIND_MUD, KIND_OVEN, KIND_PIE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_ESCAPED = 'escaped';

const LIFE_SIZE = 22;
const LIFE_GAP = 8;

/** Deterministic hash for scenery placement: same index, same tuft, every run. */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createRenderer(canvas, particles) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  // ---- scenery ----

  function drawSky(state) {
    const phase = PHASES[state.phase];
    const top = PALETTE.skyTop[phase.sky];
    const bottom = PALETTE.skyBottom[phase.sky];
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Low autumn sun.
    const sunX = 1050;
    const sunY = 150;
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(sunX, sunY, 52, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 217, 122, 0.25)';
    context.beginPath();
    context.arc(sunX, sunY, 78, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds, keyed to elapsed time so shots are repeatable.
    context.fillStyle = PALETTE.cloud;
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 317 + state.elapsed * 12) % 1500) - 110;
      const cy = 70 + i * 38;
      context.beginPath();
      context.ellipse(cx, cy, 64, 18, 0, 0, Math.PI * 2);
      context.ellipse(cx + 44, cy + 6, 44, 14, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Distant birds.
    context.strokeStyle = 'rgba(40, 26, 18, 0.7)';
    context.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const bx = ((i * 431 + state.elapsed * 26) % 1400) - 60;
      const by = 120 + i * 46;
      const flap = Math.sin(state.elapsed * 6 + i * 2) * 5;
      context.beginPath();
      context.moveTo(bx - 12, by);
      context.quadraticCurveTo(bx - 4, by - 8 - flap, bx, by);
      context.quadraticCurveTo(bx + 4, by - 8 - flap, bx + 12, by);
      context.stroke();
    }
  }

  function drawHills(state) {
    const scroll = state.distance * PX_PER_M;
    const phase = PHASES[state.phase];
    // Far hills.
    context.fillStyle = PALETTE.hillFar[phase.sky];
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      const y = FIELD.groundY - 90 - hash(Math.floor((x + scroll * 0.2) / 80)) * 70;
      context.lineTo(x, y);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    // Near hills with the phase's landmarks: barn, corn rows, pines, river reeds.
    context.fillStyle = PALETTE.hillNear[phase.sky];
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 64) {
      const y = FIELD.groundY - 34 - hash(Math.floor((x + scroll * 0.45) / 64) + 50) * 34;
      context.lineTo(x, y);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    drawLandmarks(state, scroll);
  }

  function drawLandmarks(state, scroll) {
    const phase = state.phase;
    const spacing = 560;
    const offset = -(scroll * 0.45 % spacing);
    for (let i = -1; i < 4; i += 1) {
      const x = offset + i * spacing;
      if (phase === 0) drawBarn(x, FIELD.groundY - 118);
      else if (phase === 1) drawCornRow(x, FIELD.groundY - 110);
      else if (phase === 2) drawPines(x, FIELD.groundY - 130);
      else drawReeds(x, FIELD.groundY - 96);
    }
  }

  function drawBarn(x, y) {
    context.fillStyle = '#a63d2f';
    context.fillRect(x, y, 120, 88);
    context.fillStyle = '#7d2b20';
    context.beginPath();
    context.moveTo(x - 8, y);
    context.lineTo(x + 60, y - 44);
    context.lineTo(x + 128, y);
    context.closePath();
    context.fill();
    context.strokeStyle = '#fdf6e3';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x + 44, y + 88);
    context.lineTo(x + 44, y + 40);
    context.lineTo(x + 76, y + 40);
    context.lineTo(x + 76, y + 88);
    context.stroke();
    context.beginPath();
    context.moveTo(x + 44, y + 40);
    context.lineTo(x + 76, y + 88);
    context.moveTo(x + 76, y + 40);
    context.lineTo(x + 44, y + 88);
    context.stroke();
  }

  function drawCornRow(x, y) {
    for (let i = 0; i < 6; i += 1) {
      const cx = x + i * 22;
      const sway = Math.sin(cx * 0.05) * 4;
      context.strokeStyle = '#7d9b3a';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(cx, y + 80);
      context.lineTo(cx + sway, y);
      context.stroke();
      context.fillStyle = '#f2c94c';
      context.beginPath();
      context.ellipse(cx + sway + 6, y + 30, 6, 14, 0.3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPines(x, y) {
    for (let i = 0; i < 3; i += 1) {
      const px = x + i * 52;
      const h = 90 + hash(i * 7 + Math.floor(x)) * 40;
      context.fillStyle = '#2d5a3d';
      context.beginPath();
      context.moveTo(px - 26, y + 100);
      context.lineTo(px, y + 100 - h);
      context.lineTo(px + 26, y + 100);
      context.closePath();
      context.fill();
      context.fillStyle = '#5e3a1a';
      context.fillRect(px - 5, y + 100, 10, 14);
    }
  }

  function drawReeds(x, y) {
    for (let i = 0; i < 7; i += 1) {
      const rx = x + i * 18;
      const h = 40 + hash(i * 3 + Math.floor(x)) * 34;
      context.strokeStyle = i % 2 ? '#4c956c' : '#6a994e';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(rx, y + 66);
      context.lineTo(rx + 4, y + 66 - h);
      context.stroke();
    }
    // The river itself, glinting at the ground line.
    context.fillStyle = 'rgba(126, 200, 227, 0.85)';
    context.fillRect(x, FIELD.groundY - 8, 180, 8);
  }

  function drawGround(state) {
    const phase = PHASES[state.phase];
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.dirt;
    context.fillRect(0, FIELD.groundY + 46, FIELD.width, FIELD.height - FIELD.groundY - 46);
    // Grass strip at the top of the ground.
    context.fillStyle = PALETTE.grass[phase.sky];
    context.fillRect(0, FIELD.groundY, FIELD.width, 14);
    // Scrolling grass tufts and pebbles, keyed to distance.
    const scroll = state.distance * PX_PER_M;
    for (let i = 0; i < 40; i += 1) {
      const gx = ((i * 97 - scroll) % 1400 + 1400) % 1400 - 60;
      const gy = FIELD.groundY + 18 + hash(i) * 62;
      context.strokeStyle = PALETTE.grass[phase.sky];
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(gx, gy);
      context.lineTo(gx - 4, gy - 9);
      context.moveTo(gx + 3, gy);
      context.lineTo(gx + 6, gy - 8);
      context.stroke();
    }
  }

  // ---- actors ----

  function drawTurkey(state) {
    const t = state.turkey;
    const cx = t.x + t.width / 2;
    const base = t.y + t.height;
    const runCycle = state.distance * 2.4;
    const legSwing = t.onGround ? Math.sin(runCycle) * 10 : 6;
    const bob = t.onGround ? Math.abs(Math.sin(runCycle)) * -3 : 0;
    // Blink while invulnerable after a hit; glow gold while the feather shield holds.
    if (t.invulnerable > 0 && t.feather <= 0 && Math.floor(t.invulnerable * 10) % 2 === 0) return;
    if (t.feather > 0) {
      context.fillStyle = 'rgba(255, 215, 0, 0.25)';
      context.beginPath();
      context.arc(cx, base - 34, 52, 0, Math.PI * 2);
      context.fill();
    }
    const bodyY = base - 30 + bob;
    // Tail fan.
    for (let i = 0; i < 5; i += 1) {
      const angle = -Math.PI / 2 + (i - 2) * 0.42;
      context.fillStyle = PALETTE.turkeyTail[i % PALETTE.turkeyTail.length];
      context.beginPath();
      context.moveTo(cx - 14, bodyY + 6);
      context.quadraticCurveTo(
        cx - 14 + Math.cos(angle) * 52, bodyY + 6 + Math.sin(angle) * 52,
        cx - 14 + Math.cos(angle) * 62, bodyY + 6 + Math.sin(angle) * 62,
      );
      context.quadraticCurveTo(cx - 6, bodyY + 2, cx - 14, bodyY + 6);
      context.fill();
    }
    // Legs.
    context.strokeStyle = PALETTE.turkeyLeg;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx - 6, bodyY + 12);
    context.lineTo(cx - 6 + legSwing, base + 2);
    context.moveTo(cx + 8, bodyY + 12);
    context.lineTo(cx + 8 - legSwing, base + 2);
    context.stroke();
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(cx + 4, bodyY, 30, 24, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx + 4, bodyY + 8, 26, 16, 0, 0, Math.PI);
    context.fill();
    // Wing.
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx + 2, bodyY - 2, 16, 10, -0.3 + (t.onGround ? Math.sin(runCycle) * 0.15 : -0.6), 0, Math.PI * 2);
    context.fill();
    // Neck, head, beak, wattle.
    const headX = cx + 26;
    const headY = bodyY - 30 + bob * 0.5;
    context.strokeStyle = PALETTE.turkeyBody;
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(cx + 16, bodyY - 12);
    context.quadraticCurveTo(cx + 28, bodyY - 22, headX, headY + 6);
    context.stroke();
    context.fillStyle = PALETTE.turkeyHead;
    context.beginPath();
    context.arc(headX, headY, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyBeak;
    context.beginPath();
    context.moveTo(headX + 8, headY - 2);
    context.lineTo(headX + 20, headY + 3);
    context.lineTo(headX + 8, headY + 6);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.turkeyWattle;
    context.beginPath();
    context.ellipse(headX + 6, headY + 12, 4, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Eye — wide with panic.
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(headX + 3, headY - 4, 3.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1c1410';
    context.beginPath();
    context.arc(headX + 4, headY - 4, 1.8, 0, Math.PI * 2);
    context.fill();
    // Sliding pose: body low and stretched.
    if (t.sliding) {
      context.fillStyle = 'rgba(28, 20, 16, 0.25)';
      context.beginPath();
      context.ellipse(cx, base + 2, 34, 5, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFarmer(state) {
    const gapPx = state.farmerGap * PX_PER_M;
    const fx = state.turkey.x - gapPx - 70;
    if (fx < -160) return;
    const runCycle = state.distance * 2.4 + 1.3;
    const legSwing = Math.sin(runCycle) * 12;
    const bob = Math.abs(Math.sin(runCycle)) * -3;
    const base = FIELD.groundY;
    const bodyY = base - 52 + bob;
    // Legs (overalls).
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(fx + 22, bodyY + 22);
    context.lineTo(fx + 22 + legSwing, base);
    context.moveTo(fx + 38, bodyY + 22);
    context.lineTo(fx + 38 - legSwing, base);
    context.stroke();
    // Body: red shirt + overalls.
    context.fillStyle = PALETTE.farmerShirt;
    roundRect(fx + 8, bodyY - 6, 44, 34, 8);
    context.fill();
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(fx + 14, bodyY + 8, 32, 22);
    // Pitchfork arm, reaching forward.
    context.strokeStyle = '#8a5a2b';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(fx + 44, bodyY + 2);
    context.lineTo(fx + 78, bodyY - 26);
    context.stroke();
    context.strokeStyle = '#d7dce3';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(fx + 78, bodyY - 26);
    context.lineTo(fx + 88, bodyY - 40);
    context.moveTo(fx + 82, bodyY - 24);
    context.lineTo(fx + 92, bodyY - 36);
    context.stroke();
    // Head with straw hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(fx + 30, bodyY - 20, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(fx + 30, bodyY - 28, 24, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(fx + 18, bodyY - 44, 24, 16);
    // Angry moustache + eyes.
    context.strokeStyle = '#3a2a18';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(fx + 24, bodyY - 14);
    context.lineTo(fx + 36, bodyY - 14);
    context.stroke();
    context.fillStyle = '#1c1410';
    context.fillRect(fx + 24, bodyY - 26, 3, 3);
    context.fillRect(fx + 33, bodyY - 26, 3, 3);
  }

  function drawDog(state) {
    const dog = state.dog;
    if (!dog.active) return;
    const runCycle = state.elapsed * 14;
    const legSwing = Math.sin(runCycle) * 9;
    const base = FIELD.groundY;
    const x = dog.x;
    const bodyY = base - 26;
    context.strokeStyle = PALETTE.dog;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x + 8, bodyY + 8);
    context.lineTo(x + 8 + legSwing, base);
    context.moveTo(x + 34, bodyY + 8);
    context.lineTo(x + 34 - legSwing, base);
    context.stroke();
    context.fillStyle = PALETTE.dog;
    context.beginPath();
    context.ellipse(x + 22, bodyY, 24, 13, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(x + 46, bodyY - 10, 11, 0, Math.PI * 2);
    context.fill();
    // Floppy ear + snout + tongue.
    context.fillStyle = '#4a2f16';
    context.beginPath();
    context.ellipse(x + 40, bodyY - 14, 5, 9, 0.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyWattle;
    context.fillRect(x + 54, bodyY - 8, 10, 4);
    // Tail wagging.
    context.strokeStyle = PALETTE.dog;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, bodyY - 6);
    context.quadraticCurveTo(x - 12, bodyY - 20, x - 6 + Math.sin(runCycle * 1.6) * 6, bodyY - 26);
    context.stroke();
  }

  // ---- obstacles & pickups ----

  function drawHay(item) {
    context.fillStyle = PALETTE.hay;
    roundRect(item.x, item.y, item.width, item.height, 10);
    context.fill();
    context.fillStyle = PALETTE.hayDark;
    context.fillRect(item.x, item.y + 16, item.width, 5);
    context.fillRect(item.x, item.y + 40, item.width, 5);
    context.strokeStyle = PALETTE.hayDark;
    context.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const sx = item.x + 10 + i * 13;
      context.beginPath();
      context.moveTo(sx, item.y + 4);
      context.lineTo(sx + 4, item.y + item.height - 4);
      context.stroke();
    }
  }

  function drawFence(item) {
    context.fillStyle = PALETTE.fence;
    context.fillRect(item.x + 4, item.y, 10, item.height);
    context.fillRect(item.x + item.width - 14, item.y, 10, item.height);
    context.fillRect(item.x, item.y + 14, item.width, 9);
    context.fillRect(item.x, item.y + 44, item.width, 9);
    context.fillStyle = '#a06a35';
    context.fillRect(item.x, item.y + 14, item.width, 3);
  }

  function drawOven(item, state) {
    // Heat shimmer glow behind the oven.
    const flicker = Math.sin(state.elapsed * 11) * 0.5 + 0.5;
    context.fillStyle = `rgba(255, 123, 36, ${0.14 + flicker * 0.12})`;
    context.beginPath();
    context.arc(item.x + item.width / 2, item.y + item.height / 2, 78, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.oven;
    roundRect(item.x, item.y, item.width, item.height, 8);
    context.fill();
    // Open door, glowing orange inside.
    context.fillStyle = PALETTE.ovenGlow;
    roundRect(item.x + 12, item.y + 34, item.width - 24, 44, 5);
    context.fill();
    context.fillStyle = '#ffd97a';
    context.fillRect(item.x + 20, item.y + 44, item.width - 40, 6);
    // Flames licking out of the door.
    for (let i = 0; i < 3; i += 1) {
      const fx = item.x + 20 + i * 20;
      const fh = 12 + Math.sin(state.elapsed * 13 + i * 2.1) * 5;
      context.fillStyle = PALETTE.flame[i % 3];
      context.beginPath();
      context.moveTo(fx, item.y + 40);
      context.quadraticCurveTo(fx + 5, item.y + 40 - fh, fx + 10, item.y + 40);
      context.closePath();
      context.fill();
    }
    // Chimney + knobs.
    context.fillStyle = '#1c1c1f';
    context.fillRect(item.x + item.width - 26, item.y - 22, 16, 22);
    context.fillStyle = '#d7dce3';
    context.beginPath();
    context.arc(item.x + 16, item.y + 16, 4, 0, Math.PI * 2);
    context.arc(item.x + 32, item.y + 16, 4, 0, Math.PI * 2);
    context.fill();
    // "HOT!" on a dark chip so it reads against barns and sky alike.
    context.fillStyle = 'rgba(28, 20, 16, 0.75)';
    roundRect(item.x + item.width / 2 - 30, item.y - 52, 60, 26, 8);
    context.fill();
    text('HOT!', item.x + item.width / 2, item.y - 33, 18, PALETTE.danger, 'center', 'bold ');
  }

  function drawKnife(item) {
    // Branch the knife hangs from.
    context.strokeStyle = '#5e3a1a';
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(item.x - 30, -4);
    context.lineTo(item.x + item.width + 30, -4);
    context.stroke();
    // Rope + swinging blade.
    const pivotX = item.x + item.width / 2;
    const swing = Math.sin(item.swing) * 0.55;
    const bladeTop = 420 + Math.sin(item.swing) * 80;
    const bladeX = pivotX + Math.sin(swing) * 26;
    context.strokeStyle = '#c9a227';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(pivotX, 0);
    context.lineTo(bladeX, bladeTop);
    context.stroke();
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(bladeX - 6, bladeTop - 26, 12, 26);
    context.fillStyle = PALETTE.knife;
    context.beginPath();
    context.moveTo(bladeX - 13, bladeTop);
    context.lineTo(bladeX + 13, bladeTop);
    context.lineTo(bladeX, bladeTop + 70);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.5)';
    context.fillRect(bladeX - 8, bladeTop + 6, 3, 46);
    // A red "DUCK!" hint while the blade sweeps low.
    if (Math.sin(item.swing) > 0.45) {
      text('DUCK!', pivotX, bladeTop + 96, 20, PALETTE.danger, 'center', 'bold ');
    }
  }

  function drawMud(item) {
    context.fillStyle = PALETTE.mud;
    context.beginPath();
    context.ellipse(item.x + item.width / 2, item.y + 9, item.width / 2, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.beginPath();
    context.ellipse(item.x + item.width / 3, item.y + 6, 18, 3, 0, 0, Math.PI * 2);
    context.fill();
    text('MUD', item.x + item.width / 2, item.y - 8, 14, PALETTE.muted, 'center', 'bold ');
  }

  function drawPickup(item, state) {
    const bobY = Math.sin(item.bob) * 4;
    const y = item.y + bobY;
    if (item.kind === KIND_CORN || item.kind === KIND_GOLDEN) {
      const golden = item.kind === KIND_GOLDEN;
      if (golden) {
        context.fillStyle = 'rgba(255, 215, 0, 0.3)';
        context.beginPath();
        context.arc(item.x + 17, y + 17, 26, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = golden ? PALETTE.goldenCorn : PALETTE.corn;
      context.beginPath();
      context.ellipse(item.x + 17, y + 17, 11, 16, 0.3, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = golden ? '#b8860b' : '#c9a227';
      context.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(item.x + 12 + i * 5, y + 6);
        context.lineTo(item.x + 12 + i * 5, y + 28);
        context.stroke();
      }
      context.fillStyle = '#6a994e';
      context.beginPath();
      context.moveTo(item.x + 17, y + 30);
      context.lineTo(item.x + 8, y + 36);
      context.lineTo(item.x + 26, y + 36);
      context.closePath();
      context.fill();
    } else if (item.kind === KIND_FEATHER) {
      context.fillStyle = PALETTE.feather;
      context.beginPath();
      context.ellipse(item.x + 17, y + 17, 9, 15, 0.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#c9b896';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(item.x + 17, y + 4);
      context.lineTo(item.x + 17, y + 30);
      context.stroke();
    } else if (item.kind === KIND_PIE) {
      context.fillStyle = PALETTE.pie;
      context.beginPath();
      context.moveTo(item.x + 4, y + 28);
      context.lineTo(item.x + 30, y + 28);
      context.lineTo(item.x + 17, y + 6);
      context.closePath();
      context.fill();
      context.fillStyle = '#f2c94c';
      context.fillRect(item.x + 10, y + 22, 14, 4);
    }
  }

  function drawParticles() {
    const pool = particles.pool;
    for (let i = 0; i < pool.length; i += 1) {
      const p = pool[i];
      if (!p.active) continue;
      context.save();
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.translate(p.x, p.y);
      context.rotate(p.angle);
      context.fillStyle = p.color;
      context.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      context.restore();
    }
  }

  function drawField(state) {
    drawSky(state);
    drawHills(state);
    drawGround(state);
    const items = state.obstacles;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item.active) continue;
      if (item.kind === KIND_HAY) drawHay(item);
      else if (item.kind === KIND_FENCE) drawFence(item);
      else if (item.kind === KIND_OVEN) drawOven(item, state);
      else if (item.kind === KIND_KNIFE) drawKnife(item);
      else if (item.kind === KIND_MUD) drawMud(item);
    }
    const pickups = state.pickups;
    for (let i = 0; i < pickups.length; i += 1) {
      const item = pickups[i];
      if (!item.active) continue;
      drawPickup(item, state);
    }
    drawDog(state);
    drawFarmer(state);
    drawTurkey(state);
    drawParticles();
  }

  // ---- HUD ----

  function drawHud(state) {
    // A dark scrim up top so white HUD text never drowns in a cloud or the sun.
    const scrim = context.createLinearGradient(0, 0, 0, 150);
    scrim.addColorStop(0, 'rgba(28, 20, 16, 0.42)');
    scrim.addColorStop(1, 'rgba(28, 20, 16, 0)');
    context.fillStyle = scrim;
    context.fillRect(0, 0, FIELD.width, 150);
    context.textBaseline = 'alphabetic';
    // Score, big and left.
    text('SCORE', 24, 34, 15, PALETTE.muted, 'left', 'bold ');
    text(String(Math.floor(state.score)), 24, 66, 34, PALETTE.text, 'left', 'bold ');
    if (state.combo > 1) {
      context.fillStyle = '#e8a33c';
      roundRect(24, 76, 92, 26, 13);
      context.fill();
      text(`COMBO x${state.combo}`, 70, 94, 15, '#1c1410', 'center', 'bold ');
    }
    // Distance progress, centre.
    const phase = PHASES[state.phase];
    const progress = Math.min(1, state.distance / 1300);
    const barX = 380;
    const barW = 520;
    text(`${phase.name.toUpperCase()}  ·  ${Math.floor(state.distance)} m / 1300 m`, 640, 34, 16, PALETTE.text, 'center', 'bold ');
    context.fillStyle = 'rgba(28, 20, 16, 0.55)';
    roundRect(barX, 44, barW, 14, 7);
    context.fill();
    context.fillStyle = '#7bc96f';
    roundRect(barX, 44, Math.max(14, barW * progress), 14, 7);
    context.fill();
    for (let i = 1; i < PHASES.length; i += 1) {
      const mx = barX + (PHASES[i].distance / 1300) * barW;
      context.fillStyle = PALETTE.text;
      context.fillRect(mx - 1, 42, 2, 18);
    }
    text('RIVER · FREEDOM', barX + barW + 10, 58, 13, PALETTE.muted, 'left', 'bold ');
    // Lives + stamina, right.
    text('LIVES', FIELD.width - 24, 34, 15, PALETTE.muted, 'right', 'bold ');
    for (let i = 0; i < 3; i += 1) {
      const hx = FIELD.width - 24 - (2 - i) * (LIFE_SIZE + LIFE_GAP);
      drawHeart(hx, 52, i < state.lives);
    }
    text('SPRINT', FIELD.width - 24, 92, 13, PALETTE.muted, 'right', 'bold ');
    context.fillStyle = PALETTE.staminaEmpty;
    roundRect(FIELD.width - 164, 100, 140, 10, 5);
    context.fill();
    context.fillStyle = state.stamina > 15 ? PALETTE.stamina : PALETTE.danger;
    roundRect(FIELD.width - 164, 100, Math.max(10, 140 * (state.stamina / 100)), 10, 5);
    context.fill();
    // Farmer proximity warning.
    if (state.farmerGap < 8 && state.status === 'play') {
      const flash = Math.floor(state.elapsed * 4) % 2 === 0;
      text('⚠ THE FARMER IS RIGHT BEHIND YOU — SPRINT! ⚠', 640, 108, 20,
        flash ? PALETTE.danger : PALETTE.text, 'center', 'bold ');
    } else if (state.dog.active) {
      text('🐕 THE FARM DOG IS LOOSE — RUN!', 640, 108, 20, PALETTE.danger, 'center', 'bold ');
    }
    // Feather shield indicator.
    if (state.turkey.feather > 0) {
      text(`🪶 FEATHER SHIELD ${state.turkey.feather.toFixed(1)}s`, 24, 140, 16, '#ffd700', 'left', 'bold ');
    }
  }

  function drawHeart(x, y, full) {
    context.fillStyle = full ? PALETTE.heart : PALETTE.heartEmpty;
    context.beginPath();
    context.moveTo(x, y + 6);
    context.bezierCurveTo(x - 12, y - 6, x - 6, y - 16, x, y - 7);
    context.bezierCurveTo(x + 6, y - 16, x + 12, y - 6, x, y + 6);
    context.closePath();
    context.fill();
  }

  // ---- panels ----

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 32 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    roundRect(x, y, width, height, 16);
    context.stroke();
    text(title, FIELD.width / 2, y + 74, 46, accent || PALETTE.text, 'center', 'bold ');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * 32, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.corn, 'center', 'bold ');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        '🦃 TURKEY RUN',
        [
          'Thanksgiving is coming — and YOU are the dinner.',
          'Outrun the farmer, dodge his oven and his carving knife,',
          'and make it 1,300 m to the river. Freedom tastes better than gravy.',
          `Best escape so far: ${Math.floor(best)} points`,
        ],
        'Press SPACE or click to run for your life!',
      );
      // A dark strip behind the controls line so the grass tufts don't eat it.
      context.fillStyle = 'rgba(28, 20, 16, 0.55)';
      context.fillRect(0, FIELD.height - 44, FIELD.width, 30);
      text('SPACE / ↑ jump  ·  ↓ slide  ·  SHIFT sprint  ·  P pause  ·  M mute', FIELD.width / 2, FIELD.height - 22, 16, PALETTE.muted, 'center');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The farmer is catching his breath too.'], 'Press P or click to keep running');
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'CAUGHT FOR DINNER!',
        [
          `The farmer got you at ${Math.floor(state.distance)} m — so close to the river.`,
          `Score ${Math.floor(state.score)}  ·  Best ${Math.floor(best)}`,
          'The oven was already warm. Next time, sprint sooner.',
        ],
        'Press SPACE or click to escape again',
        PALETTE.danger,
      );
    } else if (screen === SCREEN_ESCAPED) {
      drawPanel(
        'ESCAPED! FREEDOM!',
        [
          `You splashed across the river at ${Math.floor(state.distance)} m — the farmer can only watch.`,
          `Score ${Math.floor(state.score)}  ·  Best ${Math.floor(best)}`,
          'No turkey was served this Thanksgiving. Gobble gobble!',
        ],
        'Press SPACE or click to run again',
        '#7bc96f',
      );
    }
    if (ui && ui.muted) {
      text('🔇 MUTED (M)', FIELD.width - 24, FIELD.height - 24, 15, PALETTE.muted, 'right', 'bold ');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
