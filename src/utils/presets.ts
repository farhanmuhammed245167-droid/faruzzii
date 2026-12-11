import {
  AspectRatioPreset,
  BlendModeType,
  ClipAnimationIn,
  ClipAnimationOut,
  ColorAdjustments,
  EffectPresetId,
  ExportQuality,
  FilterPresetId,
  TextAnimation,
  TimelineClip,
  TransitionType,
  VoiceEffectType,
} from '../types/editor';

export const DEFAULT_ADJUSTMENTS: ColorAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  hue: 0,
  blur: 0,
};

export const ASPECT_RATIOS: Record<
  AspectRatioPreset,
  { label: string; sub: string; ratio: number; width: number; height: number }
> = {
  '16:9': { label: '16:9', sub: 'YouTube', ratio: 16 / 9, width: 1920, height: 1080 },
  '9:16': { label: '9:16', sub: 'Shorts', ratio: 9 / 16, width: 1080, height: 1920 },
  '1:1': { label: '1:1', sub: 'Square', ratio: 1, width: 1080, height: 1080 },
  '4:5': { label: '4:5', sub: 'Portrait', ratio: 4 / 5, width: 1080, height: 1350 },
};

export function getExportDimensions(
  aspectRatio: AspectRatioPreset,
  quality: ExportQuality
): { width: number; height: number } {
  const shortSide = quality === '480p' ? 480 : quality === '720p' ? 720 : 1080;
  let w: number;
  let h: number;

  switch (aspectRatio) {
    case '16:9':
      h = shortSide;
      w = Math.round((shortSide * 16) / 9);
      break;
    case '9:16':
      w = shortSide;
      h = Math.round((shortSide * 16) / 9);
      break;
    case '1:1':
      w = shortSide;
      h = shortSide;
      break;
    case '4:5':
      w = shortSide;
      h = Math.round((shortSide * 5) / 4);
      break;
  }

  return {
    width: w % 2 === 0 ? w : w + 1,
    height: h % 2 === 0 ? h : h + 1,
  };
}

export interface FilterPreset {
  id: FilterPresetId;
  name: string;
  category: 'Cinema' | 'Film' | 'Vibe';
  cssFilter: string;
  tintColor?: string;
  tintAlpha?: number;
  swatchGradient: string;
}

