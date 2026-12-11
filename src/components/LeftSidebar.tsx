import React, { useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  Search,
  Sliders,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  EffectPresetId,
  FilterPresetId,
  MediaAsset,
  SidebarTab,
  TimelineClip,
  TransitionType,
} from '../types/editor';
import {
  CANVA_VIDEO_ELEMENTS,
  CanvaVideoElementCategory,
  CanvaVideoElementDef,
  CAPCUT_STICKERS,
  CapCutStickerDef,
  EFFECT_PRESETS,
  EffectCategory,
  FILTER_PRESETS,
  formatShortTime,
  TEXT_TEMPLATES,
  TextTemplate,
  TRANSITION_PRESETS,
} from '../utils/presets';

interface LeftSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  assets: MediaAsset[];
  selectedClip: TimelineClip | null;
  onUploadFiles: (files: FileList) => void;
  onTriggerFilePicker: (accept: string) => void;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onDeleteAsset: (id: string) => void;
  onLoadSampleVideo: () => void;
  onAddBuiltInMusic: (preset: 'lofi' | 'synth' | 'ambient') => void;
  onAddBuiltInOverlay: (kind: 'badge' | 'subscribe' | 'frame') => void;
  onAddSticker: (sticker: CapCutStickerDef) => void;
  onAddCanvaElement: (element: CanvaVideoElementDef) => void;
  onAddTextTemplate: (template: TextTemplate) => void;
  onApplyFilter: (filterId: FilterPresetId) => void;
  onApplyEffect: (effectId: EffectPresetId) => void;
  onUpdateEffectIntensity: (intensity: number) => void;
  onApplyTransition: (transition: TransitionType, duration?: number) => void;
  isGeneratingAsset: boolean;
}

