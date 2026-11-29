import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { api, unwrap } from "../../lib/api/client";
import type { components } from "../../lib/api/schema";
import type { Teams } from "./Court";
import { ResultEditor } from "../results/ResultEditor";
import { useMeetingResults } from "../results/useMeetingResults";
import { AttendanceSection } from "./AttendanceSection";
import { MatchNavigation } from "./MatchNavigation";
import { MatchPanel } from "./MatchPanel";
import { MatchTeamsEditor } from "./MatchTeamsEditor";
import { headers, useRoomAction } from "./useRoomAction";

type Attendance = components["schemas"]["AttendanceView"];

export function RoomPanel({ meetingId }: { meetingId: string }) {
  const attendance = useQuery({
    queryKey: ["attendance", meetingId],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/admin/meetings/{meeting_id}/attendance", {
          params: { path: { meeting_id: meetingId } },
          signal,
        }),
      ),
    refetchInterval: 30_000,
  });
  const teams = useQuery({
    queryKey: ["room-teams", meetingId],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/admin/meetings/{meeting_id}/teams", {
          params: { path: { meeting_id: meetingId } },
          signal,
        }),
      ),
    refetchInterval: 30_000,
  });
  if (attendance.isPending || teams.isPending)
    return (
      <section className="card" role="status">
        Wczytujemy panel organizatora…
      </section>
    );
  if (
    (attendance.isError && attendance.data === undefined) ||
    (teams.isError && teams.data === undefined)
  )
    return (
      <section className="card">
        <p role="alert">Nie udało się wczytać panelu organizatora.</p>
        <button
          className="button"
          onClick={() => {
            void attendance.refetch();
            void teams.refetch();
          }}
        >
          Ponów
        </button>
      </section>
    );
  if (attendance.data!.status === "cancelled") return null;
  return (
    <>
      {(attendance.isError || teams.isError) && (
        <p role="status" className="connection-notice">
          Nie udało się odświeżyć panelu. Pokazujemy ostatnio pobrane dane;
          niezapisane zmiany pozostają w formularzu.
        </p>
      )}
      <RoomEditor attendance={attendance.data!} teams={teams.data ?? null} />
    </>
  );
}

function RoomEditor({
  attendance,
  teams,
}: {
  attendance: Attendance;
  teams: Teams | null;
}) {
  const action = useRoomAction();
  const location = useLocation();
  const matchesHeading = useId();
  const panelPrefix = useId();
  const [selection, setSelection] = useState<number | null>(null);
  const focusOnMatch = useRef(false);
  const {
    meeting_id: meetingId,
    version,
    completed_matches: savedCount,
    status,
  } = attendance;
  const active = !!attendance.confirmed_at && status !== "completed";
  const visibleCount = savedCount + Number(active);
  const current = Math.min(selection ?? visibleCount, visibleCount);
  const publicResults = useMeetingResults(meetingId, savedCount > 0);
  const scores = new Map(
    publicResults.data?.map((result) => [result.match_number, result]),
  );
  // Ignore the former match's confirmed sheet while its replacement is being loaded.
  const activeTeams =
    status === "attendance_checked" && teams?.state === "confirmed"
      ? null
      : teams;
  const locked = action.busy || action.canRetry;

  useEffect(() => {
    if (!active || !focusOnMatch.current) return;
    focusOnMatch.current = false;
    document.getElementById(`${panelPrefix}-control-${visibleCount}`)?.focus();
  }, [active, panelPrefix, visibleCount]);

  function selectMatch(number: number) {
    if (number >= 1 && number <= visibleCount) setSelection(number);
  }

  const labels = Array.from({ length: visibleCount }, (_, index) => {
    const number = index + 1;
    const score = scores.get(number);
    if (score) return `${score.sets_a}:${score.sets_b}`;
    if (number <= savedCount) return "Zapisany";
    return activeTeams?.state === "confirmed" ? "Wpisz wynik" : "Składy";
  });

  function startNextMatch() {
    void action.run(
      async (key) =>
        unwrap(
          await api.POST("/api/v1/admin/meetings/{meeting_id}/matches/next", {
            params: { path: { meeting_id: meetingId }, header: headers(key) },
            body: { expected_version: version },
          }),
        ),
      () => {
        focusOnMatch.current = true;
        setSelection(null);
      },
    );
  }

  return (
    <section className="card room-panel" aria-label="Panel organizatora">
      <div className="section-title">
        <h2>
          <ShieldCheck size={20} /> Panel organizatora
        </h2>
      </div>
      {action.error && (
        <p className="form-error" role="alert">
          {action.error}
        </p>
      )}
      {action.canRetry && (
        <div className="confirmation-panel">
          <p>
            Nie mamy potwierdzenia zapisu. Ponowienie sprawdzi tę samą operację.
          </p>
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() => void action.retry()}
          >
            Ponów tę operację
          </button>
        </div>
      )}
      <AttendanceSection
        attendance={attendance}
        action={action}
        onConfirmed={() => {
          focusOnMatch.current = true;
        }}
      />
      <section className="room-section" aria-labelledby={matchesHeading}>
        <div className="section-title">
          <h3 id={matchesHeading}>Mecze</h3>
        </div>
        {!visibleCount && (
          <p className="form-note">
            Zatwierdź obecność, aby ustalić składy pierwszego meczu.
          </p>
        )}
        {visibleCount > 0 && (
          <MatchNavigation
            labels={labels}
            current={current}
            panelPrefix={panelPrefix}
            canAdd={status === "completed"}
            adding={locked}
            onSelect={selectMatch}
            onAdd={startNextMatch}
          />
        )}
        <div className="room-matches">
          {labels.map((_, index) => {
            const number = index + 1;
            const saved = number <= savedCount;
            const currentTeams =
              !saved || (status === "completed" && number === savedCount)
                ? activeTeams
                : null;
            const confirmed = !saved && currentTeams?.state === "confirmed";
            const selected = current === number;
            return (
              <MatchPanel
                key={number}
                id={`${panelPrefix}-${number}`}
                number={number}
                selected={selected}
                onSwipe={(step) => selectMatch(number + step)}
              >
                {!saved && (
                  <MatchTeamsEditor
                    meetingId={meetingId}
                    version={version}
                    firstMatch={number === 1}
                    teams={currentTeams}
                    action={action}
                  />
                )}
                {(saved || confirmed) && (
                  <div className="room-match-score">
                    <h4>Wynik</h4>
                    {confirmed && location.pathname === "/" ? (
                      <Link
                        className="button primary"
                        to={`/meetings/${meetingId}`}
                        state={{ meetingHome: true }}
                      >
                        Wpisz wynik
                      </Link>
                    ) : (
                      <ResultEditor
                        meetingId={meetingId}
                        version={version}
                        matchNumber={number}
                        savedMatch={saved}
                        enabled={selected}
                        canCorrectPresence={
                          savedCount === 1 && status === "completed"
                        }
                        teams={currentTeams}
                      />
                    )}
                  </div>
                )}
              </MatchPanel>
            );
          })}
        </div>
      </section>
    </section>
  );
}
