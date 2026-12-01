import { useRef, type PointerEvent, type ReactNode } from "react";

const controls =
  "a, button, input, select, textarea, label, summary, form, [role='button'], [contenteditable='true']";

export function MatchPanel({
  id,
  number,
  selected,
  onSwipe,
  children,
}: {
  id: string;
  number: number;
  selected: boolean;
  onSwipe: (step: -1 | 1) => void;
  children: ReactNode;
}) {
  const drag = useRef<{ pointer: number; x: number; y: number } | null>(null);

  function start(event: PointerEvent<HTMLElement>) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      (event.target instanceof Element && event.target.closest(controls))
    )
      return;
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    if (event.pointerType === "mouse") event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finish(event: PointerEvent<HTMLElement>) {
    const origin = drag.current;
    if (!origin || origin.pointer !== event.pointerId) return;
    drag.current = null;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (Math.abs(dx) >= 55 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      onSwipe(dx < 0 ? 1 : -1);
    }
  }

  return (
    <article
      id={id}
      className="room-match"
      aria-labelledby={`${id}-title`}
      hidden={!selected}
      onPointerDown={start}
      onPointerUp={finish}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointer === event.pointerId) drag.current = null;
      }}
    >
      <header className="room-match-heading">
        <h4 id={`${id}-title`}>Mecz {number}</h4>
      </header>
      <div className="room-disclosure-content">{children}</div>
    </article>
  );
}
