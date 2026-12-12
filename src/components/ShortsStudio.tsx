import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  Clock,
  Film,
  LayoutTemplate,
  Loader2,
  Mic,
  Music,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { MediaAsset, TimelineClip } from '../types/editor';
import { formatShortTime } from '../utils/presets';
import {
  convertRecordedBlobToWavFile,
  generateClientCaptions,
  generateShortsCardAsset,
  generateSoundEffect,
  makeCaptionClip,
  SfxKind,
  SHORTS_TEMPLATES,
  ShortsDurationTarget,
  ShortsTemplateDef,
  speakScriptPreview,
  stopSpeechPreview,
  VerticalPlatform,
} from '../utils/shortsHelpers';

interface ShortsStudioPanelProps {
  verticalPlatform: VerticalPlatform;
  onPlatformChange: (platform: VerticalPlatform) => void;
  clips: TimelineClip[];
  assets: MediaAsset[];
  currentTime: number;
  totalDuration: number;
  targetDuration: ShortsDurationTarget;
  onTargetDurationChange: (dur: ShortsDurationTarget) => void;
  onUploadMultipleVideos: (files: FileList) => void;
  onTriggerMultiUpload: () => void;
  onSelectClip: (id: string) => void;
  onSeek: (time: number) => void;
  onReorderSceneClips: (clipId: string, direction: 'left' | 'right') => void;
  onDeleteClip: (clipId: string) => void;
  onAddGeneratedAssetToTrack: (
    asset: MediaAsset,
    blob: Blob,
    track: 'video' | 'audio' | 'overlay',
    startTime?: number,
    duration?: number
  ) => Promise<void>;
  onAddCaptionClips: (captions: TimelineClip[]) => void;
  onLoadShortsTemplate: (tpl: ShortsTemplateDef) => Promise<void>;
  onApplyTransitionPreset: (transition: TimelineClip['transitionIn']) => void;
  onApplyEffectPreset: (effect: TimelineClip['effect']) => void;
  onShowToast: (msg: string) => void;
}

type ShortsTab = 'scenes' | 'captions' | 'voice' | 'audio' | 'templates';

const SHORTS_DURATION_OPTIONS: Array<{ value: ShortsDurationTarget; label: string }> = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
  { value: 180, label: '3m' },
];

const REELS_DURATION_OPTIONS: Array<{ value: ShortsDurationTarget; label: string }> = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
  { value: 90, label: '90s' },
];

