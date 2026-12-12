// Personaje placeholder estilo cartoon/anime dibujado en canvas.
// Se usa cuando no existen los frames reales. Coordenadas en el espacio del frame (768 x 1024).

const W = 768;
const H = 1024;
const TAU = Math.PI * 2;

const COLORS = {
  skin: "#ffe1cf",
  skinShade: "#f6c7b1",
  hair: "#3d2c6e",
  hairLight: "#5a43a0",
  outfit: "#7c5cff",
  outfitDark: "#5b3fd6",
  collar: "#ffffff",
  legs: "#2b2340",
  shoes: "#ff6fa8",
  iris: "#6a4cff",
  irisDark: "#2e1f7a",
  blush: "rgba(255, 120, 150, 0.35)",
  line: "#2a1d4a",
};

const SHOULDER_L = { x: 296, y: 575 };
const SHOULDER_R = { x: 472, y: 575 };
const REST_L = { x: 262, y: 800 };
const REST_R = { x: 506, y: 800 };
const ARM_SEGMENT = 135;

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPoint = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Calcula la pose del personaje para una animación y un frame. */
export function getPose(name, index, total, handAnchor) {
  const n = Math.max(1, total);
  const t = n > 1 ? index / (n - 1) : 1; // 0..1 (animaciones de una vez)
  const c = index / n; // 0..1 cíclico (loops)
  const breathe = Math.sin(c * TAU);

  const pose = {
    bob: breathe * 6,
    lift: 0,
    headTilt: 0,
    eyeX: 0,
    eyeY: 0,
    blink: 0, // 0 abiertos, 1 cerrados
    happyEyes: false,
    mouth: 0, // apertura 0..1
    smile: 0.6,
    handL: { ...REST_L },
    handR: { ...REST_R },
    pointing: false,
    turn: 0, // ángulo en radianes
  };

  switch (name) {
    case "idle": {
      pose.handL.y += breathe * 4;
      pose.handR.y += breathe * 4;
      pose.headTilt = Math.sin(c * TAU) * 0.02;
      if (c > 0.42 && c < 0.54) pose.blink = 1 - Math.abs((c - 0.48) / 0.06);
      break;
    }
    case "think": {
      pose.bob = breathe * 3;
      pose.headTilt = 0.08 + Math.sin(c * TAU) * 0.03;
      pose.eyeX = 10;
      pose.eyeY = -16;
      pose.smile = 0.1;
      pose.mouth = 0.12;
      pose.handR = { x: 430 + Math.sin(c * TAU) * 4, y: 505 };
      pose.handL = { x: 360, y: 700 };
      break;
    }
    case "talk": {
      pose.bob = breathe * 4;
      pose.mouth = Math.abs(Math.sin(c * TAU * 3)) * 0.9 + 0.05;
      pose.headTilt = Math.sin(c * TAU) * 0.035;
      pose.handR = { x: 560 + Math.sin(c * TAU) * 18, y: 720 + Math.cos(c * TAU * 2) * 20 };
      pose.handL = { x: 230 - Math.sin(c * TAU) * 10, y: 780 };
      break;
    }
    case "wave": {
      const raise = clamp01(Math.min(t / 0.15, (1 - t) / 0.15));
      const angle = -Math.PI / 2 + 0.35 + Math.sin(t * TAU * 3) * 0.45 * raise;
      const up = {
        x: SHOULDER_R.x + Math.cos(angle) * 240,
        y: SHOULDER_R.y + Math.sin(angle) * 240,
      };
      pose.handR = lerpPoint(REST_R, up, easeInOut(raise));
      pose.smile = 1;
      pose.mouth = 0.35 * raise;
      pose.happyEyes = raise > 0.6;
      pose.headTilt = -0.05 * raise;
      break;
    }
    case "point": {
      const k = easeOut(t);
      const target = { x: handAnchor.x, y: handAnchor.y };
      const mid = { x: lerp(REST_R.x, target.x, 0.5) + 40, y: lerp(REST_R.y, target.y, 0.5) + 30 };
      // Curva suave del reposo al punto de destino.
      const a = lerpPoint(REST_R, mid, k);
      const b = lerpPoint(mid, target, k);
      pose.handR = lerpPoint(a, b, k);
      pose.pointing = k > 0.4;
      pose.bob = 0; // quieto para que la punta del dedo caiga exacto en handAnchor
      pose.eyeX = 18 * k;
      pose.headTilt = -0.04 * k;
      pose.smile = 0.8;
      break;
    }
    case "tap": {
      const press = Math.sin(t * Math.PI); // 0 -> 1 -> 0
      pose.handR = { x: handAnchor.x + press * 10, y: handAnchor.y + press * 22 };
      pose.pointing = true;
      pose.bob = 0;
      pose.eyeX = 18;
      pose.headTilt = -0.04;
      pose.smile = 0.9;
      pose.mouth = press * 0.25;
      break;
    }
    case "happy": {
      const jump = Math.sin(t * Math.PI);
      pose.lift = jump * 70;
      pose.bob = 0;
      pose.happyEyes = true;
      pose.smile = 1;
      pose.mouth = 0.5 + jump * 0.4;
      pose.handL = lerpPoint(REST_L, { x: 125, y: 440 }, jump);
      pose.handR = lerpPoint(REST_R, { x: 643, y: 440 }, jump);
      break;
    }
    case "turn": {
      pose.turn = c * TAU;
      pose.bob = 0;
      break;
    }
    default:
      break;
  }
  return pose;
}

