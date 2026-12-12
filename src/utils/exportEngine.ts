import { ExportQuality, MediaAsset, ProjectState, TimelineClip } from '../types/editor';
import { audioBufferToWavBytes } from './mediaLoader';
import { getExportDimensions } from './presets';
import { renderFrameToCanvas, RenderResources } from './renderEngine';

export interface ExportProgress {
  percent: number;
  stage: string;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  duration: number;
  width: number;
  height: number;
}

function getTimelineDuration(clips: TimelineClip[]): number {
  if (clips.length === 0) return 0;
  return Math.max(...clips.map((c) => c.startTime + c.duration));
}

async function seekVideoTo(video: HTMLVideoElement, targetTime: number): Promise<void> {
  const clamped = Math.max(0, Math.min(targetTime, Math.max(0, (video.duration || 10) - 0.01)));
  if (Math.abs(video.currentTime - clamped) < 0.008 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish, { once: true });
    video.currentTime = clamped;
    setTimeout(finish, 450);
  });
}

async function loadExportResources(
  clips: TimelineClip[],
  assetsMap: Map<string, MediaAsset>
): Promise<RenderResources> {
  const videos = new Map<string, HTMLVideoElement>();
  const images = new Map<string, HTMLImageElement>();
  const neededIds = new Set(clips.map((c) => c.mediaId).filter(Boolean) as string[]);

  await Promise.all(
    Array.from(neededIds).map(async (id) => {
      const asset = assetsMap.get(id);
      if (!asset) return;

      if (asset.type === 'video') {
        const vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.crossOrigin = 'anonymous';
        vid.src = asset.url;
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          vid.addEventListener('loadeddata', done, { once: true });
          vid.addEventListener('error', done, { once: true });
          setTimeout(done, 2500);
        });
        videos.set(id, vid);
      } else if (asset.type === 'image') {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = asset.url;
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
        images.set(id, img);
      }
    })
  );

  return { videos, images, assets: assetsMap };
}

async function mixAudioTimeline(
  clips: TimelineClip[],
  assetsMap: Map<string, MediaAsset>,
  totalDuration: number
): Promise<{ audioBuffer: AudioBuffer | null; hasAudio: boolean }> {
  const audioClips = clips.filter((c) => {
    if (c.muted || c.volume <= 0 || !c.mediaId) return false;
    if (c.trackId === 'audio' || c.trackId === 'video') return true;
    if (c.trackId === 'overlay') {
      const asset = assetsMap.get(c.mediaId);
      return asset?.type === 'video' || asset?.type === 'audio';
    }
    return false;
  });

  if (audioClips.length === 0 || totalDuration <= 0) {
    return { audioBuffer: null, hasAudio: false };
  }

  const sampleRate = 44100;
  const totalSamples = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const decodedCache = new Map<string, AudioBuffer | null>();

  let scheduledCount = 0;

  for (const clip of audioClips) {
    const asset = clip.mediaId ? assetsMap.get(clip.mediaId) : undefined;
    if (!asset) continue;

    let decoded = decodedCache.get(asset.id);
    if (decoded === undefined) {
      try {
        const resp = await fetch(asset.url);
        const ab = await resp.arrayBuffer();
        decoded = await offline.decodeAudioData(ab);
      } catch {
        decoded = null;
      }
      decodedCache.set(asset.id, decoded);
    }

    if (!decoded) continue;

    const srcNode = offline.createBufferSource();
    srcNode.buffer = decoded;
    const baseRate = Math.max(0.25, Math.min(4, clip.speed || 1));
    srcNode.playbackRate.value = baseRate;

    // Apply CapCut voice effect pitch/EQ in export mixdown
    const vfx = clip.voiceEffect || 'none';
    if (vfx === 'deep') {
      srcNode.detune.value = -450;
    } else if (vfx === 'chipmunk') {
      srcNode.detune.value = 520;
    }

    const gainNode = offline.createGain();
    const baseVol = Math.max(0, Math.min(2, clip.volume));
    const start = Math.max(0, clip.startTime);
    const dur = Math.max(0.05, clip.duration);

    gainNode.gain.setValueAtTime(clip.fadeIn > 0 ? 0.001 : baseVol, start);
    if (clip.fadeIn > 0) {
      gainNode.gain.linearRampToValueAtTime(baseVol, start + Math.min(clip.fadeIn, dur * 0.5));
    }
    if (clip.fadeOut > 0) {
      const fadeStart = Math.max(start, start + dur - Math.min(clip.fadeOut, dur * 0.5));
      gainNode.gain.setValueAtTime(baseVol, fadeStart);
      gainNode.gain.linearRampToValueAtTime(0.001, start + dur);
    }

    if (vfx === 'radio') {
      const bp = offline.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 1.6;
      srcNode.connect(bp);
      bp.connect(gainNode);
      gainNode.connect(offline.destination);
    } else if (vfx === 'echo') {
      const delay = offline.createDelay(1.0);
      delay.delayTime.value = 0.22;
      const fb = offline.createGain();
      fb.gain.value = 0.35;
      srcNode.connect(gainNode);
      gainNode.connect(offline.destination);
      gainNode.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(offline.destination);
    } else {
      srcNode.connect(gainNode);
      gainNode.connect(offline.destination);
    }

    const srcOffset = Math.max(0, Math.min(clip.sourceStart, Math.max(0, decoded.duration - 0.05)));
    const srcPlayDur = dur * baseRate;
    try {
      srcNode.start(start, srcOffset, Math.min(srcPlayDur, decoded.duration - srcOffset));
      scheduledCount++;
    } catch {
      // ignore invalid offset
    }
  }

  if (scheduledCount === 0) {
    return { audioBuffer: null, hasAudio: false };
  }

  const rendered = await offline.startRendering();
  return { audioBuffer: rendered, hasAudio: true };
}

