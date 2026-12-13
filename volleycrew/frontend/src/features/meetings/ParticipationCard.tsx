import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  UserPlus,
  X,
} from "lucide-react";
import type { components } from "../../lib/api/schema";
import { dateLabel, hour } from "./dates";
import {
  freeSeats,
  participationLabel,
  resignationText,
  shortDate,
  useParticipation,
} from "./useParticipation";

type Meeting = components["schemas"]["MeetingDetail"];
export function ParticipationCard({ meeting }: { meeting: Meeting }) {
  const {
    own,
    state,
    busy,
    error,
    confirm,
    setConfirm,
    declare,
    respond,
    closed,
    allocated,
    deadline,
  } = useParticipation(meeting);
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const label = participationLabel(state) ?? "Grasz z nami?";
  // After a decision the docked card on phones shrinks to one status line;
  // states that still need an answer (offer, new term) always stay open.
  const settled =
    !!state &&
    !confirm &&
    !busy &&
    !error &&
    (state.declaration === "not-going" ||
      state.declaration === "withdrawn" ||
      (allocated &&
        !state.needs_reconfirmation &&
        state.offer?.state !== "pending"));
  const collapsed = settled && expandedFor !== label;
  return (
    <section
      className={`participation-card${settled ? " is-collapsible" : ""}${collapsed ? " is-collapsed" : ""}`}
      aria-label="Twój udział"
    >
      <div className="participation-title">
        <span className="empty-icon">
          {state?.allocation === "seat" ? (
            <Check />
          ) : state?.allocation === "reserved" ||
            state?.allocation === "waitlist" ? (
            <Clock3 />
          ) : (
            <UserPlus />
          )}
        </span>
        <div>
          <h3>{label}</h3>
          <p>
            {freeSeats(meeting.free_count)} z {meeting.capacity}
          </p>
        </div>
        {settled && (
          <button
            type="button"
            className="button small participation-toggle"
            aria-expanded={!collapsed}
            onClick={() => setExpandedFor(collapsed ? label : null)}
          >
            {collapsed ? (
              <ChevronUp size={18} aria-hidden="true" />
            ) : (
              <ChevronDown size={18} aria-hidden="true" />
            )}
            {collapsed ? "Opcje" : "Zwiń"}
          </button>
        )}
      </div>
      {own.isPending && meeting.persisted ? (
        <p role="status">Sprawdzamy Twój zapis…</p>
      ) : own.isError ? (
        <div role="alert">
          <p>Nie udało się odświeżyć Twojego zapisu.</p>
          <button className="button" onClick={() => void own.refetch()}>
            Ponów
          </button>
        </div>
      ) : closed ? (
        <p className="form-note">Deklaracje na to spotkanie są zamknięte.</p>
      ) : (
        <>
          {state?.offer?.state === "pending" ? (
            <>
              <p className="form-note">
                Potwierdź udział w aktualnym terminie:{" "}
                {dateLabel(meeting.starts_at, meeting.timezone)},{" "}
                {hour(meeting.starts_at, meeting.timezone)}. Dopiero wtedy
                trafisz do uczestników.
              </p>
              <div className="participation-actions">
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void respond("accept")}
                >
                  Przyjmuję miejsce
                </button>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void respond("decline")}
                >
                  Odrzucam propozycję
                </button>
              </div>
            </>
          ) : (
            <div className="participation-actions">
              {state?.needs_reconfirmation && (
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void declare("going")}
                >
                  Potwierdzam nowy termin
                </button>
              )}
              {!allocated && (
                <button
                  className="button declaration-going"
                  disabled={busy}
                  onClick={() => void declare("going")}
                >
                  Gram <Check size={17} aria-hidden="true" />
                </button>
              )}
              {state?.declaration !== "not-going" && (
                <button
                  className={
                    allocated ? "button" : "button declaration-not-going"
                  }
                  disabled={busy}
                  onClickCapture={(event) => event.currentTarget.focus()}
                  onClick={() =>
                    allocated ? setConfirm(true) : void declare("not-going")
                  }
                >
                  {allocated ? "Nie mogę jednak grać" : "Nie gram"}
                  {!allocated && <X size={17} aria-hidden="true" />}
                </button>
              )}
            </div>
          )}
          {state?.allocation === "reserved" &&
            state.offer?.state === "reserved" && (
              <p className="form-note">
                Organizator przekaże propozycję przez Messenger. Na razie nie
                jesteś potwierdzonym uczestnikiem.
              </p>
            )}
          {confirm && (
            <ConfirmDialog
              title="Potwierdzić rezygnację?"
              busy={busy}
              onDismiss={() => setConfirm(false)}
            >
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <p>{resignationText(state)}</p>
              <div className="participation-actions">
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => setConfirm(false)}
                >
                  Zostaję
                </button>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void declare("not-going")}
                >
                  Potwierdzam rezygnację
                </button>
              </div>
            </ConfirmDialog>
          )}
          <p className="participation-deadline">
            Rezygnacja bez konsekwencji do{" "}
            {shortDate(deadline, meeting.timezone)},{" "}
            {hour(deadline, meeting.timezone)}.
          </p>
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
