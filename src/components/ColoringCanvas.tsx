import React, { useEffect, useRef, useState, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Eraser, Volume2, RotateCcw, CheckCircle2 } from 'lucide-react';
import type { BrushColor, ConsonantItem, VowelItem } from '../data/hangeul';
import { playCelebration, playSparkle, speakKorean } from '../utils/sound';

export type ColoringMode = 'two-step' | 'free';
type StepPhase = 'consonant' | 'vowel' | 'done';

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

  phaseRef.current = phase;
  modeRef.current = mode;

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
    fullCtx.font = `900 ${Math.round(size * 0.72)}px ${FONT_STACK}`;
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

    ctx.clearRect(0, 0, size, size);

    // 1. 글자 바탕 (부드러운 도화지 회색)
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.drawImage(fullMask, 0, 0);
    ctx.restore();

    // 2. 2단계 모드일 때 현재 칠할 영역 하이라이트 틴트
    if (modeRef.current === 'two-step' && phaseRef.current !== 'done') {
      const targetMask = phaseRef.current === 'consonant' ? cMask : vMask;
      if (targetMask) {
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.drawImage(targetMask, 0, 0);
        // 파랑(자음) / 주황(모음) 틴트
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = phaseRef.current === 'consonant' ? '#3B82F6' : '#F97316';
        ctx.fillRect(0, 0, size, size);
        ctx.restore();
      }
    }

    // 3. 아이가 칠한 크레파스 레이어
    ctx.drawImage(paint, 0, 0);

    // 4. 글자 외곽선 가이드 (깔끔한 점선/테두리)
    ctx.save();
    ctx.font = `900 ${Math.round(size * 0.72)}px ${FONT_STACK}`;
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
  }, [syllable]);

  // 글자 또는 모드 변경 시 캔버스 초기화
  useEffect(() => {
    const paint = paintCanvasRef.current || document.createElement('canvas');
    paintCanvasRef.current = paint;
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

  const computeCoverage = useCallback((targetMask: HTMLCanvasElement | null): number => {
    const paint = paintCanvasRef.current;
    if (!paint || !targetMask) return 0;

    const pCtx = paint.getContext('2d', { willReadFrequently: true });
    const mCtx = targetMask.getContext('2d', { willReadFrequently: true });
    if (!pCtx || !mCtx) return 0;

    const step = 4; // 빠른 샘플링 (4px 간격)
    const pData = pCtx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;
    const mData = mCtx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;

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
    });
  };

  const evaluateProgress = useCallback(() => {
    if (phaseRef.current === 'done') return;

    if (modeRef.current === 'free') {
      const pct = computeCoverage(maskCanvasRef.current);
      setProgress(pct);
      if (pct >= 75) {
        setPhase('done');
        phaseRef.current = 'done';
        playCelebration();
        triggerConfetti();
        speakKorean(syllable, 0.85);
        onStepComplete?.(syllable);
        renderDisplay();
      }
      return;
    }

    // 2단계 모드
    if (phaseRef.current === 'consonant') {
      const pct = computeCoverage(consonantMaskRef.current);
      setProgress(Math.round(pct * 0.5));
      if (pct >= 68) {
        setPhase('vowel');
        phaseRef.current = 'vowel';
        setProgress(50);
        playSparkle();
        speakKorean(consonant.phonetic, 0.85);
        renderDisplay();
      }
    } else if (phaseRef.current === 'vowel') {
      const pct = computeCoverage(vowelMaskRef.current);
      setProgress(50 + Math.round(pct * 0.5));
      if (pct >= 68) {
        setPhase('done');
        phaseRef.current = 'done';
        setProgress(100);
        playCelebration();
        triggerConfetti();
        speakKorean(syllable, 0.82);
        onStepComplete?.(syllable);
        renderDisplay();
      }
    }
  }, [computeCoverage, consonant.phonetic, onStepComplete, renderDisplay, syllable]);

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

    // 임시 캔버스 대신 오프스크린 스탬핑 후 마스크 클리핑
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 4));
    const baseRadius = 18 + Math.min(1, Math.max(0.2, pressure)) * 12;

    pCtx.save();
    // 현재 허용된 마스크 영역으로만 클리핑하기 위해 재사용 가능한 임시 캔버스 사용
    if (!tempCanvasRef.current) {
      tempCanvasRef.current = document.createElement('canvas');
    }
    const temp = tempCanvasRef.current;
    temp.width = CANVAS_SIZE;
    temp.height = CANVAS_SIZE;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;
    tCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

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

    tCtx.globalCompositeOperation = 'destination-in';
    tCtx.globalAlpha = 1;
    tCtx.drawImage(activeMask, 0, 0);

    pCtx.drawImage(temp, 0, 0);
    pCtx.restore();
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // 팜 리젝션: 애플펜슬이 닿았을 때 손바닥(touch) 무시
    if (isDrawingRef.current && activePointerTypeRef.current === 'pen' && e.pointerType !== 'pen') {
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;

    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    drawCrayonSegment(pt, pt, e.pressure || 0.6);
    renderDisplay();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current || pt;
    drawCrayonSegment(prev, pt, e.pressure || 0.6);
    lastPointRef.current = pt;
    renderDisplay();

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
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="drawing-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>

      <div className="progress-track" aria-label="색칠 진행률">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
};