async function canUseWebCodecsMP4(
  width: number,
  height: number,
  fps: number,
  withAudio: boolean
): Promise<{ supported: boolean; videoCodec: string }> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return { supported: false, videoCodec: '' };
  }

  const candidates = width >= 1280 ? ['avc1.4d002a', 'avc1.42001f'] : ['avc1.42001f', 'avc1.4d002a'];
  let chosenVideoCodec = '';

  for (const codec of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: width >= 1920 ? 7_500_000 : width >= 1280 ? 4_500_000 : 2_000_000,
        framerate: fps,
      });
      if (res.supported) {
        chosenVideoCodec = codec;
        break;
      }
    } catch {
      // continue
    }
  }

  if (!chosenVideoCodec) {
    return { supported: false, videoCodec: '' };
  }

  if (withAudio) {
    if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
      return { supported: false, videoCodec: '' };
    }
    try {
      const aRes = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate: 44100,
        numberOfChannels: 2,
        bitrate: 128_000,
      });
      if (!aRes.supported) {
        return { supported: false, videoCodec: '' };
      }
    } catch {
      return { supported: false, videoCodec: '' };
    }
  }

  return { supported: true, videoCodec: chosenVideoCodec };
}

export async function exportProjectToMP4(
  project: ProjectState,
  assetsMap: Map<string, MediaAsset>,
  quality: ExportQuality,
  onProgress: (progress: ExportProgress) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  const totalDuration = getTimelineDuration(project.clips);
  if (totalDuration <= 0.05) {
    throw new Error('Your timeline is empty. Add at least one video, image, or text clip before exporting.');
  }

  const fps = project.fps || 30;
  const { width, height } = getExportDimensions(project.aspectRatio, quality);
  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));

  onProgress({ percent: 4, stage: 'Preparing media & mixing audio...' });
  const resources = await loadExportResources(project.clips, assetsMap);
  const { audioBuffer, hasAudio } = await mixAudioTimeline(
    project.clips,
    assetsMap,
    totalDuration
  );

  if (signal?.aborted) throw new Error('Export cancelled.');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: false })!;

  const renderSingleFrame = async (frameIdx: number) => {
    const t = Math.min(totalDuration - 0.001, frameIdx / fps);
    const activeVideos = project.clips.filter(
      (c) => c.trackId === 'video' && t >= c.startTime && t < c.startTime + c.duration && c.mediaId
    );

    await Promise.all(
      activeVideos.map(async (clip) => {
        const vid = resources.videos.get(clip.mediaId!);
        if (!vid) return;
        const srcTime = clip.sourceStart + (t - clip.startTime) * (clip.speed || 1);
        await seekVideoTo(vid, srcTime);
      })
    );

    renderFrameToCanvas(ctx, project.clips, resources, {
      width,
      height,
      time: t,
      blurBackgroundFill: project.blurBackgroundFill,
      isExport: true,
    });
  };

  const cleanupResources = () => {
    resources.videos.forEach((v) => {
      v.removeAttribute('src');
      v.load();
    });
  };

  try {
    const webCodecsCheck = await canUseWebCodecsMP4(width, height, fps, hasAudio);

    if (webCodecsCheck.supported) {
      const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: { codec: 'avc', width, height },
        audio: hasAudio
          ? { codec: 'aac', numberOfChannels: 2, sampleRate: 44100 }
          : undefined,
        fastStart: 'in-memory',
      });

      let encodeError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });

      const bitrate =
        quality === '1080p' ? 7_500_000 : quality === '720p' ? 4_500_000 : 2_000_000;
      videoEncoder.configure({
        codec: webCodecsCheck.videoCodec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      let audioEncoder: AudioEncoder | null = null;
      if (hasAudio && audioBuffer) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => {
            encodeError = err instanceof Error ? err : new Error(String(err));
          },
        });
        audioEncoder.configure({
          codec: 'mp4a.40.2',
          sampleRate: 44100,
          numberOfChannels: 2,
          bitrate: 128_000,
        });

        const ch0 = audioBuffer.getChannelData(0);
        const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;
        const chunkFrames = 4096;
        for (let offset = 0; offset < audioBuffer.length; offset += chunkFrames) {
          const count = Math.min(chunkFrames, audioBuffer.length - offset);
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
        if (signal?.aborted) {
          videoEncoder.close();
          audioEncoder?.close();
          throw new Error('Export cancelled.');
        }
        if (encodeError) throw encodeError;

        await renderSingleFrame(i);
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round((i * 1_000_000) / fps),
          duration: Math.round(1_000_000 / fps),
        });
        videoEncoder.encode(frame, { keyFrame: i % fps === 0 });
        frame.close();

        if (videoEncoder.encodeQueueSize > 8) {
          await new Promise((r) => setTimeout(r, 8));
        }

        const pct = 10 + Math.round(((i + 1) / totalFrames) * 82);
        onProgress({
          percent: pct,
          stage: `Encoding MP4 frame ${i + 1} / ${totalFrames}`,
        });
      }

      onProgress({ percent: 95, stage: 'Finalizing MP4 container...' });
      await videoEncoder.flush();
      videoEncoder.close();
      if (audioEncoder) {
        await audioEncoder.flush();
        audioEncoder.close();
      }
      muxer.finalize();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      const safeName = (project.name || 'CINEFLOW_Export').replace(/[^a-zA-Z0-9_-]/g, '_');
      onProgress({ percent: 100, stage: 'Export complete' });
      return {
        blob,
        filename: `${safeName}_${quality}.mp4`,
        mimeType: 'video/mp4',
        sizeBytes: blob.size,
        duration: totalDuration,
        width,
        height,
      };
    }

    // Universal Path: Local FFmpeg.wasm transcode from rendered frames + WAV
    onProgress({ percent: 8, stage: 'Loading FFmpeg.wasm encoder...' });
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress }) => {
      if (progress >= 0 && progress <= 1) {
        onProgress({
          percent: 60 + Math.round(progress * 36),
          stage: `Transcoding MP4 (${Math.round(progress * 100)}%)...`,
        });
      }
    });

    try {
      await ffmpeg.load({
        coreURL: `${window.location.origin}/ffmpeg/ffmpeg-core.js`,
        wasmURL: `${window.location.origin}/ffmpeg/ffmpeg-core.wasm`,
      });
    } catch {
      await ffmpeg.load({
        coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js',
        wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm',
      });
    }

    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) throw new Error('Export cancelled.');
      await renderSingleFrame(i);

      const frameBlob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9)
      );
      const frameBytes = new Uint8Array(await frameBlob.arrayBuffer());
      const fname = `f_${String(i).padStart(5, '0')}.jpg`;
      await ffmpeg.writeFile(fname, frameBytes);

      const pct = 12 + Math.round(((i + 1) / totalFrames) * 46);
      onProgress({
        percent: pct,
        stage: `Rendering frame ${i + 1} / ${totalFrames}`,
      });
    }

    const args: string[] = ['-framerate', String(fps), '-i', 'f_%05d.jpg'];
    if (hasAudio && audioBuffer) {
      const wavBytes = audioBufferToWavBytes(audioBuffer);
      await ffmpeg.writeFile('audio.wav', wavBytes);
      args.push('-i', 'audio.wav');
    }

    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      quality === '1080p' ? '20' : quality === '720p' ? '23' : '26'
    );

    if (hasAudio && audioBuffer) {
      args.push('-c:a', 'aac', '-b:a', '128k', '-shortest');
    }

    args.push('-movflags', '+faststart', 'output.mp4');

    onProgress({ percent: 60, stage: 'Encoding MP4 with FFmpeg.wasm...' });
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      // Fallback to mpeg4 codec inside mp4 if libx264 unavailable
      const fallbackArgs = [
        '-framerate',
        String(fps),
        '-i',
        'f_%05d.jpg',
        ...(hasAudio && audioBuffer ? ['-i', 'audio.wav'] : []),
        '-c:v',
        'mpeg4',
        '-q:v',
        '4',
        ...(hasAudio && audioBuffer ? ['-c:a', 'aac', '-shortest'] : []),
        'output.mp4',
      ];
      await ffmpeg.exec(fallbackArgs);
    }

    const data = (await ffmpeg.readFile('output.mp4')) as Uint8Array;
    const blob = new Blob([data.slice().buffer], { type: 'video/mp4' });
    const safeName = (project.name || 'CINEFLOW_Export').replace(/[^a-zA-Z0-9_-]/g, '_');

    try {
      ffmpeg.terminate();
    } catch {
      // ignore
    }

    onProgress({ percent: 100, stage: 'Export complete' });
    return {
      blob,
      filename: `${safeName}_${quality}.mp4`,
      mimeType: 'video/mp4',
      sizeBytes: blob.size,
      duration: totalDuration,
      width,
      height,
    };
  } finally {
    cleanupResources();
  }
}
