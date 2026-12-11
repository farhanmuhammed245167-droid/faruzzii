export type AspectRatioPreset = '16:9' | '9:16' | '1:1' | '4:5';

export type ExportQuality = '480p' | '720p' | '1080p';

export type MediaType = 'video' | 'audio' | 'image';

export type TrackType = 'video' | 'overlay' | 'text' | 'audio';

export type FilterPresetId =
  | 'none'
  | 'cinematic'
  | 'vintage'
  | 'noir'
  | 'warm'
  | 'cool'
  | 'vivid'
  | 'moody'
  | 'teal_dream'
  | 'cyberpunk'
  | 'pastel'
  | 'kodak'
  | 'hdr_crisp'
  | 'sepia_dark';

export type EffectPresetId =
  | 'none'
  | 'vignette'
  | 'grain'
  | 'letterbox'
  | 'blur'
  | 'zoom'
  | 'zoom_out'
  | 'shake'
  | 'chromatic'
  | 'glitch'
  | 'vhs'
  | 'flash'
  | 'pulse'
  | 'halo_blur'
  | 'neon_edge'
  | 'mirror_split'
  | 'fisheye'
  | 'film_burn'
  | 'swing';

export type TransitionType =
  | 'none'
  | 'crossfade'
  | 'dip_black'
  | 'flash_white'
  | 'slide_left'
  | 'slide_right'
  | 'slide_up'
  | 'zoom_in'
  | 'zoom_out'
  | 'spin_blur';

export type ClipAnimationIn =
  | 'none'
  | 'fade_in'
  | 'zoom_in'
  | 'slide_up'
  | 'slide_left'
  | 'pop_bounce'
  | 'spin_in';

export type ClipAnimationOut =
  | 'none'
  | 'fade_out'
  | 'zoom_out'
  | 'slide_down';

export type BlendModeType = 'source-over' | 'screen' | 'multiply' | 'overlay' | 'lighten';

export type VoiceEffectType = 'none' | 'deep' | 'chipmunk' | 'radio' | 'echo';

export type TextAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide_up'
  | 'typewriter'
  | 'bounce_glow'
  | 'karaoke';

export interface ColorAdjustments {
  brightness: number; // -100 to 100 (0 default)
  contrast: number; // -100 to 100 (0 default)
  saturation: number; // -100 to 100 (0 default)
  exposure: number; // -100 to 100 (0 default)
  hue: number; // -180 to 180 (0 default)
  blur: number; // 0 to 20 (0 default)
}

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaType;
  mimeType: string;
  duration: number; // seconds (for image, default 5s)
  width: number;
  height: number;
  url: string;
  thumbnailUrl?: string;
  waveform?: number[];
  sizeBytes: number;
  createdAt: number;
}

export interface TimelineClip {
  id: string;
  trackId: TrackType;
  name: string;
  mediaId?: string;

  // Timeline placement (seconds)
  startTime: number;
  duration: number;

  // Source media slicing (seconds)
  sourceStart: number;
  sourceDuration: number;

  // Playback & audio
  speed: number; // 0.25 to 4.0
  muted: boolean;
  volume: number; // 0 to 2
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  voiceEffect?: VoiceEffectType;

  // Transitions & CapCut clip animations
  transitionIn: TransitionType;
  transitionDuration: number; // seconds
  animIn?: ClipAnimationIn;
  animOut?: ClipAnimationOut;
  animDuration?: number;

  // Spatial transform (video, image overlay, text)
  fitMode: 'contain' | 'cover';
  x: number; // normalized 0..1 (0.5 center)
  y: number; // normalized 0..1 (0.5 center)
  scale: number; // 1 = 100%
  rotation: number; // degrees
  flipH?: boolean;
  flipV?: boolean;
  opacity: number; // 0..1
  borderRadius: number; // px
  blendMode?: BlendModeType;

  // Chroma key (Green screen cutout)
  chromaKeyEnabled?: boolean;
  chromaKeyColor?: string;
  chromaKeySimilarity?: number; // 10 to 120

  // Visual filters & adjustments (video & image)
  filter: FilterPresetId;
  effect: EffectPresetId;
  effectIntensity?: number; // 0..100 (default 75)
  adjustments: ColorAdjustments;

  // Text properties (text track)
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '600' | '700' | '800';
  italic?: boolean;
  color?: string;
  strokeColor?: string;
  strokeWidth?: number;
  glowColor?: string;
  glowBlur?: number;
  backgroundColor?: string;
  backgroundOpacity?: number;
  align?: 'left' | 'center' | 'right';
  animation?: TextAnimation;
  shadow?: boolean;
}

export interface ProjectState {
  id: string;
  name: string;
  aspectRatio: AspectRatioPreset;
  fps: number;
  shortsSafeZone: boolean;
  blurBackgroundFill: boolean;
  clips: TimelineClip[];
  updatedAt: number;
}

export type SidebarTab = 'media' | 'audio' | 'text' | 'stickers' | 'effects' | 'filters';