export const ShortsStudioPanel: React.FC<ShortsStudioPanelProps> = ({
  verticalPlatform,
  onPlatformChange,
  clips,
  currentTime,
  totalDuration,
  targetDuration,
  onTargetDurationChange,
  onTriggerMultiUpload,
  onSelectClip,
  onSeek,
  onReorderSceneClips,
  onDeleteClip,
  onAddGeneratedAssetToTrack,
  onAddCaptionClips,
  onLoadShortsTemplate,
  onApplyTransitionPreset,
  onApplyEffectPreset,
  onShowToast,
}) => {
  const [tab, setTab] = useState<ShortsTab>('scenes');
  const isReels = verticalPlatform === 'reels';

  // Caption builder state (Malayalam & English)
  const [captionInput, setCaptionInput] = useState('');
  const [captionLang, setCaptionLang] = useState<'english' | 'malayalam' | 'bilingual'>('bilingual');
  const [aiTopic, setAiTopic] = useState('');
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);

  // AI Voiceover & Mic Recorder state
  const [voiceScript, setVoiceScript] = useState('');
  const [voiceName, setVoiceName] = useState<'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'>('Kore');
  const [voiceStyle, setVoiceStyle] = useState('Energetic, clear vertical narrator');
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      stopSpeechPreview();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Intro / Outro state
  const [introTitle, setIntroTitle] = useState(isReels ? 'POV: WATCH THIS' : 'WATCH THIS FIRST');
  const [introSub, setIntroSub] = useState(isReels ? 'CINE FLOW Reels' : 'CINE FLOW Shorts');
  const [outroTitle, setOutroTitle] = useState(isReels ? 'SAVE & SHARE REEL' : 'THANKS FOR WATCHING');
  const [outroSub, setOutroSub] = useState(isReels ? 'Follow for daily Reels' : 'Like & Subscribe');
  const [isBusy, setIsBusy] = useState(false);

  const durationOptions = isReels ? REELS_DURATION_OPTIONS : SHORTS_DURATION_OPTIONS;

  const videoScenes = clips
    .filter((c) => c.trackId === 'video')
    .sort((a, b) => a.startTime - b.startTime);

  const overLimit = totalDuration > targetDuration;
  const pctFill = Math.min(100, Math.round((totalDuration / targetDuration) * 100));

  const handleSwitchPlatform = (next: VerticalPlatform) => {
    onPlatformChange(next);
    if (next === 'reels') {
      if (targetDuration === 180) onTargetDurationChange(90);
      if (introTitle === 'WATCH THIS FIRST') setIntroTitle('POV: WATCH THIS');
      if (introSub === 'CINE FLOW Shorts') setIntroSub('CINE FLOW Reels');
      if (outroTitle === 'THANKS FOR WATCHING') setOutroTitle('SAVE & SHARE REEL');
      if (outroSub === 'Like & Subscribe') setOutroSub('Follow for daily Reels');
    } else {
      if (targetDuration === 90) onTargetDurationChange(60);
      if (introTitle === 'POV: WATCH THIS') setIntroTitle('WATCH THIS FIRST');
      if (introSub === 'CINE FLOW Reels') setIntroSub('CINE FLOW Shorts');
      if (outroTitle === 'SAVE & SHARE REEL') setOutroTitle('THANKS FOR WATCHING');
      if (outroSub === 'Follow for daily Reels') setOutroSub('Like & Subscribe');
    }
  };

  const handleAddManualCaption = () => {
    if (!captionInput.trim()) return;
    const clip = makeCaptionClip(captionInput.trim(), Number(currentTime.toFixed(2)), 3);
    onAddCaptionClips([clip]);
    setCaptionInput('');
    onShowToast('Added caption to timeline');
  };

  const handleGenerateAiCaptions = async () => {
    if (!aiTopic.trim()) {
      onShowToast('Enter a Shorts topic or script first.');
      return;
    }
    setIsGeneratingCaptions(true);
    try {
      let captionsList: Array<{ text: string; startTime: number; duration: number }> = [];
      let narrationScript = '';

      try {
        const resp = await fetch('/api/shorts/captions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topicOrScript: aiTopic.trim(),
            language: captionLang,
            targetDuration,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data.captions) && data.captions.length > 0) {
            captionsList = data.captions;
            narrationScript = data.narrationScript || '';
          }
        }
      } catch {
        // Static hosting or offline fallback handled below
      }

      if (captionsList.length === 0) {
        const localResult = generateClientCaptions(aiTopic.trim(), captionLang, targetDuration);
        captionsList = localResult.captions;
        narrationScript = localResult.narrationScript;
      }

      const generatedClips: TimelineClip[] = captionsList.map((c) =>
        makeCaptionClip(
          c.text,
          Math.max(0, Number(c.startTime || 0)),
          Math.max(1.2, Number(c.duration || 2.5))
        )
      );

      if (generatedClips.length > 0) {
        onAddCaptionClips(generatedClips);
        if (narrationScript) {
          setVoiceScript(narrationScript);
        }
        onShowToast(`Added ${generatedClips.length} ${captionLang} captions`);
      } else {
        onShowToast('No captions generated. Try a more detailed prompt.');
      }
    } finally {
      setIsGeneratingCaptions(false);
    }
  };

  const handleToggleSpeakPreview = () => {
    if (isSpeakingPreview) {
      stopSpeechPreview();
      setIsSpeakingPreview(false);
      return;
    }
    if (!voiceScript.trim()) {
      onShowToast('Enter a narration script first.');
      return;
    }
    const ok = speakScriptPreview(voiceScript, voiceName, () => setIsSpeakingPreview(false));
    if (ok) {
      setIsSpeakingPreview(true);
      onShowToast('Playing browser speech preview...');
    } else {
      onShowToast('Speech preview is not supported in this browser.');
    }
  };

  const handleToggleMicRecording = async () => {
    if (isRecordingMic) {
      mediaRecorderRef.current?.stop();
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setIsRecordingMic(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      onShowToast('Microphone recording is not supported on this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current = stream;
      recordChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
        const rawBlob = new Blob(recordChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (rawBlob.size === 0) return;

        setIsBusy(true);
        try {
          const wavFile = await convertRecordedBlobToWavFile(rawBlob);
          const { processMediaFile } = await import('../utils/mediaLoader');
          const processed = await processMediaFile(wavFile);
          await onAddGeneratedAssetToTrack(
            processed.asset,
            processed.blob,
            'audio',
            currentTime,
            processed.asset.duration
          );
          onShowToast('Added recorded voiceover to timeline!');
        } catch {
          onShowToast('Could not save recorded audio.');
        } finally {
          setIsBusy(false);
          setRecordSeconds(0);
        }
      };

      setRecordSeconds(0);
      recorder.start();
      setIsRecordingMic(true);
      const startedAt = Date.now();
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((Date.now() - startedAt) / 1000);
      }, 100);
    } catch {
      onShowToast('Microphone permission denied. Allow mic access to record voiceover.');
    }
  };

  const handleGenerateVoiceover = async () => {
    if (!voiceScript.trim()) {
      onShowToast('Enter a narration script first.');
      return;
    }
    setIsGeneratingVoice(true);
    try {
      const resp = await fetch('/api/shorts/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: voiceScript.trim(),
          voiceName,
          style: voiceStyle,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok || !contentType.includes('application/json')) {
        throw new Error('STATIC_FALLBACK');
      }
      const data = await resp.json();
      if (!data.audioBase64) {
        throw new Error('STATIC_FALLBACK');
      }

      // Decode base64 WAV returned by Gemini 3.8 TTS
      const bin = atob(data.audioBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const file = new File([blob], `AI_Voice_${voiceName}.wav`, { type: 'audio/wav' });

      const { processMediaFile } = await import('../utils/mediaLoader');
      const processed = await processMediaFile(file);
      await onAddGeneratedAssetToTrack(
        processed.asset,
        processed.blob,
        'audio',
        currentTime,
        processed.asset.duration
      );
      onShowToast(`Added AI Voiceover (${voiceName})`);
    } catch {
      // Static hosting fallback: play browser speech preview & guide user to Mic Recorder
      const spoke = speakScriptPreview(voiceScript, voiceName, () => setIsSpeakingPreview(false));
      if (spoke) {
        setIsSpeakingPreview(true);
        onShowToast('Previewing voice via browser speech. Use Record Mic below to save narration to MP4!');
      } else {
        onShowToast('Use Record Mic Voiceover below to record narration directly into your MP4!');
      }
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const handleAddSfx = async (kind: SfxKind) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const { asset, blob } = await generateSoundEffect(kind);
      await onAddGeneratedAssetToTrack(asset, blob, 'audio', currentTime, asset.duration);
      onShowToast(`Added ${asset.name.replace('.wav', '')}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddIntroOutro = async (kind: 'intro' | 'outro') => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const { asset, blob } = await generateShortsCardAsset(
        kind,
        kind === 'intro' ? introTitle : outroTitle,
        kind === 'intro' ? introSub : outroSub,
        verticalPlatform
      );
      const start = kind === 'intro' ? 0 : totalDuration;
      await onAddGeneratedAssetToTrack(asset, blob, 'video', start, 2.5);
      onShowToast(`Added ${kind === 'intro' ? 'Intro' : 'Outro'} scene (2.5s)`);
    } finally {
      setIsBusy(false);
    }
  };

  const TABS: Array<{ id: ShortsTab; label: string; icon: React.ReactNode }> = [
    { id: 'scenes', label: 'Scenes', icon: <Film className="w-4 h-4" /> },
    { id: 'captions', label: 'Captions', icon: <Captions className="w-4 h-4" /> },
    { id: 'voice', label: 'AI Voice', icon: <Mic className="w-4 h-4" /> },
    { id: 'audio', label: 'SFX', icon: <Music className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <LayoutTemplate className="w-4 h-4" /> },
  ];

  return (
    <aside className="flex h-full bg-[#0E0F15] border-r border-[#232635] shrink-0">
      {/* Narrow Icon Rail */}
      <nav className="w-16 bg-[#0B0C11] border-r border-[#232635] flex flex-col items-center py-2.5 gap-1.5 shrink-0">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`w-13 py-2.5 rounded-lg flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#171A24] border border-transparent'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Reels & Shorts Drawer */}
      <div className="w-72 lg:w-80 flex flex-col min-h-0 overflow-y-auto p-3.5 space-y-4">
        {/* Platform Switcher: Instagram Reels | YouTube Shorts */}
        <div className="grid grid-cols-2 gap-1 bg-[#0C0D12] p-1 rounded-lg border border-[#242838]">
          <button
            type="button"
            onClick={() => handleSwitchPlatform('reels')}
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isReels
                ? 'bg-gradient-to-r from-pink-600 to-violet-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Instagram Reels
          </button>
          <button
            type="button"
            onClick={() => handleSwitchPlatform('shorts')}
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              !isReels
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            YouTube Shorts
          </button>
        </div>

        {/* Duration Selector & Target Meter */}
        <div className="p-3 rounded-lg bg-[#141620] border border-[#242838] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-white">
              <Clock className={`w-3.5 h-3.5 ${isReels ? 'text-pink-400' : 'text-violet-400'}`} />
              <span>{isReels ? 'Reels Target' : 'Shorts Target'}</span>
            </span>
            <span
              className={`font-mono-tabular font-semibold ${
                overLimit ? 'text-amber-400' : isReels ? 'text-pink-300' : 'text-violet-300'
              }`}
            >
              {formatShortTime(totalDuration)} / {formatShortTime(targetDuration)}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1 bg-[#0C0D12] p-1 rounded-md border border-[#222638]">
            {durationOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onTargetDurationChange(opt.value)}
                className={`py-1 rounded text-xs font-mono-tabular font-medium cursor-pointer ${
                  targetDuration === opt.value
                    ? isReels
                      ? 'bg-pink-600 text-white'
                      : 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#212536] overflow-hidden">
            <div
              className={`h-full transition-all ${
                overLimit
                  ? 'bg-amber-500'
                  : isReels
                    ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-violet-500'
                    : 'bg-gradient-to-r from-violet-500 to-blue-500'
              }`}
              style={{ width: `${pctFill}%` }}
            />
          </div>
        </div>

        {/* SCENES + INTRO/OUTRO + TRANSITIONS */}
        {tab === 'scenes' && (
          <>
            <button
              type="button"
              onClick={onTriggerMultiUpload}
              className="w-full py-3 px-3 rounded-lg border border-dashed border-[#2E3245] bg-[#141620] hover:border-violet-500 flex items-center justify-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-violet-400" />
              <span>Upload Multiple Clips (9:16)</span>
            </button>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Scene Storyboard ({videoScenes.length})</span>
              </div>
              {videoScenes.length === 0 ? (
                <div className="p-3 rounded-lg bg-[#12141C] border border-[#202332] text-xs text-slate-500 text-center">
                  {isReels
                    ? 'No scenes yet. Upload video clips or pick an Instagram Reels template!'
                    : 'No scenes yet. Upload video clips or pick a Shorts template!'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {videoScenes.map((scene, idx) => (
                    <div
                      key={scene.id}
                      onClick={() => {
                        onSelectClip(scene.id);
                        onSeek(scene.startTime);
                      }}
                      className="p-2 rounded-lg bg-[#151823] hover:bg-[#1A1E2D] border border-[#25293A] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-white truncate">
                          {idx + 1}. {scene.name}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-slate-400">
                          {scene.startTime.toFixed(1)}s · {scene.duration.toFixed(1)}s
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderSceneClips(scene.id, 'left');
                          }}
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                          title="Move earlier"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === videoScenes.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderSceneClips(scene.id, 'right');
                          }}
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                          title="Move later"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteClip(scene.id);
                          }}
                          className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="Remove scene"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Intro & Outro Builder */}
            <div className="space-y-2.5 pt-2 border-t border-[#202332]">
              <div className="text-xs font-semibold text-slate-200">Intro &amp; Outro Cards</div>
              <div className="p-2.5 rounded-lg bg-[#141620] border border-[#242838] space-y-2">
                <input
                  type="text"
                  value={introTitle}
                  onChange={(e) => setIntroTitle(e.target.value)}
                  placeholder="Intro headline"
                  className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={introSub}
                  onChange={(e) => setIntroSub(e.target.value)}
                  placeholder="Intro subtitle"
                  className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-1.5 text-xs text-slate-300"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAddIntroOutro('intro')}
                  className="w-full py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
                >
                  + Add 9:16 Intro Card
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-[#141620] border border-[#242838] space-y-2">
                <input
                  type="text"
                  value={outroTitle}
                  onChange={(e) => setOutroTitle(e.target.value)}
                  placeholder="Outro headline"
                  className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={outroSub}
                  onChange={(e) => setOutroSub(e.target.value)}
                  placeholder="Outro subtitle"
                  className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-1.5 text-xs text-slate-300"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAddIntroOutro('outro')}
                  className={`w-full py-1.5 rounded text-xs font-semibold text-white cursor-pointer ${
                    isReels
                      ? 'bg-gradient-to-r from-pink-600 to-violet-600 hover:from-pink-500 hover:to-violet-500'
                      : 'bg-blue-600 hover:bg-blue-500'
                  }`}
                >
                  {isReels ? '+ Add Follow / Save Outro' : '+ Add Subscribe Outro'}
                </button>
              </div>
            </div>

            {/* Quick Transitions & Effects */}
            <div className="space-y-2 pt-2 border-t border-[#202332]">
              <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-blue-400" />
                <span>{isReels ? 'Beat Sync Transitions & FX' : 'Quick Transitions & FX'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'flash_white', label: 'Flash Cut' },
                    { id: 'zoom_in', label: 'Zoom Reveal' },
                    { id: 'spin_blur', label: 'Spin Blur' },
                    { id: 'slide_left', label: 'Slide Push' },
                  ] as const
                ).map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onApplyTransitionPreset(tr.id)}
                    className="py-1.5 px-2 rounded bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] text-xs text-slate-200 cursor-pointer"
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'shake', label: 'Beat Shake' },
                    { id: 'chromatic', label: 'Chromatic' },
                    { id: 'film_burn', label: 'Film Burn' },
                    { id: 'zoom', label: 'Ken Burns' },
                    { id: 'vignette', label: 'Vignette' },
                    { id: 'grain', label: 'Film Grain' },
                  ] as const
                ).map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() => onApplyEffectPreset(ef.id)}
                    className="py-1.5 px-2 rounded bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] text-[11px] text-slate-300 cursor-pointer"
                  >
                    {ef.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* MALAYALAM & ENGLISH CAPTIONS */}
        {tab === 'captions' && (
          <>
            <h2 className="text-sm font-semibold text-white">Malayalam &amp; English Captions</h2>

            <div className="p-3 rounded-lg bg-[#141620] border border-[#242838] space-y-2.5">
              <div className="text-xs font-medium text-slate-200">Manual Caption</div>
              <textarea
                rows={2}
                value={captionInput}
                onChange={(e) => setCaptionInput(e.target.value)}
                placeholder="Type English or മലയാളം caption..."
                className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-2 text-xs text-white resize-none"
              />
              <div className="flex flex-wrap gap-1">
                {[
                  'ഹലോ കൂട്ടുകാരേ!',
                  'അവസാനം വരെ കാണുക!',
                  'Wait for the twist!',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setCaptionInput(sample)}
                    className="px-2 py-0.5 rounded bg-[#1B1F2E] text-[10px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAddManualCaption}
                className="w-full py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
              >
                + Add Caption at Playhead
              </button>
            </div>

            <div className="p-3 rounded-lg bg-[#141620] border border-violet-500/35 space-y-2.5">
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                <span>Auto Caption &amp; Script Generator</span>
              </div>

              <div className="grid grid-cols-3 gap-1 bg-[#0C0D12] p-1 rounded-md border border-[#222638]">
                {(['english', 'malayalam', 'bilingual'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setCaptionLang(lang)}
                    className={`py-1 rounded text-[11px] font-medium capitalize cursor-pointer ${
                      captionLang === lang
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="Enter Shorts topic or script (e.g. 3 quick photography tips in Kerala)..."
                className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-2 text-xs text-white resize-none"
              />

              <button
                type="button"
                disabled={isGeneratingCaptions}
                onClick={handleGenerateAiCaptions}
                className="w-full py-2 rounded bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isGeneratingCaptions ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Generating Captions...</span>
                  </>
                ) : (
                  <span>Generate Timed Captions</span>
                )}
              </button>
            </div>
          </>
        )}

        {/* AI VOICEOVER & MIC NARRATION */}
        {tab === 'voice' && (
          <>
            <h2 className="text-sm font-semibold text-white">Voiceover &amp; Narration</h2>

            {/* Direct Mic Voiceover Studio (Works 100% on Static Website, Phone & PC) */}
            <div className="p-3 rounded-lg bg-[#141620] border border-violet-500/35 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-rose-400" />
                  <span>Record Your Voice (Malayalam / English)</span>
                </span>
                {isRecordingMic && (
                  <span className="text-[11px] font-mono-tabular font-semibold text-rose-400">
                    REC {recordSeconds.toFixed(1)}s
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Record narration directly from your phone or PC mic—automatically added to your timeline and exported inside MP4.
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleMicRecording}
                className={`w-full py-2.5 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50 ${
                  isRecordingMic
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-[#1F2437] hover:bg-[#2A314A] border border-[#323A56]'
                }`}
              >
                {isRecordingMic ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop &amp; Add to Timeline</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-rose-400" />
                    <span>Record Mic Voiceover</span>
                  </>
                )}
              </button>
            </div>

            <div className="p-3 rounded-lg bg-[#141620] border border-[#242838] space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">
                  Narration Script / Teleprompter (English or Malayalam)
                </label>
                <textarea
                  rows={4}
                  value={voiceScript}
                  onChange={(e) => setVoiceScript(e.target.value)}
                  placeholder="Write your narration script to preview speech or read while recording..."
                  className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-2 text-xs text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Voice Persona</label>
                  <select
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value as typeof voiceName)}
                    className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="Kore">Kore (Balanced)</option>
                    <option value="Puck">Puck (Energetic)</option>
                    <option value="Charon">Charon (Deep)</option>
                    <option value="Fenrir">Fenrir (Dramatic)</option>
                    <option value="Zephyr">Zephyr (Bright)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Delivery Style</label>
                  <select
                    value={voiceStyle}
                    onChange={(e) => setVoiceStyle(e.target.value)}
                    className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="Energetic, clear YouTube Shorts narrator">Shorts Host</option>
                    <option value="Calm, warm documentary storyteller">Storyteller</option>
                    <option value="Fast-paced tech reviewer">Tech Review</option>
                    <option value="Clear, professional news anchor">News Anchor</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleSpeakPreview}
                  className="py-2 rounded-lg bg-[#1A1F2E] hover:bg-[#242A3E] border border-[#2C334D] text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>{isSpeakingPreview ? 'Stop Speech' : 'Speak Preview'}</span>
                </button>

                <button
                  type="button"
                  disabled={isGeneratingVoice}
                  onClick={handleGenerateVoiceover}
                  className="py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingVoice ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Working...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>AI Voiceover</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {/* SOUND EFFECTS & MUSIC */}
        {tab === 'audio' && (
          <>
            <h2 className="text-sm font-semibold text-white">Sound Effects &amp; Beats</h2>
            <p className="text-xs text-slate-400">
              Drop instant sound effects right at your playhead position, or switch to the Video Editor Audio tab for full music tracks.
            </p>
            <div className="space-y-2">
              {(
                [
                  { kind: 'whoosh' as const, label: 'Transition Whoosh', dur: '0.7s' },
                  { kind: 'pop' as const, label: 'Caption Pop', dur: '0.25s' },
                  { kind: 'ding' as const, label: 'Highlight Bell Ding', dur: '0.9s' },
                  { kind: 'riser' as const, label: 'Tension Riser', dur: '1.4s' },
                  { kind: 'bass' as const, label: 'Bass Impact Drop', dur: '0.85s' },
                ] as const
              ).map((sfx) => (
                <button
                  key={sfx.kind}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAddSfx(sfx.kind)}
                  className="w-full p-2.5 rounded-lg bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] flex items-center justify-between text-left cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{sfx.label}</div>
                    <div className="text-[11px] font-mono-tabular text-slate-400">{sfx.dur}</div>
                  </div>
                  <Plus className="w-4 h-4 text-violet-400" />
                </button>
              ))}
            </div>
          </>
        )}

        {/* REELS & SHORTS TEMPLATES */}
        {tab === 'templates' && (
          <>
            <h2 className="text-sm font-semibold text-white">
              {isReels ? 'Instagram Reels Templates' : 'YouTube Shorts Templates'}
            </h2>
            <div className="space-y-2.5">
              {[...SHORTS_TEMPLATES]
                .sort((a, b) => {
                  const aMatches = (a.platform || 'shorts') === verticalPlatform ? 0 : 1;
                  const bMatches = (b.platform || 'shorts') === verticalPlatform ? 0 : 1;
                  return aMatches - bMatches;
                })
                .map((tpl) => {
                  const tplIsReels = tpl.platform === 'reels';
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setIsBusy(true);
                        try {
                          await onLoadShortsTemplate(tpl);
                        } finally {
                          setIsBusy(false);
                        }
                      }}
                      className="w-full p-3 rounded-lg bg-[#151823] hover:bg-[#1C2030] border border-[#25293A] hover:border-violet-500/60 text-left space-y-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{tpl.title}</span>
                        <span
                          className={`text-[10px] font-mono-tabular shrink-0 ${
                            tplIsReels ? 'text-pink-300' : 'text-violet-300'
                          }`}
                        >
                          {tplIsReels ? 'Reels' : 'Shorts'} · {formatShortTime(tpl.targetDuration)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{tpl.description}</p>
                    </button>
                  );
                })}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
