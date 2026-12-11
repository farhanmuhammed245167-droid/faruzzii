import { MediaAsset, MediaType } from '../types/editor';
import type { CanvaVideoElementDef } from './presets';

export function detectMediaType(file: File): MediaType | null {
  const mime = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi'].includes(ext)
  ) {
    return 'video';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'aac', 'm4a', 'flac'].includes(ext)
  ) {
    return 'audio';
  }
  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)
  ) {
    return 'image';
  }
  return null;
}

async function extractVideoMetadata(
  url: string
): Promise<{ duration: number; width: number; height: number; thumbnailUrl?: string }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };

    video.onloadedmetadata = () => {
      const duration = isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      const seekTarget = Math.min(0.4, duration * 0.2);

      const handleSeeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 320 / Math.max(width, height));
          canvas.width = Math.max(2, Math.round(width * scale));
          canvas.height = Math.max(2, Math.round(height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.78);
            cleanup();
            resolve({ duration, width, height, thumbnailUrl });
            return;
          }
        } catch {
          // ignore thumbnail capture error
        }
        cleanup();
        resolve({ duration, width, height });
      };

      video.addEventListener('seeked', handleSeeked, { once: true });
      video.currentTime = seekTarget;
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Unsupported or corrupted video format in this browser.'));
    };

    video.src = url;
  });
}

async function extractImageMetadata(
  url: string
): Promise<{ width: number; height: number; thumbnailUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 800;
      const height = img.naturalHeight || 800;
      resolve({ width, height, thumbnailUrl: url });
    };
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = url;
  });
}

async function extractAudioMetadata(
  blob: Blob,
  url: string
): Promise<{ duration: number; waveform: number[] }> {
  let duration = 10;
  const peaks: number[] = [];

  try {
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      duration = decoded.duration || 10;
      const channel = decoded.getChannelData(0);
      const bars = 48;
      const step = Math.max(1, Math.floor(channel.length / bars));
      for (let i = 0; i < bars; i++) {
        let maxVal = 0;
        const offset = i * step;
        for (let j = 0; j < step && offset + j < channel.length; j += Math.max(1, Math.floor(step / 16))) {
          const val = Math.abs(channel[offset + j]);
          if (val > maxVal) maxVal = val;
        }
        peaks.push(Math.max(0.12, Math.min(1, maxVal)));
      }
    } finally {
      await ctx.close();
    }
  } catch {
    // Fallback to <audio> element duration
    duration = await new Promise<number>((resolve) => {
      const audio = document.createElement('audio');
      audio.onloadedmetadata = () => resolve(isFinite(audio.duration) ? audio.duration : 10);
      audio.onerror = () => resolve(10);
      audio.src = url;
    });
    for (let i = 0; i < 48; i++) {
      peaks.push(0.25 + ((Math.sin(i * 0.7) + 1) * 0.35));
    }
  }

  return { duration, waveform: peaks };
}

export async function processMediaFile(
  file: File
): Promise<{ asset: MediaAsset; blob: Blob }> {
  const type = detectMediaType(file);
  if (!type) {
    throw new Error(`Unsupported file type: ${file.name}`);
  }

  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const url = URL.createObjectURL(file);

  if (type === 'video') {
    const meta = await extractVideoMetadata(url);
    return {
      blob: file,
      asset: {
        id,
        name: file.name,
        type: 'video',
        mimeType: file.type || 'video/mp4',
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
        url,
        thumbnailUrl: meta.thumbnailUrl,
        sizeBytes: file.size,
        createdAt: Date.now(),
      },
    };
  }

  if (type === 'image') {
    const meta = await extractImageMetadata(url);
    return {
      blob: file,
      asset: {
        id,
        name: file.name,
        type: 'image',
        mimeType: file.type || 'image/png',
        duration: 5,
        width: meta.width,
        height: meta.height,
        url,
        thumbnailUrl: meta.thumbnailUrl,
        sizeBytes: file.size,
        createdAt: Date.now(),
      },
    };
  }

  const meta = await extractAudioMetadata(file, url);
  return {
    blob: file,
    asset: {
      id,
      name: file.name,
      type: 'audio',
      mimeType: file.type || 'audio/mpeg',
      duration: meta.duration,
      width: 0,
      height: 0,
      url,
      waveform: meta.waveform,
      sizeBytes: file.size,
      createdAt: Date.now(),
    },
  };
}

