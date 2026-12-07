// Every pixel of the game: dusk courtyard, stands and crowd, striped pitch
// with marked areas, goals with nets, readable kits, a ball that reads at
// speed, the scoreboard, and the goal / full-time banners.
import { VIEW_W, VIEW_H, PITCH, GOAL_HALF, GOAL_CELEBRATE, TEAMS, MATCH_SECONDS } from './config.js';
import { bestPassTarget } from './ai.js';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, state, t) {
  const exc = state.excitement;
  for (const fan of state.crowd) {
    const bounce = Math.abs(Math.sin(t * (2 + exc * 7) + fan.phase)) * (2 + exc * 16);
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - bounce, fan.r, 0, Math.PI * 2);
    ctx.fill();
    if (fan.flag && exc > 0.25) {
      ctx.strokeStyle = fan.flag;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fan.x, fan.y - bounce - fan.r);
      ctx.lineTo(fan.x + 7, fan.y - bounce - fan.r - 9 - Math.sin(t * 9 + fan.phase) * 3);
      ctx.stroke();
    }
  }
}

function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  // Grass with mowing stripes.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(x + (w / 8) * i, y, w / 8, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, cy, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + w / 2, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), cy - 130, 150, 260);
    ctx.strokeRect(Math.min(gx, gx + dir * 62), cy - 78, 62, 156);
    ctx.beginPath();
    ctx.arc(gx + dir * 104, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cornerY of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(gx, cornerY, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  const gx = side === 0 ? x : x + w;
  const dir = side === 0 ? -1 : 1;
  const depth = 26;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(gx, gx + dir * depth), cy - GOAL_HALF, depth, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(gx, cy + i * (GOAL_HALF / 3.5));
    ctx.lineTo(gx + dir * depth, cy + i * (GOAL_HALF / 3.5));
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(gx, cy - GOAL_HALF);
  ctx.lineTo(gx, cy + GOAL_HALF);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx, cy - GOAL_HALF);
  ctx.lineTo(gx + dir * depth, cy - GOAL_HALF);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx, cy + GOAL_HALF);
  ctx.lineTo(gx + dir * depth, cy + GOAL_HALF);
  ctx.stroke();
}

function drawPlayer(ctx, p, state, t) {
  const team = TEAMS[p.team];
  const isControlled = p === state.controlled && state.phase === 'play';
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 13, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle, shorts, head.
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 9, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.face) * 4, p.y - 4 + Math.sin(p.face) * 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 1);
  // Name tag for the carrier and the controlled player.
  if (state.ball.owner === p || isControlled) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = p.name.toUpperCase();
    const tw = ctx.measureText(label).width + 10;
    roundRect(ctx, p.x - tw / 2, p.y - 42, tw, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, p.x, p.y - 33);
  }
  // Stamina bar over the controlled player.
  if (isControlled) {
    const w = 44;
    const frac = Math.max(0, p.stamina / 100);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, p.x - w / 2, p.y - 56, w, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = frac > 0.35 ? '#7CFC66' : '#ff5a4e';
    roundRect(ctx, p.x - w / 2 + 1, p.y - 55, (w - 2) * frac, 5, 2.5);
    ctx.fill();
  }
}

function drawBall(ctx, ball) {
  const groundY = ball.y;
  // Shadow on the ground shrinks as the ball rises.
  const shScale = Math.max(0.35, 1 - ball.z / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, groundY + 8, 11 * shScale, 4 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = groundY - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(ball.x - 3, by - 2, 2.6, 0, Math.PI * 2);
  ctx.arc(ball.x + 4, by + 3, 2.2, 0, Math.PI * 2);
  ctx.arc(ball.x + 3, by - 5, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Speed streak when the ball flies.
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / sp) * 26, by - (ball.vy / sp) * 26);
    ctx.lineTo(ball.x - (ball.vx / sp) * 8, by - (ball.vy / sp) * 8);
    ctx.stroke();
  }
}

function drawScoreboard(ctx, state) {
  const w = 430;
  const x = VIEW_W / 2 - w / 2;
  const y = 8;
  const h = 64;
  ctx.fillStyle = 'rgba(8,18,24,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('COURTYARD CUP', x + w / 2, y + 11);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillText('FOXES', x + 78, y + 33);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillText('CATS', x + w - 78, y + 33);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2, y + 32);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = state.time <= 10 && state.phase === 'play' ? '#ff5a4e' : '#ffd23f';
  ctx.fillText(fmtClock(state.time), x + w / 2, y + 54);
}

