import React, { useCallback, useId, useRef, useState } from 'react';
import { Eraser, Loader2, PenTool, Trash2, Upload } from 'lucide-react';
import { Lang } from '../i18n/translations';

interface SignatureInputProps {
  label: string;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  lang: Lang;
  helperText?: string;
  hideDraw?: boolean;
  maxWidth?: number;
  maxHeight?: number;
  uploadText?: string;
  previewClassName?: string;
}

const ALLOWED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const ALLOWED_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'heic', 'heif']);
const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB raw upload limit before resizing
const MAX_DATA_URL_LENGTH = 360_000; // stays comfortably under server's 450_000 limit

function trimCanvasToPng(source: HTMLCanvasElement): string | undefined {
  const ctx = source.getContext('2d');
  if (!ctx) return undefined;
  const { width, height } = source;
  const pixels = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = pixels[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return undefined;
  }

  const pad = 8;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return undefined;
  outCtx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return out.toDataURL('image/png');
}

function encodeImageToSafeDataUrl(
  img: HTMLImageElement,
  maxW: number,
  maxH: number
): string {
  const scale = Math.min(1, maxW / img.width, maxH / img.height);
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable.');
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);
  const png = canvas.toDataURL('image/png');
  if (png.length <= MAX_DATA_URL_LENGTH) {
    return png;
  }

  // Fallback for noisy phone-camera stamp photos: white background + compact JPEG
  const jpgCanvas = document.createElement('canvas');
  jpgCanvas.width = targetW;
  jpgCanvas.height = targetH;
  const jctx = jpgCanvas.getContext('2d');
  if (!jctx) return png;
  jctx.fillStyle = '#ffffff';
  jctx.fillRect(0, 0, targetW, targetH);
  jctx.drawImage(img, 0, 0, targetW, targetH);

  let jpg = jpgCanvas.toDataURL('image/jpeg', 0.85);
  if (jpg.length > MAX_DATA_URL_LENGTH) {
    jpg = jpgCanvas.toDataURL('image/jpeg', 0.7);
  }
  return jpg;
}

