import React, { useEffect, useRef, useState, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, Eraser, RotateCcw, Sparkles, Star } from 'lucide-react';
import type { BrushColor, VowelPlacement } from '../data/hangeul';
import { getSyllableWord } from '../data/words';
import {
  pickPraisePhrase,
  playCelebration,
  playCrayonScratch,
  playPop,
  speakKorean,
} from '../utils/sound';

interface ColoringCanvasProps {
  vowelPlacement: VowelPlacement;
  syllable: string;
  activeBrush: BrushColor;
  onComplete?: (syllable: string) => void;
  onReset?: () => void;
  onNextSyllable?: () => void;
}

interface CoverageCell {
  // 체크포인트 셀에 속한 획 중심부(코어) 픽셀의 RGBA alpha 바이트 오프셋 목록
  sampleOffsets: number[];
  centerX: number;
  centerY: number;
}

interface CanvasBuffers {
  paint: HTMLCanvasElement;
  temp: HTMLCanvasElement;
  fullMask: HTMLCanvasElement;
  consonantTint: HTMLCanvasElement;
  vowelTint: HTMLCanvasElement;
  coreSampleOffsets: number[];
  coverageCells: CoverageCell[];
}

const CANVAS_SIZE = 440;
const FONT_STACK = "'Jua', 'Noto Sans KR', sans-serif";
const GLYPH_FONT = `900 ${Math.round(CANVAS_SIZE * 0.74)}px ${FONT_STACK}`;
const MAX_PIXEL_RATIO = 2;

// 획 중심부(코어) 기반 완료 판정 파라미터
const SAMPLE_STEP = 4;
const GRID_SIZE = CANVAS_SIZE / SAMPLE_STEP; // 110 x 110 샘플 그리드
const CORE_EROSION_STEPS = 4; // 외곽 16px(4*4px) 테두리를 제외해 획 중심선 기준으로 여유롭게 판정
const CELL_GRID_SIZE = 12; // 48px x 48px 체크포인트 셀 (작은 모서리 미색칠로 막히지 않도록 완화)
const MIN_CORE_CELL_SAMPLES = 8;
const CELL_PAINT_RATIO = 0.15; // 각 큰 획 구간 코어가 15% 이상 칠해지면 통과 (아예 빠뜨린 획만 차단)
const CORE_COMPLETE_THRESHOLD = 80; // 전체 획 코어 면적도 80% 이상 채워져야 완료
const HINT_PROGRESS_THRESHOLD = 65; // 진행률 65% 이상에서 멈추면 덜 칠한 획 힌트 표시
const HINT_IDLE_DELAY_MS = 2200;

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

function buildErodedCoreGrid(maskGrid: Uint8Array, radius: number): {
  coreGrid: Uint8Array;
  coreCount: number;
} {
  const coreGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
  let coreCount = 0;

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const idx = gy * GRID_SIZE + gx;
      if (!maskGrid[idx]) continue;

      if (radius === 0) {
        coreGrid[idx] = 1;
        coreCount++;
        continue;
      }

      if (
        gx < radius ||
        gx >= GRID_SIZE - radius ||
        gy < radius ||
        gy >= GRID_SIZE - radius
      ) {
        continue;
      }

      // 상하좌우(radius)와 대각선(1)이 모두 글자 내부인 픽셀만 획 중심부로 채택
      const insideCardinal =
        maskGrid[gy * GRID_SIZE + (gx - radius)] &&
        maskGrid[gy * GRID_SIZE + (gx + radius)] &&
        maskGrid[(gy - radius) * GRID_SIZE + gx] &&
        maskGrid[(gy + radius) * GRID_SIZE + gx];

      if (!insideCardinal) continue;

      const diag = Math.max(1, radius - 1);
      const insideDiag =
        maskGrid[(gy - diag) * GRID_SIZE + (gx - diag)] &&
        maskGrid[(gy - diag) * GRID_SIZE + (gx + diag)] &&
        maskGrid[(gy + diag) * GRID_SIZE + (gx - diag)] &&
        maskGrid[(gy + diag) * GRID_SIZE + (gx + diag)];

      if (insideDiag) {
        coreGrid[idx] = 1;
        coreCount++;
      }
    }
  }

  return { coreGrid, coreCount };
}

