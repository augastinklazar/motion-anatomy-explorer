import { STAGE_HEIGHT, STAGE_WIDTH } from './telemetry';
import type { CubicBezierParams } from './types';

export interface ExportResult {
  ok: boolean;
  filename?: string;
  error?: string;
}

export interface SnapshotExportOptions {
  svgElement: SVGSVGElement;
  sceneId: string;
  frame: number;
  bezier: CubicBezierParams;
}

export interface WebmLoopExportOptions {
  svgElement: SVGSVGElement;
  sceneId: string;
  totalFrames: number;
  sceneFps: number;
  bezier: CubicBezierParams;
  seekToFrame: (frame: number) => Promise<void>;
  getCurrentFrame: () => number;
  onProgress?: (percent: number) => void;
}

export function formatSnapshotFilename(sceneId: string, frame: number): string {
  const f = String(Math.max(0, Math.round(frame))).padStart(3, '0');
  return `motion-anatomy-${sceneId}-f${f}.png`;
}

export function formatLoopFilename(sceneId: string): string {
  return `motion-anatomy-${sceneId}-loop.webm`;
}

export function formatExportWatermark(
  sceneId: string,
  frame: number,
  bezier: CubicBezierParams,
): string {
  const f = String(Math.max(0, Math.round(frame))).padStart(3, '0');
  return `MOTION ANATOMY // ${sceneId.toUpperCase()} // F${f} // CB(${bezier.x1.toFixed(2)},${bezier.y1.toFixed(2)},${bezier.x2.toFixed(2)},${bezier.y2.toFixed(2)})`;
}

export function pickSupportedWebmMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') return 'video/webm';

  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

const STYLE_PROPS = [
  'fill',
  'stroke',
  'strokeWidth',
  'strokeDasharray',
  'opacity',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'letterSpacing',
] as const;

function inlineComputedStyles(source: Element, clone: Element): void {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return;

  const computed = window.getComputedStyle(source);
  const cloneSvg = clone as SVGElement;
  if (cloneSvg.style) {
    for (const prop of STYLE_PROPS) {
      const value = computed[prop];
      if (value) {
        cloneSvg.style[prop] = value;
      }
    }
  }

  const srcChildren = source.children;
  const cloneChildren = clone.children;
  const count = Math.min(srcChildren.length, cloneChildren.length);
  for (let i = 0; i < count; i++) {
    inlineComputedStyles(srcChildren[i], cloneChildren[i]);
  }
}

function serializeSvgToString(svgElement: SVGSVGElement): string {
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  inlineComputedStyles(svgElement, cloned);

  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  cloned.setAttribute('width', String(STAGE_WIDTH));
  cloned.setAttribute('height', String(STAGE_HEIGHT));
  cloned.setAttribute('viewBox', `0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`);

  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', '0');
  bgRect.setAttribute('y', '0');
  bgRect.setAttribute('width', String(STAGE_WIDTH));
  bgRect.setAttribute('height', String(STAGE_HEIGHT));
  bgRect.setAttribute('fill', '#09090B');
  cloned.insertBefore(bgRect, cloned.firstChild);

  return new XMLSerializer().serializeToString(cloned);
}

function drawTelemetryWatermark(
  ctx: CanvasRenderingContext2D,
  watermarkText: string,
): void {
  ctx.save();
  ctx.font =
    '600 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
  const metrics = ctx.measureText(watermarkText);
  const padX = 16;
  const boxW = Math.ceil(metrics.width) + padX * 2 + 20;
  const boxH = 36;
  const boxX = STAGE_WIDTH - boxW - 24;
  const boxY = STAGE_HEIGHT - boxH - 22;

  ctx.fillStyle = 'rgba(9, 9, 11, 0.92)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#222227';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

  ctx.fillStyle = '#FF3B1D';
  ctx.fillRect(boxX + 12, boxY + 13, 10, 10);

  ctx.fillStyle = '#F4F4F5';
  ctx.textBaseline = 'middle';
  ctx.fillText(watermarkText, boxX + 30, boxY + boxH / 2 + 1);
  ctx.restore();
}

export async function renderStageToCanvas(
  svgElement: SVGSVGElement,
  canvas: HTMLCanvasElement,
  watermarkText: string,
): Promise<void> {
  if (canvas.width !== STAGE_WIDTH) canvas.width = STAGE_WIDTH;
  if (canvas.height !== STAGE_HEIGHT) canvas.height = STAGE_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }

  const svgString = serializeSvgToString(svgElement);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to decode SVG frame'));
      image.src = url;
    });

    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.drawImage(img, 0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    drawTelemetryWatermark(ctx, watermarkText);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportPngSnapshot({
  svgElement,
  sceneId,
  frame,
  bezier,
}: SnapshotExportOptions): Promise<ExportResult> {
  try {
    const canvas = document.createElement('canvas');
    const watermark = formatExportWatermark(sceneId, frame, bezier);
    await renderStageToCanvas(svgElement, canvas, watermark);

    const filename = formatSnapshotFilename(sceneId, frame);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/png');
    });

    if (blob) {
      triggerBlobDownload(blob, filename);
      return { ok: true, filename };
    }

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, filename };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'PNG export failed',
    };
  }
}

export async function exportWebmLoop({
  svgElement,
  sceneId,
  totalFrames,
  sceneFps,
  bezier,
  seekToFrame,
  getCurrentFrame,
  onProgress,
}: WebmLoopExportOptions): Promise<ExportResult> {
  const mimeType = pickSupportedWebmMimeType();
  if (!mimeType) {
    return { ok: false, error: 'WebM recording unsupported in this browser' };
  }

  const canvas = document.createElement('canvas');
  canvas.width = STAGE_WIDTH;
  canvas.height = STAGE_HEIGHT;

  if (typeof canvas.captureStream !== 'function') {
    return { ok: false, error: 'Canvas captureStream unsupported in this browser' };
  }

  const stream = canvas.captureStream(30);
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
  } catch {
    for (const track of stream.getTracks()) track.stop();
    return { ok: false, error: 'MediaRecorder init failed' };
  }

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stopPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const captureFps = 30;
  const totalSteps = 90; // 3.0s deterministic loop @ 30fps

  try {
    recorder.start(250);
    for (let i = 0; i < totalSteps; i++) {
      const targetFrame =
        totalFrames > 0 ? ((i / captureFps) * sceneFps) % totalFrames : 0;
      await seekToFrame(targetFrame);
      const renderedFrame = getCurrentFrame();
      const watermark = formatExportWatermark(sceneId, renderedFrame, bezier);
      await renderStageToCanvas(svgElement, canvas, watermark);
      onProgress?.(Math.round(((i + 1) / totalSteps) * 100));
      await new Promise((r) => setTimeout(r, 24));
    }

    recorder.stop();
    await stopPromise;

    const filename = formatLoopFilename(sceneId);
    const outBlob = new Blob(chunks, { type: mimeType });
    triggerBlobDownload(outBlob, filename);
    return { ok: true, filename };
  } catch (err) {
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'WebM export failed',
    };
  } finally {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
}