/** Codo por cinemática inversa simple (dos segmentos de igual largo). */
function elbowFor(shoulder, hand, side) {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const d = Math.min(Math.hypot(dx, dy), ARM_SEGMENT * 2 - 0.01);
  const h = Math.sqrt(Math.max(0, ARM_SEGMENT ** 2 - (d / 2) ** 2));
  const mx = shoulder.x + dx / 2;
  const my = shoulder.y + dy / 2;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular hacia afuera del cuerpo.
  return { x: mx + (-dy / len) * h * side, y: my + (dx / len) * h * side };
}

function drawArm(ctx, shoulder, hand, side, pointing) {
  const elbow = elbowFor(shoulder, hand, side);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Manga
  ctx.strokeStyle = COLORS.outfitDark;
  ctx.lineWidth = 58;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(elbow.x, elbow.y);
  ctx.stroke();
  // Antebrazo
  ctx.strokeStyle = COLORS.skin;
  ctx.lineWidth = 40;
  ctx.beginPath();
  ctx.moveTo(elbow.x, elbow.y);
  ctx.lineTo(hand.x, hand.y);
  ctx.stroke();
  // Puño de la manga
  ctx.strokeStyle = COLORS.collar;
  ctx.lineWidth = 50;
  ctx.beginPath();
  const cuff = lerpPoint(elbow, hand, 0.05);
  ctx.moveTo(elbow.x, elbow.y);
  ctx.lineTo(cuff.x, cuff.y);
  ctx.stroke();

  if (pointing) {
    // Mano cerrada con el índice extendido: la punta del dedo queda exactamente en `hand`.
    const angle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    const palm = { x: hand.x - Math.cos(angle) * 46, y: hand.y - Math.sin(angle) * 46 };
    ctx.strokeStyle = COLORS.skin;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(palm.x, palm.y);
    ctx.lineTo(hand.x - Math.cos(angle) * 6, hand.y - Math.sin(angle) * 6);
    ctx.stroke();
    circle(ctx, palm.x, palm.y, 27, COLORS.skin);
    circle(ctx, palm.x, palm.y, 27, null, COLORS.skinShade, 3);
  } else {
    circle(ctx, hand.x, hand.y, 27, COLORS.skin);
    circle(ctx, hand.x, hand.y, 27, null, COLORS.skinShade, 3);
  }
}

