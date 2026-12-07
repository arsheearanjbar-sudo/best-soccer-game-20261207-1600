// Team AI: every player who is not the human-controlled one. Attackers shape
// a move (spread, run, pass when pressed, shoot in range); defenders press the
// carrier and hold a line; keepers guard the line and dive at shots.
import { PITCH, TUNING } from './config.js';
import { clampToPitch, launchBall } from './physics.js';

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const sp = Math.min(speed, d * 6);
  p.vx += (dx / d) * TUNING.accel * dt;
  p.vy += (dy / d) * TUNING.accel * dt;
  const v = Math.hypot(p.vx, p.vy);
  if (v > sp) {
    p.vx = (p.vx / v) * sp;
    p.vy = (p.vy / v) * sp;
  }
  p.face = Math.atan2(dy, dx);
}

function goalCenter(team) {
  const cy = PITCH.y + PITCH.h / 2;
  // Team 0 attacks right, team 1 attacks left.
  return team === 0
    ? { x: PITCH.x + PITCH.w, y: cy }
    : { x: PITCH.x, y: cy };
}

function ownGoalCenter(team) {
  const cy = PITCH.y + PITCH.h / 2;
  return team === 0
    ? { x: PITCH.x, y: cy }
    : { x: PITCH.x + PITCH.w, y: cy };
}

export function bestPassTarget(state, carrier) {
  const mates = state.players.filter((p) => p.team === carrier.team && p !== carrier && p.role !== 'GK');
  if (mates.length === 0) return null;
  const goal = goalCenter(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const forward = carrier.team === 0 ? m.x - carrier.x : carrier.x - m.x;
    const toGoal = dist(m.x, m.y, goal.x, goal.y);
    const nearestFoe = Math.min(
      ...state.players.filter((p) => p.team !== carrier.team).map((p) => dist(m.x, m.y, p.x, p.y)),
    );
    const score = forward * 0.9 - toGoal * 0.35 + Math.min(nearestFoe, 220) * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function keeperUpdate(state, p, dt) {
  const ball = state.ball;
  const own = ownGoalCenter(p.team);
  const dir = p.team === 0 ? 1 : -1;
  const lineX = own.x + dir * 26;
  // Track the ball along the line, staying goal-side.
  const targetY = own.y + (ball.y - own.y) * 0.55;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const closing = ball.owner === null && ballSpeed > 420 && dist(ball.x, ball.y, own.x, own.y) < 300;
  if (closing) {
    // Dive at the shot: chase the ball itself.
    moveToward(p, ball.x, ball.y, TUNING.sprintSpeed, dt);
  } else {
    moveToward(p, lineX, targetY, TUNING.walkSpeed * 0.9, dt);
  }
}

function carrierUpdate(state, p, dt) {
  const ball = state.ball;
  const goal = goalCenter(p.team);
  const dGoal = dist(p.x, p.y, goal.x, goal.y);
  const nearestFoe = Math.min(
    ...state.players.filter((q) => q.team !== p.team).map((q) => dist(p.x, p.y, q.x, q.y)),
  );
  const pressured = nearestFoe < 52;
  // Shoot when close and roughly central.
  if (dGoal < 270 && Math.abs(p.y - goal.y) < 150 && state.rng() < dt * 1.6) {
    const aimY = goal.y + (state.rng() - 0.5) * 110;
    const power = 0.55 + state.rng() * 0.4;
    launchBall(ball, p.x, p.y, goal.x, aimY, TUNING.shotSpeed * power, 260 * power);
    ball.lastTouch = p.team;
    return;
  }
  // Pass when pressed, or sometimes to keep the move alive.
  if ((pressured && state.rng() < dt * 3.2) || state.rng() < dt * 0.35) {
    const target = bestPassTarget(state, p);
    if (target) {
      const lead = 0.25;
      const tx = target.x + target.vx * lead;
      const ty = target.y + target.vy * lead;
      const d = Math.hypot(tx - p.x, ty - p.y);
      launchBall(ball, p.x, p.y, tx, ty, Math.min(620, 330 + d), 50);
      ball.lastTouch = p.team;
      return;
    }
  }
  // Dribble toward goal, steering around the nearest defender.
  let tx = goal.x;
  let ty = goal.y + (p.y - goal.y) * 0.25;
  const foe = state.players
    .filter((q) => q.team !== p.team)
    .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
  if (foe && dist(p.x, p.y, foe.x, foe.y) < 90) {
    ty += p.y < foe.y ? -70 : 70;
  }
  moveToward(p, tx, ty, TUNING.walkSpeed * 0.92, dt);
}

function supportUpdate(state, p, dt) {
  const ball = state.ball;
  const hasBall = ball.owner && ball.owner.team === p.team;
  const dir = p.team === 0 ? 1 : -1;
  if (hasBall) {
    // Shape the attack: push up-field of the ball, spread across the pitch.
    const tx = Math.max(PITCH.x + 60, Math.min(PITCH.x + PITCH.w - 60, ball.x + dir * (90 + p.hx * 60)));
    const ty = p.hy;
    moveToward(p, tx, ty, TUNING.walkSpeed * 0.85, dt);
  } else {
    // Defend: drop goal-side of the ball and mark space.
    const own = ownGoalCenter(p.team);
    const tx = own.x + (ball.x - own.x) * 0.45 + (p.hx - 0.5) * 130;
    const ty = own.y + (ball.y - own.y) * 0.5 + (p.hy - (PITCH.y + PITCH.h / 2)) * 0.35;
    moveToward(p, tx, ty, TUNING.walkSpeed * 0.9, dt);
  }
}

function pressUpdate(state, p, dt) {
  const ball = state.ball;
  // Press the carrier; if the ball is loose, chase it.
  moveToward(p, ball.x, ball.y, TUNING.sprintSpeed * 0.92, dt);
}

export function updateAI(state, dt) {
  const ball = state.ball;
  for (const p of state.players) {
    if (p === state.controlled) continue;
    if (p.offBalance > 0) p.offBalance -= dt;
    if (p.role === 'GK') {
      keeperUpdate(state, p, dt);
      continue;
    }
    const carrier = ball.owner;
    if (carrier === p) {
      carrierUpdate(state, p, dt);
      continue;
    }
    const myTeamHasIt = carrier && carrier.team === p.team;
    if (!myTeamHasIt) {
      // The two closest outfielders press; the rest hold shape.
      const foes = state.players
        .filter((q) => q.team === p.team && q.role !== 'GK' && q !== state.controlled)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      if (foes[0] === p || foes[1] === p) pressUpdate(state, p, dt);
      else supportUpdate(state, p, dt);
    } else {
      supportUpdate(state, p, dt);
    }
    // Stamina recovers for AI players when they are not sprinting.
    p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  }
}

export function applyPlayerMotion(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.vx *= Math.pow(TUNING.friction, dt * 60);
  p.vy *= Math.pow(TUNING.friction, dt * 60);
  clampToPitch(p, 12);
  if (Math.hypot(p.vx, p.vy) > 12) p.face = Math.atan2(p.vy, p.vx);
}
