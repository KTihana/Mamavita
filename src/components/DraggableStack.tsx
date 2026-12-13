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

const HOLD_MS = 320;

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
  const activeIdRef = useRef<string | null>(null);
  const orderRef = useRef<string[]>(normalizedOrder);
  orderRef.current = normalizedOrder;
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressClick = useRef(false);

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  useEffect(() => {
    if (!draggingId) return;

    const handleMove = (e: PointerEvent) => {
      e.preventDefault();
      const dy = e.clientY - startY.current;
      setDragOffsetY(dy);

      const currOrder = orderRef.current;
      const idx = currOrder.indexOf(draggingId);
      if (idx === -1) return;

      // Check swap with previous item
      if (idx > 0) {
        const prevEl = itemRefs.current[currOrder[idx - 1]];
        if (prevEl) {
          const rect = prevEl.getBoundingClientRect();
          if (e.clientY < rect.top + rect.height * 0.55) {
            const next = [...currOrder];
            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
            startY.current = e.clientY;
            setDragOffsetY(0);
            onReorder(next);
            navigator.vibrate?.(10);
            return;
          }
        }
      }

      // Check swap with next item
      if (idx < currOrder.length - 1) {
        const nextEl = itemRefs.current[currOrder[idx + 1]];
        if (nextEl) {
          const rect = nextEl.getBoundingClientRect();
          if (e.clientY > rect.top + rect.height * 0.45) {
            const next = [...currOrder];
            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
            startY.current = e.clientY;
            setDragOffsetY(0);
            onReorder(next);
            navigator.vibrate?.(10);
          }
        }
      }
    };

    const handleEnd = () => {
      setDraggingId(null);
      setDragOffsetY(0);
      activeIdRef.current = null;
      setTimeout(() => {
        suppressClick.current = false;
      }, 80);
    };

    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };
  }, [draggingId, onReorder]);

  const onPointerDownCard = (id: string, e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
    startX.current = e.clientX;
    startY.current = e.clientY;
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      activeIdRef.current = id;
      suppressClick.current = true;
      setDraggingId(id);
      setDragOffsetY(0);
      navigator.vibrate?.(20);
    }, HOLD_MS);
  };

  const onPointerMovePreDrag = (e: React.PointerEvent) => {
    if (draggingId) return;
    if (
      Math.abs(e.clientY - startY.current) > 8 ||
      Math.abs(e.clientX - startX.current) > 8
    ) {
      clearHold();
    }
  };

  const onPointerUpPreDrag = () => {
    clearHold();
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
            onPointerDown={(e) => onPointerDownCard(id, e)}
            onPointerMove={onPointerMovePreDrag}
            onPointerUp={onPointerUpPreDrag}
            onPointerCancel={onPointerUpPreDrag}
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
                ? 'relative z-20 ring-2 ring-[#3f8a2a]/60 shadow-[0_20px_44px_rgba(20,40,28,0.22)] cursor-grabbing'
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