const TABS: Array<{ id: SidebarTab; label: string; icon: React.ReactNode }> = [
  { id: 'media', label: 'Media', icon: <Film className="w-4 h-4" /> },
  { id: 'audio', label: 'Audio', icon: <Music className="w-4 h-4" /> },
  { id: 'text', label: 'Text', icon: <Type className="w-4 h-4" /> },
  { id: 'stickers', label: 'Elements', icon: <Smile className="w-4 h-4" /> },
  { id: 'effects', label: 'Effects', icon: <Wand2 className="w-4 h-4" /> },
  { id: 'filters', label: 'Filters', icon: <Sliders className="w-4 h-4" /> },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  assets,
  selectedClip,
  onUploadFiles,
  onTriggerFilePicker,
  onAddAssetToTimeline,
  onDeleteAsset,
  onLoadSampleVideo,
  onAddBuiltInMusic,
  onAddBuiltInOverlay,
  onAddSticker,
  onAddCanvaElement,
  onAddTextTemplate,
  onApplyFilter,
  onApplyEffect,
  onUpdateEffectIntensity,
  onApplyTransition,
  isGeneratingAsset,
}) => {
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [effectCat, setEffectCat] = useState<'All' | EffectCategory>('All');
  const [filterCat, setFilterCat] = useState<'All' | 'Cinema' | 'Film' | 'Vibe'>('All');
  const [elementSearch, setElementSearch] = useState('');
  const [canvaElCat, setCanvaElCat] = useState<'All' | CanvaVideoElementCategory>('All');

  const visualAssets = assets.filter((a) => a.type === 'video' || a.type === 'image');
  const audioAssets = assets.filter((a) => a.type === 'audio');

  const filteredEffects =
    effectCat === 'All' ? EFFECT_PRESETS : EFFECT_PRESETS.filter((e) => e.category === effectCat);
  const filteredFilters =
    filterCat === 'All' ? FILTER_PRESETS : FILTER_PRESETS.filter((f) => f.category === filterCat);

  const elQuery = elementSearch.trim().toLowerCase();
  const filteredCanvaElements = CANVA_VIDEO_ELEMENTS.filter((el) => {
    const catOk = canvaElCat === 'All' || el.category === canvaElCat;
    const qOk =
      !elQuery ||
      el.label.toLowerCase().includes(elQuery) ||
      (el.labelText || '').toLowerCase().includes(elQuery);
    return catOk && qOk;
  });
  const filteredStickers = CAPCUT_STICKERS.filter(
    (s) => !elQuery || s.label.toLowerCase().includes(elQuery)
  );

  return (
    <aside className="flex h-full bg-[#0E0F15] border-r border-[#232635] shrink-0">
      {/* Narrow Icon Rail */}
      <nav
        aria-label="Editor tools"
        className="w-16 bg-[#0B0C11] border-r border-[#232635] flex flex-col items-center py-2.5 gap-1.5 shrink-0"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`w-12 py-2 rounded-lg flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#171A24] border border-transparent'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Tool Drawer Content */}
      <div
        className="w-64 lg:w-72 flex flex-col min-h-0 overflow-y-auto p-3.5 gap-4"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          if (e.dataTransfer.files?.length) onUploadFiles(e.dataTransfer.files);
        }}
      >
        {activeTab === 'media' && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Media Library</h2>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {visualAssets.length} items
              </span>
            </div>

            <button
              type="button"
              onClick={() => onTriggerFilePicker('video/*,image/*')}
              className={`w-full py-3.5 px-3 rounded-lg border border-dashed flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer ${
                isDraggingOver
                  ? 'border-violet-400 bg-violet-600/15 text-violet-200'
                  : 'border-[#2E3245] bg-[#141620] hover:border-violet-500/60 hover:bg-[#191C29] text-slate-300'
              }`}
            >
              <Upload className="w-4 h-4 text-violet-400" />
              <span className="text-xs font-semibold">Import Video or Image</span>
              <span className="text-[11px] text-slate-500">MP4, MOV, WebM, PNG, JPG</span>
            </button>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400">Quick Assets</div>
              <button
                type="button"
                disabled={isGeneratingAsset}
                onClick={onLoadSampleVideo}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#161925] hover:bg-[#1E2233] border border-[#262A3C] text-xs font-medium text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  <span>{isGeneratingAsset ? 'Generating...' : 'Sample Demo Video (5s)'}</span>
                </span>
                <Plus className="w-3.5 h-3.5 text-slate-400" />
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddBuiltInOverlay('badge')}
                  className="px-2 py-2 rounded-md bg-[#161925] hover:bg-[#1E2233] border border-[#262A3C] text-[11px] font-medium text-slate-300 transition-colors cursor-pointer truncate"
                >
                  + Badge
                </button>
                <button
                  type="button"
                  onClick={() => onAddBuiltInOverlay('subscribe')}
                  className="px-2 py-2 rounded-md bg-[#161925] hover:bg-[#1E2233] border border-[#262A3C] text-[11px] font-medium text-slate-300 transition-colors cursor-pointer truncate"
                >
                  + Subscribe
                </button>
                <button
                  type="button"
                  onClick={() => onAddBuiltInOverlay('frame')}
                  className="px-2 py-2 rounded-md bg-[#161925] hover:bg-[#1E2233] border border-[#262A3C] text-[11px] font-medium text-slate-300 transition-colors cursor-pointer truncate"
                >
                  + REC Frame
                </button>
              </div>
            </div>

            {visualAssets.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No videos or images imported yet. Upload files or load a sample clip above.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {visualAssets.map((asset) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/framecut-asset', asset.id);
                    }}
                    className="group relative rounded-lg overflow-hidden bg-[#151823] border border-[#25293A] hover:border-violet-500/60 transition-colors"
                  >
                    <div className="aspect-video bg-black relative overflow-hidden">
                      {asset.thumbnailUrl ? (
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-600">
                          {asset.type === 'video' ? (
                            <Film className="w-5 h-5" />
                          ) : (
                            <ImageIcon className="w-5 h-5" />
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => onAddAssetToTimeline(asset)}
                        className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shadow-md opacity-90 group-hover:opacity-100 cursor-pointer"
                        title="Add to timeline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteAsset(asset.id)}
                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded bg-black/70 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        title="Remove from library"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[11px] font-medium text-slate-200 truncate">
                        {asset.name}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono-tabular flex items-center gap-1">
                        <span>{asset.type === 'video' ? formatShortTime(asset.duration) : 'Image'}</span>
                        <span>·</span>
                        <span>{asset.width}×{asset.height}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'audio' && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Audio & Music</h2>
              <span className="text-xs text-slate-500 font-mono-tabular">{audioAssets.length} tracks</span>
            </div>

            <button
              type="button"
              onClick={() => onTriggerFilePicker('audio/*')}
              className="w-full py-3 px-3 rounded-lg border border-dashed border-[#2E3245] bg-[#141620] hover:border-blue-500/60 hover:bg-[#191C29] flex flex-col items-center justify-center gap-1 text-slate-300 transition-colors cursor-pointer"
            >
              <Music className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-semibold">Import Music or Audio</span>
              <span className="text-[11px] text-slate-500">MP3, WAV, M4A, OGG</span>
            </button>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400">Built-In Studio Tracks</div>
              {[
                { id: 'lofi' as const, title: 'Lo-Fi Chill Groove', meta: '12s · Warm Rhodes & Beat' },
                { id: 'synth' as const, title: 'Neon Pulse Drive', meta: '12s · Energetic Synth' },
                { id: 'ambient' as const, title: 'Atmospheric Horizon', meta: '12s · Cinematic Pad' },
              ].map((track) => (
                <button
                  key={track.id}
                  type="button"
                  disabled={isGeneratingAsset}
                  onClick={() => onAddBuiltInMusic(track.id)}
                  className="w-full flex items-center justify-between p-2.5 rounded-lg bg-[#161925] hover:bg-[#1E2233] border border-[#262A3C] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200 truncate">{track.title}</div>
                    <div className="text-[11px] text-slate-500">{track.meta}</div>
                  </div>
                  <Plus className="w-4 h-4 text-violet-400 shrink-0 ml-2" />
                </button>
              ))}
            </div>

            {audioAssets.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-400">Imported Audio</div>
                {audioAssets.map((asset) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/framecut-asset', asset.id);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#151823] border border-[#25293A]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-200 truncate">{asset.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono-tabular">
                        {formatShortTime(asset.duration)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      <button
                        type="button"
                        onClick={() => onAddAssetToTimeline(asset)}
                        className="p-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
                        title="Add to audio track"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAsset(asset.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-[#1E2233] cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'text' && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Text & Templates</h2>
              <span className="text-xs text-slate-500">Click to add</span>
            </div>

            <div className="space-y-2">
              {TEXT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onAddTextTemplate(tpl)}
                  className="w-full p-3 rounded-lg bg-[#151823] hover:bg-[#1D2130] border border-[#25293A] hover:border-violet-500/50 text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-200">{tpl.label}</span>
                    <Plus className="w-3.5 h-3.5 text-violet-400 opacity-70 group-hover:opacity-100" />
                  </div>
                  <div className="px-2.5 py-2 rounded bg-[#0A0B10] border border-[#202332] text-xs text-slate-300 truncate">
                    {tpl.previewText.replace('\n', ' · ')}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {activeTab === 'stickers' && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Canva Elements &amp; Stickers</h2>
              <span className="text-xs text-slate-500">Tap to add</span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={elementSearch}
                onChange={(e) => setElementSearch(e.target.value)}
                placeholder="Search arrows, frames, stickers..."
                className="w-full rounded-lg bg-[#151823] border border-[#25293A] focus:border-violet-500 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400">Canva Graphic Elements</div>
              <div className="flex flex-wrap gap-1">
                {(['All', 'Promo & CTA', 'Social & Reels', 'Frames & Decor'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCanvaElCat(cat)}
                    className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      canvaElCat === cat
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#151823] text-slate-400 hover:text-slate-200 border border-[#23273A]'
                    }`}
                  >
                    {cat === 'All' ? 'All' : cat.split(' ')[0]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {filteredCanvaElements.map((el) => (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => onAddCanvaElement(el)}
                    className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] hover:border-violet-500/50 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-200 truncate">
                        {el.label}
                      </div>
                      <div className="text-[9px] text-slate-500 truncate">{el.category}</div>
                    </div>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: el.accentColor }}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#202332]">
              <div className="text-xs font-medium text-slate-400">Emoji Stickers</div>
              <div className="grid grid-cols-3 gap-2">
                {filteredStickers.map((stk) => (
                  <button
                    key={stk.id}
                    type="button"
                    onClick={() => onAddSticker(stk)}
                    className="p-2.5 rounded-lg bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] hover:border-violet-500/50 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span className="text-2xl leading-none">{stk.glyph}</span>
                    <span className="text-[10px] font-medium text-slate-300 truncate w-full text-center">
                      {stk.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'effects' && (
          <>
            <h2 className="text-sm font-semibold text-white">Effects & Transitions</h2>
            {!selectedClip || (selectedClip.trackId !== 'video' && selectedClip.trackId !== 'overlay') ? (
              <div className="p-3 rounded-lg bg-[#141620] border border-[#242838] text-xs text-slate-400">
                Select a video or image clip on the timeline (or place the playhead over one) to apply effects and transitions.
              </div>
            ) : null}

            {/* Category filter */}
            <div className="flex items-center gap-1 bg-[#141620] p-1 rounded-lg border border-[#232635]">
              {(['All', 'Trending', 'Glitch', 'Retro', 'Motion'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEffectCat(cat)}
                  className={`flex-1 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    effectCat === cat
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                <span>Video Effects ({filteredEffects.length})</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {filteredEffects.map((eff) => {
                  const active = selectedClip?.effect === eff.id;
                  return (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => onApplyEffect(eff.id)}
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-600/20 border-violet-500 text-white'
                          : 'bg-[#151823] border-[#25293A] hover:border-[#383E58] text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{eff.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">{eff.description}</div>
                    </button>
                  );
                })}
              </div>

              {selectedClip && selectedClip.effect !== 'none' && (
                <div className="pt-1.5">
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <span>Effect Intensity</span>
                    <span className="font-mono-tabular text-slate-200">
                      {selectedClip.effectIntensity ?? 75}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={selectedClip.effectIntensity ?? 75}
                    onChange={(e) => onUpdateEffectIntensity(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#202332]">
              <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span>Clip Transitions ({TRANSITION_PRESETS.length})</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TRANSITION_PRESETS.map((tr) => {
                  const active = selectedClip?.transitionIn === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => onApplyTransition(tr.id)}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-blue-600/20 border-blue-500 text-white'
                          : 'bg-[#151823] border-[#25293A] hover:border-[#383E58] text-slate-300'
                      }`}
                    >
                      {tr.name}
                    </button>
                  );
                })}
              </div>

              {selectedClip && selectedClip.transitionIn !== 'none' && (
                <div className="pt-2">
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <span>Transition Duration</span>
                    <span className="font-mono-tabular text-slate-200">
                      {selectedClip.transitionDuration.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.1}
                    value={selectedClip.transitionDuration}
                    onChange={(e) =>
                      onApplyTransition(selectedClip.transitionIn, parseFloat(e.target.value))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'filters' && (
          <>
            <h2 className="text-sm font-semibold text-white">Cinematic Filters</h2>
            {!selectedClip || (selectedClip.trackId !== 'video' && selectedClip.trackId !== 'overlay') ? (
              <div className="p-3 rounded-lg bg-[#141620] border border-[#242838] text-xs text-slate-400">
                Select a video or image clip to apply color filters.
              </div>
            ) : null}

            <div className="flex items-center gap-1 bg-[#141620] p-1 rounded-lg border border-[#232635]">
              {(['All', 'Cinema', 'Film', 'Vibe'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={`flex-1 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterCat === cat
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {filteredFilters.map((preset) => {
                const active = selectedClip?.filter === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyFilter(preset.id)}
                    className={`rounded-lg overflow-hidden border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-violet-400 ring-1 ring-violet-500/60 bg-[#1B1F2E]'
                        : 'border-[#25293A] bg-[#151823] hover:border-[#3A405B]'
                    }`}
                  >
                    <div
                      className="h-10 w-full"
                      style={{ background: preset.swatchGradient }}
                    />
                    <div className="px-2 py-1.5 text-xs font-medium text-slate-200 truncate">
                      {preset.name}
                    </div>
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
