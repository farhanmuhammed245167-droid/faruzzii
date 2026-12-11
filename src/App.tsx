import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Undo2,
  Upload,
} from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { HomePage } from './components/HomePage';
import { InspectorPanel } from './components/InspectorPanel';
import { LeftSidebar } from './components/LeftSidebar';
import { PosterStudio } from './components/PosterStudio';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ShortsStudioPanel } from './components/ShortsStudio';
import { Timeline } from './components/Timeline';
import { VideoPreview } from './components/VideoPreview';
import {
  AspectRatioPreset,
  EffectPresetId,
  FilterPresetId,
  MediaAsset,
  ProjectState,
  SidebarTab,
  TimelineClip,
  TrackType,
  TransitionType,
} from './types/editor';
import {
  generateBuiltInAudioTrack,
  generateCanvaVideoElementImage,
  generateCapCutStickerImage,
  generateSampleDemoVideo,
  generateSampleOverlayImage,
  processMediaFile,
} from './utils/mediaLoader';
import {
  CanvaVideoElementDef,
  CapCutStickerDef,
  DEFAULT_ADJUSTMENTS,
  TextTemplate,
} from './utils/presets';
import {
  clearProjectAndMediaDB,
  deleteMediaFromDB,
  loadAllMediaFromDB,
  loadProjectLocally,
  saveMediaAssetToDB,
  saveProjectLocally,
} from './utils/storage';
import {
  generateShortsCardAsset,
  makeCaptionClip,
  ShortsDurationTarget,
  ShortsTemplateDef,
  VerticalPlatform,
} from './utils/shortsHelpers';

const createInitialProject = (): ProjectState => ({
  id: 'active_project',
  name: 'Untitled Project',
  aspectRatio: '16:9',
  fps: 30,
  shortsSafeZone: true,
  blurBackgroundFill: true,
  clips: [],
  updatedAt: Date.now(),
});

function createClipFromAsset(
  asset: MediaAsset,
  startTime: number,
  overrideTrack?: TrackType
): TimelineClip {
  const trackId: TrackType =
    overrideTrack ||
    (asset.type === 'video' ? 'video' : asset.type === 'audio' ? 'audio' : 'overlay');

  return {
    id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    trackId,
    name: asset.name,
    mediaId: asset.id,
    startTime,
    duration: asset.duration,
    sourceStart: 0,
    sourceDuration: asset.duration,
    speed: 1,
    muted: false,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    transitionIn: 'none',
    transitionDuration: 0.5,
    fitMode: 'contain',
    x: 0.5,
    y: trackId === 'overlay' ? 0.3 : 0.5,
    scale: trackId === 'overlay' ? 0.7 : 1,
    rotation: 0,
    opacity: 1,
    borderRadius: 0,
    filter: 'none',
    effect: 'none',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
  };
}

