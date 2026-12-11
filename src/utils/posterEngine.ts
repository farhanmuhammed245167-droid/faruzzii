import {
  PosterExportFormat,
  PosterLayer,
  PosterProject,
  StickerIconId,
} from '../types/poster';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export async function removeImageBackground(
  imageUrl: string,
  options: {
    mode: 'auto' | 'color';
    targetHex?: string;
    tolerance?: number; // 10..130
    feather?: number; // 5..40
  }
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load image for background removal.'));
    el.src = imageUrl;
  });

  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Determine target backdrop color(s)
  let targets: Array<{ r: number; g: number; b: number }> = [];
  if (options.mode === 'color' && options.targetHex) {
    targets = [hexToRgb(options.targetHex)];
  } else {
    // Sample corners and border midpoints for smart automatic backdrop removal
    const sampleCoords = [
      [2, 2],
      [w - 3, 2],
      [2, h - 3],
      [w - 3, h - 3],
      [Math.floor(w / 2), 2],
      [Math.floor(w / 2), h - 3],
      [2, Math.floor(h / 2)],
      [w - 3, Math.floor(h / 2)],
    ];
    for (const [sx, sy] of sampleCoords) {
      const idx = (Math.max(0, sy) * w + Math.max(0, sx)) * 4;
      if (data[idx + 3] > 20) {
        const candidate = { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
        const alreadyClose = targets.some(
          (t) =>
            Math.hypot(t.r - candidate.r, t.g - candidate.g, t.b - candidate.b) < 28
        );
        if (!alreadyClose) targets.push(candidate);
      }
    }
    if (targets.length === 0) targets = [{ r: 255, g: 255, b: 255 }];
  }

  const tol = options.tolerance ?? 48;
  const feather = options.feather ?? 18;
  const maxDist = tol + feather;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const origA = data[i + 3];
    if (origA === 0) continue;

    let minDist = Infinity;
    for (const t of targets) {
      const d = Math.sqrt(
        (r - t.r) * (r - t.r) * 0.3 +
          (g - t.g) * (g - t.g) * 0.59 +
          (b - t.b) * (b - t.b) * 0.11
      ) * 1.65;
      if (d < minDist) minDist = d;
    }

    if (minDist <= tol) {
      data[i + 3] = 0;
    } else if (minDist < maxDist) {
      const ratio = (minDist - tol) / Math.max(1, feather);
      data[i + 3] = Math.round(origA * ratio * ratio);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
}

function drawStickerVector(
  ctx: CanvasRenderingContext2D,
  id: StickerIconId,
  w: number,
  h: number,
  color: string
) {
  const s = Math.min(w, h) * 0.42;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (id) {
    case 'trophy': {
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, -s * 0.75);
      ctx.lineTo(s * 0.55, -s * 0.75);
      ctx.quadraticCurveTo(s * 0.52, s * 0.1, 0, s * 0.25);
      ctx.quadraticCurveTo(-s * 0.52, s * 0.1, -s * 0.55, -s * 0.75);
      ctx.fill();
      ctx.fillRect(-s * 0.12, s * 0.2, s * 0.24, s * 0.35);
      ctx.beginPath();
      ctx.roundRect(-s * 0.42, s * 0.52, s * 0.84, s * 0.22, s * 0.08);
      ctx.fill();
      ctx.lineWidth = s * 0.11;
      ctx.beginPath();
      ctx.arc(-s * 0.58, -s * 0.42, s * 0.24, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.58, -s * 0.42, s * 0.24, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      break;
    }
    case 'football': {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090D';
      ctx.strokeStyle = '#09090D';
      ctx.lineWidth = s * 0.06;
      drawStarPath(ctx, 0, 0, 5, s * 0.34, s * 0.27);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * s * 0.3, Math.sin(ang) * s * 0.3);
        ctx.lineTo(Math.cos(ang) * s * 0.78, Math.sin(ang) * s * 0.78);
        ctx.stroke();
      }
      break;
    }
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, s * 0.45);
      ctx.lineTo(-s * 0.85, -s * 0.35);
      ctx.lineTo(-s * 0.38, s * 0.05);
      ctx.lineTo(0, -s * 0.65);
      ctx.lineTo(s * 0.38, s * 0.05);
      ctx.lineTo(s * 0.85, -s * 0.35);
      ctx.lineTo(s * 0.8, s * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-s * 0.8, s * 0.54, s * 1.6, s * 0.2, s * 0.08);
      ctx.fill();
      break;
    }
    case 'flame': {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.9);
      ctx.bezierCurveTo(s * 0.65, -s * 0.35, s * 0.85, s * 0.35, 0, s * 0.88);
      ctx.bezierCurveTo(-s * 0.85, s * 0.35, -s * 0.65, -s * 0.25, -s * 0.15, -s * 0.5);
      ctx.quadraticCurveTo(-s * 0.18, -s * 0.8, 0, -s * 0.9);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.35, s * 0.26, s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bolt': {
      ctx.beginPath();
      ctx.moveTo(s * 0.18, -s * 0.92);
      ctx.lineTo(-s * 0.55, s * 0.08);
      ctx.lineTo(-s * 0.05, s * 0.08);
      ctx.lineTo(-s * 0.22, s * 0.92);
      ctx.lineTo(s * 0.55, -s * 0.08);
      ctx.lineTo(s * 0.05, -s * 0.08);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'gamepad': {
      ctx.beginPath();
      ctx.roundRect(-s * 0.85, -s * 0.45, s * 1.7, s * 0.9, s * 0.45);
      ctx.fill();
      ctx.fillStyle = '#09090D';
      ctx.fillRect(-s * 0.48, -s * 0.08, s * 0.34, s * 0.12);
      ctx.fillRect(-s * 0.37, -s * 0.19, s * 0.12, s * 0.34);
      ctx.beginPath();
      ctx.arc(s * 0.35, -s * 0.1, s * 0.09, 0, Math.PI * 2);
      ctx.arc(s * 0.55, s * 0.06, s * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'play': {
      ctx.beginPath();
      ctx.roundRect(-s * 0.9, -s * 0.62, s * 1.8, s * 1.24, s * 0.28);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-s * 0.22, -s * 0.32);
      ctx.lineTo(s * 0.38, 0);
      ctx.lineTo(-s * 0.22, s * 0.32);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'camera': {
      ctx.beginPath();
      ctx.roundRect(-s * 0.85, -s * 0.5, s * 1.7, s * 1.15, s * 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-s * 0.35, -s * 0.72, s * 0.7, s * 0.28, s * 0.1);
      ctx.fill();
      ctx.fillStyle = '#09090D';
      ctx.beginPath();
      ctx.arc(0, s * 0.08, s * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.arc(0, s * 0.08, s * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'headphones': {
      ctx.lineWidth = s * 0.16;
      ctx.beginPath();
      ctx.arc(0, s * 0.08, s * 0.68, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-s * 0.84, s * 0.05, s * 0.32, s * 0.65, s * 0.14);
      ctx.roundRect(s * 0.52, s * 0.05, s * 0.32, s * 0.65, s * 0.14);
      ctx.fill();
      break;
    }
    case 'ticket': {
      ctx.beginPath();
      ctx.roundRect(-s * 0.88, -s * 0.48, s * 1.76, s * 0.96, s * 0.16);
      ctx.fill();
      ctx.fillStyle = '#09090D';
      ctx.beginPath();
      ctx.arc(-s * 0.88, 0, s * 0.2, 0, Math.PI * 2);
      ctx.arc(s * 0.88, 0, s * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090D';
      ctx.lineWidth = s * 0.08;
      ctx.setLineDash([s * 0.12, s * 0.12]);
      ctx.beginPath();
      ctx.moveTo(s * 0.25, -s * 0.38);
      ctx.lineTo(s * 0.25, s * 0.38);
      ctx.stroke();
      break;
    }
    case 'starburst': {
      drawStarPath(ctx, 0, 0, 12, s * 0.9, s * 0.65);
      ctx.fill();
      break;
    }
    case 'verified': {
      drawStarPath(ctx, 0, 0, 8, s * 0.85, s * 0.68);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = s * 0.16;
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, s * 0.02);
      ctx.lineTo(-s * 0.06, s * 0.26);
      ctx.lineTo(s * 0.34, -s * 0.22);
      ctx.stroke();
      break;
    }
    case 'confetti': {
      drawStarPath(ctx, 0, 0, 5, s * 0.78, s * 0.36);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-s * 0.65, -s * 0.6, s * 0.14, 0, Math.PI * 2);
      ctx.arc(s * 0.68, -s * 0.5, s * 0.11, 0, Math.PI * 2);
      ctx.arc(s * 0.62, s * 0.62, s * 0.13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.72);
      ctx.bezierCurveTo(-s * 0.95, s * 0.18, -s * 0.95, -s * 0.62, -s * 0.42, -s * 0.68);
      ctx.bezierCurveTo(-s * 0.12, -s * 0.7, 0, -s * 0.42, 0, -s * 0.34);
      ctx.bezierCurveTo(0, -s * 0.42, s * 0.12, -s * 0.7, s * 0.42, -s * 0.68);
      ctx.bezierCurveTo(s * 0.95, -s * 0.62, s * 0.95, s * 0.18, 0, s * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'instagram': {
      ctx.lineWidth = s * 0.14;
      ctx.beginPath();
      ctx.roundRect(-s * 0.72, -s * 0.72, s * 1.44, s * 1.44, s * 0.38);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.43, -s * 0.43, s * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'location': {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.88);
      ctx.bezierCurveTo(-s * 0.72, s * 0.18, -s * 0.68, -s * 0.85, 0, -s * 0.85);
      ctx.bezierCurveTo(s * 0.68, -s * 0.85, s * 0.72, s * 0.18, 0, s * 0.88);
      ctx.fill();
      ctx.fillStyle = '#09090D';
      ctx.beginPath();
      ctx.arc(0, -s * 0.2, s * 0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'calendar': {
      ctx.lineWidth = s * 0.12;
      ctx.beginPath();
      ctx.roundRect(-s * 0.74, -s * 0.56, s * 1.48, s * 1.3, s * 0.2);
      ctx.stroke();
      ctx.fillRect(-s * 0.74, -s * 0.56, s * 1.48, s * 0.42);
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, -s * 0.82);
      ctx.lineTo(-s * 0.36, -s * 0.42);
      ctx.moveTo(s * 0.36, -s * 0.82);
      ctx.lineTo(s * 0.36, -s * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.3, s * 0.22, s * 0.09, 0, Math.PI * 2);
      ctx.arc(0, s * 0.22, s * 0.09, 0, Math.PI * 2);
      ctx.arc(s * 0.3, s * 0.22, s * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'music_note': {
      ctx.lineWidth = s * 0.14;
      ctx.beginPath();
      ctx.moveTo(-s * 0.22, s * 0.42);
      ctx.lineTo(-s * 0.22, -s * 0.58);
      ctx.lineTo(s * 0.52, -s * 0.76);
      ctx.lineTo(s * 0.52, s * 0.24);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-s * 0.38, s * 0.45, s * 0.24, s * 0.18, -0.35, 0, Math.PI * 2);
      ctx.ellipse(s * 0.36, s * 0.27, s * 0.24, s * 0.18, -0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'megaphone': {
      ctx.beginPath();
      ctx.moveTo(-s * 0.65, -s * 0.18);
      ctx.lineTo(s * 0.45, -s * 0.65);
      ctx.lineTo(s * 0.45, s * 0.5);
      ctx.lineTo(-s * 0.65, s * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-s * 0.45, s * 0.08, s * 0.24, s * 0.56);
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      ctx.arc(s * 0.52, -s * 0.08, s * 0.35, -0.65, 0.65);
      ctx.stroke();
      break;
    }
    case 'quote_marks': {
      ctx.beginPath();
      ctx.arc(-s * 0.38, -s * 0.12, s * 0.26, 0, Math.PI * 2);
      ctx.arc(s * 0.34, -s * 0.12, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = s * 0.18;
      ctx.beginPath();
      ctx.arc(-s * 0.42, 0, s * 0.32, 0, Math.PI * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.3, 0, s * 0.32, 0, Math.PI * 0.65);
      ctx.stroke();
      break;
    }
    case 'arrow_curved': {
      ctx.lineWidth = s * 0.15;
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, -s * 0.45);
      ctx.quadraticCurveTo(s * 0.05, -s * 0.72, s * 0.52, s * 0.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.16, s * 0.35);
      ctx.lineTo(s * 0.56, s * 0.54);
      ctx.lineTo(s * 0.68, s * 0.1);
      ctx.stroke();
      break;
    }
    case 'rating_stars': {
      for (let i = -2; i <= 2; i++) {
        drawStarPath(ctx, i * s * 0.36, 0, 5, s * 0.16, s * 0.075);
        ctx.fill();
      }
      break;
    }
    case 'sun_rays': {
      ctx.beginPath();
      ctx.arc(0, s * 0.25, s * 0.38, Math.PI, 0);
      ctx.fill();
      ctx.lineWidth = s * 0.1;
      for (let i = 0; i <= 6; i++) {
        const ang = Math.PI + (i * Math.PI) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * s * 0.52, s * 0.25 + Math.sin(ang) * s * 0.52);
        ctx.lineTo(Math.cos(ang) * s * 0.85, s * 0.25 + Math.sin(ang) * s * 0.85);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-s * 0.82, s * 0.28);
      ctx.lineTo(s * 0.82, s * 0.28);
      ctx.stroke();
      break;
    }
    case 'globe': {
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.34, s * 0.74, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.74, 0);
      ctx.lineTo(s * 0.74, 0);
      ctx.stroke();
      break;
    }
    case 'qr_badge': {
      ctx.lineWidth = s * 0.1;
      ctx.strokeRect(-s * 0.7, -s * 0.7, s * 0.52, s * 0.52);
      ctx.fillRect(-s * 0.54, -s * 0.54, s * 0.2, s * 0.2);
      ctx.strokeRect(s * 0.18, -s * 0.7, s * 0.52, s * 0.52);
      ctx.fillRect(s * 0.34, -s * 0.54, s * 0.2, s * 0.2);
      ctx.strokeRect(-s * 0.7, s * 0.18, s * 0.52, s * 0.52);
      ctx.fillRect(-s * 0.54, s * 0.34, s * 0.2, s * 0.2);
      ctx.fillRect(s * 0.18, s * 0.18, s * 0.2, s * 0.2);
      ctx.fillRect(s * 0.5, s * 0.18, s * 0.2, s * 0.52);
      ctx.fillRect(s * 0.18, s * 0.5, s * 0.24, s * 0.2);
      break;
    }
    case 'sparkles':
    default: {
      drawStarPath(ctx, -s * 0.12, 0, 4, s * 0.75, s * 0.22);
      ctx.fill();
      drawStarPath(ctx, s * 0.55, -s * 0.48, 4, s * 0.34, s * 0.1);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

export function renderPosterToCanvas(
  ctx: CanvasRenderingContext2D,
  project: PosterProject,
  imageCache: Map<string, HTMLImageElement>,
  options: {
    selectedLayerId?: string | null;
    isExport?: boolean;
    snapGuides?: { xCenter: boolean; yCenter: boolean };
  } = {}
): void {
  const { width, height, background, layers } = project;
  const { selectedLayerId, isExport, snapGuides } = options;

  ctx.clearRect(0, 0, width, height);

  // 1. Background
  if (background.mode === 'transparent') {
    if (!isExport) {
      // Draw subtle dark checkerboard in preview only
      const cell = 32;
      for (let y = 0; y < height; y += cell) {
        for (let x = 0; x < width; x += cell) {
          ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? '#14161f' : '#0c0d13';
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
  } else if (background.mode === 'solid') {
    ctx.fillStyle = background.solidColor || '#09090D';
    ctx.fillRect(0, 0, width, height);
  } else if (background.mode === 'gradient') {
    let grad: CanvasGradient;
    if (background.gradientType === 'radial') {
      grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.05,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.75
      );
    } else {
      const rad = ((background.gradientAngle - 90) * Math.PI) / 180;
      const dx = Math.cos(rad) * width * 0.6;
      const dy = Math.sin(rad) * height * 0.6;
      grad = ctx.createLinearGradient(
        width / 2 - dx,
        height / 2 - dy,
        width / 2 + dx,
        height / 2 + dy
      );
    }
    grad.addColorStop(0, background.gradientFrom);
    grad.addColorStop(1, background.gradientTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (background.mode === 'image') {
    ctx.fillStyle = background.solidColor || '#09090D';
    ctx.fillRect(0, 0, width, height);
    const bgImg = background.imageUrl ? imageCache.get(background.imageUrl) : undefined;
    if (bgImg && bgImg.naturalWidth > 0) {
      const scale = Math.max(width / bgImg.naturalWidth, height / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      ctx.save();
      const filters: string[] = [];
      if (background.imageBlur > 0) filters.push(`blur(${background.imageBlur}px)`);
      if (background.imageBrightness !== 100) {
        filters.push(`brightness(${background.imageBrightness}%)`);
      }
      ctx.filter = filters.length ? filters.join(' ') : 'none';
      ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
      ctx.filter = 'none';
      ctx.restore();
    }
    if (background.overlayOpacity > 0) {
      ctx.save();
      ctx.globalAlpha = background.overlayOpacity;
      ctx.fillStyle = background.overlayColor || '#000000';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // 2. Layers
  for (const layer of layers) {
    if (!layer.visible) continue;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    ctx.translate(layer.x, layer.y);
    if (layer.rotation !== 0) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }

    // Apply Shadow or Glow
    if (layer.glow.enabled) {
      ctx.shadowColor = layer.glow.color;
      ctx.shadowBlur = layer.glow.blur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else if (layer.shadow.enabled) {
      ctx.shadowColor = layer.shadow.color;
      ctx.shadowBlur = layer.shadow.blur;
      ctx.shadowOffsetX = layer.shadow.offsetX;
      ctx.shadowOffsetY = layer.shadow.offsetY;
    }

    if (layer.type === 'shape') {
      const hw = layer.width / 2;
      const hh = layer.height / 2;

      if (layer.useGradientFill && layer.gradientFrom && layer.gradientTo) {
        const g = ctx.createLinearGradient(-hw, -hh, hw, hh);
        g.addColorStop(0, layer.gradientFrom);
        g.addColorStop(1, layer.gradientTo);
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = layer.fillColor || '#8B5CF6';
      }

      if (layer.shapeKind === 'frame_corner') {
        const cornerLen = Math.min(hw, hh) * 0.45;
        ctx.strokeStyle = layer.fillColor || '#FFFFFF';
        ctx.lineWidth = Math.max(6, layer.border.width || Math.min(hw, hh) * 0.08);
        ctx.lineCap = 'square';
        ctx.beginPath();
        // Top-left
        ctx.moveTo(-hw, -hh + cornerLen);
        ctx.lineTo(-hw, -hh);
        ctx.lineTo(-hw + cornerLen, -hh);
        // Top-right
        ctx.moveTo(hw - cornerLen, -hh);
        ctx.lineTo(hw, -hh);
        ctx.lineTo(hw, -hh + cornerLen);
        // Bottom-right
        ctx.moveTo(hw, hh - cornerLen);
        ctx.lineTo(hw, hh);
        ctx.lineTo(hw - cornerLen, hh);
        // Bottom-left
        ctx.moveTo(-hw + cornerLen, hh);
        ctx.lineTo(-hw, hh);
        ctx.lineTo(-hw, hh - cornerLen);
        ctx.stroke();
      } else if (layer.shapeKind === 'ring') {
        ctx.strokeStyle = layer.fillColor || '#FFFFFF';
        ctx.lineWidth = Math.max(8, layer.border.width || Math.min(hw, hh) * 0.12);
        ctx.beginPath();
        ctx.ellipse(0, 0, hw - ctx.lineWidth / 2, hh - ctx.lineWidth / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        switch (layer.shapeKind) {
          case 'circle':
            ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
            break;
          case 'triangle':
            ctx.moveTo(0, -hh);
            ctx.lineTo(hw, hh);
            ctx.lineTo(-hw, hh);
            ctx.closePath();
            break;
          case 'diamond':
            ctx.moveTo(0, -hh);
            ctx.lineTo(hw, 0);
            ctx.lineTo(0, hh);
            ctx.lineTo(-hw, 0);
            ctx.closePath();
            break;
          case 'hexagon': {
            const r = Math.min(hw, hh);
            for (let i = 0; i < 6; i++) {
              const a = (i * Math.PI) / 3 - Math.PI / 2;
              const px = Math.cos(a) * r;
              const py = Math.sin(a) * r;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            break;
          }
          case 'arrow_right': {
            const shaftH = hh * 0.42;
            const headX = hw * 0.2;
            ctx.moveTo(-hw, -shaftH);
            ctx.lineTo(headX, -shaftH);
            ctx.lineTo(headX, -hh);
            ctx.lineTo(hw, 0);
            ctx.lineTo(headX, hh);
            ctx.lineTo(headX, shaftH);
            ctx.lineTo(-hw, shaftH);
            ctx.closePath();
            break;
          }
          case 'speech_bubble': {
            const bodyB = hh * 0.58;
            const rad = Math.min(28, hw * 0.25, hh * 0.25);
            ctx.roundRect(-hw, -hh, layer.width, hh + bodyB, rad);
            ctx.moveTo(-hw * 0.35, bodyB - 2);
            ctx.lineTo(-hw * 0.55, hh);
            ctx.lineTo(-hw * 0.05, bodyB - 2);
            break;
          }
          case 'blob': {
            ctx.moveTo(0, -hh * 0.92);
            ctx.bezierCurveTo(hw * 0.85, -hh * 1.02, hw * 1.05, -hh * 0.15, hw * 0.86, hh * 0.42);
            ctx.bezierCurveTo(hw * 0.65, hh * 1.02, -hw * 0.25, hh * 0.96, -hw * 0.72, hh * 0.66);
            ctx.bezierCurveTo(-hw * 1.08, hh * 0.3, -hw * 0.88, -hh * 0.82, 0, -hh * 0.92);
            ctx.closePath();
            break;
          }
          case 'arch': {
            ctx.moveTo(-hw, hh);
            ctx.lineTo(-hw, -hh * 0.15);
            ctx.bezierCurveTo(-hw, -hh * 1.1, hw, -hh * 1.1, hw, -hh * 0.15);
            ctx.lineTo(hw, hh);
            ctx.closePath();
            break;
          }
          case 'star':
            drawStarPath(ctx, 0, 0, 5, Math.min(hw, hh), Math.min(hw, hh) * 0.45);
            break;
          case 'line':
            ctx.roundRect(-hw, -Math.max(3, layer.height * 0.15), layer.width, Math.max(6, layer.height * 0.3), 99);
            break;
          case 'ribbon':
            ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.height / 2);
            break;
          case 'rect':
          default:
            ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.borderRadius || 0);
            break;
        }

        if (layer.fillColor !== 'rgba(0,0,0,0)') {
          ctx.fill();
        }
        if (layer.border.width > 0) {
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = layer.border.color;
          ctx.lineWidth = layer.border.width;
          ctx.stroke();
        }
      }
    } else if (layer.type === 'sticker' && layer.stickerId) {
      drawStickerVector(
        ctx,
        layer.stickerId,
        layer.width,
        layer.height,
        layer.fillColor || '#FACC15'
      );
    } else if (layer.type === 'image' && layer.src) {
      const img = imageCache.get(layer.src);
      if (img && img.naturalWidth > 0) {
        const hw = layer.width / 2;
        const hh = layer.height / 2;
        const filters: string[] = [];
        if ((layer.brightness ?? 100) !== 100) filters.push(`brightness(${layer.brightness}%)`);
        if ((layer.contrast ?? 100) !== 100) filters.push(`contrast(${layer.contrast}%)`);
        if ((layer.saturation ?? 100) !== 100) filters.push(`saturate(${layer.saturation}%)`);

        ctx.save();
        if (layer.borderRadius > 0) {
          ctx.beginPath();
          ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.borderRadius);
          ctx.clip();
        }
        ctx.filter = filters.length ? filters.join(' ') : 'none';

        if (layer.fitMode === 'contain') {
          const s = Math.min(layer.width / img.naturalWidth, layer.height / img.naturalHeight);
          const dw = img.naturalWidth * s;
          const dh = img.naturalHeight * s;
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        } else {
          const s = Math.max(layer.width / img.naturalWidth, layer.height / img.naturalHeight);
          const dw = img.naturalWidth * s;
          const dh = img.naturalHeight * s;
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        }
        ctx.filter = 'none';
        ctx.restore();

        if (layer.border.width > 0) {
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = layer.border.color;
          ctx.lineWidth = layer.border.width;
          ctx.beginPath();
          ctx.roundRect(-hw, -hh, layer.width, layer.height, layer.borderRadius || 0);
          ctx.stroke();
        }
      }
    } else if (layer.type === 'text') {
      const raw = layer.text || '';
      const display = layer.uppercase ? raw.toUpperCase() : raw;
      const lines = display.split('\n');
      const fontSize = layer.fontSize || 64;
      const fontWeight = layer.fontWeight || '700';
      const fontStyle = layer.italic ? 'italic ' : '';
      const fontFamily = layer.fontFamily || 'Plus Jakarta Sans';
      const lineHeight = fontSize * (layer.lineHeight || 1.1);

      ctx.font = `${fontStyle}${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${
          layer.letterSpacing || 0
        }px`;
      }
      ctx.textBaseline = 'middle';

      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 40);
      const totalH = lines.length * lineHeight;
      const pad = layer.bgPadding ?? 16;

      // Text Background Box
      if ((layer.bgOpacity ?? 0) > 0.01) {
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.globalAlpha *= layer.bgOpacity ?? 1;
        ctx.fillStyle = layer.bgColor || '#000000';
        ctx.beginPath();
        ctx.roundRect(
          -maxLineW / 2 - pad,
          -totalH / 2 - pad * 0.6,
          maxLineW + pad * 2,
          totalH + pad * 1.2,
          layer.borderRadius || 12
        );
        ctx.fill();
        ctx.restore();
      }

      if (layer.useGradientText && layer.gradientFrom && layer.gradientTo) {
        const tg = ctx.createLinearGradient(0, -totalH / 2, 0, totalH / 2);
        tg.addColorStop(0, layer.gradientFrom);
        tg.addColorStop(1, layer.gradientTo);
        ctx.fillStyle = tg;
      } else {
        ctx.fillStyle = layer.color || '#FFFFFF';
      }

      const align = layer.align || 'center';
      ctx.textAlign = align;
      const tx = align === 'left' ? -layer.width / 2 + 12 : align === 'right' ? layer.width / 2 - 12 : 0;

      lines.forEach((line, idx) => {
        const ty = -totalH / 2 + lineHeight * (idx + 0.5);
        if ((layer.strokeWidth ?? 0) > 0) {
          ctx.lineWidth = (layer.strokeWidth ?? 0) * 2;
          ctx.strokeStyle = layer.strokeColor || '#000000';
          ctx.lineJoin = 'round';
          ctx.strokeText(line, tx, ty);
        }
        ctx.fillText(line, tx, ty);
      });
    }

    ctx.restore();
  }

  // 3. Snap Guides & Selection Handles (Preview only)
  if (!isExport && snapGuides) {
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(1.5, width * 0.002);
    ctx.setLineDash([8, 6]);
    if (snapGuides.xCenter) {
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.stroke();
    }
    if (snapGuides.yCenter) {
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!isExport && selectedLayerId) {
    const sel = layers.find((l) => l.id === selectedLayerId && l.visible);
    if (sel) {
      ctx.save();
      ctx.translate(sel.x, sel.y);
      ctx.rotate((sel.rotation * Math.PI) / 180);
      const hw = sel.width / 2;
      const hh = sel.height / 2;
      const strokeW = Math.max(2, width * 0.0025);

      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = strokeW;
      ctx.strokeRect(-hw, -hh, sel.width, sel.height);

      // Corner resize handles
      const handleSize = Math.max(12, width * 0.015);
      const corners = [
        [-hw, -hh],
        [hw, -hh],
        [-hw, hh],
        [hw, hh],
      ];
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#7C3AED';
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.rect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize);
        ctx.fill();
        ctx.stroke();
      }

      // Top rotation handle
      const rotY = -hh - Math.max(28, height * 0.03);
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(0, rotY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, rotY, handleSize * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#3B82F6';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.restore();
    }
  }
}

export async function exportPosterToBlob(
  project: PosterProject,
  format: PosterExportFormat,
  scale: 1 | 2 | 3,
  quality: number
): Promise<{ blob: Blob; filename: string; width: number; height: number }> {
  const imageCache = new Map<string, HTMLImageElement>();
  const urls = new Set<string>();
  if (project.background.imageUrl) urls.add(project.background.imageUrl);
  project.layers.forEach((l) => {
    if (l.src) urls.add(l.src);
  });

  await Promise.all(
    Array.from(urls).map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            imageCache.set(url, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  );

  const outW = Math.round(project.width * scale);
  const outH = Math.round(project.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // If exporting JPG with transparent background, fill dark obsidian first
  const exportProject: PosterProject =
    format === 'jpg' && project.background.mode === 'transparent'
      ? {
          ...project,
          background: { ...project.background, mode: 'solid', solidColor: '#09090D' },
        }
      : project;

  renderPosterToCanvas(ctx, exportProject, imageCache, { isExport: true });

  const mime =
    format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), mime, quality)
  );

  const safeName = (project.name || 'CINEFLOW_Poster').replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    blob,
    filename: `${safeName}_${outW}x${outH}.${format}`,
    width: outW,
    height: outH,
  };
}
