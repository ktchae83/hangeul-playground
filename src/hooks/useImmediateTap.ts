import { useCallback, useRef } from 'react';
import type React from 'react';

/**
 * 유아의 짧은 터치/미세 드래그에도 즉시 반응하도록 pointerdown에서 우선 실행하고,
 * 키보드·스크린리더 접근성을 위해 500ms 내 중복 실행을 막는 click 폴백을 제공한다.
 */
export function useImmediateTap() {
  const lastPointerDownRef = useRef(0);

  const runPointerTap = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, handler: () => void) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      lastPointerDownRef.current = Date.now();
      handler();
    },
    []
  );

  const runClickFallback = useCallback((handler: () => void) => {
    if (Date.now() - lastPointerDownRef.current < 500) return;
    handler();
  }, []);

  return { runPointerTap, runClickFallback };
}
