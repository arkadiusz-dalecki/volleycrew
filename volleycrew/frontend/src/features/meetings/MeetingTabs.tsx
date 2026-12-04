import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type MeetingTab = {
  id: string;
  label: string;
  count?: number;
  content: ReactNode;
};

/**
 * Splits the long meeting page into short views. Every panel stays mounted,
 * so drafts (attendance, teams, results) survive switching between tabs.
 */
export function MeetingTabs({
  tabs,
  defaultTab,
}: {
  tabs: MeetingTab[];
  defaultTab?: string;
}) {
  const base = useId();
  const [selected, setSelected] = useState(
    tabs.some((tab) => tab.id === defaultTab) ? defaultTab! : tabs[0]?.id,
  );
  const active = tabs.some((tab) => tab.id === selected)
    ? selected
    : tabs[0]?.id;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (index + step + tabs.length) % tabs.length;
    setSelected(tabs[next].id);
    buttons.current[next]?.focus();
  }
  return (
    <div className="meeting-tabs">
      <div
        className="segmented meeting-tablist"
        role="tablist"
        aria-label="Widok spotkania"
        onKeyDown={onKey}
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${base}-${tab.id}-tab`}
            aria-controls={`${base}-${tab.id}`}
            aria-selected={tab.id === active}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => setSelected(tab.id)}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="tab-count">{tab.count}</span>
            )}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${base}-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${base}-${tab.id}-tab`}
          className="meeting-tabpanel"
          hidden={tab.id !== active}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