export const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'none',
    name: 'Original',
    category: 'Cinema',
    cssFilter: 'none',
    swatchGradient: 'linear-gradient(135deg, #27272a, #3f3f46)',
  },
  {
    id: 'cinematic',
    name: 'Teal & Orange',
    category: 'Cinema',
    cssFilter: 'contrast(1.14) saturate(1.18) sepia(0.14) hue-rotate(-6deg)',
    tintColor: 'rgba(20, 90, 120, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #0f766e, #ea580c)',
  },
  {
    id: 'teal_dream',
    name: 'Cyber Teal',
    category: 'Cinema',
    cssFilter: 'contrast(1.22) saturate(1.25) hue-rotate(18deg) brightness(0.96)',
    tintColor: 'rgba(6, 182, 212, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #0891b2, #312e81)',
  },
  {
    id: 'hdr_crisp',
    name: 'HDR Crisp',
    category: 'Cinema',
    cssFilter: 'contrast(1.28) saturate(1.32) brightness(1.03)',
    swatchGradient: 'linear-gradient(135deg, #0284c7, #f59e0b)',
  },
  {
    id: 'moody',
    name: 'Moody Dark',
    category: 'Cinema',
    cssFilter: 'contrast(0.95) brightness(0.86) saturate(0.72)',
    tintColor: 'rgba(15, 23, 42, 0.2)',
    swatchGradient: 'linear-gradient(135deg, #1e1b4b, #475569)',
  },
  {
    id: 'vintage',
    name: 'Vintage 35mm',
    category: 'Film',
    cssFilter: 'sepia(0.38) contrast(1.06) brightness(0.96) saturate(0.85)',
    tintColor: 'rgba(180, 120, 60, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #78350f, #d97706)',
  },
  {
    id: 'kodak',
    name: 'Portra Gold',
    category: 'Film',
    cssFilter: 'sepia(0.16) contrast(1.08) saturate(1.16) brightness(1.04)',
    tintColor: 'rgba(251, 191, 36, 0.08)',
    swatchGradient: 'linear-gradient(135deg, #d97706, #fef08a)',
  },
  {
    id: 'noir',
    name: 'Noir B&W',
    category: 'Film',
    cssFilter: 'grayscale(1) contrast(1.36) brightness(0.94)',
    swatchGradient: 'linear-gradient(135deg, #09090b, #a1a1aa)',
  },
  {
    id: 'sepia_dark',
    name: 'Espresso',
    category: 'Film',
    cssFilter: 'sepia(0.55) contrast(1.18) brightness(0.88)',
    swatchGradient: 'linear-gradient(135deg, #451a03, #92400e)',
  },
  {
    id: 'warm',
    name: 'Golden Hour',
    category: 'Vibe',
    cssFilter: 'sepia(0.22) saturate(1.28) brightness(1.05) contrast(1.04)',
    tintColor: 'rgba(245, 158, 11, 0.1)',
    swatchGradient: 'linear-gradient(135deg, #b45309, #fbbf24)',
  },
  {
    id: 'cool',
    name: 'Arctic Ice',
    category: 'Vibe',
    cssFilter: 'saturate(0.95) contrast(1.08) hue-rotate(14deg) brightness(1.02)',
    tintColor: 'rgba(59, 130, 246, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #1d4ed8, #38bdf8)',
  },
  {
    id: 'vivid',
    name: 'Vivid Pop',
    category: 'Vibe',
    cssFilter: 'saturate(1.52) contrast(1.18) brightness(1.04)',
    swatchGradient: 'linear-gradient(135deg, #7c3aed, #ec4899)',
  },
  {
    id: 'cyberpunk',
    name: 'Neon Night',
    category: 'Vibe',
    cssFilter: 'contrast(1.3) saturate(1.55) hue-rotate(-18deg) brightness(0.95)',
    tintColor: 'rgba(168, 85, 247, 0.18)',
    swatchGradient: 'linear-gradient(135deg, #9333ea, #06b6d4)',
  },
  {
    id: 'pastel',
    name: 'Soft Pastel',
    category: 'Vibe',
    cssFilter: 'brightness(1.1) contrast(0.9) saturate(0.92)',
    tintColor: 'rgba(244, 114, 182, 0.09)',
    swatchGradient: 'linear-gradient(135deg, #f472b6, #93c5fd)',
  },
];

export type EffectCategory = 'Trending' | 'Glitch' | 'Retro' | 'Motion';

