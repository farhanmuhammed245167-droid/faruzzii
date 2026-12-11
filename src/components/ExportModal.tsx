import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Film, Loader2, Share2, X } from 'lucide-react';
import { ExportQuality, MediaAsset, ProjectState } from '../types/editor';
import { exportProjectToMP4, ExportProgress, ExportResult } from '../utils/exportEngine';
import { getExportDimensions } from '../utils/presets';
import { VerticalPlatform } from '../utils/shortsHelpers';

type ExportPlatformPreset = 'standard' | VerticalPlatform;

interface ExportModalProps {
  isOpen: boolean;
  project: ProjectState;
  assets: MediaAsset[];
  totalDuration: number;
  defaultPreset?: ExportPlatformPreset;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  project,
  assets,
  totalDuration,
  defaultPreset = 'standard',
  onClose,
}) => {
  const [quality, setQuality] = useState<ExportQuality>(
    defaultPreset === 'reels' || defaultPreset === 'shorts' ? '1080p' : '720p'
  );
  const [platformPreset, setPlatformPreset] = useState<ExportPlatformPreset>(defaultPreset);
  const [reelsCaption, setReelsCaption] = useState(
    'Edited in CINE FLOW ✨\n\n#reels #instagramreels #cineflow #videoediting #malayalamreels'
  );
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress>({ percent: 0, stage: '' });
  const [result, setResult] = useState<ExportResult | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      const nextPreset =
        defaultPreset !== 'standard'
          ? defaultPreset
          : project.aspectRatio === '9:16'
            ? 'reels'
            : 'standard';
      setPlatformPreset(nextPreset);
      if (nextPreset === 'reels' || nextPreset === 'shorts') {
        setQuality('1080p');
      }
      setShareNote(null);
      setCopiedCaption(false);
    }
  }, [isOpen, defaultPreset, project.aspectRatio]);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  if (!isOpen) return null;

  const dims = getExportDimensions(project.aspectRatio, quality);

  const handleSelectPreset = (preset: ExportPlatformPreset) => {
    setPlatformPreset(preset);
    if (preset === 'reels' || preset === 'shorts') {
      setQuality('1080p');
    }
  };

  const handleStartExport = async () => {
    setErrorMsg(null);
    setResult(null);
    setShareNote(null);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setProgress({ percent: 2, stage: 'Initializing MP4 pipeline...' });

    try {
      const assetsMap = new Map<string, MediaAsset>();
      assets.forEach((a) => assetsMap.set(a.id, a));

      const exportResult = await exportProjectToMP4(
        project,
        assetsMap,
        quality,
        (p) => setProgress(p),
        controller.signal
      );

      const url = URL.createObjectURL(exportResult.blob);
      setResult(exportResult);
      setDownloadUrl(url);

      // Trigger automatic browser download
      const a = document.createElement('a');
      a.href = url;
      a.download = exportResult.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setErrorMsg(msg);
    } finally {
      setIsExporting(false);
      abortRef.current = null;
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(reelsCaption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setShareNote('Select and copy the caption text above.');
    }
  };

  const handleShareVideo = async () => {
    if (!result) return;
    const shareFile = new File([result.blob], result.filename, { type: 'video/mp4' });
    const nav = navigator as Navigator & {
      canShare?: (data: { files?: File[] }) => boolean;
      share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
    };

    if (nav.share && nav.canShare?.({ files: [shareFile] })) {
      try {
        await nav.share({
          files: [shareFile],
          title: project.name,
          text: reelsCaption,
        });
        setShareNote('Opened device share sheet for Instagram Reels.');
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setShareNote('MP4 is saved on your device — upload it from the Instagram Reels app.');
        }
      }
    } else {
      setShareNote(
        'MP4 saved to Downloads! Open Instagram → + → Reel and pick this video.'
      );
    }
  };

  const handleCancel = () => {
    if (isExporting && abortRef.current) {
      abortRef.current.abort();
    } else {
      onClose();
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md max-h-[92vh] flex flex-col rounded-xl bg-[#12141D] border border-[#272B3E] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#232635] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-600/20 border border-violet-500/40 flex items-center justify-center text-violet-300">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Export &amp; Share Video</h3>
              <p className="text-xs text-slate-400">MP4 (H.264 / AAC) · {project.aspectRatio}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1E2232] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Platform Preset */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Export Destination</label>
            <div className="grid grid-cols-3 gap-1.5 bg-[#0D0E14] p-1 rounded-lg border border-[#222536]">
              {(
                [
                  { id: 'reels', label: 'Instagram Reels' },
                  { id: 'shorts', label: 'YT Shorts' },
                  { id: 'standard', label: 'Standard MP4' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleSelectPreset(p.id)}
                  className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                    platformPreset === p.id
                      ? p.id === 'reels'
                        ? 'bg-gradient-to-r from-pink-600 to-violet-600 text-white'
                        : 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quality Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Resolution Quality</label>
            <div className="grid grid-cols-3 gap-2">
              {(['480p', '720p', '1080p'] as ExportQuality[]).map((q) => {
                const qDims = getExportDimensions(project.aspectRatio, q);
                const active = quality === q;
                return (
                  <button
                    key={q}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setQuality(q)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-violet-600/20 border-violet-500 text-white'
                        : 'bg-[#171A26] border-[#262A3C] text-slate-300 hover:border-[#3A405B]'
                    }`}
                  >
                    <div className="text-sm font-semibold">{q}</div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                      {qDims.width}×{qDims.height}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Export Specs */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-[#0D0E14] border border-[#222536] text-xs">
            <div>
              <div className="text-slate-500 text-[11px]">Format</div>
              <div className="text-slate-200 font-medium mt-0.5">
                {platformPreset === 'reels' ? 'Reels MP4' : 'MP4'}
              </div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Resolution</div>
              <div className="text-slate-200 font-medium font-mono-tabular mt-0.5">
                {dims.width}×{dims.height}
              </div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Duration</div>
              <div className="text-slate-200 font-medium font-mono-tabular mt-0.5">
                {totalDuration.toFixed(1)}s
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          {isExporting && (
            <div className="space-y-2 p-3.5 rounded-lg bg-[#161924] border border-violet-500/30">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-200 font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                  <span className="truncate max-w-[230px]">{progress.stage}</span>
                </span>
                <span className="font-mono-tabular text-violet-300 font-semibold">
                  {progress.percent}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#232738] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Success Result + Ready to Post Reels Kit */}
          {result && downloadUrl && !isExporting && (
            <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>MP4 Ready ({formatBytes(result.sizeBytes)})</span>
                </div>
                <span className="text-[11px] text-slate-400 truncate max-w-[160px]">
                  {result.filename}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={downloadUrl}
                  download={result.filename}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download MP4</span>
                </a>
                <button
                  type="button"
                  onClick={handleShareVideo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gradient-to-r from-pink-600 to-violet-600 hover:from-pink-500 hover:to-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share to Reels</span>
                </button>
              </div>

              {(platformPreset === 'reels' || project.aspectRatio === '9:16') && (
                <div className="pt-2.5 border-t border-emerald-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-200">
                      Instagram Reels Caption &amp; Hashtags
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#181B28] border border-[#2C3147] text-[10px] text-slate-200 hover:text-white cursor-pointer"
                    >
                      {copiedCaption ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Caption</span>
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={reelsCaption}
                    onChange={(e) => setReelsCaption(e.target.value)}
                    className="w-full rounded bg-[#0C0D12] border border-[#262A3C] px-2.5 py-1.5 text-[11px] text-slate-200 resize-none"
                  />
                </div>
              )}

              {shareNote && (
                <p className="text-[11px] text-slate-300 leading-relaxed">{shareNote}</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[#232635] bg-[#0E1017] shrink-0">
          <button
            type="button"
            onClick={handleCancel}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-[#1A1D2B] hover:bg-[#23273A] border border-[#2A2E42] cursor-pointer"
          >
            {isExporting ? 'Cancel Export' : 'Close'}
          </button>
          {!isExporting && (
            <button
              type="button"
              disabled={totalDuration <= 0.05}
              onClick={handleStartExport}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-45 cursor-pointer shadow-md"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {result
                  ? 'Re-Export MP4'
                  : platformPreset === 'reels'
                    ? 'Export Reels MP4'
                    : 'Export MP4'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