export function audioBufferToWavBytes(buffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const totalSize = 44 + dataSize;
  const ab = new ArrayBuffer(totalSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : ch0;
  let offset = 44;
  for (let i = 0; i < length; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numChannels > 1) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(ab);
}

export async function generateBuiltInAudioTrack(
  preset: 'lofi' | 'synth' | 'ambient'
): Promise<{ asset: MediaAsset; blob: Blob }> {
  const duration = 12;
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, duration * sampleRate, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.55;
  master.connect(offline.destination);

  const chords =
    preset === 'lofi'
      ? [
          [261.63, 329.63, 392.0, 493.88],
          [220.0, 261.63, 329.63, 392.0],
          [174.61, 220.0, 261.63, 349.23],
          [196.0, 246.94, 293.66, 392.0],
        ]
      : preset === 'synth'
      ? [
          [130.81, 261.63, 311.13, 392.0],
          [116.54, 233.08, 293.66, 349.23],
          [103.83, 207.65, 261.63, 311.13],
          [98.0, 196.0, 246.94, 293.66],
        ]
      : [
          [220.0, 329.63, 440.0, 523.25],
          [196.0, 293.66, 392.0, 493.88],
          [174.61, 261.63, 349.23, 440.0],
          [164.81, 246.94, 329.63, 392.0],
        ];

  const barDur = 3;
  chords.forEach((chord, barIdx) => {
    const start = barIdx * barDur;
    chord.forEach((freq) => {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      const filter = offline.createBiquadFilter();

      osc.type = preset === 'synth' ? 'sawtooth' : preset === 'lofi' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset === 'synth' ? 1400 : 850, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.02, start + barDur - 0.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + barDur);
    });
  });

  // Add subtle rhythmic pulse for lofi & synth
  if (preset !== 'ambient') {
    const step = preset === 'synth' ? 0.25 : 0.5;
    for (let t = 0; t < duration; t += step) {
      const isKick = Math.round(t / step) % 2 === 0;
      const osc = offline.createOscillator();
      const g = offline.createGain();
      if (isKick) {
        osc.frequency.setValueAtTime(120, t);
        osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, t);
        g.gain.setValueAtTime(0.05, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      }
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  const rendered = await offline.startRendering();
  const wavBytes = audioBufferToWavBytes(rendered);
  const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  const labelMap = {
    lofi: 'Lo-Fi Chill Groove.wav',
    synth: 'Neon Pulse Drive.wav',
    ambient: 'Atmospheric Horizon.wav',
  };
  const file = new File([blob], labelMap[preset], { type: 'audio/wav' });
  return processMediaFile(file);
}

export async function generateSampleOverlayImage(
  kind: 'badge' | 'subscribe' | 'frame'
): Promise<{ asset: MediaAsset; blob: Blob }> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (kind === 'badge') {
    const grad = ctx.createLinearGradient(0, 0, 640, 240);
    grad.addColorStop(0, '#7c3aed');
    grad.addColorStop(1, '#2563eb');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(40, 48, 560, 144, 28);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEW RELEASE', 320, 120);
  } else if (kind === 'subscribe') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(70, 56, 500, 128, 64);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▶  SUBSCRIBE', 320, 120);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, 600, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '600 28px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('REC ● 4K 60FPS', 590, 62);
  }

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const nameMap = {
    badge: 'New Release Badge.png',
    subscribe: 'Subscribe Button.png',
    frame: 'Camera REC Frame.png',
  };
  const file = new File([blob], nameMap[kind], { type: 'image/png' });
  return processMediaFile(file);
}