export default function App() {
  const [project, setProject] = useState<ProjectState>(createInitialProject);
  const [historyPast, setHistoryPast] = useState<ProjectState[]>([]);
  const [historyFuture, setHistoryFuture] = useState<ProjectState[]>([]);

  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SidebarTab>('media');
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoom, setZoom] = useState(70);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [masterVolume, setMasterVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isGeneratingAsset, setIsGeneratingAsset] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showLeftMobile, setShowLeftMobile] = useState(false);
  const [showRightMobile, setShowRightMobile] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [shortsTargetDuration, setShortsTargetDuration] = useState<ShortsDurationTarget>(30);
  const [viewMode, setViewMode] = useState<'home' | 'editor' | 'reels' | 'shorts' | 'poster'>(() => {
    if (typeof window === 'undefined') return 'home';
    if (window.location.pathname === '/editor') return 'editor';
    if (window.location.pathname === '/reels') return 'reels';
    if (window.location.pathname === '/shorts') return 'shorts';
    if (window.location.pathname === '/poster') return 'poster';
    return 'home';
  });
  const [verticalPlatform, setVerticalPlatform] = useState<VerticalPlatform>(() =>
    typeof window !== 'undefined' && window.location.pathname === '/reels' ? 'reels' : 'shorts'
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileAccept, setFileAccept] = useState('video/*,audio/*,image/*');

  // Sync canonical and OpenGraph URL dynamically for SEO
  useEffect(() => {
    const currentUrl = window.location.origin + window.location.pathname;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', currentUrl);
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', currentUrl);
  }, [viewMode]);

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname;
      const next =
        p === '/editor'
          ? 'editor'
          : p === '/reels'
            ? 'reels'
            : p === '/shorts'
              ? 'shorts'
              : p === '/poster'
                ? 'poster'
                : 'home';
      setViewMode(next);
      if (next === 'reels') setVerticalPlatform('reels');
      else if (next === 'shorts') setVerticalPlatform('shorts');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Restore saved project and media blobs from IndexedDB / localStorage on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const [savedProj, savedMedia] = await Promise.all([
        loadProjectLocally(),
        loadAllMediaFromDB(),
      ]);
      if (!active) return;

      if (savedMedia.length > 0) {
        setAssets(savedMedia.map((m) => m.asset));
      }
      if (savedProj) {
        setProject(savedProj);
      }
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Auto-save project locally whenever project state updates
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      saveProjectLocally({ ...project, updatedAt: Date.now() });
    }, 250);
    return () => clearTimeout(timer);
  }, [project, hydrated]);

  const totalDuration = useMemo(() => {
    if (project.clips.length === 0) return 0;
    return Math.max(...project.clips.map((c) => c.startTime + c.duration));
  }, [project.clips]);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) || null,
    [project.clips, selectedClipId]
  );

  // Commit project mutation with Undo/Redo history
  const commitProjectChange = useCallback(
    (updater: (prev: ProjectState) => ProjectState, recordHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (recordHistory) {
          setHistoryPast((past) => [...past.slice(-39), prev]);
          setHistoryFuture([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((past) => past.slice(0, -1));
    setHistoryFuture((future) => [project, ...future]);
    setProject(previous);
  }, [historyPast, project]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((future) => future.slice(1));
    setHistoryPast((past) => [...past, project]);
    setProject(next);
  }, [historyFuture, project]);

  const getTrackAppendTime = useCallback(
    (trackId: TrackType, clips: TimelineClip[]) => {
      const sameTrack = clips.filter((c) => c.trackId === trackId);
      if (sameTrack.length === 0) return 0;
      return Math.max(...sameTrack.map((c) => c.startTime + c.duration));
    },
    []
  );

  const handleAddAssetToTimeline = useCallback(
    (asset: MediaAsset, trackOverride?: TrackType, explicitStart?: number) => {
      const targetTrack: TrackType =
        trackOverride ||
        (asset.type === 'video' ? 'video' : asset.type === 'audio' ? 'audio' : 'overlay');

      let createdId = '';
      commitProjectChange((prev) => {
        const start =
          explicitStart !== undefined
            ? explicitStart
            : targetTrack === 'overlay'
            ? currentTime
            : getTrackAppendTime(targetTrack, prev.clips);

        const newClip = createClipFromAsset(asset, start, targetTrack);
        createdId = newClip.id;
        return {
          ...prev,
          clips: [...prev.clips, newClip],
        };
      }, true);

      if (createdId) setSelectedClipId(createdId);
      showToast(`Added "${asset.name}" to ${targetTrack} track`);
    },
    [commitProjectChange, currentTime, getTrackAppendTime, showToast]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList);
      for (const file of files) {
        try {
          const { asset, blob } = await processMediaFile(file);
          await saveMediaAssetToDB(asset, blob);
          setAssets((prev) => [asset, ...prev]);
          handleAddAssetToTimeline(asset);
        } catch (err) {
          showToast(err instanceof Error ? err.message : `Failed to load ${file.name}`);
        }
      }
    },
    [handleAddAssetToTimeline, showToast]
  );

  const handleTriggerFilePicker = (accept: string) => {
    setFileAccept(accept);
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 0);
  };

  const handleDeleteAsset = async (assetId: string) => {
    const target = assets.find((a) => a.id === assetId);
    if (target) {
      URL.revokeObjectURL(target.url);
    }
    await deleteMediaFromDB(assetId);
    setAssets((prev) => prev.filter((a) => a.id !== assetId));
    commitProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.filter((c) => c.mediaId !== assetId),
      }),
      true
    );
  };

  const handleLoadSampleVideo = async () => {
    if (isGeneratingAsset) return;
    setIsGeneratingAsset(true);
    try {
      const { asset, blob } = await generateSampleDemoVideo();
      await saveMediaAssetToDB(asset, blob);
      setAssets((prev) => [asset, ...prev]);
      handleAddAssetToTimeline(asset);
    } catch {
      showToast('Could not generate sample video.');
    } finally {
      setIsGeneratingAsset(false);
    }
  };

  const handleAddBuiltInMusic = async (preset: 'lofi' | 'synth' | 'ambient') => {
    if (isGeneratingAsset) return;
    setIsGeneratingAsset(true);
    try {
      const { asset, blob } = await generateBuiltInAudioTrack(preset);
      await saveMediaAssetToDB(asset, blob);
      setAssets((prev) => [asset, ...prev]);
      handleAddAssetToTimeline(asset, 'audio', 0);
    } finally {
      setIsGeneratingAsset(false);
    }
  };

  const handleAddBuiltInOverlay = async (kind: 'badge' | 'subscribe' | 'frame') => {
    const { asset, blob } = await generateSampleOverlayImage(kind);
    await saveMediaAssetToDB(asset, blob);
    setAssets((prev) => [asset, ...prev]);
    handleAddAssetToTimeline(asset, 'overlay', currentTime);
  };

  const handleAddSticker = async (sticker: CapCutStickerDef) => {
    const { asset, blob } = await generateCapCutStickerImage(sticker);
    await saveMediaAssetToDB(asset, blob);
    setAssets((prev) => [asset, ...prev]);
    handleAddAssetToTimeline(asset, 'overlay', currentTime);
  };

  const handleAddCanvaElement = async (element: CanvaVideoElementDef) => {
    const { asset, blob } = await generateCanvaVideoElementImage(element);
    await saveMediaAssetToDB(asset, blob);
    setAssets((prev) => [asset, ...prev]);
    handleAddAssetToTimeline(asset, 'overlay', currentTime);
  };

  const handleAddTextTemplate = (template: TextTemplate) => {
    const id = `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newClip: TimelineClip = {
      id,
      trackId: 'text',
      name: template.defaults.name || template.label,
      startTime: Number(currentTime.toFixed(2)),
      duration: 4,
      sourceStart: 0,
      sourceDuration: 60,
      speed: 1,
      muted: true,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      transitionIn: 'none',
      transitionDuration: 0.4,
      fitMode: 'contain',
      x: template.defaults.x ?? 0.5,
      y: template.defaults.y ?? 0.5,
      scale: 1,
      rotation: 0,
      opacity: 1,
      borderRadius: 0,
      filter: 'none',
      effect: 'none',
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      text: template.defaults.text || template.previewText,
      fontFamily: template.defaults.fontFamily || 'Plus Jakarta Sans',
      fontSize: template.defaults.fontSize || 48,
      fontWeight: template.defaults.fontWeight || '700',
      italic: false,
      color: template.defaults.color || '#FFFFFF',
      strokeColor: template.defaults.strokeColor || '#000000',
      strokeWidth: template.defaults.strokeWidth ?? 0,
      glowColor: template.defaults.glowColor || '#a855f7',
      glowBlur: template.defaults.glowBlur ?? 0,
      backgroundColor: template.defaults.backgroundColor || '#000000',
      backgroundOpacity: template.defaults.backgroundOpacity ?? 0,
      align: template.defaults.align || 'center',
      animation: template.defaults.animation || 'fade',
      shadow: template.defaults.shadow ?? true,
    };

    commitProjectChange((prev) => ({
      ...prev,
      clips: [...prev.clips, newClip],
    }));
    setSelectedClipId(id);
    showToast(`Added "${template.label}" caption`);
  };

  const handleUpdateClip = useCallback(
    (id: string, patch: Partial<TimelineClip>, recordHistory = true) => {
      commitProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        recordHistory
      );
    },
    [commitProjectChange]
  );

  // Target visual clip for filter/effect quick actions
  const getTargetVisualClip = useCallback(() => {
    if (
      selectedClip &&
      (selectedClip.trackId === 'video' || selectedClip.trackId === 'overlay')
    ) {
      return selectedClip;
    }
    return (
      project.clips.find(
        (c) =>
          c.trackId === 'video' &&
          currentTime >= c.startTime &&
          currentTime < c.startTime + c.duration
      ) ||
      project.clips.find((c) => c.trackId === 'video') ||
      null
    );
  }, [selectedClip, project.clips, currentTime]);

  const handleApplyFilter = (filterId: FilterPresetId) => {
    const target = getTargetVisualClip();
    if (!target) {
      showToast('Add a video or image clip first.');
      return;
    }
    setSelectedClipId(target.id);
    handleUpdateClip(target.id, { filter: filterId }, true);
  };

  const handleApplyEffect = (effectId: EffectPresetId) => {
    const target = getTargetVisualClip();
    if (!target) {
      showToast('Add a video or image clip first.');
      return;
    }
    setSelectedClipId(target.id);
    handleUpdateClip(target.id, { effect: effectId }, true);
  };

  const handleUpdateEffectIntensity = (intensity: number) => {
    const target = getTargetVisualClip();
    if (!target) return;
    handleUpdateClip(target.id, { effectIntensity: intensity }, true);
  };

  const handleApplyTransition = (transition: TransitionType, duration?: number) => {
    const target = getTargetVisualClip();
    if (!target) {
      showToast('Add a video or image clip first.');
      return;
    }
    setSelectedClipId(target.id);
    handleUpdateClip(
      target.id,
      {
        transitionIn: transition,
        ...(duration !== undefined ? { transitionDuration: duration } : {}),
      },
      true
    );
  };

  const handleFreezeFrame = useCallback(async () => {
    const activeVidClip =
      project.clips.find(
        (c) =>
          c.trackId === 'video' &&
          c.mediaId &&
          currentTime >= c.startTime &&
          currentTime <= c.startTime + c.duration
      ) || null;

    if (!activeVidClip || !activeVidClip.mediaId) {
      showToast('Place playhead over a video clip to freeze frame.');
      return;
    }

    const asset = assets.find((a) => a.id === activeVidClip.mediaId);
    if (!asset || asset.type !== 'video') {
      showToast('Freeze Frame requires an active video clip.');
      return;
    }

    try {
      setIsPlaying(false);
      const srcTime = Math.max(
        0,
        activeVidClip.sourceStart + (currentTime - activeVidClip.startTime) * activeVidClip.speed
      );
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = asset.url;
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error('Could not decode video frame'));
        setTimeout(() => resolve(), 1500);
      });
      await new Promise<void>((resolve) => {
        video.addEventListener('seeked', () => resolve(), { once: true });
        video.currentTime = Math.min(srcTime, Math.max(0, (video.duration || 10) - 0.02));
        setTimeout(() => resolve(), 600);
      });

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || asset.width || 1280;
      canvas.height = video.videoHeight || asset.height || 720;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/png')
      );
      video.removeAttribute('src');
      video.load();

      const file = new File([blob], `Freeze_${Date.now().toString().slice(-4)}.png`, {
        type: 'image/png',
      });
      const { asset: imgAsset, blob: imgBlob } = await processMediaFile(file);
      await saveMediaAssetToDB(imgAsset, imgBlob);
      setAssets((prev) => [imgAsset, ...prev]);

      const freezeDur = 2.5;
      const splitOffset = currentTime - activeVidClip.startTime;
      const insertAt = Number(currentTime.toFixed(3));
      const freezeClip: TimelineClip = {
        ...activeVidClip,
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: `Freeze (${activeVidClip.name})`,
        mediaId: imgAsset.id,
        startTime: insertAt,
        duration: freezeDur,
        sourceStart: 0,
        sourceDuration: freezeDur,
        speed: 1,
        muted: true,
        transitionIn: 'none',
      };

      commitProjectChange((prev) => {
        const nextClips: TimelineClip[] = [];
        for (const c of prev.clips) {
          if (c.id === activeVidClip.id) {
            if (splitOffset > 0.12 && activeVidClip.duration - splitOffset > 0.12) {
              const leftClip: TimelineClip = {
                ...c,
                duration: Number(splitOffset.toFixed(3)),
              };
              const rightClip: TimelineClip = {
                ...c,
                id: `clip_${Date.now()}_r_${Math.random().toString(36).slice(2, 6)}`,
                startTime: Number((insertAt + freezeDur).toFixed(3)),
                duration: Number((c.duration - splitOffset).toFixed(3)),
                sourceStart: Number((c.sourceStart + splitOffset * c.speed).toFixed(3)),
                transitionIn: 'none',
              };
              nextClips.push(leftClip, freezeClip, rightClip);
            } else {
              nextClips.push(c, {
                ...freezeClip,
                startTime: Number((c.startTime + c.duration).toFixed(3)),
              });
            }
          } else if (c.trackId === 'video' && c.startTime >= currentTime) {
            nextClips.push({ ...c, startTime: Number((c.startTime + freezeDur).toFixed(3)) });
          } else {
            nextClips.push(c);
          }
        }
        return { ...prev, clips: nextClips };
      });
      setSelectedClipId(freezeClip.id);
      showToast('Inserted 2.5s Freeze Frame!');
    } catch {
      showToast('Could not capture freeze frame.');
    }
  }, [assets, commitProjectChange, currentTime, project.clips, showToast]);

  const handleSplitAtPlayhead = useCallback(() => {
    const target =
      (selectedClipId ? project.clips.find((c) => c.id === selectedClipId) : null) ||
      project.clips.find(
        (c) => currentTime > c.startTime + 0.1 && currentTime < c.startTime + c.duration - 0.1
      );

    if (!target) return;
    if (currentTime <= target.startTime + 0.1 || currentTime >= target.startTime + target.duration - 0.1) {
      showToast('Move playhead inside a clip to split.');
      return;
    }

    const leftDur = Number((currentTime - target.startTime).toFixed(3));
    const rightDur = Number((target.duration - leftDur).toFixed(3));
    const rightSourceStart = Number((target.sourceStart + leftDur * target.speed).toFixed(3));

    const leftClip: TimelineClip = {
      ...target,
      duration: leftDur,
    };

    const rightClip: TimelineClip = {
      ...target,
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      startTime: Number(currentTime.toFixed(3)),
      duration: rightDur,
      sourceStart: rightSourceStart,
      transitionIn: 'none',
    };

    commitProjectChange((prev) => ({
      ...prev,
      clips: prev.clips.flatMap((c) => (c.id === target.id ? [leftClip, rightClip] : [c])),
    }));
    setSelectedClipId(rightClip.id);
    showToast('Clip split at playhead');
  }, [selectedClipId, project.clips, currentTime, commitProjectChange, showToast]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    commitProjectChange((prev) => ({
      ...prev,
      clips: prev.clips.filter((c) => c.id !== selectedClipId),
    }));
    setSelectedClipId(null);
  }, [selectedClipId, commitProjectChange]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClip) return;
    const copy: TimelineClip = {
      ...selectedClip,
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      startTime: Number((selectedClip.startTime + selectedClip.duration).toFixed(2)),
    };
    commitProjectChange((prev) => ({
      ...prev,
      clips: [...prev.clips, copy],
    }));
    setSelectedClipId(copy.id);
  }, [selectedClip, commitProjectChange]);

  const handleDropAssetToTrack = (
    assetId: string,
    trackId: TrackType,
    startTime: number
  ) => {
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;
    // Prevent incompatible drops (e.g., audio onto video track)
    if (asset.type === 'audio' && trackId !== 'audio') {
      handleAddAssetToTimeline(asset, 'audio', startTime);
      return;
    }
    if (asset.type !== 'audio' && trackId === 'audio') {
      handleAddAssetToTimeline(asset, asset.type === 'video' ? 'video' : 'overlay', startTime);
      return;
    }
    if (trackId === 'text') {
      handleAddAssetToTimeline(asset, asset.type === 'video' ? 'video' : 'overlay', startTime);
      return;
    }
    handleAddAssetToTimeline(asset, trackId, startTime);
  };

  const handleResetProject = async () => {
    setIsPlaying(false);
    setCurrentTime(0);
    setSelectedClipId(null);
    assets.forEach((a) => URL.revokeObjectURL(a.url));
    setAssets([]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setProject(createInitialProject());
    await clearProjectAndMediaDB();
    showToast('Started fresh project');
  };

  // Global keyboard shortcuts (active in video / reels / shorts editor views)
  useEffect(() => {
    if (viewMode !== 'editor' && viewMode !== 'shorts' && viewMode !== 'reels') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key.toLowerCase() === 's' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b')) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, handleUndo, handleRedo, handleSplitAtPlayhead, handleDeleteSelected, selectedClipId]);

  const navigateTo = useCallback((mode: 'home' | 'editor' | 'reels' | 'shorts' | 'poster') => {
    const targetPath = mode === 'home' ? '/' : `/${mode}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setViewMode(mode);
    setShowLeftMobile(false);
    setShowRightMobile(false);
    if (mode === 'home' || mode === 'poster') {
      setIsPlaying(false);
    }
    if (mode === 'reels' || mode === 'shorts') {
      setVerticalPlatform(mode);
      if (mode === 'reels') {
        setShortsTargetDuration((prev) => (prev === 180 ? 90 : prev));
      } else {
        setShortsTargetDuration((prev) => (prev === 90 ? 60 : prev));
      }
      setProject((prev) => ({
        ...prev,
        aspectRatio: '9:16',
        shortsSafeZone: true,
        blurBackgroundFill: true,
      }));
    }
    window.scrollTo(0, 0);
  }, []);

  const handleOpenEditorFromHome = (
    mode: 'editor' | 'reels' | 'shorts' | 'poster',
    loadSample = false
  ) => {
    navigateTo(mode);
    if (loadSample && mode !== 'poster' && project.clips.length === 0) {
      setTimeout(() => {
        handleLoadSampleVideo();
      }, 60);
    }
  };

  // Shorts Studio helpers
  const handleAddGeneratedAssetToTrack = useCallback(
    async (
      asset: MediaAsset,
      blob: Blob,
      track: TrackType,
      explicitStart?: number,
      explicitDuration?: number
    ) => {
      await saveMediaAssetToDB(asset, blob);
      setAssets((prev) => [asset, ...prev]);

      let createdId = '';
      commitProjectChange((prev) => {
        const start =
          explicitStart !== undefined
            ? explicitStart
            : getTrackAppendTime(track, prev.clips);

        const clip = createClipFromAsset(asset, start, track);
        if (explicitDuration) {
          clip.duration = explicitDuration;
        }
        createdId = clip.id;

        // If inserting intro at 0 on video track, shift existing video clips right
        if (track === 'video' && start === 0 && prev.clips.some((c) => c.trackId === 'video')) {
          const shift = clip.duration;
          return {
            ...prev,
            clips: [
              clip,
              ...prev.clips.map((c) =>
                c.trackId === 'video' ? { ...c, startTime: Number((c.startTime + shift).toFixed(3)) } : c
              ),
            ],
          };
        }

        return { ...prev, clips: [...prev.clips, clip] };
      }, true);

      if (createdId) setSelectedClipId(createdId);
    },
    [commitProjectChange, getTrackAppendTime]
  );

  const handleReorderSceneClips = useCallback(
    (clipId: string, direction: 'left' | 'right') => {
      commitProjectChange((prev) => {
        const scenes = prev.clips
          .filter((c) => c.trackId === 'video')
          .sort((a, b) => a.startTime - b.startTime);
        const idx = scenes.findIndex((c) => c.id === clipId);
        const target = direction === 'left' ? idx - 1 : idx + 1;
        if (idx === -1 || target < 0 || target >= scenes.length) return prev;

        const reordered = [...scenes];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(target, 0, moved);

        let cursor = 0;
        const repositionedMap = new Map<string, number>();
        for (const sc of reordered) {
          repositionedMap.set(sc.id, Number(cursor.toFixed(3)));
          cursor += sc.duration;
        }

        return {
          ...prev,
          clips: prev.clips.map((c) =>
            repositionedMap.has(c.id) ? { ...c, startTime: repositionedMap.get(c.id)! } : c
          ),
        };
      }, true);
    },
    [commitProjectChange]
  );

  const handleAddCaptionClips = useCallback(
    (captionClips: TimelineClip[]) => {
      commitProjectChange((prev) => ({
        ...prev,
        clips: [...prev.clips, ...captionClips],
      }));
      if (captionClips[0]) setSelectedClipId(captionClips[0].id);
    },
    [commitProjectChange]
  );

  const handleLoadShortsTemplate = useCallback(
    async (tpl: ShortsTemplateDef) => {
      setIsPlaying(false);
      setCurrentTime(0);
      setShortsTargetDuration(tpl.targetDuration);
      const targetPlatform: VerticalPlatform = tpl.platform || verticalPlatform;
      if (tpl.platform) {
        setVerticalPlatform(tpl.platform);
      }

      const [introRes, sampleRes, outroRes, musicRes] = await Promise.all([
        generateShortsCardAsset('intro', tpl.introHeadline, tpl.introSub, targetPlatform),
        generateSampleDemoVideo(),
        generateShortsCardAsset('outro', tpl.outroHeadline, tpl.outroSub, targetPlatform),
        generateBuiltInAudioTrack(tpl.musicPreset),
      ]);

      await Promise.all([
        saveMediaAssetToDB(introRes.asset, introRes.blob),
        saveMediaAssetToDB(sampleRes.asset, sampleRes.blob),
        saveMediaAssetToDB(outroRes.asset, outroRes.blob),
        saveMediaAssetToDB(musicRes.asset, musicRes.blob),
      ]);

      setAssets((prev) => [
        introRes.asset,
        sampleRes.asset,
        outroRes.asset,
        musicRes.asset,
        ...prev,
      ]);

      const introClip = createClipFromAsset(introRes.asset, 0, 'video');
      introClip.duration = 2.5;
      introClip.transitionIn = 'zoom_in';

      const bodyClip = createClipFromAsset(sampleRes.asset, 2.5, 'video');
      bodyClip.fitMode = 'cover';
      bodyClip.transitionIn = 'crossfade';

      const outroStart = 2.5 + bodyClip.duration;
      const outroClip = createClipFromAsset(outroRes.asset, outroStart, 'video');
      outroClip.duration = 2.5;
      outroClip.transitionIn = 'slide_left';

      const musicClip = createClipFromAsset(musicRes.asset, 0, 'audio');
      musicClip.duration = Math.min(musicRes.asset.duration, outroStart + 2.5);
      musicClip.volume = 0.55;
      musicClip.fadeIn = 0.6;
      musicClip.fadeOut = 1.0;

      const captionClips = tpl.captions.map((c) =>
        makeCaptionClip(c.text, c.startTime, c.duration)
      );

      commitProjectChange((prev) => ({
        ...prev,
        name: tpl.title,
        aspectRatio: '9:16',
        shortsSafeZone: true,
        blurBackgroundFill: true,
        clips: [introClip, bodyClip, outroClip, musicClip, ...captionClips],
      }));
      showToast(`Loaded ${targetPlatform === 'reels' ? 'Reels' : 'Shorts'} template: ${tpl.title}`);
    },
    [commitProjectChange, showToast, verticalPlatform]
  );

  if (viewMode === 'home') {
    return (
      <HomePage
        hasSavedProject={project.clips.length > 0}
        savedClipCount={project.clips.length}
        onOpenEditor={handleOpenEditorFromHome}
      />
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#09090D] text-slate-100 overflow-hidden">
      {/* Hidden Global File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={fileAccept}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Top Studio Toolbar */}
      <header className="h-13 px-3 sm:px-4 border-b border-[#232635] bg-[#0D0E14] flex items-center justify-between gap-3 shrink-0">
        {/* Left: Brand & Project Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowLeftMobile((v) => !v)}
            className="lg:hidden p-1.5 rounded-md bg-[#161925] border border-[#262A3C] text-slate-300 cursor-pointer"
            aria-label="Toggle tools panel"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
            title="Back to CINE FLOW Homepage"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 flex items-center justify-center shadow-sm">
              <Film className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-extrabold tracking-wider text-white hidden sm:inline whitespace-nowrap">
              CINE FLOW
            </span>
          </button>

          {viewMode !== 'poster' && (
            <>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <input
                type="text"
                value={project.name}
                onChange={(e) =>
                  setProject((prev) => ({ ...prev, name: e.target.value }))
                }
                aria-label="Project name"
                className="bg-transparent hover:bg-[#161925] focus:bg-[#161925] border border-transparent focus:border-[#2E3348] rounded-md px-2 py-1 text-xs sm:text-sm font-medium text-slate-200 focus:outline-none w-28 sm:w-40 truncate"
              />
            </>
          )}
        </div>

        {/* Center: 4-Studio Switcher + Undo/Redo */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#141620] border border-[#232635]">
            {(
              [
                { id: 'editor', label: 'Video Editor' },
                { id: 'reels', label: 'Reels 9:16' },
                { id: 'shorts', label: 'Shorts 9:16' },
                { id: 'poster', label: 'Poster Studio' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => navigateTo(m.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === m.id
                    ? m.id === 'reels'
                      ? 'bg-gradient-to-r from-pink-600 to-violet-600 text-white shadow-sm'
                      : 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {viewMode !== 'poster' && (
            <div className="hidden xl:flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyPast.length === 0}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#191C28] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyFuture.length === 0}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#191C28] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleTriggerFilePicker('video/*,audio/*,image/*')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#171A26] hover:bg-[#202435] border border-[#282D42] text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-blue-400" />
                <span>Import</span>
              </button>
              <button
                type="button"
                onClick={handleResetProject}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-[#191C28] transition-colors cursor-pointer whitespace-nowrap"
                title="Clear project & start fresh"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: PWA Install + Inspector Toggle (mobile) + Primary Export CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact className="hidden sm:inline-flex" />
          {viewMode !== 'poster' && (
            <>
              <button
                type="button"
                onClick={() => setShowRightMobile((v) => !v)}
                className="lg:hidden p-1.5 rounded-md bg-[#161925] border border-[#262A3C] text-slate-300 cursor-pointer"
                aria-label="Toggle inspector panel"
              >
                <PanelRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setIsExportOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white shadow-md transition-all cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export MP4</span>
              </button>
            </>
          )}
        </div>
      </header>

      {viewMode === 'poster' ? (
        <PosterStudio onShowToast={showToast} />
      ) : (
        <>
          {/* Main Workspace Split (Sidebar + Preview + Inspector) */}
          <div className="flex-1 min-h-0 flex relative overflow-hidden">
            {(showLeftMobile || showRightMobile) && (
              <div
                onClick={() => {
                  setShowLeftMobile(false);
                  setShowRightMobile(false);
                }}
                className="fixed inset-0 top-13 z-30 bg-black/50 lg:hidden"
              />
            )}

            {/* Left Tools Sidebar (desktop fixed, mobile overlay drawer) */}
            <div
              className={`${
                showLeftMobile ? 'fixed inset-y-13 left-0 z-40 flex shadow-2xl' : 'hidden lg:flex'
              } h-full`}
            >
              {viewMode === 'shorts' || viewMode === 'reels' ? (
                <ShortsStudioPanel
                  verticalPlatform={verticalPlatform}
                  onPlatformChange={(p) => {
                    setVerticalPlatform(p);
                    navigateTo(p);
                  }}
                  clips={project.clips}
                  assets={assets}
                  currentTime={currentTime}
                  totalDuration={totalDuration}
                  targetDuration={shortsTargetDuration}
                  onTargetDurationChange={setShortsTargetDuration}
                  onUploadMultipleVideos={handleUploadFiles}
                  onTriggerMultiUpload={() => handleTriggerFilePicker('video/*,image/*,audio/*')}
                  onSelectClip={setSelectedClipId}
                  onSeek={(t) => {
                    setIsPlaying(false);
                    setCurrentTime(t);
                  }}
                  onReorderSceneClips={handleReorderSceneClips}
                  onDeleteClip={(id) => {
                    commitProjectChange((prev) => ({
                      ...prev,
                      clips: prev.clips.filter((c) => c.id !== id),
                    }));
                    if (selectedClipId === id) setSelectedClipId(null);
                  }}
                  onAddGeneratedAssetToTrack={handleAddGeneratedAssetToTrack}
                  onAddCaptionClips={handleAddCaptionClips}
                  onLoadShortsTemplate={handleLoadShortsTemplate}
                  onApplyTransitionPreset={(tr) => handleApplyTransition(tr)}
                  onApplyEffectPreset={(ef) => handleApplyEffect(ef)}
                  onShowToast={showToast}
                />
              ) : (
                <LeftSidebar
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  assets={assets}
                  selectedClip={selectedClip}
                  onUploadFiles={handleUploadFiles}
                  onTriggerFilePicker={handleTriggerFilePicker}
                  onAddAssetToTimeline={(asset) => handleAddAssetToTimeline(asset)}
                  onDeleteAsset={handleDeleteAsset}
                  onLoadSampleVideo={handleLoadSampleVideo}
                  onAddBuiltInMusic={handleAddBuiltInMusic}
                  onAddBuiltInOverlay={handleAddBuiltInOverlay}
                  onAddSticker={handleAddSticker}
                  onAddCanvaElement={handleAddCanvaElement}
                  onAddTextTemplate={handleAddTextTemplate}
                  onApplyFilter={handleApplyFilter}
                  onApplyEffect={handleApplyEffect}
                  onUpdateEffectIntensity={handleUpdateEffectIntensity}
                  onApplyTransition={handleApplyTransition}
                  isGeneratingAsset={isGeneratingAsset}
                />
              )}
            </div>

            {/* Center Video Preview Stage */}
            <main className="flex-1 min-w-0 min-h-0 flex flex-col">
              <VideoPreview
                clips={project.clips}
                assets={assets}
                aspectRatio={project.aspectRatio}
                shortsSafeZone={project.shortsSafeZone}
                blurBackgroundFill={project.blurBackgroundFill}
                currentTime={currentTime}
                duration={totalDuration}
                isPlaying={isPlaying}
                selectedClipId={selectedClipId}
                masterVolume={masterVolume}
                isMuted={isMuted}
                onTimeChange={setCurrentTime}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSelectClip={setSelectedClipId}
                onUpdateClipPosition={(id, x, y) => handleUpdateClip(id, { x, y }, false)}
                onChangeAspectRatio={(ratio: AspectRatioPreset) =>
                  commitProjectChange((prev) => ({ ...prev, aspectRatio: ratio }))
                }
                onToggleShortsSafeZone={() =>
                  commitProjectChange((prev) => ({
                    ...prev,
                    shortsSafeZone: !prev.shortsSafeZone,
                  }))
                }
                onToggleBlurBg={() =>
                  commitProjectChange((prev) => ({
                    ...prev,
                    blurBackgroundFill: !prev.blurBackgroundFill,
                  }))
                }
                onMasterVolumeChange={(v) => {
                  setMasterVolume(v);
                  if (v > 0 && isMuted) setIsMuted(false);
                }}
                onToggleMute={() => setIsMuted((m) => !m)}
                onUploadClick={() => handleTriggerFilePicker('video/*,audio/*,image/*')}
                onLoadSampleClick={handleLoadSampleVideo}
                onDropFiles={handleUploadFiles}
                isLoadingSample={isGeneratingAsset}
              />
            </main>

            {/* Right Clip Inspector (desktop fixed, mobile overlay drawer) */}
            <div
              className={`${
                showRightMobile ? 'fixed inset-y-13 right-0 z-40 flex shadow-2xl' : 'hidden lg:flex'
              } h-full`}
            >
              <InspectorPanel
                selectedClip={selectedClip}
                aspectRatio={project.aspectRatio}
                totalDuration={totalDuration}
                clipCount={project.clips.length}
                onUpdateClip={handleUpdateClip}
              />
            </div>
          </div>

          {/* Bottom Multi-Track Timeline */}
          <section className="h-56 sm:h-64 shrink-0">
            <Timeline
              clips={project.clips}
              assets={assets}
              currentTime={currentTime}
              duration={totalDuration}
              selectedClipId={selectedClipId}
              zoom={zoom}
              snapEnabled={snapEnabled}
              onZoomChange={setZoom}
              onToggleSnap={() => setSnapEnabled((s) => !s)}
              onSeek={(t) => {
                setIsPlaying(false);
                setCurrentTime(t);
              }}
              onSelectClip={setSelectedClipId}
              onUpdateClip={handleUpdateClip}
              onSplitAtPlayhead={handleSplitAtPlayhead}
              onFreezeFrame={handleFreezeFrame}
              onDeleteSelected={handleDeleteSelected}
              onDuplicateSelected={handleDuplicateSelected}
              onDropAssetToTrack={handleDropAssetToTrack}
            />
          </section>
        </>
      )}

      {/* Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        project={project}
        assets={assets}
        totalDuration={totalDuration}
        defaultPreset={
          viewMode === 'reels' ? 'reels' : viewMode === 'shorts' ? 'shorts' : 'standard'
        }
        onClose={() => setIsExportOpen(false)}
      />

      {/* Action Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-68 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#181B28] border border-violet-500/45 text-xs font-medium text-slate-100 shadow-xl pointer-events-none">
          {toastMsg}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