export const EFFECT_PRESETS: {
  id: EffectPresetId;
  name: string;
  category: EffectCategory;
  description: string;
}[] = [
  { id: 'none', name: 'None', category: 'Trending', description: 'Original clean frame' },
  { id: 'shake', name: 'Beat Shake', category: 'Trending', description: 'Dynamic camera impact' },
  { id: 'chromatic', name: 'RGB Split', category: 'Trending', description: 'Chromatic aberration shift' },
  { id: 'flash', name: 'Strobe Flash', category: 'Trending', description: 'Rhythmic white beat flash' },
  { id: 'pulse', name: 'Bass Pulse', category: 'Trending', description: 'Rhythmic zoom thump' },
  { id: 'halo_blur', name: 'Halo Glow', category: 'Trending', description: 'Soft dream bloom aura' },
  { id: 'glitch', name: 'Cyber Glitch', category: 'Glitch', description: 'Sliced scanline distortion' },
  { id: 'neon_edge', name: 'Neon Aura', category: 'Glitch', description: 'Violet-cyan edge glow' },
  { id: 'mirror_split', name: 'Mirror Split', category: 'Glitch', description: 'Dual 2-screen symmetry' },
  { id: 'vhs', name: 'VHS Tape', category: 'Retro', description: 'Camcorder scanlines & tracking' },
  { id: 'film_burn', name: 'Light Leak', category: 'Retro', description: 'Warm moving film burn' },
  { id: 'grain', name: 'Film Grain', category: 'Retro', description: '35mm analog grain' },
  { id: 'vignette', name: 'Vignette', category: 'Retro', description: 'Cinematic dark edges' },
  { id: 'letterbox', name: 'Cinema Bars', category: 'Retro', description: '2.35:1 widescreen matte' },
  { id: 'fisheye', name: 'Wide Lens', category: 'Retro', description: 'Action cam optical curve' },
  { id: 'zoom', name: 'Zoom In', category: 'Motion', description: 'Smooth Ken Burns push-in' },
  { id: 'zoom_out', name: 'Zoom Out', category: 'Motion', description: 'Smooth pull-back reveal' },
  { id: 'swing', name: 'Sway Swing', category: 'Motion', description: 'Gentle pendulum tilt' },
  { id: 'blur', name: 'Dream Soft', category: 'Motion', description: 'Soft portrait blur' },
];

export const TRANSITION_PRESETS: { id: TransitionType; name: string }[] = [
  { id: 'none', name: 'Cut' },
  { id: 'crossfade', name: 'Mix Dissolve' },
  { id: 'flash_white', name: 'White Flash' },
  { id: 'dip_black', name: 'Black Fade' },
  { id: 'zoom_in', name: 'Pull In' },
  { id: 'zoom_out', name: 'Pull Out' },
  { id: 'slide_left', name: 'Slide Left' },
  { id: 'slide_right', name: 'Slide Right' },
  { id: 'slide_up', name: 'Slide Up' },
  { id: 'spin_blur', name: 'Spin Twist' },
];

export const CLIP_ANIMATIONS_IN: { id: ClipAnimationIn; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'fade_in', name: 'Fade In' },
  { id: 'zoom_in', name: 'Zoom In' },
  { id: 'pop_bounce', name: 'Bounce Pop' },
  { id: 'slide_up', name: 'Slide Up' },
  { id: 'slide_left', name: 'Slide Left' },
  { id: 'spin_in', name: 'Spin In' },
];

export const CLIP_ANIMATIONS_OUT: { id: ClipAnimationOut; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'fade_out', name: 'Fade Out' },
  { id: 'zoom_out', name: 'Zoom Out' },
  { id: 'slide_down', name: 'Slide Down' },
];

export const BLEND_MODES: { id: BlendModeType; name: string }[] = [
  { id: 'source-over', name: 'Normal' },
  { id: 'screen', name: 'Screen (Light)' },
  { id: 'multiply', name: 'Multiply (Dark)' },
  { id: 'overlay', name: 'Overlay' },
  { id: 'lighten', name: 'Lighten' },
];

export const VOICE_EFFECTS: { id: VoiceEffectType; name: string; desc: string }[] = [
  { id: 'none', name: 'Natural', desc: 'Original voice' },
  { id: 'deep', name: 'Deep Bass', desc: 'Cinematic low pitch' },
  { id: 'chipmunk', name: 'High Pitch', desc: 'Fast bright tone' },
  { id: 'radio', name: 'Lo-Fi Radio', desc: 'Crisp phone EQ' },
  { id: 'echo', name: 'Hall Echo', desc: 'Spacious reverb' },
];

export interface TextTemplate {
  id: string;
  label: string;
  previewText: string;
  defaults: Partial<TimelineClip>;
}