export async function generateCapCutStickerImage(sticker: {
  id: string;
  label: string;
  glyph: string;
  bgGradient: [string, string];
  textColor: string;
  badgeText?: string;
}): Promise<{ asset: MediaAsset; blob: Blob }> {
  const canvas = document.createElement('canvas');
  canvas.width = sticker.badgeText ? 520 : 320;
  canvas.height = sticker.badgeText ? 220 : 320;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (sticker.badgeText) {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, sticker.bgGradient[0]);
    grad.addColorStop(1, sticker.bgGradient[1]);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(24, 34, canvas.width - 48, canvas.height - 68, 44);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(24, 34, canvas.width - 48, canvas.height - 68, 44);
    ctx.stroke();

    ctx.fillStyle = sticker.textColor;
    ctx.font = '800 54px "Montserrat", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${sticker.glyph} ${sticker.badgeText}`, canvas.width / 2, canvas.height / 2 + 2);
  } else {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.font = '200px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sticker.glyph, canvas.width / 2, canvas.height / 2 + 10);
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const file = new File([blob], `${sticker.label}.png`, { type: 'image/png' });
  return processMediaFile(file);
}

export async function generateCanvaVideoElementImage(
  el: CanvaVideoElementDef
): Promise<{ asset: MediaAsset; blob: Blob }> {
  const canvas = document.createElement('canvas');
  const isWide =
    el.kind === 'bubble' ||
    el.kind === 'pill' ||
    el.kind === 'audio_pill' ||
    el.kind === 'location' ||
    el.kind === 'stars' ||
    el.kind === 'arrow';
  const isTall = el.kind === 'arch_frame';

  canvas.width = isWide ? 600 : 480;
  canvas.height = isTall ? 640 : isWide ? 240 : 480;
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;

  if (el.kind === 'arrow') {
    const grad = ctx.createLinearGradient(40, 0, w - 40, 0);
    grad.addColorStop(0, el.accentColor);
    grad.addColorStop(1, el.primaryColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(40, h * 0.34);
    ctx.lineTo(w * 0.68, h * 0.34);
    ctx.lineTo(w * 0.68, h * 0.14);
    ctx.lineTo(w - 40, h * 0.5);
    ctx.lineTo(w * 0.68, h * 0.86);
    ctx.lineTo(w * 0.68, h * 0.66);
    ctx.lineTo(40, h * 0.66);
    ctx.closePath();
    ctx.fill();
    if (el.labelText) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#09090D';
      ctx.font = '800 44px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.labelText, w * 0.38, h * 0.51);
    }
  } else if (el.kind === 'bubble') {
    ctx.fillStyle = el.primaryColor;
    ctx.beginPath();
    ctx.roundRect(36, 28, w - 72, h - 92, 34);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.25, h - 66);
    ctx.lineTo(w * 0.18, h - 18);
    ctx.lineTo(w * 0.36, h - 66);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = el.accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 40, w - 96, h - 116);
    ctx.fillStyle = '#09090D';
    ctx.font = '800 46px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(el.labelText || 'LOOK!', w / 2, (h - 36) / 2);
  } else if (el.kind === 'burst') {
    const cx = w / 2;
    const cy = h / 2;
    const spikes = 14;
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, w * 0.44);
    grad.addColorStop(0, el.primaryColor);
    grad.addColorStop(1, '#991B1B');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? w * 0.44 : w * 0.31;
      const a = (i * Math.PI) / spikes;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = el.accentColor;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 72px "Anton", "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(el.labelText || 'SALE', cx, cy + 4);
  } else if (el.kind === 'pill' || el.kind === 'audio_pill' || el.kind === 'location') {
    const grad = ctx.createLinearGradient(30, 0, w - 30, h);
    grad.addColorStop(0, el.primaryColor);
    grad.addColorStop(1, el.accentColor);
    ctx.fillStyle = el.kind === 'audio_pill' || el.kind === 'location' ? 'rgba(15, 23, 42, 0.92)' : grad;
    ctx.beginPath();
    ctx.roundRect(30, 44, w - 60, h - 88, 76);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = el.accentColor;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px "Montserrat", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const prefix = el.kind === 'location' ? '📍 ' : '';
    ctx.fillText(`${prefix}${el.labelText || el.label}`, w / 2, h / 2 + 2);
  } else if (el.kind === 'arch_frame') {
    const pad = 34;
    const aw = w - pad * 2;
    const ah = h - pad * 2;
    const r = aw / 2;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, el.primaryColor);
    grad.addColorStop(1, el.accentColor);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(pad, h - pad);
    ctx.lineTo(pad, pad + r);
    ctx.arc(w / 2, pad + r, r, Math.PI, 0, false);
    ctx.lineTo(w - pad, h - pad);
    ctx.closePath();
    ctx.stroke();
  } else if (el.kind === 'corner_frame') {
    const pad = 28;
    const arm = 90;
    ctx.strokeStyle = el.primaryColor;
    ctx.lineWidth = 12;
    ctx.lineCap = 'square';
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1],
    ];
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * arm, cy);
      ctx.stroke();
    });
  } else if (el.kind === 'stars') {
    ctx.fillStyle = el.primaryColor;
    const startX = 76;
    const gap = 112;
    for (let s = 0; s < 5; s++) {
      const cx = startX + s * gap;
      const cy = h / 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 44 : 20;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const file = new File([blob], `${el.label}.png`, { type: 'image/png' });
  return processMediaFile(file);
}

async function renderDemoSoundtrackBuffer(durationSec: number): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.55;
  master.connect(offline.destination);

  const chords = [
    [220.0, 277.18, 329.63, 440.0],
    [196.0, 246.94, 293.66, 392.0],
  ];
  const barDur = durationSec / chords.length;
  chords.forEach((chord, idx) => {
    const start = idx * barDur;
    chord.forEach((freq) => {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.03, start + barDur - 0.04);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + barDur);
    });
  });

  for (let t = 0; t < durationSec; t += 0.5) {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  return offline.startRendering();
}

