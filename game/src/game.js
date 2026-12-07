// Match state machine: kickoff, play, goal celebration, full time. Owns the
// scoreboard clock, stamina, passing / shooting / tackling for the human
// player, possession and keeper saves, the crowd's excitement and confetti.
import {
  VIEW_H,
  PITCH,
  GOAL_HALF,
  MATCH_SECONDS,
  GOAL_CELEBRATE,
  KICKOFF_PAUSE,
  TEAMS,
  FORMATION,
  PLAYER_NAMES,
  TUNING,
} from './config.js';
import { mulberry32 } from './rng.js';
import { makeBall, stepBall, launchBall, passTarget, clampToPitch } from './physics.js';
import { updateAI, applyPlayerMotion, dist, bestPassTarget } from './ai.js';

const FAN_COLORS = ['#e8e8e8', '#ffd23f', '#ff8fa3', '#7ec8ff', '#9dff8a', '#ff9d5c', '#c9a7ff'];

export function makePlayer(team, role, num, name, skin) {
  return {
    team,
    role,
    num,
    name,
    skin,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hx: 0, // home spot, pitch fractions
    hy: 0,
    stamina: 100,
    face: team === 0 ? 0 : Math.PI,
    tackleCd: 0,
    offBalance: 0,
  };
}

export function buildCrowd(rng) {
  const crowd = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 34; i++) {
      const x = 24 + i * 37 + (row % 2) * 14 + rng() * 8;
      crowd.push({
        x,
        y: 34 + row * 19,
        r: 6 + rng() * 2.5,
        color: FAN_COLORS[Math.floor(rng() * FAN_COLORS.length)],
        phase: rng() * Math.PI * 2,
        flag: rng() < 0.22 ? (rng() < 0.5 ? TEAMS[0].shirt : TEAMS[1].shirt) : null,
      });
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 34; i++) {
      const x = 24 + i * 37 + (row % 2) * 14 + rng() * 8;
      crowd.push({
        x,
        y: 626 + row * 20,
        r: 6 + rng() * 2.5,
        color: FAN_COLORS[Math.floor(rng() * FAN_COLORS.length)],
        phase: rng() * Math.PI * 2,
        flag: rng() < 0.22 ? (rng() < 0.5 ? TEAMS[0].shirt : TEAMS[1].shirt) : null,
      });
    }
  }
  return crowd;
}

export function createMatch(seed = 7) {
  const rng = mulberry32(seed);
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < FORMATION.length; i++) {
      const [role, fx, fy] = FORMATION[i];
      const p = makePlayer(team, role, i + 1, PLAYER_NAMES[team][i], TEAMS[team].skin[i]);
      p.hx = team === 0 ? fx : 1 - fx;
      p.hy = PITCH.y + PITCH.h * fy;
      players.push(p);
    }
  }
  const state = {
    seed,
    rng,
    t: 0,
    time: MATCH_SECONDS,
    phase: 'menu',
    phaseT: 0,
    score: [0, 0],
    players,
    ball: makeBall(),
    crowd: buildCrowd(rng),
    particles: [],
    controlled: players[4],
    excitement: 0,
    shotCharge: 0,
    charging: false,
    aim: null,
    lastScorer: null,
    kickoffMsg: '',
    kickoffTeam: 0,
    switchT: 0,
  };
  resetPositions(state, 0);
  return state;
}

function placeAt(p, fx, fy) {
  p.x = PITCH.x + PITCH.w * fx;
  p.y = PITCH.y + PITCH.h * fy;
  p.vx = 0;
  p.vy = 0;
  p.face = p.team === 0 ? 0 : Math.PI;
  p.stamina = Math.min(100, p.stamina + 30);
}

export function resetPositions(state, kickoffTeam) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const p of state.players) {
    placeAt(p, p.hx, (p.hy - PITCH.y) / PITCH.h);
  }
  // Kickoff pair flanks the ball.
  const fw = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  const mf = state.players.find((p) => p.team === kickoffTeam && p.role === 'MF');
  fw.x = PITCH.x + PITCH.w / 2 - (kickoffTeam === 0 ? 26 : -26);
  fw.y = cy;
  mf.x = PITCH.x + PITCH.w / 2 - (kickoffTeam === 0 ? -26 : 26);
  mf.y = cy + 30;
  state.ball = makeBall();
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = cy;
  state.ball.owner = fw;
  state.ball.lastTouch = kickoffTeam;
  state.kickoffTeam = kickoffTeam;
  state.controlled = kickoffTeam === 0 ? fw : state.players.find((p) => p.team === 0 && p.role === 'MF');
  state.shotCharge = 0;
  state.charging = false;
  state.aim = null;
}

