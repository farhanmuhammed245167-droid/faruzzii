import { ColorAdjustments, MediaAsset, TimelineClip } from '../types/editor';
import { FILTER_PRESETS } from './presets';

export interface RenderResources {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
  assets: Map<string, MediaAsset>;
}

export interface RenderOptions {
  width: number;
  height: number;
  time: number;
  blurBackgroundFill: boolean;
  selectedClipId?: string | null;
  showShortsSafeZone?: boolean;
  isExport?: boolean;
}

let blurOffscreenCanvas: HTMLCanvasElement | null = null;
let chromaOffscreenCanvas: HTMLCanvasElement | null = null;
let fxOffscreenCanvas: HTMLCanvasElement | null = null;

export function buildCssFilter(
  adjustments: ColorAdjustments,
  filterId: TimelineClip['filter'],
  effectId: TimelineClip['effect']
): { filterStr: string; tintColor?: string; tintAlpha?: number } {
  const preset = FILTER_PRESETS.find((f) => f.id === filterId);
  const parts: string[] = [];

  const bright = Math.max(0.05, 1 + adjustments.brightness / 100 + adjustments.exposure / 135);
  const contrast = Math.max(0.05, 1 + adjustments.contrast / 100);
  const sat = Math.max(0, 1 + adjustments.saturation / 100);

  if (Math.abs(bright - 1) > 0.005) parts.push(`brightness(${bright.toFixed(3)})`);
  if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(3)})`);
  if (Math.abs(sat - 1) > 0.005) parts.push(`saturate(${sat.toFixed(3)})`);
  if (Math.abs(adjustments.hue) > 0.5) parts.push(`hue-rotate(${adjustments.hue}deg)`);

  const extraBlur = effectId === 'blur' ? 3.2 : 0;
  const totalBlur = Math.max(0, adjustments.blur + extraBlur);
  if (totalBlur > 0.1) parts.push(`blur(${totalBlur.toFixed(1)}px)`);

  if (preset && preset.cssFilter !== 'none') {
    parts.push(preset.cssFilter);
  }

  return {
    filterStr: parts.length > 0 ? parts.join(' ') : 'none',
    tintColor: preset?.tintColor,
    tintAlpha: preset?.tintAlpha,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 255,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 255,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function getChromaKeySource(
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  keyColor: string,
  similarity: number,
  isExport: boolean
): HTMLCanvasElement | HTMLVideoElement | HTMLImageElement {
  if (typeof document === 'undefined' || srcW <= 0 || srcH <= 0) return source;
  if (!chromaOffscreenCanvas) {
    chromaOffscreenCanvas = document.createElement('canvas');
  }
  const maxDim = isExport ? Math.max(srcW, srcH) : 480;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(2, Math.round(srcW * scale));
  const h = Math.max(2, Math.round(srcH * scale));

  if (chromaOffscreenCanvas.width !== w || chromaOffscreenCanvas.height !== h) {
    chromaOffscreenCanvas.width = w;
    chromaOffscreenCanvas.height = h;
  }
  const cCtx = chromaOffscreenCanvas.getContext('2d', { willReadFrequently: true });
  if (!cCtx) return source;

  cCtx.clearRect(0, 0, w, h);
  cCtx.drawImage(source, 0, 0, w, h);
  const imgData = cCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const [kr, kg, kb] = hexToRgb(keyColor || '#00ff00');
  const threshold = Math.max(15, similarity || 55);
  const feather = threshold * 0.4;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dist = Math.sqrt((r - kr) * (r - kr) + (g - kg) * (g - kg) + (b - kb) * (b - kb));
    if (dist < threshold) {
      data[i + 3] = 0;
    } else if (dist < threshold + feather) {
      const alphaMul = (dist - threshold) / feather;
      data[i + 3] = Math.round(data[i + 3] * alphaMul);
    }
  }

  cCtx.putImageData(imgData, 0, 0);
  return chromaOffscreenCanvas;
}

function drawFastBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  sourceEl: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  isExport: boolean
) {
  const aspectDiff = Math.abs(width / height - srcW / srcH);
  if (aspectDiff < 0.025) return;

  const coverScale = Math.max(width / srcW, height / srcH) * 1.12;
  const bw = srcW * coverScale;
  const bh = srcH * coverScale;
  const dx = (width - bw) / 2;
  const dy = (height - bh) / 2;

  if (isExport) {
    ctx.save();
    ctx.filter = 'blur(26px) brightness(0.45)';
    ctx.drawImage(sourceEl, dx, dy, bw, bh);
    ctx.filter = 'none';
    ctx.restore();
    return;
  }

  if (typeof document === 'undefined') return;
  if (!blurOffscreenCanvas) {
    blurOffscreenCanvas = document.createElement('canvas');
  }
  const smallW = 96;
  const smallH = Math.max(54, Math.round((96 * height) / width));
  if (blurOffscreenCanvas.width !== smallW || blurOffscreenCanvas.height !== smallH) {
    blurOffscreenCanvas.width = smallW;
    blurOffscreenCanvas.height = smallH;
  }
  const bCtx = blurOffscreenCanvas.getContext('2d');
  if (!bCtx) return;

  const sScale = smallW / width;
  bCtx.save();
  bCtx.clearRect(0, 0, smallW, smallH);
  bCtx.filter = 'blur(4px) brightness(0.45)';
  bCtx.drawImage(sourceEl, dx * sScale, dy * sScale, bw * sScale, bh * sScale);
  bCtx.filter = 'none';
  bCtx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(blurOffscreenCanvas, 0, 0, width, height);
  ctx.restore();
}

function computeClipAnimationTransform(
  clip: TimelineClip,
  localTime: number,
  width: number,
  height: number
): { alpha: number; offsetX: number; offsetY: number; scale: number; rotDeg: number } {
  const animDur = Math.min(clip.animDuration || 0.45, clip.duration * 0.45);
  const remaining = Math.max(0, clip.duration - localTime);

  let alpha = 1;
  let offsetX = 0;
  let offsetY = 0;
  let scale = 1;
  let rotDeg = 0;

  if (clip.animIn && clip.animIn !== 'none' && localTime < animDur && animDur > 0) {
    const p = Math.max(0, Math.min(1, localTime / animDur));
    const ease = 1 - Math.pow(1 - p, 3);
    switch (clip.animIn) {
      case 'fade_in':
        alpha *= ease;
        break;
      case 'zoom_in':
        scale *= 0.72 + 0.28 * ease;
        alpha *= p;
        break;
      case 'pop_bounce': {
        const overshoot = p < 0.7 ? (p / 0.7) * 1.1 : 1.1 - ((p - 0.7) / 0.3) * 0.1;
        scale *= Math.max(0.2, overshoot);
        alpha *= Math.min(1, p * 2.2);
        break;
      }
      case 'slide_up':
        offsetY += (1 - ease) * height * 0.25;
        alpha *= ease;
        break;
      case 'slide_left':
        offsetX += (1 - ease) * width * 0.3;
        alpha *= ease;
        break;
      case 'spin_in':
        rotDeg += (1 - ease) * -180;
        scale *= 0.4 + 0.6 * ease;
        alpha *= ease;
        break;
    }
  }

  if (clip.animOut && clip.animOut !== 'none' && remaining < animDur && animDur > 0) {
    const p = Math.max(0, Math.min(1, remaining / animDur));
    const ease = 1 - Math.pow(1 - p, 3);
    switch (clip.animOut) {
      case 'fade_out':
        alpha *= ease;
        break;
      case 'zoom_out':
        scale *= 0.7 + 0.3 * ease;
        alpha *= p;
        break;
      case 'slide_down':
        offsetY += (1 - ease) * height * 0.25;
        alpha *= ease;
        break;
    }
  }

  return { alpha, offsetX, offsetY, scale, rotDeg };
}

function drawMediaWithFit(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  canvasW: number,
  canvasH: number,
  clip: TimelineClip,
  isMainVideo: boolean,
  localProgress: number,
  time: number,
  extraTransform?: { offsetX: number; offsetY: number; scale: number; rotDeg: number }
) {
  if (srcW <= 0 || srcH <= 0) return;

  const intensity = (clip.effectIntensity ?? 75) / 100;
  let drawW: number;
  let drawH: number;

  // Dynamic CapCut motion effects
  let effectScale = 1;
  let effectX = 0;
  let effectY = 0;
  let effectRot = 0;

  if (clip.effect === 'zoom') {
    effectScale = 1 + localProgress * (0.22 * intensity);
  } else if (clip.effect === 'zoom_out') {
    effectScale = 1 + (1 - localProgress) * (0.22 * intensity);
  } else if (clip.effect === 'shake') {
    effectScale = 1 + 0.06 * intensity;
    effectX = Math.sin(time * 38) * canvasW * 0.014 * intensity;
    effectY = Math.cos(time * 43) * canvasH * 0.014 * intensity;
    effectRot = Math.sin(time * 27) * 1.8 * intensity;
  } else if (clip.effect === 'pulse') {
    const beat = Math.pow(Math.max(0, Math.sin(time * 6.5)), 4);
    effectScale = 1 + beat * 0.09 * intensity;
  } else if (clip.effect === 'swing') {
    effectScale = 1 + 0.08 * intensity;
    effectRot = Math.sin(time * 2.2) * 3.8 * intensity;
  } else if (clip.effect === 'fisheye') {
    effectScale = 1 + 0.14 * intensity;
  }

  if (isMainVideo) {
    const scaleContain = Math.min(canvasW / srcW, canvasH / srcH);
    const scaleCover = Math.max(canvasW / srcW, canvasH / srcH);
    const baseScale = clip.fitMode === 'cover' ? scaleCover : scaleContain;
    const finalScale =
      baseScale * clip.scale * effectScale * (extraTransform?.scale ?? 1);
    drawW = srcW * finalScale;
    drawH = srcH * finalScale;
  } else {
    const maxDim = Math.min(canvasW, canvasH) * 0.55;
    const baseScale = maxDim / Math.max(srcW, srcH);
    const finalScale = baseScale * clip.scale * effectScale * (extraTransform?.scale ?? 1);
    drawW = srcW * finalScale;
    drawH = srcH * finalScale;
  }

  const cx = clip.x * canvasW + effectX + (extraTransform?.offsetX ?? 0);
  const cy = clip.y * canvasH + effectY + (extraTransform?.offsetY ?? 0);

  ctx.save();
  ctx.translate(cx, cy);

  const totalRot = clip.rotation + effectRot + (extraTransform?.rotDeg ?? 0);
  if (totalRot !== 0) {
    ctx.rotate((totalRot * Math.PI) / 180);
  }

  if (clip.flipH || clip.flipV) {
    ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1);
  }

  if (clip.borderRadius > 0) {
    const r = Math.min(clip.borderRadius * (canvasW / 1280), Math.min(drawW, drawH) / 2);
    ctx.beginPath();
    ctx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, r);
    ctx.clip();
  }

  if (clip.effect === 'mirror_split' && isMainVideo) {
    // CapCut Dual Mirror Split: left half mirrored cleanly to right
    ctx.save();
    ctx.beginPath();
    ctx.rect(-drawW / 2, -drawH / 2, drawW / 2, drawH);
    ctx.clip();
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, -drawH / 2, drawW / 2, drawH);
    ctx.clip();
    ctx.scale(-1, 1);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  }

  ctx.restore();
}

function drawEffectsOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effect: TimelineClip['effect'],
  time: number,
  intensityPct: number,
  sourceEl?: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
) {
  if (effect === 'none') return;
  const k = Math.max(0.1, Math.min(1, (intensityPct ?? 75) / 100));

  if (effect === 'vignette' || effect === 'fisheye') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * (effect === 'fisheye' ? 0.34 : 0.28),
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(0.75 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effect === 'letterbox') {
    const barHeight = Math.round(height * (0.06 + 0.08 * k));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, barHeight);
    ctx.fillRect(0, height - barHeight, width, barHeight);
  } else if (effect === 'grain') {
    ctx.save();
    const seed = Math.floor(time * 24);
    const step = Math.max(4, Math.round(width / 160));
    const count = Math.round(520 * k);
    for (let i = 0; i < count; i++) {
      const rx = (((Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1) + 1) % 1;
      const ry = (((Math.sin(seed * 93.9898 + i * 19.133) * 24634.6345) % 1) + 1) % 1;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.11)';
      ctx.fillRect(rx * width, ry * height, step, step);
    }
    ctx.restore();
  } else if (effect === 'chromatic') {
    // RGB Split edge fringe
    ctx.save();
    const shift = Math.max(4, width * 0.012 * k);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.26 * k;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-shift, 0, shift * 2.2, height);
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(width - shift * 1.2, 0, shift * 2.2, height);
    if (sourceEl && typeof document !== 'undefined') {
      if (!fxOffscreenCanvas) fxOffscreenCanvas = document.createElement('canvas');
      const sw = Math.min(320, width);
      const sh = Math.round((sw * height) / width);
      if (fxOffscreenCanvas.width !== sw || fxOffscreenCanvas.height !== sh) {
        fxOffscreenCanvas.width = sw;
        fxOffscreenCanvas.height = sh;
      }
      const fCtx = fxOffscreenCanvas.getContext('2d');
      if (fCtx) {
        fCtx.clearRect(0, 0, sw, sh);
        fCtx.drawImage(ctx.canvas, 0, 0, sw, sh);
        ctx.globalAlpha = 0.28 * k;
        ctx.drawImage(fxOffscreenCanvas, -shift, 0, width, height);
        ctx.drawImage(fxOffscreenCanvas, shift, 0, width, height);
      }
    }
    ctx.restore();
  } else if (effect === 'glitch') {
    ctx.save();
    const seed = Math.floor(time * 18);
    const slices = Math.round(7 * k) + 2;
    for (let i = 0; i < slices; i++) {
      const rnd = (((Math.sin(seed * 31.7 + i * 17.3) * 19384.2) % 1) + 1) % 1;
      if (rnd < 0.32) continue;
      const y = (((Math.sin(seed * 11.3 + i * 71.1) * 8432.1) % 1) + 1) % 1 * height;
      const h = Math.max(4, (rnd * 0.055 + 0.008) * height);
      const offset = (rnd - 0.5) * width * 0.09 * k;
      ctx.drawImage(ctx.canvas, 0, y, width, h, offset, y, width, h);
      ctx.fillStyle = i % 2 === 0 ? `rgba(34,211,238,${0.18 * k})` : `rgba(236,72,153,${0.18 * k})`;
      ctx.fillRect(0, y, width, Math.max(2, h * 0.3));
    }
    ctx.restore();
  } else if (effect === 'vhs') {
    ctx.save();
    // CRT scanlines
    ctx.fillStyle = `rgba(0,0,0,${(0.22 * k).toFixed(2)})`;
    const step = Math.max(3, Math.round(height / 140));
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, step);
    }
    // Moving VHS tracking noise bar
    const barY = ((time * 0.22) % 1) * height;
    ctx.fillStyle = `rgba(255,255,255,${(0.14 * k).toFixed(2)})`;
    ctx.fillRect(0, barY, width, Math.max(4, height * 0.015));
    // Warm camcorder tint + PLAY timestamp
    ctx.fillStyle = `rgba(245,158,11,${(0.06 * k).toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = `rgba(255,255,255,${(0.75 * k).toFixed(2)})`;
    ctx.font = `600 ${Math.max(12, Math.round(height * 0.032))}px "JetBrains Mono", monospace`;
    ctx.fillText('PLAY ▶', width * 0.05, height * 0.08);
    ctx.restore();
  } else if (effect === 'flash') {
    const wave = Math.pow(Math.max(0, Math.sin(time * 14)), 6);
    if (wave > 0.05) {
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${(wave * 0.65 * k).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  } else if (effect === 'halo_blur') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.15,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, `rgba(255,255,255,${(0.06 * k).toFixed(2)})`);
    grad.addColorStop(1, `rgba(196,181,253,${(0.32 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effect === 'neon_edge') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `rgba(139,92,246,${(0.35 * k).toFixed(2)})`);
    grad.addColorStop(0.5, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(6,182,212,${(0.35 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = `rgba(167,139,250,${(0.55 * k).toFixed(2)})`;
    ctx.lineWidth = Math.max(4, width * 0.012);
    ctx.strokeRect(0, 0, width, height);
    ctx.restore();
  } else if (effect === 'film_burn') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const lx = width * (0.2 + 0.6 * ((Math.sin(time * 0.9) + 1) / 2));
    const ly = height * (0.25 + 0.5 * ((Math.cos(time * 0.7) + 1) / 2));
    const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, Math.max(width, height) * 0.55);
    g.addColorStop(0, `rgba(251,146,60,${(0.65 * k).toFixed(2)})`);
    g.addColorStop(0.45, `rgba(244,63,94,${(0.28 * k).toFixed(2)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function drawTextClip(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  width: number,
  height: number,
  time: number,
  isSelected: boolean,
  isExport: boolean
) {
  const rawText = clip.text || '';
  if (!rawText.trim()) return;

  const localTime = Math.max(0, time - clip.startTime);
  const remaining = Math.max(0, clip.startTime + clip.duration - time);
  const animDur = Math.min(0.45, clip.duration * 0.35);

  let alpha = clip.opacity;
  let scaleAnim = 1;
  let offsetY = 0;
  let displayText = rawText;

  switch (clip.animation) {
    case 'fade': {
      const inA = animDur > 0 ? Math.min(1, localTime / animDur) : 1;
      const outA = animDur > 0 ? Math.min(1, remaining / animDur) : 1;
      alpha *= Math.min(inA, outA);
      break;
    }
    case 'pop': {
      if (localTime < animDur && animDur > 0) {
        const p = localTime / animDur;
        scaleAnim = 0.65 + 0.35 * (1 - Math.pow(1 - p, 3));
        alpha *= Math.min(1, p * 2.2);
      }
      break;
    }
    case 'bounce_glow': {
      const pulse = 1 + Math.sin(time * 6) * 0.035;
      scaleAnim = localTime < animDur && animDur > 0 ? 0.7 + 0.3 * (localTime / animDur) : pulse;
      break;
    }
    case 'slide_up': {
      if (localTime < animDur && animDur > 0) {
        const p = 1 - Math.pow(1 - localTime / animDur, 3);
        offsetY = (1 - p) * (height * 0.06);
        alpha *= p;
      }
      break;
    }
    case 'typewriter': {
      const typeDur = Math.min(1.6, clip.duration * 0.7);
      const ratio = typeDur > 0 ? Math.min(1, localTime / typeDur) : 1;
      const count = Math.max(1, Math.ceil(rawText.length * ratio));
      displayText = rawText.slice(0, count);
      break;
    }
    default:
      break;
  }

  const lines = displayText.split('\n');
  const scaleFactor = Math.min(width, height) / 720;
  const fontSize = Math.max(14, Math.round((clip.fontSize || 48) * scaleFactor * clip.scale));
  const fontWeight = clip.fontWeight || '700';
  const fontStyle = clip.italic ? 'italic ' : '';
  const fontFamily = clip.fontFamily || 'Plus Jakarta Sans';

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = `${fontStyle}${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
  ctx.textBaseline = 'middle';

  const lineHeight = fontSize * 1.24;
  const maxWidth = Math.max(...lines.map((line) => ctx.measureText(line).width), 40);
  const totalTextHeight = lines.length * lineHeight;
  const padX = fontSize * 0.45;
  const padY = fontSize * 0.25;
  const boxW = maxWidth + padX * 2;
  const boxH = totalTextHeight + padY * 2;

  const cx = clip.x * width;
  const cy = clip.y * height + offsetY;

  ctx.translate(cx, cy);
  if (clip.rotation !== 0) {
    ctx.rotate((clip.rotation * Math.PI) / 180);
  }
  ctx.scale(scaleAnim, scaleAnim);

  const bgOpacity = clip.backgroundOpacity ?? 0;
  if (bgOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha *= bgOpacity;
    ctx.fillStyle = clip.backgroundColor || '#000000';
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.max(6, fontSize * 0.22));
    ctx.fill();
    ctx.restore();
  }

  if (clip.glowBlur && clip.glowBlur > 0) {
    ctx.shadowColor = clip.glowColor || clip.color || '#a855f7';
    ctx.shadowBlur = clip.glowBlur * scaleFactor;
    ctx.shadowOffsetY = 0;
  } else if (clip.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = Math.max(4, fontSize * 0.16);
    ctx.shadowOffsetY = Math.max(2, fontSize * 0.05);
  }

  const align = clip.align || 'center';
  ctx.textAlign = align;
  const textX = align === 'left' ? -maxWidth / 2 : align === 'right' ? maxWidth / 2 : 0;

  // Karaoke word-highlight mode draws individual words with active word accent
  if (clip.animation === 'karaoke' && lines.length === 1) {
    const words = lines[0].split(/\s+/).filter(Boolean);
    const activeWordIdx = Math.min(
      words.length - 1,
      Math.floor((localTime / Math.max(0.2, clip.duration)) * words.length)
    );
    const totalLineW = ctx.measureText(lines[0]).width;
    let cursorX = align === 'left' ? -maxWidth / 2 : align === 'right' ? maxWidth / 2 - totalLineW : -totalLineW / 2;
    ctx.textAlign = 'left';
    const spaceW = ctx.measureText(' ').width;
    words.forEach((word, wIdx) => {
      const wWidth = ctx.measureText(word).width;
      const isHighlighted = wIdx === activeWordIdx;
      if (isHighlighted) {
        ctx.save();
        ctx.fillStyle = '#7C3AED';
        ctx.beginPath();
        ctx.roundRect(cursorX - 6, -lineHeight * 0.44, wWidth + 12, lineHeight * 0.88, 6);
        ctx.fill();
        ctx.restore();
      }
      if (clip.strokeWidth && clip.strokeWidth > 0) {
        ctx.strokeStyle = clip.strokeColor || '#000000';
        ctx.lineWidth = Math.max(2, clip.strokeWidth * scaleFactor);
        ctx.lineJoin = 'round';
        ctx.strokeText(word, cursorX, 0);
      }
      ctx.fillStyle = isHighlighted ? '#FFFFFF' : clip.color || '#FDE047';
      ctx.fillText(word, cursorX, 0);
      cursorX += wWidth + spaceW;
    });
  } else {
    lines.forEach((line, idx) => {
      const yPos = -totalTextHeight / 2 + lineHeight * (idx + 0.5);
      if (clip.strokeWidth && clip.strokeWidth > 0) {
        ctx.strokeStyle = clip.strokeColor || '#000000';
        ctx.lineWidth = Math.max(2, clip.strokeWidth * scaleFactor);
        ctx.lineJoin = 'round';
        ctx.strokeText(line, textX, yPos);
      }
      ctx.fillStyle = clip.color || '#ffffff';
      ctx.fillText(line, textX, yPos);
    });
  }

  if (isSelected && !isExport) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#8B5CF6';
    ctx.lineWidth = Math.max(2, width * 0.0025);
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-boxW / 2 - 6, -boxH / 2 - 6, boxW + 12, boxH + 12);
    ctx.setLineDash([]);
  }

  ctx.restore();
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  clips: TimelineClip[],
  resources: RenderResources,
  options: RenderOptions
): void {
  const { width, height, time, blurBackgroundFill, selectedClipId, showShortsSafeZone, isExport } =
    options;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, width, height);

  // 1. Render active video track clips
  const activeVideoClips = clips
    .filter((c) => c.trackId === 'video' && time >= c.startTime && time < c.startTime + c.duration)
    .sort((a, b) => a.startTime - b.startTime);

  for (const clip of activeVideoClips) {
    const videoEl = clip.mediaId ? resources.videos.get(clip.mediaId) : undefined;
    const asset = clip.mediaId ? resources.assets.get(clip.mediaId) : undefined;
    const imgEl = clip.mediaId ? resources.images.get(clip.mediaId) : undefined;

    const rawSource = videoEl || imgEl;
    if (!rawSource) continue;

    const srcW = videoEl ? videoEl.videoWidth : (imgEl?.naturalWidth || asset?.width || 1280);
    const srcH = videoEl ? videoEl.videoHeight : (imgEl?.naturalHeight || asset?.height || 720);
    if (srcW === 0 || srcH === 0) continue;

    const sourceEl =
      clip.chromaKeyEnabled
        ? getChromaKeySource(
            rawSource,
            srcW,
            srcH,
            clip.chromaKeyColor || '#00ff00',
            clip.chromaKeySimilarity ?? 55,
            Boolean(isExport)
          )
        : rawSource;

    const localTime = time - clip.startTime;
    const localProgress = clip.duration > 0 ? localTime / clip.duration : 0;

    if (blurBackgroundFill && clip.fitMode === 'contain' && !clip.chromaKeyEnabled) {
      drawFastBlurredBackdrop(ctx, rawSource, srcW, srcH, width, height, Boolean(isExport));
    }

    // Transition calculations
    const transDur = Math.min(clip.transitionDuration || 0.5, clip.duration * 0.45);
    let transAlpha = 1;
    let transOffsetX = 0;
    let transOffsetY = 0;
    let transScale = 1;
    let transRot = 0;
    let flashOverlay = 0;

    if (clip.transitionIn !== 'none' && localTime < transDur && transDur > 0) {
      const p = Math.max(0, Math.min(1, localTime / transDur));
      const ease = 1 - Math.pow(1 - p, 2.5);
      if (clip.transitionIn === 'crossfade' || clip.transitionIn === 'dip_black') {
        transAlpha = ease;
      } else if (clip.transitionIn === 'flash_white') {
        flashOverlay = Math.max(0, 1 - p * 1.4);
      } else if (clip.transitionIn === 'slide_left') {
        transOffsetX = (1 - ease) * width;
      } else if (clip.transitionIn === 'slide_right') {
        transOffsetX = -(1 - ease) * width;
      } else if (clip.transitionIn === 'slide_up') {
        transOffsetY = (1 - ease) * height;
      } else if (clip.transitionIn === 'zoom_in') {
        transScale = 1.35 - 0.35 * ease;
        transAlpha = p;
      } else if (clip.transitionIn === 'zoom_out') {
        transScale = 0.65 + 0.35 * ease;
        transAlpha = p;
      } else if (clip.transitionIn === 'spin_blur') {
        transRot = (1 - ease) * 180;
        transScale = 0.5 + 0.5 * ease;
        transAlpha = p;
      }
    }

    const anim = computeClipAnimationTransform(clip, localTime, width, height);
    const { filterStr, tintColor } = buildCssFilter(clip.adjustments, clip.filter, clip.effect);

    ctx.save();
    ctx.globalCompositeOperation = clip.blendMode || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, clip.opacity * transAlpha * anim.alpha));

    if (filterStr !== 'none') ctx.filter = filterStr;
    drawMediaWithFit(ctx, sourceEl, srcW, srcH, width, height, clip, true, localProgress, time, {
      offsetX: transOffsetX + anim.offsetX,
      offsetY: transOffsetY + anim.offsetY,
      scale: transScale * anim.scale,
      rotDeg: transRot + anim.rotDeg,
    });
    if (filterStr !== 'none') ctx.filter = 'none';

    if (tintColor) {
      ctx.fillStyle = tintColor;
      ctx.fillRect(0, 0, width, height);
    }

    drawEffectsOverlay(
      ctx,
      width,
      height,
      clip.effect,
      time,
      clip.effectIntensity ?? 75,
      sourceEl
    );

    if (flashOverlay > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${flashOverlay.toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  // 2. Render active image/PiP overlay clips
  const activeOverlays = clips.filter(
    (c) => c.trackId === 'overlay' && time >= c.startTime && time < c.startTime + c.duration
  );

  for (const clip of activeOverlays) {
    const imgEl = clip.mediaId ? resources.images.get(clip.mediaId) : undefined;
    const videoEl = clip.mediaId ? resources.videos.get(clip.mediaId) : undefined;
    const rawSource = imgEl || videoEl;
    if (!rawSource) continue;

    const srcW = videoEl ? videoEl.videoWidth : imgEl!.naturalWidth;
    const srcH = videoEl ? videoEl.videoHeight : imgEl!.naturalHeight;
    if (srcW === 0 || srcH === 0) continue;

    const sourceEl =
      clip.chromaKeyEnabled
        ? getChromaKeySource(
            rawSource,
            srcW,
            srcH,
            clip.chromaKeyColor || '#00ff00',
            clip.chromaKeySimilarity ?? 55,
            Boolean(isExport)
          )
        : rawSource;

    const localTime = time - clip.startTime;
    const localProgress = clip.duration > 0 ? localTime / clip.duration : 0;
    const anim = computeClipAnimationTransform(clip, localTime, width, height);
    const { filterStr } = buildCssFilter(clip.adjustments, clip.filter, clip.effect);

    ctx.save();
    ctx.globalCompositeOperation = clip.blendMode || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, clip.opacity * anim.alpha));
    if (filterStr !== 'none') ctx.filter = filterStr;
    drawMediaWithFit(ctx, sourceEl, srcW, srcH, width, height, clip, false, localProgress, time, anim);
    if (filterStr !== 'none') ctx.filter = 'none';
    ctx.restore();

    if (selectedClipId === clip.id && !isExport) {
      const maxDim = Math.min(width, height) * 0.55;
      const baseScale = maxDim / Math.max(srcW, srcH);
      const drawW = srcW * baseScale * clip.scale;
      const drawH = srcH * baseScale * clip.scale;
      ctx.save();
      ctx.translate(clip.x * width, clip.y * height);
      ctx.rotate((clip.rotation * Math.PI) / 180);
      ctx.strokeStyle = '#3B82F6';
      ctx.lineWidth = Math.max(2, width * 0.0025);
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(-drawW / 2 - 4, -drawH / 2 - 4, drawW + 8, drawH + 8);
      ctx.restore();
    }
  }

  // 3. Render active text & caption clips
  const activeTexts = clips.filter(
    (c) => c.trackId === 'text' && time >= c.startTime && time < c.startTime + c.duration
  );
  for (const clip of activeTexts) {
    drawTextClip(ctx, clip, width, height, time, selectedClipId === clip.id, Boolean(isExport));
  }

  // 4. Optional YouTube Shorts 9:16 Safe Zone guide (Preview only)
  if (showShortsSafeZone && !isExport) {
    ctx.save();
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    const left = width * 0.06;
    const right = width * 0.82;
    const top = height * 0.12;
    const bottom = height * 0.74;
    ctx.strokeRect(left, top, right - left, bottom - top);

    ctx.fillStyle = 'rgba(139, 92, 246, 0.85)';
    ctx.font = `600 ${Math.max(12, Math.round(width * 0.024))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Shorts Safe Area', left + 10, top + 24);
    ctx.restore();
  }
}
