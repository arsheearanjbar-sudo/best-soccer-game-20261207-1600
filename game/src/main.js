// Bootstrap and frame loop for Courtyard Cup, plus deterministic staged scenes
// for screenshots (?shot=start|play|goal|end&seed=N): each scene is built from
// the seeded match state and rendered once, so the same URL always draws the
// same frame.
import { VIEW_W, VIEW_H, PITCH, TEAMS } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { createMatch, resetPositions, update } from './game.js';
import { render } from './render.js';
import { launchBall } from './physics.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const sounds = new SoundBank();
const state = createMatch(seed);
state.sounds = sounds;
const input = new Input(canvas);

window.addEventListener('keydown', () => sounds.unlock(), { once: true });
window.addEventListener('mousedown', () => sounds.unlock(), { once: true });

function playerBy(state, team, role) {
  return state.players.find((p) => p.team === team && p.role === role);
}

// Build one fixed, readable scene for a screenshot. No timers, no input.
function stageShot(name) {
  state.t = 12.4;
  if (name === 'start') {
    state.phase = 'menu';
    state.time = 120;
    state.score = [0, 0];
    resetPositions(state, 0);
    return;
  }
  if (name === 'play') {
    state.phase = 'play';
    state.time = 72;
    state.score = [1, 0];
    state.excitement = 0.35;
    resetPositions(state, 0);
    // A move in progress: Foxes building down the right, ball travelling.
    const fw = playerBy(state, 0, 'FW');
    const mf = playerBy(state, 0, 'MF');
    const df = playerBy(state, 1, 'DF');
    fw.x = 880;
    fw.y = 300;
    fw.face = 0;
    mf.x = 640;
    mf.y = 380;
    mf.face = 0.3;
    mf.stamina = 62;
    df.x = 830;
    df.y = 330;
    df.face = Math.PI;
    const catFw = playerBy(state, 1, 'FW');
    catFw.x = 420;
    catFw.y = 470;
    playerBy(state, 1, 'MF').x = 560;
    playerBy(state, 1, 'MF').y = 250;
    state.controlled = mf;
    // The controlled midfielder carries the ball, so the pass-target ring
    // shows on the forward he would feed.
    const ball = state.ball;
    ball.owner = mf;
    ball.x = mf.x + Math.cos(mf.face) * 16;
    ball.y = mf.y + Math.sin(mf.face) * 16;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return;
  }
  if (name === 'goal') {
    state.phase = 'goal';
    state.phaseT = 2.2;
    state.time = 34;
    state.score = [2, 1];
    state.excitement = 1;
    state.lastScorer = 'Rook';
    resetPositions(state, 1);
    const fw = playerBy(state, 0, 'FW');
    fw.x = 1020;
    fw.y = 330;
    fw.face = -0.4;
    const gk = playerBy(state, 1, 'GK');
    gk.x = 1150;
    gk.y = 420;
    const ball = state.ball;
    ball.owner = null;
    ball.x = 1140;
    ball.y = 330;
    ball.z = 12;
    // Confetti already mid-burst.
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: 1080 + state.rng() * 160 - 80,
        y: 240 + state.rng() * 160,
        vx: (state.rng() - 0.5) * 200,
        vy: -40 - state.rng() * 160,
        rot: state.rng() * Math.PI,
        vr: (state.rng() - 0.5) * 10,
        s: 6 + state.rng() * 8,
        color: ['#ffd23f', '#17b8a6', '#f27d16', '#ffffff', '#ff8fa3'][i % 5],
        life: 2.2,
      });
    }
    return;
  }
  if (name === 'end') {
    state.phase = 'fulltime';
    state.time = 0;
    state.score = [3, 2];
    state.excitement = 0.5;
    resetPositions(state, 0);
    return;
  }
}

if (shot) {
  stageShot(shot);
  render(ctx, state);
  document.title = `Courtyard Cup — ${shot}`;
} else if (params.get('selftest')) {
  // Headless play-through: drive the real loop with synthetic keys for a full
  // 2-minute match, then report the result in the title for the test runner.
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  const held = new Set();
  const hold = (code) => { if (!held.has(code)) { held.add(code); key('keydown', code); } };
  const release = (code) => { if (held.has(code)) { held.delete(code); key('keyup', code); } };
  const press = (code) => { key('keydown', code); key('keyup', code); };
  const step = (dt) => { update(state, input, dt); input.endFrame(); };
  press('Enter');
  step(1 / 60);
  for (let i = 0; i < 60 * 140; i++) {
    const t = i / 60;
    // Scripted human: dribble up-field, sprint in bursts, pass, shoot.
    if (t < 4) hold('KeyD');
    else if (t < 6) { release('KeyD'); hold('KeyW'); }
    else if (t < 9) { release('KeyW'); hold('KeyD'); hold('ShiftLeft'); }
    else if (t < 10) { release('ShiftLeft'); release('KeyD'); press('Space'); }
    else if (t < 14) hold('KeyD');
    else if (t < 15) { release('KeyD'); hold('KeyC'); }
    else if (t < 16) { release('KeyC'); }
    else if (t < 20) hold('KeyA');
    else { release('KeyA'); if (i % 120 === 0) press('Space'); }
    step(1 / 60);
    if (state.phase === 'fulltime') break;
  }
  for (const code of [...held]) release(code);
  render(ctx, state);
  document.title = `SELFTEST score=${state.score[0]}-${state.score[1]} phase=${state.phase} time=${state.time.toFixed(1)} errors=${errors.length} ${errors.join(';')}`;
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, Math.max(0.0001, (now - last) / 1000));
    last = now;
    update(state, input, dt);
    render(ctx, state);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

window.__courtyardCup = { state, sounds };
