import { useEffect, useId, useRef } from "react";
import type { PointerEvent, ReactNode } from "react";

/** Phones show `sheet` dialogs as bottom sheets (see settlements.css). */
const SHEET_MEDIA = "(max-width: 43.75em)";
/** Drag distance (px) or release speed (px/ms) that dismisses a sheet. */
const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 0.5;

export function ConfirmDialog({
  title,
  className,
  busy = false,
  sheet = false,
  onDismiss,
  children,
}: {
  title: string;
  className?: string;
  busy?: boolean;
  /** Bottom sheet on phones: a grab handle that can be dragged down to dismiss. */
  sheet?: boolean;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{
    id: number;
    y: number;
    t: number;
    dy: number;
    v: number;
  } | null>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    element.showModal();
    return () => {
      if (element.open) element.close();
      const target = previous?.isConnected
        ? previous
        : document.getElementById("main");
      target?.focus({ preventScroll: true });
    };
  }, []);

  function startDrag(event: PointerEvent<HTMLElement>) {
    if (busy || !event.isPrimary || event.button !== 0) return;
    if (!window.matchMedia(SHEET_MEDIA).matches) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      y: event.clientY,
      t: event.timeStamp,
      dy: 0,
      v: 0,
    };
    dialog.current!.style.transition = "none";
  }
  function moveDrag(event: PointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const dy = Math.max(0, event.clientY - state.y);
    const dt = event.timeStamp - state.t;
    if (dt > 0) state.v = (dy - state.dy) / dt;
    state.dy = dy;
    state.t = event.timeStamp;
    dialog.current!.style.transform = dy ? `translateY(${dy}px)` : "";
  }
  function endDrag(event: PointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    const element = dialog.current!;
    element.style.transition = "";
    element.style.transform = "";
    const dismiss =
      event.type === "pointerup" &&
      (state.dy > DISMISS_DISTANCE ||
        (state.dy > 24 && state.v > DISMISS_VELOCITY));
    if (dismiss && !busy) onDismiss();
  }
  const dragHandlers = sheet
    ? {
        onPointerDown: startDrag,
        onPointerMove: moveDrag,
        onPointerUp: endDrag,
        onPointerCancel: endDrag,
      }
    : {};

  return (
    <dialog
      ref={dialog}
      className={className ? `confirm-dialog ${className}` : "confirm-dialog"}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      {sheet ? (
        <div
          className="sheet-drag-zone"
          data-testid="sheet-drag-zone"
          {...dragHandlers}
        >
          <span className="sheet-grabber" aria-hidden="true" />
          <h2 id={titleId}>{title}</h2>
        </div>
      ) : (
        <h2 id={titleId}>{title}</h2>
      )}
      <div className="confirm-dialog-body">{children}</div>
    </dialog>
  );
}
