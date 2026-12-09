import { useEffect, useId, useRef } from "react";
import type { PointerEvent, ReactNode } from "react";

/** Distance (px) or speed (px/ms) of a downward drag that dismisses a sheet. */
const DISMISS_DISTANCE = 90;
const DISMISS_SPEED = 0.6;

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
  /** Bottom sheet on phones: the handle and title can be dragged down to dismiss. */
  sheet?: boolean;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; y: number; time: number } | null>(null);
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

  function dragStart(event: PointerEvent<HTMLDivElement>) {
    if (busy || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag.current = {
      id: event.pointerId,
      y: event.clientY,
      time: event.timeStamp,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dialog.current!.dataset.dragging = "true";
  }
  function dragMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - drag.current.y);
    dialog.current!.style.transform = `translateY(${distance}px)`;
  }
  function dragEnd(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const start = drag.current;
    if (start?.id !== event.pointerId) return;
    drag.current = null;
    const element = dialog.current!;
    delete element.dataset.dragging;
    element.style.transform = "";
    const distance = event.clientY - start.y;
    const speed = distance / Math.max(1, event.timeStamp - start.time);
    if (
      !cancelled &&
      !busy &&
      distance > 0 &&
      (distance > DISMISS_DISTANCE || speed > DISMISS_SPEED)
    )
      onDismiss();
  }

  const heading = <h2 id={titleId}>{title}</h2>;
  return (
    <dialog
      ref={dialog}
      className={["confirm-dialog", sheet && "is-sheet", className]
        .filter(Boolean)
        .join(" ")}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      {sheet ? (
        <div
          className="sheet-drag-area"
          onPointerDown={dragStart}
          onPointerMove={dragMove}
          onPointerUp={(event) => dragEnd(event)}
          onPointerCancel={(event) => dragEnd(event, true)}
        >
          <span className="sheet-handle" aria-hidden="true" />
          {heading}
        </div>
      ) : (
        heading
      )}
      <div className="confirm-dialog-body">{children}</div>
    </dialog>
  );
}