export const TEXT_TEMPLATES: TextTemplate[] = [
  {
    id: 'bold-title',
    label: 'Bold Impact',
    previewText: 'CINEMATIC EDIT',
    defaults: {
      name: 'Bold Impact',
      text: 'CINEMATIC EDIT',
      fontFamily: 'Anton',
      fontSize: 70,
      fontWeight: '800',
      color: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 4,
      backgroundColor: '#000000',
      backgroundOpacity: 0,
      align: 'center',
      x: 0.5,
      y: 0.5,
      animation: 'pop',
      shadow: true,
    },
  },
  {
    id: 'shorts-caption',
    label: 'CapCut Viral',
    previewText: 'WAIT FOR THE DROP!',
    defaults: {
      name: 'Viral Caption',
      text: 'WAIT FOR THE DROP!',
      fontFamily: 'Montserrat',
      fontSize: 50,
      fontWeight: '800',
      color: '#FDE047',
      strokeColor: '#09090D',
      strokeWidth: 6,
      backgroundColor: '#09090D',
      backgroundOpacity: 0,
      align: 'center',
      x: 0.5,
      y: 0.72,
      animation: 'karaoke',
      shadow: true,
    },
  },
  {
    id: 'neon-glow',
    label: 'Neon Glow',
    previewText: 'NIGHT VIBES',
    defaults: {
      name: 'Neon Glow',
      text: 'NIGHT VIBES',
      fontFamily: 'Bebas Neue',
      fontSize: 68,
      fontWeight: '700',
      color: '#F0ABFC',
      glowColor: '#A855F7',
      glowBlur: 22,
      backgroundColor: '#000000',
      backgroundOpacity: 0,
      align: 'center',
      x: 0.5,
      y: 0.45,
      animation: 'bounce_glow',
      shadow: false,
    },
  },
  {
    id: 'malayalam-bold',
    label: 'Malayalam Bold',
    previewText: 'ഇതാണ് മാസ് എഡിറ്റ്!',
    defaults: {
      name: 'Malayalam Title',
      text: 'ഇതാണ് മാസ് എഡിറ്റ്!',
      fontFamily: 'Noto Sans Malayalam',
      fontSize: 46,
      fontWeight: '800',
      color: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 4,
      backgroundColor: '#7C3AED',
      backgroundOpacity: 0.85,
      align: 'center',
      x: 0.5,
      y: 0.76,
      animation: 'pop',
      shadow: true,
    },
  },
  {
    id: 'subtitle',
    label: 'Clean Subtitle',
    previewText: 'Add spoken dialogue or subtitle here',
    defaults: {
      name: 'Subtitle',
      text: 'Add spoken dialogue or subtitle here',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 34,
      fontWeight: '600',
      color: '#F8FAFC',
      backgroundColor: '#000000',
      backgroundOpacity: 0.68,
      align: 'center',
      x: 0.5,
      y: 0.85,
      animation: 'fade',
      shadow: false,
    },
  },
  {
    id: 'lower-third',
    label: 'Lower Third',
    previewText: 'Alex Morgan · Creative Director',
    defaults: {
      name: 'Lower Third',
      text: 'Alex Morgan\nCreative Director',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 32,
      fontWeight: '700',
      color: '#FFFFFF',
      backgroundColor: '#5B21B6',
      backgroundOpacity: 0.88,
      align: 'left',
      x: 0.28,
      y: 0.82,
      animation: 'slide_up',
      shadow: false,
    },
  },
  {
    id: 'typewriter',
    label: 'Story Typewriter',
    previewText: 'Scene 01 · Midnight Drive',
    defaults: {
      name: 'Story Caption',
      text: 'Scene 01 · Midnight Drive',
      fontFamily: 'JetBrains Mono',
      fontSize: 34,
      fontWeight: '600',
      color: '#E2E8F0',
      backgroundColor: '#0F172A',
      backgroundOpacity: 0.75,
      align: 'center',
      x: 0.5,
      y: 0.22,
      animation: 'typewriter',
      shadow: true,
    },
  },
  {
    id: 'canva-editorial',
    label: 'Canva Editorial Serif',
    previewText: 'TIMELESS STORIES',
    defaults: {
      name: 'Editorial Serif',
      text: 'TIMELESS\nSTORIES',
      fontFamily: 'Playfair Display',
      fontSize: 56,
      fontWeight: '700',
      color: '#FEF3C7',
      backgroundColor: '#000000',
      backgroundOpacity: 0,
      align: 'center',
      x: 0.5,
      y: 0.45,
      animation: 'fade',
      shadow: true,
    },
  },
  {
    id: 'canva-promo-tag',
    label: 'Canva Promo Tag',
    previewText: 'LIMITED EDITION · 50% OFF',
    defaults: {
      name: 'Canva Promo Tag',
      text: 'LIMITED EDITION · 50% OFF',
      fontFamily: 'Montserrat',
      fontSize: 32,
      fontWeight: '800',
      color: '#FFFFFF',
      backgroundColor: '#EF4444',
      backgroundOpacity: 0.95,
      align: 'center',
      x: 0.5,
      y: 0.78,
      animation: 'pop',
      shadow: false,
    },
  },
  {
    id: 'canva-reels-hook',
    label: 'Reels Hook Stamp',
    previewText: '3 THINGS YOU MUST KNOW',
    defaults: {
      name: 'Reels Hook',
      text: '3 THINGS YOU\nMUST KNOW',
      fontFamily: 'Bebas Neue',
      fontSize: 64,
      fontWeight: '700',
      color: '#FFFFFF',
      strokeColor: '#7C3AED',
      strokeWidth: 4,
      backgroundColor: '#09090D',
      backgroundOpacity: 0.72,
      align: 'center',
      x: 0.5,
      y: 0.24,
      animation: 'slide_up',
      shadow: true,
    },
  },
];

