import { GARDEN_CONFIG } from './config.js';
import {
  FLOWER_SPECIES,
  createFlower,
  updateFlower,
  drawFlower,
  isPointOnFlower,
  getFlowerHeadPosition,
} from './flowers.js';
import { createScene } from './scene.js';

// Keep reference available for contract compatibility (rendering runs via scene.render).
void drawFlower;

const MAX_PARAM_LENGTH = 40;
const AMBIENT_COUNT_DESKTOP = 30;
const AMBIENT_COUNT_MOBILE = 18;
const MOBILE_BREAKPOINT = 540;
const MESSAGE_VISIBLE_MS = 4200;
const SHARE_FEEDBACK_MS = 3200;
const FINALE_BLOOM_PAUSE_NORMAL = 0.85;
const FINALE_BLOOM_PAUSE_REDUCED = 0.25;
const HEART_DURATION_NORMAL = 1.9;
const HEART_DURATION_REDUCED = 0.5;
const HEART_STAGGER_STEP_NORMAL = 0.032;
const HEART_STAGGER_STEP_REDUCED = 0.008;
const NIGHT_DURATION_NORMAL = 2.6;
const NIGHT_DURATION_REDUCED = 0.7;
const LETTER_DELAY_NORMAL_MS = 3450;
const LETTER_DELAY_REDUCED_MS = 1050;

const PENTATONIC_FREQS = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
];

const ARPEGGIO_FREQS = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];

/**
 * Sanitize query string text values as plain text only.
 */
function sanitizeParam(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return Array.from(cleaned).slice(0, MAX_PARAM_LENGTH).join('');
}

/**
 * Single-pass template replacement for {nombre} and {remitente}.
 */
