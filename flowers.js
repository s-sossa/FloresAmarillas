// flowers.js — Botanical Canvas 2D renderer & animation module
// "El jardín que crece contigo" — 21 de marzo, día de las flores amarillas

export const FLOWER_SPECIES = ['girasol', 'margarita', 'tulipan'];

const MAX_DPR = 2;
const SPRITE_LOGICAL_SIZE = 132;
const DEFAULT_BLOOM_DURATION = 1.3;
const REDUCED_BLOOM_DURATION = 0.45;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// Warm, poetic yellow/amber palettes — 3 variants per species
const SPECIES_PALETTES = {
  girasol: [
    {
      petalOuter: '#d97c0f',
      petalMid: '#f2b11a',
      petalInner: '#ffd956',
      petalTip: '#ffe88a',
      diskOuter: '#4a2a0f',
      diskMid: '#311a08',
      diskInner: '#1f1004',
      seedDot: '#b67d2e',
      pollenRing: '#e29e20',
      stemBase: '#3f5f24',
      stemTop: '#5e8534',
      leafDark: '#355420',
      leafLight: '#668f3c',
    },
    {
      petalOuter: '#cc6c0d',
      petalMid: '#eda215',
      petalInner: '#ffcf45',
      petalTip: '#ffe378',
      diskOuter: '#4e260c',
      diskMid: '#2e1607',
      diskInner: '#1c0c03',
      seedDot: '#c0842c',
      pollenRing: '#e8981c',
      stemBase: '#3a5822',
      stemTop: '#567b30',
      leafDark: '#324f1e',
      leafLight: '#5f8636',
    },
    {
      petalOuter: '#e08b17',
      petalMid: '#f7c12a',
      petalInner: '#ffe36e',
      petalTip: '#fff0a3',
      diskOuter: '#543214',
      diskMid: '#381e0a',
      diskInner: '#241206',
      seedDot: '#c9933c',
      pollenRing: '#eab134',
      stemBase: '#456527',
      stemTop: '#688e3a',
      leafDark: '#3c5922',
      leafLight: '#719843',
    },
  ],
  margarita: [
    {
      petalShadow: '#e6c87a',
      petalMid: '#fcf1c8',
      petalTip: '#fffbe8',
      petalVein: '#f2dd96',
      centerOuter: '#c97b14',
      centerMid: '#e8a822',
      centerHighlight: '#ffcf54',
      centerDot: '#9e5a08',
      stemBase: '#456c2a',
      stemTop: '#6c983e',
      leafDark: '#3c6124',
      leafLight: '#76a147',
    },
    {
      petalShadow: '#e6bd5d',
      petalMid: '#fdebab',
      petalTip: '#fff6d4',
      petalVein: '#f0ce6e',
      centerOuter: '#bf6c0e',
      centerMid: '#e39a1c',
      centerHighlight: '#ffc847',
      centerDot: '#914d06',
      stemBase: '#3f6327',
      stemTop: '#648e39',
      leafDark: '#375822',
      leafLight: '#6e9741',
    },
    {
      petalShadow: '#dfc074',
      petalMid: '#f8e6b4',
      petalTip: '#fff8de',
      petalVein: '#ead087',
      centerOuter: '#cc8318',
      centerMid: '#ebb22c',
      centerHighlight: '#ffd966',
      centerDot: '#9d5f0b',
      stemBase: '#496e2c',
      stemTop: '#719d42',
      leafDark: '#416327',
      leafLight: '#7aa54a',
    },
  ],
  tulipan: [
    {
      backOuter: '#cc7c0c',
      backInner: '#eca81c',
      sideBase: '#e39814',
      sideTop: '#ffd447',
      frontBase: '#ebac1e',
      frontMid: '#ffdc5e',
      frontHighlight: '#fff1a6',
      cupShadow: 'rgba(130, 62, 6, 0.42)',
      stemBase: '#3b6434',
      stemTop: '#5f8f47',
      leafDark: '#2f562b',
      leafLight: '#679850',
    },
    {
      backOuter: '#d48d11',
      backInner: '#f4ba2b',
      sideBase: '#e8aa1f',
      sideTop: '#ffe064',
      frontBase: '#f0bc2e',
      frontMid: '#ffe578',
      frontHighlight: '#fff5b8',
      cupShadow: 'rgba(142, 74, 8, 0.36)',
      stemBase: '#3d6636',
      stemTop: '#64944c',
      leafDark: '#32592e',
      leafLight: '#6c9d55',
    },
    {
      backOuter: '#bf650d',
      backInner: '#e6941a',
      sideBase: '#d98412',
      sideTop: '#ffc73b',
      frontBase: '#e59d1c',
      frontMid: '#ffd44d',
      frontHighlight: '#ffea94',
      cupShadow: 'rgba(120, 48, 5, 0.45)',
      stemBase: '#375c31',
      stemTop: '#588643',
      leafDark: '#2c4f28',
      leafLight: '#5f8e4a',
    },
  ],
};

// Deterministic pseudo-random helper
function hashRand(seed) {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  const k = clamp(t, 0, 1);
  return 1 - Math.pow(1 - k, 3);
}

function easeInOutCubic(t) {
  const k = clamp(t, 0, 1);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

function easeOutBackSoft(t) {
  const k = clamp(t, 0, 1);
  const c1 = 1.18;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}

function pickSpecies(seed, explicitSpecies) {
  if (explicitSpecies && FLOWER_SPECIES.includes(explicitSpecies)) {
    return explicitSpecies;
  }
  const idx = Math.floor(hashRand(seed * 1.73 + 0.19) * FLOWER_SPECIES.length);
  return FLOWER_SPECIES[idx % FLOWER_SPECIES.length];
}

// ---------------------------------------------------------------------------
// Offscreen canvas drawing helpers for crisp flower head sprites
// ---------------------------------------------------------------------------

function makeOffscreen(logicalW, logicalH, dpr) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * dpr);
  canvas.height = Math.round(logicalH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
}