export const TEXT_ANIMATIONS: { id: TextAnimation; name: string }[] = [
  { id: 'none', name: 'Static' },
  { id: 'fade', name: 'Fade In/Out' },
  { id: 'pop', name: 'Pop Scale' },
  { id: 'bounce_glow', name: 'Bounce Glow' },
  { id: 'karaoke', name: 'Word Highlight' },
  { id: 'slide_up', name: 'Slide Up' },
  { id: 'typewriter', name: 'Typewriter' },
];

export interface CapCutStickerDef {
  id: string;
  label: string;
  glyph: string;
  bgGradient: [string, string];
  textColor: string;
  badgeText?: string;
}

export const CAPCUT_STICKERS: CapCutStickerDef[] = [
  { id: 'fire', label: 'Fire Flame', glyph: '🔥', bgGradient: ['#ea580c', '#dc2626'], textColor: '#fff' },
  { id: 'heart', label: 'Love Heart', glyph: '❤️', bgGradient: ['#ec4899', '#e11d48'], textColor: '#fff' },
  { id: 'star', label: 'Golden Star', glyph: '⭐', bgGradient: ['#eab308', '#ca8a04'], textColor: '#fff' },
  { id: 'bolt', label: 'Shock Bolt', glyph: '⚡', bgGradient: ['#3b82f6', '#7c3aed'], textColor: '#fff' },
  { id: 'boom', label: 'BOOM!', glyph: '💥', bgGradient: ['#f97316', '#991b1b'], textColor: '#fef08a', badgeText: 'BOOM!' },
  { id: 'sub', label: 'Subscribe', glyph: '🔔', bgGradient: ['#dc2626', '#991b1b'], textColor: '#fff', badgeText: 'SUBSCRIBE' },
  { id: 'like', label: 'Like 100%', glyph: '👍', bgGradient: ['#2563eb', '#1d4ed8'], textColor: '#fff', badgeText: 'LIKE' },
  { id: 'laugh', label: 'Laugh Cry', glyph: '😂', bgGradient: ['#f59e0b', '#d97706'], textColor: '#fff' },
  { id: 'hundred', label: '100 Real', glyph: '💯', bgGradient: ['#dc2626', '#7f1d1d'], textColor: '#fff' },
  { id: 'music', label: 'Vibe Beat', glyph: '🎵', bgGradient: ['#8b5cf6', '#3b82f6'], textColor: '#fff' },
  { id: 'crown', label: 'King Crown', glyph: '👑', bgGradient: ['#fbbf24', '#b45309'], textColor: '#fff' },
  { id: 'arrow', label: 'Tap Here', glyph: '👇', bgGradient: ['#10b981', '#047857'], textColor: '#fff', badgeText: 'LOOK' },
];