function drawBanner(ctx, state, t) {
  if (state.phase === 'goal') {
    const pop = Math.min(1, (GOAL_CELEBRATE - state.phaseT) * 4);
    const scale = 0.7 + 0.3 * Math.min(1, pop);
    ctx.save();
    ctx.translate(VIEW_W / 2, 300);
    ctx.scale(scale, scale);
    ctx.rotate(Math.sin(t * 3) * 0.02);
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('GOAL!', 0, 0);
    ctx.restore();
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    const scorer = state.lastScorer ? `${state.lastScorer} finds the net!` : '';
    ctx.fillText(scorer, VIEW_W / 2, 372);
  }
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(6,14,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('COURTYARD CUP', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('5-a-side street football under the floodlights', VIEW_W / 2, 236);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillText('HARBOR FOXES', VIEW_W / 2 - 190, 300);
  ctx.fillStyle = '#fff';
  ctx.fillText('vs', VIEW_W / 2, 300);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillText('EMBER CATS', VIEW_W / 2 + 190, 300);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('Move  WASD / Arrows      Sprint  Shift (drains stamina)', VIEW_W / 2, 372);
  ctx.fillText('Pass  Space      Shoot  C (hold to charge) or Click to aim', VIEW_W / 2, 402);
  ctx.fillText('Tackle  Space when defending      2-minute match — most goals wins', VIEW_W / 2, 432);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 26px system-ui, sans-serif';
  const blink = 0.65 + Math.sin(state.t * 4) * 0.35;
  ctx.globalAlpha = blink;
  ctx.fillText('Press ENTER to kick off', VIEW_W / 2, 500);
  ctx.globalAlpha = 1;
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(6,14,20,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, 220);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(
    `${TEAMS[0].name} ${state.score[0]}  –  ${state.score[1]} ${TEAMS[1].name}`,
    VIEW_W / 2,
    300,
  );
  const winner =
    state.score[0] === state.score[1]
      ? 'Honours even — a courtyard classic.'
      : `${TEAMS[state.score[0] > state.score[1] ? 0 : 1].name} lift the Courtyard Cup!`;
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(winner, VIEW_W / 2, 360);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press ENTER for a rematch', VIEW_W / 2, 420);
}

function drawHints(ctx, state) {
  if (state.phase !== 'play') return;
  ctx.textAlign = 'center';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('WASD move · Shift sprint · Space pass / tackle · C or Click shoot', VIEW_W / 2, VIEW_H - 12);
  if (state.shotCharge > 0) {
    const w = 180;
    const x = VIEW_W / 2 - w / 2;
    const y = VIEW_H - 44;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x, y, w, 12, 6);
    ctx.fill();
    ctx.fillStyle = state.shotCharge > 0.7 ? '#ff5a4e' : '#ffd23f';
    roundRect(ctx, x + 2, y + 2, (w - 4) * state.shotCharge, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('SHOT POWER', VIEW_W / 2, y - 6);
  }
  // Mouse aim marker.
  if (state.aim) {
    ctx.strokeStyle = 'rgba(255,210,63,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(state.aim.x, state.aim.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(state.aim.x - 18, state.aim.y);
    ctx.lineTo(state.aim.x - 6, state.aim.y);
    ctx.moveTo(state.aim.x + 6, state.aim.y);
    ctx.lineTo(state.aim.x + 18, state.aim.y);
    ctx.moveTo(state.aim.x, state.aim.y - 18);
    ctx.lineTo(state.aim.x, state.aim.y - 6);
    ctx.moveTo(state.aim.x, state.aim.y + 6);
    ctx.lineTo(state.aim.x, state.aim.y + 18);
    ctx.stroke();
  }
}

function drawPassTarget(ctx, state, t) {
  // While the human carries the ball, mark the teammate a pass would pick:
  // shaping the move is visible before the pass is made.
  if (state.phase !== 'play') return;
  const carrier = state.ball.owner;
  if (!carrier || carrier !== state.controlled) return;
  const target = bestPassTarget(state, carrier);
  if (!target) return;
  const pulse = 20 + Math.sin(t * 6) * 3;
  ctx.strokeStyle = 'rgba(255,210,63,0.95)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(target.x, target.y, pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([2, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(carrier.x, carrier.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawConfetti(ctx, state) {
  for (const pt of state.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.s / 2, -pt.s / 4, pt.s, pt.s / 2);
    ctx.restore();
  }
}

export function render(ctx, state) {
  const t = state.t;
  // Dusk sky and brick wall.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#1b2a4a');
  sky.addColorStop(0.55, '#27395e');
  sky.addColorStop(1, '#1a2438');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Floodlight glows.
  for (const fx of [180, VIEW_W - 180]) {
    const glow = ctx.createRadialGradient(fx, 40, 10, fx, 40, 260);
    glow.addColorStop(0, 'rgba(255,240,190,0.28)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Stands: dark bands top and bottom, with the crowd.
  ctx.fillStyle = '#141d2b';
  ctx.fillRect(0, 20, VIEW_W, 88);
  ctx.fillRect(0, VIEW_H - 108, VIEW_W, 88);
  ctx.fillStyle = '#0e1622';
  ctx.fillRect(0, 108, VIEW_W, 10);
  ctx.fillRect(0, VIEW_H - 118, VIEW_W, 10);
  drawCrowd(ctx, state, t);

  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);

  // Ball under players when it is on the ground behind them is fine; draw
  // players sorted by y so nearer players overlap farther ones.
  const players = [...state.players].sort((a, b) => a.y - b.y);
  drawPassTarget(ctx, state, t);
  drawBall(ctx, state.ball);
  for (const p of players) drawPlayer(ctx, p, state, t);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  drawBanner(ctx, state, t);
  drawHints(ctx, state);
  if (state.phase === 'menu') drawMenu(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.phase === 'kickoff' && state.kickoffMsg) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(state.kickoffMsg, VIEW_W / 2, 300);
  }
}

export { MATCH_SECONDS, fmtClock };