function spawnConfetti(state, gx, gy) {
  const colors = ['#ffd23f', '#17b8a6', '#f27d16', '#ffffff', '#ff8fa3'];
  for (let i = 0; i < 130; i++) {
    state.particles.push({
      x: gx + (state.rng() - 0.5) * 120,
      y: gy + (state.rng() - 0.5) * 60,
      vx: (state.rng() - 0.5) * 260,
      vy: -80 - state.rng() * 260,
      rot: state.rng() * Math.PI,
      vr: (state.rng() - 0.5) * 12,
      s: 6 + state.rng() * 8,
      color: colors[Math.floor(state.rng() * colors.length)],
      life: 1.6 + state.rng() * 1.2,
    });
  }
}

function onGoal(state, side) {
  // Ball crossed the left line: team 1 (attacking left) scores, and vice versa.
  const scoring = side === 'goal-left' ? 1 : 0;
  state.score[scoring]++;
  state.concededTeam = 1 - scoring;
  const fw = state.players.find((p) => p.team === scoring && p.role === 'FW');
  state.lastScorer = fw ? fw.name : TEAMS[scoring].name;
  state.phase = 'goal';
  state.phaseT = GOAL_CELEBRATE;
  state.excitement = 1;
  const cy = PITCH.y + PITCH.h / 2;
  spawnConfetti(state, side === 'goal-left' ? PITCH.x + 40 : PITCH.x + PITCH.w - 40, cy);
  state.sounds.cheer(2.0);
  state.sounds.whistle(1);
}

function humanShoot(state, targetX, targetY, power) {
  const p = state.controlled;
  const ball = state.ball;
  const clamped = Math.max(0.25, Math.min(1, power));
  launchBall(ball, p.x, p.y, targetX, targetY, TUNING.shotSpeed * (0.55 + 0.45 * clamped), 300 * clamped);
  ball.lastTouch = p.team;
  state.sounds.kick(0.6 + 0.4 * clamped);
  state.shotCharge = 0;
  state.charging = false;
}

function humanPass(state) {
  const p = state.controlled;
  const target = bestPassTarget(state, p);
  if (!target) return;
  passTarget(target, state.ball);
  state.ball.lastTouch = p.team;
  state.sounds.kick(0.5);
}

function humanTackle(state) {
  const p = state.controlled;
  if (p.tackleCd > 0 || p.offBalance > 0) return;
  p.tackleCd = TUNING.tackleCooldown;
  const ball = state.ball;
  const carrier = ball.owner;
  // Lunge toward the ball.
  const dx = ball.x - p.x;
  const dy = ball.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  p.vx += (dx / d) * 420;
  p.vy += (dy / d) * 420;
  p.stamina = Math.max(0, p.stamina - 8);
  if (carrier && carrier.team !== p.team && d < TUNING.tackleRange + 14) {
    if (state.rng() < TUNING.stealChance) {
      ball.owner = p;
      ball.lastTouch = p.team;
      state.sounds.kick(0.7);
    } else {
      p.offBalance = 0.45;
    }
  } else {
    p.offBalance = 0.3;
  }
}

function pickControlled(state) {
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 0 && ball.owner.role !== 'GK') {
    state.controlled = ball.owner;
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) state.controlled = best;
}

