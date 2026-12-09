import React, { useCallback, useEffect, useRef, useState } from 'react';

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';
export type GestureAxisMode = 'both' | 'horizontal-only';

export interface UseDiscoveryGesturesOptions {
  disabled?: boolean;
  axisMode?: GestureAxisMode;
  minDistance?: number;
  axisRatio?: number;
  cooldownMs?: number;
  onSwipeUp: () => void;
  onSwipeDown: () => void;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, label, [role="button"], [role="slider"], [data-no-gesture="true"]';

export function useDiscoveryGestures({
  disabled = false,
  axisMode = 'both',
  minDistance = 54,
  axisRatio = 1.25,
  cooldownMs = 280,
  onSwipeUp,
  onSwipeDown,
  onSwipeLeft,
  onSwipeRight,
}: UseDiscoveryGesturesOptions) {
  const startPointRef = useRef<{
    id: number;
    x: number;
    y: number;
    lockedAxis: 'horizontal' | 'vertical' | null;
  } | null>(null);
  const lastTriggerRef = useRef<number>(0);
  const lastWheelRef = useRef<number>(0);
  const transitionTimerRef = useRef<number | null>(null);

  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [activeTransition, setActiveTransition] = useState<SwipeDirection | null>(
    null
  );

  const callbacksRef = useRef({
    onSwipeUp,
    onSwipeDown,
    onSwipeLeft,
    onSwipeRight,
  });
  callbacksRef.current = {
    onSwipeUp,
    onSwipeDown,
    onSwipeLeft,
    onSwipeRight,
  };

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const triggerDirection = useCallback(
    (dir: SwipeDirection) => {
      const now = Date.now();
      if (now - lastTriggerRef.current < cooldownMs) return;
      lastTriggerRef.current = now;

      setActiveTransition(dir);
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        setActiveTransition(null);
      }, cooldownMs);

      if (dir === 'up') callbacksRef.current.onSwipeUp();
      else if (dir === 'down') callbacksRef.current.onSwipeDown();
      else if (dir === 'left') callbacksRef.current.onSwipeLeft();
      else callbacksRef.current.onSwipeRight();
    },
    [cooldownMs]
  );

  // Soporte de teclado accesible para las cuatro direcciones
  useEffect(() => {
    if (disabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        triggerDirection('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        triggerDirection('down');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerDirection('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerDirection('right');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, triggerDirection]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      startPointRef.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lockedAxis: null,
      };
      setDragOffset({ x: 0, y: 0 });
    },
    [disabled]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const point = startPointRef.current;
      if (disabled || !point) return;
      if (e.pointerId !== point.id) return;

      const dx = e.clientX - point.x;
      const dy = e.clientY - point.y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (!point.lockedAxis && (absX > 10 || absY > 10)) {
        if (absX > absY * axisRatio) {
          point.lockedAxis = 'horizontal';
        } else if (absY > absX * axisRatio) {
          point.lockedAxis = 'vertical';
        }
      }

      if (axisMode === 'horizontal-only') {
        // Dejar libre el eje vertical para CSS Scroll Snap; retroalimentar únicamente el eje horizontal
        if (point.lockedAxis === 'horizontal') {
          setDragOffset({
            x: Math.max(-36, Math.min(36, dx * 0.28)),
            y: 0,
          });
        }
        return;
      }

      setDragOffset({
        x: Math.max(-32, Math.min(32, dx * 0.24)),
        y: Math.max(-32, Math.min(32, dy * 0.24)),
      });
    },
    [disabled, axisMode, axisRatio]
  );

  const resetPointer = useCallback(() => {
    startPointRef.current = null;
    setDragOffset({ x: 0, y: 0 });
  }, []);

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const point = startPointRef.current;
      if (disabled || !point) {
        resetPointer();
        return;
      }
      if (e.pointerId !== point.id) return;

      const dx = e.clientX - point.x;
      const dy = e.clientY - point.y;
      resetPointer();

      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX < minDistance && absY < minDistance) {
        return;
      }

      if (absX >= absY * axisRatio && absX >= minDistance) {
        triggerDirection(dx < 0 ? 'left' : 'right');
        return;
      }

      if (axisMode === 'both' && absY >= absX * axisRatio && absY >= minDistance) {
        triggerDirection(dy < 0 ? 'up' : 'down');
      }
    },
    [disabled, axisMode, minDistance, axisRatio, resetPointer, triggerDirection]
  );

  const onPointerCancel = useCallback(() => {
    resetPointer();
  }, [resetPointer]);

  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      if (disabled) return;
      const now = Date.now();
      if (now - lastWheelRef.current < 520) return;

      if (
        axisMode === 'both' &&
        Math.abs(e.deltaY) >= 34 &&
        Math.abs(e.deltaY) > Math.abs(e.deltaX)
      ) {
        lastWheelRef.current = now;
        triggerDirection(e.deltaY > 0 ? 'up' : 'down');
      } else if (
        Math.abs(e.deltaX) >= 44 &&
        Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.25
      ) {
        lastWheelRef.current = now;
        triggerDirection(e.deltaX > 0 ? 'left' : 'right');
      }
    },
    [disabled, axisMode, triggerDirection]
  );

  return {
    gestureHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onWheel,
    },
    dragOffset,
    activeTransition,
    triggerDirection,
  };
}
