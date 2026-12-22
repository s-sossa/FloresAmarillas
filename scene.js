// scene.js — Atmospheric sunset-to-night meadow Canvas 2D engine
// "El jardín que crece contigo" — 21 de marzo, día de las flores amarillas

import { createSpriteCache, drawFlower } from './flowers.js';

const MAX_DPR = 2;
const MAX_BURST_PETALS = 52;
const MAX_SPARKLES = 30;
const FIREFLY_COUNT = 34;
const AMBIENT_PETAL_COUNT = 14;
const STAR_COUNT = 96;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  const k = clamp(t, 0, 1);
  return `rgb(${Math.round(lerp(c1[0], c2[0], k))},${Math.round(lerp(c1[1], c2[1], k))},${Math.round(lerp(c1[2], c2[2], k))})`;
}

function lerpRgba(c1, c2, t, alpha) {
  const k = clamp(t, 0, 1);
  return `rgba(${Math.round(lerp(c1[0], c2[0], k))},${Math.round(lerp(c1[1], c2[1], k))},${Math.round(lerp(c1[2], c2[2], k))},${alpha.toFixed(3)})`;
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ---------------------------------------------------------------------------
// Cached glow & crescent moon offscreen sprites (zero shadowBlur per frame)
// ---------------------------------------------------------------------------

function makeFireflySprite(dpr) {
  const size = 40;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255, 248, 190, 1)');
  g.addColorStop(0.18, 'rgba(255, 224, 110, 0.85)');
  g.addColorStop(0.48, 'rgba(255, 192, 68, 0.25)');
  g.addColorStop(1, 'rgba(255, 180, 48, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();
  return { canvas, size };
}

function makeSparkleSprite(dpr) {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const c = size / 2;

  const glow = ctx.createRadialGradient(c, c, 0, c, c, c * 0.85);
  glow.addColorStop(0, 'rgba(255, 252, 222, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 220, 108, 0.45)');
  glow.addColorStop(1, 'rgba(255, 198, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Delicate 4-point star
  ctx.fillStyle = 'rgba(255, 250, 210, 0.95)';
  ctx.beginPath();
  ctx.moveTo(c, c - 9);
  ctx.quadraticCurveTo(c + 1.2, c - 1.2, c + 9, c);
  ctx.quadraticCurveTo(c + 1.2, c + 1.2, c, c + 9);
  ctx.quadraticCurveTo(c - 1.2, c + 1.2, c - 9, c);
  ctx.quadraticCurveTo(c - 1.2, c - 1.2, c, c - 9);
  ctx.fill();
  return { canvas, size };
}

function makeMoonSprite(dpr) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const c = size / 2;
  const r = 24;

  // Soft outer lunar halo
  const halo = ctx.createRadialGradient(c, c, r * 0.6, c, c, c * 0.96);
  halo.addColorStop(0, 'rgba(246, 240, 215, 0.34)');
  halo.addColorStop(0.4, 'rgba(202, 214, 245, 0.14)');
  halo.addColorStop(1, 'rgba(170, 190, 235, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.96, 0, Math.PI * 2);
  ctx.fill();

  // Crisp crescent using destination-out on a sub-canvas
  const m = document.createElement('canvas');
  m.width = Math.round(size * dpr);
  m.height = Math.round(size * dpr);
  const mctx = m.getContext('2d');
  mctx.scale(dpr, dpr);

  const moonGrad = mctx.createRadialGradient(c - 8, c - 8, 2, c, c, r);
  moonGrad.addColorStop(0, '#fffdf0');
  moonGrad.addColorStop(0.7, '#f4ecc9');
  moonGrad.addColorStop(1, '#dce0eb');
  mctx.fillStyle = moonGrad;
  mctx.beginPath();
  mctx.arc(c, c, r, 0, Math.PI * 2);
  mctx.fill();

  mctx.globalCompositeOperation = 'destination-out';
  mctx.beginPath();
  mctx.arc(c + 10, c - 6, r * 0.88, 0, Math.PI * 2);
  mctx.fill();

  ctx.drawImage(m, 0, 0, size, size);
  return { canvas, size };
}

// ---------------------------------------------------------------------------
// Public API: createScene
// ---------------------------------------------------------------------------

export function createScene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });

  let width = 1280;
  let height = 720;
  let dpr = 1;
  let viewportScale = 1;
  let horizonY = 340;
  let groundTopY = 350;
  let groundBottomY = 696;

  let spriteCache = null;
  let fireflySprite = null;
  let sparkleSprite = null;
  let moonSprite = null;

  let nightTarget = 0;
  let heartFormationActive = false;
  let cursorState = { x: 0, y: 0, visible: false };

  // Precomputed scene elements
  let stars = [];
  let clouds = [];
  let farGrass = [];
  let midGrass = [];
  let frontEdgeGrass = [];
  let ambientPetals = [];
  let fireflies = [];

  // Dynamic particle pools
  let burstPetals = [];
  let sparkles = [];

  // Soft golden aura memory for smooth heart bloom fade-in/out
  let heartAuraMix = 0;

  function computeMetrics() {
    const isShortLandscape = height < 520 && width > height;
    const isTallPortrait = height / Math.max(1, width) > 1.55;
    viewportScale = clamp(Math.min(width, height) / 760, 0.62, 1.4);

    if (isShortLandscape) {
      // Give the meadow generous room on low landscape phones (e.g. 844×390)
      horizonY = height * 0.36;
      groundTopY = horizonY + Math.max(8, height * 0.02);
      groundBottomY = height - Math.max(14, height * 0.036);
    } else if (isTallPortrait) {
      // Balanced sky/field ratio for narrow/tall phones (e.g. 280×653, 390×844)
      horizonY = height * 0.44;
      groundTopY = horizonY + Math.max(10, height * 0.018);
      groundBottomY = height - Math.max(22, height * 0.034);
    } else {
      horizonY = height * 0.455;
      groundTopY = horizonY + Math.max(12, height * 0.018);
      groundBottomY = height - Math.max(20, height * 0.03);
    }
  }

  function buildPrecomputedAssets() {
    // Stars in upper sky (above horizon)
    stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      const rx = hash(i * 1.37 + 0.11);
      const ry = hash(i * 2.91 + 0.43);
      const rz = hash(i * 4.13 + 0.77);
      stars.push({
        x: rx * width,
        y: ry * (horizonY * 0.92) + 8,
        r: rz > 0.88 ? 1.7 + rz * 0.6 : 0.65 + rz * 0.95,
        phase: hash(i * 5.71) * Math.PI * 2,
        speed: 0.7 + hash(i * 7.23) * 1.6,
        warm: rz > 0.72,
      });
    }

    // Soft layered sunset clouds scaled smoothly to viewport
    const cloudCount = width < 480 ? 4 : width < 900 ? 6 : 7;
    clouds = [];
    for (let i = 0; i < cloudCount; i++) {
      const cw = (175 + hash(i * 3.1) * 145) * clamp(viewportScale, 0.6, 1.35);
      const ch = (22 + hash(i * 4.7) * 24) * clamp(viewportScale, 0.58, 1.3);
      const puffs = [];
      const puffCount = 4 + Math.floor(hash(i * 2.3) * 3);
      for (let j = 0; j < puffCount; j++) {
        const pf = j / Math.max(1, puffCount - 1);
        puffs.push({
          ox: (pf - 0.5) * cw * 0.76 + (hash(i * 11 + j) - 0.5) * 16 * viewportScale,
          oy: (hash(i * 17 + j * 3) - 0.5) * ch * 0.45 - Math.sin(pf * Math.PI) * ch * 0.35,
          rx: cw * (0.18 + hash(i * 9 + j * 2) * 0.14),
          ry: ch * (0.48 + hash(i * 13 + j * 5) * 0.38),
        });
      }
      clouds.push({
        x: (i / cloudCount) * width * 1.15 - width * 0.08,
        y: horizonY * (0.22 + hash(i * 6.3) * 0.48),
        w: cw,
        speed: (4.2 + hash(i * 8.1) * 5.2) * clamp(width / 1200, 0.55, 1.25),
        alpha: 0.24 + hash(i * 5.9) * 0.22,
        puffs,
      });
    }

    // Lightweight precomputed organic grass tufts (3-4 curved fine blades)
    farGrass = [];
    const farCount = clamp(Math.round(width / 16), 24, 108);
    for (let i = 0; i < farCount; i++) {
      farGrass.push({
        x: hash(i * 2.13 + 3) * width,
        y: horizonY + (0.04 + hash(i * 3.71 + 7) * 0.22) * (height - horizonY),
        h: (7 + hash(i * 5.19) * 10) * viewportScale,
        lean: (hash(i * 7.83) - 0.5) * 9 * viewportScale,
        phase: hash(i * 1.91) * Math.PI * 2,
        blades: 2 + Math.floor(hash(i * 6.31) * 2),
      });
    }

    midGrass = [];
    const midCount = clamp(Math.round(width / 18), 22, 96);
    for (let i = 0; i < midCount; i++) {
      midGrass.push({
        x: hash(i * 4.27 + 19) * width,
        y: horizonY + (0.24 + hash(i * 6.11 + 11) * 0.72) * (height - horizonY),
        h: (11 + hash(i * 2.89) * 15) * viewportScale,
        lean: (hash(i * 8.43) - 0.5) * 12 * viewportScale,
        phase: hash(i * 3.31) * Math.PI * 2,
        blades: 3 + (hash(i * 9.17) > 0.6 ? 1 : 0),
      });
    }

    // Very low framing grass at bottom corners / lower rim drawn over flowers
    frontEdgeGrass = [];
    const edgeCount = clamp(Math.round(width / 26), 16, 62);
    for (let i = 0; i < edgeCount; i++) {
      const rx = hash(i * 9.13 + 41);
      // Bias slightly toward edges and very bottom border
      const sideBias = rx < 0.5 ? Math.pow(rx * 2, 1.35) * 0.5 : 1 - Math.pow((1 - rx) * 2, 1.35) * 0.5;
      frontEdgeGrass.push({
        x: sideBias * width,
        y: height + 6 - hash(i * 5.47) * 20 * viewportScale,
        h: (18 + hash(i * 7.11) * 26) * viewportScale,
        lean: ((sideBias - 0.5) * 14 + (hash(i * 3.17) - 0.5) * 12) * viewportScale,
        phase: hash(i * 2.71) * Math.PI * 2,
        blades: 3,
      });
    }

    // Gentle ambient drifting yellow petals
    ambientPetals = [];
    for (let i = 0; i < AMBIENT_PETAL_COUNT; i++) {
      ambientPetals.push({
        x: hash(i * 3.37 + 5) * width,
        y: hash(i * 5.83 + 9) * height,
        vx: (10 + hash(i * 2.41) * 16) * clamp(viewportScale, 0.7, 1.2),
        vy: (8 + hash(i * 4.19) * 14) * clamp(viewportScale, 0.7, 1.2),
        size: (3.4 + hash(i * 6.73) * 3.0) * viewportScale,
        rot: hash(i * 7.91) * Math.PI * 2,
        rotSpeed: (hash(i * 8.17) - 0.5) * 1.4,
        swayPhase: hash(i * 1.53) * Math.PI * 2,
        color: hash(i * 9.7) > 0.4 ? '#ffe072' : '#ffcf48',
      });
    }

    // Serene golden fireflies emerging at night
    fireflies = [];
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      fireflies.push({
        anchorX: hash(i * 2.63 + 13) * width,
        anchorY: horizonY * 0.72 + hash(i * 4.89 + 29) * (height - horizonY * 0.82),
        orbitX: (16 + hash(i * 3.17) * 40) * viewportScale,
        orbitY: (11 + hash(i * 5.29) * 26) * viewportScale,
        speedX: 0.25 + hash(i * 6.13) * 0.4,
        speedY: 0.3 + hash(i * 7.37) * 0.45,
        phase: hash(i * 8.51) * Math.PI * 2,
        blinkPhase: hash(i * 9.19) * Math.PI * 2,
        blinkSpeed: 0.9 + hash(i * 2.97) * 1.4,
        size: (16 + hash(i * 4.41) * 17) * clamp(viewportScale, 0.68, 1.35),
      });
    }
  }

  function resize() {
    const parent = canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    const nextW = Math.max(240, Math.round(rect.width || window.innerWidth));
    const nextH = Math.max(240, Math.round(rect.height || window.innerHeight));
    const nextDpr = clamp(window.devicePixelRatio || 1, 1, MAX_DPR);

    width = nextW;
    height = nextH;
    dpr = nextDpr;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    computeMetrics();

    if (!spriteCache || spriteCache.dpr !== dpr) {
      spriteCache = createSpriteCache(dpr);
      fireflySprite = makeFireflySprite(dpr);
      sparkleSprite = makeSparkleSprite(dpr);
      moonSprite = makeMoonSprite(dpr);
    }

    buildPrecomputedAssets();
  }

  function getMetrics() {
    return {
      width,
      height,
      horizonY,
      groundTopY,
      groundBottomY,
      dpr,
      viewportScale,
    };
  }

  function getDepthAtY(y) {
    if (groundBottomY <= groundTopY) return 0.5;
    return clamp((y - groundTopY) / (groundBottomY - groundTopY), 0, 1);
  }

  function isInGround(y) {
    return y >= groundTopY && y <= groundBottomY;
  }

  function clampToGround(x, y) {
    const padX = Math.max(24, Math.min(48, width * 0.055));
    return {
      x: clamp(x, padX, Math.max(padX, width - padX)),
      y: clamp(y, groundTopY, Math.max(groundTopY, groundBottomY)),
    };
  }

  function spawnPetalBurst(x, y, count = 7) {
    const n = Math.max(0, Math.min(count, 20));
    const tones = ['#ffe67d', '#ffd44c', '#ffbe2e', '#fff0a8', '#f5b024'];
    for (let i = 0; i < n; i++) {
      if (burstPetals.length >= MAX_BURST_PETALS) {
        burstPetals.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 82;
      burstPetals.push({
        x,
        y,
        vx: Math.cos(angle) * speed * 0.85,
        vy: Math.sin(angle) * speed * 0.65 - (36 + Math.random() * 44),
        gravity: 34 + Math.random() * 26,
        drag: 0.965,
        size: 4.2 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4.6,
        life: 0,
        maxLife: 1.4 + Math.random() * 1.15,
        swayPhase: Math.random() * Math.PI * 2,
        color: tones[Math.floor(Math.random() * tones.length)],
      });
    }
  }

  function spawnSparkleBurst(x, y, count = 10) {
    const n = Math.max(0, Math.min(count, 18));
    for (let i = 0; i < n; i++) {
      if (sparkles.length >= MAX_SPARKLES) {
        sparkles.shift();
      }
      const angle = (i / Math.max(1, n)) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const speed = 22 + Math.random() * 58;
      sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        size: 12 + Math.random() * 14,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        rot: Math.random() * Math.PI,
      });
    }
  }

  function setNightTarget(value) {
    nightTarget = clamp(value, 0, 1);
  }

  function setHeartFormation(active) {
    heartFormationActive = Boolean(active);
  }

  function setCursor(x, y, visible = true) {
    cursorState = { x, y, visible: Boolean(visible) };
  }

  function clearParticles() {
    burstPetals = [];
    sparkles = [];
  }

  // -------------------------------------------------------------------------
  // Layered drawing routines
  // -------------------------------------------------------------------------

  function drawSky(nightMix) {
    const zenith = lerpRgb([106, 88, 130], [12, 18, 44], nightMix);
    const upperMid = lerpRgb([176, 128, 146], [22, 33, 72], nightMix);
    const coral = lerpRgb([238, 158, 132], [35, 50, 92], nightMix);
    const horizon = lerpRgb([252, 218, 150], [48, 66, 108], nightMix);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + height * 0.1);
    skyGrad.addColorStop(0, zenith);
    skyGrad.addColorStop(0.36, upperMid);
    skyGrad.addColorStop(0.7, coral);
    skyGrad.addColorStop(1, horizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + height * 0.12);
  }

  function drawStarsAndCelestials(nightMix, elapsed, reducedMotion) {
    // Stars fade in serenely during dusk -> night
    if (nightMix > 0.08) {
      const baseAlpha = clamp((nightMix - 0.08) / 0.72, 0, 1);
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const twinkle = reducedMotion ? 0.85 : 0.62 + 0.38 * Math.sin(elapsed * s.speed + s.phase);
        const alpha = baseAlpha * twinkle * clamp(1 - s.y / (horizonY * 1.05), 0.15, 1);
        ctx.fillStyle = s.warm
          ? `rgba(255, 244, 210, ${alpha.toFixed(3)})`
          : `rgba(218, 232, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Setting golden sun (sinks softly toward the horizon as night falls)
    if (nightMix < 0.92) {
      const sunAlpha = clamp(1 - nightMix * 1.25, 0, 1);
      const sunX = width * (width < 640 ? 0.68 : 0.64);
      const sunY = horizonY - height * 0.055 + nightMix * height * 0.14;
      const sunR = Math.min(width, height) * 0.085;

      // Wide atmospheric golden haze
      const haze = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 5.2);
      haze.addColorStop(0, `rgba(255, 242, 198, ${(0.58 * sunAlpha).toFixed(3)})`);
      haze.addColorStop(0.22, `rgba(255, 206, 134, ${(0.32 * sunAlpha).toFixed(3)})`);
      haze.addColorStop(0.55, `rgba(244, 152, 118, ${(0.14 * sunAlpha).toFixed(3)})`);
      haze.addColorStop(1, 'rgba(240, 140, 110, 0)');
      ctx.fillStyle = haze;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 5.2, 0, Math.PI * 2);
      ctx.fill();

      // Soft sun core
      const core = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 1.25);
      core.addColorStop(0, `rgba(255, 252, 232, ${(0.95 * sunAlpha).toFixed(3)})`);
      core.addColorStop(0.58, `rgba(255, 224, 146, ${(0.75 * sunAlpha).toFixed(3)})`);
      core.addColorStop(1, 'rgba(255, 196, 112, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crescent moon rising softly as night deepens
    if (nightMix > 0.14 && moonSprite) {
      const moonAlpha = clamp((nightMix - 0.14) / 0.65, 0, 1);
      const moonX = width * (width < 640 ? 0.76 : height < 520 ? 0.82 : 0.79);
      const moonY = horizonY * (0.36 + (1 - moonAlpha) * 0.22);
      const mSize = moonSprite.size * clamp(viewportScale * 0.98, 0.62, 1.32);

      ctx.save();
      ctx.globalAlpha = moonAlpha;
      ctx.drawImage(moonSprite.canvas, moonX - mSize / 2, moonY - mSize / 2, mSize, mSize);
      ctx.restore();
    }
  }

  function drawClouds(nightMix, elapsed, reducedMotion) {
    const cloudDrift = reducedMotion ? elapsed * 0.12 : elapsed;
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      const totalSpan = width + cl.w * 2;
      const cx = ((cl.x + cloudDrift * cl.speed) % totalSpan + totalSpan) % totalSpan - cl.w;
      const cy = cl.y;
      const fillTop = lerpRgba([255, 232, 214], [48, 62, 102], nightMix, cl.alpha * lerp(1, 0.42, nightMix));
      const fillRim = lerpRgba([255, 194, 148], [86, 104, 148], nightMix, cl.alpha * lerp(0.85, 0.26, nightMix));

      ctx.save();
      for (let j = 0; j < cl.puffs.length; j++) {
        const pf = cl.puffs[j];
        const px = cx + pf.ox;
        const py = cy + pf.oy;
        const scaleY = pf.ry / Math.max(1, pf.rx);
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, scaleY);
        const g = ctx.createRadialGradient(0, -pf.rx * 0.14, pf.rx * 0.08, 0, 0, pf.rx);
        g.addColorStop(0, fillTop);
        g.addColorStop(0.55, fillRim);
        g.addColorStop(1, 'rgba(255, 200, 160, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, pf.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawHillLayer(baseY, ampA, freqA, phaseA, ampB, freqB, phaseB, topColor, bottomColor, rimColor, rimWidth) {
    const steps = Math.max(24, Math.ceil(width / 28));
    ctx.beginPath();
    ctx.moveTo(0, height);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * width;
      const nx = x / width;
      const y = baseY + Math.sin(nx * Math.PI * 2 * freqA + phaseA) * ampA + Math.sin(nx * Math.PI * 2 * freqB + phaseB) * ampB;
      pts.push({ x, y });
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();

    const g = ctx.createLinearGradient(0, baseY - ampA - ampB, 0, height);
    g.addColorStop(0, topColor);
    g.addColorStop(1, bottomColor);
    ctx.fillStyle = g;
    ctx.fill();

    // Subtle sunlit/moonlit rim stroke along hill crest
    if (rimWidth > 0) {
      ctx.save();
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = rimWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHillsAndMeadow(nightMix) {
    // Layer 1: distant atmospheric hill (warm lavender-gold haze at sunset, moonlit indigo at night)
    drawHillLayer(
      horizonY - height * 0.015,
      height * 0.032, 0.85, 0.4,
      height * 0.014, 1.8, 1.9,
      lerpRgb([168, 134, 102], [32, 46, 76], nightMix),
      lerpRgb([108, 98, 66], [20, 32, 54], nightMix),
      lerpRgba([255, 222, 158], [168, 194, 232], nightMix, lerp(0.5, 0.28, nightMix)),
      2.2
    );

    // Subtle twilight horizon glow at night
    if (nightMix > 0.1) {
      const duskGlow = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 38);
      duskGlow.addColorStop(0, 'rgba(66, 90, 140, 0)');
      duskGlow.addColorStop(0.55, `rgba(92, 114, 166, ${(0.22 * nightMix).toFixed(3)})`);
      duskGlow.addColorStop(1, 'rgba(42, 62, 102, 0)');
      ctx.fillStyle = duskGlow;
      ctx.fillRect(0, horizonY - 46, width, 84);
    }

    // Warm peach-lavender atmospheric mist between Layer 1 and Layer 2
    const mist1 = ctx.createLinearGradient(0, horizonY - 22, 0, horizonY + 56);
    mist1.addColorStop(0, 'rgba(255, 212, 176, 0)');
    mist1.addColorStop(0.48, lerpRgba([252, 206, 174], [92, 118, 162], nightMix, lerp(0.32, 0.16, nightMix)));
    mist1.addColorStop(1, 'rgba(252, 206, 174, 0)');
    ctx.fillStyle = mist1;
    ctx.fillRect(0, horizonY - 22, width, 78);

    // Layer 2: mid rolling sunlit meadow hill
    drawHillLayer(
      horizonY + height * 0.022,
      height * 0.028, 0.72, 2.5,
      height * 0.012, 1.5, 0.6,
      lerpRgb([128, 128, 62], [22, 39, 52], nightMix),
      lerpRgb([74, 88, 42], [14, 26, 36], nightMix),
      lerpRgba([244, 206, 118], [136, 168, 206], nightMix, lerp(0.42, 0.24, nightMix)),
      1.9
    );

    // Soft golden mist between Layer 2 and Layer 3
    const mist2 = ctx.createLinearGradient(0, horizonY + height * 0.01, 0, horizonY + height * 0.11);
    mist2.addColorStop(0, 'rgba(255, 224, 152, 0)');
    mist2.addColorStop(0.5, lerpRgba([255, 218, 148], [66, 94, 132], nightMix, lerp(0.22, 0.12, nightMix)));
    mist2.addColorStop(1, 'rgba(255, 224, 152, 0)');
    ctx.fillStyle = mist2;
    ctx.fillRect(0, horizonY + height * 0.01, width, height * 0.1);

    // Layer 3: lush foreground meadow with warm golden directionality
    drawHillLayer(
      horizonY + height * 0.068,
      height * 0.02, 0.58, 4.1,
      height * 0.008, 1.4, 2.7,
      lerpRgb([96, 112, 48], [16, 31, 38], nightMix),
      lerpRgb([40, 56, 26], [8, 17, 24], nightMix),
      lerpRgba([226, 198, 102], [108, 144, 168], nightMix, lerp(0.36, 0.18, nightMix)),
      1.5
    );

    // Directional golden sunlight pool across the meadow at sunset
    if (nightMix < 0.88) {
      const sunX = width * (width < 640 ? 0.68 : 0.64);
      const wash = ctx.createRadialGradient(
        sunX,
        horizonY + height * 0.06,
        10,
        sunX,
        horizonY + height * 0.25,
        Math.max(width * 0.6, 360)
      );
      wash.addColorStop(0, `rgba(255, 218, 122, ${(0.28 * (1 - nightMix)).toFixed(3)})`);
      wash.addColorStop(0.45, `rgba(242, 184, 92, ${(0.14 * (1 - nightMix)).toFixed(3)})`);
      wash.addColorStop(1, 'rgba(232, 174, 84, 0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, horizonY, width, height - horizonY);
    }

    // Subtle grounding shadow vignette along the very bottom foreground edge
    const fgShadow = ctx.createLinearGradient(0, height * 0.82, 0, height);
    fgShadow.addColorStop(0, 'rgba(18, 28, 14, 0)');
    fgShadow.addColorStop(1, lerpRgba([24, 34, 16], [4, 10, 16], nightMix, lerp(0.32, 0.42, nightMix)));
    ctx.fillStyle = fgShadow;
    ctx.fillRect(0, height * 0.82, width, height * 0.18);
  }

  function drawGrassLayer(list, color, lineWidth, elapsed, reducedMotion) {
    const motion = reducedMotion ? 0.14 : 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();

    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const sway = Math.sin(elapsed * 1.15 + g.phase) * 4.4 * motion;
      const blades = g.blades || 3;

      for (let b = 0; b < blades; b++) {
        const frac = blades === 1 ? 0 : b / (blades - 1) - 0.5;
        const bx = g.x + frac * 5.5;
        const bh = g.h * (b === 1 ? 1.0 : b === 0 ? 0.78 : 0.66);
        const curveLean = g.lean * (0.45 + b * 0.25) + frac * 9 + sway * (0.7 + b * 0.2);
        const cpX = bx + curveLean * 0.32;
        const cpY = g.y - bh * 0.58;
        ctx.moveTo(bx, g.y);
        ctx.quadraticCurveTo(cpX, cpY, bx + curveLean, g.y - bh);
      }
    }
    ctx.stroke();
  }

  function drawHeartAura(flowers, elapsed, nightMix, reducedMotion) {
    if (heartAuraMix <= 0.01) return;

    // Determine center & bbox dynamically from target positions so heart aura aligns on any screen
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let cx = width * 0.5;
    let cy = horizonY + (height - horizonY) * 0.46;
    let span = Math.min(width, height) * 0.34;
    let hasBounds = false;

    if (flowers && flowers.length > 0) {
      for (let i = 0; i < flowers.length; i++) {
        const fx = flowers[i].targetX ?? flowers[i].x;
        const fy = flowers[i].targetY ?? flowers[i].y;
        if (fx < minX) minX = fx;
        if (fx > maxX) maxX = fx;
        if (fy < minY) minY = fy;
        if (fy > maxY) maxY = fy;
      }
      if (isFinite(minX) && maxX > minX && maxY > minY) {
        hasBounds = true;
        cx = (minX + maxX) * 0.5;
        cy = (minY + maxY) * 0.5;
        span = Math.max(95, Math.max(maxX - minX, maxY - minY) * 0.68);
      }
    }

    const pulse = reducedMotion ? 1 : 0.94 + Math.sin(elapsed * 1.15) * 0.06;
    const minDim = Math.min(width, height);
    const maxSafeAura = Math.max(80, minDim * 0.56);
    const auraR = Math.min(span * 1.48 * pulse, maxSafeAura * 1.18);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Warm golden constellation halo behind the heart
    const aura = ctx.createRadialGradient(cx, cy, auraR * 0.08, cx, cy, auraR);
    aura.addColorStop(0, `rgba(255, 224, 126, ${(0.28 * heartAuraMix).toFixed(3)})`);
    aura.addColorStop(0.42, `rgba(255, 194, 86, ${(0.14 * heartAuraMix).toFixed(3)})`);
    aura.addColorStop(0.75, `rgba(235, 162, 72, ${(0.05 * heartAuraMix).toFixed(3)})`);
    aura.addColorStop(1, 'rgba(235, 162, 72, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Very delicate golden filament tracing the heart constellation (exact bbox fit)
    if (flowers && flowers.length >= 6) {
      const segs = 128;
      const rawPts = [];
      let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI * 2;
        const rx = 16 * Math.pow(Math.sin(t), 3);
        const ry = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        rawPts.push({ x: rx, y: ry });
        if (rx < rMinX) rMinX = rx;
        if (rx > rMaxX) rMaxX = rx;
        if (ry < rMinY) rMinY = ry;
        if (ry > rMaxY) rMaxY = ry;
      }

      const rawW = rMaxX - rMinX || 1;
      const rawH = rMaxY - rMinY || 1;
      const targetW = hasBounds ? maxX - minX : span * 1.85;
      const targetH = hasBounds ? maxY - minY : span * 1.65;
      const fitScale = Math.min(targetW / rawW, targetH / rawH);
      const rCx = (rMinX + rMaxX) * 0.5;
      const rCy = (rMinY + rMaxY) * 0.5;

      ctx.strokeStyle = `rgba(255, 232, 152, ${(0.22 * heartAuraMix * (0.55 + nightMix * 0.45)).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < rawPts.length; i++) {
        const hx = cx + (rawPts[i].x - rCx) * fitScale;
        const hy = cy + (rawPts[i].y - rCy) * fitScale;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPetalShape(x, y, size, rot, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-size * 0.85, 0);
    ctx.bezierCurveTo(-size * 0.35, -size * 0.72, size * 0.52, -size * 0.58, size, 0);
    ctx.bezierCurveTo(size * 0.52, size * 0.58, -size * 0.35, size * 0.72, -size * 0.85, 0);
    ctx.fill();
    ctx.restore();
  }

  function updateAndDrawAmbientPetals(dt, elapsed, nightMix, reducedMotion) {
    const motion = reducedMotion ? 0.16 : 1;
    const count = Math.round(lerp(AMBIENT_PETAL_COUNT, 4, nightMix));

    for (let i = 0; i < count; i++) {
      const p = ambientPetals[i];
      p.x += (p.vx + Math.sin(elapsed * 0.8 + p.swayPhase) * 14) * dt * motion;
      p.y += (p.vy + Math.cos(elapsed * 0.65 + p.swayPhase) * 6) * dt * motion;
      p.rot += p.rotSpeed * dt * motion;

      if (p.x > width + 24) p.x = -20;
      if (p.y > height + 24) {
        p.y = -18;
        p.x = hash(i * 7.1 + elapsed * 0.01) * width;
      }

      const alpha = lerp(0.55, 0.24, nightMix);
      drawPetalShape(p.x, p.y, p.size, p.rot, p.color, alpha);
    }
  }

  function updateAndDrawBurstPetals(dt, elapsed, reducedMotion) {
    const motion = reducedMotion ? 0.35 : 1;
    for (let i = burstPetals.length - 1; i >= 0; i--) {
      const p = burstPetals[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        burstPetals.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy += p.gravity * dt * motion;
      p.x += (p.vx + Math.sin(elapsed * 2.8 + p.swayPhase) * 16) * dt * motion;
      p.y += p.vy * dt * motion;
      p.rot += p.rotSpeed * dt * motion;

      const t = p.life / p.maxLife;
      const alpha = (1 - t * t) * 0.92;
      drawPetalShape(p.x, p.y, p.size * (0.9 + (1 - t) * 0.25), p.rot, p.color, alpha);
    }
  }

  function updateAndDrawSparkles(dt, reducedMotion) {
    if (!sparkleSprite) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        sparkles.splice(i, 1);
        continue;
      }
      const motion = reducedMotion ? 0.25 : 1;
      s.vx *= 0.96;
      s.vy *= 0.96;
      s.x += s.vx * dt * motion;
      s.y += s.vy * dt * motion;

      const t = s.life / s.maxLife;
      const alpha = Math.sin(t * Math.PI) * 0.95;
      const sz = s.size * (0.55 + Math.sin(t * Math.PI) * 0.65);

      ctx.globalAlpha = alpha;
      ctx.drawImage(sparkleSprite.canvas, s.x - sz / 2, s.y - sz / 2, sz, sz);
    }
    ctx.restore();
  }

  function drawFireflies(elapsed, nightMix, reducedMotion, flowers) {
    if (nightMix <= 0.12 || !fireflySprite) return;
    const visibility = clamp((nightMix - 0.12) / 0.68, 0, 1);
    const motion = reducedMotion ? 0.12 : 1;

    // Compute heart center & scale so a subset of fireflies gently accompanies the heart contour
    let hCx = width * 0.5;
    let hCy = horizonY + (height - horizonY) * 0.46;
    let hScale = Math.min(width, height) * 0.015;
    if (heartAuraMix > 0.02 && flowers && flowers.length >= 6) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < flowers.length; i++) {
        const fx = flowers[i].targetX ?? flowers[i].x;
        const fy = flowers[i].targetY ?? flowers[i].y;
        if (fx < minX) minX = fx;
        if (fx > maxX) maxX = fx;
        if (fy < minY) minY = fy;
        if (fy > maxY) maxY = fy;
      }
      if (isFinite(minX) && maxX > minX && maxY > minY) {
        hCx = (minX + maxX) * 0.5;
        hCy = (minY + maxY) * 0.5;
        hScale = Math.min((maxX - minX) / 32, (maxY - minY) / 29) * 1.12;
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      let fx = f.anchorX + Math.sin(elapsed * f.speedX * motion + f.phase) * f.orbitX;
      let fy = f.anchorY + Math.cos(elapsed * f.speedY * motion + f.phase * 1.3) * f.orbitY;

      // Gently draw 14 fireflies along the glowing heart halo
      if (heartAuraMix > 0.02 && i < 14) {
        const t = (i / 14) * Math.PI * 2 + elapsed * 0.09 * motion;
        const contourX = hCx + 16 * Math.pow(Math.sin(t), 3) * hScale;
        const contourY = hCy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * hScale + Math.sin(elapsed * 0.9 + f.phase) * 6;
        fx = lerp(fx, contourX, heartAuraMix * 0.85);
        fy = lerp(fy, contourY, heartAuraMix * 0.85);
      }

      const blink = reducedMotion
        ? 0.72
        : 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * f.blinkSpeed + f.blinkPhase), 1.65);
      const alpha = visibility * blink * 0.94;
      if (alpha < 0.03) continue;

      const sz = f.size * (0.85 + blink * 0.38);
      ctx.globalAlpha = alpha;
      ctx.drawImage(fireflySprite.canvas, fx - sz / 2, fy - sz / 2, sz, sz);
    }

    ctx.restore();
  }

  function drawCursor(cursor, elapsed, reducedMotion) {
    const active = cursor || cursorState;
    if (!active || !active.visible) return;

    const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * 3.1) * 0.1;
    const r = Math.max(12, 18 * clamp(viewportScale, 0.68, 1.28)) * pulse;

    ctx.save();
    ctx.translate(active.x, active.y);

    // Subtle soft backing halo
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.4);
    g.addColorStop(0, 'rgba(255, 232, 130, 0.26)');
    g.addColorStop(1, 'rgba(255, 220, 100, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Outer delicate golden ring
    ctx.strokeStyle = 'rgba(255, 238, 162, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner dot
    ctx.fillStyle = 'rgba(255, 248, 204, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // 4 delicate compass ticks
    ctx.strokeStyle = 'rgba(255, 242, 180, 0.72)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
      ctx.lineTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7));
      ctx.stroke();
    }

    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Public API: render
  // -------------------------------------------------------------------------

  function render(state = {}) {
    const {
      flowers = [],
      ambientFlowers = [],
      dt = 0.016,
      elapsed = 0,
      nightMix = nightTarget,
      reducedMotion = false,
      cursor,
      heartActive = heartFormationActive,
    } = state;

    const safeDt = Math.min(Math.max(dt || 0, 0), 0.06);
    const safeNight = clamp(nightMix, 0, 1);

    // Smoothly fade heart constellation aura in/out
    const auraTarget = heartActive ? 1 : 0;
    const auraSpeed = reducedMotion ? 2.4 : 1.1;
    heartAuraMix += (auraTarget - heartAuraMix) * Math.min(1, safeDt * auraSpeed);

    // Ensure transform matches current DPR
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Sky
    drawSky(safeNight);

    // 2. Stars, low sun & crescent moon
    drawStarsAndCelestials(safeNight, elapsed, reducedMotion);

    // 3. Soft drifting clouds
    drawClouds(safeNight, elapsed, reducedMotion);

    // 4. Three organic hills & warm meadow
    drawHillsAndMeadow(safeNight);

    // 5. Distant stylized grass
    drawGrassLayer(
      farGrass,
      lerpRgba([88, 102, 52], [26, 46, 46], safeNight, 0.56),
      1.2,
      elapsed,
      reducedMotion
    );

    // 6. Ambient flowers sorted by y (depth), dimmed gracefully during heart formation
    if (ambientFlowers.length > 0) {
      const sortedAmbient = ambientFlowers.slice().sort((a, b) => a.y - b.y);
      const baseAmbientDim = lerp(1, 0.22, heartAuraMix);
      const hCx = width * 0.5;
      const hCy = horizonY + (height - horizonY) * 0.46;
      const clearR = Math.min(width, height) * 0.34;
      for (let i = 0; i < sortedAmbient.length; i++) {
        const af = sortedAmbient[i];
        let alpha = baseAmbientDim;
        if (heartAuraMix > 0.02) {
          const dist = Math.hypot(af.x - hCx, af.y - hCy);
          const centerClear = clamp(dist / clearR, 0.32, 1);
          alpha *= lerp(1, centerClear, heartAuraMix);
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        drawFlower(ctx, af, elapsed, safeNight, reducedMotion, spriteCache);
        ctx.restore();
      }
    }

    // Soft mid-field grass tucked behind foreground user flowers
    drawGrassLayer(
      midGrass,
      lerpRgba([62, 82, 38], [18, 36, 36], safeNight, 0.44),
      1.4,
      elapsed,
      reducedMotion
    );

    // Subtle golden heart constellation aura behind the heart formation
    if (heartAuraMix > 0.01) {
      drawHeartAura(flowers, elapsed, safeNight, reducedMotion);
    }

    // 7. User flowers sorted by y (or targetY in heart formation for crisp overlap)
    if (flowers.length > 0) {
      const sortedUser = flowers.slice().sort((a, b) => {
        const ya = heartActive && a.targetY !== undefined ? a.targetY : a.y;
        const yb = heartActive && b.targetY !== undefined ? b.targetY : b.y;
        return ya - yb;
      });
      for (let i = 0; i < sortedUser.length; i++) {
        drawFlower(ctx, sortedUser[i], elapsed, safeNight, reducedMotion, spriteCache);
      }
    }

    // 8. Very low framing grass at bottom borders
    drawGrassLayer(
      frontEdgeGrass,
      lerpRgba([30, 48, 22], [8, 18, 22], safeNight, 0.72),
      2.1,
      elapsed,
      reducedMotion
    );

    // 9. Atmospheric drifting petals, burst petals, sparkles & night fireflies
    updateAndDrawAmbientPetals(safeDt, elapsed, safeNight, reducedMotion);
    updateAndDrawBurstPetals(safeDt, elapsed, reducedMotion);
    updateAndDrawSparkles(safeDt, reducedMotion);
    drawFireflies(elapsed, safeNight, reducedMotion, flowers);

    // 10. Delicate golden keyboard cursor
    drawCursor(cursor, elapsed, reducedMotion);
  }

  // Initialize cleanly on creation
  resize();

  return {
    resize,
    getMetrics,
    getDepthAtY,
    isInGround,
    clampToGround,
    spawnPetalBurst,
    spawnSparkleBurst,
    setNightTarget,
    setHeartFormation,
    setCursor,
    render,
    clearParticles,
  };
}