function updateControlled(state, input, dt) {
  const p = state.controlled;
  const ball = state.ball;
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.offBalance > 0) {
    p.offBalance -= dt;
    return;
  }
  const mv = input.moveVector();
  const wantSprint = input.down('ShiftLeft', 'ShiftRight') && p.stamina > TUNING.staminaMinSprint;
  const carrying = ball.owner === p;
  let speed = wantSprint ? TUNING.sprintSpeed : TUNING.walkSpeed;
  if (carrying) speed *= 0.88;
  if (wantSprint && (mv.x !== 0 || mv.y !== 0)) {
    p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  }
  p.vx += mv.x * TUNING.accel * dt;
  p.vy += mv.y * TUNING.accel * dt;
  const v = Math.hypot(p.vx, p.vy);
  if (v > speed) {
    p.vx = (p.vx / v) * speed;
    p.vy = (p.vy / v) * speed;
  }
  if (mv.x !== 0 || mv.y !== 0) p.face = Math.atan2(mv.y, mv.x);

  if (carrying) {
    if (input.pressed('Space', 'KeyX')) humanPass(state);
    // Hold C to charge a shot; release fires it toward the goal.
    if (input.down('KeyC') && !state.charging) {
      state.charging = true;
      state.shotCharge = 0;
    }
    if (state.charging) {
      if (input.down('KeyC')) {
        state.shotCharge = Math.min(1, state.shotCharge + dt / TUNING.maxShotCharge);
      } else {
        const goalX = p.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
        const goalY = PITCH.y + PITCH.h / 2 + (state.rng() - 0.5) * 90;
        humanShoot(state, goalX, goalY, state.shotCharge);
      }
    }
    const click = input.consumeClick();
    if (click) {
      state.aim = click;
      humanShoot(state, click.x, click.y, 0.6);
    }
  } else {
    if (input.pressed('Space', 'KeyX')) humanTackle(state);
    input.consumeClick();
  }
  // Aim marker follows the mouse while carrying.
  state.aim = carrying ? { x: input.mouse.x, y: input.mouse.y } : null;
}

function receiveCheck(state) {
  const ball = state.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of state.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (p.role === 'GK' && speed > 500 && d < 26) {
      // Keeper blocks a hard shot: parry it away.
      ball.vx = -ball.vx * 0.45 + (state.rng() - 0.5) * 200;
      ball.vy = (state.rng() - 0.5) * 320;
      ball.vz = 120;
      ball.lastTouch = p.team;
      state.sounds.kick(0.8);
      return;
    }
    if (d < 17 && speed < 760) {
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.lastTouch = p.team;
      return;
    }
  }
}

function updateParticles(state, dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 420 * dt;
    pt.rot += pt.vr * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0 && pt.y < VIEW_H + 40);
}

export function update(state, input, dt) {
  state.t += dt;
  state.excitement = Math.max(0, state.excitement - dt * 0.12);
  updateParticles(state, dt);
  if (state.phase === 'menu') {
    if (input.pressed('Enter')) {
      state.sounds.unlock();
      state.sounds.click();
      state.sounds.whistle(1);
      resetPositions(state, 0);
      state.phase = 'kickoff';
      state.phaseT = KICKOFF_PAUSE;
      state.kickoffMsg = 'Kick-off — Harbor Foxes';
    }
    return;
  }
  if (state.phase === 'fulltime') {
    if (input.pressed('Enter')) {
      state.sounds.click();
      state.score = [0, 0];
      state.time = MATCH_SECONDS;
      resetPositions(state, 0);
      state.phase = 'kickoff';
      state.phaseT = KICKOFF_PAUSE;
      state.kickoffMsg = 'Kick-off — Harbor Foxes';
    }
    return;
  }
  if (state.phase === 'goal') {
    state.phaseT -= dt;
    // Players drift back while the crowd roars.
    for (const p of state.players) applyPlayerMotion(p, dt);
    if (state.phaseT <= 0) {
      // The team that conceded kicks off.
      resetPositions(state, state.concededTeam ?? 1);
      state.phase = 'kickoff';
      state.phaseT = KICKOFF_PAUSE;
      state.kickoffMsg = `Kick-off — ${TEAMS[state.kickoffTeam].name}`;
    }
    return;
  }
  if (state.phase === 'kickoff') {
    state.phaseT -= dt;
    if (state.phaseT <= 0) {
      state.phase = 'play';
      state.sounds.whistle(1);
    }
    return;
  }
  // phase === 'play'
  state.time -= dt;
  if (state.time <= 0) {
    state.time = 0;
    state.phase = 'fulltime';
    state.sounds.whistle(3);
    state.excitement = 0.7;
    return;
  }
  state.switchT -= dt;
  if (state.switchT <= 0) {
    pickControlled(state);
    state.switchT = 0.25;
  }
  updateControlled(state, input, dt);
  updateAI(state, dt);
  for (const p of state.players) applyPlayerMotion(p, dt);
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.face) * 16;
    ball.y = o.y + Math.sin(o.face) * 16;
    ball.z = Math.max(0, ball.z - 400 * dt);
    clampToPitch(ball, 10);
  } else {
    const goal = stepBall(ball, dt);
    if (goal) {
      onGoal(state, goal);
      return;
    }
    receiveCheck(state);
  }
}
