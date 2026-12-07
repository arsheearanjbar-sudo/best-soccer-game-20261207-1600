// Ball physics: ground friction, wall bounces, height (shots rise), gravity,
// and goal detection. The pitch is walled on all four sides except the two
// goal mouths, so play keeps flowing like street football.
import { PITCH, GOAL_HALF, CROSSBAR_Z, TUNING } from './config.js';

export function makeBall() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0 };
}

export function clampToPitch(p, margin = 14) {
  p.x = Math.max(PITCH.x + margin, Math.min(PITCH.x + PITCH.w - margin, p.x));
  p.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.h - margin, p.y));
}

// Step a free ball one tick. Returns 'goal-left' | 'goal-right' | null when
// the ball crosses a goal line inside the mouth and under the crossbar.
export function stepBall(ball, dt) {
  const cy = PITCH.y + PITCH.h / 2;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vx *= Math.pow(TUNING.ballFriction, dt * 60);
  ball.vy *= Math.pow(TUNING.ballFriction, dt * 60);
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= TUNING.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * TUNING.ballBounce;
      if (Math.abs(ball.vz) < 40) ball.vz = 0;
    }
  }
  if (Math.abs(ball.vx) < 2) ball.vx = 0;
  if (Math.abs(ball.vy) < 2) ball.vy = 0;

  // Top and bottom walls always bounce.
  if (ball.y < PITCH.y + 8) {
    ball.y = PITCH.y + 8;
    ball.vy = Math.abs(ball.vy) * TUNING.ballBounce;
  }
  if (ball.y > PITCH.y + PITCH.h - 8) {
    ball.y = PITCH.y + PITCH.h - 8;
    ball.vy = -Math.abs(ball.vy) * TUNING.ballBounce;
  }
  // Goal mouths: a low ball inside the mouth scores; anything else bounces.
  const inMouth = Math.abs(ball.y - cy) < GOAL_HALF - 6;
  if (ball.x < PITCH.x + 8) {
    if (inMouth && ball.z < CROSSBAR_Z) return 'goal-left';
    ball.x = PITCH.x + 8;
    ball.vx = Math.abs(ball.vx) * TUNING.ballBounce;
  }
  if (ball.x > PITCH.x + PITCH.w - 8) {
    if (inMouth && ball.z < CROSSBAR_Z) return 'goal-right';
    ball.x = PITCH.x + PITCH.w - 8;
    ball.vx = -Math.abs(ball.vx) * TUNING.ballBounce;
  }
  return null;
}

// Launch the ball from (x, y) toward (tx, ty) with a ground speed and a lift.
export function launchBall(ball, x, y, tx, ty, speed, lift) {
  const dx = tx - x;
  const dy = ty - y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.x = x;
  ball.y = y;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.z = Math.max(ball.z, 2);
}

// A pass leads the receiver: aim where they will be, not where they are.
export function passTarget(receiver, ball) {
  const lead = 0.28;
  const tx = receiver.x + receiver.vx * lead;
  const ty = receiver.y + receiver.vy * lead;
  const d = Math.hypot(tx - ball.x, ty - ball.y);
  const speed = Math.min(TUNING.passSpeed, 320 + d * 0.9);
  launchBall(ball, ball.x, ball.y, tx, ty, speed, 60);
}
