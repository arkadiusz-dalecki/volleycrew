import { useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

export function MatchNavigation({
  labels,
  current,
  panelPrefix,
  canAdd,
  adding,
  onSelect,
  onAdd,
}: {
  labels: string[];
  current: number;
  panelPrefix: string;
  canAdd: boolean;
  adding: boolean;
  onSelect: (number: number) => void;
  onAdd: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = track.current;
    const selected = strip?.querySelector("[aria-current='true']");
    if (!strip || !selected) return;
    const viewport = strip.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    if (item.left < viewport.left)
      strip.scrollBy({ left: item.left - viewport.left });
    if (item.right > viewport.right)
      strip.scrollBy({ left: item.right - viewport.right });
  }, [current, labels.length]);

  return (
    <nav
      className="room-match-navigation"
      aria-label="Nawigacja między meczami"
    >
      <div className="room-match-controls">
        <button
          className="button"
          type="button"
          aria-label="Poprzedni mecz"
          disabled={current === 1}
          onClick={() => onSelect(current - 1)}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <span className="room-match-position" role="status">
          Mecz {current} z {labels.length}
        </span>
        <button
          className="button"
          type="button"
          aria-label="Następny mecz"
          disabled={current === labels.length}
          onClick={() => onSelect(current + 1)}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        {canAdd && (
          <button
            type="button"
            className="button primary room-add-match"
            disabled={adding}
            onClick={onAdd}
          >
            <Plus size={17} aria-hidden="true" /> Dodaj mecz
          </button>
        )}
      </div>
      <div ref={track} className="room-match-segments">
        {labels.map((label, index) => {
          const number = index + 1;
          return (
            <button
              id={`${panelPrefix}-control-${number}`}
              key={number}
              type="button"
              className="room-match-segment"
              aria-current={current === number ? "true" : undefined}
              aria-controls={`${panelPrefix}-${number}`}
              onClick={() => onSelect(number)}
            >
              <strong>Mecz {number}</strong>
              <small>{label}</small>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
