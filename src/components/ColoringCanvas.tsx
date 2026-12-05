import React, { useEffect, useRef, useState, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Eraser, RotateCcw, Star } from 'lucide-react';
import type { BrushColor, VowelPlacement } from '../data/hangeul';
import { playCelebration, playPop, speakKorean } from '../utils/sound';

interface ColoringCanvasProps {
  vowelPlacement: VowelPlacement;
  syllable: string;
  activeBrush: BrushColor;
  onComplete?: (syllable: string) => void;
  onReset?: () => void;
}

interface CanvasBuffers {
  paint: HTMLCanvasElement;
  temp: HTMLCanvasElement;
  fullMask: HTMLCanvasElement;
  consonantTint: HTMLCanvasElement;
  vowelTint: HTMLCanvasElement;
  fullMaskPixels: Uint8ClampedArray | null;
}

const CANVAS_SIZE = 440;
const FONT_STACK = "'Jua', 'Noto Sans KR', sans-serif";
const GLYPH_FONT = `900 ${Math.round(CANVAS_SIZE * 0.74)}px ${FONT_STACK}`;
const MAX_PIXEL_RATIO = 2;
const COMPLETE_THRESHOLD = 70;

function getPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  return Math.max(1, Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1));
}

function createCanvas(size: number, willReadFrequently = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  if (willReadFrequently) {
    canvas.getContext('2d', { willReadFrequently: true });
  }
  return canvas;
}

function createGlyphMasks(syllable: string, vowelPlacement: VowelPlacement): {
  fullMask: HTMLCanvasElement;
  consonantTint: HTMLCanvasElement;
  vowelTint: HTMLCanvasElement;
  fullMaskPixels: Uint8ClampedArray | null;
} {
  const size = CANVAS_SIZE;
  const fullMask = createCanvas(size, true);
  const fullCtx = fullMask.getContext('2d', { willReadFrequently: true });

  const consonantTint = createCanvas(size);
  const vowelTint = createCanvas(size);
  const cCtx = consonantTint.getContext('2d');
  const vCtx = vowelTint.getContext('2d');

  let fullMaskPixels: Uint8ClampedArray | null = null;

  if (fullCtx) {
    fullCtx.clearRect(0, 0, size, size);
    fullCtx.fillStyle = '#000000';
    fullCtx.font = GLYPH_FONT;
    fullCtx.textAlign = 'center';
    fullCtx.textBaseline = 'middle';
    fullCtx.fillText(syllable, size / 2, size / 2 + size * 0.03);

    try {
      fullMaskPixels = fullCtx.getImageData(0, 0, size, size).data;
    } catch {
      fullMaskPixels = null;
    }
  }

  if (cCtx && vCtx) {
    // 자음/모음 영역 분리 후 각각 파랑/주황 틴트 입히기 (밑바탕 시각 구분 전용)
    cCtx.drawImage(fullMask, 0, 0);
    vCtx.drawImage(fullMask, 0, 0);

    cCtx.globalCompositeOperation = 'destination-in';
    vCtx.globalCompositeOperation = 'destination-in';

    if (vowelPlacement === 'right') {
      const splitX = Math.round(size * 0.52);
      cCtx.fillStyle = '#000';
      cCtx.fillRect(0, 0, splitX, size);
      vCtx.fillStyle = '#000';
      vCtx.fillRect(splitX, 0, size - splitX, size);
    } else {
      const splitY = Math.round(size * 0.53);
      cCtx.fillStyle = '#000';
      cCtx.fillRect(0, 0, size, splitY);
      vCtx.fillStyle = '#000';
      vCtx.fillRect(0, splitY, size, size - splitY);
    }

    cCtx.globalCompositeOperation = 'source-in';
    cCtx.fillStyle = '#3B82F6';
    cCtx.fillRect(0, 0, size, size);

    vCtx.globalCompositeOperation = 'source-in';
    vCtx.fillStyle = '#F97316';
    vCtx.fillRect(0, 0, size, size);
  }

  return { fullMask, consonantTint, vowelTint, fullMaskPixels };
}

interface SurfaceProps extends ColoringCanvasProps {
  onClear: () => void;
}

