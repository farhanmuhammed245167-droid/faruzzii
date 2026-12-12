import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Film,
  FolderArchive,
  Globe,
  Layers,
  Loader2,
  Menu,
  Play,
  Scissors,
  Sliders,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { downloadArchiveFile } from '../utils/downloadHelper';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface HomePageProps {
  hasSavedProject: boolean;
  savedClipCount: number;
  onOpenEditor: (mode: 'editor' | 'reels' | 'shorts' | 'poster', loadSample?: boolean) => void;
}

type StudioShowcaseId = 'editor' | 'reels' | 'shorts' | 'poster';

interface StudioShowcaseItem {
  id: StudioShowcaseId;
  label: string;
  headline: string;
  description: string;
  resolution: string;
  tracks: string;
  exportFormat: string;
  highlights: string[];
  ctaLabel: string;
}

const STUDIO_SHOWCASES: StudioShowcaseItem[] = [
  {
    id: 'editor',
    label: 'Video Editor',
    headline: 'Multi-track timeline editing right in your browser',
    description:
      'Arrange video clips, image overlays, background music, and animated captions across 4 dedicated tracks with real-time Canvas playback and precision splitting.',
    resolution: '480p · 720p · 1080p',
    tracks: '4 Timeline Tracks',
    exportFormat: 'MP4 (H.264 + AAC)',
    highlights: [
      'Trim, cut, split at playhead, and freeze-frame tools',
      'Speed scaling from 0.25x slow-motion up to 4x timelapse',
      '8 cinema filters, 5 visual effects, and 4 clip transitions',
    ],
    ctaLabel: 'Open Video Editor',
  },
  {
    id: 'reels',
    label: 'Reels Studio',
    headline: 'Vertical 9:16 Instagram Reels with beat-sync pacing',
    description:
      'Build 15s, 30s, 60s, and 90s Reels using safe-area framing guides, blurred landscape backdrops, kinetic stickers, and ready-to-copy caption hashtags.',
    resolution: '1080 × 1920 (9:16)',
    tracks: '15s / 30s / 60s / 90s',
    exportFormat: 'MP4 Vertical Ready',
    highlights: [
      'Built-in 9:16 Instagram UI safe-zone overlay',
      'One-click blur fill for horizontal clips',
      'Direct MP4 share & local project auto-save',
    ],
    ctaLabel: 'Open Reels Studio',
  },
  {
    id: 'shorts',
    label: 'Shorts Studio',
    headline: 'YouTube Shorts with Malayalam & English timed captions',
    description:
      'Assemble intro hook cards, main footage, outro calls-to-action, background music, and bilingual Malayalam or English captions tuned for 9:16 screens.',
    resolution: '1080 × 1920 (Up to 3m)',
    tracks: 'Captions + Voiceover',
    exportFormat: 'MP4 Shorts Export',
    highlights: [
      'Malayalam, English, and bilingual caption timing',
      'Built-in lofi, synth, and ambient audio tracks',
      'Scene reorder controls and transition presets',
    ],
    ctaLabel: 'Open Shorts Studio',
  },
  {
    id: 'poster',
    label: 'Poster Studio',
    headline: 'Canva-style poster, thumbnail, and flyer designer',
    description:
      'Design YouTube thumbnails, Instagram posters, festival flyers, and event banners using drag-and-drop shapes, vector graphics, custom fonts, and photo layers.',
    resolution: 'Up to 3x Print Scale',
    tracks: 'Multi-Layer Canvas',
    exportFormat: 'PNG · JPG · WebP',
    highlights: [
      '14 geometric frames & 26 crisp vector graphics',
      'Curated English & Malayalam font pairings',
      'Instant templates for 1:1, 4:5, 16:9, and A4 layouts',
    ],
    ctaLabel: 'Open Poster Studio',
  },
];