export type CanvaVideoElementCategory = 'Promo & CTA' | 'Social & Reels' | 'Frames & Decor';

export interface CanvaVideoElementDef {
  id: string;
  label: string;
  category: CanvaVideoElementCategory;
  kind: 'arrow' | 'bubble' | 'burst' | 'pill' | 'audio_pill' | 'arch_frame' | 'stars' | 'corner_frame' | 'location';
  primaryColor: string;
  accentColor: string;
  labelText?: string;
}

export const CANVA_VIDEO_ELEMENTS: CanvaVideoElementDef[] = [
  {
    id: 'cv-arrow',
    label: 'Promo Arrow',
    category: 'Promo & CTA',
    kind: 'arrow',
    primaryColor: '#FACC15',
    accentColor: '#EA580C',
    labelText: 'WATCH',
  },
  {
    id: 'cv-bubble',
    label: 'Callout Bubble',
    category: 'Promo & CTA',
    kind: 'bubble',
    primaryColor: '#FFFFFF',
    accentColor: '#7C3AED',
    labelText: 'WAIT FOR IT!',
  },
  {
    id: 'cv-burst',
    label: '50% OFF Burst',
    category: 'Promo & CTA',
    kind: 'burst',
    primaryColor: '#EF4444',
    accentColor: '#FDE047',
    labelText: '50% OFF',
  },
  {
    id: 'cv-newdrop',
    label: 'New Drop Ribbon',
    category: 'Promo & CTA',
    kind: 'pill',
    primaryColor: '#7C3AED',
    accentColor: '#2563EB',
    labelText: '★ NEW DROP',
  },
  {
    id: 'cv-verified',
    label: 'Verified Tag',
    category: 'Social & Reels',
    kind: 'pill',
    primaryColor: '#2563EB',
    accentColor: '#38BDF8',
    labelText: '✓ VERIFIED',
  },
  {
    id: 'cv-audiopill',
    label: 'Reels Audio',
    category: 'Social & Reels',
    kind: 'audio_pill',
    primaryColor: '#0F172A',
    accentColor: '#EC4899',
    labelText: '♪ Original Audio',
  },
  {
    id: 'cv-location',
    label: 'Location Pin',
    category: 'Social & Reels',
    kind: 'location',
    primaryColor: '#111827',
    accentColor: '#F43F5E',
    labelText: 'KOCHI, INDIA',
  },
  {
    id: 'cv-arch',
    label: 'Neon Arch Frame',
    category: 'Frames & Decor',
    kind: 'arch_frame',
    primaryColor: '#A855F7',
    accentColor: '#38BDF8',
  },
  {
    id: 'cv-corners',
    label: 'Cinema Frame',
    category: 'Frames & Decor',
    kind: 'corner_frame',
    primaryColor: '#FFFFFF',
    accentColor: '#8B5CF6',
  },
  {
    id: 'cv-stars',
    label: '5-Star Rating',
    category: 'Frames & Decor',
    kind: 'stars',
    primaryColor: '#FBBF24',
    accentColor: '#F59E0B',
  },
];

export function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const frames = Math.floor((clamped % 1) * 30);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(frames).padStart(2, '0')}`;
}

export function formatShortTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