export async function generateSampleDemoVideo(): Promise<{
  asset: MediaAsset;
  blob: Blob;
}> {
  const width = 1280;
  const height = 720;
  const fps = 30;
  const durationSec = 5;
  const totalFrames = fps * durationSec;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const drawDemoFrame = (t: number) => {
    const p = t / durationSec;
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, `hsl(${220 + p * 60}, 65%, 14%)`);
    bg.addColorStop(0.55, `hsl(${265 + p * 40}, 70%, 22%)`);
    bg.addColorStop(1, '#09090d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Moving light orbs
    for (let i = 0; i < 4; i++) {
      const cx = width * (0.2 + i * 0.2) + Math.sin(t * 1.4 + i) * 90;
      const cy = height * 0.5 + Math.cos(t * 1.1 + i * 1.6) * 140;
      const rad = 180 + i * 35;
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(139, 92, 246, 0.55)' : 'rgba(59, 130, 246, 0.55)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle horizon grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= width; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Center geometric motion ring
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(t * 0.6);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 130 + Math.sin(t * 2) * 14, 0, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE FOOTAGE · SCENE 01', width / 2, height / 2 - 12);
    ctx.fillStyle = 'rgba(226,232,240,0.8)';
    ctx.font = '500 26px monospace';
    ctx.fillText(`00:0${Math.floor(t)}.${String(Math.floor((t % 1) * 30)).padStart(2, '0')}  ·  1280×720  ·  30FPS`, width / 2, height / 2 + 42);
  };

  let soundtrack: AudioBuffer | null = null;
  try {
    soundtrack = await renderDemoSoundtrackBuffer(durationSec);
  } catch {
    soundtrack = null;
  }

  // Try ultra-fast WebCodecs + mp4-muxer first (~250ms)
  try {
    if (typeof VideoEncoder !== 'undefined') {
      const support = await VideoEncoder.isConfigSupported({
        codec: 'avc1.42001f',
        width,
        height,
        bitrate: 3_500_000,
        framerate: fps,
      });
      if (support.supported) {
        let canEncodeAac = false;
        if (soundtrack && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
          try {
            const aacSup = await AudioEncoder.isConfigSupported({
              codec: 'mp4a.40.2',
              sampleRate: 44100,
              numberOfChannels: 2,
              bitrate: 128_000,
            });
            canEncodeAac = aacSup.supported === true;
          } catch {
            canEncodeAac = false;
          }
        }

        const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
        const target = new ArrayBufferTarget();
        const muxer = new Muxer({
          target,
          video: { codec: 'avc', width, height },
          audio: canEncodeAac
            ? { codec: 'aac', numberOfChannels: 2, sampleRate: 44100 }
            : undefined,
          fastStart: 'in-memory',
        });

        const encoder = new VideoEncoder({
          output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
          error: (e) => {
            throw e;
          },
        });
        encoder.configure({
          codec: 'avc1.42001f',
          width,
          height,
          bitrate: 3_500_000,
          framerate: fps,
        });

        let audioEncoder: AudioEncoder | null = null;
        if (canEncodeAac && soundtrack) {
          audioEncoder = new AudioEncoder({
            output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
            error: () => {},
          });
          audioEncoder.configure({
            codec: 'mp4a.40.2',
            sampleRate: 44100,
            numberOfChannels: 2,
            bitrate: 128_000,
          });
          const ch0 = soundtrack.getChannelData(0);
          const ch1 = soundtrack.numberOfChannels > 1 ? soundtrack.getChannelData(1) : ch0;
          const chunkFrames = 4096;
          for (let offset = 0; offset < soundtrack.length; offset += chunkFrames) {
            const count = Math.min(chunkFrames, soundtrack.length - offset);
            const planar = new Float32Array(count * 2);
            planar.set(ch0.subarray(offset, offset + count), 0);
            planar.set(ch1.subarray(offset, offset + count), count);
            const audioData = new AudioData({
              format: 'f32-planar',
              sampleRate: 44100,
              numberOfFrames: count,
              numberOfChannels: 2,
              timestamp: Math.round((offset / 44100) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(audioData);
            audioData.close();
          }
        }

        for (let i = 0; i < totalFrames; i++) {
          drawDemoFrame(i / fps);
          const frame = new VideoFrame(canvas, {
            timestamp: Math.round((i * 1_000_000) / fps),
            duration: Math.round(1_000_000 / fps),
          });
          encoder.encode(frame, { keyFrame: i % 30 === 0 });
          frame.close();
        }
        await encoder.flush();
        encoder.close();
        if (audioEncoder) {
          await audioEncoder.flush();
          audioEncoder.close();
        }
        muxer.finalize();

        const blob = new Blob([target.buffer], { type: 'video/mp4' });
        const file = new File([blob], 'Sample Cinematic Clip.mp4', { type: 'video/mp4' });
        return processMediaFile(file);
      }
    }
  } catch {
    // fallback to MediaRecorder
  }

  // Universal fallback: MediaRecorder captureStream (+ audio track if available)
  const videoStream = canvas.captureStream(fps);
  let combinedStream: MediaStream = videoStream;
  let fallbackAudioCtx: AudioContext | null = null;
  if (soundtrack) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      fallbackAudioCtx = new AudioCtx();
      const dest = fallbackAudioCtx.createMediaStreamDestination();
      const src = fallbackAudioCtx.createBufferSource();
      src.buffer = soundtrack;
      src.connect(dest);
      src.start();
      combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);
    } catch {
      combinedStream = videoStream;
    }
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 3_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      if (fallbackAudioCtx) {
        fallbackAudioCtx.close().catch(() => {});
      }
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start();
  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - startMs) / 1000;
      if (elapsed >= durationSec) {
        drawDemoFrame(durationSec);
        recorder.stop();
        resolve();
        return;
      }
      drawDemoFrame(elapsed);
      requestAnimationFrame(tick);
    };
    tick();
  });

  const blob = await donePromise;
  const file = new File([blob], 'Sample Cinematic Clip.webm', { type: 'video/webm' });
  return processMediaFile(file);
}