function circle(ctx, x, y, r, fill, stroke, width = 4) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function ellipse(ctx, x, y, rx, ry, fill, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rotation, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawEye(ctx, x, y, pose, squash) {
  const rx = 40 * squash;
  if (pose.happyEyes) {
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(x, y + 14, rx * 0.85, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    return;
  }
  const open = 1 - pose.blink;
  if (open < 0.15) {
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x - rx, y + 6);
    ctx.quadraticCurveTo(x, y + 16, x + rx, y + 6);
    ctx.stroke();
    return;
  }
  const ry = 54 * open;
  ellipse(ctx, x, y, rx, ry, "#ffffff");
  const ix = x + pose.eyeX * squash;
  const iy = y + pose.eyeY * open;
  const grad = ctx.createLinearGradient(ix, iy - ry, ix, iy + ry);
  grad.addColorStop(0, COLORS.irisDark);
  grad.addColorStop(1, COLORS.iris);
  ellipse(ctx, ix, iy + 4, rx * 0.78, ry * 0.82, grad);
  ellipse(ctx, ix, iy + 6, rx * 0.38, ry * 0.42, COLORS.irisDark);
  ellipse(ctx, ix - rx * 0.3, iy - ry * 0.35, rx * 0.26, ry * 0.2, "#ffffff");
  ellipse(ctx, ix + rx * 0.28, iy + ry * 0.35, rx * 0.12, ry * 0.09, "#ffffff");
  // Párpado superior / pestañas
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(x, y, rx + 3, ry + 3, 0, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
}

// La cabeza se dibuja como una esfera: cada rasgo tiene una "longitud" en la esfera
// y se proyecta según el ángulo de giro. Así el perfil se ve redondo y no aplastado.
const HEAD_R = 190;

/** Proyecta un punto de la superficie de la cabeza. */
function project(cx, longitude, turn) {
  const a = turn + longitude;
  return { x: cx + HEAD_R * 0.96 * Math.sin(a), depth: Math.cos(a) };
}

/** Región de la cara (hemisferio frontal) proyectada en 2D. */
function faceRegionPath(ctx, cx, cy, turn) {
  const s = Math.sin(turn);
  const c = Math.cos(turn);
  ctx.save();
  ctx.translate(cx, cy);
  if (s < 0) ctx.scale(-1, 1);
  ctx.beginPath();
  // Media circunferencia del lado hacia el que mira la cara...
  ctx.arc(0, 0, HEAD_R, -Math.PI / 2, Math.PI / 2, false);
  // ...cerrada por el "terminador": una elipse de ancho R·|cos|.
  const rx = Math.max(0.1, HEAD_R * Math.abs(c));
  if (c >= 0) ctx.ellipse(0, 0, rx, HEAD_R, 0, Math.PI / 2, Math.PI * 1.5, false);
  else ctx.ellipse(0, 0, rx, HEAD_R, 0, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.restore();
}

function drawHead(ctx, pose) {
  const cx = 384;
  const cy = 340;
  const turn = pose.turn;
  const facing = Math.cos(turn);

  ctx.save();
  ctx.translate(cx, cy + 150);
  ctx.rotate(pose.headTilt);
  ctx.translate(-cx, -(cy + 150));

  // Coletas (detrás de la cabeza)
  [-1, 1].forEach((side) => {
    const p = project(cx, side * (Math.PI / 2 + 0.15), turn);
    const x = cx + (p.x - cx) * 1.18;
    ellipse(ctx, x, cy + 110, 44, 122, COLORS.hair, side * 0.15 * Math.max(0.3, Math.abs(facing)));
  });

  // Pelo de atrás y cabeza completa en color pelo
  ellipse(ctx, cx, cy - 12, HEAD_R + 24, HEAD_R + 30, COLORS.hair);
  ctx.fillStyle = COLORS.hair;
  ctx.beginPath();
  ctx.moveTo(cx - 205, cy);
  ctx.quadraticCurveTo(cx - 235, cy + 200, cx - 150, cy + 245);
  ctx.lineTo(cx + 150, cy + 245);
  ctx.quadraticCurveTo(cx + 235, cy + 200, cx + 205, cy);
  ctx.fill();

  // Cara (solo la parte visible del hemisferio frontal)
  if (facing > -0.98) {
    ctx.save();
    faceRegionPath(ctx, cx, cy, turn);
    ctx.fillStyle = COLORS.skin;
    ctx.fill();
    ctx.clip();

    // Rubor
    [-1, 1].forEach((side) => {
      const p = project(cx, side * 0.62, turn);
      if (p.depth > 0.1) ellipse(ctx, p.x, cy + 95, 34 * p.depth, 18, COLORS.blush);
    });
    // Ojos
    [-1, 1].forEach((side) => {
      const p = project(cx, side * 0.4, turn);
      if (p.depth > 0.12) drawEye(ctx, p.x, cy + 30, pose, Math.max(0.42, p.depth));
    });
    // Nariz (se nota más de perfil)
    const nose = project(cx, 0, turn);
    if (nose.depth > 0.05 && Math.abs(Math.sin(turn)) > 0.25) {
      ctx.strokeStyle = COLORS.skinShade;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(nose.x, cy + 70);
      ctx.lineTo(nose.x + Math.sign(Math.sin(turn)) * 10, cy + 86);
      ctx.stroke();
    }
    // Boca
    const mouth = project(cx, 0, turn);
    if (mouth.depth > 0.1) {
      const w = Math.max(0.45, mouth.depth);
      const mx = mouth.x;
      const my = cy + 122;
      if (pose.mouth > 0.08) {
        ellipse(ctx, mx, my, 22 * w + pose.mouth * 6, 6 + pose.mouth * 26, "#7a2238");
        ellipse(ctx, mx, my + 4 + pose.mouth * 12, 12 * w, 4 + pose.mouth * 8, "#ff7f96");
      } else {
        ctx.strokeStyle = COLORS.line;
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(mx - 20 * w, my);
        ctx.quadraticCurveTo(mx, my + 18 * pose.smile, mx + 20 * w, my);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Flequillo: casquete de pelo arriba y mechones que siguen el giro
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy - 12, HEAD_R + 24, HEAD_R + 30, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = COLORS.hair;
  ctx.fillRect(cx - 260, cy - 260, 520, 150);
  const tips = 7;
  for (let i = 0; i < tips; i++) {
    const longitude = -1.25 + (2.5 / (tips - 1)) * i;
    const p = project(cx, longitude, turn);
    if (p.depth <= 0) continue;
    const half = 34 * p.depth + 6;
    const tipY = i % 2 === 0 ? cy - 30 : cy - 70;
    ctx.beginPath();
    ctx.moveTo(p.x - half * 1.6, cy - 112);
    ctx.lineTo(p.x + half * 1.6, cy - 112);
    ctx.lineTo(p.x + half * 0.2, tipY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Brillo del pelo
  ctx.strokeStyle = COLORS.hairLight;
  ctx.lineWidth = 12;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx - 40 * facing, cy - 130, 92, Math.PI * 1.15, Math.PI * 1.45);
  ctx.stroke();

  // Pasadores
  [-1, 1].forEach((side) => {
    const p = project(cx, side * 1.12, turn);
    if (p.depth > 0.1) circle(ctx, cx + (p.x - cx) * 1.08, cy - 70, 18, COLORS.shoes);
  });
  ctx.restore();
}

function drawBody(ctx, pose) {
  const facing = Math.cos(pose.turn);
  // De perfil el cuerpo conserva grosor (no se vuelve una línea).
  const squash = 0.62 + 0.38 * Math.abs(facing);
  ctx.save();
  ctx.translate(384, 0);
  ctx.scale(squash, 1);
  ctx.translate(-384, 0);
  // Cuello
  ctx.fillStyle = COLORS.skinShade;
  ctx.fillRect(354, 500, 60, 70);
  // Vestido / sudadera
  ctx.fillStyle = COLORS.outfit;
  ctx.beginPath();
  ctx.moveTo(300, 560);
  ctx.quadraticCurveTo(384, 535, 468, 560);
  ctx.lineTo(512, 880);
  ctx.quadraticCurveTo(384, 905, 256, 880);
  ctx.closePath();
  ctx.fill();
  if (facing > 0.4) {
    // Cuello blanco estilo marinero
    ctx.fillStyle = COLORS.collar;
    ctx.beginPath();
    ctx.moveTo(320, 556);
    ctx.lineTo(384, 640);
    ctx.lineTo(448, 556);
    ctx.quadraticCurveTo(384, 580, 320, 556);
    ctx.fill();
    ellipse(ctx, 384, 655, 22, 16, COLORS.shoes);
  }
  ctx.restore();
}

function drawLegs(ctx, pose) {
  const facing = Math.cos(pose.turn);
  const squash = 0.55 + 0.45 * Math.abs(facing);
  const lift = pose.lift;
  ctx.save();
  ctx.translate(384, 0);
  ctx.scale(squash, 1);
  ctx.translate(-384, 0);
  ctx.strokeStyle = COLORS.legs;
  ctx.lineWidth = 46;
  ctx.lineCap = "round";
  [-1, 1].forEach((s) => {
    const x = 384 + s * 52;
    ctx.beginPath();
    ctx.moveTo(x, 860 - lift);
    ctx.lineTo(x, 975 - lift);
    ctx.stroke();
    ellipse(ctx, x + s * 8, 992 - lift, 44, 22, COLORS.shoes);
  });
  ctx.restore();
}

/**
 * Dibuja el placeholder en un contexto ya escalado al espacio 768 x 1024.
 * @returns {object} la pose usada
 */
export function drawPlaceholder(ctx, name, index, total, handAnchor) {
  const pose = getPose(name, index, total, handAnchor);
  ctx.save();
  drawLegs(ctx, pose);
  ctx.translate(0, pose.bob - pose.lift);
  const showArms = pose.turn === 0 || Math.cos(pose.turn) > 0.6;
  drawBody(ctx, pose);
  drawHead(ctx, pose);
  if (showArms) {
    drawArm(ctx, SHOULDER_L, pose.handL, 1, false);
    drawArm(ctx, SHOULDER_R, pose.handR, -1, pose.pointing);
  }
  ctx.restore();
  return pose;
}

/** Etiqueta con el nombre de la animación y el número de frame (se dibuja sin voltear). */
export function drawPlaceholderLabel(ctx, name, index, total) {
  const text = `${name} ${String(index + 1).padStart(2, "0")}/${total}`;
  ctx.save();
  ctx.font = "bold 34px ui-monospace, Consolas, monospace";
  const width = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(20, 16, 40, 0.65)";
  ctx.beginPath();
  ctx.roundRect(16, 16, width + 28, 52, 12);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, 30, 54);
  ctx.restore();
}

export const PLACEHOLDER_FRAME = { width: W, height: H };
