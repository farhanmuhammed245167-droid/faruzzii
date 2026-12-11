import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  FlipHorizontal2,
  FlipVertical2,
  Gauge,
  Move,
  RotateCcw,
  Sliders,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AspectRatioPreset,
  BlendModeType,
  ClipAnimationIn,
  ClipAnimationOut,
  ColorAdjustments,
  TextAnimation,
  TimelineClip,
  VoiceEffectType,
} from '../types/editor';
import {
  BLEND_MODES,
  CLIP_ANIMATIONS_IN,
  CLIP_ANIMATIONS_OUT,
  DEFAULT_ADJUSTMENTS,
  TEXT_ANIMATIONS,
  VOICE_EFFECTS,
} from '../utils/presets';

interface InspectorPanelProps {
  selectedClip: TimelineClip | null;
  aspectRatio: AspectRatioPreset;
  totalDuration: number;
  clipCount: number;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>, recordHistory?: boolean) => void;
}

const SPEED_PRESETS = [0.25, 0.5, 1, 1.5, 2, 3, 4];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedClip,
  aspectRatio,
  totalDuration,
  clipCount,
  onUpdateClip,
}) => {
  const [section, setSection] = useState<'adjust' | 'transform' | 'audio'>('adjust');

  if (!selectedClip) {
    return (
      <aside className="w-full lg:w-72 xl:w-80 bg-[#0E0F15] border-l border-[#232635] p-4 flex flex-col justify-between shrink-0 overflow-y-auto">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-white">Inspector</h2>
          <div className="p-4 rounded-lg bg-[#141620] border border-[#232635] space-y-2">
            <div className="text-xs font-medium text-slate-200">No clip selected</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Click any video, audio, overlay, or text clip on the timeline to adjust CapCut animations, chroma key, blend modes, color grading, speed, or voice effects.
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#202332]">
            <div className="text-xs font-medium text-slate-400">Project Summary</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#141620] border border-[#222536]">
                <div className="text-slate-500 text-[11px]">Format</div>
                <div className="text-slate-200 font-semibold mt-0.5 font-mono-tabular">
                  {aspectRatio}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#141620] border border-[#222536]">
                <div className="text-slate-500 text-[11px]">Duration</div>
                <div className="text-slate-200 font-semibold mt-0.5 font-mono-tabular">
                  {totalDuration.toFixed(1)}s
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#141620] border border-[#222536] col-span-2">
                <div className="text-slate-500 text-[11px]">Timeline Clips</div>
                <div className="text-slate-200 font-semibold mt-0.5 font-mono-tabular">
                  {clipCount} active {clipCount === 1 ? 'clip' : 'clips'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 pt-4 border-t border-[#1D202E] space-y-1">
          <div>Shortcuts: Space Play/Pause · S Split</div>
          <div>Ctrl+Z Undo · Delete Remove Clip</div>
        </div>
      </aside>
    );
  }

  const updateAdjustment = (key: keyof ColorAdjustments, value: number) => {
    onUpdateClip(
      selectedClip.id,
      {
        adjustments: {
          ...selectedClip.adjustments,
          [key]: value,
        },
      },
      true
    );
  };

  const handleSpeedChange = (newSpeed: number) => {
    const clamped = Math.max(0.25, Math.min(4, newSpeed));
    const currentSourceUsed = selectedClip.duration * selectedClip.speed;
    const maxAvail = Math.max(0.2, selectedClip.sourceDuration - selectedClip.sourceStart);
    const boundedSourceUsed = Math.min(currentSourceUsed, maxAvail);
    const newDuration = Math.max(0.2, Number((boundedSourceUsed / clamped).toFixed(2)));
    onUpdateClip(
      selectedClip.id,
      {
        speed: clamped,
        duration: newDuration,
      },
      true
    );
  };

  return (
    <aside className="w-full lg:w-72 xl:w-80 bg-[#0E0F15] border-l border-[#232635] flex flex-col shrink-0 overflow-y-auto">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#232635] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[11px] text-violet-400 font-medium capitalize">
            {selectedClip.trackId} Clip
          </div>
          <div className="text-sm font-semibold text-white truncate">{selectedClip.name}</div>
        </div>
        <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
          {selectedClip.duration.toFixed(1)}s
        </span>
      </div>

      {/* TEXT CLIP INSPECTOR */}
      {selectedClip.trackId === 'text' && (
        <div className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-violet-400" />
              <span>Text Content</span>
            </label>
            <textarea
              rows={3}
              value={selectedClip.text || ''}
              onChange={(e) => onUpdateClip(selectedClip.id, { text: e.target.value }, true)}
              className="w-full rounded-lg bg-[#151823] border border-[#2A2F42] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500 resize-none"
              placeholder="Type your title or caption..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Font</label>
              <select
                value={selectedClip.fontFamily || 'Plus Jakarta Sans'}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { fontFamily: e.target.value }, true)
                }
                className="w-full rounded-md bg-[#151823] border border-[#2A2F42] px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta</option>
                <option value="Montserrat">Montserrat Bold</option>
                <option value="Anton">Anton Impact</option>
                <option value="Bebas Neue">Bebas Neue</option>
                <option value="Oswald">Oswald</option>
                <option value="Noto Sans Malayalam">Malayalam</option>
                <option value="Playfair Display">Playfair Serif</option>
                <option value="JetBrains Mono">JetBrains Mono</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Animation</label>
              <select
                value={selectedClip.animation || 'none'}
                onChange={(e) =>
                  onUpdateClip(
                    selectedClip.id,
                    { animation: e.target.value as TextAnimation },
                    true
                  )
                }
                className="w-full rounded-md bg-[#151823] border border-[#2A2F42] px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
              >
                {TEXT_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Font Size</span>
              <span className="font-mono-tabular text-slate-200">{selectedClip.fontSize || 48}px</span>
            </div>
            <input
              type="range"
              min={18}
              max={120}
              step={2}
              value={selectedClip.fontSize || 48}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, { fontSize: Number(e.target.value) }, true)
              }
              className="studio-slider w-full"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#151823] p-1 rounded-md border border-[#262A3C]">
              {(['left', 'center', 'right'] as const).map((al) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => onUpdateClip(selectedClip.id, { align: al }, true)}
                  className={`p-1.5 rounded cursor-pointer ${
                    selectedClip.align === al
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {al === 'left' ? (
                    <AlignLeft className="w-3.5 h-3.5" />
                  ) : al === 'center' ? (
                    <AlignCenter className="w-3.5 h-3.5" />
                  ) : (
                    <AlignRight className="w-3.5 h-3.5" />
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                onUpdateClip(selectedClip.id, { italic: !selectedClip.italic }, true)
              }
              className={`px-2.5 py-1.5 rounded-md border text-xs italic font-semibold cursor-pointer ${
                selectedClip.italic
                  ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                  : 'bg-[#151823] border-[#262A3C] text-slate-400'
              }`}
            >
              I
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateClip(selectedClip.id, { shadow: !selectedClip.shadow }, true)
              }
              className={`px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                selectedClip.shadow
                  ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                  : 'bg-[#151823] border-[#262A3C] text-slate-400'
              }`}
            >
              Shadow
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center justify-between p-2 rounded-lg bg-[#151823] border border-[#262A3C] text-xs text-slate-300 cursor-pointer">
              <span>Text</span>
              <input
                type="color"
                value={selectedClip.color || '#ffffff'}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { color: e.target.value }, true)
                }
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between p-2 rounded-lg bg-[#151823] border border-[#262A3C] text-xs text-slate-300 cursor-pointer">
              <span>Stroke</span>
              <input
                type="color"
                value={selectedClip.strokeColor || '#000000'}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { strokeColor: e.target.value }, true)
                }
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between p-2 rounded-lg bg-[#151823] border border-[#262A3C] text-xs text-slate-300 cursor-pointer">
              <span>Box</span>
              <input
                type="color"
                value={selectedClip.backgroundColor || '#000000'}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { backgroundColor: e.target.value }, true)
                }
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between p-2 rounded-lg bg-[#151823] border border-[#262A3C] text-xs text-slate-300 cursor-pointer">
              <span>Glow</span>
              <input
                type="color"
                value={selectedClip.glowColor || '#a855f7'}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { glowColor: e.target.value }, true)
                }
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Outline Stroke</span>
              <span className="font-mono-tabular text-slate-200">
                {selectedClip.strokeWidth ?? 0}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={selectedClip.strokeWidth ?? 0}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, { strokeWidth: Number(e.target.value) }, true)
              }
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Neon Glow</span>
              <span className="font-mono-tabular text-slate-200">
                {selectedClip.glowBlur ?? 0}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={36}
              step={2}
              value={selectedClip.glowBlur ?? 0}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, { glowBlur: Number(e.target.value) }, true)
              }
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Box Opacity</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round((selectedClip.backgroundOpacity || 0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={selectedClip.backgroundOpacity ?? 0}
              onChange={(e) =>
                onUpdateClip(
                  selectedClip.id,
                  { backgroundOpacity: parseFloat(e.target.value) },
                  true
                )
              }
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-[#202332]">
            <div className="text-xs font-medium text-slate-400">Position</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>X</span>
                  <span className="font-mono-tabular">{Math.round(selectedClip.x * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  value={selectedClip.x}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, { x: parseFloat(e.target.value) }, true)
                  }
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Y</span>
                  <span className="font-mono-tabular">{Math.round(selectedClip.y * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  value={selectedClip.y}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, { y: parseFloat(e.target.value) }, true)
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AUDIO CLIP INSPECTOR */}
      {selectedClip.trackId === 'audio' && (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">Track Volume</span>
            <button
              type="button"
              onClick={() =>
                onUpdateClip(selectedClip.id, { muted: !selectedClip.muted }, true)
              }
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                selectedClip.muted
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#151823] border-[#262A3C] text-slate-300'
              }`}
            >
              {selectedClip.muted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>{selectedClip.muted ? 'Muted' : 'Active'}</span>
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Gain</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(selectedClip.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={selectedClip.volume}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, { volume: parseFloat(e.target.value) }, true)
              }
              className="studio-slider w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Fade In</span>
                <span className="font-mono-tabular">{selectedClip.fadeIn.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={selectedClip.fadeIn}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { fadeIn: parseFloat(e.target.value) }, true)
                }
                className="studio-slider w-full"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Fade Out</span>
                <span className="font-mono-tabular">{selectedClip.fadeOut.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={selectedClip.fadeOut}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, { fadeOut: parseFloat(e.target.value) }, true)
                }
                className="studio-slider w-full"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#202332]">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Playback Speed</span>
              <span className="font-mono-tabular text-violet-300">{selectedClip.speed}x</span>
            </div>
            <input
              type="range"
              min={0.25}
              max={4}
              step={0.05}
              value={selectedClip.speed}
              onChange={(e) => handleSpeedChange(parseFloat(e.target.value))}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-[#202332]">
            <div className="text-xs font-medium text-slate-300">Voice Effects (Export)</div>
            <div className="grid grid-cols-2 gap-1.5">
              {VOICE_EFFECTS.map((vf) => (
                <button
                  key={vf.id}
                  type="button"
                  onClick={() =>
                    onUpdateClip(selectedClip.id, { voiceEffect: vf.id as VoiceEffectType }, true)
                  }
                  className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    (selectedClip.voiceEffect || 'none') === vf.id
                      ? 'bg-violet-600/25 border-violet-500 text-white'
                      : 'bg-[#151823] border-[#25293A] text-slate-300'
                  }`}
                >
                  <div className="text-xs font-semibold">{vf.name}</div>
                  <div className="text-[10px] text-slate-400">{vf.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIDEO & IMAGE OVERLAY INSPECTOR */}
      {(selectedClip.trackId === 'video' || selectedClip.trackId === 'overlay') && (
        <div className="flex flex-col flex-1">
          {/* Sub-Tabs */}
          <div className="grid grid-cols-3 gap-1 p-2 border-b border-[#202332] bg-[#11131B]">
            <button
              type="button"
              onClick={() => setSection('adjust')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                section === 'adjust'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Color</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('transform')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                section === 'transform'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              <span>Motion</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('audio')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                section === 'audio'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>Speed</span>
            </button>
          </div>

          <div className="p-4 space-y-4">
            {section === 'adjust' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">Color Grading</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        selectedClip.id,
                        { adjustments: { ...DEFAULT_ADJUSTMENTS } },
                        true
                      )
                    }
                    className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-violet-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {(
                  [
                    { key: 'brightness', label: 'Brightness', min: -80, max: 80 },
                    { key: 'contrast', label: 'Contrast', min: -80, max: 100 },
                    { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
                    { key: 'exposure', label: 'Exposure', min: -80, max: 80 },
                    { key: 'hue', label: 'Temperature / Hue', min: -180, max: 180 },
                    { key: 'blur', label: 'Blur', min: 0, max: 15 },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>{item.label}</span>
                      <span className="font-mono-tabular text-slate-200">
                        {selectedClip.adjustments[item.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={item.min}
                      max={item.max}
                      step={1}
                      value={selectedClip.adjustments[item.key]}
                      onChange={(e) => updateAdjustment(item.key, Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>
                ))}
              </>
            )}

            {section === 'transform' && (
              <>
                {/* Flip / Mirror Controls */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, { flipH: !selectedClip.flipH }, true)
                    }
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      selectedClip.flipH
                        ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                        : 'bg-[#151823] border-[#25293A] text-slate-300 hover:border-[#3A405B]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Mirror H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, { flipV: !selectedClip.flipV }, true)
                    }
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      selectedClip.flipV
                        ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                        : 'bg-[#151823] border-[#25293A] text-slate-300 hover:border-[#3A405B]'
                    }`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                    <span>Flip V</span>
                  </button>
                </div>

                {selectedClip.trackId === 'video' && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">Frame Fit</div>
                    <div className="grid grid-cols-2 gap-1.5 bg-[#151823] p-1 rounded-lg border border-[#25293A]">
                      {(['contain', 'cover'] as const).map((fm) => (
                        <button
                          key={fm}
                          type="button"
                          onClick={() =>
                            onUpdateClip(selectedClip.id, { fitMode: fm }, true)
                          }
                          className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                            selectedClip.fitMode === fm
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {fm === 'contain' ? 'Fit Frame' : 'Fill / Crop'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* CapCut Clip In / Out Animation */}
                <div className="space-y-2 pt-2 border-t border-[#202332]">
                  <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    <span>Clip Animations</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">In Animation</label>
                      <select
                        value={selectedClip.animIn || 'none'}
                        onChange={(e) =>
                          onUpdateClip(
                            selectedClip.id,
                            { animIn: e.target.value as ClipAnimationIn },
                            true
                          )
                        }
                        className="w-full rounded-md bg-[#151823] border border-[#2A2F42] px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
                      >
                        {CLIP_ANIMATIONS_IN.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">Out Animation</label>
                      <select
                        value={selectedClip.animOut || 'none'}
                        onChange={(e) =>
                          onUpdateClip(
                            selectedClip.id,
                            { animOut: e.target.value as ClipAnimationOut },
                            true
                          )
                        }
                        className="w-full rounded-md bg-[#151823] border border-[#2A2F42] px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
                      >
                        {CLIP_ANIMATIONS_OUT.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Blend Mode (Splice) */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-400">Blend / Splice Mode</label>
                  <select
                    value={selectedClip.blendMode || 'source-over'}
                    onChange={(e) =>
                      onUpdateClip(
                        selectedClip.id,
                        { blendMode: e.target.value as BlendModeType },
                        true
                      )
                    }
                    className="w-full rounded-md bg-[#151823] border border-[#2A2F42] px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
                  >
                    {BLEND_MODES.map((bm) => (
                      <option key={bm.id} value={bm.id}>
                        {bm.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Chroma Key (Green Screen Removal) */}
                <div className="space-y-2 pt-2 border-t border-[#202332]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">Chroma Key Cutout</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(
                          selectedClip.id,
                          {
                            chromaKeyEnabled: !selectedClip.chromaKeyEnabled,
                            chromaKeyColor: selectedClip.chromaKeyColor || '#00ff00',
                            chromaKeySimilarity: selectedClip.chromaKeySimilarity ?? 55,
                          },
                          true
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                        selectedClip.chromaKeyEnabled
                          ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                          : 'bg-[#151823] border-[#262A3C] text-slate-400'
                      }`}
                    >
                      {selectedClip.chromaKeyEnabled ? 'Active' : 'Enable'}
                    </button>
                  </div>
                  {selectedClip.chromaKeyEnabled && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">Key Color</span>
                        <div className="flex items-center gap-1.5">
                          {['#00ff00', '#0000ff', '#000000'].map((presetCol) => (
                            <button
                              key={presetCol}
                              type="button"
                              onClick={() =>
                                onUpdateClip(selectedClip.id, { chromaKeyColor: presetCol }, true)
                              }
                              className="w-5 h-5 rounded border border-white/30 cursor-pointer"
                              style={{ backgroundColor: presetCol }}
                              title={`Select ${presetCol}`}
                            />
                          ))}
                          <input
                            type="color"
                            value={selectedClip.chromaKeyColor || '#00ff00'}
                            onChange={(e) =>
                              onUpdateClip(selectedClip.id, { chromaKeyColor: e.target.value }, true)
                            }
                            className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                          <span>Similarity</span>
                          <span className="font-mono-tabular">
                            {selectedClip.chromaKeySimilarity ?? 55}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={130}
                          step={5}
                          value={selectedClip.chromaKeySimilarity ?? 55}
                          onChange={(e) =>
                            onUpdateClip(
                              selectedClip.id,
                              { chromaKeySimilarity: Number(e.target.value) },
                              true
                            )
                          }
                          className="studio-slider w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1 pt-2 border-t border-[#202332]">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Scale</span>
                    <span className="font-mono-tabular text-slate-200">
                      {Math.round(selectedClip.scale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    value={selectedClip.scale}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, { scale: parseFloat(e.target.value) }, true)
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Pos X</span>
                      <span className="font-mono-tabular">{Math.round(selectedClip.x * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={selectedClip.x}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, { x: parseFloat(e.target.value) }, true)
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Pos Y</span>
                      <span className="font-mono-tabular">{Math.round(selectedClip.y * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={selectedClip.y}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, { y: parseFloat(e.target.value) }, true)
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Rotation</span>
                    <span className="font-mono-tabular text-slate-200">{selectedClip.rotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={selectedClip.rotation}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, { rotation: Number(e.target.value) }, true)
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Opacity</span>
                    <span className="font-mono-tabular text-slate-200">
                      {Math.round(selectedClip.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={selectedClip.opacity}
                    onChange={(e) =>
                      onUpdateClip(
                        selectedClip.id,
                        { opacity: parseFloat(e.target.value) },
                        true
                      )
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Corner Radius</span>
                    <span className="font-mono-tabular text-slate-200">
                      {selectedClip.borderRadius}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={120}
                    step={2}
                    value={selectedClip.borderRadius}
                    onChange={(e) =>
                      onUpdateClip(
                        selectedClip.id,
                        { borderRadius: Number(e.target.value) },
                        true
                      )
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </>
            )}

            {section === 'audio' && (
              <>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Playback Speed</span>
                    <span className="font-mono-tabular text-violet-300 font-semibold">
                      {selectedClip.speed}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={4}
                    step={0.05}
                    value={selectedClip.speed}
                    onChange={(e) => handleSpeedChange(parseFloat(e.target.value))}
                    className="studio-slider w-full"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    {SPEED_PRESETS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => handleSpeedChange(sp)}
                        className={`px-2 py-1 rounded text-[11px] font-mono-tabular cursor-pointer ${
                          Math.abs(selectedClip.speed - sp) < 0.02
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#151823] text-slate-400 hover:text-white border border-[#25293A]'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>

                {selectedClip.trackId === 'video' && (
                  <div className="space-y-3 pt-3 border-t border-[#202332]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">Clip Audio</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClip(selectedClip.id, { muted: !selectedClip.muted }, true)
                        }
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                          selectedClip.muted
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                            : 'bg-[#151823] border-[#262A3C] text-slate-300'
                        }`}
                      >
                        {selectedClip.muted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>{selectedClip.muted ? 'Muted' : 'Sound On'}</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>Clip Volume</span>
                        <span className="font-mono-tabular text-slate-200">
                          {Math.round(selectedClip.volume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selectedClip.volume}
                        onChange={(e) =>
                          onUpdateClip(
                            selectedClip.id,
                            { volume: parseFloat(e.target.value) },
                            true
                          )
                        }
                        className="studio-slider w-full"
                      />
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-[#202332]">
                      <div className="text-xs font-medium text-slate-300">
                        Voice Effect (Export)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {VOICE_EFFECTS.map((vf) => (
                          <button
                            key={vf.id}
                            type="button"
                            onClick={() =>
                              onUpdateClip(
                                selectedClip.id,
                                { voiceEffect: vf.id as VoiceEffectType },
                                true
                              )
                            }
                            className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                              (selectedClip.voiceEffect || 'none') === vf.id
                                ? 'bg-violet-600/25 border-violet-500 text-white'
                                : 'bg-[#151823] border-[#25293A] text-slate-300'
                            }`}
                          >
                            <div className="text-xs font-semibold">{vf.name}</div>
                            <div className="text-[10px] text-slate-400">{vf.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
