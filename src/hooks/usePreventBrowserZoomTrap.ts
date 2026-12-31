import { useEffect } from 'react';

const BROWSER_ZOOM_EPSILON = 1.01;

/**
 * 모바일/태블릿 브라우저의 페이지 전체 핀치·더블탭·Ctrl+휠 확대를 차단하되,
 * 예기치 않게 브라우저 뷰포트가 확대된 경우(visualViewport.scale > 1.01)에는
 * 축소 제스처만 열어 100% 복귀(Escape Hatch)를 보장한다.
 */
export function usePreventBrowserZoomTrap(): void {
  useEffect(() => {
    let lastTouchPinchDist: number | null = null;

    const getBrowserZoomScale = (): number => window.visualViewport?.scale ?? 1;
    const isBrowserZoomedIn = (): boolean => getBrowserZoomScale() > BROWSER_ZOOM_EPSILON;

    const syncBrowserZoomEscapeState = () => {
      if (isBrowserZoomedIn()) {
        document.documentElement.dataset.browserZoomed = 'true';
      } else {
        delete document.documentElement.dataset.browserZoomed;
      }
    };

    const getTwoFingerDistance = (touches: TouchList): number => {
      const dx = touches[1].clientX - touches[0].clientX;
      const dy = touches[1].clientY - touches[0].clientY;
      return Math.hypot(dx, dy);
    };

    const handleGestureStart = (e: Event) => {
      syncBrowserZoomEscapeState();
      if (!isBrowserZoomedIn() && e.cancelable) {
        e.preventDefault();
      }
    };

    const handleGestureChange = (e: Event) => {
      syncBrowserZoomEscapeState();
      if (isBrowserZoomedIn()) {
        const gestureScale = (e as Event & { scale?: number }).scale;
        if (typeof gestureScale === 'number' && gestureScale <= 1) {
          return;
        }
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const handleGestureEnd = (e: Event) => {
      syncBrowserZoomEscapeState();
      if (!isBrowserZoomedIn() && e.cancelable) {
        e.preventDefault();
      }
    };

    const handleMultiTouchStart = (e: TouchEvent) => {
      syncBrowserZoomEscapeState();
      if (e.touches.length < 2) {
        lastTouchPinchDist = null;
        return;
      }
      lastTouchPinchDist = getTwoFingerDistance(e.touches);
      if (!isBrowserZoomedIn() && e.cancelable) {
        e.preventDefault();
      }
    };

    const preventMultiTouchZoom = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        lastTouchPinchDist = null;
        return;
      }
      syncBrowserZoomEscapeState();
      const currentDist = getTwoFingerDistance(e.touches);
      const prevDist = lastTouchPinchDist;
      lastTouchPinchDist = currentDist;

      if (isBrowserZoomedIn()) {
        if (prevDist !== null && currentDist <= prevDist + 0.5) {
          return;
        }
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const resetTouchPinchTracking = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        lastTouchPinchDist = null;
      }
      syncBrowserZoomEscapeState();
    };

    const preventCtrlWheelZoom = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      syncBrowserZoomEscapeState();
      if (isBrowserZoomedIn() && e.deltaY > 0) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const preventDoubleClickZoom = (e: MouseEvent) => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    syncBrowserZoomEscapeState();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncBrowserZoomEscapeState);
    vv?.addEventListener('scroll', syncBrowserZoomEscapeState);
    window.addEventListener('resize', syncBrowserZoomEscapeState);

    document.addEventListener('gesturestart', handleGestureStart, { passive: false });
    document.addEventListener('gesturechange', handleGestureChange, { passive: false });
    document.addEventListener('gestureend', handleGestureEnd, { passive: false });
    document.addEventListener('touchstart', handleMultiTouchStart, { passive: false });
    document.addEventListener('touchmove', preventMultiTouchZoom, { passive: false });
    document.addEventListener('touchend', resetTouchPinchTracking, { passive: true });
    document.addEventListener('touchcancel', resetTouchPinchTracking, { passive: true });
    document.addEventListener('dblclick', preventDoubleClickZoom, { passive: false });
    window.addEventListener('wheel', preventCtrlWheelZoom, { passive: false });

    return () => {
      vv?.removeEventListener('resize', syncBrowserZoomEscapeState);
      vv?.removeEventListener('scroll', syncBrowserZoomEscapeState);
      window.removeEventListener('resize', syncBrowserZoomEscapeState);
      document.removeEventListener('gesturestart', handleGestureStart);
      document.removeEventListener('gesturechange', handleGestureChange);
      document.removeEventListener('gestureend', handleGestureEnd);
      document.removeEventListener('touchstart', handleMultiTouchStart);
      document.removeEventListener('touchmove', preventMultiTouchZoom);
      document.removeEventListener('touchend', resetTouchPinchTracking);
      document.removeEventListener('touchcancel', resetTouchPinchTracking);
      document.removeEventListener('dblclick', preventDoubleClickZoom);
      window.removeEventListener('wheel', preventCtrlWheelZoom);
      delete document.documentElement.dataset.browserZoomed;
    };
  }, []);
}