function analyzeGlyphCoverage(maskPixels: Uint8ClampedArray | null): {
  coreSampleOffsets: number[];
  coverageCells: CoverageCell[];
} {
  if (!maskPixels) {
    return { coreSampleOffsets: [], coverageCells: [] };
  }

  const maskGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
  let totalMaskCount = 0;

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const y = gy * SAMPLE_STEP;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const x = gx * SAMPLE_STEP;
      const alphaOffset = (y * CANVAS_SIZE + x) * 4 + 3;
      if (maskPixels[alphaOffset] > 80) {
        maskGrid[gy * GRID_SIZE + gx] = 1;
        totalMaskCount++;
      }
    }
  }

  if (totalMaskCount === 0) {
    return { coreSampleOffsets: [], coverageCells: [] };
  }

  // 기본 16px 침식으로 획 중심선 코어 추출, 폰트가 얇은 폴백 환경이면 단계적으로 반경 축소
  let coreGrid: Uint8Array = maskGrid;
  for (let radius = CORE_EROSION_STEPS; radius >= 0; radius--) {
    const result = buildErodedCoreGrid(maskGrid, radius);
    coreGrid = result.coreGrid;
    if (radius === 0 || result.coreCount >= totalMaskCount * 0.14) {
      break;
    }
  }

  const coreSampleOffsets: number[] = [];
  const coverageCells: CoverageCell[] = [];

  for (let cellGy = 0; cellGy < GRID_SIZE; cellGy += CELL_GRID_SIZE) {
    const maxGy = Math.min(cellGy + CELL_GRID_SIZE, GRID_SIZE);
    for (let cellGx = 0; cellGx < GRID_SIZE; cellGx += CELL_GRID_SIZE) {
      const maxGx = Math.min(cellGx + CELL_GRID_SIZE, GRID_SIZE);
      const cellOffsets: number[] = [];
      let sumX = 0;
      let sumY = 0;

      for (let gy = cellGy; gy < maxGy; gy++) {
        const y = gy * SAMPLE_STEP;
        for (let gx = cellGx; gx < maxGx; gx++) {
          if (coreGrid[gy * GRID_SIZE + gx]) {
            const x = gx * SAMPLE_STEP;
            const alphaOffset = (y * CANVAS_SIZE + x) * 4 + 3;
            cellOffsets.push(alphaOffset);
            coreSampleOffsets.push(alphaOffset);
            sumX += x;
            sumY += y;
          }
        }
      }

      if (cellOffsets.length >= MIN_CORE_CELL_SAMPLES) {
        coverageCells.push({
          sampleOffsets: cellOffsets,
          centerX: sumX / cellOffsets.length,
          centerY: sumY / cellOffsets.length,
        });
      }
    }
  }

  return { coreSampleOffsets, coverageCells };
}

