import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Film,
  Image as ImageIcon,
  Magnet,
  Maximize,
  Music,
  Scissors,
  Snowflake,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MediaAsset, TimelineClip, TrackType } from '../types/editor';
import { formatShortTime } from '../utils/presets';

interface TimelineProps {
  clips: TimelineClip[];
  assets: MediaAsset[];
  currentTime: number;
  duration: number;
  selectedClipId: string | null;
  zoom: number; // pixels per second
  snapEnabled: boolean;
  onZoomChange: (zoom: number) => void;
  onToggleSnap: () => void;
  onSeek: (time: number) => void;
  onSelectClip: (id: string | null) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>, recordHistory?: boolean) => void;
  onSplitAtPlayhead: () => void;
  onFreezeFrame: () => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onDropAssetToTrack: (assetId: string, trackId: TrackType, startTime: number) => void;
}

const TRACK_CONFIG: Array<{
  id: TrackType;
  label: string;
  icon: React.ReactNode;
  heightClass: string;
  clipClass: string;
  selectedClass: string;
}> = [
  {
    id: 'text',
    label: 'Text',
    icon: <Type className="w-3.5 h-3.5 text-violet-400" />,
    heightClass: 'h-11',
    clipClass: 'bg-violet-950/85 border-violet-500/45 text-violet-100',
    selectedClass: 'border-violet-300 ring-1 ring-violet-400',
  },
  {
    id: 'overlay',
    label: 'Overlay',
    icon: <ImageIcon className="w-3.5 h-3.5 text-sky-400" />,
    heightClass: 'h-12',
    clipClass: 'bg-sky-950/80 border-sky-500/45 text-sky-100',
    selectedClass: 'border-sky-300 ring-1 ring-sky-400',
  },
  {
    id: 'video',
    label: 'Video',
    icon: <Film className="w-3.5 h-3.5 text-blue-400" />,
    heightClass: 'h-16',
    clipClass: 'bg-blue-950/80 border-blue-500/45 text-blue-50',
    selectedClass: 'border-blue-300 ring-1 ring-blue-400',
  },
  {
    id: 'audio',
    label: 'Audio',
    icon: <Music className="w-3.5 h-3.5 text-indigo-400" />,
    heightClass: 'h-12',
    clipClass: 'bg-indigo-950/80 border-indigo-500/45 text-indigo-100',
    selectedClass: 'border-indigo-300 ring-1 ring-indigo-400',
  },
];