function normalizeImageFileToPng(
  file: File,
  maxW = 380,
  maxH = 140
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const result = encodeImageToSafeDataUrl(img, maxW, maxH);
        URL.revokeObjectURL(objectUrl);
        resolve(result);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Image processing failed.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      // Secondary fallback via FileReader in case object URL fails on a WebView
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.onload = () => {
        const src = typeof reader.result === 'string' ? reader.result : '';
        if (!src) {
          reject(new Error('Invalid image file.'));
          return;
        }
        const fallbackImg = new Image();
        fallbackImg.onerror = () => reject(new Error('Invalid image format.'));
        fallbackImg.onload = () => {
          try {
            resolve(encodeImageToSafeDataUrl(fallbackImg, maxW, maxH));
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Image processing failed.'));
          }
        };
        fallbackImg.src = src;
      };
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export const SignatureInput: React.FC<SignatureInputProps> = ({
  label,
  value,
  onChange,
  lang,
  helperText,
  hideDraw = false,
  maxWidth = 380,
  maxHeight = 140,
  uploadText,
  previewClassName = 'h-7 max-w-[140px] object-contain',
}) => {
  const inputId = useId();
  const [activeTool, setActiveTool] = useState<'none' | 'draw' | 'upload'>(
    hideDraw ? 'upload' : 'none'
  );
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const getCanvasPoint = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!pt || !canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = pt;
    setError(null);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getCanvasPoint(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!pt || !ctx || !prev) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const trimmed = trimCanvasToPng(canvas);
    if (trimmed) {
      onChange(trimmed);
    }
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    onChange(undefined);
    setError(null);
  };

  const processSelectedFile = async (file: File) => {
    setError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isImageMime = file.type.startsWith('image/');
    if (!isImageMime && !ALLOWED_TYPES.has(file.type) && !ALLOWED_EXTS.has(ext)) {
      setError(
        lang === 'sw'
          ? 'Tafadhali pakia picha ya PNG, JPG, au WEBP pekee.'
          : 'Please upload a PNG, JPG, or WEBP image only.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError(
        lang === 'sw'
          ? 'Ukubwa wa picha usizidi 8MB.'
          : 'Image size must not exceed 8MB.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setProcessing(true);
    try {
      const processedUrl = await normalizeImageFileToPng(file, maxWidth, maxHeight);
      if (!processedUrl || processedUrl.length > 440_000) {
        setError(
          lang === 'sw'
            ? 'Picha ni kubwa sana. Tafadhali jaribu picha ndogo au yenye ubora wa kawaida.'
            : 'Image is too large after compression. Please try a smaller image.'
        );
        return;
      }
      onChange(processedUrl);
      if (!hideDraw) setActiveTool('none');
    } catch {
      setError(
        lang === 'sw'
          ? 'Imeshindikana kusoma picha hii. Hakikisha ni PNG au JPG sahihi.'
          : 'Could not process uploaded image. Please choose a valid PNG or JPG.'
      );
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processSelectedFile(file);
  };

  const resolvedUploadText =
    uploadText ||
    (hideDraw
      ? lang === 'sw'
        ? 'Gusa hapa kuchagua picha ya muhuri (PNG, JPG)'
        : 'Tap here to choose stamp image (PNG, JPG)'
      : lang === 'sw'
        ? 'Gusa hapa kuchagua picha ya sahihi (PNG, JPG)'
        : 'Tap here to choose signature image (PNG, JPG)');

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
      {/* Visually hidden (NOT display:none) file input so native mobile <label htmlFor> always opens the picker */}
      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        onChange={handleFileChange}
        className="sr-only"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{label}</span>
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px] font-semibold">
          {!hideDraw && (
            <button
              type="button"
              aria-expanded={activeTool === 'draw'}
              onClick={() => {
                setActiveTool((prev) => (prev === 'draw' ? 'none' : 'draw'));
                setError(null);
              }}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors cursor-pointer ${
                activeTool === 'draw'
                  ? 'bg-[#025C47] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PenTool className="h-3 w-3" />
              <span>{lang === 'sw' ? 'Chora' : 'Draw'}</span>
            </button>
          )}
          {hideDraw ? (
            <label
              htmlFor={inputId}
              className="inline-flex items-center gap-1 rounded px-2.5 py-1 bg-[#025C47] hover:bg-[#014737] text-white transition-colors cursor-pointer select-none"
            >
              <Upload className="h-3 w-3" />
              <span>{lang === 'sw' ? 'Pakia' : 'Upload'}</span>
            </label>
          ) : (
            <button
              type="button"
              aria-expanded={activeTool === 'upload'}
              onClick={() => {
                setActiveTool((prev) => (prev === 'upload' ? 'none' : 'upload'));
                setError(null);
              }}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors cursor-pointer ${
                activeTool === 'upload'
                  ? 'bg-[#025C47] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Upload className="h-3 w-3" />
              <span>{lang === 'sw' ? 'Pakia' : 'Upload'}</span>
            </button>
          )}
        </div>
      </div>

      {helperText && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{helperText}</p>
      )}

      {activeTool === 'draw' && (
        <div className="space-y-2 pt-0.5">
          <div className="relative rounded-md border border-dashed border-slate-300 dark:border-slate-600 !bg-white overflow-hidden">
            <canvas
              ref={canvasRef}
              width={360}
              height={104}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className="w-full h-24 block touch-none cursor-crosshair"
            />
            <span className="pointer-events-none absolute bottom-1.5 right-2 text-[10px] text-slate-400">
              {lang === 'sw' ? 'Saini hapa' : 'Sign here'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'sw'
                ? 'Tumia kipanya, kidole au kalamu kuchora sahihi.'
                : 'Use mouse, touch, or stylus to draw signature.'}
            </span>
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleClearCanvas}
                className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Eraser className="h-3 w-3" />
                <span>{lang === 'sw' ? 'Futa' : 'Clear'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('none')}
                className="inline-flex items-center gap-1 rounded bg-[#025C47] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#014737] cursor-pointer"
              >
                <span>{lang === 'sw' ? 'Funga' : 'Done'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTool === 'upload' && (
        <div className="space-y-2 pt-0.5">
          <label
            htmlFor={inputId}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`w-full min-h-[56px] rounded-md border-2 border-dashed px-3 py-3.5 text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] select-none ${
              dragActive
                ? 'border-[#10B981] bg-emerald-50 dark:bg-emerald-950/40 text-[#025C47] dark:text-emerald-300'
                : 'border-emerald-400/70 dark:border-emerald-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 hover:border-[#026C52] hover:text-[#026C52] dark:hover:border-emerald-400 dark:hover:text-emerald-300'
            }`}
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#026C52] dark:text-emerald-400" />
                <span>{lang === 'sw' ? 'Inachakata picha...' : 'Processing image...'}</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 shrink-0 text-[#026C52] dark:text-emerald-400" />
                <span className="text-center">{resolvedUploadText}</span>
              </>
            )}
          </label>
        </div>
      )}

      {error && (
        <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">{error}</p>
      )}

      {value && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
              {lang === 'sw' ? 'Imehifadhiwa:' : 'Saved:'}
            </span>
            <div className="rounded bg-white px-1.5 py-0.5">
              <img
                src={value}
                alt={label}
                className={previewClassName}
              />
            </div>
          </div>
          <div className="inline-flex items-center gap-2.5 shrink-0">
            <label
              htmlFor={inputId}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#026C52] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <Upload className="h-3 w-3" />
              <span>{lang === 'sw' ? 'Badili' : 'Change'}</span>
            </label>
            <button
              type="button"
              onClick={handleClearCanvas}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:text-red-700 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span>{lang === 'sw' ? 'Ondoa' : 'Remove'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