const FORMAT_SPECS = [
  {
    studio: 'Video Timeline',
    inputs: 'MP4, MOV, WebM, PNG, JPG',
    outputs: '480p / 720p / 1080p MP4',
    ratio: '16:9 · 9:16 · 1:1 · 4:5',
  },
  {
    studio: 'Reels & Shorts',
    inputs: 'Multi-clip Video, Audio, Text',
    outputs: '1080×1920 Vertical MP4',
    ratio: '9:16 (15s–180s)',
  },
  {
    studio: 'Poster Designer',
    inputs: 'PNG, JPG, WebP, SVG Graphics',
    outputs: '1x / 2x / 3x PNG, JPG, WebP',
    ratio: '1:1 · 4:5 · 16:9 · A4',
  },
  {
    studio: 'Audio Engine',
    inputs: 'MP3, WAV, AAC, Video Audio',
    outputs: 'OfflineAudioContext Stereo Mix',
    ratio: 'Fade In / Out + Volume',
  },
];

const FAQS = [
  {
    q: 'Can I use CINE FLOW as a website on both phone and PC without installing software?',
    a: 'Yes. CINE FLOW opens directly in Chrome, Safari, Edge, or Firefox on Android, iPhone, Windows, and Mac. You can also click Install Web App to pin it as a standalone shortcut.',
  },
  {
    q: 'How can I publish this website online for free without a credit card?',
    a: 'Click Download Website (.zip) on this page to download the ready-to-host website files. Unzip the folder and drag-and-drop it into Netlify Drop (app.netlify.com/drop) or Cloudflare Pages—no credit card or coding required.',
  },
  {
    q: 'Are my videos and photos uploaded to external servers?',
    a: 'No. Your video clips, audio files, poster images, and timelines remain locally inside your browser memory and IndexedDB on your own device.',
  },
  {
    q: 'Does CINE FLOW support 9:16 Reels and YouTube Shorts with Malayalam captions?',
    a: 'Yes. Switch to Reels Studio or Shorts Studio for 9:16 framing guides, Malayalam & English fonts, soundtracks, and 1080p MP4 export.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  hasSavedProject,
  savedClipCount,
  onOpenEditor,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [activeShowcase, setActiveShowcase] = useState<StudioShowcaseId>('editor');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showFreePublish, setShowFreePublish] = useState(false);
  const [downloadingKind, setDownloadingKind] = useState<'website' | 'source' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownloadZip = async (kind: 'website' | 'source') => {
    if (downloadingKind) return;
    setDownloadingKind(kind);
    setDownloadError(null);
    try {
      await downloadArchiveFile(
        kind === 'website' ? '/api/download-website' : '/api/download-project',
        kind === 'website' ? 'cine-flow-website.zip' : 'cine-flow-app.zip'
      );
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Could not download ZIP inside preview. Open in a full browser tab and try again.'
      );
    } finally {
      setDownloadingKind(null);
    }
  };

  const currentShowcase =
    STUDIO_SHOWCASES.find((s) => s.id === activeShowcase) || STUDIO_SHOWCASES[0];

  const handleNavLaunch = (mode: StudioShowcaseId) => {
    setMobileMenuOpen(false);
    onOpenEditor(mode, false);
  };

  return (
    <div className="min-h-screen bg-[#09090D] text-slate-100 flex flex-col">
      {/* Top Website Navigation Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-40 bg-[#09090D]/95 backdrop-blur-md border-b border-[#1E2130]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            className="flex items-center gap-2.5 text-base font-extrabold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 flex items-center justify-center shadow-sm">
              <Film className="w-4 h-4 text-white" />
            </span>
            <span>CINE FLOW</span>
          </a>

          {/* Zone 2: Clean Single-Line Website Nav Links */}
          <nav
            aria-label="Primary website navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
          >
            <a
              href="#studios"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Studios
            </a>
            <a
              href="#features"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#formats"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Formats
            </a>
            <a
              href="#workflow"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#faq"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action (plus mobile menu trigger on <md) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenEditor('editor', false)}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs sm:text-sm font-semibold text-white transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-md"
            >
              {hasSavedProject ? 'Resume Studio' : 'Open Studio'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden p-2 rounded-lg border border-[#232738] bg-[#121520] text-slate-200 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Website Drawer Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#1E2130] bg-[#0C0E15] px-4 py-4 space-y-2">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <a
                href="#studios"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg text-slate-300 hover:bg-[#161926] hover:text-white"
              >
                Studios
              </a>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg text-slate-300 hover:bg-[#161926] hover:text-white"
              >
                Features
              </a>
              <a
                href="#formats"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg text-slate-300 hover:bg-[#161926] hover:text-white"
              >
                Formats
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded-lg text-slate-300 hover:bg-[#161926] hover:text-white"
              >
                FAQ
              </a>
            </div>
            <div className="pt-2 border-t border-[#1C2030] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleNavLaunch('reels')}
                className="px-3 py-2 rounded-lg bg-[#141724] border border-[#262B3F] text-xs font-medium text-slate-200 text-left cursor-pointer"
              >
                Reels Studio
              </button>
              <button
                type="button"
                onClick={() => handleNavLaunch('poster')}
                className="px-3 py-2 rounded-lg bg-[#141724] border border-[#262B3F] text-xs font-medium text-slate-200 text-left cursor-pointer"
              >
                Poster Studio
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs sm:text-sm font-medium text-violet-300">
                Web Creative Studio · Video · Reels · Shorts · Posters
              </p>

              <h1
                className="font-bold tracking-tight text-white leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.35rem, 4.3vw, 3.85rem)',
                  textWrap: 'balance',
                }}
              >
                <span className="bg-gradient-to-r from-white via-violet-200 to-blue-400 bg-clip-text text-transparent">
                  CINE FLOW
                </span>{' '}
                online video, Shorts, and poster studio.
              </h1>

              <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-xl">
                Edit multi-track timeline videos, craft 9:16 Instagram Reels and YouTube Shorts with Malayalam &amp; English captions, and design posters right on this website—free in any phone or PC browser.
              </p>

              {/* Primary & Studio Quick-Launch Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenEditor('editor', false)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-sm font-semibold text-white shadow-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {hasSavedProject
                      ? `Resume Video Editor (${savedClipCount})`
                      : 'Launch Video Editor'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEditor('reels', false)}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#141722] hover:bg-[#1B1F2E] border border-[#282D42] text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Smartphone className="w-4 h-4 text-pink-400" />
                  <span>Reels Studio</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEditor('shorts', false)}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#141722] hover:bg-[#1B1F2E] border border-[#282D42] text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Smartphone className="w-4 h-4 text-violet-400" />
                  <span>Shorts Studio</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEditor('poster', false)}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#141722] hover:bg-[#1B1F2E] border border-[#282D42] text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  <span>Poster Studio</span>
                </button>
              </div>

              {/* Website Export & Browser Install Utility Strip */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={downloadingKind !== null}
                  onClick={() => handleDownloadZip('website')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#2A3046] bg-[#121520] hover:bg-[#1A1E2E] disabled:opacity-60 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {downloadingKind === 'website' ? (
                    <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
                  ) : (
                    <FolderArchive className="w-4 h-4 text-blue-400 shrink-0" />
                  )}
                  <span>
                    {downloadingKind === 'website'
                      ? 'Preparing Website ZIP...'
                      : 'Download Website (.zip)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFreePublish(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#2A3046] bg-[#121520] hover:bg-[#1A1E2E] px-3.5 py-2 text-xs sm:text-sm font-medium text-violet-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Globe className="w-4 h-4 text-violet-400 shrink-0" />
                  <span>Publish Free (No Card)</span>
                </button>
                <PWAInstallButton />
              </div>

              {downloadError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2">
                  <span>{downloadError}</span>
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-white underline underline-offset-2"
                  >
                    <span>Open Full Tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {/* Clean unboxed metadata */}
              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-violet-400" />
                  Runs directly in browser
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>480p, 720p &amp; 1080p MP4 export</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Phone, tablet &amp; PC compatible</span>
              </div>
            </div>

            {/* Right 16:9 Hero Studio Visual */}
            <div className="lg:col-span-6">
              <div className="relative rounded-xl overflow-hidden border border-[#25293B] bg-[#11131C] shadow-2xl aspect-video">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_cineflow_studio_1796964018272.jpg"
                    alt="CINE FLOW browser video editing, Reels, and poster workstation"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,#1E1B4B_0%,#09090D_75%)] p-8 text-center">
                    <Film className="w-12 h-12 text-violet-400 mb-3" />
                    <div className="text-lg font-bold text-white">CINE FLOW Studio</div>
                    <p className="text-xs text-slate-400 mt-1">
                      Browser-based Multi-Track Video &amp; Poster Website
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive 4-Studio Website Showcase */}
        <section
          id="studios"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Four dedicated studios inside one website
              </h2>
              <p className="text-sm sm:text-base text-slate-400 mt-2">
                Choose the workspace tailored to your format—each opens instantly in your browser tab with saved local storage.
              </p>
            </div>

            {/* Segmented Interactive Tab Bar */}
            <div
              role="tablist"
              aria-label="CINE FLOW creative studios"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#121520] border border-[#232738]"
            >
              {STUDIO_SHOWCASES.map((studio) => {
                const active = studio.id === activeShowcase;
                return (
                  <button
                    key={studio.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveShowcase(studio.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {studio.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch rounded-xl border border-[#222636] bg-[#101219] p-6 sm:p-8">
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                  <span>{currentShowcase.resolution}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentShowcase.tracks}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentShowcase.exportFormat}</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                  {currentShowcase.headline}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {currentShowcase.description}
                </p>
                <ul className="space-y-2 pt-1">
                  {currentShowcase.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-slate-300">
                      <Check className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenEditor(currentShowcase.id, false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs sm:text-sm font-semibold text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{currentShowcase.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {currentShowcase.id !== 'poster' && (
                  <button
                    type="button"
                    onClick={() => onOpenEditor(currentShowcase.id, true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#161A27] hover:bg-[#1E2334] border border-[#292F45] text-xs sm:text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Try With Sample Clip
                  </button>
                )}
              </div>
            </div>

            {/* Interactive SVG/CSS Workspace Preview Schematic */}
            <div className="lg:col-span-6 rounded-lg border border-[#222636] bg-[#0A0B10] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-300">
                  {currentShowcase.label} Preview
                </span>
                <span className="font-mono-tabular">{currentShowcase.resolution}</span>
              </div>

              {currentShowcase.id === 'poster' ? (
                <div className="grid grid-cols-3 gap-3 items-center py-2">
                  <div className="col-span-2 aspect-[4/3] rounded-lg border border-[#262B3E] bg-gradient-to-br from-[#1B1834] via-[#111626] to-[#0D1119] p-4 flex flex-col justify-between">
                    <div className="text-[11px] font-medium text-violet-300">Canva-Style Canvas</div>
                    <div className="space-y-1">
                      <div className="text-lg font-extrabold tracking-tight text-white">
                        FESTIVAL NIGHT
                      </div>
                      <div className="text-xs text-slate-300">Custom Shapes · Fonts · Layers</div>
                    </div>
                  </div>
                  <div className="space-y-2 text-xs text-slate-400">
                    <div className="p-2.5 rounded-md border border-[#23283A] bg-[#121520] text-slate-200">
                      14 Shapes
                    </div>
                    <div className="p-2.5 rounded-md border border-[#23283A] bg-[#121520] text-slate-200">
                      26 Graphics
                    </div>
                    <div className="p-2.5 rounded-md border border-[#23283A] bg-[#121520] text-slate-200">
                      3x Export
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 py-1">
                  <div className="flex items-center justify-center rounded-lg border border-[#232738] bg-[#0E111A] py-6">
                    <div
                      className={`rounded-md border border-violet-500/40 bg-gradient-to-br from-[#1C1A35] to-[#101827] flex flex-col items-center justify-center text-center px-4 ${
                        currentShowcase.id === 'editor'
                          ? 'w-56 h-32'
                          : 'w-24 h-40'
                      }`}
                    >
                      <Play className="w-6 h-6 text-violet-300 mb-1.5" />
                      <span className="text-[11px] font-semibold text-white">
                        {currentShowcase.id === 'editor' ? '16:9 Master' : '9:16 Safe Zone'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5 font-mono-tabular text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="w-14 text-slate-500">Video</span>
                      <div className="flex-1 h-4 rounded bg-violet-600/35 border border-violet-500/40" />
                      <div className="w-1/3 h-4 rounded bg-blue-600/35 border border-blue-500/40" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-14 text-slate-500">Captions</span>
                      <div className="w-1/2 h-4 rounded bg-emerald-500/25 border border-emerald-500/40" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-14 text-slate-500">Audio</span>
                      <div className="flex-1 h-4 rounded bg-amber-500/25 border border-amber-500/40" />
                    </div>
                  </div>
                </div>
              )}

              <div className="text-xs text-slate-500 flex items-center justify-between pt-2 border-t border-[#1D2030]">
                <span>Auto-saved to browser storage</span>
                <span className="font-mono-tabular">WebCodecs · FFmpeg.wasm</span>
              </div>
            </div>
          </div>
        </section>

        {/* Core Editing Capabilities (Asymmetric Bento Grid) */}
        <section
          id="features"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Complete post-production tools in one web tab
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-2">
              Every editing control updates your live Canvas preview immediately and renders directly into standard MP4 video.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* 01 - Wide */}
            <article className="md:col-span-2 p-6 rounded-xl bg-[#101219] border border-[#222636] flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>01. Multi-Track Timeline</span>
                  <Scissors className="w-4 h-4 text-violet-400" />
                </div>
                <h3 className="text-lg font-semibold text-white">
                  Precision Trim, Split &amp; Speed Control
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                  Drag clip edges to trim start or end frames, split at the playhead with a single click or keyboard shortcut, reorder clips with magnetic snapping, and scale playback speed smoothly from 0.25x slow-motion up to 4x timelapse.
                </p>
              </div>
              <div className="text-xs text-slate-500 font-mono-tabular">
                MP4 · MOV · WebM · 4 Dedicated Tracks · Undo / Redo History
              </div>
            </article>

            {/* 02 */}
            <article className="p-6 rounded-xl bg-[#101219] border border-[#222636] flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>02. Vertical Video</span>
                  <Smartphone className="w-4 h-4 text-blue-400" />
                </div>
                <h3 className="text-lg font-semibold text-white">
                  Instagram Reels &amp; Shorts 9:16
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Create 15s, 30s, 60s &amp; 90s Instagram Reels or YouTube Shorts with vertical safe-area guides, beat-sync FX, blurred backdrop fill, and direct MP4 share.
                </p>
              </div>
              <div className="text-xs text-slate-500 font-mono-tabular">
                1080×1920 Reels &amp; Shorts Export Ready
              </div>
            </article>

            {/* 03 */}
            <article className="p-6 rounded-xl bg-[#101219] border border-[#222636] flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>03. Color &amp; Effects</span>
                  <Sliders className="w-4 h-4 text-violet-400" />
                </div>
                <h3 className="text-lg font-semibold text-white">
                  Live Grading &amp; Cinema Filters
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Dial in brightness, contrast, saturation, exposure, and hue, or apply Teal &amp; Orange, Vintage 35mm, Noir B&amp;W, Vignette, Film Grain, and transitions.
                </p>
              </div>
              <div className="text-xs text-slate-500 font-mono-tabular">
                8 Filters · 5 Visual Effects · 4 Transitions
              </div>
            </article>

            {/* 04 - Wide */}
            <article className="md:col-span-2 p-6 rounded-xl bg-[#101219] border border-[#222636] flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>04. Audio, Captions &amp; Overlays</span>
                  <Layers className="w-4 h-4 text-blue-400" />
                </div>
                <h3 className="text-lg font-semibold text-white">
                  Music Mixing, Animated Text &amp; Image Layers
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                  Layer background music with fade-in/out envelopes and waveform previews, drop PNG/JPG image overlays onto the canvas, and style animated titles, lower-thirds, or Shorts captions with direct drag positioning.
                </p>
              </div>
              <div className="text-xs text-slate-500 font-mono-tabular">
                OfflineAudioContext Mixdown · WebCodecs &amp; FFmpeg.wasm MP4 Export
              </div>
            </article>
          </div>
        </section>

        {/* Supported Formats & Export Specifications */}
        <section
          id="formats"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Supported formats and export specifications
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-2">
              Standard web media formats rendered client-side with zero watermark.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#222636] bg-[#101219]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#222636] text-xs font-semibold text-slate-400">
                  <th className="py-3.5 px-5">Studio Module</th>
                  <th className="py-3.5 px-5">Supported Inputs</th>
                  <th className="py-3.5 px-5">Export Outputs</th>
                  <th className="py-3.5 px-5">Aspect Ratios</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B1F2D]">
                {FORMAT_SPECS.map((row) => (
                  <tr key={row.studio} className="hover:bg-[#141722]/60 transition-colors">
                    <td className="py-3.5 px-5 font-medium text-white whitespace-nowrap">
                      {row.studio}
                    </td>
                    <td className="py-3.5 px-5 text-slate-300">{row.inputs}</td>
                    <td className="py-3.5 px-5 text-slate-300 font-mono-tabular text-xs sm:text-sm">
                      {row.outputs}
                    </td>
                    <td className="py-3.5 px-5 text-slate-400 font-mono-tabular text-xs sm:text-sm">
                      {row.ratio}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* How It Works & Free Website Hosting */}
        <section
          id="workflow"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                From raw clips to finished MP4 in three steps
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Everything runs locally in your browser with automatic project saving. Want to publish your own copy as a free public website without a credit card? Download the static website bundle anytime.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={downloadingKind !== null}
                  onClick={() => handleDownloadZip('website')}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-violet-300 hover:text-violet-200 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {downloadingKind === 'website' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderArchive className="w-4 h-4" />
                  )}
                  <span>
                    {downloadingKind === 'website' ? 'Preparing ZIP...' : 'Download Website (.zip)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFreePublish(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 hover:text-blue-200 transition-colors cursor-pointer"
                >
                  <Globe className="w-4 h-4" />
                  <span>Free Publish Guide</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="p-5 rounded-xl bg-[#0F1118] border border-[#202434] space-y-2">
                <div className="text-xs font-mono-tabular text-violet-400">Step 01</div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span>Import Media</span>
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Drop MP4, MOV, audio, or image files into CINE FLOW—or generate sample footage in one click.
                </p>
              </div>
              <div className="p-5 rounded-xl bg-[#0F1118] border border-[#202434] space-y-2">
                <div className="text-xs font-mono-tabular text-violet-400">Step 02</div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-slate-400" />
                  <span>Edit &amp; Grade</span>
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Trim, split, adjust speed, layer background music, add captions, and color-grade live.
                </p>
              </div>
              <div className="p-5 rounded-xl bg-[#0F1118] border border-[#202434] space-y-2">
                <div className="text-xs font-mono-tabular text-violet-400">Step 03</div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Film className="w-4 h-4 text-slate-400" />
                  <span>Export MP4</span>
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Choose 480p, 720p, or 1080p quality and download your rendered MP4 directly to your device.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive FAQ Accordion */}
        <section
          id="faq"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight text-white mb-8">
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-[#1D2030] border-y border-[#1D2030]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-white">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-violet-300' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-sm text-slate-400 leading-relaxed pr-6">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Multi-Column Website Footer */}
      <footer className="border-t border-[#181B28] bg-[#0B0C11]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-3 gap-8 text-xs text-slate-400">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Film className="w-4 h-4 text-violet-400" />
              <span>CINE FLOW</span>
            </div>
            <p className="text-slate-500 leading-relaxed max-w-xs">
              Online video editor, 9:16 Reels &amp; Shorts studio, and poster design website for phone and PC browsers.
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-200">Studios</div>
            <div className="flex flex-col items-start gap-1.5">
              <button
                type="button"
                onClick={() => onOpenEditor('editor', false)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Video Editor
              </button>
              <button
                type="button"
                onClick={() => onOpenEditor('reels', false)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Instagram Reels Studio
              </button>
              <button
                type="button"
                onClick={() => onOpenEditor('shorts', false)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                YouTube Shorts Studio
              </button>
              <button
                type="button"
                onClick={() => onOpenEditor('poster', false)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Poster Design Studio
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-200">Website &amp; Hosting</div>
            <div className="flex flex-col items-start gap-1.5">
              <button
                type="button"
                disabled={downloadingKind !== null}
                onClick={() => handleDownloadZip('website')}
                className="hover:text-white disabled:opacity-60 transition-colors cursor-pointer text-left"
              >
                {downloadingKind === 'website' ? 'Preparing Website ZIP...' : 'Download Static Website (.zip)'}
              </button>
              <button
                type="button"
                disabled={downloadingKind !== null}
                onClick={() => handleDownloadZip('source')}
                className="hover:text-white disabled:opacity-60 transition-colors cursor-pointer text-left"
              >
                {downloadingKind === 'source' ? 'Preparing Source ZIP...' : 'Download Full Source Code (.zip)'}
              </button>
              <a href="/sitemap.xml" className="hover:text-white transition-colors">
                XML Sitemap
              </a>
              <a href="/robots.txt" className="hover:text-white transition-colors">
                Robots.txt
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-[#141722] py-4 text-center text-xs text-slate-500">
          © 2026 CINE FLOW · Free Online Video, Reels, Shorts &amp; Poster Website
        </div>
      </footer>
      <OfflineIndicator />

      {showFreePublish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowFreePublish(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#262B3E] bg-[#11131B] p-6 text-slate-100 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-white">
                  Publish CINE FLOW Website Free (No Credit Card)
                </h3>
                <p className="text-xs text-slate-400">
                  Go live on your own public URL in under 1 minute without Google Cloud billing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFreePublish(false)}
                aria-label="Close publish guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1C2030] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-300">
              <div className="rounded-xl border border-[#23283B] bg-[#0B0D13] p-4 space-y-2.5">
                <div className="font-semibold text-white">
                  Step 1 · Download Website Bundle
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Download the ready-to-host website ZIP file and unzip/extract it on your phone or PC.
                </p>
                <button
                  type="button"
                  disabled={downloadingKind !== null}
                  onClick={() => handleDownloadZip('website')}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer"
                >
                  {downloadingKind === 'website' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {downloadingKind === 'website'
                      ? 'Preparing cine-flow-website.zip...'
                      : 'Download cine-flow-website.zip'}
                  </span>
                </button>
                {downloadError && (
                  <p className="text-xs text-rose-300">{downloadError}</p>
                )}
              </div>

              <div className="rounded-xl border border-[#23283B] bg-[#0B0D13] p-4 space-y-2.5">
                <div className="font-semibold text-white">
                  Step 2 · Drag &amp; Drop to Free Hosting (No Card Needed)
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Open Netlify Drop (free account via Email or GitHub—no credit card required) and drag the extracted folder onto the upload box to get your live website URL instantly.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="https://app.netlify.com/drop"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3148] bg-[#151926] hover:bg-[#1D2234] px-3 py-1.5 text-xs font-medium text-white transition-colors"
                  >
                    <span>Open Netlify Drop</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://dash.cloudflare.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3148] bg-[#151926] hover:bg-[#1D2234] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                  >
                    <span>Cloudflare Pages</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowFreePublish(false)}
                className="rounded-lg bg-[#1A1E2D] hover:bg-[#23283B] px-4 py-2 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