function formatTemplate(template, recipient, sender) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{(nombre|remitente)\}/g, (match, key) => {
    if (key === 'nombre') return recipient;
    if (key === 'remitente') return sender;
    return match;
  });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function seededRandom(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Build an arc-length-resampled parametric heart with `count` evenly spaced points.
 * Returned coordinates are normalized around (0, 0) in [-1, 1] x [-1, 1] (canvas Y down).
 */
function buildHeartPoints(count) {
  const sampleCount = 360;
  const raw = [];

  for (let i = 0; i < sampleCount; i++) {
    const t = (i / sampleCount) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    raw.push({ x, y });
  }

  // Cumulative arc length around closed curve.
  const cumLen = [0];
  let total = 0;
  for (let i = 1; i <= sampleCount; i++) {
    const a = raw[i - 1];
    const b = raw[i % sampleCount];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cumLen.push(total);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const halfSpanX = (maxX - minX) * 0.5 || 1;
  const halfSpanY = (maxY - minY) * 0.5 || 1;

  const result = [];
  for (let k = 0; k < count; k++) {
    // Offset by half a step so odd counts (e.g. 21) place a single flower cleanly
    // at the bottom tip and form two symmetrical upper lobes around the top cleft.
    // Slightly widen spacing around the bottom tip (k = mid ± 1) to avoid overlap on 390px/1440px.
    const mid = (count - 1) * 0.5;
    let shiftedK = k + 0.5;
    if (count >= 15) {
      const distFromTip = k - mid;
      if (Math.abs(distFromTip) === 1) {
        shiftedK += Math.sign(distFromTip) * 0.16;
      } else if (Math.abs(distFromTip) === 2) {
        shiftedK += Math.sign(distFromTip) * 0.06;
      }
    }
    const targetDist = (shiftedK / count) * total;
    let seg = 0;
    while (seg < sampleCount - 1 && cumLen[seg + 1] < targetDist) {
      seg++;
    }
    const segStart = cumLen[seg];
    const segEnd = cumLen[seg + 1];
    const localT = segEnd > segStart ? (targetDist - segStart) / (segEnd - segStart) : 0;
    const a = raw[seg];
    const b = raw[(seg + 1) % sampleCount];
    const px = a.x + (b.x - a.x) * localT;
    const py = a.y + (b.y - a.y) * localT;
    result.push({
      nx: (px - cx) / halfSpanX,
      ny: (py - cy) / halfSpanY,
    });
  }

  return result;
}

/**
 * Balanced Web Audio ambient synth & delicate pentatonic chimes.
 * Lazily created strictly after user interaction on #btn-mute.
 */
function createGardenAudio() {
  let ctx = null;
  let masterGain = null;
  let initialized = false;
  let isMuted = true;
  let chimeIndex = 0;

  function ensureContext() {
    if (initialized) return Boolean(ctx);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.connect(ctx.destination);

      // Warm low-pass ambient pad (3 soft oscillators, subtle breathing LFO).
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(420, ctx.currentTime);
      padFilter.Q.setValueAtTime(0.8, ctx.currentTime);

      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.11, ctx.currentTime);
      padFilter.connect(padGain);
      padGain.connect(masterGain);

      const padNotes = [
        { freq: 130.81, type: 'sine', gain: 0.45 },     // C3
        { freq: 196.0, type: 'triangle', gain: 0.24 },  // G3
        { freq: 329.63, type: 'sine', gain: 0.16 },     // E4
      ];

      for (const note of padNotes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = note.type;
        osc.frequency.setValueAtTime(note.freq, ctx.currentTime);
        g.gain.setValueAtTime(note.gain, ctx.currentTime);
        osc.connect(g);
        g.connect(padFilter);
        osc.start();
      }

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
      lfoGain.gain.setValueAtTime(95, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(padFilter.frequency);
      lfo.start();

      // Imperceptible warm breeze noise.
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = output[i];
        output[i] *= 2.5;
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'lowpass';
      breezeFilter.frequency.setValueAtTime(520, ctx.currentTime);

      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(0.045, ctx.currentTime);

      noiseSource.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(masterGain);
      noiseSource.start();

      initialized = true;
      return true;
    } catch {
      ctx = null;
      masterGain = null;
      initialized = false;
      return false;
    }
  }

  function playTone(freq, delay, duration, peakGain, type = 'sine') {
    if (!ctx || !masterGain || isMuted) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  return {
    isMuted() {
      return isMuted;
    },
    toggle() {
      if (isMuted) {
        if (!ensureContext()) return isMuted;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        isMuted = false;
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
        masterGain.gain.linearRampToValueAtTime(0.2, now + 0.45);
        playTone(392.0, 0.05, 1.1, 0.14, 'sine');
      } else {
        isMuted = true;
        if (ctx && masterGain) {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        }
      }
      return isMuted;
    },
    playPlantChime() {
      if (isMuted || !ctx) return;
      const freq = PENTATONIC_FREQS[chimeIndex % PENTATONIC_FREQS.length];
      chimeIndex += 1;
      playTone(freq, 0, 1.15, 0.22, 'sine');
      playTone(freq * 2, 0.02, 0.75, 0.06, 'triangle');
    },
    playBloomChord() {
      if (isMuted || !ctx) return;
      const baseIdx = chimeIndex % 5;
      const f1 = PENTATONIC_FREQS[baseIdx];
      const f2 = PENTATONIC_FREQS[baseIdx + 2];
      playTone(f1, 0, 1.0, 0.16, 'sine');
      playTone(f2, 0.07, 1.1, 0.14, 'sine');
    },
    playFinaleArpeggio() {
      if (isMuted || !ctx) return;
      ARPEGGIO_FREQS.forEach((freq, i) => {
        playTone(freq, i * 0.16, 1.9, 0.16, i % 2 === 0 ? 'sine' : 'triangle');
      });
    },
  };
}

function initGardenApp() {
  const canvas = document.getElementById('garden-canvas');
  if (!canvas) return;

  const introOverlay = document.getElementById('intro-overlay');
  const introDate = document.getElementById('intro-date');
  const introTitle = document.getElementById('intro-title');
  const introHint = document.getElementById('intro-hint');
  const counterValue = document.getElementById('counter-value');
  const counterGoal = document.getElementById('counter-goal');
  const bloomMessage = document.getElementById('bloom-message');
  const btnReset = document.getElementById('btn-reset');
  const btnMute = document.getElementById('btn-mute');
  const btnShare = document.getElementById('btn-share');
  const shareFeedback = document.getElementById('share-feedback');
  const letterModal = document.getElementById('letter-modal');
  const btnCloseLetter = document.getElementById('btn-close-letter');
  const letterDate = document.getElementById('letter-date');
  const letterTitle = document.getElementById('letter-title');
  const letterBody = document.getElementById('letter-body');
  const letterClosing = document.getElementById('letter-closing');
  const letterSignature = document.getElementById('letter-signature');
  const btnLetterShare = document.getElementById('btn-letter-share');

  const params = new URLSearchParams(window.location.search);
  const rawPara = params.get('para');
  const rawDe = params.get('de');
  const hasParaParam = typeof rawPara === 'string' && rawPara.trim().length > 0;
  const recipient = sanitizeParam(rawPara, GARDEN_CONFIG.recipient);
  const sender = sanitizeParam(rawDe, GARDEN_CONFIG.sender);

  const goal = Math.max(1, Number(GARDEN_CONFIG.goal) || 21);
  const messages = Array.isArray(GARDEN_CONFIG.messages) && GARDEN_CONFIG.messages.length > 0
    ? GARDEN_CONFIG.messages
    : ['Una flor amarilla nace para ti.'];
  const flowerTapMessages = Array.isArray(GARDEN_CONFIG.flowerTapMessages) && GARDEN_CONFIG.flowerTapMessages.length > 0
    ? GARDEN_CONFIG.flowerTapMessages
    : ['Su luz brilla un poco más cuando la tocas.'];

  if (hasParaParam) {
    document.title = `Para ${recipient} — El jardín que crece contigo`;
  }

  // Apply safe plain-text personalization to intro and letter.
  if (introDate) introDate.textContent = GARDEN_CONFIG.dateLabel || '21 de marzo';
  if (introTitle) introTitle.textContent = `Para ${recipient}`;
  if (introHint && !introHint.textContent.trim()) {
    introHint.textContent = 'Toca el campo';
  }
  if (counterGoal) counterGoal.textContent = String(goal);
  if (counterValue) counterValue.textContent = '0';

  if (letterDate) letterDate.textContent = GARDEN_CONFIG.dateLabel || '21 de marzo';
  if (letterTitle) {
    letterTitle.textContent = formatTemplate(
      GARDEN_CONFIG.letter?.title || 'Para {nombre}',
      recipient,
      sender
    );
  }
  if (letterBody) {
    letterBody.textContent = '';
    const paragraphs = Array.isArray(GARDEN_CONFIG.letter?.paragraphs)
      ? GARDEN_CONFIG.letter.paragraphs
      : [];
    for (const para of paragraphs) {
      const p = document.createElement('p');
      p.textContent = formatTemplate(para, recipient, sender);
      letterBody.appendChild(p);
    }
  }
  if (letterClosing) {
    letterClosing.textContent = formatTemplate(
      GARDEN_CONFIG.letter?.closing || 'Con cariño,',
      recipient,
      sender
    );
  }
  if (letterSignature) {
    letterSignature.textContent = formatTemplate(
      GARDEN_CONFIG.letter?.signature || '{remitente}',
      recipient,
      sender
    );
  }

  const scene = createScene(canvas);
  const audio = createGardenAudio();

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;

  let speciesDeck = [];
  let ambientFlowers = [];
  let plantedFlowers = [];
  let nextFlowerId = 1;
  let messageIndex = 0;
  let tapMessageIndex = 0;

  let isFinale = false;
  let finaleElapsed = 0;
  let heartWaveStarted = false;
  let nightMix = 0;
  let nightTarget = 0;
  let heartProgressGlobal = 0;
  let heartActive = false;

  let elapsed = 0;
  let lastTime = 0;
  let messageTimer = null;
  let shareTimer = null;
  let letterTimer = null;
  let resizeTimer = null;
  let lastFocusedElement = null;

  const cursor = {
    x: 0,
    y: 0,
    normX: 0.5,
    normY: 0.55,
    visible: false,
    initialized: false,
    movedManually: false,
  };

  function getSpeciesList() {
    return Array.isArray(FLOWER_SPECIES) && FLOWER_SPECIES.length > 0
      ? FLOWER_SPECIES
      : ['girasol', 'margarita', 'tulipan'];
  }

  function nextSpecies() {
    if (speciesDeck.length === 0) {
      const list = [...getSpeciesList()];
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      speciesDeck = list;
    }
    return speciesDeck.pop();
  }

  function toNormalized(x, y, metrics) {
    const w = metrics.width || 1;
    const spanY = Math.max(1, metrics.groundBottomY - metrics.groundTopY);
    return {
      nx: clamp(x / w, 0.02, 0.98),
      ny: clamp((y - metrics.groundTopY) / spanY, 0.02, 0.98),
    };
  }

  function fromNormalized(nx, ny, metrics) {
    const w = metrics.width || 1;
    const spanY = Math.max(1, metrics.groundBottomY - metrics.groundTopY);
    const rawX = nx * w;
    const rawY = metrics.groundTopY + ny * spanY;
    return scene.clampToGround(rawX, rawY);
  }

  function getViewportScale(metrics) {
    const minDim = Math.min(metrics.width || 1, metrics.height || 1);
    return clamp(minDim / 760, 0.58, 1.38);
  }

  function computeAmbientCount(metrics) {
    const groundSpan = Math.max(120, metrics.groundBottomY - metrics.groundTopY);
    const area = (metrics.width || 1) * groundSpan;
    return clamp(Math.round(area / 22000), 12, 34);
  }

  function computeAmbientFlowers() {
    const metrics = scene.getMetrics();
    const minDim = Math.min(metrics.width, metrics.height);
    const vpScale = getViewportScale(metrics);
    const targetCount = computeAmbientCount(metrics);
    const isUltraNarrow = metrics.width < 340;
    const isLowLandscape = metrics.height < 520 && metrics.width > metrics.height;
    const cols = isUltraNarrow ? 4 : isLowLandscape ? 7 : metrics.width < MOBILE_BREAKPOINT ? 5 : 6;
    const rows = Math.max(2, Math.ceil(targetCount / cols));
    const minSpacingPx = clamp(minDim * 0.125, 36, 72);
    const list = [];
    let idSeed = 1;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (list.length >= targetCount) break;
        const s = idSeed * 13.7 + r * 3.1 + c * 7.3;
        const jx = (seededRandom(s) - 0.5) * (isUltraNarrow ? 0.06 : 0.09);
        const jy = (seededRandom(s + 4.2) - 0.5) * (isLowLandscape ? 0.08 : 0.11);
        let nx = (c + 0.5) / cols + jx;
        let ny = 0.07 + ((r + 0.5) / rows) * 0.84 + jy;

        // Open up the center meadow slightly so user-planted flowers take center stage.
        const distCenter = Math.hypot((nx - 0.5) * 1.15, ny - 0.56);
        if (distCenter < (metrics.width < MOBILE_BREAKPOINT ? 0.25 : 0.22)) {
          nx += nx < 0.5 ? -0.15 : 0.15;
        }

        nx = clamp(nx, 0.05, 0.95);
        ny = clamp(ny, 0.06, 0.93);

        let pos = fromNormalized(nx, ny, metrics);

        // Enforce clean minimum separation adapted to viewport min dimension.
        let tooClose = false;
        for (const existing of list) {
          if (Math.hypot(existing.x - pos.x, existing.y - pos.y) < minSpacingPx) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) {
          ny = clamp(ny + (r % 2 === 0 ? 0.09 : -0.09), 0.06, 0.93);
          pos = fromNormalized(nx, ny, metrics);
        }

        const depth = scene.getDepthAtY(pos.y);
        const flower = createFlower({
          id: `ambient-${idSeed}`,
          x: pos.x,
          y: pos.y,
          species: getSpeciesList()[idSeed % getSpeciesList().length],
          size: (0.7 + depth * 0.2) * vpScale,
          seed: idSeed * 1.618,
          isAmbient: true,
          groundY: metrics.groundBottomY,
          horizonY: metrics.horizonY,
          height: metrics.height,
          isInteractive: false,
        });

        flower.normX = nx;
        flower.normY = ny;
        flower.baseScaleFactor = 0.7 + depth * 0.2;
        flower.bloomProgress = 1;
        flower.glowIntensity = 0;
        list.push(flower);
        idSeed += 1;
      }
    }

    return list;
  }

  function assignHeartTargets() {
    const metrics = scene.getMetrics();
    const w = metrics.width;
    const h = metrics.height;
    const isPortrait = h > w;
    const isLowLandscape = !isPortrait && h <= 520;
    const isUltraNarrow = w < 340;
    const count = plantedFlowers.length;
    if (count === 0) return;

    const heartShape = buildHeartPoints(count);

    // Controls sit at the top-right on desktop/tablet/low-landscape (>=768w or <=520h)
    // and at the bottom center on narrow portrait phones.
    const controlsAtBottom = w < 768 && h > 520;
    const topSafe = isLowLandscape
      ? Math.max(58, h * 0.14)
      : isPortrait
        ? Math.max(92, h * 0.14)
        : Math.max(84, h * 0.12);
    const bottomSafe = controlsAtBottom
      ? Math.max(96, h * 0.14)
      : isLowLandscape
        ? Math.max(26, h * 0.08)
        : Math.max(58, h * 0.09);
    const sideSafe = isUltraNarrow
      ? Math.max(22, w * 0.08)
      : isPortrait
        ? Math.max(30, w * 0.09)
        : isLowLandscape
          ? Math.max(64, w * 0.12)
          : Math.max(88, w * 0.12);

    const availW = Math.max(120, w - sideSafe * 2);
    const availH = Math.max(120, h - topSafe - bottomSafe);

    // Classic parametric heart spans ~32 wide x ~28.9 tall (ratio ~1.107).
    // Align targetX/targetY directly to flower HEAD positions (flowers.js handles
    // stem offset when heartProgress -> 1, and scene.js traces the aura through targetX/targetY).
    const maxUnitSpan = isUltraNarrow
      ? 8.5
      : isLowLandscape
        ? 10.6
        : Math.min(w, h) / 48;
    const unitSpan = Math.min(availW / 32, availH / 28.9, maxUnitSpan) * 0.88;
    const radiusX = 16 * unitSpan;
    const radiusY = (28.9 * 0.5) * unitSpan;

    const centerX = w * 0.5;
    const centerY = topSafe + availH * 0.5;
    const minDim = Math.min(w, h);
    const vpScale = getViewportScale(metrics);
    const targetScale = clamp(
      Math.min(unitSpan / 13.8, vpScale * 1.15),
      minDim < 320 ? 0.42 : 0.48,
      1.32
    );

    const mid = (count - 1) * 0.5;
    const staggerStep = reducedMotion ? HEART_STAGGER_STEP_REDUCED : HEART_STAGGER_STEP_NORMAL;
    const edgePadX = clamp(Math.round(targetScale * 28), 18, 42);
    const bottomPad = controlsAtBottom ? Math.max(76, bottomSafe * 0.72) : Math.max(22, bottomSafe * 0.55);
    for (let i = 0; i < count; i++) {
      const flower = plantedFlowers[i];
      const pt = heartShape[i];
      const headX = centerX + pt.nx * radiusX;
      const headY = centerY + pt.ny * radiusY;

      flower.scale = targetScale;
      flower.targetX = clamp(headX, edgePadX, w - edgePadX);
      flower.targetY = clamp(headY, topSafe + 8, h - bottomPad);
      // Symmetrical staggered wave radiating upward from the bottom tip.
      flower.heartDelay = Math.abs(i - mid) * staggerStep;
    }
  }

  function rescaleFlowers() {
    const metrics = scene.getMetrics();
    const w = metrics.width;
    const h = metrics.height;
    const vpScale = getViewportScale(metrics);
    const desiredAmbient = computeAmbientCount(metrics);

    if (ambientFlowers.length !== desiredAmbient) {
      ambientFlowers = computeAmbientFlowers();
    } else {
      for (const f of ambientFlowers) {
        const pos = fromNormalized(f.normX ?? 0.5, f.normY ?? 0.5, metrics);
        f.x = pos.x;
        f.y = pos.y;
        f.baseX = pos.x;
        f.baseY = pos.y;
        f.targetX = pos.x;
        f.targetY = pos.y;
        f.depth = scene.getDepthAtY(pos.y);
        f.scale = (f.baseScaleFactor ?? (0.7 + f.depth * 0.2)) * vpScale;
        f.hitRadius = f.hitRadius || 26;
      }
    }

    for (const f of plantedFlowers) {
      const pos = fromNormalized(f.normX ?? 0.5, f.normY ?? 0.5, metrics);
      f.baseX = pos.x;
      f.baseY = pos.y;
      if (!isFinale) {
        f.x = pos.x;
        f.y = pos.y;
        f.targetX = pos.x;
        f.targetY = pos.y;
        const depthFactor = 0.72 + f.depth * 0.42;
        f.scale = (f.baseScaleFactor ?? depthFactor) * vpScale;
      }
      f.depth = scene.getDepthAtY(pos.y);
    }

    if (isFinale) {
      assignHeartTargets();
      if (heartProgressGlobal >= 0.999) {
        for (const f of plantedFlowers) {
          f.x = f.targetX;
          f.y = f.targetY;
          f.heartProgress = 1;
        }
      }
    }

    if (cursor.initialized) {
      const cPos = fromNormalized(cursor.normX, cursor.normY, metrics);
      cursor.x = clamp(cPos.x, 16, w - 16);
      cursor.y = clamp(cPos.y, metrics.groundTopY, Math.min(metrics.groundBottomY, h - 16));
      scene.setCursor(cursor.x, cursor.y, cursor.visible);
    }
  }

  function showBloomMessage(text) {
    if (!bloomMessage) return;
    if (messageTimer) {
      window.clearTimeout(messageTimer);
      messageTimer = null;
    }
    bloomMessage.textContent = text;
    bloomMessage.classList.add('is-visible');

    messageTimer = window.setTimeout(() => {
      bloomMessage.classList.remove('is-visible');
      messageTimer = null;
    }, MESSAGE_VISIBLE_MS);
  }

  function showShareFeedback(text) {
    if (!shareFeedback) return;
    if (shareTimer) {
      window.clearTimeout(shareTimer);
      shareTimer = null;
    }
    shareFeedback.textContent = text;
    shareFeedback.classList.add('is-visible');

    shareTimer = window.setTimeout(() => {
      shareFeedback.classList.remove('is-visible');
      shareTimer = null;
    }, SHARE_FEEDBACK_MS);
  }

  function updateCounter() {
    if (counterValue) {
      counterValue.textContent = String(plantedFlowers.length);
    }
  }

  function updateMuteButton() {
    if (!btnMute) return;
    const muted = audio.isMuted();
    btnMute.setAttribute('aria-pressed', String(muted));
    btnMute.setAttribute(
      'aria-label',
      muted ? 'Activar sonido ambiental' : 'Silenciar sonido ambiental'
    );
    btnMute.setAttribute(
      'title',
      muted ? 'Sonido apagado — clic para activar' : 'Sonido activo — clic para silenciar'
    );
    btnMute.dataset.muted = String(muted);
  }

  function isLetterOpen() {
    return Boolean(letterModal && !letterModal.hidden);
  }

  function openLetterModal() {
    if (!letterModal) return;
    lastFocusedElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : canvas;
    letterModal.hidden = false;
    cursor.visible = false;
    scene.setCursor(cursor.x, cursor.y, false);
    if (btnCloseLetter) {
      btnCloseLetter.focus({ preventScroll: true });
    }
  }

  function closeLetterModal() {
    if (!letterModal || letterModal.hidden) return;
    letterModal.hidden = true;
    const returnTarget = lastFocusedElement && document.contains(lastFocusedElement)
      ? lastFocusedElement
      : canvas;
    if (returnTarget && typeof returnTarget.focus === 'function') {
      returnTarget.focus({ preventScroll: true });
    }
    lastFocusedElement = null;
  }

  function findHitPlantedFlower(px, py) {
    // Check frontmost flowers first (highest y).
    const sorted = [...plantedFlowers].sort((a, b) => b.y - a.y);
    for (const flower of sorted) {
      if (isPointOnFlower(flower, px, py, elapsed, reducedMotion)) {
        return flower;
      }
    }
    return null;
  }

  function nourishFlower(flower) {
    flower.openAmount = Math.min(1, (flower.openAmount ?? 0.35) + 0.35);
    flower.glowIntensity = 1;

    const head = getFlowerHeadPosition(flower, elapsed, reducedMotion);
    scene.spawnSparkleBurst(head.x, head.y, 10);
    scene.spawnPetalBurst(head.x, head.y, 4);

    const msg = flowerTapMessages[tapMessageIndex % flowerTapMessages.length];
    tapMessageIndex += 1;
    showBloomMessage(msg);
    audio.playBloomChord();
  }

  function triggerFinale() {
    if (isFinale) return;
    isFinale = true;
    finaleElapsed = 0;
    heartWaveStarted = false;
    heartActive = false;
    heartProgressGlobal = 0;

    assignHeartTargets();

    cursor.visible = false;
    scene.setCursor(cursor.x, cursor.y, false);

    audio.playFinaleArpeggio();

    if (letterTimer) {
      window.clearTimeout(letterTimer);
    }
    const delay = reducedMotion ? LETTER_DELAY_REDUCED_MS : LETTER_DELAY_NORMAL_MS;
    letterTimer = window.setTimeout(() => {
      letterTimer = null;
      if (isFinale) {
        openLetterModal();
      }
    }, delay);
  }

  function pickNextKeyboardSpot(metrics) {
    // Deterministic golden-angle phyllotaxis across the ground field so 21 consecutive
    // Enter/Space presses fill the meadow naturally without stacking.
    const idx = plantedFlowers.length;
    const goldenAngle = 2.399963229728653;
    for (let attempt = 0; attempt < 24; attempt++) {
      const k = idx + attempt * 0.618;
      const r = Math.sqrt((k + 0.7) / (goal + 1.4));
      const theta = k * goldenAngle + 0.6;
      const nx = clamp(0.5 + Math.cos(theta) * r * 0.42, 0.1, 0.9);
      const ny = clamp(0.52 + Math.sin(theta) * r * 0.36, 0.14, 0.88);
      const pos = fromNormalized(nx, ny, metrics);

      let tooClose = false;
      for (const f of plantedFlowers) {
        if (Math.hypot(f.x - pos.x, f.y - pos.y) < 34) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose || attempt === 23) {
        return { x: pos.x, y: pos.y, nx, ny };
      }
    }
    const fallback = fromNormalized(0.5, 0.55, metrics);
    return { x: fallback.x, y: fallback.y, nx: 0.5, ny: 0.55 };
  }

  function plantFlowerAt(rawX, rawY) {
    if (plantedFlowers.length >= goal || isFinale) return;

    const metrics = scene.getMetrics();
    const clamped = scene.clampToGround(rawX, rawY);
    const norm = toNormalized(clamped.x, clamped.y, metrics);
    const isFirst = plantedFlowers.length === 0;

    const vpScale = getViewportScale(metrics);
    const depth = scene.getDepthAtY(clamped.y);
    const baseScaleFactor = 0.78 + depth * 0.36;

    const flower = createFlower({
      id: `user-${nextFlowerId}`,
      x: clamped.x,
      y: clamped.y,
      species: nextSpecies(),
      size: baseScaleFactor * vpScale,
      seed: nextFlowerId * 2.71828 + Math.random() * 10,
      isAmbient: false,
      groundY: metrics.groundBottomY,
      horizonY: metrics.horizonY,
      height: metrics.height,
      isInteractive: true,
    });
    nextFlowerId += 1;

    flower.normX = norm.nx;
    flower.normY = norm.ny;
    flower.baseScaleFactor = baseScaleFactor;
    flower.baseX = clamped.x;
    flower.baseY = clamped.y;
    flower.targetX = clamped.x;
    flower.targetY = clamped.y;

    plantedFlowers.push(flower);

    if (isFirst && introOverlay) {
      introOverlay.classList.add('is-hidden');
    }

    updateCounter();
    scene.spawnPetalBurst(clamped.x, clamped.y, 7);

    const msg = messages[messageIndex % messages.length];
    messageIndex += 1;
    showBloomMessage(msg);
    audio.playPlantChime();

    if (plantedFlowers.length >= goal) {
      triggerFinale();
    }
  }

  function getCleanShareUrl() {
    const base =
      window.location.origin && window.location.origin !== 'null'
        ? `${window.location.origin}${window.location.pathname}`
        : window.location.href.split('?')[0].split('#')[0];

    const out = new URLSearchParams();
    if (hasParaParam) out.set('para', recipient);
    if (typeof rawDe === 'string' && rawDe.trim().length > 0) out.set('de', sender);
    const query = out.toString();
    return query ? `${base}?${query}` : base;
  }

  function fallbackCopyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  async function handleShare() {
    const url = getCleanShareUrl();
    const shareTitle = hasParaParam
      ? `Para ${recipient} — El jardín que crece contigo`
      : 'El jardín que crece contigo';

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: 'Un jardín de flores amarillas hecho para ti.',
          url,
        });
        showShareFeedback('Jardín listo para compartir');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fall through to clipboard copy if share API is unavailable or rejected.
      }
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        showShareFeedback('Enlace copiado para compartir');
        return;
      } catch {
        // Fall through to execCommand fallback.
      }
    }

    if (fallbackCopyText(url)) {
      showShareFeedback('Enlace copiado para compartir');
    } else {
      showShareFeedback('Copia el enlace desde tu navegador');
    }
  }

  function resetGarden() {
    if (letterTimer) {
      window.clearTimeout(letterTimer);
      letterTimer = null;
    }
    if (messageTimer) {
      window.clearTimeout(messageTimer);
      messageTimer = null;
    }
    if (letterModal && !letterModal.hidden) {
      letterModal.hidden = true;
    }
    if (bloomMessage) {
      bloomMessage.classList.remove('is-visible');
      bloomMessage.textContent = '';
    }
    if (introOverlay) {
      introOverlay.classList.remove('is-hidden');
    }

    isFinale = false;
    finaleElapsed = 0;
    heartWaveStarted = false;
    heartActive = false;
    heartProgressGlobal = 0;
    nightMix = 0;
    nightTarget = 0;
    plantedFlowers = [];
    speciesDeck = [];
    messageIndex = 0;
    tapMessageIndex = 0;
    lastFocusedElement = null;

    cursor.visible = false;
    cursor.initialized = false;
    cursor.movedManually = false;

    scene.setHeartFormation(false);
    scene.setNightTarget(0);
    scene.setCursor(0, 0, false);
    scene.clearParticles();

    ambientFlowers = computeAmbientFlowers();
    updateCounter();
    canvas.focus({ preventScroll: true });
  }

  function getCanvasCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  // Pointer interaction (single event avoids duplicate touch + click firing).
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 2 || isLetterOpen()) return;
    const { x, y } = getCanvasCoords(event);

    const hitFlower = findHitPlantedFlower(x, y);
    if (hitFlower) {
      nourishFlower(hitFlower);
      return;
    }

    if (plantedFlowers.length < goal && !isFinale) {
      plantFlowerAt(x, y);
    }
  });

  // Keyboard navigation & planting on focused canvas.
  canvas.addEventListener('keydown', (event) => {
    if (isLetterOpen()) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const metrics = scene.getMetrics();
    const isArrow =
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown';

    if (isArrow) {
      event.preventDefault();
      if (!cursor.initialized) {
        const start = pickNextKeyboardSpot(metrics);
        cursor.x = start.x;
        cursor.y = start.y;
        cursor.normX = start.nx;
        cursor.normY = start.ny;
        cursor.initialized = true;
      }

      const step = event.shiftKey ? 46 : 28;
      let nx = cursor.x;
      let ny = cursor.y;
      if (event.key === 'ArrowLeft') nx -= step;
      if (event.key === 'ArrowRight') nx += step;
      if (event.key === 'ArrowUp') ny -= step;
      if (event.key === 'ArrowDown') ny += step;

      const clamped = scene.clampToGround(nx, ny);
      const norm = toNormalized(clamped.x, clamped.y, metrics);
      cursor.x = clamped.x;
      cursor.y = clamped.y;
      cursor.normX = norm.nx;
      cursor.normY = norm.ny;
      cursor.visible = true;
      cursor.movedManually = true;
      scene.setCursor(cursor.x, cursor.y, true);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();

      if (cursor.movedManually) {
        const hitFlower = findHitPlantedFlower(cursor.x, cursor.y);
        if (hitFlower) {
          nourishFlower(hitFlower);
          return;
        }
        if (plantedFlowers.length < goal && !isFinale) {
          plantFlowerAt(cursor.x, cursor.y);
          if (plantedFlowers.length < goal) {
            const nextSpot = pickNextKeyboardSpot(metrics);
            cursor.x = nextSpot.x;
            cursor.y = nextSpot.y;
            cursor.normX = nextSpot.nx;
            cursor.normY = nextSpot.ny;
            cursor.visible = true;
            cursor.movedManually = false;
            scene.setCursor(cursor.x, cursor.y, true);
          }
        }
        return;
      }

      if (plantedFlowers.length < goal && !isFinale) {
        const spot = pickNextKeyboardSpot(metrics);
        plantFlowerAt(spot.x, spot.y);
        if (plantedFlowers.length < goal) {
          const nextSpot = pickNextKeyboardSpot(metrics);
          cursor.x = nextSpot.x;
          cursor.y = nextSpot.y;
          cursor.normX = nextSpot.nx;
          cursor.normY = nextSpot.ny;
          cursor.initialized = true;
          cursor.visible = true;
          scene.setCursor(cursor.x, cursor.y, true);
        }
      }
    }
  });

  // Hide cursor highlight subtly when canvas loses focus.
  canvas.addEventListener('blur', () => {
    cursor.visible = false;
    scene.setCursor(cursor.x, cursor.y, false);
  });

  // Control buttons.
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      resetGarden();
    });
  }

  if (btnMute) {
    updateMuteButton();
    btnMute.addEventListener('click', () => {
      audio.toggle();
      updateMuteButton();
    });
  }

  if (btnShare) {
    btnShare.addEventListener('click', () => {
      handleShare();
    });
  }

  if (btnLetterShare) {
    btnLetterShare.addEventListener('click', () => {
      handleShare();
    });
  }

  if (btnCloseLetter) {
    btnCloseLetter.addEventListener('click', () => {
      closeLetterModal();
    });
  }

  // Modal backdrop click & focus trap + Escape handling.
  if (letterModal) {
    letterModal.addEventListener('click', (event) => {
      if (
        event.target === letterModal ||
        (event.target instanceof HTMLElement && event.target.classList.contains('letter-backdrop'))
      ) {
        closeLetterModal();
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (!isLetterOpen()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeLetterModal();
      return;
    }

    if (event.key === 'Tab' && letterModal) {
      const focusable = Array.from(
        letterModal.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el instanceof HTMLElement && el.offsetParent !== null);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !letterModal.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !letterModal.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // Live prefers-reduced-motion listener.
  const handleMotionChange = (event) => {
    reducedMotion = Boolean(event.matches);
  };
  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', handleMotionChange);
  } else if (typeof reducedMotionQuery.addListener === 'function') {
    reducedMotionQuery.addListener(handleMotionChange);
  }

  // Safe resize handling (debounced window resize + ResizeObserver).
  function performResize() {
    scene.resize();
    rescaleFlowers();
  }

  function scheduleResize() {
    if (resizeTimer) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      performResize();
    }, 60);
  }

  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', scheduleResize);
  if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
    window.visualViewport.addEventListener('resize', scheduleResize);
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      scheduleResize();
    });
    ro.observe(document.documentElement);
  }

  // Pause time delta cleanly across tab visibility changes.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      lastTime = 0;
    }
  });

  // Initial sizing and ambient flowers.
  scene.resize();
  ambientFlowers = computeAmbientFlowers();
  updateCounter();

  function tick(now) {
    if (!lastTime) {
      lastTime = now;
    }
    const dt = clamp((now - lastTime) / 1000, 0, 0.05);
    lastTime = now;
    elapsed += dt;

    // Smooth night transition.
    const nightDuration = reducedMotion ? NIGHT_DURATION_REDUCED : NIGHT_DURATION_NORMAL;
    if (nightMix < nightTarget) {
      nightMix = Math.min(nightTarget, nightMix + dt / nightDuration);
    } else if (nightMix > nightTarget) {
      nightMix = Math.max(nightTarget, nightMix - dt / nightDuration);
    }

    // Staggered finale choreography: let the 21st flower sprout and bloom first,
    // then transition to night and lift all 21 flowers in a symmetrical wave.
    if (isFinale) {
      finaleElapsed += dt;
      const bloomPause = reducedMotion ? FINALE_BLOOM_PAUSE_REDUCED : FINALE_BLOOM_PAUSE_NORMAL;
      if (finaleElapsed >= bloomPause) {
        if (!heartWaveStarted) {
          heartWaveStarted = true;
          heartActive = true;
          nightTarget = 1;
          scene.setHeartFormation(true);
          scene.setNightTarget(1);
        }

        const waveTime = finaleElapsed - bloomPause;
        const heartDuration = reducedMotion ? HEART_DURATION_REDUCED : HEART_DURATION_NORMAL;
        let minProgress = 1;
        for (const flower of plantedFlowers) {
          const delay = flower.heartDelay || 0;
          const p = clamp((waveTime - delay) / heartDuration, 0, 1);
          flower.heartProgress = p;
          if (p < minProgress) minProgress = p;
        }
        heartProgressGlobal = minProgress;
      }
    }

    for (const flower of ambientFlowers) {
      updateFlower(flower, dt, elapsed, reducedMotion);
    }
    for (const flower of plantedFlowers) {
      updateFlower(flower, dt, elapsed, reducedMotion);
    }

    scene.render({
      flowers: plantedFlowers,
      ambientFlowers,
      dt,
      elapsed,
      nightMix,
      reducedMotion,
      cursor: cursor.visible ? { x: cursor.x, y: cursor.y, visible: true } : { x: 0, y: 0, visible: false },
      heartActive,
    });

    window.requestAnimationFrame(tick);
  }

  window.requestAnimationFrame(tick);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGardenApp, { once: true });
} else {
  initGardenApp();
}