function drawGirasolHead(ctx, cx, cy, radius, p, seedOffset) {
  // Subtle warm drop glow behind petals inside sprite
  const backGlow = ctx.createRadialGradient(cx, cy, radius * 0.25, cx, cy, radius * 1.18);
  backGlow.addColorStop(0, 'rgba(255, 200, 60, 0.28)');
  backGlow.addColorStop(1, 'rgba(255, 190, 40, 0)');
  ctx.fillStyle = backGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2);
  ctx.fill();

  const outerCount = 18;
  const innerCount = 18;

  // Back crown of deeper amber petals
  for (let i = 0; i < outerCount; i++) {
    const angle = (i / outerCount) * Math.PI * 2 + seedOffset * 0.12;
    const lenJitter = 0.93 + hashRand(i * 3.1 + seedOffset) * 0.13;
    const pLen = radius * 1.02 * lenJitter;
    const pWid = radius * 0.21;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(radius * 0.2, 0, pLen, 0);
    grad.addColorStop(0, '#9c4e06');
    grad.addColorStop(0.28, p.petalOuter);
    grad.addColorStop(0.75, p.petalMid);
    grad.addColorStop(1, p.petalInner);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(radius * 0.24, 0);
    ctx.bezierCurveTo(
      radius * 0.42, -pWid,
      pLen * 0.78, -pWid * 0.72,
      pLen, 0
    );
    ctx.bezierCurveTo(
      pLen * 0.78, pWid * 0.72,
      radius * 0.42, pWid,
      radius * 0.24, 0
    );
    ctx.fill();
    ctx.restore();
  }

  // Front crown of luminous golden petals (staggered)
  for (let i = 0; i < innerCount; i++) {
    const angle = ((i + 0.5) / innerCount) * Math.PI * 2 + seedOffset * 0.12;
    const lenJitter = 0.9 + hashRand(i * 5.7 + seedOffset + 9) * 0.14;
    const pLen = radius * 0.98 * lenJitter;
    const pWid = radius * 0.19;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(radius * 0.25, 0, pLen, 0);
    grad.addColorStop(0, p.petalOuter);
    grad.addColorStop(0.25, p.petalMid);
    grad.addColorStop(0.72, p.petalInner);
    grad.addColorStop(1, p.petalTip);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(radius * 0.25, 0);
    ctx.bezierCurveTo(
      radius * 0.44, -pWid,
      pLen * 0.76, -pWid * 0.68,
      pLen, 0
    );
    ctx.bezierCurveTo(
      pLen * 0.76, pWid * 0.68,
      radius * 0.44, pWid,
      radius * 0.25, 0
    );
    ctx.fill();

    // Delicate center highlight crease
    ctx.strokeStyle = 'rgba(255, 248, 195, 0.38)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(radius * 0.36, 0);
    ctx.lineTo(pLen * 0.84, 0);
    ctx.stroke();

    ctx.restore();
  }

  // Subtle pollen collar around the disk
  const diskR = radius * 0.41;
  const collar = ctx.createRadialGradient(cx, cy, diskR * 0.78, cx, cy, diskR * 1.18);
  collar.addColorStop(0, 'rgba(226, 158, 32, 0.85)');
  collar.addColorStop(0.55, 'rgba(226, 158, 32, 0.35)');
  collar.addColorStop(1, 'rgba(226, 158, 32, 0)');
  ctx.fillStyle = collar;
  ctx.beginPath();
  ctx.arc(cx, cy, diskR * 1.18, 0, Math.PI * 2);
  ctx.fill();

  // Warm dark seed disk
  const diskGrad = ctx.createRadialGradient(
    cx - diskR * 0.16,
    cy - diskR * 0.18,
    diskR * 0.08,
    cx,
    cy,
    diskR
  );
  diskGrad.addColorStop(0, p.diskInner);
  diskGrad.addColorStop(0.55, p.diskMid);
  diskGrad.addColorStop(0.88, p.diskOuter);
  diskGrad.addColorStop(1, '#7a4511');
  ctx.fillStyle = diskGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, diskR, 0, Math.PI * 2);
  ctx.fill();

  // Fibonacci spiral seed texture
  const seedCount = 96;
  for (let i = 0; i < seedCount; i++) {
    const frac = Math.sqrt((i + 0.5) / seedCount);
    const r = frac * diskR * 0.91;
    const a = i * GOLDEN_ANGLE + seedOffset;
    const sx = cx + Math.cos(a) * r;
    const sy = cy + Math.sin(a) * r;
    const dotR = 0.75 + frac * 1.05;

    ctx.fillStyle = frac > 0.68
      ? p.pollenRing
      : frac > 0.35
        ? p.seedDot
        : 'rgba(130, 82, 32, 0.65)';
    ctx.globalAlpha = 0.42 + frac * 0.48;
    ctx.beginPath();
    ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Soft sunlit rim on upper disk
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, diskR * 0.96, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();
}

