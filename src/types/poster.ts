export type PosterSizePresetId =
  | 'movie'
  | 'youtube_thumb'
  | 'ig_post'
  | 'ig_story'
  | 'event_flyer'
  | 'a4_portrait'
  | 'custom';

export type PosterCategory =
  | 'Movie Posters'
  | 'YouTube Thumbnails'
  | 'Birthday Posters'
  | 'Football Posters'
  | 'Gaming Posters'
  | 'Event Posters'
  | 'Social Media Posters'
  | 'Business & Marketing'
  | 'Quotes & Podcast';

export type ShapeKind =
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'star'
  | 'diamond'
  | 'line'
  | 'ribbon'
  | 'hexagon'
  | 'arrow_right'
  | 'speech_bubble'
  | 'blob'
  | 'ring'
  | 'frame_corner'
  | 'arch';

export type StickerIconId =
  | 'trophy'
  | 'football'
  | 'crown'
  | 'flame'
  | 'bolt'
  | 'gamepad'
  | 'sparkles'
  | 'play'
  | 'ticket'
  | 'camera'
  | 'headphones'
  | 'starburst'
  | 'verified'
  | 'confetti'
  | 'heart'
  | 'instagram'
  | 'location'
  | 'calendar'
  | 'music_note'
  | 'megaphone'
  | 'quote_marks'
  | 'arrow_curved'
  | 'rating_stars'
  | 'sun_rays'
  | 'globe'
  | 'qr_badge';

export interface LayerShadow {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

export interface LayerGlow {
  enabled: boolean;
  color: string;
  blur: number;
}

export interface LayerBorder {
  width: number;
  color: string;
}

export interface PosterBackground {
  mode: 'solid' | 'gradient' | 'image' | 'transparent';
  solidColor: string;
  gradientType: 'linear' | 'radial';
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  imageUrl?: string;
  imageBlur: number;
  imageBrightness: number;
  overlayColor: string;
  overlayOpacity: number;
}

export interface PosterLayer {
  id: string;
  type: 'text' | 'image' | 'shape' | 'sticker';
  name: string;
  x: number; // center x in canvas px
  y: number; // center y in canvas px
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  shadow: LayerShadow;
  glow: LayerGlow;
  border: LayerBorder;
  borderRadius: number;

  // Text fields
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800' | '900';
  italic?: boolean;
  uppercase?: boolean;
  letterSpacing?: number;
  lineHeight?: number;
  align?: 'left' | 'center' | 'right';
  color?: string;
  useGradientText?: boolean;
  gradientFrom?: string;
  gradientTo?: string;
  strokeColor?: string;
  strokeWidth?: number;
  bgColor?: string;
  bgOpacity?: number;
  bgPadding?: number;

  // Image fields
  src?: string;
  originalSrc?: string;
  fitMode?: 'cover' | 'contain';
  brightness?: number;
  contrast?: number;
  saturation?: number;
  bgRemoved?: boolean;
  bgRemoveColor?: string;
  bgRemoveTolerance?: number;

  // Shape fields
  shapeKind?: ShapeKind;
  fillColor?: string;
  useGradientFill?: boolean;

  // Sticker fields
  stickerId?: StickerIconId;
}

export interface PosterProject {
  id: string;
  name: string;
  category: PosterCategory;
  sizePreset: PosterSizePresetId;
  width: number;
  height: number;
  background: PosterBackground;
  layers: PosterLayer[];
  updatedAt: number;
}

export type PosterExportFormat = 'png' | 'jpg' | 'webp';
