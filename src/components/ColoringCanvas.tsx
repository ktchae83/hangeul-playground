import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Eraser, Volume2, RotateCcw, CheckCircle2 } from 'lucide-react';
import type { BrushColor, ConsonantItem, VowelItem } from '../data/hangeul';
import { playCelebration, playSparkle, speakKorean } from '../utils/sound';

export type ColoringMode = 'two-step' | 'free';
type StepPhase = 'consonant' | 'vowel' | 'done';
type MaskKey = 'full' | 'consonant' | 'vowel';

interface ColoringCanvasProps {
  consonant: ConsonantItem;
  vowel: VowelItem;
  syllable: string;
  mode: ColoringMode;
  activeBrush: BrushColor;
  onStepComplete?: (syllable: string) => void;
}

const CANVAS_SIZE = 440;
const FONT_STACK = "'Jua', 'Noto Sans KR', sans-serif";
const GLYPH_FONT = `900 ${Math.round(CANVAS_SIZE * 0.72)}px ${FONT_STACK}`;
// 레티나/고해상도 화면 선명도 확보 (메모리·성능을 위해 최대 2배)
const MAX_PIXEL_RATIO = 2;

function getPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  return Math.max(1, Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1));
}

export const ColoringCanvas: React.FC<ColoringCanvasProps> = ({
  consonant,
  vowel,
  syllable,
  mode,
  activeBrush,
  onStepComplete,
}) => {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tempCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const consonantMaskRef = useRef<HTMLCanvasElement | null>(null);
  const vowelMaskRef = useRef<HTMLCanvasElement | null>(null);
  const maskDataRef = useRef<Record<MaskKey, Uint8ClampedArray | null>>({
    full: null,
    consonant: null,
    vowel: null,
  });

  const [pixelRatio] = useState(getPixelRatio);
  const [phase, setPhase] = useState<StepPhase>('consonant');
  const [progress, setProgress] = useState<number>(0);
  const [clearVersion, setClearVersion] = useState<number>(0);

  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const rainbowHueRef = useRef(0);
  const strokeCountRef = useRef(0);
  const phaseRef = useRef<StepPhase>('consonant');
  const modeRef = useRef<ColoringMode>(mode);
  const renderRafRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const buildMasks = useCallback(() => {
    const size = CANVAS_SIZE;
    const ensureCanvas = (ref: React.MutableRefObject<HTMLCanvasElement | null>) => {
      if (!ref.current) {
        ref.current = document.createElement('canvas');
      }
      ref.current.width = size;
      ref.current.height = size;
      return ref.current;
    };

    const fullMask = ensureCanvas(maskCanvasRef);
    const fullCtx = fullMask.getContext('2d');
    if (!fullCtx) return;

    fullCtx.clearRect(0, 0, size, size);
    fullCtx.fillStyle = '#000000';
    fullCtx.font = GLYPH_FONT;
    fullCtx.textAlign = 'center';
    fullCtx.textBaseline = 'middle';
    fullCtx.fillText(syllable, size / 2, size / 2 + size * 0.03);

    // 자음/모음 영역 분리 마스크 생성
    const cMask = ensureCanvas(consonantMaskRef);
    const vMask = ensureCanvas(vowelMaskRef);
    const cCtx = cMask.getContext('2d');
    const vCtx = vMask.getContext('2d');
    if (!cCtx || !vCtx) return;

    cCtx.clearRect(0, 0, size, size);
    vCtx.clearRect(0, 0, size, size);

    cCtx.drawImage(fullMask, 0, 0);
    vCtx.drawImage(fullMask, 0, 0);

    cCtx.globalCompositeOperation = 'destination-in';
    vCtx.globalCompositeOperation = 'destination-in';

    if (vowel.placement === 'right') {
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

    cCtx.globalCompositeOperation = 'source-over';
    vCtx.globalCompositeOperation = 'source-over';

    // 진행률 계산용 마스크 픽셀은 글자가 바뀔 때 한 번만 읽어 캐시 (저사양 기기 부담 감소)
    const readPixels = (ctx: CanvasRenderingContext2D) => {
      try {
        return ctx.getImageData(0, 0, size, size).data;
      } catch {
        return null;
      }
    };
    maskDataRef.current = {
      full: readPixels(fullCtx),
      consonant: readPixels(cCtx),
      vowel: readPixels(vCtx),
    };
  }, [syllable, vowel.placement]);

  const renderDisplay = useCallback(() => {
    const display = displayCanvasRef.current;
    const paint = paintCanvasRef.current;
    const fullMask = maskCanvasRef.current;
    const cMask = consonantMaskRef.current;
    const vMask = vowelMaskRef.current;
    if (!display || !paint || !fullMask) return;

    const ctx = display.getContext('2d');
    if (!ctx) return;
    const size = CANVAS_SIZE;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, size, size);

    // 1. 글자 바탕 (부드러운 도화지 회색)
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.drawImage(fullMask, 0, 0, size, size);
    ctx.restore();

    // 2. 2단계 모드일 때 현재 칠할 영역 하이라이트 틴트
    if (modeRef.current === 'two-step' && phaseRef.current !== 'done') {
      const targetMask = phaseRef.current === 'consonant' ? cMask : vMask;
      if (targetMask) {
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.drawImage(targetMask, 0, 0, size, size);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = phaseRef.current === 'consonant' ? '#3B82F6' : '#F97316';
        ctx.fillRect(0, 0, size, size);
        ctx.restore();
      }
    }

    // 3. 아이가 칠한 크레파스 레이어
    ctx.drawImage(paint, 0, 0, size, size);

    // 4. 글자 외곽선 가이드
    ctx.save();
    ctx.font = GLYPH_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle =
      phaseRef.current === 'done'
        ? '#22C55E'
        : modeRef.current === 'two-step'
        ? phaseRef.current === 'consonant'
          ? '#60A5FA'
          : '#FB923C'
        : '#CBD5E1';
    ctx.strokeText(syllable, size / 2, size / 2 + size * 0.03);
    ctx.restore();
  }, [syllable, pixelRatio]);

  // 고주사율(120Hz) 화면·애플펜슬(240Hz)에서도 프레임당 한 번만 그리도록 묶음 처리
  const scheduleRender = useCallback(() => {
    if (renderRafRef.current !== null) return;
    renderRafRef.current = window.requestAnimationFrame(() => {
      renderRafRef.current = null;
      renderDisplay();
    });
  }, [renderDisplay]);

  useEffect(() => {
    return () => {
      if (renderRafRef.current !== null) {
        window.cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
    };
  }, []);

  // 글자 또는 모드 변경 시 캔버스 초기화
  useEffect(() => {
    let paint = paintCanvasRef.current;
    if (!paint) {
      paint = document.createElement('canvas');
      // 진행률 계산 시 getImageData를 자주 호출하므로 최초 getContext에서 플래그 지정
      paint.getContext('2d', { willReadFrequently: true });
      paintCanvasRef.current = paint;
    }
    paint.width = CANVAS_SIZE;
    paint.height = CANVAS_SIZE;
    const pCtx = paint.getContext('2d');
    pCtx?.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    buildMasks();
    setPhase('consonant');
    phaseRef.current = 'consonant';
    setProgress(0);
    renderDisplay();
  }, [syllable, mode, clearVersion, buildMasks, renderDisplay]);

  // 웹폰트(Jua) 로딩이 늦는 모바일 환경: 폰트 로드 후 마스크/외곽선을 다시 그려 모양 불일치 방지
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return;
    let cancelled = false;
    document.fonts
      .load(GLYPH_FONT, syllable)
      .then(() => {
        if (cancelled) return;
        buildMasks();
        renderDisplay();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [syllable, buildMasks, renderDisplay]);

  const computeCoverage = useCallback((key: MaskKey): number => {
    const paint = paintCanvasRef.current;
    const mData = maskDataRef.current[key];
    if (!paint || !mData) return 0;

    const pCtx = paint.getContext('2d', { willReadFrequently: true });
    if (!pCtx) return 0;

    const step = 4; // 빠른 샘플링 (4px 간격)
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

  const triggerConfetti = () => {
    confetti({
      particleCount: 70,
      spread: 75,
      origin: { y: 0.6 },
      disableForReducedMotion: true,
    });
  };

  const evaluateProgress = useCallback(() => {
    if (phaseRef.current === 'done') return;

    if (modeRef.current === 'free') {
      const pct = computeCoverage('full');
      setProgress(pct);
      if (pct >= 75) {
        setPhase('done');
        phaseRef.current = 'done';
        playCelebration();
        triggerConfetti();
        speakKorean(syllable, 0.85);
        onStepComplete?.(syllable);
        scheduleRender();
      }
      return;
    }

    // 2단계 모드
    if (phaseRef.current === 'consonant') {
      const pct = computeCoverage('consonant');
      setProgress(Math.round(pct * 0.5));
      if (pct >= 68) {
        setPhase('vowel');
        phaseRef.current = 'vowel';
        setProgress(50);
        playSparkle();
        speakKorean(consonant.phonetic, 0.85);
        scheduleRender();
      }
    } else if (phaseRef.current === 'vowel') {
      const pct = computeCoverage('vowel');
      setProgress(50 + Math.round(pct * 0.5));
      if (pct >= 68) {
        setPhase('done');
        phaseRef.current = 'done';
        setProgress(100);
        playCelebration();
        triggerConfetti();
        speakKorean(syllable, 0.82);
        onStepComplete?.(syllable);
        scheduleRender();
      }
    }
  }, [computeCoverage, consonant.phonetic, onStepComplete, scheduleRender, syllable]);

  const drawCrayonSegment = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    pressure: number
  ) => {
    const paint = paintCanvasRef.current;
    if (!paint) return;
    const pCtx = paint.getContext('2d');
    if (!pCtx) return;

    const activeMask =
      modeRef.current === 'free' || phaseRef.current === 'done'
        ? maskCanvasRef.current
        : phaseRef.current === 'consonant'
        ? consonantMaskRef.current
        : vowelMaskRef.current;

    if (!activeMask) return;

    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 4));
    const baseRadius = 18 + Math.min(1, Math.max(0.2, pressure)) * 12;

    // 이번 선분이 닿는 영역만 처리 (전체 캔버스 합성 대비 저사양 안드로이드에서 훨씬 가벼움)
    const pad = baseRadius + 4;
    const minX = Math.max(0, Math.floor(Math.min(from.x, to.x) - pad));
    const minY = Math.max(0, Math.floor(Math.min(from.y, to.y) - pad));
    const maxX = Math.min(CANVAS_SIZE, Math.ceil(Math.max(from.x, to.x) + pad));
    const maxY = Math.min(CANVAS_SIZE, Math.ceil(Math.max(from.y, to.y) + pad));
    const w = maxX - minX;
    const h = maxY - minY;
    if (w <= 0 || h <= 0) return;

    let temp = tempCanvasRef.current;
    if (!temp) {
      temp = document.createElement('canvas');
      temp.width = CANVAS_SIZE;
      temp.height = CANVAS_SIZE;
      tempCanvasRef.current = temp;
    }
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;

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
      // 크레파스 질감을 위한 부드러운 원 + 미세 입자
      tCtx.globalAlpha = 0.85;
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

    // 현재 허용된 마스크 영역으로만 클리핑
    tCtx.globalCompositeOperation = 'destination-in';
    tCtx.globalAlpha = 1;
    tCtx.drawImage(activeMask, minX, minY, w, h, minX, minY, w, h);
    tCtx.restore();

    pCtx.drawImage(temp, minX, minY, w, h, minX, minY, w, h);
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
    // 팜 리젝션: 애플펜슬로 그리는 중 손바닥(touch) 입력 무시
    if (isDrawingRef.current && activePointerTypeRef.current === 'pen' && e.pointerType !== 'pen') {
      return;
    }
    // 마우스는 왼쪽 버튼만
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

  const handleClear = () => {
    setClearVersion((v) => v + 1);
  };

  const stepLabel =
    phase === 'done'
      ? `짜잔! "${syllable}" 완성!`
      : mode === 'free'
      ? `자유롭게 "${syllable}"을 색칠해 보세요!`
      : phase === 'consonant'
      ? `1단계: 파란 자음 '${consonant.char}' (${consonant.phonetic}) 색칠하기`
      : `2단계: 주황 모음 '${vowel.char}' (${vowel.phonetic}) 색칠하기`;

  return (
    <div className="coloring-panel">
      <div className="canvas-header">
        <div className={`step-banner phase-${phase}`}>
          {phase === 'done' && <CheckCircle2 size={22} />}
          <span>{stepLabel}</span>
        </div>

        <div className="canvas-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => speakKorean(syllable, 0.85)}
            title="소리 듣기"
          >
            <Volume2 size={22} />
            <span>소리</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={handleClear}
            title="다시 칠하기"
          >
            {phase === 'done' ? <RotateCcw size={22} /> : <Eraser size={22} />}
            <span>{phase === 'done' ? '다시' : '지우기'}</span>
          </button>
        </div>
      </div>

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
      </div>

      <div className="progress-track" aria-label="색칠 진행률">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
};