function drawMargaritaHead(ctx, cx, cy, radius, p, seedOffset) {
  // Soft airy halo behind delicate petals
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.18, cx, cy, radius * 1.16);
  halo.addColorStop(0, 'rgba(255, 244, 185, 0.28)');
  halo.addColorStop(1, 'rgba(255, 236, 150, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.16, 0, Math.PI * 2);
  ctx.fill();

  const backCount = 13;
  const frontCount = 13;

  // Back petals (slightly warmer cream-gold for layered depth)
  for (let i = 0; i < backCount; i++) {
    const angle = (i / backCount) * Math.PI * 2 + seedOffset * 0.2;
    const lenJitter = 0.91 + hashRand(i * 4.3 + seedOffset) * 0.14;
    const pLen = radius * 1.03 * lenJitter;
    const pWid = radius * 0.165;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(radius * 0.16, 0, pLen, 0);
    grad.addColorStop(0, p.petalShadow);
    grad.addColorStop(0.38, p.petalMid);
    grad.addColorStop(1, p.petalTip);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(radius * 0.16, 0);
    ctx.bezierCurveTo(
      radius * 0.36, -pWid,
      pLen * 0.82, -pWid * 1.04,
      pLen, 0
    );
    ctx.bezierCurveTo(
      pLen * 0.82, pWid * 1.04,
      radius * 0.36, pWid,
      radius * 0.16, 0
    );
    ctx.fill();
    ctx.restore();
  }

  // Front delicate rounded petals
  for (let i = 0; i < frontCount; i++) {
    const angle = ((i + 0.52) / frontCount) * Math.PI * 2 + seedOffset * 0.2;
    const lenJitter = 0.89 + hashRand(i * 6.9 + seedOffset + 4) * 0.15;
    const pLen = radius * 1.01 * lenJitter;
    const pWid = radius * 0.155;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(radius * 0.16, 0, pLen, 0);
    grad.addColorStop(0, p.petalVein);
    grad.addColorStop(0.28, p.petalMid);
    grad.addColorStop(0.82, p.petalTip);
    grad.addColorStop(1, '#ffffff');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(radius * 0.16, 0);
    ctx.bezierCurveTo(
      radius * 0.36, -pWid * 0.94,
      pLen * 0.84, -pWid * 1.02,
      pLen, 0
    );
    ctx.bezierCurveTo(
      pLen * 0.84, pWid * 1.02,
      radius * 0.36, pWid * 0.94,
      radius * 0.16, 0
    );
    ctx.fill();

    // Faint inner vein line
    ctx.strokeStyle = 'rgba(222, 186, 86, 0.26)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(radius * 0.28, 0);
    ctx.lineTo(pLen * 0.78, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Warm honey-ochre center dome
  const centerR = radius * 0.30;
  const centerGrad = ctx.createRadialGradient(
    cx - centerR * 0.28,
    cy - centerR * 0.28,
    centerR * 0.08,
    cx,
    cy,
    centerR * 1.05
  );
  centerGrad.addColorStop(0, p.centerHighlight);
  centerGrad.addColorStop(0.58, p.centerMid);
  centerGrad.addColorStop(1, p.centerOuter);

  ctx.fillStyle = centerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.fill();

  // Stippled pollen texture
  const dots = 42;
  for (let i = 0; i < dots; i++) {
    const frac = Math.sqrt((i + 0.5) / dots);
    const r = frac * centerR * 0.86;
    const a = i * GOLDEN_ANGLE + seedOffset;
    const sx = cx + Math.cos(a) * r;
    const sy = cy + Math.sin(a) * r;

    ctx.fillStyle = frac > 0.58 ? p.centerDot : 'rgba(255, 240, 175, 0.52)';
    ctx.globalAlpha = 0.35 + frac * 0.35;
    ctx.beginPath();
    ctx.arc(sx, sy, 0.85 + frac * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTulipanHead(ctx, cx, cy, radius, p, seedOffset) {
  // Tulip head is anchored slightly lower inside its sprite so the chalice blooms up from stem
  const baseY = cy + radius * 0.62;
  const h = radius * 1.56;
  const w = radius * 0.72;
  const asymmetry = (hashRand(seedOffset * 3.1) - 0.5) * radius * 0.06;

  // Soft warm aura behind tulip cup
  const halo = ctx.createRadialGradient(cx, cy - radius * 0.08, radius * 0.14, cx, cy - radius * 0.08, radius * 1.15);
  halo.addColorStop(0, 'rgba(255, 214, 78, 0.25)');
  halo.addColorStop(1, 'rgba(255, 198, 52, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy - radius * 0.08, radius * 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Back center petal (deep warm golden inside)
  const backGrad = ctx.createLinearGradient(cx, baseY, cx, baseY - h);
  backGrad.addColorStop(0, p.backOuter);
  backGrad.addColorStop(0.5, p.backInner);
  backGrad.addColorStop(1, p.frontMid);
  ctx.fillStyle = backGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.24, baseY - h * 0.1);
  ctx.bezierCurveTo(
    cx - w * 0.72, baseY - h * 0.55,
    cx - w * 0.36, baseY - h * 1.02,
    cx + asymmetry, baseY - h * 1.04
  );
  ctx.bezierCurveTo(
    cx + w * 0.38, baseY - h * 1.02,
    cx + w * 0.72, baseY - h * 0.55,
    cx + w * 0.24, baseY - h * 0.1
  );
  ctx.closePath();
  ctx.fill();

  // Left outer curving petal
  const leftGrad = ctx.createLinearGradient(cx - w * 0.85, baseY - h * 0.4, cx - w * 0.08, baseY - h * 0.92);
  leftGrad.addColorStop(0, p.backOuter);
  leftGrad.addColorStop(0.42, p.sideBase);
  leftGrad.addColorStop(0.84, p.sideTop);
  leftGrad.addColorStop(1, p.frontHighlight);
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(cx + w * 0.04, baseY);
  ctx.bezierCurveTo(
    cx - w * 0.76, baseY - h * 0.08,
    cx - w * 1.08, baseY - h * 0.62,
    cx - w * 0.58 + asymmetry * 0.6, baseY - h * 0.94
  );
  ctx.bezierCurveTo(
    cx - w * 0.28, baseY - h * 0.86,
    cx - w * 0.04, baseY - h * 0.48,
    cx + w * 0.06, baseY
  );
  ctx.closePath();
  ctx.fill();

  // Right outer curving petal
  const rightGrad = ctx.createLinearGradient(cx + w * 0.85, baseY - h * 0.35, cx + w * 0.08, baseY - h * 0.9);
  rightGrad.addColorStop(0, p.backOuter);
  rightGrad.addColorStop(0.45, p.sideBase);
  rightGrad.addColorStop(0.84, p.sideTop);
  rightGrad.addColorStop(1, p.frontHighlight);
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.04, baseY);
  ctx.bezierCurveTo(
    cx + w * 0.78, baseY - h * 0.08,
    cx + w * 1.08, baseY - h * 0.6,
    cx + w * 0.56 + asymmetry * 0.6, baseY - h * 0.93
  );
  ctx.bezierCurveTo(
    cx + w * 0.28, baseY - h * 0.86,
    cx + w * 0.04, baseY - h * 0.48,
    cx - w * 0.06, baseY
  );
  ctx.closePath();
  ctx.fill();

  // Warm inner cup shadow where petals overlap
  const shadowGrad = ctx.createRadialGradient(cx, baseY - h * 0.14, 2, cx, baseY - h * 0.18, w * 0.68);
  shadowGrad.addColorStop(0, p.cupShadow);
  shadowGrad.addColorStop(1, 'rgba(130, 62, 6, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(cx, baseY - h * 0.16, w * 0.68, 0, Math.PI * 2);
  ctx.fill();

  // Front silky center petal
  const frontGrad = ctx.createLinearGradient(cx - w * 0.2, baseY, cx + w * 0.15, baseY - h * 0.98);
  frontGrad.addColorStop(0, p.backInner);
  frontGrad.addColorStop(0.28, p.frontBase);
  frontGrad.addColorStop(0.72, p.frontMid);
  frontGrad.addColorStop(1, p.frontHighlight);
  ctx.fillStyle = frontGrad;
  ctx.beginPath();
  ctx.moveTo(cx, baseY + 1);
  ctx.bezierCurveTo(
    cx - w * 0.52, baseY - h * 0.04,
    cx - w * 0.66, baseY - h * 0.58,
    cx - w * 0.02 + asymmetry * 0.4, baseY - h * 0.97
  );
  ctx.bezierCurveTo(
    cx + w * 0.64, baseY - h * 0.58,
    cx + w * 0.52, baseY - h * 0.04,
    cx, baseY + 1
  );
  ctx.closePath();
  ctx.fill();

  // Silky specular sheen on front petal
  const sheen = ctx.createLinearGradient(cx - w * 0.18, baseY - h * 0.72, cx + w * 0.1, baseY - h * 0.2);
  sheen.addColorStop(0, 'rgba(255, 252, 215, 0.52)');
  sheen.addColorStop(0.55, 'rgba(255, 245, 175, 0.12)');
  sheen.addColorStop(1, 'rgba(255, 245, 175, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.04, baseY - h * 0.88);
  ctx.bezierCurveTo(
    cx - w * 0.34, baseY - h * 0.55,
    cx - w * 0.22, baseY - h * 0.18,
    cx - w * 0.02, baseY - h * 0.08
  );
  ctx.bezierCurveTo(
    cx + w * 0.08, baseY - h * 0.32,
    cx + w * 0.12, baseY - h * 0.62,
    cx - w * 0.04, baseY - h * 0.88
  );
  ctx.fill();

  // Tiny green calyx clasp at base of cup
  const calyxGrad = ctx.createLinearGradient(cx, baseY + 3, cx, baseY - h * 0.12);
  calyxGrad.addColorStop(0, p.stemBase);
  calyxGrad.addColorStop(1, p.stemTop);
  ctx.fillStyle = calyxGrad;
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 1, w * 0.19, h * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
}

function createHaloSprite(dpr) {
  const size = 96;
  const { canvas, ctx } = makeOffscreen(size, size, dpr);
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, 'rgba(255, 232, 132, 0.72)');
  grad.addColorStop(0.28, 'rgba(255, 212, 92, 0.34)');
  grad.addColorStop(0.62, 'rgba(255, 190, 72, 0.09)');
  grad.addColorStop(1, 'rgba(255, 180, 60, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

// ---------------------------------------------------------------------------
// Public API: createSpriteCache
// ---------------------------------------------------------------------------

export function createSpriteCache(dpr = 1) {
  const safeDpr = clamp(dpr || 1, 1, MAX_DPR);
  const sprites = {
    girasol: [],
    margarita: [],
    tulipan: [],
  };

  const c = SPRITE_LOGICAL_SIZE / 2;
  const headRadius = SPRITE_LOGICAL_SIZE * 0.37;

  for (const species of FLOWER_SPECIES) {
    const palettes = SPECIES_PALETTES[species];
    for (let v = 0; v < palettes.length; v++) {
      const { canvas, ctx } = makeOffscreen(SPRITE_LOGICAL_SIZE, SPRITE_LOGICAL_SIZE, safeDpr);
      const seedOffset = v * 2.13 + (species === 'girasol' ? 0.5 : species === 'margarita' ? 1.4 : 2.3);
      if (species === 'girasol') {
        drawGirasolHead(ctx, c, c, headRadius, palettes[v], seedOffset);
      } else if (species === 'margarita') {
        drawMargaritaHead(ctx, c, c, headRadius, palettes[v], seedOffset);
      } else {
        drawTulipanHead(ctx, c, c, headRadius * 0.88, palettes[v], seedOffset);
      }
      sprites[species].push(canvas);
    }
  }

  return {
    dpr: safeDpr,
    logicalSize: SPRITE_LOGICAL_SIZE,
    sprites,
    halo: createHaloSprite(safeDpr),
  };
}

let fallbackCache = null;
function ensureSpriteCache(spriteCache) {
  if (spriteCache && spriteCache.sprites) return spriteCache;
  if (!fallbackCache) {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    fallbackCache = createSpriteCache(dpr);
  }
  return fallbackCache;
}

// ---------------------------------------------------------------------------
// Public API: createFlower
// ---------------------------------------------------------------------------

export function createFlower(options = {}) {
  const {
    id = `f-${Math.random().toString(36).slice(2, 9)}`,
    x = 0,
    y = 0,
    species: explicitSpecies,
    size,
    tilt,
    seed: explicitSeed,
    isAmbient = false,
    groundY,
    horizonY,
    width,
    height,
    viewportScale,
  } = options;

  const seed = explicitSeed !== undefined ? explicitSeed : Math.random() * 1000;
  const r1 = hashRand(seed + 1.1);
  const r2 = hashRand(seed + 2.3);
  const r3 = hashRand(seed + 3.7);
  const r4 = hashRand(seed + 4.9);
  const r5 = hashRand(seed + 6.1);

  const species = pickSpecies(seed, explicitSpecies);
  const variant = Math.floor(r1 * 3) % 3;

  // Fluid viewport scale (280×653 -> 2560×1440+)
  let vpScale = 1;
  if (typeof viewportScale === 'number' && viewportScale > 0) {
    vpScale = clamp(viewportScale, 0.58, 1.42);
  } else if (typeof width === 'number' && typeof height === 'number' && width > 0 && height > 0) {
    vpScale = clamp(Math.min(width, height) / 760, 0.58, 1.42);
  } else if (typeof height === 'number' && height > 0) {
    vpScale = clamp(height / 820, 0.58, 1.38);
  }

  // Atmospheric depth (0 = horizon, 1 = foreground)
  let depth = 0.65;
  if (typeof horizonY === 'number' && typeof groundY === 'number' && groundY > horizonY) {
    depth = clamp((y - horizonY) / (groundY - horizonY), 0, 1);
  } else if (typeof height === 'number' && height > 0) {
    const approxHorizon = height * 0.45;
    depth = clamp((y - approxHorizon) / (height - approxHorizon), 0, 1);
  }

  // Scale gracefully with depth, species, and viewport dimensions
  const speciesScaleMod = species === 'girasol' ? 1.1 : species === 'margarita' ? 0.94 : 0.98;
  const baseDepthScale = lerp(0.56, 1.14, Math.pow(depth, 0.85));
  const ambientMod = isAmbient ? 0.72 + r2 * 0.24 : 1.0 + r2 * 0.16;
  const computedScale = size !== undefined ? size : baseDepthScale * speciesScaleMod * ambientMod * vpScale;

  const speciesStemBase = species === 'girasol' ? 88 : species === 'margarita' ? 70 : 68;
  const stemHeight = speciesStemBase * computedScale * (0.9 + r3 * 0.22);

  const flowerTilt = tilt !== undefined ? tilt : (r4 - 0.5) * (species === 'tulipan' ? 0.22 : 0.28);
  const stemCurve = (r5 - 0.5) * stemHeight * 0.42;

  const baseHeadRadius = (species === 'girasol' ? 28 : species === 'margarita' ? 24 : 23) * computedScale;

  return {
    id,
    x,
    y,
    targetX: x,
    targetY: y,
    baseX: x,
    baseY: y,
    species,
    depth,
    scale: computedScale,
    baseScale: computedScale / vpScale,
    tilt: flowerTilt,
    swayPhase: r1 * Math.PI * 2,
    swayAmp: (isAmbient ? 0.045 : 0.062) + r2 * 0.032,
    stemHeight,
    stemCurve,
    bloomProgress: isAmbient ? 1 : 0,
    openAmount: isAmbient ? 0.28 + r3 * 0.16 : 0.35,
    glowIntensity: isAmbient ? 0 : 0.42,
    heartProgress: 0,
    isAmbient,
    seed,
    variant,
    createdAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    hitRadius: Math.max(24, baseHeadRadius * 1.18),
  };
}

// ---------------------------------------------------------------------------
// Geometry helper shared by update, draw, head position, and hit-test
// ---------------------------------------------------------------------------

function computeFlowerGeometry(flower, elapsed, reducedMotion) {
  const bloom = clamp(flower.bloomProgress, 0, 1);
  const heart = easeInOutCubic(flower.heartProgress || 0);

  // Staged organic bloom growth (~1.3s):
  // 1) golden soil ripple (0..0.35)
  // 2) tender arched stem that gently straightens (0..0.52)
  // 3) staggered left & right leaves (0.20..0.62 and 0.28..0.70)
  // 4) visible bud (0.32..0.54) opening into full corolla with soft elastic bounce
  const rippleProgress = clamp(bloom / 0.35, 0, 1);
  const stemGrowth = easeOutCubic(clamp(bloom / 0.52, 0, 1));
  const leafLeftGrowth = easeOutCubic(clamp((bloom - 0.2) / 0.42, 0, 1));
  const leafRightGrowth = easeOutCubic(clamp((bloom - 0.28) / 0.42, 0, 1));
  const leafGrowth = Math.max(leafLeftGrowth, leafRightGrowth);
  const budProgress = clamp((bloom - 0.32) / 0.22, 0, 1);
  const headRaw = clamp((bloom - 0.46) / 0.54, 0, 1);
  const headGrowth = reducedMotion ? easeOutCubic(headRaw) : Math.max(0, easeOutBackSoft(headRaw));

  // Gentle wind sway (calm under reduced motion)
  const motionScale = reducedMotion ? 0.16 : 1;
  const primaryWave = Math.sin(elapsed * 1.05 + flower.swayPhase) * flower.swayAmp;
  const gustWave = Math.sin(elapsed * 0.38 + flower.x * 0.008) * flower.swayAmp * 0.55;
  const swayAngle = (primaryWave + gustWave) * motionScale * (1 - heart * 0.72);

  const openFactor = 1 + clamp(flower.openAmount ?? 0.35, 0, 1) * 0.28;
  const headScale = flower.scale * openFactor;

  // Normal stem vs shorter ethereal stem in heart constellation
  const fullStem = flower.stemHeight;
  const heartStem = Math.max(16, 22 * clamp(flower.scale, 0.58, 1.0));
  const effectiveStem = lerp(fullStem, heartStem, heart) * stemGrowth;

  // Tender young stem begins more arched and straightens as it matures
  const archUnfold = 1 + (1 - easeOutCubic(clamp(bloom / 0.78, 0, 1))) * 0.95;
  const totalTilt = lerp(flower.tilt, flower.tilt * 0.18, heart) + swayAngle;
  const swayTipX = Math.sin(totalTilt) * effectiveStem * 0.85;
  const curveX = lerp(flower.stemCurve * archUnfold, flower.stemCurve * 0.12, heart) * stemGrowth;

  // In normal mode, (flower.x, flower.y) is the rooted base in the soil.
  // In heart mode (heart -> 1), smoothly align so the *flower head* lands right on (flower.x, flower.y)!
  const relHeadX = swayTipX + curveX * 0.18;
  const relHeadY = -effectiveStem * (0.94 + Math.cos(totalTilt) * 0.06);

  const baseX = flower.x - relHeadX * heart;
  const baseY = flower.y - relHeadY * heart;

  const headX = baseX + relHeadX;
  const headY = baseY + relHeadY;

  const cpX = baseX + curveX * 0.72 + swayTipX * 0.34;
  const cpY = baseY - effectiveStem * 0.52;

  const headRadius = (flower.species === 'girasol' ? 27 : flower.species === 'margarita' ? 23.5 : 22) * headScale * clamp(headGrowth, 0.01, 1.15);

  return {
    bloom,
    heart,
    rippleProgress,
    stemGrowth,
    leafGrowth,
    leafLeftGrowth,
    leafRightGrowth,
    budProgress,
    headGrowth,
    swayAngle,
    totalTilt,
    openFactor,
    headScale,
    effectiveStem,
    baseX,
    baseY,
    cpX,
    cpY,
    headX,
    headY,
    headRadius,
  };
}

// ---------------------------------------------------------------------------
// Public API: updateFlower
// ---------------------------------------------------------------------------

export function updateFlower(flower, dt, elapsed = 0, reducedMotion = false) {
  const safeDt = Math.min(Math.max(dt || 0, 0), 0.08);

  // Advance bloom progress smoothly
  if (flower.bloomProgress < 1) {
    const duration = reducedMotion ? REDUCED_BLOOM_DURATION : DEFAULT_BLOOM_DURATION;
    flower.bloomProgress = clamp(flower.bloomProgress + safeDt / duration, 0, 1);
  }

  // Softly decay fresh glow back down to calm resting warmth
  if (flower.glowIntensity > 0) {
    const decayRate = reducedMotion ? 1.6 : 0.78;
    flower.glowIntensity = Math.max(0, flower.glowIntensity - decayRate * safeDt);
  }

  // Gently settle boosted openAmount back toward its natural resting poise
  const restingOpen = flower.isAmbient ? 0.30 : 0.38;
  if (flower.openAmount > restingOpen) {
    const settleRate = reducedMotion ? 0.5 : 0.24;
    flower.openAmount = Math.max(restingOpen, flower.openAmount - settleRate * safeDt);
  }

  // Interpolate position toward targetX / targetY when transitioning to heart
  const hp = clamp(flower.heartProgress || 0, 0, 1);
  if (hp > 0) {
    const eased = easeInOutCubic(hp);
    flower.x = lerp(flower.baseX, flower.targetX, eased);
    flower.y = lerp(flower.baseY, flower.targetY, eased);
  }
}

// ---------------------------------------------------------------------------
// Leaf & Stem drawing helpers
// ---------------------------------------------------------------------------

function drawLeaf(ctx, x, y, angle, length, width, darkColor, lightColor, rounded) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, length, -width * 0.4);
  grad.addColorStop(0, darkColor);
  grad.addColorStop(0.6, lightColor);
  grad.addColorStop(1, darkColor);
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  if (rounded) {
    // Heart-like / broad sunflower leaf
    ctx.bezierCurveTo(
      length * 0.16, -width * 1.15,
      length * 0.68, -width * 0.92,
      length, 0
    );
    ctx.bezierCurveTo(
      length * 0.68, width * 0.92,
      length * 0.16, width * 1.15,
      0, 0
    );
  } else {
    // Slender organic daisy/tulip leaf
    ctx.bezierCurveTo(
      length * 0.24, -width * 0.88,
      length * 0.72, -width * 0.65,
      length, 0
    );
    ctx.bezierCurveTo(
      length * 0.72, width * 0.65,
      length * 0.24, width * 0.88,
      0, 0
    );
  }
  ctx.fill();

  // Delicate center vein highlight
  ctx.strokeStyle = 'rgba(205, 224, 152, 0.28)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(length * 0.08, 0);
  ctx.quadraticCurveTo(length * 0.48, -width * 0.08, length * 0.86, 0);
  ctx.stroke();

  ctx.restore();
}

function quadPoint(p0x, p0y, p1x, p1y, p2x, p2y, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x,
    y: mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y,
  };
}

// ---------------------------------------------------------------------------
// Public API: drawFlower
// ---------------------------------------------------------------------------

export function drawFlower(ctx, flower, elapsed = 0, nightMix = 0, reducedMotion = false, spriteCache) {
  if (!flower) return;
  const cache = ensureSpriteCache(spriteCache);
  const g = computeFlowerGeometry(flower, elapsed, reducedMotion);
  const p = SPECIES_PALETTES[flower.species][flower.variant] || SPECIES_PALETTES[flower.species][0];

  // Atmospheric distance softening (farther flowers slightly softer/mistier)
  const depthAlpha = flower.isAmbient
    ? lerp(0.56, 0.84, flower.depth)
    : lerp(0.84, 1.0, Math.max(flower.depth, g.heart));

  // Stem thickness scaled naturally
  const stemBaseW = (flower.species === 'girasol' ? 4.4 : flower.species === 'tulipan' ? 3.5 : 2.6) * flower.scale;
  const stemW = stemBaseW * lerp(1, 0.72, g.heart);

  ctx.save();
  ctx.globalAlpha = depthAlpha;

  // (a) Delicate golden dew ripple on the soil during first 0.35 of bloomProgress
  if (!flower.isAmbient && g.heart < 0.2 && g.bloom < 0.35) {
    const rt = g.rippleProgress;
    const rippleAlpha = (1 - rt) * (1 - rt) * 0.62 * depthAlpha;
    const rx = (8 + rt * 28) * clamp(flower.scale, 0.72, 1.25);
    const ry = rx * 0.32;
    ctx.save();
    ctx.globalAlpha = rippleAlpha;
    ctx.strokeStyle = 'rgba(255, 228, 138, 0.9)';
    ctx.lineWidth = lerp(2.0, 0.7, rt);
    ctx.beginPath();
    ctx.ellipse(g.baseX, g.baseY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    const dew = ctx.createRadialGradient(g.baseX, g.baseY, 1, g.baseX, g.baseY, rx * 0.9);
    dew.addColorStop(0, 'rgba(255, 238, 168, 0.55)');
    dew.addColorStop(1, 'rgba(255, 220, 110, 0)');
    ctx.fillStyle = dew;
    ctx.beginPath();
    ctx.ellipse(g.baseX, g.baseY, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Fade base of stem & leaves gently when floating in heart constellation
  const stemAlpha = lerp(1, 0.14, g.heart);
  if (g.effectiveStem > 2 && stemAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = depthAlpha * stemAlpha;

    // Slight night cooling on foliage
    const stemGrad = ctx.createLinearGradient(g.baseX, g.baseY, g.headX, g.headY);
    if (nightMix > 0.45) {
      stemGrad.addColorStop(0, lerpColorHex(p.stemBase, '#1e332c', (nightMix - 0.45) / 0.55));
      stemGrad.addColorStop(1, lerpColorHex(p.stemTop, '#365445', (nightMix - 0.45) / 0.55));
    } else {
      stemGrad.addColorStop(0, p.stemBase);
      stemGrad.addColorStop(1, p.stemTop);
    }

    ctx.strokeStyle = stemGrad;
    ctx.lineWidth = stemW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(g.baseX, g.baseY);
    ctx.quadraticCurveTo(g.cpX, g.cpY, g.headX, g.headY);
    ctx.stroke();

    // Subtle sunlit highlight line on stem
    ctx.strokeStyle = nightMix > 0.5 ? 'rgba(180, 210, 195, 0.14)' : 'rgba(218, 232, 140, 0.28)';
    ctx.lineWidth = Math.max(0.7, stemW * 0.28);
    ctx.beginPath();
    ctx.moveTo(g.baseX - stemW * 0.22, g.baseY);
    ctx.quadraticCurveTo(g.cpX - stemW * 0.22, g.cpY, g.headX - stemW * 0.18, g.headY);
    ctx.stroke();

    // Organic species-specific leaves with staggered left/right sprouting
    if (g.leafGrowth > 0.02) {
      const leafFade = lerp(1, 0.18, g.heart);
      ctx.globalAlpha = depthAlpha * stemAlpha * leafFade;
      const darkLeaf = nightMix > 0.45 ? lerpColorHex(p.leafDark, '#192d27', (nightMix - 0.45) / 0.55) : p.leafDark;
      const lightLeaf = nightMix > 0.45 ? lerpColorHex(p.leafLight, '#335244', (nightMix - 0.45) / 0.55) : p.leafLight;

      if (flower.species === 'tulipan') {
        // Two long graceful leaves embracing the lower stem
        const lenL = g.effectiveStem * 0.72 * g.leafLeftGrowth;
        const lenR = g.effectiveStem * 0.66 * g.leafRightGrowth;
        const widL = 8.2 * flower.scale * g.leafLeftGrowth;
        const widR = 7.6 * flower.scale * g.leafRightGrowth;
        if (g.leafLeftGrowth > 0.02) {
          drawLeaf(ctx, g.baseX - stemW * 0.2, g.baseY - 2, -Math.PI * 0.62 + g.swayAngle * 0.3, lenL, widL, darkLeaf, lightLeaf, false);
        }
        if (g.leafRightGrowth > 0.02) {
          drawLeaf(ctx, g.baseX + stemW * 0.2, g.baseY - 2, -Math.PI * 0.38 + g.swayAngle * 0.3, lenR, widR, darkLeaf, lightLeaf, false);
        }
      } else if (flower.species === 'girasol') {
        // Two lush broad heart-like leaves staggered along stem
        const ptL = quadPoint(g.baseX, g.baseY, g.cpX, g.cpY, g.headX, g.headY, 0.36);
        const ptR = quadPoint(g.baseX, g.baseY, g.cpX, g.cpY, g.headX, g.headY, 0.54);
        if (g.leafLeftGrowth > 0.02) {
          drawLeaf(ctx, ptL.x, ptL.y, -Math.PI * 0.8 + g.swayAngle * 0.5, 24 * flower.scale * g.leafLeftGrowth, 10.5 * flower.scale * g.leafLeftGrowth, darkLeaf, lightLeaf, true);
        }
        if (g.leafRightGrowth > 0.02) {
          drawLeaf(ctx, ptR.x, ptR.y, -Math.PI * 0.2 + g.swayAngle * 0.5, 22 * flower.scale * g.leafRightGrowth, 9.6 * flower.scale * g.leafRightGrowth, darkLeaf, lightLeaf, true);
        }
      } else {
        // Two slender margarita leaves
        const ptL = quadPoint(g.baseX, g.baseY, g.cpX, g.cpY, g.headX, g.headY, 0.32);
        const ptR = quadPoint(g.baseX, g.baseY, g.cpX, g.cpY, g.headX, g.headY, 0.48);
        if (g.leafLeftGrowth > 0.02) {
          drawLeaf(ctx, ptL.x, ptL.y, -Math.PI * 0.78 + g.swayAngle * 0.5, 18 * flower.scale * g.leafLeftGrowth, 5.2 * flower.scale * g.leafLeftGrowth, darkLeaf, lightLeaf, false);
        }
        if (g.leafRightGrowth > 0.02) {
          drawLeaf(ctx, ptR.x, ptR.y, -Math.PI * 0.22 + g.swayAngle * 0.5, 16 * flower.scale * g.leafRightGrowth, 4.7 * flower.scale * g.leafRightGrowth, darkLeaf, lightLeaf, false);
        }
      }
    }

    ctx.restore();
  }

  // (d) Delicate closed bud between bloomProgress 0.32–0.54 before the corolla unfolds
  if (g.bloom >= 0.32 && g.bloom <= 0.62 && g.headGrowth < 0.72) {
    const budShow = g.bloom <= 0.48
      ? easeOutCubic((g.bloom - 0.32) / 0.16)
      : Math.max(0, 1 - (g.bloom - 0.48) / 0.14);
    if (budShow > 0.02) {
      const budR = 7.5 * flower.scale * (0.45 + budShow * 0.65);
      const budTint = flower.species === 'girasol'
        ? '#e8aa18'
        : flower.species === 'margarita'
          ? '#f7e5a8'
          : '#f2c12e';
      ctx.save();
      ctx.translate(g.headX, g.headY);
      ctx.rotate(g.totalTilt * 0.75);
      ctx.globalAlpha = depthAlpha * budShow;
      // Golden tip peeking through
      ctx.fillStyle = budTint;
      ctx.beginPath();
      ctx.ellipse(0, -budR * 0.42, budR * 0.62, budR * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      // Green sepal clasp
      ctx.fillStyle = p.stemTop;
      ctx.beginPath();
      ctx.ellipse(0, budR * 0.12, budR * 0.74, budR * 0.52, 0, 0, Math.PI);
      ctx.fill();
      ctx.restore();
    }
  }

  // Warm radial glow halo (using cached sprite — zero shadowBlur cost!)
  const nightGlow = nightMix > 0.15 ? ((nightMix - 0.15) / 0.85) * (flower.isAmbient ? 0.22 : 0.52) : 0;
  const heartGlow = g.heart * 0.28;
  const bloomFlash = (!flower.isAmbient && g.bloom > 0.44 && g.bloom < 0.92)
    ? Math.sin(((g.bloom - 0.44) / 0.48) * Math.PI) * 0.42
    : 0;
  const activeGlow = (flower.glowIntensity || 0) * 0.78;
  const totalGlow = clamp(activeGlow + nightGlow + heartGlow + bloomFlash, 0, 0.96) * clamp(g.headGrowth, 0, 1);

  if (totalGlow > 0.015 && cache.halo) {
    const pulse = reducedMotion ? 1 : 0.94 + Math.sin(elapsed * 2.1 + flower.swayPhase) * 0.06;
    const haloSize = cache.logicalSize * 0.98 * g.headScale * (1 + (flower.glowIntensity || 0) * 0.45) * pulse;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = totalGlow * depthAlpha;
    ctx.drawImage(
      cache.halo,
      g.headX - haloSize / 2,
      g.headY - haloSize / 2,
      haloSize,
      haloSize
    );
    ctx.restore();
  }

  // Draw cached botanical flower head sprite
  if (g.headGrowth > 0.01) {
    const sprite = cache.sprites[flower.species][flower.variant] || cache.sprites[flower.species][0];
    const drawSize = cache.logicalSize * 0.62 * g.headScale * g.headGrowth;

    ctx.save();
    ctx.translate(g.headX, g.headY);
    // Tulips tilt gracefully with stem; sunflowers/daisies rotate softly with breeze
    const headAngle = flower.species === 'tulipan'
      ? g.totalTilt * 0.82
      : g.totalTilt * 0.58 + (flower.seed % 0.45) - 0.22;
    ctx.rotate(headAngle);

    // Subtle blossom brightness lift when tapped/glowing
    ctx.globalAlpha = depthAlpha;
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

    // Gentle soft warm core highlight when tapped freshly
    if ((flower.glowIntensity || 0) > 0.08 && cache.halo) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(flower.glowIntensity * 0.28, 0, 0.3);
      const innerSize = drawSize * 0.95;
      ctx.drawImage(cache.halo, -innerSize / 2, -innerSize / 2, innerSize, innerSize);
    }

    ctx.restore();
  }

  ctx.restore();
}

// Small cached color lerp helper for foliage dusk/night transitions
const colorCache = new Map();
function lerpColorHex(hexA, hexB, t) {
  const kt = Math.round(clamp(t, 0, 1) * 20) / 20;
  const key = `${hexA}|${hexB}|${kt}`;
  const cached = colorCache.get(key);
  if (cached) return cached;

  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, kt));
  const gr = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, kt));
  const bl = Math.round(lerp(a & 255, b & 255, kt));
  const result = `rgb(${r},${gr},${bl})`;
  colorCache.set(key, result);
  return result;
}

// ---------------------------------------------------------------------------
// Public API: getFlowerHeadPosition
// ---------------------------------------------------------------------------

export function getFlowerHeadPosition(flower, elapsed = 0, reducedMotion = false) {
  const g = computeFlowerGeometry(flower, elapsed, reducedMotion);
  return {
    x: g.headX,
    y: g.headY,
    radius: Math.max(12, g.headRadius),
  };
}

// ---------------------------------------------------------------------------
// Public API: isPointOnFlower
// ---------------------------------------------------------------------------

function distToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.001) {
    const ex = px - x1;
    const ey = py - y1;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

export function isPointOnFlower(flower, px, py, elapsed = 0, reducedMotion = false) {
  if (!flower || flower.isAmbient) return false;
  const g = computeFlowerGeometry(flower, elapsed, reducedMotion);

  // Generous touch target around flower head (minimum ~26px radius)
  const headHitR = Math.max(26, flower.hitRadius || 0, g.headRadius * 1.18);
  const dx = px - g.headX;
  const dy = py - g.headY;
  if (dx * dx + dy * dy <= headHitR * headHitR) {
    return true;
  }

  // Stem corridor hit-test (mobile-friendly ~18px half-width)
  const stemHitR = 18;
  const segDistSq = distToSegmentSq(px, py, g.baseX, g.baseY, g.headX, g.headY);
  return segDistSq <= stemHitR * stemHitR;
}