function createGlyphMasks(syllable: string, vowelPlacement: VowelPlacement): {
  fullMask: HTMLCanvasElement;
  consonantTint: HTMLCanvasElement;
  vowelTint: HTMLCanvasElement;
  coreSampleOffsets: number[];
  coverageCells: CoverageCell[];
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

  const coverage = analyzeGlyphCoverage(fullMaskPixels);

  return {
    fullMask,
    consonantTint,
    vowelTint,
    ...coverage,
  };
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
  onNextSyllable,
}) => {
  const wordItem = getSyllableWord(syllable);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const buffersRef = useRef<CanvasBuffers | null>(null);

  const [pixelRatio] = useState(getPixelRatio);
  const [progress, setProgress] = useState<number>(0);
  const [isDone, setIsDone] = useState<boolean>(false);
  const [hintPoint, setHintPoint] = useState<{ x: number; y: number } | null>(null);

  const isDoneRef = useRef(false);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const rainbowHueRef = useRef(0);
  const strokeCountRef = useRef(0);
  const renderRafRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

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

    // 1. 글자 바탕 (자음=은은한 파랑, 모음=은은한 주황 — 덜 칠한 획이 눈에 잘 띄도록)
    ctx.save();
    ctx.globalAlpha = 0.24;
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
      clearHintTimer();
      if (renderRafRef.current !== null) {
        window.cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
    };
  }, [syllable, vowelPlacement, renderDisplay, clearHintTimer]);

  // 포커스 이탈·백그라운드 전환 시 고아(ghost) 포인터가 남아 드로잉이 잠기지 않도록 초기화
  useEffect(() => {
    const resetDrawingPointer = () => {
      isDrawingRef.current = false;
      activePointerIdRef.current = null;
      activePointerTypeRef.current = null;
      lastPointRef.current = null;
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        resetDrawingPointer();
      }
    };
    window.addEventListener('blur', resetDrawingPointer);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDrawingPointer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const computeCoverage = useCallback((): {
    corePct: number;
    coveredCells: number;
    totalCells: number;
    nextHintPoint: { x: number; y: number } | null;
  } => {
    const buffers = buffersRef.current;
    if (!buffers || buffers.coreSampleOffsets.length === 0) {
      return { corePct: 0, coveredCells: 0, totalCells: 0, nextHintPoint: null };
    }

    const pCtx = buffers.paint.getContext('2d', { willReadFrequently: true });
    if (!pCtx) return { corePct: 0, coveredCells: 0, totalCells: 0, nextHintPoint: null };

    const pData = pCtx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;

    // 1. 전체 획 중심부(코어) 채움률 계산
    let totalCorePainted = 0;
    for (const offset of buffers.coreSampleOffsets) {
      if (pData[offset] > 40) {
        totalCorePainted++;
      }
    }

    // 2. 모든 획 구간(48px 코어 셀)별 통과 여부 검사 + 가장 덜 칠한 셀 위치 추출
    let coveredCells = 0;
    let lowestRatio = Number.POSITIVE_INFINITY;
    let nextHintPoint: { x: number; y: number } | null = null;

    for (const cell of buffers.coverageCells) {
      let cellPainted = 0;
      for (const offset of cell.sampleOffsets) {
        if (pData[offset] > 40) {
          cellPainted++;
        }
      }
      const ratio = cellPainted / cell.sampleOffsets.length;
      if (ratio >= CELL_PAINT_RATIO) {
        coveredCells++;
      } else if (ratio < lowestRatio) {
        lowestRatio = ratio;
        nextHintPoint = { x: cell.centerX, y: cell.centerY };
      }
    }

    const corePct = Math.min(
      100,
      Math.round((totalCorePainted / buffers.coreSampleOffsets.length) * 100)
    );

    return {
      corePct,
      coveredCells,
      totalCells: buffers.coverageCells.length,
      nextHintPoint,
    };
  }, []);

  const evaluateProgress = useCallback(
    (scheduleHintOnIdle = false) => {
      if (isDoneRef.current) return;

      const { corePct, coveredCells, totalCells, nextHintPoint } = computeCoverage();
      const overallRatio = Math.min(1, corePct / CORE_COMPLETE_THRESHOLD);
      const cellRatio = totalCells > 0 ? coveredCells / totalCells : overallRatio;

      const allStrokesCovered = totalCells > 0 ? coveredCells === totalCells : true;
      const isComplete = corePct >= CORE_COMPLETE_THRESHOLD && allStrokesCovered;

      if (isComplete) {
        clearHintTimer();
        setHintPoint(null);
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
        speakKorean(pickPraisePhrase(syllable, wordItem?.word), 0.84);
        onComplete?.(syllable);
        scheduleRender();
        return;
      }

      // 모든 획을 통과하기 전까지는 진행 바가 100%로 먼저 차지 않도록 99% 상한 적용
      const displayPct = Math.min(99, Math.round(Math.min(overallRatio, cellRatio) * 100));
      setProgress(displayPct);

      if (scheduleHintOnIdle && displayPct >= HINT_PROGRESS_THRESHOLD && nextHintPoint) {
        clearHintTimer();
        hintTimerRef.current = window.setTimeout(() => {
          hintTimerRef.current = null;
          if (!isDoneRef.current && !isDrawingRef.current) {
            setHintPoint(nextHintPoint);
          }
        }, HINT_IDLE_DELAY_MS);
      }
    },
    [clearHintTimer, computeCoverage, onComplete, scheduleRender, syllable, wordItem]
  );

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
    // 유아가 획을 쓱 긋기만 해도 시원하게 채워지도록 넉넉한 크레파스 굵기 적용 (글자 밖은 마스크로 클리핑)
    const baseRadius = 28 + Math.min(1, Math.max(0.2, pressure)) * 10;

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
    clearHintTimer();
    setHintPoint(null);

    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    drawCrayonSegment(pt, pt, e.pressure || 0.6);
    scheduleRender();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current || pt;
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 3) {
      playCrayonScratch();
    }
    drawCrayonSegment(prev, pt, e.pressure || 0.6);
    lastPointRef.current = pt;
    scheduleRender();

    strokeCountRef.current += 1;
    if (strokeCountRef.current % 8 === 0) {
      evaluateProgress(false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    lastPointRef.current = null;
    evaluateProgress(true);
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

        {!isDone && hintPoint && (
          <div
            className="stroke-hint-pulse"
            style={{
              left: `${(hintPoint.x / CANVAS_SIZE) * 100}%`,
              top: `${(hintPoint.y / CANVAS_SIZE) * 100}%`,
            }}
            aria-hidden="true"
          >
            <Sparkles size={20} />
          </div>
        )}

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

        {isDone && (
          <div className="completion-banner" role="status" aria-live="polite">
            <button
              type="button"
              className="completion-word-btn"
              onClick={() => {
                playPop(620);
                const speech = wordItem
                  ? `${syllable}! ${wordItem.word}!`
                  : `${syllable}! 잘했어!`;
                speakKorean(speech, 0.84);
              }}
              aria-label={
                wordItem
                  ? `${wordItem.word} 소리 다시 듣기`
                  : `${syllable} 칭찬 소리 다시 듣기`
              }
            >
              <span className="completion-emoji" aria-hidden="true">
                {wordItem ? wordItem.emoji : '🌟'}
              </span>
              <span className="completion-word-text">
                {wordItem ? (
                  <>
                    <strong className="completion-word-lead">{wordItem.word.slice(0, 1)}</strong>
                    {wordItem.word.slice(1)}
                  </>
                ) : (
                  <>
                    <strong className="completion-word-lead">{syllable}</strong> 잘했어!
                  </>
                )}
              </span>
            </button>

            {onNextSyllable && (
              <button
                type="button"
                className="next-syllable-btn"
                onClick={() => {
                  playPop(700);
                  onNextSyllable();
                }}
                aria-label="다음 글자"
              >
                <span>다음 글자</span>
                <ArrowRight size={18} />
              </button>
            )}
          </div>
        )}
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
