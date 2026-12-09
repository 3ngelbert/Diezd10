import React, { useCallback, useEffect, useRef, useState } from 'react';

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

export interface UseDiscoveryGesturesOptions {
  disabled?: boolean;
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
  minDistance = 60,
  axisRatio = 1.25,
  cooldownMs = 260,
  onSwipeUp,
  onSwipeDown,
  onSwipeLeft,
  onSwipeRight,
}: UseDiscoveryGesturesOptions) {
  const startPointRef = useRef<{
    id: number;
    x: number;
    y: number;
  } | null>(null);
  const lastTriggerRef = useRef<number>(0);
  const lastWheelRef = useRef<number>(0);
  const transitionTimerRef = useRef<number | null>(null);

  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeTransition, setActiveTransition] = useState<SwipeDirection | null>(null);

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
      };
      setDragOffset({ x: 0, y: 0 });
    },
    [disabled]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (disabled || !startPointRef.current) return;
      if (e.pointerId !== startPointRef.current.id) return;
      const dx = e.clientX - startPointRef.current.x;
      const dy = e.clientY - startPointRef.current.y;
      setDragOffset({
        x: Math.max(-28, Math.min(28, dx * 0.2)),
        y: Math.max(-28, Math.min(28, dy * 0.2)),
      });
    },
    [disabled]
  );

  const resetPointer = useCallback(() => {
    startPointRef.current = null;
    setDragOffset({ x: 0, y: 0 });
  }, []);

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (disabled || !startPointRef.current) {
        resetPointer();
        return;
      }
      if (e.pointerId !== startPointRef.current.id) return;

      const dx = e.clientX - startPointRef.current.x;
      const dy = e.clientY - startPointRef.current.y;
      resetPointer();

      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX < minDistance && absY < minDistance) {
        return;
      }

      if (absY >= absX * axisRatio && absY >= minDistance) {
        triggerDirection(dy < 0 ? 'up' : 'down');
      } else if (absX >= absY * axisRatio && absX >= minDistance) {
        triggerDirection(dx < 0 ? 'left' : 'right');
      }
    },
    [disabled, minDistance, axisRatio, resetPointer, triggerDirection]
  );

  const onPointerCancel = useCallback(() => {
    resetPointer();
  }, [resetPointer]);

  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      if (disabled) return;
      const now = Date.now();
      if (now - lastWheelRef.current < 560) return;

      if (Math.abs(e.deltaY) >= 34 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        lastWheelRef.current = now;
        triggerDirection(e.deltaY > 0 ? 'up' : 'down');
      } else if (Math.abs(e.deltaX) >= 44 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.25) {
        lastWheelRef.current = now;
        triggerDirection(e.deltaX > 0 ? 'left' : 'right');
      }
    },
    [disabled, triggerDirection]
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
