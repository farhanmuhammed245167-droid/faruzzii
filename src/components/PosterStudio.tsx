import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Lock,
  Maximize2,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  PosterCategory,
  PosterExportFormat,
  PosterLayer,
  PosterProject,
  PosterSizePresetId,
  ShapeKind,
  StickerIconId,
} from '../types/poster';
import { exportPosterToBlob, removeImageBackground, renderPosterToCanvas } from '../utils/posterEngine';
import {
  CANVA_FONT_PAIRINGS,
  createBlankPoster,
  ElementCategory,
  FontPairingDef,
  GRADIENT_PRESETS,
  makeDefaultLayerBase,
  POSTER_CATEGORIES,
  POSTER_FONTS,
  POSTER_SIZE_PRESETS,
  POSTER_TEMPLATES,
  STICKER_LIST,
} from '../utils/posterTemplates';

const POSTER_STORAGE_KEY = 'cineflow_poster_project_v1';

type PosterTab = 'templates' | 'photos' | 'text' | 'elements' | 'background' | 'resize' | 'layers';

interface PosterStudioProps {
  onShowToast: (msg: string) => void;
}

export const PosterStudio: React.FC<PosterStudioProps> = ({ onShowToast }) => {
  const [project, setProject] = useState<PosterProject>(() => {
    try {
      const saved = localStorage.getItem(POSTER_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as PosterProject;
    } catch {
      // ignore
    }
    return POSTER_TEMPLATES[0].build();
  });

  const [historyPast, setHistoryPast] = useState<PosterProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<PosterProject[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PosterTab>('templates');
  const [categoryFilter, setCategoryFilter] = useState<PosterCategory | 'All'>('All');
  const [templateSearch, setTemplateSearch] = useState('');
  const [elementSearch, setElementSearch] = useState('');
  const [elementCat, setElementCat] = useState<'All' | ElementCategory>('All');
  const [uploadedPhotos, setUploadedPhotos] = useState<Array<{ id: string; name: string; url: string }>>([]);

  // Export modal state
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<PosterExportFormat>('png');
  const [exportScale, setExportScale] = useState<1 | 2 | 3>(2);
  const [jpgQuality, setJpgQuality] = useState(0.95);
  const [isExporting, setIsExporting] = useState(false);

  // Background removal state
  const [bgRemoveTol, setBgRemoveTol] = useState(48);
  const [bgRemoveFeather, setBgRemoveFeather] = useState(18);
  const [bgRemoveHex, setBgRemoveHex] = useState('#ffffff');
  const [isRemovingBg, setIsRemovingBg] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const [snapGuides, setSnapGuides] = useState<{ xCenter: boolean; yCenter: boolean }>({
    xCenter: false,
    yCenter: false,
  });

  const [dragOp, setDragOp] = useState<{
    mode: 'move' | 'resize' | 'rotate';
    layer: PosterLayer;
    startX: number;
    startY: number;
    cornerIdx?: number;
  } | null>(null);

  // Save locally
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(POSTER_STORAGE_KEY, JSON.stringify(project));
      } catch {
        // ignore quota limits for large inline data urls
      }
    }, 300);
    return () => clearTimeout(t);
  }, [project]);

  const selectedLayer = useMemo(
    () => project.layers.find((l) => l.id === selectedLayerId) || null,
    [project.layers, selectedLayerId]
  );

  const commitChange = useCallback(
    (updater: (prev: PosterProject) => PosterProject, record = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (record) {
          setHistoryPast((p) => [...p.slice(-30), prev]);
          setHistoryFuture([]);
        }
        return { ...next, updatedAt: Date.now() };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [project, ...f]);
    setProject(prev);
  }, [historyPast, project]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p, project]);
    setProject(next);
  }, [historyFuture, project]);

  // Preload all images referenced in poster
  useEffect(() => {
    const urls = new Set<string>();
    if (project.background.imageUrl) urls.add(project.background.imageUrl);
    project.layers.forEach((l) => {
      if (l.src) urls.add(l.src);
    });

    urls.forEach((url) => {
      if (!imageCacheRef.current.has(url)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          imageCacheRef.current.set(url, img);
          setRenderTick((t) => t + 1);
        };
        img.src = url;
      }
    });
  }, [project]);

  // Render canvas live
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderPosterToCanvas(ctx, project, imageCacheRef.current, {
      selectedLayerId,
      isExport: false,
      snapGuides,
    });
  }, [project, selectedLayerId, snapGuides, renderTick]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerId) {
        e.preventDefault();
        commitChange((prev) => ({
          ...prev,
          layers: prev.layers.filter((l) => l.id !== selectedLayerId),
        }));
        setSelectedLayerId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selectedLayerId, commitChange]);

  const updateLayer = (id: string, patch: Partial<PosterLayer>, record = true) => {
    commitChange(
      (prev) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }),
      record
    );
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

  const handlePhotoUpload = async (files: FileList, asBackground = false) => {
    const file = files[0];
    if (!file || !file.type.startsWith('image/')) {
      onShowToast('Please choose a PNG, JPG, or WebP image file.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    const id = `photo_${Date.now()}`;
    setUploadedPhotos((prev) => [{ id, name: file.name, url: dataUrl }, ...prev]);

    if (asBackground) {
      commitChange((prev) => ({
        ...prev,
        background: {
          ...prev.background,
          mode: 'image',
          imageUrl: dataUrl,
        },
      }));
      onShowToast('Updated poster background image');
    } else {
      addImageLayer(dataUrl, file.name);
    }
  };

  const addImageLayer = (src: string, name: string) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = Math.min(project.width, project.height) * 0.55;
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const w = ratio >= 1 ? maxDim : maxDim * ratio;
      const h = ratio >= 1 ? maxDim / ratio : maxDim;

      const newLayer = makeDefaultLayerBase({
        type: 'image',
        name,
        x: Math.round(project.width / 2),
        y: Math.round(project.height / 2),
        width: Math.round(w),
        height: Math.round(h),
        src,
        originalSrc: src,
        fitMode: 'contain',
        brightness: 100,
        contrast: 100,
        saturation: 100,
      });

      commitChange((prev) => ({
        ...prev,
        layers: [...prev.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      onShowToast(`Added photo "${name}"`);
    };
    img.src = src;
  };

  const addTextPreset = (variant: 'title' | 'subtitle' | 'badge' | 'quote') => {
    const cx = Math.round(project.width / 2);
    const cy = Math.round(project.height / 2);

    const newLayer =
      variant === 'title'
        ? makeDefaultLayerBase({
            type: 'text',
            name: 'Bold Title',
            x: cx,
            y: cy,
            width: Math.round(project.width * 0.78),
            height: 180,
            text: 'BOLD POSTER TITLE',
            fontFamily: 'Bebas Neue',
            fontSize: Math.round(project.width * 0.11),
            color: '#FFFFFF',
            align: 'center',
            shadow: { enabled: true, color: 'rgba(0,0,0,0.7)', blur: 20, offsetX: 0, offsetY: 8 },
          })
        : variant === 'subtitle'
        ? makeDefaultLayerBase({
            type: 'text',
            name: 'Subtitle',
            x: cx,
            y: cy + 120,
            width: Math.round(project.width * 0.7),
            height: 80,
            text: 'ADD YOUR SUBTITLE OR EVENT DETAILS',
            fontFamily: 'Montserrat',
            fontSize: Math.round(project.width * 0.032),
            fontWeight: '700',
            letterSpacing: 4,
            color: '#C4B5FD',
            align: 'center',
          })
        : variant === 'badge'
        ? makeDefaultLayerBase({
            type: 'text',
            name: 'Badge Tag',
            x: cx,
            y: cy,
            width: Math.round(project.width * 0.45),
            height: 80,
            text: 'LIMITED EDITION',
            fontFamily: 'Montserrat',
            fontSize: Math.round(project.width * 0.03),
            fontWeight: '800',
            color: '#FFFFFF',
            bgColor: '#7C3AED',
            bgOpacity: 1,
            bgPadding: 18,
            borderRadius: 14,
            align: 'center',
          })
        : makeDefaultLayerBase({
            type: 'text',
            name: 'Editorial Quote',
            x: cx,
            y: cy,
            width: Math.round(project.width * 0.72),
            height: 160,
            text: '“Craft visuals that stop the scroll.”',
            fontFamily: 'Playfair Display',
            fontSize: Math.round(project.width * 0.055),
            italic: true,
            color: '#FEF3C7',
            align: 'center',
          });

    commitChange((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };

  const addFontPairing = (pairing: FontPairingDef) => {
    const newLayers = pairing.buildLayers(project.width, project.height);
    commitChange((prev) => ({ ...prev, layers: [...prev.layers, ...newLayers] }));
    if (newLayers[0]) setSelectedLayerId(newLayers[0].id);
    onShowToast(`Added "${pairing.label}"`);
  };

  const addShapeLayer = (kind: ShapeKind) => {
    const cx = Math.round(project.width / 2);
    const cy = Math.round(project.height / 2);
    const size = Math.round(Math.min(project.width, project.height) * 0.28);

    const isFrame = kind === 'ring' || kind === 'frame_corner';
    const width =
      kind === 'line'
        ? Math.round(size * 1.8)
        : kind === 'ribbon'
        ? Math.round(size * 1.6)
        : isFrame
        ? Math.round(size * 1.4)
        : kind === 'arrow_right'
        ? Math.round(size * 1.35)
        : kind === 'speech_bubble'
        ? Math.round(size * 1.3)
        : size;

    const height =
      kind === 'line'
        ? 20
        : kind === 'ribbon'
        ? Math.round(size * 0.4)
        : isFrame
        ? Math.round(size * 1.4)
        : kind === 'arrow_right'
        ? Math.round(size * 0.85)
        : size;

    const newLayer = makeDefaultLayerBase({
      type: 'shape',
      name: `Shape (${kind.replace('_', ' ')})`,
      shapeKind: kind,
      x: cx,
      y: cy,
      width,
      height,
      fillColor: isFrame ? '#FFFFFF' : '#8B5CF6',
      borderRadius: kind === 'rect' ? 20 : 0,
    });

    commitChange((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };

  const addStickerLayer = (stickerId: StickerIconId, label: string, color: string) => {
    const cx = Math.round(project.width / 2);
    const cy = Math.round(project.height / 2);
    const size = Math.round(Math.min(project.width, project.height) * 0.22);

    const newLayer = makeDefaultLayerBase({
      type: 'sticker',
      name: label,
      stickerId,
      x: cx,
      y: cy,
      width: size,
      height: size,
      fillColor: color,
    });

    commitChange((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };

  const handleResizePoster = (presetId: PosterSizePresetId, customW?: number, customH?: number) => {
    const preset = POSTER_SIZE_PRESETS.find((p) => p.id === presetId);
    const nextW = customW || preset?.width || 1080;
    const nextH = customH || preset?.height || 1080;

    commitChange((prev) => {
      const sx = nextW / prev.width;
      const sy = nextH / prev.height;
      const scaleFactor = Math.min(sx, sy);

      return {
        ...prev,
        sizePreset: presetId,
        width: nextW,
        height: nextH,
        layers: prev.layers.map((l) => ({
          ...l,
          x: Math.round(l.x * sx),
          y: Math.round(l.y * sy),
          width: Math.round(l.width * scaleFactor),
          height: Math.round(l.height * scaleFactor),
          fontSize: l.fontSize ? Math.max(14, Math.round(l.fontSize * scaleFactor)) : undefined,
        })),
      };
    });
    onShowToast(`Resized poster to ${nextW}×${nextH}`);
  };

  const handleRemoveBackground = async (mode: 'auto' | 'color') => {
    if (!selectedLayer || selectedLayer.type !== 'image') return;
    const source = selectedLayer.originalSrc || selectedLayer.src;
    if (!source) return;

    setIsRemovingBg(true);
    try {
      const cutoutUrl = await removeImageBackground(source, {
        mode,
        targetHex: bgRemoveHex,
        tolerance: bgRemoveTol,
        feather: bgRemoveFeather,
      });
      updateLayer(
        selectedLayer.id,
        {
          src: cutoutUrl,
          originalSrc: source,
          bgRemoved: true,
          bgRemoveColor: bgRemoveHex,
          bgRemoveTolerance: bgRemoveTol,
        },
        true
      );
      onShowToast('Background removed! Pick any canvas background to replace it.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Background removal failed.');
    } finally {
      setIsRemovingBg(false);
    }
  };

  const handleRestoreOriginalImage = () => {
    if (!selectedLayer || selectedLayer.type !== 'image' || !selectedLayer.originalSrc) return;
    updateLayer(
      selectedLayer.id,
      {
        src: selectedLayer.originalSrc,
        bgRemoved: false,
      },
      true
    );
    onShowToast('Restored original photo');
  };

  // Canvas pointer interactions (Select, Drag, Corner Resize, Top Rotate)
  const clientToCanvas = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * project.width,
      y: ((clientY - rect.top) / rect.height) * project.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = clientToCanvas(e.clientX, e.clientY);

    // Check handles on currently selected layer first
    if (selectedLayer && selectedLayer.visible && !selectedLayer.locked) {
      const dx = pt.x - selectedLayer.x;
      const dy = pt.y - selectedLayer.y;
      const rad = (-selectedLayer.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      const hw = selectedLayer.width / 2;
      const hh = selectedLayer.height / 2;

      // Top rotation handle check
      const rotY = -hh - Math.max(28, project.height * 0.03);
      if (Math.hypot(lx, ly - rotY) < Math.max(24, project.width * 0.03)) {
        setDragOp({ mode: 'rotate', layer: { ...selectedLayer }, startX: pt.x, startY: pt.y });
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // Corner resize handles check
      const corners = [
        [-hw, -hh],
        [hw, -hh],
        [-hw, hh],
        [hw, hh],
      ];
      const hitCorner = corners.findIndex(
        ([cx, cy]) => Math.hypot(lx - cx, ly - cy) < Math.max(24, project.width * 0.03)
      );
      if (hitCorner !== -1) {
        setDragOp({
          mode: 'resize',
          layer: { ...selectedLayer },
          startX: pt.x,
          startY: pt.y,
          cornerIdx: hitCorner,
        });
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Hit-test layers top-to-bottom
    const hit = [...project.layers].reverse().find((l) => {
      if (!l.visible) return false;
      const dx = pt.x - l.x;
      const dy = pt.y - l.y;
      const rad = (-l.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      return Math.abs(lx) <= l.width / 2 + 10 && Math.abs(ly) <= l.height / 2 + 10;
    });

    if (hit) {
      setSelectedLayerId(hit.id);
      if (!hit.locked) {
        setDragOp({ mode: 'move', layer: { ...hit }, startX: pt.x, startY: pt.y });
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    } else {
      setSelectedLayerId(null);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragOp) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    const { mode, layer, startX, startY } = dragOp;

    if (mode === 'move') {
      let nx = layer.x + (pt.x - startX);
      let ny = layer.y + (pt.y - startY);
      const snapDist = Math.max(12, project.width * 0.015);
      const xCenter = Math.abs(nx - project.width / 2) < snapDist;
      const yCenter = Math.abs(ny - project.height / 2) < snapDist;
      if (xCenter) nx = project.width / 2;
      if (yCenter) ny = project.height / 2;
      setSnapGuides({ xCenter, yCenter });
      updateLayer(layer.id, { x: Math.round(nx), y: Math.round(ny) }, false);
    } else if (mode === 'resize') {
      const dx = Math.abs(pt.x - layer.x);
      const dy = Math.abs(pt.y - layer.y);
      const newW = Math.max(40, Math.round(dx * 2));
      const newH = Math.max(24, Math.round(dy * 2));
      const patch: Partial<PosterLayer> = { width: newW, height: newH };
      if (layer.type === 'text' && layer.fontSize) {
        const ratio = newW / Math.max(1, layer.width);
        patch.fontSize = Math.max(14, Math.round(layer.fontSize * ratio));
      }
      updateLayer(layer.id, patch, false);
    } else if (mode === 'rotate') {
      const angleRad = Math.atan2(pt.y - layer.y, pt.x - layer.x);
      const deg = Math.round((angleRad * 180) / Math.PI + 90);
      updateLayer(layer.id, { rotation: deg }, false);
    }
  };

  const handleCanvasPointerUp = () => {
    if (dragOp) {
      const latest = project.layers.find((l) => l.id === dragOp.layer.id);
      if (latest) {
        updateLayer(
          latest.id,
          { x: latest.x, y: latest.y, width: latest.width, height: latest.height, rotation: latest.rotation },
          true
        );
      }
      setDragOp(null);
      setSnapGuides({ xCenter: false, yCenter: false });
    }
  };

  const handleExportDownload = async () => {
    setIsExporting(true);
    try {
      const { blob, filename } = await exportPosterToBlob(
        project,
        exportFormat,
        exportScale,
        jpgQuality
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onShowToast(`Downloaded ${filename}`);
      setIsExportOpen(false);
    } catch {
      onShowToast('Failed to export poster.');
    } finally {
      setIsExporting(false);
    }
  };

  const moveLayerOrder = (id: string, dir: 'up' | 'down') => {
    commitChange((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === id);
      if (idx === -1) return prev;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.layers.length) return prev;
      const next = [...prev.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, layers: next };
    });
  };

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return POSTER_TEMPLATES.filter((t) => {
      const catMatch = categoryFilter === 'All' || t.category === categoryFilter;
      const qMatch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [categoryFilter, templateSearch]);

  const shapeCatalog: Array<{ kind: ShapeKind; label: string }> = [
    { kind: 'rect', label: 'Box' },
    { kind: 'circle', label: 'Circle' },
    { kind: 'ring', label: 'Ring Frame' },
    { kind: 'arch', label: 'Arch Frame' },
    { kind: 'blob', label: 'Organic Blob' },
    { kind: 'frame_corner', label: 'Corner Frame' },
    { kind: 'hexagon', label: 'Hexagon' },
    { kind: 'triangle', label: 'Triangle' },
    { kind: 'diamond', label: 'Diamond' },
    { kind: 'star', label: 'Star' },
    { kind: 'arrow_right', label: 'Arrow' },
    { kind: 'speech_bubble', label: 'Bubble' },
    { kind: 'ribbon', label: 'Pill Bar' },
    { kind: 'line', label: 'Divider' },
  ];

  const filteredShapes = useMemo(() => {
    const q = elementSearch.trim().toLowerCase();
    if (!q) return shapeCatalog;
    return shapeCatalog.filter(
      (s) => s.label.toLowerCase().includes(q) || s.kind.toLowerCase().includes(q)
    );
  }, [elementSearch]);

  const filteredStickers = useMemo(() => {
    const q = elementSearch.trim().toLowerCase();
    return STICKER_LIST.filter((st) => {
      const catMatch = elementCat === 'All' || st.category === elementCat;
      const qMatch =
        !q ||
        st.label.toLowerCase().includes(q) ||
        st.category.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [elementCat, elementSearch]);

  const TABS: Array<{ id: PosterTab; label: string; icon: React.ReactNode }> = [
    { id: 'templates', label: 'Templates', icon: <LayoutTemplate className="w-4 h-4" /> },
    { id: 'photos', label: 'Photos', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'text', label: 'Text', icon: <Type className="w-4 h-4" /> },
    { id: 'elements', label: 'Elements', icon: <Shapes className="w-4 h-4" /> },
    { id: 'background', label: 'Backdrop', icon: <Palette className="w-4 h-4" /> },
    { id: 'resize', label: 'Resize', icon: <Maximize2 className="w-4 h-4" /> },
    { id: 'layers', label: 'Layers', icon: <Layers className="w-4 h-4" /> },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-[#09090D] overflow-hidden">
      {/* Hidden File Pickers */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handlePhotoUpload(e.target.files, false);
          e.target.value = '';
        }}
      />
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handlePhotoUpload(e.target.files, true);
          e.target.value = '';
        }}
      />

      {/* Left Poster Tool Rail & Drawer */}
      <aside className="flex h-64 lg:h-full bg-[#0E0F15] border-b lg:border-b-0 lg:border-r border-[#232635] shrink-0">
        <nav className="w-16 bg-[#0B0C11] border-r border-[#232635] flex flex-col items-center py-2 gap-1 overflow-y-auto shrink-0">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`w-13 py-2 rounded-lg flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer transition-colors ${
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

        <div className="flex-1 lg:w-72 overflow-y-auto p-3.5 space-y-4">
          {activeTab === 'templates' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Canva Templates</h2>
                <button
                  type="button"
                  onClick={() => {
                    const blank = createBlankPoster(project.sizePreset, project.category);
                    commitChange(() => blank);
                    setSelectedLayerId(null);
                    onShowToast('Created blank poster');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#181B28] hover:bg-[#22273A] border border-[#2C3147] text-[11px] font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <FilePlus className="w-3.5 h-3.5 text-violet-400" />
                  <span>Blank</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Search flyers, reels, quotes..."
                  className="w-full rounded-lg bg-[#151823] border border-[#25293A] focus:border-violet-500 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                />
              </div>

              {/* Category Filter */}
              <div className="flex flex-wrap gap-1">
                {(['All', ...POSTER_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#151823] text-slate-400 hover:text-slate-200 border border-[#23273A]'
                    }`}
                  >
                    {cat === 'All' ? `All (${POSTER_TEMPLATES.length})` : cat.replace(' Posters', '')}
                  </button>
                ))}
              </div>

              {filteredTemplates.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <p className="text-xs text-slate-400">No templates match "{templateSearch}".</p>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateSearch('');
                      setCategoryFilter('All');
                    }}
                    className="px-3 py-1 rounded bg-[#181B28] border border-[#2C3147] text-xs text-violet-300 hover:text-white cursor-pointer"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        commitChange(() => tpl.build());
                        setSelectedLayerId(null);
                        onShowToast(`Loaded "${tpl.title}"`);
                      }}
                      className="group rounded-lg overflow-hidden bg-[#151823] border border-[#25293A] hover:border-violet-400 text-left transition-colors cursor-pointer"
                    >
                      <div
                        className="h-24 p-2.5 flex flex-col justify-between"
                        style={{ background: tpl.previewGradient }}
                      >
                        <span
                          className="text-[10px] font-semibold truncate"
                          style={{ color: tpl.accentColor }}
                        >
                          {tpl.category.replace(' Posters', '')}
                        </span>
                        <span className="text-xs font-bold text-white leading-tight line-clamp-2">
                          {tpl.title}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'photos' && (
            <>
              <h2 className="text-sm font-semibold text-white">Photos &amp; Backgrounds</h2>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="py-3 px-3 rounded-lg border border-dashed border-[#2E3245] bg-[#141620] hover:border-violet-500 flex items-center justify-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-violet-400" />
                  <span>Upload Photo Layer</span>
                </button>
                <button
                  type="button"
                  onClick={() => bgInputRef.current?.click()}
                  className="py-2.5 px-3 rounded-lg bg-[#161925] hover:bg-[#1E2233] border border-[#282D42] flex items-center justify-center gap-2 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-blue-400" />
                  <span>Upload Background Photo</span>
                </button>
              </div>

              {uploadedPhotos.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs text-slate-400">Uploaded Library</div>
                  <div className="grid grid-cols-2 gap-2">
                    {uploadedPhotos.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-lg overflow-hidden bg-[#151823] border border-[#25293A] p-1.5 space-y-1.5"
                      >
                        <img
                          src={p.url}
                          alt={p.name}
                          className="w-full h-20 object-cover rounded"
                        />
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => addImageLayer(p.url, p.name)}
                            className="flex-1 py-1 rounded bg-violet-600 hover:bg-violet-500 text-[10px] font-semibold text-white cursor-pointer"
                          >
                            + Layer
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              commitChange((prev) => ({
                                ...prev,
                                background: { ...prev.background, mode: 'image', imageUrl: p.url },
                              }))
                            }
                            className="flex-1 py-1 rounded bg-[#1E2233] hover:bg-[#282D42] text-[10px] font-medium text-slate-200 cursor-pointer"
                          >
                            Set BG
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'text' && (
            <>
              <h2 className="text-sm font-semibold text-white">Typography &amp; Titles</h2>
              <div className="space-y-2">
                {[
                  { id: 'title' as const, label: 'Add Bold Poster Title', sub: 'Bebas Neue Display' },
                  { id: 'subtitle' as const, label: 'Add Subtitle / Details', sub: 'Montserrat Tracking' },
                  { id: 'badge' as const, label: 'Add Highlight Box Tag', sub: 'Boxed Callout Tag' },
                  { id: 'quote' as const, label: 'Add Editorial Quote', sub: 'Playfair Serif Italic' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addTextPreset(item.id)}
                    className="w-full p-3 rounded-lg bg-[#151823] hover:bg-[#1D2130] border border-[#25293A] flex items-center justify-between text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{item.label}</div>
                      <div className="text-[11px] text-slate-400">{item.sub}</div>
                    </div>
                    <Plus className="w-4 h-4 text-violet-400" />
                  </button>
                ))}
              </div>

              <div className="space-y-2 pt-3 border-t border-[#202332]">
                <div className="text-xs font-medium text-slate-400">Canva Font Pairings</div>
                <div className="space-y-2">
                  {CANVA_FONT_PAIRINGS.map((pairing) => (
                    <button
                      key={pairing.id}
                      type="button"
                      onClick={() => addFontPairing(pairing)}
                      className="w-full p-2.5 rounded-lg bg-[#141723] hover:bg-[#1B1F2E] border border-[#262B3E] hover:border-violet-500/60 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {pairing.label}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {pairing.preview}
                        </div>
                      </div>
                      <Plus className="w-4 h-4 text-blue-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'elements' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Canva Elements</h2>
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  {filteredShapes.length + filteredStickers.length} items
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={elementSearch}
                  onChange={(e) => setElementSearch(e.target.value)}
                  placeholder="Search shapes, frames, icons..."
                  className="w-full rounded-lg bg-[#151823] border border-[#25293A] focus:border-violet-500 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                />
              </div>

              {filteredShapes.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400">
                    Shapes &amp; Frames ({filteredShapes.length})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {filteredShapes.map((sh) => (
                      <button
                        key={sh.kind}
                        type="button"
                        onClick={() => addShapeLayer(sh.kind)}
                        className="py-2 px-2.5 rounded-md bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] hover:border-violet-500/50 text-xs font-medium text-slate-200 text-left truncate cursor-pointer"
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-[#202332]">
                <div className="text-xs font-medium text-slate-400">
                  Vector Graphics &amp; Badges ({filteredStickers.length})
                </div>

                <div className="flex flex-wrap gap-1">
                  {(['All', 'Social & Creator', 'Business & Promo', 'Decor & Lifestyle'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setElementCat(cat)}
                        className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                          elementCat === cat
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#151823] text-slate-400 hover:text-slate-200 border border-[#23273A]'
                        }`}
                      >
                        {cat === 'All' ? 'All' : cat.split(' ')[0]}
                      </button>
                    )
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {filteredStickers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => addStickerLayer(st.id, st.label, st.defaultColor)}
                      className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-md bg-[#151823] hover:bg-[#1E2233] border border-[#25293A] hover:border-violet-500/50 text-xs text-slate-200 cursor-pointer"
                    >
                      <span className="truncate">{st.label}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: st.defaultColor }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'background' && (
            <>
              <h2 className="text-sm font-semibold text-white">Canvas Background</h2>
              <div className="grid grid-cols-4 gap-1 bg-[#141620] p-1 rounded-lg border border-[#25293A]">
                {(['solid', 'gradient', 'image', 'transparent'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      commitChange((prev) => ({
                        ...prev,
                        background: { ...prev.background, mode: m },
                      }))
                    }
                    className={`py-1.5 rounded text-[11px] font-medium capitalize cursor-pointer ${
                      project.background.mode === m
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m === 'transparent' ? 'None' : m}
                  </button>
                ))}
              </div>

              {project.background.mode === 'solid' && (
                <label className="flex items-center justify-between p-3 rounded-lg bg-[#151823] border border-[#25293A] text-xs text-slate-200 cursor-pointer">
                  <span>Solid Color</span>
                  <input
                    type="color"
                    value={project.background.solidColor}
                    onChange={(e) =>
                      commitChange((prev) => ({
                        ...prev,
                        background: { ...prev.background, solidColor: e.target.value },
                      }))
                    }
                    className="w-8 h-7 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
              )}

              {project.background.mode === 'gradient' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between p-2 rounded-lg bg-[#151823] border border-[#25293A] text-xs text-slate-300 cursor-pointer">
                      <span>From</span>
                      <input
                        type="color"
                        value={project.background.gradientFrom}
                        onChange={(e) =>
                          commitChange((prev) => ({
                            ...prev,
                            background: { ...prev.background, gradientFrom: e.target.value },
                          }))
                        }
                        className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded-lg bg-[#151823] border border-[#25293A] text-xs text-slate-300 cursor-pointer">
                      <span>To</span>
                      <input
                        type="color"
                        value={project.background.gradientTo}
                        onChange={(e) =>
                          commitChange((prev) => ({
                            ...prev,
                            background: { ...prev.background, gradientTo: e.target.value },
                          }))
                        }
                        className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Angle</span>
                      <span className="font-mono-tabular">{project.background.gradientAngle}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={project.background.gradientAngle}
                      onChange={(e) =>
                        commitChange((prev) => ({
                          ...prev,
                          background: { ...prev.background, gradientAngle: Number(e.target.value) },
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-400">Studio Gradient Presets</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {GRADIENT_PRESETS.map((gp) => (
                        <button
                          key={gp.name}
                          type="button"
                          onClick={() =>
                            commitChange((prev) => ({
                              ...prev,
                              background: {
                                ...prev.background,
                                mode: 'gradient',
                                gradientType: gp.type,
                                gradientFrom: gp.from,
                                gradientTo: gp.to,
                                gradientAngle: gp.angle,
                              },
                            }))
                          }
                          className="h-10 rounded-md border border-[#2A2F42] text-[11px] font-semibold text-white px-2 text-left truncate cursor-pointer"
                          style={{
                            background: `linear-gradient(${gp.angle}deg, ${gp.from}, ${gp.to})`,
                          }}
                        >
                          {gp.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {project.background.mode === 'image' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => bgInputRef.current?.click()}
                    className="w-full py-2.5 rounded-lg bg-[#161925] hover:bg-[#1E2233] border border-[#282D42] text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Choose Background Image
                  </button>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Backdrop Blur</span>
                      <span className="font-mono-tabular">{project.background.imageBlur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={30}
                      value={project.background.imageBlur}
                      onChange={(e) =>
                        commitChange((prev) => ({
                          ...prev,
                          background: { ...prev.background, imageBlur: Number(e.target.value) },
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Dark Overlay Tint</span>
                      <span className="font-mono-tabular">
                        {Math.round(project.background.overlayOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.85}
                      step={0.05}
                      value={project.background.overlayOpacity}
                      onChange={(e) =>
                        commitChange((prev) => ({
                          ...prev,
                          background: {
                            ...prev.background,
                            overlayOpacity: parseFloat(e.target.value),
                          },
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'resize' && (
            <>
              <h2 className="text-sm font-semibold text-white">Resize Poster Canvas</h2>
              <div className="space-y-2">
                {POSTER_SIZE_PRESETS.map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => handleResizePoster(sz.id)}
                    className={`w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      project.sizePreset === sz.id
                        ? 'bg-violet-600/20 border-violet-500 text-white'
                        : 'bg-[#151823] border-[#25293A] text-slate-300 hover:border-[#383E58]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{sz.label}</div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular">{sz.sub}</div>
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-[#202332] grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400">Width (px)</label>
                  <input
                    type="number"
                    min={300}
                    max={4000}
                    value={project.width}
                    onChange={(e) =>
                      handleResizePoster('custom', Math.max(300, Number(e.target.value)), project.height)
                    }
                    className="w-full mt-1 rounded bg-[#151823] border border-[#2A2F42] px-2 py-1 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Height (px)</label>
                  <input
                    type="number"
                    min={300}
                    max={4000}
                    value={project.height}
                    onChange={(e) =>
                      handleResizePoster('custom', project.width, Math.max(300, Number(e.target.value)))
                    }
                    className="w-full mt-1 rounded bg-[#151823] border border-[#2A2F42] px-2 py-1 text-xs text-white font-mono-tabular"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'layers' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Layers</h2>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  {project.layers.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {[...project.layers].reverse().map((layer) => {
                  const sel = layer.id === selectedLayerId;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`p-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                        sel
                          ? 'bg-violet-600/20 border-violet-500 text-white'
                          : 'bg-[#151823] border-[#25293A] text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-medium truncate flex-1">{layer.name}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayerOrder(layer.id, 'up');
                          }}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                          title="Bring forward"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayerOrder(layer.id, 'down');
                          }}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                          title="Send backward"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { visible: !layer.visible });
                          }}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                          title="Toggle visibility"
                        >
                          {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { locked: !layer.locked });
                          }}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                          title="Toggle lock"
                        >
                          {layer.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Center Interactive Poster Canvas */}
      <main
        className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#09090D]"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length) {
            handlePhotoUpload(e.dataTransfer.files, false);
          }
        }}
      >
        {/* Canvas Toolbar */}
        <div className="px-4 py-2 border-b border-[#232635] bg-[#0E0F15] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <input
              type="text"
              value={project.name}
              onChange={(e) => commitChange((prev) => ({ ...prev, name: e.target.value }), false)}
              className="bg-transparent hover:bg-[#161925] focus:bg-[#161925] border border-transparent focus:border-[#2E3348] rounded px-2 py-1 text-xs font-semibold text-slate-200 focus:outline-none w-40 truncate"
            />
            <span className="text-xs text-slate-500 font-mono-tabular hidden sm:inline">
              {project.width}×{project.height}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyPast.length === 0}
              className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1A1D2B] disabled:opacity-35 cursor-pointer"
              title="Undo"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyFuture.length === 0}
              className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1A1D2B] disabled:opacity-35 cursor-pointer"
              title="Redo"
            >
              <Redo2 className="w-4 h-4" />
            </button>

            {selectedLayer && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const dup: PosterLayer = {
                      ...selectedLayer,
                      id: `layer_${Date.now()}_copy`,
                      name: `${selectedLayer.name} Copy`,
                      x: selectedLayer.x + 30,
                      y: selectedLayer.y + 30,
                    };
                    commitChange((prev) => ({ ...prev, layers: [...prev.layers, dup] }));
                    setSelectedLayerId(dup.id);
                  }}
                  className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1A1D2B] cursor-pointer"
                  title="Duplicate layer"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitChange((prev) => ({
                      ...prev,
                      layers: prev.layers.filter((l) => l.id !== selectedLayer.id),
                    }));
                    setSelectedLayerId(null);
                  }}
                  className="p-1.5 rounded text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                  title="Delete layer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              className="ml-1 flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Poster</span>
            </button>
          </div>
        </div>

        {/* Canvas Viewport */}
        <div className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-[radial-gradient(circle_at_center,#141622_0%,#09090D_75%)]">
          <div
            className="relative shadow-2xl border border-[#2A2E42] rounded-md overflow-hidden bg-black flex items-center justify-center"
            style={{
              aspectRatio: `${project.width} / ${project.height}`,
              maxHeight: '100%',
              maxWidth: '100%',
              height: project.height >= project.width ? '100%' : 'auto',
              width: project.width > project.height ? '100%' : 'auto',
            }}
          >
            <canvas
              ref={canvasRef}
              width={project.width}
              height={project.height}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              className="w-full h-full object-contain cursor-move touch-none"
            />
          </div>
        </div>
      </main>

      {/* Right Layer Properties Inspector */}
      <aside className="w-full lg:w-72 xl:w-80 bg-[#0E0F15] border-t lg:border-t-0 lg:border-l border-[#232635] p-4 overflow-y-auto shrink-0 space-y-4">
        {!selectedLayer ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Poster Inspector</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Click any text, photo, shape, or sticker on the canvas to drag, resize, rotate, remove backgrounds, or customize shadows and glow.
            </p>
            <div className="p-3 rounded-lg bg-[#141620] border border-[#232635] text-xs space-y-1">
              <div className="text-slate-400">Canvas: {project.width}×{project.height}px</div>
              <div className="text-slate-400">Layers: {project.layers.length}</div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between pb-2 border-b border-[#202332]">
              <div className="min-w-0">
                <div className="text-[11px] text-violet-400 capitalize">{selectedLayer.type} Layer</div>
                <div className="text-sm font-semibold text-white truncate">{selectedLayer.name}</div>
              </div>
              <span className="text-xs font-mono-tabular text-slate-400">{selectedLayer.rotation}°</span>
            </div>

            {/* TEXT PROPERTIES */}
            {selectedLayer.type === 'text' && (
              <div className="space-y-3">
                <textarea
                  rows={3}
                  value={selectedLayer.text || ''}
                  onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                  className="w-full rounded-lg bg-[#151823] border border-[#2A2F42] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500 resize-none"
                />
                <select
                  value={selectedLayer.fontFamily || 'Bebas Neue'}
                  onChange={(e) => updateLayer(selectedLayer.id, { fontFamily: e.target.value })}
                  className="w-full rounded-md bg-[#151823] border border-[#2A2F42] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  {POSTER_FONTS.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Font Size</span>
                    <span className="font-mono-tabular">{selectedLayer.fontSize || 64}px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={260}
                    value={selectedLayer.fontSize || 64}
                    onChange={(e) => updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between p-2 rounded bg-[#151823] border border-[#25293A] text-xs text-slate-300 cursor-pointer">
                    <span>Color</span>
                    <input
                      type="color"
                      value={selectedLayer.color || '#ffffff'}
                      onChange={(e) => updateLayer(selectedLayer.id, { color: e.target.value })}
                      className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2 rounded bg-[#151823] border border-[#25293A] text-xs text-slate-300 cursor-pointer">
                    <span>Outline</span>
                    <input
                      type="color"
                      value={selectedLayer.strokeColor || '#000000'}
                      onChange={(e) => updateLayer(selectedLayer.id, { strokeColor: e.target.value })}
                      className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Outline Width</span>
                    <span className="font-mono-tabular">{selectedLayer.strokeWidth || 0}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    value={selectedLayer.strokeWidth || 0}
                    onChange={(e) => updateLayer(selectedLayer.id, { strokeWidth: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateLayer(selectedLayer.id, { uppercase: !selectedLayer.uppercase })}
                    className={`flex-1 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                      selectedLayer.uppercase
                        ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                        : 'bg-[#151823] border-[#25293A] text-slate-400'
                    }`}
                  >
                    AA
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLayer(selectedLayer.id, { italic: !selectedLayer.italic })}
                    className={`flex-1 py-1.5 rounded text-xs italic font-semibold border cursor-pointer ${
                      selectedLayer.italic
                        ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                        : 'bg-[#151823] border-[#25293A] text-slate-400'
                    }`}
                  >
                    Italic
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(selectedLayer.id, {
                        bgOpacity: (selectedLayer.bgOpacity ?? 0) > 0 ? 0 : 1,
                        bgColor: selectedLayer.bgColor || '#7C3AED',
                      })
                    }
                    className={`flex-1 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                      (selectedLayer.bgOpacity ?? 0) > 0
                        ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                        : 'bg-[#151823] border-[#25293A] text-slate-400'
                    }`}
                  >
                    Box
                  </button>
                </div>
              </div>
            )}

            {/* IMAGE PROPERTIES & BACKGROUND REMOVER */}
            {selectedLayer.type === 'image' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-[#141723] border border-violet-500/35 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Eraser className="w-3.5 h-3.5 text-violet-400" />
                      <span>Background Remover</span>
                    </span>
                    {selectedLayer.bgRemoved && (
                      <button
                        type="button"
                        onClick={handleRestoreOriginalImage}
                        className="text-[11px] text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Tolerance</span>
                      <span className="font-mono-tabular">{bgRemoveTol}</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={120}
                      value={bgRemoveTol}
                      onChange={(e) => setBgRemoveTol(Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Edge Feather</span>
                      <span className="font-mono-tabular">{bgRemoveFeather}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={40}
                      value={bgRemoveFeather}
                      onChange={(e) => setBgRemoveFeather(Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={isRemovingBg}
                      onClick={() => handleRemoveBackground('auto')}
                      className="flex-1 py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      {isRemovingBg ? 'Processing...' : 'Auto Remove BG'}
                    </button>
                    <label
                      className="px-2 py-1 rounded bg-[#1D2130] border border-[#2C3147] flex items-center gap-1 text-[11px] text-slate-200 cursor-pointer"
                      title="Pick specific color to key out"
                    >
                      <input
                        type="color"
                        value={bgRemoveHex}
                        onChange={(e) => setBgRemoveHex(e.target.value)}
                        className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleRemoveBackground('color');
                        }}
                        className="cursor-pointer"
                      >
                        Key Color
                      </button>
                    </label>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Brightness</span>
                    <span className="font-mono-tabular">{selectedLayer.brightness ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={180}
                    value={selectedLayer.brightness ?? 100}
                    onChange={(e) => updateLayer(selectedLayer.id, { brightness: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}

            {/* SHAPE / STICKER COLOR */}
            {(selectedLayer.type === 'shape' || selectedLayer.type === 'sticker') && (
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#151823] border border-[#25293A] text-xs text-slate-200 cursor-pointer">
                <span>Fill Color</span>
                <input
                  type="color"
                  value={
                    selectedLayer.fillColor && selectedLayer.fillColor.startsWith('#')
                      ? selectedLayer.fillColor
                      : '#8b5cf6'
                  }
                  onChange={(e) => updateLayer(selectedLayer.id, { fillColor: e.target.value })}
                  className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                />
              </label>
            )}

            {/* COMMON SHADOWS, BORDERS, GLOW & OPACITY */}
            <div className="space-y-3 pt-3 border-t border-[#202332]">
              <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                <span>Shadow, Glow &amp; Border</span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.id, {
                      shadow: { ...selectedLayer.shadow, enabled: !selectedLayer.shadow.enabled },
                    })
                  }
                  className={`flex-1 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                    selectedLayer.shadow.enabled
                      ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                      : 'bg-[#151823] border-[#25293A] text-slate-400'
                  }`}
                >
                  Drop Shadow
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.id, {
                      glow: { ...selectedLayer.glow, enabled: !selectedLayer.glow.enabled },
                    })
                  }
                  className={`flex-1 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                    selectedLayer.glow.enabled
                      ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                      : 'bg-[#151823] border-[#25293A] text-slate-400'
                  }`}
                >
                  Outer Glow
                </button>
              </div>

              {selectedLayer.glow.enabled && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">Glow Color &amp; Blur</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selectedLayer.glow.color}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          glow: { ...selectedLayer.glow, color: e.target.value },
                        })
                      }
                      className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                    />
                    <input
                      type="range"
                      min={8}
                      max={90}
                      value={selectedLayer.glow.blur}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          glow: { ...selectedLayer.glow, blur: Number(e.target.value) },
                        })
                      }
                      className="studio-slider w-20"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Border Width</span>
                  <span className="font-mono-tabular">{selectedLayer.border.width}px</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={selectedLayer.border.width}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        border: { ...selectedLayer.border, width: Number(e.target.value) },
                      })
                    }
                    className="studio-slider flex-1"
                  />
                  <input
                    type="color"
                    value={selectedLayer.border.color}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        border: { ...selectedLayer.border, color: e.target.value },
                      })
                    }
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Opacity</span>
                  <span className="font-mono-tabular">{Math.round(selectedLayer.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={selectedLayer.opacity}
                  onChange={(e) => updateLayer(selectedLayer.id, { opacity: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Corner Radius</span>
                  <span className="font-mono-tabular">{selectedLayer.borderRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={180}
                  value={selectedLayer.borderRadius}
                  onChange={(e) => updateLayer(selectedLayer.id, { borderRadius: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </>
        )}
      </aside>

      {/* Poster Export Modal */}
      {isExportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-[#12141D] border border-[#272B3E] shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Export Poster</h3>
              <span className="text-xs font-mono-tabular text-slate-400">
                {project.width * exportScale}×{project.height * exportScale}px
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-300">File Format</div>
              <div className="grid grid-cols-3 gap-2">
                {(['png', 'jpg', 'webp'] as PosterExportFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`py-2 rounded-lg border text-xs font-semibold uppercase cursor-pointer ${
                      exportFormat === fmt
                        ? 'bg-violet-600/25 border-violet-500 text-white'
                        : 'bg-[#171A26] border-[#262A3C] text-slate-300'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-300">Resolution Quality</div>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setExportScale(sc)}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      exportScale === sc
                        ? 'bg-blue-600/25 border-blue-500 text-white'
                        : 'bg-[#171A26] border-[#262A3C] text-slate-300'
                    }`}
                  >
                    {sc}x {sc === 1 ? 'Standard' : sc === 2 ? 'HD' : 'Print 4K'}
                  </button>
                ))}
              </div>
            </div>

            {exportFormat !== 'png' && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Compression Quality</span>
                  <span className="font-mono-tabular">{Math.round(jpgQuality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1}
                  step={0.05}
                  value={jpgQuality}
                  onChange={(e) => setJpgQuality(parseFloat(e.target.value))}
                  className="studio-slider w-full"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#232635]">
              <button
                type="button"
                onClick={() => setIsExportOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#1A1D2B] text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={handleExportDownload}
                className="flex items-center gap-1.5 px-5 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExporting ? 'Rendering...' : `Download ${exportFormat.toUpperCase()}`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
