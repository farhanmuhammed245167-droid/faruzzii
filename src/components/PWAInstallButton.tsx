import React, { useState } from 'react';
import { Download, ExternalLink, FolderArchive, Loader2, MonitorSmartphone, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { downloadArchiveFile } from '../utils/downloadHelper';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install CINE FLOW on Phone or PC"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#2A3046] bg-[#141724] hover:bg-[#1B1F30] text-slate-100 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${className}`}
      >
        <MonitorSmartphone className="w-3.5 h-3.5 text-violet-400 shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#262B3E] bg-[#11131B] p-6 text-slate-100 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="CINE FLOW icon"
                  className="w-11 h-11 rounded-xl border border-[#2B3148] shrink-0"
                />
                <div>
                  <h3 className="text-base font-bold text-white">Install CINE FLOW App</h3>
                  <p className="text-xs text-slate-400">
                    Add to Phone Home Screen or PC Desktop
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1C2030] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-xl border border-violet-500/35 bg-violet-500/10 p-3.5 space-y-2.5">
                <p className="text-xs text-slate-200 leading-relaxed">
                  Open CINE FLOW in a full browser tab first so Chrome, Edge, or Safari can install the app directly onto your device.
                </p>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full Tab to Install</span>
                </a>
              </div>
            )}

            {isIOS ? (
              <div className="rounded-xl border border-[#23283B] bg-[#0B0D13] p-4 space-y-2.5 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Share className="w-4 h-4 text-blue-400" />
                  <span>iPhone / iPad (Safari)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                  <li>
                    Tap the <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="rounded-xl border border-[#23283B] bg-[#0B0D13] p-4 space-y-3 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Smartphone className="w-4 h-4 text-violet-400" />
                  <span>Android &amp; PC (Chrome / Edge)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                  <li>
                    Open the browser menu (<strong className="text-white">⋮</strong> on mobile) or click the <strong className="text-white">Install</strong> icon in the PC address bar.
                  </li>
                  <li>
                    Choose <strong className="text-white">Install App</strong> or <strong className="text-white">Add to Home screen</strong>.
                  </li>
                </ol>
              </div>
            )}

            <div className="pt-1 border-t border-[#202434] space-y-2">
              {zipError && (
                <p className="text-xs text-rose-300">{zipError}</p>
              )}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={downloadingZip}
                  onClick={async () => {
                    setDownloadingZip(true);
                    setZipError(null);
                    try {
                      await downloadArchiveFile('/api/download-website', 'cine-flow-website.zip');
                    } catch (err) {
                      setZipError(err instanceof Error ? err.message : 'Download failed');
                    } finally {
                      setDownloadingZip(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {downloadingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5" />
                  )}
                  <span>{downloadingZip ? 'Preparing ZIP...' : 'Download Website (.zip)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A1E2D] hover:bg-[#23283B] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-[#1B160B] px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode — Cached studio active</span>
    </div>
  );
};
