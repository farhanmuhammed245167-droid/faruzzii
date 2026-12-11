import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Film,
  FolderArchive,
  Layers,
  Play,
  Scissors,
  Sliders,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface HomePageProps {
  hasSavedProject: boolean;
  savedClipCount: number;
  onOpenEditor: (mode: 'editor' | 'reels' | 'shorts' | 'poster', loadSample?: boolean) => void;
}

const FAQS = [
  {
    q: 'Do I need to install any software to use CINE FLOW?',
    a: 'No installation is required. CINE FLOW runs completely in your browser on PC, Mac, tablet, or mobile using HTML5 Canvas, Web Audio, WebCodecs, and WebAssembly.',
  },
  {
    q: 'Is my video uploaded to an external server?',
    a: 'Your video clips, poster photos, and timelines stay locally on your device inside browser memory and IndexedDB, with optional cloud voiceover and caption tools.',
  },
  {
    q: 'What video and poster formats are supported?',
    a: 'Import MP4, MOV, WebM, MP3, WAV, PNG, and JPG. Export videos in 480p, 720p, or 1080p MP4, and export posters in PNG, JPG, or WebP up to 3x print resolution.',
  },
  {
    q: 'Does CINE FLOW support 9:16 Instagram Reels & YouTube Shorts with Malayalam and English captions?',
    a: 'Yes. Open Reels Studio or Shorts Studio for 9:16 templates (15s, 30s, 60s, 90s Reels, and 3m Shorts), Malayalam & English captions, AI voiceover narration, SFX, and 1080p MP4 export with ready-to-post hashtags.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  hasSavedProject,
  savedClipCount,
  onOpenEditor,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#09090D] text-slate-100 flex flex-col">
      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-40 bg-[#09090D]/90 backdrop-blur-md border-b border-[#1E2130]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/"
            className="flex items-center gap-2.5 text-base font-extrabold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 flex items-center justify-center shadow-sm">
              <Film className="w-4 h-4 text-white" />
            </span>
            <span>CINE FLOW</span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
          >
            <button
              type="button"
              onClick={() => onOpenEditor('editor', false)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Video Editor
            </button>
            <button
              type="button"
              onClick={() => onOpenEditor('reels', false)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reels Studio
            </button>
            <button
              type="button"
              onClick={() => onOpenEditor('shorts', false)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Shorts Studio
            </button>
            <button
              type="button"
              onClick={() => onOpenEditor('poster', false)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Poster Studio
            </button>
            <a
              href="#faq"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => onOpenEditor('editor', false)}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs sm:text-sm font-semibold text-white transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-md"
            >
              {hasSavedProject ? 'Resume Studio' : 'Open Studio'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs sm:text-sm font-semibold text-violet-300 tracking-widest uppercase">
                Online Creative Studio · Video · Shorts · Posters
              </p>

              <h1
                className="font-black tracking-wider leading-[1.02]"
                style={{
                  fontSize: 'clamp(2.85rem, 5.8vw, 4.75rem)',
                }}
              >
                <span className="bg-gradient-to-r from-white via-violet-200 to-blue-400 bg-clip-text text-transparent">
                  CINE FLOW
                </span>
              </h1>

              <h2
                className="font-bold tracking-tight text-white leading-[1.14]"
                style={{
                  fontSize: 'clamp(1.5rem, 2.6vw, 2.2rem)',
                  textWrap: 'balance',
                }}
              >
                Edit videos, YouTube Shorts, and posters right in your browser.
              </h2>

              <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-xl">
                CINE FLOW combines a multi-track timeline video editor, a 9:16 YouTube Shorts studio with Malayalam &amp; English AI captions and voiceover, and a Poster Designing Studio—free with zero installation.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenEditor('editor', false)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-sm font-semibold text-white shadow-lg transition-all cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {hasSavedProject
                      ? `Video Editor (${savedClipCount})`
                      : 'Launch Video Editor'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEditor('reels', false)}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#141722] hover:bg-[#1B1F2E] border border-pink-500/35 text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 text-pink-400" />
                  <span>Reels Studio</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEditor('shorts', false)}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#141722] hover:bg-[#1B1F2E] border border-[#282D42] text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 text-violet-400" />
                  <span>Shorts Studio</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEditor('poster', false)}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#141722] hover:bg-[#1B1F2E] border border-[#282D42] text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  <span>Poster Studio</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <PWAInstallButton />
                <a
                  href="/api/download-project"
                  download="cine-flow-app.zip"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#2A3046] bg-[#121520] hover:bg-[#1A1E2E] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderArchive className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Download App ZIP</span>
                </a>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-violet-400" />
                  Zero installation required
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-violet-400" />
                  480p, 720p &amp; 1080p MP4 export
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-violet-400" />
                  PC, tablet &amp; mobile ready
                </span>
              </div>
            </div>

            {/* Right 16:9 Hero Studio Visual */}
            <div className="lg:col-span-6">
              <div className="relative rounded-xl overflow-hidden border border-[#25293B] bg-[#11131C] shadow-2xl aspect-video">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_cineflow_studio_1796964018272.jpg"
                    alt="CINE FLOW post-production color grading and video editing workstation"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,#1E1B4B_0%,#09090D_75%)] p-8 text-center">
                    <Film className="w-12 h-12 text-violet-400 mb-3" />
                    <div className="text-lg font-bold text-white">CINE FLOW Studio</div>
                    <p className="text-xs text-slate-400 mt-1">
                      Browser-based Multi-Track Video Editor
                    </p>
                  </div>
                )}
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
                  <span>01 · Multi-Track Timeline</span>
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
            <article
              id="shorts"
              className="p-6 rounded-xl bg-[#101219] border border-[#222636] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>02 · Vertical Video</span>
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
                  <span>03 · Color &amp; Effects</span>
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
                  <span>04 · Audio, Captions &amp; Overlays</span>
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

        {/* How It Works */}
        <section
          id="workflow"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                From raw clips to finished MP4 in three steps
              </h2>
              <p className="text-sm text-slate-400">
                Everything runs locally in your browser with automatic project saving.
              </p>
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

        {/* FAQ Section for Search Indexing & User Clarity */}
        <section
          id="faq"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-[#181B28]"
        >
          <div className="max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight text-white mb-8">
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-[#1D2030] border-y border-[#1D2030]">
              {FAQS.map((item) => (
                <div key={item.q} className="py-5 space-y-1.5">
                  <h3 className="text-sm font-semibold text-white">{item.q}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#181B28] bg-[#0B0C11]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2 text-slate-300 font-semibold">
            <span>CINE FLOW</span>
            <span className="text-slate-600">·</span>
            <span className="font-normal text-slate-500">Online Browser Video Editor</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/api/download-project"
              download="cine-flow-app.zip"
              className="hover:text-slate-200 transition-colors"
            >
              Download App ZIP
            </a>
            <button
              type="button"
              onClick={() => onOpenEditor('editor', false)}
              className="hover:text-slate-200 transition-colors cursor-pointer"
            >
              Launch Editor
            </button>
            <a href="/sitemap.xml" className="hover:text-slate-200 transition-colors">
              Sitemap
            </a>
            <a href="/robots.txt" className="hover:text-slate-200 transition-colors">
              Robots
            </a>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
};