const ColoringCanvasSurface: React.FC<SurfaceProps> = ({
  vowelPlacement,
  syllable,
  activeBrush,
  onComplete,
  onClear,
}) => {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const buffersRef = useRef<CanvasBuffers | null>(null);

  const [pixelRatio] = useState(getPixelRatio);
  const [progress, setProgress] = useState<number>(0);
  const [isDone, setIsDone] = useState<boolean>(false);

  const isDoneRef = useRef(false);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const rainbowHueRef = useRef(0);
  const strokeCountRef = useRef(0);
  const renderRafRef = useRef<number | null>(null);

  const renderDisplay = useCallback(() => {
    const display = displayCanvasRef.current;
    const buffers = buffersRef.current;
    if (!display || !buffers) return;

    const ctx = display.getContext('2d');
    if (!ctx) return;
    const size = CANVAS_SIZE;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, size, size);

    // 1. 글자 바탕 (자음=은은한 파랑, 모음=은은한 주황)
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.drawImage(buffers.consonantTint, 0, 0, size, size);
    ctx.drawImage(buffers.vowelTint, 0, 0, size, size);
    ctx.restore();

    // 2. 아이가 칠한 크레파스 레이어
    ctx.drawImage(buffers.paint, 0, 0, size, size);

    // 3. 글자 외곽선 가이드
    ctx.save();
    ctx.font = GLYPH_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = isDoneRef.current ? 5 : 4;
    ctx.strokeStyle = isDoneRef.current ? '#22C55E' : '#CBD5E1';
    ctx.strokeText(syllable, size / 2, size / 2 + size * 0.03);
    ctx.restore();
  }, [syllable, pixelRatio]);

  // 고주사율(120Hz)·애플펜슬(240Hz) 환경에서도 프레임당 한 번만 합성
  const scheduleRender = useCallback(() => {
    if (renderRafRef.current !== null) return;
    renderRafRef.current = window.requestAnimationFrame(() => {
      renderRafRef.current = null;
      renderDisplay();
    });
  }, [renderDisplay]);

  // 마운트 시 오프스크린 버퍼 생성 및 첫 렌더링 (글자·초기화마다 key로 새로 마운트됨)
  useEffect(() => {
    const masks = createGlyphMasks(syllable, vowelPlacement);
    buffersRef.current = {
      paint: createCanvas(CANVAS_SIZE, true),
      temp: createCanvas(CANVAS_SIZE),
      ...masks,
    };
    renderDisplay();

    // 웹폰트(Jua) 로딩이 늦는 모바일 환경 대응: 폰트 준비 후 마스크만 갱신
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.load) {
      document.fonts
        .load(GLYPH_FONT, syllable)
        .then(() => {
          if (cancelled || !buffersRef.current) return;
          const refreshed = createGlyphMasks(syllable, vowelPlacement);
          buffersRef.current = {
            ...buffersRef.current,
            ...refreshed,
          };
          renderDisplay();
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      if (renderRafRef.current !== null) {
        window.cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
    };
  }, [syllable, vowelPlacement, renderDisplay]);

  const computeCoverage = useCallback((): number => {
    const buffers = buffersRef.current;
    if (!buffers || !buffers.fullMaskPixels) return 0;

    const pCtx = buffers.paint.getContext('2d', { willReadFrequently: true });
    if (!pCtx) return 0;

    const step = 4;
    const mData = buffers.fullMaskPixels;
    const pData = pCtx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;

    let maskPixels = 0;
    let paintedPixels = 0;

    for (let y = 0; y < CANVAS_SIZE; y += step) {
      for (let x = 0; x < CANVAS_SIZE; x += step) {
        const idx = (y * CANVAS_SIZE + x) * 4 + 3;
        if (mData[idx] > 80) {
          maskPixels++;
          if (pData[idx] > 40) {
            paintedPixels++;
          }
        }
      }
    }

    if (maskPixels === 0) return 0;
    return Math.min(100, Math.round((paintedPixels / maskPixels) * 100));
  }, []);

  const evaluateProgress = useCallback(() => {
    if (isDoneRef.current) return;

    const rawPct = computeCoverage();
    const displayPct = Math.min(100, Math.round((rawPct / COMPLETE_THRESHOLD) * 100));
    setProgress(displayPct);

    if (rawPct >= COMPLETE_THRESHOLD) {
      isDoneRef.current = true;
      setIsDone(true);
      setProgress(100);
      playCelebration();
      confetti({
        particleCount: 75,
        spread: 78,
        origin: { y: 0.58 },
        disableForReducedMotion: true,
      });
      speakKorean(syllable, 0.84);
      onComplete?.(syllable);
      scheduleRender();
    }
  }, [computeCoverage, onComplete, scheduleRender, syllable]);

  const drawCrayonSegment = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    pressure: number
  ) => {
    const buffers = buffersRef.current;
    if (!buffers) return;
    const pCtx = buffers.paint.getContext('2d');
    const tCtx = buffers.temp.getContext('2d');
    if (!pCtx || !tCtx) return;

    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 4));
    // 어린아이 손가락 터치에서도 시원하게 채워지도록 넉넉한 브러시 크기
    const baseRadius = 22 + Math.min(1, Math.max(0.2, pressure)) * 12;

    const pad = baseRadius + 4;
    const minX = Math.max(0, Math.floor(Math.min(from.x, to.x) - pad));
    const minY = Math.max(0, Math.floor(Math.min(from.y, to.y) - pad));
    const maxX = Math.min(CANVAS_SIZE, Math.ceil(Math.max(from.x, to.x) + pad));
    const maxY = Math.min(CANVAS_SIZE, Math.ceil(Math.max(from.y, to.y) + pad));
    const w = maxX - minX;
    const h = maxY - minY;
    if (w <= 0 || h <= 0) return;

    tCtx.save();
    tCtx.globalCompositeOperation = 'source-over';
    tCtx.clearRect(minX, minY, w, h);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = from.x + (to.x - from.x) * t;
      const cy = from.y + (to.y - from.y) * t;

      let color = activeBrush.hex;
      if (activeBrush.isRainbow) {
        rainbowHueRef.current = (rainbowHueRef.current + 3) % 360;
        color = `hsl(${rainbowHueRef.current}, 90%, 56%)`;
      }

      tCtx.fillStyle = color;
      tCtx.globalAlpha = 0.88;
      tCtx.beginPath();
      tCtx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      tCtx.fill();

      for (let g = 0; g < 3; g++) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.random() * baseRadius * 0.7;
        tCtx.globalAlpha = 0.35;
        tCtx.beginPath();
        tCtx.arc(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, 3, 0, Math.PI * 2);
        tCtx.fill();
      }
    }

    // 글자 밖으로 삐져나가지 않게 전체 글자 마스크로 클리핑
    tCtx.globalCompositeOperation = 'destination-in';
    tCtx.globalAlpha = 1;
    tCtx.drawImage(buffers.fullMask, minX, minY, w, h, minX, minY, w, h);
    tCtx.restore();

    pCtx.drawImage(buffers.temp, minX, minY, w, h, minX, minY, w, h);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDrawingRef.current && activePointerTypeRef.current === 'pen' && e.pointerType !== 'pen') {
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 일부 구형 브라우저 미지원 시 무시
    }
    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;

    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    drawCrayonSegment(pt, pt, e.pressure || 0.6);
    scheduleRender();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current || pt;
    drawCrayonSegment(prev, pt, e.pressure || 0.6);
    lastPointRef.current = pt;
    scheduleRender();

    strokeCountRef.current += 1;
    if (strokeCountRef.current % 8 === 0) {
      evaluateProgress();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    lastPointRef.current = null;
    evaluateProgress();
  };

  return (
    <div className={`coloring-panel ${isDone ? 'is-done' : ''}`}>
      <div className="canvas-wrapper">
        <canvas
          ref={displayCanvasRef}
          width={Math.round(CANVAS_SIZE * pixelRatio)}
          height={Math.round(CANVAS_SIZE * pixelRatio)}
          className="drawing-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
          onContextMenu={(e) => e.preventDefault()}
        />

        <button
          type="button"
          className={`canvas-clear-btn ${isDone ? 'is-done' : ''}`}
          onClick={() => {
            playPop(460);
            onClear();
          }}
          aria-label={isDone ? '다시 칠하기' : '지우기'}
          title={isDone ? '다시 칠하기' : '지우기'}
        >
          {isDone ? <RotateCcw size={24} /> : <Eraser size={24} />}
        </button>
      </div>

      <div className="progress-row" aria-label="색칠 진행률">
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className={`progress-star ${isDone ? 'is-lit' : ''}`} aria-hidden="true">
          <Star
            size={26}
            fill={isDone ? '#FFCA3A' : '#E2E8F0'}
            color={isDone ? '#F59E0B' : '#CBD5E1'}
          />
        </span>
      </div>
    </div>
  );
};

export const ColoringCanvas: React.FC<ColoringCanvasProps> = (props) => {
  const [clearVersion, setClearVersion] = useState(0);

  return (
    <ColoringCanvasSurface
      key={`${props.syllable}-${clearVersion}`}
      {...props}
      onClear={() => {
        setClearVersion((v) => v + 1);
        props.onReset?.();
      }}
    />
  );
};