export const Timeline: React.FC<TimelineProps> = ({
  clips,
  assets,
  currentTime,
  duration,
  selectedClipId,
  zoom,
  snapEnabled,
  onZoomChange,
  onToggleSnap,
  onSeek,
  onSelectClip,
  onUpdateClip,
  onSplitAtPlayhead,
  onFreezeFrame,
  onDeleteSelected,
  onDuplicateSelected,
  onDropAssetToTrack,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [interaction, setInteraction] = useState<{
    mode: 'move' | 'trim-left' | 'trim-right';
    clip: TimelineClip;
    startX: number;
  } | null>(null);

  const assetsMap = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const timelineTotalSec = Math.max(duration + 12, 30);
  const timelineWidthPx = Math.max(800, timelineTotalSec * zoom);

  // Ruler tick spacing adapts to zoom
  const tickStepSec = zoom >= 110 ? 1 : zoom >= 50 ? 2 : zoom >= 25 ? 5 : 10;
  const ticks = useMemo(() => {
    const arr: number[] = [];
    for (let s = 0; s <= timelineTotalSec; s += tickStepSec) {
      arr.push(s);
    }
    return arr;
  }, [timelineTotalSec, tickStepSec]);

  const clientXToTime = (clientX: number) => {
    const el = scrollContainerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    return Math.max(0, x / zoom);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(clientXToTime(e.clientX));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    onSeek(clientXToTime(e.clientX));
  };

  const handleRulerPointerUp = () => {
    setScrubbing(false);
  };

  const getSnapPoints = (excludeClipId: string) => {
    const points = [0, currentTime];
    clips.forEach((c) => {
      if (c.id !== excludeClipId) {
        points.push(c.startTime, c.startTime + c.duration);
      }
    });
    return points;
  };

  const snapTime = (t: number, points: number[]): number => {
    if (!snapEnabled) return t;
    const thresholdSec = 10 / zoom;
    for (const p of points) {
      if (Math.abs(t - p) < thresholdSec) return p;
    }
    return t;
  };

  const startClipInteraction = (
    e: React.PointerEvent,
    mode: 'move' | 'trim-left' | 'trim-right',
    clip: TimelineClip
  ) => {
    e.stopPropagation();
    onSelectClip(clip.id);
    setInteraction({ mode, clip: { ...clip }, startX: e.clientX });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleClipPointerMove = (e: React.PointerEvent) => {
    if (!interaction) return;
    const { mode, clip, startX } = interaction;
    const deltaSec = (e.clientX - startX) / zoom;
    const snapPoints = getSnapPoints(clip.id);

    if (mode === 'move') {
      let nextStart = Math.max(0, clip.startTime + deltaSec);
      nextStart = snapTime(nextStart, snapPoints);
      onUpdateClip(clip.id, { startTime: Number(nextStart.toFixed(3)) }, false);
    } else if (mode === 'trim-left') {
      const maxTrimRight = clip.startTime + clip.duration - 0.2;
      let nextStart = Math.max(0, Math.min(maxTrimRight, clip.startTime + deltaSec));
      nextStart = snapTime(nextStart, snapPoints);
      const actualDelta = nextStart - clip.startTime;

      const isBoundedMedia = clip.trackId === 'video' || clip.trackId === 'audio';
      const minSrcStart = 0;
      let nextSourceStart = clip.sourceStart + actualDelta * clip.speed;
      if (isBoundedMedia && nextSourceStart < minSrcStart) {
        nextSourceStart = 0;
        const clampedDelta = (0 - clip.sourceStart) / clip.speed;
        nextStart = clip.startTime + clampedDelta;
      }
      const nextDuration = Math.max(0.2, clip.duration - (nextStart - clip.startTime));

      onUpdateClip(
        clip.id,
        {
          startTime: Number(nextStart.toFixed(3)),
          duration: Number(nextDuration.toFixed(3)),
          sourceStart: Number(Math.max(0, nextSourceStart).toFixed(3)),
        },
        false
      );
    } else if (mode === 'trim-right') {
      let nextEnd = Math.max(clip.startTime + 0.2, clip.startTime + clip.duration + deltaSec);
      nextEnd = snapTime(nextEnd, snapPoints);
      let nextDur = Math.max(0.2, nextEnd - clip.startTime);

      if (clip.trackId === 'video' || clip.trackId === 'audio') {
        const maxSourceRemaining = Math.max(0.2, (clip.sourceDuration - clip.sourceStart) / clip.speed);
        nextDur = Math.min(nextDur, maxSourceRemaining);
      }

      onUpdateClip(clip.id, { duration: Number(nextDur.toFixed(3)) }, false);
    }
  };

  const endClipInteraction = () => {
    if (interaction) {
      // Commit final state to undo history
      const latest = clips.find((c) => c.id === interaction.clip.id);
      if (latest) {
        onUpdateClip(latest.id, { startTime: latest.startTime, duration: latest.duration }, true);
      }
      setInteraction(null);
    }
  };

  const canSplit = useMemo(() => {
    const target = selectedClipId
      ? clips.find((c) => c.id === selectedClipId)
      : clips.find((c) => currentTime > c.startTime + 0.1 && currentTime < c.startTime + c.duration - 0.1);
    if (!target) return false;
    return currentTime > target.startTime + 0.1 && currentTime < target.startTime + target.duration - 0.1;
  }, [clips, selectedClipId, currentTime]);

  const handleFitZoom = () => {
    const el = scrollContainerRef.current;
    if (!el || duration <= 0) {
      onZoomChange(60);
      return;
    }
    const targetZoom = Math.max(18, Math.min(180, (el.clientWidth - 60) / Math.max(5, duration)));
    onZoomChange(Math.round(targetZoom));
  };

  return (
    <div className="flex flex-col h-full bg-[#0C0D12] border-t border-[#232635] select-none">
      {/* Timeline Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[#232635] bg-[#11131B] shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            disabled={!canSplit}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#191C28] hover:bg-[#24283A] text-slate-200 border border-[#2B2F42] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            title="Split clip at playhead (S)"
          >
            <Scissors className="w-3.5 h-3.5 text-violet-400" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={onFreezeFrame}
            disabled={clips.length === 0}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#191C28] hover:bg-[#24283A] text-slate-200 border border-[#2B2F42] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            title="Freeze current video frame for 2.5s"
          >
            <Snowflake className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Freeze</span>
          </button>

          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedClipId}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#191C28] hover:bg-[#24283A] text-slate-200 border border-[#2B2F42] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            title="Duplicate selected clip"
          >
            <Copy className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>

          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedClipId}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#191C28] hover:bg-rose-950/60 hover:text-rose-300 hover:border-rose-500/40 text-slate-200 border border-[#2B2F42] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            title="Delete selected clip (Delete)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>

          <div className="h-4 w-px bg-[#252838] mx-1" />

          <button
            type="button"
            onClick={onToggleSnap}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              snapEnabled
                ? 'bg-violet-500/15 border-violet-500/45 text-violet-300'
                : 'bg-[#191C28] border-[#2B2F42] text-slate-400 hover:text-slate-200'
            }`}
            title="Magnetic snapping"
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Snap</span>
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(15, zoom - 15))}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1D2030] cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={15}
            max={200}
            step={5}
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="studio-slider w-20 sm:w-28"
            aria-label="Timeline zoom"
          />
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(200, zoom + 15))}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1D2030] cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitZoom}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1D2030] cursor-pointer"
            title="Fit timeline to view"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Multi-Track Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Track Headers */}
        <div className="w-24 sm:w-28 shrink-0 bg-[#10121A] border-r border-[#232635] flex flex-col">
          <div className="h-7 border-b border-[#232635] flex items-center px-2.5 text-[11px] font-medium text-slate-500">
            Tracks
          </div>
          {TRACK_CONFIG.map((track) => (
            <div
              key={track.id}
              className={`${track.heightClass} border-b border-[#1D202C] flex items-center gap-2 px-2.5 text-xs font-medium text-slate-300`}
            >
              {track.icon}
              <span className="truncate">{track.label}</span>
            </div>
          ))}
        </div>

        {/* Right Timeline Lanes + Playhead */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-x-auto overflow-y-auto relative bg-[#0A0B0F]"
        >
          <div style={{ width: `${timelineWidthPx}px` }} className="relative min-h-full">
            {/* Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              className="h-7 border-b border-[#232635] bg-[#11131B] relative cursor-ew-resize sticky top-0 z-20"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * zoom}px` }}
                  className="absolute top-0 bottom-0 flex flex-col justify-end pointer-events-none"
                >
                  <span className="text-[10px] font-mono-tabular text-slate-400 pl-1 pb-0.5">
                    {formatShortTime(sec)}
                  </span>
                  <div className="w-px h-2 bg-[#34394E]" />
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {TRACK_CONFIG.map((track) => {
              const trackClips = clips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const assetId = e.dataTransfer.getData('application/framecut-asset');
                    if (assetId) {
                      const dropTime = clientXToTime(e.clientX);
                      onDropAssetToTrack(assetId, track.id, Number(dropTime.toFixed(2)));
                    }
                  }}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      onSelectClip(null);
                      onSeek(clientXToTime(e.clientX));
                    }
                  }}
                  className={`${track.heightClass} border-b border-[#181A24] relative bg-[#0B0C11] hover:bg-[#0D0F16] transition-colors`}
                >
                  {trackClips.map((clip) => {
                    const leftPx = clip.startTime * zoom;
                    const widthPx = Math.max(24, clip.duration * zoom);
                    const isSelected = clip.id === selectedClipId;
                    const asset = clip.mediaId ? assetsMap.get(clip.mediaId) : undefined;

                    return (
                      <div
                        key={clip.id}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        onPointerDown={(e) => startClipInteraction(e, 'move', clip)}
                        onPointerMove={handleClipPointerMove}
                        onPointerUp={endClipInteraction}
                        className={`group absolute top-1 bottom-1 rounded-md border overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
                          track.clipClass
                        } ${isSelected ? track.selectedClass : ''}`}
                      >
                        {/* Thumbnail background for video & overlay */}
                        {asset?.thumbnailUrl && (clip.trackId === 'video' || clip.trackId === 'overlay') && (
                          <div
                            className="absolute inset-0 opacity-30 bg-repeat-x bg-contain pointer-events-none"
                            style={{ backgroundImage: `url(${asset.thumbnailUrl})` }}
                          />
                        )}

                        {/* Waveform bars for audio */}
                        {clip.trackId === 'audio' && asset?.waveform && (
                          <div className="absolute inset-0 flex items-center gap-0.5 px-1.5 opacity-45 pointer-events-none">
                            {asset.waveform.map((peak, i) => (
                              <div
                                key={i}
                                className="flex-1 bg-indigo-300 rounded-full min-w-[2px]"
                                style={{ height: `${Math.round(peak * 78)}%` }}
                              />
                            ))}
                          </div>
                        )}

                        {/* Clip Label */}
                        <div className="relative z-10 flex items-center justify-between gap-1 px-2 h-full pointer-events-none">
                          <span className="text-[11px] font-medium truncate">
                            {clip.trackId === 'text' ? clip.text || clip.name : clip.name}
                          </span>
                          {clip.speed !== 1 && (
                            <span className="text-[10px] font-mono-tabular text-amber-300 shrink-0">
                              {clip.speed}x
                            </span>
                          )}
                        </div>

                        {/* Left Trim Handle */}
                        <div
                          onPointerDown={(e) => startClipInteraction(e, 'trim-left', clip)}
                          onPointerMove={handleClipPointerMove}
                          onPointerUp={endClipInteraction}
                          className="absolute left-0 top-0 bottom-0 w-2 bg-white/10 hover:bg-violet-400 cursor-ew-resize z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Drag to trim start"
                        >
                          <div className="w-0.5 h-3.5 bg-white/80 rounded-full" />
                        </div>

                        {/* Right Trim Handle */}
                        <div
                          onPointerDown={(e) => startClipInteraction(e, 'trim-right', clip)}
                          onPointerMove={handleClipPointerMove}
                          onPointerUp={endClipInteraction}
                          className="absolute right-0 top-0 bottom-0 w-2 bg-white/10 hover:bg-violet-400 cursor-ew-resize z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Drag to trim end"
                        >
                          <div className="w-0.5 h-3.5 bg-white/80 rounded-full" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Playhead Needle */}
            <div
              style={{ transform: `translateX(${currentTime * zoom}px)` }}
              className="absolute top-0 bottom-0 left-0 w-px bg-violet-400 z-30 pointer-events-none"
            >
              <div className="w-3 h-3.5 -ml-[5.5px] bg-violet-500 rounded-b-sm shadow-md border border-white/60" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
