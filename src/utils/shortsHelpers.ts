import { MediaAsset, TimelineClip } from '../types/editor';
import { audioBufferToWavBytes, processMediaFile } from './mediaLoader';
import { DEFAULT_ADJUSTMENTS } from './presets';

export type ShortsDurationTarget = 15 | 30 | 60 | 90 | 180;
export type VerticalPlatform = 'shorts' | 'reels';

export type SfxKind = 'whoosh' | 'pop' | 'ding' | 'riser' | 'bass';

export async function generateSoundEffect(
  kind: SfxKind
): Promise<{ asset: MediaAsset; blob: Blob }> {
  const sampleRate = 44100;
  const durMap: Record<SfxKind, number> = {
    whoosh: 0.7,
    pop: 0.25,
    ding: 0.9,
    riser: 1.4,
    bass: 0.85,
  };
  const duration = durMap[kind];
  const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  if (kind === 'pop') {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, 0);
    osc.frequency.exponentialRampToValueAtTime(140, 0.14);
    g.gain.setValueAtTime(0.65, 0);
    g.gain.exponentialRampToValueAtTime(0.001, 0.2);
    osc.connect(g);
    g.connect(offline.destination);
    osc.start(0);
    osc.stop(0.22);
  } else if (kind === 'ding') {
    [880, 1318.5].forEach((freq, idx) => {
      const osc = offline.createOscillator();
      const g = offline.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, 0);
      g.gain.setValueAtTime(idx === 0 ? 0.45 : 0.25, 0);
      g.gain.exponentialRampToValueAtTime(0.001, duration);
      osc.connect(g);
      g.connect(offline.destination);
      osc.start(0);
      osc.stop(duration);
    });
  } else if (kind === 'bass') {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, 0);
    osc.frequency.exponentialRampToValueAtTime(36, 0.7);
    g.gain.setValueAtTime(0.85, 0);
    g.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(g);
    g.connect(offline.destination);
    osc.start(0);
    osc.stop(duration);
  } else {
    // Filtered noise sweep for whoosh or riser
    const bufSize = Math.ceil(duration * sampleRate);
    const noiseBuf = offline.createBuffer(1, bufSize, sampleRate);
    const out = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) out[i] = Math.random() * 2 - 1;

    const src = offline.createBufferSource();
    src.buffer = noiseBuf;

    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    if (kind === 'whoosh') {
      filter.frequency.setValueAtTime(220, 0);
      filter.frequency.exponentialRampToValueAtTime(2400, duration * 0.45);
      filter.frequency.exponentialRampToValueAtTime(280, duration);
    } else {
      filter.frequency.setValueAtTime(160, 0);
      filter.frequency.exponentialRampToValueAtTime(3600, duration);
    }

    const g = offline.createGain();
    if (kind === 'whoosh') {
      g.gain.setValueAtTime(0.01, 0);
      g.gain.linearRampToValueAtTime(0.55, duration * 0.4);
      g.gain.exponentialRampToValueAtTime(0.001, duration);
    } else {
      g.gain.setValueAtTime(0.02, 0);
      g.gain.exponentialRampToValueAtTime(0.6, duration * 0.9);
      g.gain.linearRampToValueAtTime(0.001, duration);
    }

    src.connect(filter);
    filter.connect(g);
    g.connect(offline.destination);
    src.start(0);
  }

  const rendered = await offline.startRendering();
  const wav = audioBufferToWavBytes(rendered);
  const blob = new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' });
  const names: Record<SfxKind, string> = {
    whoosh: 'SFX Whoosh.wav',
    pop: 'SFX Pop.wav',
    ding: 'SFX Bell Ding.wav',
    riser: 'SFX Tension Riser.wav',
    bass: 'SFX Bass Impact.wav',
  };
  const file = new File([blob], names[kind], { type: 'audio/wav' });
  return processMediaFile(file);
}

