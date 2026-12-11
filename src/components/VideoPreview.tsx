import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  Shield,
  SkipBack,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AspectRatioPreset, MediaAsset, TimelineClip } from '../types/editor';
import { ASPECT_RATIOS, formatTimecode } from '../utils/presets';
import { renderFrameToCanvas, RenderResources } from '../utils/renderEngine';

interface VideoPreviewProps {
  clips: TimelineClip[];
  assets: MediaAsset[];
  aspectRatio: AspectRatioPreset;
  shortsSafeZone: boolean;
  blurBackgroundFill: boolean;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  selectedClipId: string | null;
  masterVolume: number;
  isMuted: boolean;
  onTimeChange: (time: number) => void;
  onTogglePlay: () => void;
  onSelectClip: (id: string | null) => void;
  onUpdateClipPosition: (id: string, x: number, y: number) => void;
  onChangeAspectRatio: (ratio: AspectRatioPreset) => void;
  onToggleShortsSafeZone: () => void;
  onToggleBlurBg: () => void;
  onMasterVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onUploadClick: () => void;
  onLoadSampleClick: () => void;
  onDropFiles: (files: FileList) => void;
  isLoadingSample: boolean;
}

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  clips,
  assets,
  aspectRatio,
  shortsSafeZone,
  blurBackgroundFill,
  currentTime,
  duration,
  isPlaying,
  selectedClipId,
  masterVolume,
  isMuted,
  onTimeChange,
  onTogglePlay,
  onSelectClip,
  onUpdateClipPosition,
  onChangeAspectRatio,
  onToggleShortsSafeZone,
  onToggleBlurBg,
  onMasterVolumeChange,
  onToggleMute,
  onUploadClick,
  onLoadSampleClick,
  onDropFiles,
  isLoadingSample,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const videoElementsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const imageElementsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const sharedAudioCtxRef = useRef<AudioContext | null>(null);
  const unlockedMediaRef = useRef<WeakSet<HTMLMediaElement>>(new WeakSet());
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const [dragState, setDragState] = useState<{
    clipId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const assetsMap = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  // Internal canvas rendering resolution scaled cleanly for real-time speed
  const canvasDims = useMemo(() => {
    const info = ASPECT_RATIOS[aspectRatio];
    const maxSide = 960;
    const scale = maxSide / Math.max(info.width, info.height);
    return {
      width: Math.round(info.width * scale),
      height: Math.round(info.height * scale),
    };
  }, [aspectRatio]);

  const drawFrameAt = useCallback(
    (time: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resources: RenderResources = {
        videos: videoElementsRef.current,
        images: imageElementsRef.current,
        assets: assetsMap,
      };

      renderFrameToCanvas(ctx, clips, resources, {
        width: canvas.width,
        height: canvas.height,
        time,
        blurBackgroundFill,
        selectedClipId,
        showShortsSafeZone: aspectRatio === '9:16' && shortsSafeZone,
        isExport: false,
      });
    },
    [assetsMap, clips, blurBackgroundFill, selectedClipId, aspectRatio, shortsSafeZone]
  );

  // Refs for latest props so playback loop never tears down on UI state changes
  const clipsRef = useRef(clips);
  clipsRef.current = clips;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const masterVolumeRef = useRef(masterVolume);
  masterVolumeRef.current = masterVolume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const drawFrameAtRef = useRef(drawFrameAt);
  drawFrameAtRef.current = drawFrameAt;
  const onTimeChangeRef = useRef(onTimeChange);
  onTimeChangeRef.current = onTimeChange;
  const onTogglePlayRef = useRef(onTogglePlay);
  onTogglePlayRef.current = onTogglePlay;

  const timeRef = useRef(currentTime);
  const lastEmittedTimeRef = useRef(currentTime);
  const externalSeekFlagRef = useRef(false);

  if (!isPlaying) {
    timeRef.current = currentTime;
    lastEmittedTimeRef.current = currentTime;
  } else if (Math.abs(currentTime - lastEmittedTimeRef.current) > 0.25) {
    // User manually scrubbed timeline or clicked skip/frame step while playing
    timeRef.current = currentTime;
    lastEmittedTimeRef.current = currentTime;
    externalSeekFlagRef.current = true;
  }

  // Manage underlying HTMLVideo / HTMLImage / HTMLAudio pool for assets
  useEffect(() => {
    const activeIds = new Set(assets.map((a) => a.id));
    const container = mediaContainerRef.current;

    // Cleanup removed assets
    videoElementsRef.current.forEach((el, id) => {
      if (!activeIds.has(id)) {
        el.pause();
        el.removeAttribute('src');
        el.load();
        el.remove();
        videoElementsRef.current.delete(id);
      }
    });
    audioElementsRef.current.forEach((el, id) => {
      if (!activeIds.has(id)) {
        el.pause();
        el.removeAttribute('src');
        el.load();
        el.remove();
        audioElementsRef.current.delete(id);
      }
    });
    imageElementsRef.current.forEach((_, id) => {
      if (!activeIds.has(id)) {
        imageElementsRef.current.delete(id);
      }
    });

    // Create elements for new assets
    assets.forEach((asset) => {
      const isLocalUrl = asset.url.startsWith('blob:') || asset.url.startsWith('data:');
      if (asset.type === 'video' && !videoElementsRef.current.has(asset.id)) {
        const vid = document.createElement('video');
        vid.preload = 'auto';
        vid.playsInline = true;
        if (!isLocalUrl) vid.crossOrigin = 'anonymous';
        vid.src = asset.url;
        vid.addEventListener('loadeddata', () => {
          drawFrameAtRef.current(timeRef.current);
        });
        if (container) container.appendChild(vid);
        videoElementsRef.current.set(asset.id, vid);
      } else if (asset.type === 'audio' && !audioElementsRef.current.has(asset.id)) {
        const aud = document.createElement('audio');
        aud.preload = 'auto';
        if (!isLocalUrl) aud.crossOrigin = 'anonymous';
        aud.src = asset.url;
        if (container) container.appendChild(aud);
        audioElementsRef.current.set(asset.id, aud);
      } else if (asset.type === 'image' && !imageElementsRef.current.has(asset.id)) {
        const img = new Image();
        if (!isLocalUrl) img.crossOrigin = 'anonymous';
        img.onload = () => drawFrameAtRef.current(timeRef.current);
        img.src = asset.url;
        imageElementsRef.current.set(asset.id, img);
      }
    });
  }, [assets]);

  // Cleanup all media DOM elements on unmount
  useEffect(() => {
    const vids = videoElementsRef.current;
    const auds = audioElementsRef.current;
    return () => {
      vids.forEach((el) => {
        el.pause();
        el.removeAttribute('src');
        el.load();
        el.remove();
      });
      auds.forEach((el) => {
        el.pause();
        el.removeAttribute('src');
        el.load();
        el.remove();
      });
    };
  }, []);

  // Synchronous browser audio unlock + media priming inside user tap/click gestures
  const unlockAudioAndPrimeMedia = useCallback((shouldStartActive: boolean) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!sharedAudioCtxRef.current || sharedAudioCtxRef.current.state === 'closed') {
          sharedAudioCtxRef.current = new AudioCtx();
        }
        const ctx = sharedAudioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch {
      // ignore AudioContext restriction
    }

    const t = timeRef.current;
    const currentClips = clipsRef.current;
    const activeVideoMediaIds = new Set<string>();
    const activeAudioMediaIds = new Set<string>();

    currentClips.forEach((c) => {
      if (!c.mediaId || t < c.startTime || t >= c.startTime + c.duration) return;
      if (c.trackId === 'video' || c.trackId === 'overlay') {
        activeVideoMediaIds.add(c.mediaId);
      } else if (c.trackId === 'audio') {
        activeAudioMediaIds.add(c.mediaId);
      }
    });

    if (shouldStartActive) {
      currentClips.forEach((c) => {
        if (!c.mediaId || t < c.startTime || t >= c.startTime + c.duration) return;
        const vol = isMutedRef.current || c.muted ? 0 : Math.max(0, Math.min(1, c.volume * masterVolumeRef.current));
        const muted = isMutedRef.current || c.muted;

        if (c.trackId === 'video' || c.trackId === 'overlay') {
          const vid = videoElementsRef.current.get(c.mediaId);
          if (vid) {
            vid.muted = muted;
            vid.volume = vol;
            const p = vid.play();
            if (p) {
              p.then(() => {
                unlockedMediaRef.current.add(vid);
                setAutoplayBlocked(false);
              }).catch((err) => {
                if (err?.name === 'NotAllowedError') {
                  setAutoplayBlocked(true);
                  vid.muted = true;
                  vid.play().catch(() => {});
                }
              });
            }
          }
        } else if (c.trackId === 'audio') {
          const aud = audioElementsRef.current.get(c.mediaId);
          if (aud) {
            aud.muted = muted;
            aud.volume = vol;
            const p = aud.play();
            if (p) {
              p.then(() => {
                unlockedMediaRef.current.add(aud);
                setAutoplayBlocked(false);
              }).catch((err) => {
                if (err?.name === 'NotAllowedError') {
                  setAutoplayBlocked(true);
                }
              });
            }
          }
        }
      });
    }

    // Prime any not-yet-active media elements inside this user gesture so mobile Safari/Chrome
    // allows unmuted playback later when the timeline reaches them
    videoElementsRef.current.forEach((vid, id) => {
      if (!activeVideoMediaIds.has(id) && !unlockedMediaRef.current.has(vid)) {
        const prevMuted = vid.muted;
        vid.muted = true;
        const p = vid.play();
        if (p) {
          p.then(() => {
            vid.pause();
            vid.muted = prevMuted;
            unlockedMediaRef.current.add(vid);
          }).catch(() => {
            vid.muted = prevMuted;
          });
        }
      }
    });

    audioElementsRef.current.forEach((aud, id) => {
      if (!activeAudioMediaIds.has(id) && !unlockedMediaRef.current.has(aud)) {
        const prevMuted = aud.muted;
        aud.muted = true;
        const p = aud.play();
        if (p) {
          p.then(() => {
            aud.pause();
            aud.muted = prevMuted;
            unlockedMediaRef.current.add(aud);
          }).catch(() => {
            aud.muted = prevMuted;
          });
        }
      }
    });
  }, []);

  const handlePlayButtonClick = useCallback(() => {
    if (!isPlaying) {
      unlockAudioAndPrimeMedia(true);
    }
    onTogglePlay();
  }, [isPlaying, unlockAudioAndPrimeMedia, onTogglePlay]);

  const handleMuteButtonClick = useCallback(() => {
    if (isMuted) {
      isMutedRef.current = false;
      setAutoplayBlocked(false);
      unlockAudioAndPrimeMedia(isPlaying);
    }
    onToggleMute();
  }, [isMuted, isPlaying, unlockAudioAndPrimeMedia, onToggleMute]);

  // Also prime audio elements on Spacebar or stage/timeline pointer interaction
  useEffect(() => {
    const onGesture = (e: Event) => {
      if (e.type === 'keydown') {
        const ke = e as KeyboardEvent;
        if (ke.code !== 'Space') return;
        const tag = (ke.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        unlockAudioAndPrimeMedia(!isPlaying);
        return;
      }
      unlockAudioAndPrimeMedia(false);
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true });
      window.removeEventListener('keydown', onGesture, { capture: true });
    };
  }, [isPlaying, unlockAudioAndPrimeMedia]);

  // Sync media elements when paused or when properties update
  useEffect(() => {
    if (isPlaying) return;

    const seekPromises: Promise<void>[] = [];
    const activeVideoIds = new Set<string>();

    clips.forEach((clip) => {
      if ((clip.trackId === 'video' || clip.trackId === 'overlay') && clip.mediaId) {
        if (currentTime >= clip.startTime && currentTime < clip.startTime + clip.duration) {
          const vid = videoElementsRef.current.get(clip.mediaId);
          if (vid) {
            activeVideoIds.add(clip.mediaId);
            if (!vid.paused) vid.pause();
            const targetSrcTime = clip.sourceStart + (currentTime - clip.startTime) * clip.speed;
            const maxSrc = isFinite(vid.duration) && vid.duration > 0 ? vid.duration - 0.01 : 3600;
            const clamped = Math.max(0, Math.min(targetSrcTime, Math.max(0, maxSrc)));
            if (Math.abs(vid.currentTime - clamped) > 0.025) {
              seekPromises.push(
                new Promise<void>((resolve) => {
                  const done = () => resolve();
                  vid.addEventListener('seeked', done, { once: true });
                  vid.currentTime = clamped;
                  setTimeout(done, 180);
                })
              );
            }
          }
        }
      }
    });

    videoElementsRef.current.forEach((vid, id) => {
      if (!activeVideoIds.has(id) && !vid.paused) vid.pause();
    });
    audioElementsRef.current.forEach((aud) => {
      if (!aud.paused) aud.pause();
    });

    drawFrameAt(currentTime);
    if (seekPromises.length > 0) {
      Promise.all(seekPromises).then(() => drawFrameAt(currentTime));
    }
  }, [currentTime, isPlaying, clips, drawFrameAt]);

  // Native-clock playback & audio/video sync loop (avoids re-seeking while playing!)
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSyncTs = 0;
    let activeVideoClipId: string | null = null;
    let lastVideoPlayAttempt = 0;
    const activeAudioClips = new Set<string>();
    const lastAudioSyncMap = new Map<string, number>();

    const computeVolume = (clip: TimelineClip, t: number) => {
      const mMuted = isMutedRef.current;
      const mVol = masterVolumeRef.current;
      if (mMuted || clip.muted) return 0;
      const base = Math.max(0, Math.min(1, clip.volume * mVol));
      const localT = t - clip.startTime;
      const remT = clip.startTime + clip.duration - t;
      let fadeMul = 1;
      if (clip.fadeIn > 0 && localT < clip.fadeIn) {
        fadeMul *= Math.max(0, localT / clip.fadeIn);
      }
      if (clip.fadeOut > 0 && remT < clip.fadeOut) {
        fadeMul *= Math.max(0, remT / clip.fadeOut);
      }
      return Math.max(0, Math.min(1, base * fadeMul));
    };

    const syncAuxAudio = (t: number, now: number, forceSeek: boolean) => {
      const currentClips = clipsRef.current;
      const playingAudioMediaIds = new Set<string>();
      const stillActiveIds = new Set<string>();

      for (const clip of currentClips) {
        if (clip.trackId !== 'audio' || !clip.mediaId) continue;
        const isActive = t >= clip.startTime && t < clip.startTime + clip.duration;
        if (!isActive) continue;

        playingAudioMediaIds.add(clip.mediaId);
        stillActiveIds.add(clip.id);
        const aud = audioElementsRef.current.get(clip.mediaId);
        if (!aud) continue;

        const targetRate = Math.max(0.25, Math.min(4, clip.speed));
        if (Math.abs(aud.playbackRate - targetRate) > 0.01) {
          aud.playbackRate = targetRate;
        }
        aud.muted = isMutedRef.current || clip.muted;
        aud.volume = computeVolume(clip, t);

        const targetSrcTime = Math.max(
          0,
          clip.sourceStart + (t - clip.startTime) * clip.speed
        );
        const justEntered = !activeAudioClips.has(clip.id);
        const lastSync = lastAudioSyncMap.get(clip.id) || 0;

        if (justEntered || forceSeek) {
          activeAudioClips.add(clip.id);
          if (aud.readyState >= 1) {
            if (Math.abs(aud.currentTime - targetSrcTime) > 0.12) {
              aud.currentTime = targetSrcTime;
              lastAudioSyncMap.set(clip.id, now);
            }
          } else {
            const seekTarget = targetSrcTime;
            aud.addEventListener(
              'loadedmetadata',
              () => {
                aud.currentTime = seekTarget;
              },
              { once: true }
            );
          }
          if (aud.paused) {
            aud.play().then(() => {
              unlockedMediaRef.current.add(aud);
            }).catch((err) => {
              if (err?.name === 'NotAllowedError') {
                setAutoplayBlocked(true);
              }
            });
          }
        } else {
          if (
            !aud.seeking &&
            aud.readyState >= 2 &&
            Math.abs(aud.currentTime - targetSrcTime) > 0.45 &&
            now - lastSync > 1500
          ) {
            aud.currentTime = targetSrcTime;
            lastAudioSyncMap.set(clip.id, now);
          }
          if (aud.paused && !aud.ended && now - lastSync > 500) {
            lastAudioSyncMap.set(clip.id, now);
            aud.play().then(() => {
              unlockedMediaRef.current.add(aud);
            }).catch((err) => {
              if (err?.name === 'NotAllowedError') {
                setAutoplayBlocked(true);
              }
            });
          }
        }
      }

      activeAudioClips.forEach((id) => {
        if (!stillActiveIds.has(id)) activeAudioClips.delete(id);
      });

      audioElementsRef.current.forEach((aud, mediaId) => {
        if (!playingAudioMediaIds.has(mediaId) && !aud.paused) {
          aud.pause();
        }
      });
    };

    const syncOverlayVideos = (t: number, now: number, forceSeek: boolean, mainMediaId?: string) => {
      const currentClips = clipsRef.current;
      const activeOverlayMediaIds = new Set<string>();

      for (const clip of currentClips) {
        if (clip.trackId !== 'overlay' || !clip.mediaId) continue;
        if (clip.mediaId === mainMediaId) continue;
        const vid = videoElementsRef.current.get(clip.mediaId);
        if (!vid) continue;
        const isActive = t >= clip.startTime && t < clip.startTime + clip.duration;
        if (!isActive) continue;

        activeOverlayMediaIds.add(clip.mediaId);
        const targetRate = Math.max(0.25, Math.min(4, clip.speed));
        if (Math.abs(vid.playbackRate - targetRate) > 0.01) {
          vid.playbackRate = targetRate;
        }
        vid.muted = isMutedRef.current || clip.muted;
        vid.volume = computeVolume(clip, t);

        const targetSrcTime = Math.max(0, clip.sourceStart + (t - clip.startTime) * clip.speed);
        if ((forceSeek || Math.abs(vid.currentTime - targetSrcTime) > 0.4) && !vid.seeking && vid.readyState >= 1) {
          vid.currentTime = targetSrcTime;
        }
        if (vid.paused && !vid.ended) {
          vid.play().catch((err) => {
            if (err?.name === 'NotAllowedError') {
              setAutoplayBlocked(true);
              vid.muted = true;
              vid.play().catch(() => {});
            }
          });
        }
      }

      videoElementsRef.current.forEach((vid, mediaId) => {
        if (mediaId !== mainMediaId && !activeOverlayMediaIds.has(mediaId) && !vid.paused) {
          vid.pause();
        }
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const forceResync = externalSeekFlagRef.current;
      if (forceResync) {
        externalSeekFlagRef.current = false;
        activeVideoClipId = null;
      }

      const currentClips = clipsRef.current;
      const totalDur = durationRef.current;
      let t = timeRef.current;

      // Find active video track clip at current time
      const activeVideoClip = currentClips.find(
        (c) =>
          c.trackId === 'video' &&
          c.mediaId &&
          t >= c.startTime &&
          t < c.startTime + c.duration
      );

      if (activeVideoClip && activeVideoClip.mediaId) {
        const vid = videoElementsRef.current.get(activeVideoClip.mediaId);
        if (vid) {
          const targetRate = Math.max(0.25, Math.min(4, activeVideoClip.speed));
          if (Math.abs(vid.playbackRate - targetRate) > 0.01) {
            vid.playbackRate = targetRate;
          }
          if (!autoplayBlocked) {
            vid.muted = isMutedRef.current || activeVideoClip.muted;
          }
          vid.volume = computeVolume(activeVideoClip, t);

          const isNewClip = activeVideoClipId !== activeVideoClip.id;
          if (isNewClip) {
            activeVideoClipId = activeVideoClip.id;
            const targetSrcTime = Math.max(
              0,
              activeVideoClip.sourceStart +
                (t - activeVideoClip.startTime) * activeVideoClip.speed
            );
            const maxSrc =
              isFinite(vid.duration) && vid.duration > 0 ? vid.duration - 0.02 : 3600;
            const clampedSrc = Math.min(targetSrcTime, Math.max(0, maxSrc));

            // Only seek if gap is noticeable (keeps split clips completely seamless)
            if (Math.abs(vid.currentTime - clampedSrc) > 0.1) {
              vid.currentTime = clampedSrc;
            }
            if (vid.paused) {
              lastVideoPlayAttempt = now;
              vid.play().then(() => {
                unlockedMediaRef.current.add(vid);
              }).catch((err) => {
                if (err?.name === 'NotAllowedError') {
                  setAutoplayBlocked(true);
                  vid.muted = true;
                  vid.play().catch(() => {});
                }
              });
            }
            t += dt;
          } else {
            if (
              vid.paused &&
              !vid.ended &&
              !vid.seeking &&
              now - lastVideoPlayAttempt > 400 &&
              t < activeVideoClip.startTime + activeVideoClip.duration - 0.05
            ) {
              lastVideoPlayAttempt = now;
              vid.play().then(() => {
                unlockedMediaRef.current.add(vid);
              }).catch((err) => {
                if (err?.name === 'NotAllowedError') {
                  setAutoplayBlocked(true);
                  vid.muted = true;
                  vid.play().catch(() => {});
                }
              });
            }
            // Drive master timeline clock directly from <video> hardware clock when playing,
            // or fall back to dt so frames never stall if browser blocked unmuted play
            if (!vid.seeking && vid.readyState >= 2 && !vid.paused) {
              const videoDrivenTime =
                activeVideoClip.startTime +
                (vid.currentTime - activeVideoClip.sourceStart) / activeVideoClip.speed;
              if (vid.ended) {
                t = activeVideoClip.startTime + activeVideoClip.duration + 0.001;
              } else if (videoDrivenTime >= activeVideoClip.startTime - 0.05) {
                t = Math.max(activeVideoClip.startTime, videoDrivenTime);
              }
            } else if (vid.ended) {
              t = activeVideoClip.startTime + activeVideoClip.duration + 0.001;
            } else {
              t += dt;
            }
          }
        } else {
          t += dt;
        }
      } else {
        activeVideoClipId = null;
        t += dt;
      }

      if (t >= totalDur && totalDur > 0) {
        timeRef.current = 0;
        lastEmittedTimeRef.current = 0;
        onTimeChangeRef.current(0);
        onTogglePlayRef.current();
        return;
      }

      timeRef.current = t;
      syncOverlayVideos(t, now, forceResync, activeVideoClip?.mediaId);
      syncAuxAudio(t, now, forceResync);
      drawFrameAtRef.current(t);

      // Throttle React timeline/UI updates to ~25fps to prevent 60Hz tree re-renders
      if (now - lastUiSyncTs >= 40) {
        lastUiSyncTs = now;
        lastEmittedTimeRef.current = t;
        onTimeChangeRef.current(t);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      videoElementsRef.current.forEach((v) => {
        if (!v.paused) v.pause();
      });
      audioElementsRef.current.forEach((a) => {
        if (!a.paused) a.pause();
      });
      // Sync final exact playhead position back to React on pause
      lastEmittedTimeRef.current = timeRef.current;
      onTimeChangeRef.current(timeRef.current);
    };
  }, [isPlaying, autoplayBlocked]);

  // Interactive canvas hit-test & drag for text/image overlays
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    const activeEditable = clips
      .filter(
        (c) =>
          (c.trackId === 'text' || c.trackId === 'overlay') &&
          currentTime >= c.startTime &&
          currentTime < c.startTime + c.duration
      )
      .reverse();

    // Check if click is near any text or overlay clip center
    const hit = activeEditable.find((c) => {
      const dist = Math.hypot(nx - c.x, ny - c.y);
      return dist < 0.22;
    });

    if (hit) {
      onSelectClip(hit.id);
      setDragState({
        clipId: hit.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: hit.x,
        origY: hit.y,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      const activeVideo = clips.find(
        (c) =>
          c.trackId === 'video' &&
          currentTime >= c.startTime &&
          currentTime < c.startTime + c.duration
      );
      if (activeVideo) onSelectClip(activeVideo.id);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragState || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragState.startClientX) / rect.width;
    const dy = (e.clientY - dragState.startClientY) / rect.height;
    const nextX = Math.max(0.05, Math.min(0.95, dragState.origX + dx));
    const nextY = Math.max(0.05, Math.min(0.95, dragState.origY + dy));
    onUpdateClipPosition(dragState.clipId, Number(nextX.toFixed(3)), Number(nextY.toFixed(3)));
  };

  const handleCanvasPointerUp = () => {
    setDragState(null);
  };

  const aspectInfo = ASPECT_RATIOS[aspectRatio];

  return (
    <div
      ref={stageRef}
      className="flex flex-col h-full bg-[#09090D] select-none relative"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden DOM container so browser hardware decoder prioritizes active video & audio */}
      <div
        ref={mediaContainerRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-px h-px overflow-hidden opacity-0 pointer-events-none"
      />
      {/* Top Preview Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[#232635] bg-[#0E0F15] shrink-0">
        <div className="flex items-center gap-1 bg-[#161822] p-1 rounded-lg border border-[#232635]">
          {(['16:9', '9:16', '1:1', '4:5'] as AspectRatioPreset[]).map((preset) => {
            const active = aspectRatio === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeAspectRatio(preset)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#1E2130]'
                }`}
                title={`${ASPECT_RATIOS[preset].label} (${ASPECT_RATIOS[preset].sub})`}
              >
                {preset === '9:16' ? '9:16 Reels' : preset}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {aspectRatio === '9:16' && (
            <button
              type="button"
              onClick={onToggleShortsSafeZone}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                shortsSafeZone
                  ? 'bg-violet-500/15 border-violet-500/50 text-violet-300'
                  : 'bg-[#161822] border-[#232635] text-slate-400 hover:text-slate-200'
              }`}
              title="Show Instagram Reels & YouTube Shorts safe margins"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Safe Zone</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleBlurBg}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              blurBackgroundFill
                ? 'bg-blue-500/15 border-blue-500/50 text-blue-300'
                : 'bg-[#161822] border-[#232635] text-slate-400 hover:text-slate-200'
            }`}
            title="Blur canvas backdrop behind letterboxed videos"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Blur Backdrop</span>
          </button>

          <span className="text-xs text-slate-500 font-mono-tabular hidden lg:inline">
            {aspectInfo.width}×{aspectInfo.height}
          </span>
        </div>
      </div>

      {/* Main Canvas Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 relative overflow-hidden bg-[radial-gradient(circle_at_center,#141622_0%,#09090D_75%)]">
        <div
          className="relative flex items-center justify-center max-w-full max-h-full shadow-2xl border border-[#252838] rounded-md overflow-hidden bg-black"
          style={{
            aspectRatio: `${aspectInfo.width} / ${aspectInfo.height}`,
            height: aspectRatio === '9:16' || aspectRatio === '4:5' ? '100%' : 'auto',
            width: aspectRatio === '16:9' ? '100%' : 'auto',
            maxHeight: '100%',
            maxWidth: '100%',
          }}
        >
          <canvas
            ref={canvasRef}
            width={canvasDims.width}
            height={canvasDims.height}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            className="w-full h-full object-contain cursor-grab active:cursor-grabbing"
          />

          {/* Empty Project Onboarding Overlay */}
          {clips.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#09090D]/85 backdrop-blur-sm">
              <div className="w-12 h-12 rounded-xl bg-violet-600/20 border border-violet-500/40 flex items-center justify-center mb-3 text-violet-300">
                <Upload className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-white mb-1">
                Drop video, audio, or images to start editing
              </h3>
              <p className="text-xs text-slate-400 max-w-xs mb-4">
                Supports MP4, MOV, WebM, MP3, WAV, PNG & JPG. Everything runs locally in your browser.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer"
                >
                  Upload Media
                </button>
                <button
                  type="button"
                  onClick={onLoadSampleClick}
                  disabled={isLoadingSample}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1A1D29] hover:bg-[#232737] text-slate-200 border border-[#2D3145] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  <span>{isLoadingSample ? 'Generating Sample...' : 'Load Sample Clip'}</span>
                </button>
              </div>
            </div>
          )}

          {isDragOver && (
            <div className="absolute inset-0 bg-violet-600/20 border-2 border-dashed border-violet-400 flex items-center justify-center z-20 pointer-events-none">
              <span className="px-4 py-2 rounded-lg bg-[#09090D]/90 text-sm font-medium text-white border border-violet-400/40">
                Drop files to import to timeline
              </span>
            </div>
          )}

          {autoplayBlocked && isPlaying && (
            <button
              type="button"
              onClick={() => {
                setAutoplayBlocked(false);
                unlockAudioAndPrimeMedia(true);
              }}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white shadow-xl border border-violet-300/40 cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              <span>Tap to Enable Sound</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Transport Controls */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-t border-[#232635] bg-[#0E0F15] shrink-0">
        {/* Left: Timecode */}
        <div className="flex items-center gap-2 font-mono-tabular text-xs shrink-0">
          <span className="text-violet-300 font-medium">{formatTimecode(currentTime)}</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">{formatTimecode(duration)}</span>
        </div>

        {/* Center: Playback Transport */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTimeChange(0)}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B1E2B] transition-colors cursor-pointer"
            title="Jump to start"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onTimeChange(Math.max(0, currentTime - 1 / 30))}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B1E2B] transition-colors cursor-pointer"
            title="Previous frame"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handlePlayButtonClick}
            className="flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white shadow-md transition-transform active:scale-95 cursor-pointer"
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onTimeChange(Math.min(duration, currentTime + 1 / 30))}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B1E2B] transition-colors cursor-pointer"
            title="Next frame"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Master Volume */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleMuteButtonClick}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1B1E2B] transition-colors cursor-pointer"
            title={isMuted ? 'Unmute preview' : 'Mute preview'}
          >
            {isMuted || masterVolume === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : masterVolume}
            onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
            className="studio-slider w-20 hidden sm:block"
            aria-label="Master Volume"
          />
        </div>
      </div>
    </div>
  );
};
