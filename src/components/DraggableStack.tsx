import React, { useEffect, useRef, useState } from 'react';

export interface DraggableItem {
  id: string;
  content: React.ReactNode;
}

interface DraggableStackProps {
  items: DraggableItem[];
  order: string[];
  onReorder: (newOrder: string[]) => void;
}

const HOLD_MS = 300;

export const DraggableStack: React.FC<DraggableStackProps> = ({ items, order, onReorder }) => {
  // Normalize order so new/removed items are always handled safely
  const itemMap = new Map(items.map((it) => [it.id, it]));
  const normalizedOrder = [
    ...order.filter((id) => itemMap.has(id)),
    ...items.map((it) => it.id).filter((id) => !order.includes(id)),
  ];

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const holdTimer = useRef<number | null>(null);
  const startY = useRef(0);
  const startX = useRef(0);
  const draggingIdRef = useRef<string | null>(null);
  const orderRef = useRef<string[]>(normalizedOrder);
  orderRef.current = normalizedOrder;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressClick = useRef(false);

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  const finishDrag = () => {
    clearHold();
    if (draggingIdRef.current !== null) {
      draggingIdRef.current = null;
      setDraggingId(null);
      setDragOffsetY(0);
      setTimeout(() => {
        suppressClick.current = false;
      }, 100);
    }
  };

  const handleDragClientY = (clientY: number) => {
    const activeId = draggingIdRef.current;
    if (!activeId) return;

    const dy = clientY - startY.current;
    setDragOffsetY(dy);

    const currOrder = orderRef.current;
    const idx = currOrder.indexOf(activeId);
    if (idx === -1) return;

    // Auto-scroll viewport gently near top/bottom edges while dragging
    if (clientY < 90) {
      window.scrollBy(0, -10);
    } else if (clientY > window.innerHeight - 110) {
      window.scrollBy(0, 10);
    }

    // Check swap with previous item
    if (idx > 0) {
      const prevEl = itemRefs.current[currOrder[idx - 1]];
      if (prevEl) {
        const rect = prevEl.getBoundingClientRect();
        if (clientY < rect.top + rect.height * 0.6) {
          const next = [...currOrder];
          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
          orderRef.current = next;
          startY.current = clientY;
          setDragOffsetY(0);
          onReorderRef.current(next);
          navigator.vibrate?.(12);
          return;
        }
      }
    }

    // Check swap with next item
    if (idx < currOrder.length - 1) {
      const nextEl = itemRefs.current[currOrder[idx + 1]];
      if (nextEl) {
        const rect = nextEl.getBoundingClientRect();
        if (clientY > rect.top + rect.height * 0.4) {
          const next = [...currOrder];
          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
          orderRef.current = next;
          startY.current = clientY;
          setDragOffsetY(0);
          onReorderRef.current(next);
          navigator.vibrate?.(12);
        }
      }
    }
  };

  // Global non-passive touch & mouse listeners so Android WebView never hijacks an active drag into a scroll
  useEffect(() => {
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      if (draggingIdRef.current) {
        e.preventDefault();
        handleDragClientY(t.clientY);
      } else if (holdTimer.current !== null) {
        if (Math.abs(t.clientY - startY.current) > 10 || Math.abs(t.clientX - startX.current) > 10) {
          clearHold();
        }
      }
    };

    const onTouchEnd = () => {
      finishDrag();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (draggingIdRef.current) {
        e.preventDefault();
        handleDragClientY(e.clientY);
      } else if (holdTimer.current !== null) {
        if (Math.abs(e.clientY - startY.current) > 8 || Math.abs(e.clientX - startX.current) > 8) {
          clearHold();
        }
      }
    };

    const onMouseUp = () => {
      finishDrag();
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      clearHold();
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const beginHold = (id: string, clientX: number, clientY: number, target: EventTarget | null) => {
    if ((target as HTMLElement | null)?.closest('input, textarea, select')) return;
    startX.current = clientX;
    startY.current = clientY;
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      draggingIdRef.current = id;
      suppressClick.current = true;
      setDraggingId(id);
      setDragOffsetY(0);
      navigator.vibrate?.(22);
    }, HOLD_MS);
  };

  return (
    <div className="space-y-3.5 select-none">
      {normalizedOrder.map((id) => {
        const item = itemMap.get(id);
        if (!item) return null;
        const isDragging = draggingId === id;
        return (
          <div
            key={id}
            ref={(el) => {
              itemRefs.current[id] = el;
            }}
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) beginHold(id, t.clientX, t.clientY, e.target);
            }}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              beginHold(id, e.clientX, e.clientY, e.target);
            }}
            onContextMenu={(e) => {
              if (draggingIdRef.current) e.preventDefault();
            }}
            onClickCapture={(e) => {
              if (suppressClick.current) {
                e.stopPropagation();
                e.preventDefault();
              }
            }}
            style={
              isDragging
                ? {
                    transform: `translateY(${dragOffsetY}px) scale(1.02)`,
                    touchAction: 'none',
                  }
                : undefined
            }
            className={`transition-shadow rounded-[32px] ${
              isDragging
                ? 'relative z-20 ring-2 ring-[#3f8a2a]/70 shadow-[0_20px_44px_rgba(20,40,28,0.25)] cursor-grabbing'
                : ''
            }`}
          >
            {item.content}
          </div>
        );
      })}
    </div>
  );
};