export async function generateShortsCardAsset(
  kind: 'intro' | 'outro',
  headline: string,
  subline: string,
  platform: VerticalPlatform = 'shorts'
): Promise<{ asset: MediaAsset; blob: Blob }> {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (kind === 'intro') {
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(0.55, '#5b21b6');
    grad.addColorStop(1, '#09090d');
  } else {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.6, '#1e1b4b');
    grad.addColorStop(1, '#09090d');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Glowing accent circle
  const rad = ctx.createRadialGradient(540, 820, 40, 540, 820, 480);
  rad.addColorStop(0, kind === 'intro' ? 'rgba(139,92,246,0.45)' : 'rgba(59,130,246,0.4)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 84px "Plus Jakarta Sans", "Noto Sans Malayalam", sans-serif';
  const words = headline.split(' ');
  const mid = Math.ceil(words.length / 2);
  const line1 = words.slice(0, mid).join(' ');
  const line2 = words.slice(mid).join(' ');

  if (line2) {
    ctx.fillText(line1, width / 2, height * 0.43);
    ctx.fillText(line2, width / 2, height * 0.5);
  } else {
    ctx.fillText(line1, width / 2, height * 0.46);
  }

  ctx.fillStyle = kind === 'intro' ? '#C4B5FD' : '#93C5FD';
  ctx.font = '600 38px "Plus Jakarta Sans", "Noto Sans Malayalam", sans-serif';
  ctx.fillText(subline, width / 2, height * 0.59);

  if (kind === 'outro') {
    if (platform === 'reels') {
      const igGrad = ctx.createLinearGradient(width / 2 - 230, 0, width / 2 + 230, 0);
      igGrad.addColorStop(0, '#f59e0b');
      igGrad.addColorStop(0.5, '#ec4899');
      igGrad.addColorStop(1, '#8b5cf6');
      ctx.fillStyle = igGrad;
      ctx.beginPath();
      ctx.roundRect(width / 2 - 230, height * 0.68, 460, 108, 54);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('FOLLOW  •  SHARE  •  SAVE', width / 2, height * 0.68 + 54);
    } else {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.roundRect(width / 2 - 220, height * 0.68, 440, 108, 54);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('▶  SUBSCRIBE', width / 2, height * 0.68 + 54);
    }
  }

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const file = new File(
    [blob],
    kind === 'intro' ? 'Vertical Intro Card.png' : 'Vertical Outro Card.png',
    { type: 'image/png' }
  );
  return processMediaFile(file);
}

export interface ShortsTemplateDef {
  id: string;
  platform?: VerticalPlatform;
  title: string;
  targetDuration: ShortsDurationTarget;
  description: string;
  introHeadline: string;
  introSub: string;
  outroHeadline: string;
  outroSub: string;
  captions: Array<{ text: string; startTime: number; duration: number }>;
  musicPreset: 'lofi' | 'synth' | 'ambient';
}

export const SHORTS_TEMPLATES: ShortsTemplateDef[] = [
  {
    id: 'reels-beat-15',
    platform: 'reels',
    title: 'Trending Beat Sync Reel (15s)',
    targetDuration: 15,
    description: 'High-energy 15s Instagram Reel with beat-sync hook, synth track & Follow/Save outro.',
    introHeadline: 'POV: THE GLOW UP',
    introSub: 'Tap Follow for Daily Reels',
    outroHeadline: 'SAVE THIS REEL!',
    outroSub: 'Share to your Story',
    musicPreset: 'synth',
    captions: [
      { text: 'Wait for the beat drop 🔥', startTime: 2.5, duration: 3.0 },
      { text: 'Seamless transition check ✨', startTime: 5.8, duration: 3.5 },
      { text: 'Save & share with your squad!', startTime: 9.6, duration: 3.0 },
    ],
  },
  {
    id: 'reels-malayalam-30',
    platform: 'reels',
    title: 'Malayalam Aesthetic Reel (30s)',
    targetDuration: 30,
    description: 'Cinematic Kerala vibe Instagram Reel with Lo-Fi music and Malayalam/English captions.',
    introHeadline: 'മനോഹര നിമിഷങ്ങൾ',
    introSub: 'Aesthetic Malayalam Reel · 30s',
    outroHeadline: 'ഇഷ്ടമായെങ്കിൽ ഷെയർ ചെയ്യൂ',
    outroSub: 'Follow for more vibes',
    musicPreset: 'lofi',
    captions: [
      { text: 'യാത്രകൾ എന്നും മനോഹരമാണ്\nEvery journey tells a story', startTime: 3.0, duration: 4.5 },
      { text: 'ഈ കാഴ്ചകൾ കാണാതെ പോകരുത്\nDon’t miss this golden hour view', startTime: 7.8, duration: 4.5 },
    ],
  },
  {
    id: 'reels-creator-90',
    platform: 'reels',
    title: 'Creator Mini Vlog / GRWM (90s)',
    targetDuration: 90,
    description: 'Full 90-second Instagram Reels storytelling format with ambient soundtrack.',
    introHeadline: 'A DAY IN MY LIFE',
    introSub: '90s Instagram Reel Format',
    outroHeadline: 'DROP A ❤️ BELOW',
    outroSub: 'Part 2 coming soon',
    musicPreset: 'ambient',
    captions: [
      { text: 'Morning routine & coffee first ☕', startTime: 3.0, duration: 4.5 },
      { text: 'Editing today’s Reel in CINE FLOW', startTime: 8.0, duration: 4.5 },
    ],
  },
  {
    id: 'shorts-tech-15',
    title: 'Fast Hook Tech Short (15s)',
    targetDuration: 15,
    description: 'Punchy 15-second vertical structure with bold hook, demo body, and subscribe outro.',
    introHeadline: 'WAIT FOR THIS!',
    introSub: '3-Second Editing Trick',
    outroHeadline: 'FOLLOW FOR MORE',
    outroSub: 'New Tutorials Daily',
    musicPreset: 'synth',
    captions: [
      { text: 'Stop scrolling! Watch this trick', startTime: 2.5, duration: 3.5 },
      { text: 'Change speed & color in seconds', startTime: 6.2, duration: 3.8 },
      { text: 'Try it free on CINE FLOW', startTime: 10.2, duration: 2.6 },
    ],
  },
  {
    id: 'shorts-malayalam-30',
    title: 'Malayalam Story Vlog (30s)',
    targetDuration: 30,
    description: 'Bilingual Malayalam & English Shorts template with warm music and subtitle styling.',
    introHeadline: 'ഇന്ന് ഒരു കിടിലൻ കഥ',
    introSub: 'Malayalam Mini Story · 30s',
    outroHeadline: 'ഇഷ്ടമായെങ്കിൽ ലൈക് ചെയ്യൂ',
    outroSub: 'Subscribe for Part 2',
    musicPreset: 'lofi',
    captions: [
      { text: 'ഹലോ കൂട്ടുകാരേ!\nHey everyone, welcome back!', startTime: 3.2, duration: 4.5 },
      { text: 'ഇന്നത്തെ വീഡിയോ വളരെ സ്പെഷ്യൽ ആണ്\nToday is something special', startTime: 8.0, duration: 5.0 },
      { text: 'അവസാനം വരെ കാണുക!\nWatch till the very end!', startTime: 13.5, duration: 5.0 },
    ],
  },
  {
    id: 'shorts-top3-60',
    title: 'Top 3 Tips Countdown (60s)',
    targetDuration: 60,
    description: '60-second educational countdown format with numbered scenes and clean captions.',
    introHeadline: 'TOP 3 CREATOR TIPS',
    introSub: 'Save This For Later',
    outroHeadline: 'WHICH ONE HELPED?',
    outroSub: 'Comment Below',
    musicPreset: 'synth',
    captions: [
      { text: 'Tip #1: Hook viewers in 2 seconds', startTime: 3.5, duration: 5.0 },
      { text: 'Tip #2: Add rhythmic cuts & SFX', startTime: 9.0, duration: 5.0 },
      { text: 'Tip #3: Use bold mobile captions', startTime: 14.5, duration: 5.0 },
    ],
  },
  {
    id: 'shorts-deep-3m',
    title: 'Mini Documentary (3 Min)',
    targetDuration: 180,
    description: 'Long-form 3-minute vertical storytelling template with atmospheric soundtrack.',
    introHeadline: 'THE FULL STORY',
    introSub: '3-Minute Deep Dive',
    outroHeadline: 'THANKS FOR WATCHING',
    outroSub: 'Share With A Friend',
    musicPreset: 'ambient',
    captions: [
      { text: 'Chapter 1: How it all began', startTime: 3.5, duration: 6.0 },
      { text: 'The turning point nobody noticed', startTime: 10.5, duration: 6.0 },
    ],
  },
];

export function makeCaptionClip(
  text: string,
  startTime: number,
  duration: number
): TimelineClip {
  return {
    id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    trackId: 'text',
    name: text.slice(0, 22),
    startTime,
    duration,
    sourceStart: 0,
    sourceDuration: 60,
    speed: 1,
    muted: true,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    transitionIn: 'none',
    transitionDuration: 0.3,
    fitMode: 'contain',
    x: 0.5,
    y: 0.7,
    scale: 1,
    rotation: 0,
    opacity: 1,
    borderRadius: 10,
    filter: 'none',
    effect: 'none',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    text,
    fontFamily: 'Noto Sans Malayalam',
    fontSize: 42,
    fontWeight: '700',
    italic: false,
    color: '#FFFFFF',
    backgroundColor: '#09090D',
    backgroundOpacity: 0.82,
    align: 'center',
    animation: 'pop',
    shadow: true,
  };
}

export function generateClientCaptions(
  topicOrScript: string,
  language: 'english' | 'malayalam' | 'bilingual',
  targetDuration: number
): { narrationScript: string; captions: Array<{ text: string; startTime: number; duration: number }> } {
  const clean = topicOrScript.trim();
  const safeDuration = Math.max(8, Math.min(180, targetDuration || 30));

  // Split pasted multi-sentence or multi-line scripts into concise mobile caption chunks
  const rawSegments = clean
    .split(/[\n.!?।]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let lines: string[] = [];
  if (rawSegments.length >= 2) {
    lines = rawSegments.slice(0, 12);
  } else {
    const shortTopic = clean.length > 48 ? `${clean.slice(0, 45)}...` : clean;
    if (language === 'malayalam') {
      lines = [
        `${shortTopic} — അറിയേണ്ട 3 കാര്യങ്ങൾ!`,
        'ആദ്യം ശ്രദ്ധിക്കേണ്ട പ്രധാന പോയിന്റ് ഇതാണ്',
        'ഇത് കൃത്യമായി ഉപയോഗിച്ചാൽ മികച്ച ഫലം ലഭിക്കും',
        'കൂടുതൽ വീഡിയോകൾക്കായി ഫോളോ & ഷെയർ ചെയ്യൂ!',
      ];
    } else if (language === 'bilingual') {
      lines = [
        `${shortTopic}\nഇന്ന് നമുക്ക് ഇത് നോക്കാം!`,
        'Step 1: Keep the hook crisp\nതുടക്കം തന്നെ ആകർഷകമാക്കുക',
        'Step 2: Focus on the key detail\nപ്രധാന കാര്യം വ്യക്തമായി കാണിക്കുക',
        'Save & share this video!\nഇഷ്ടമായെങ്കിൽ ഷെയർ ചെയ്യൂ!',
      ];
    } else {
      lines = [
        `${shortTopic} — Watch till the end!`,
        'First, focus on the core idea right away',
        'Next, keep every cut fast and engaging',
        'Save and share if this helped you!',
      ];
    }
  }

  const slotDuration = Number(
    Math.min(4.8, Math.max(1.8, (safeDuration * 0.85) / lines.length)).toFixed(2)
  );
  const gap = 0.25;
  let cursor = 0.4;

  const captions = lines.map((text) => {
    const item = {
      text,
      startTime: Number(cursor.toFixed(2)),
      duration: slotDuration,
    };
    cursor += slotDuration + gap;
    return item;
  });

  const narrationScript = lines
    .map((line) => line.replace(/\n+/g, '. '))
    .join('. ');

  return { narrationScript, captions };
}

export function stopSpeechPreview(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakScriptPreview(
  script: string,
  voicePersona: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr',
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(script.trim().slice(0, 1500));
  const hasMalayalam = /[\u0D00-\u0D7F]/.test(script);
  utterance.lang = hasMalayalam ? 'ml-IN' : 'en-US';

  const presetMap: Record<typeof voicePersona, { pitch: number; rate: number }> = {
    Kore: { pitch: 1.0, rate: 1.0 },
    Puck: { pitch: 1.14, rate: 1.08 },
    Charon: { pitch: 0.8, rate: 0.94 },
    Fenrir: { pitch: 0.88, rate: 1.04 },
    Zephyr: { pitch: 1.1, rate: 1.02 },
  };
  const preset = presetMap[voicePersona];
  utterance.pitch = preset.pitch;
  utterance.rate = preset.rate;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find((v) =>
    hasMalayalam ? v.lang.toLowerCase().startsWith('ml') : v.lang.toLowerCase().startsWith('en')
  );
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }

  window.speechSynthesis.speak(utterance);
  return true;
}

export async function convertRecordedBlobToWavFile(
  rawBlob: Blob,
  filename = `Voiceover_${Date.now().toString().slice(-4)}.wav`
): Promise<File> {
  try {
    const arrayBuffer = await rawBlob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    await ctx.close();
    const wavBytes = audioBufferToWavBytes(decoded);
    const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    return new File([wavBlob], filename, { type: 'audio/wav' });
  } catch {
    const ext = rawBlob.type.includes('mp4') ? 'm4a' : 'webm';
    return new File([rawBlob], filename.replace(/\.wav$/, `.${ext}`), {
      type: rawBlob.type || 'audio/webm',
    });
  }
}

