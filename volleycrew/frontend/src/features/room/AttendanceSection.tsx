import { Check, X } from "lucide-react";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, unwrap } from "../../lib/api/client";
import type { components } from "../../lib/api/schema";
import { SignatureListButton } from "../documents/SignatureList";
import { CostCorrection } from "../settlements/CostCorrection";
import { money, splitShares } from "../settlements/money";
import { headers, type RoomAction } from "./useRoomAction";

type Attendance = components["schemas"]["AttendanceView"];
type State = "present" | "absent" | "unknown";

export function AttendanceSection({
  attendance,
  action,
  onConfirmed,
}: {
  attendance: Attendance;
  action: RoomAction;
  onConfirmed: () => void;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const [initiallyOpen] = useState(!attendance.confirmed_at);
  const params = { path: { meeting_id: attendance.meeting_id } };
  const locked = action.busy || action.canRetry;
  const [checks, setChecks] = useState<{
    version: number;
    values: Record<string, State>;
  } | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const [admitId, setAdmitId] = useState("");
  const [releaseId, setReleaseId] = useState("");
  const [correction, setCorrection] = useState<{
    event: string;
    value: "present" | "no_show" | "excused";
    name: string;
  } | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const people = useQuery({
    queryKey: ["admin-players"],
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/players")),
  });
  const presenceLocked =
    attendance.completed_matches > 0 ||
    ["teams_confirmed", "completed"].includes(attendance.status);
  const staleChecks = checks !== null && checks.version !== attendance.version;
  const values =
    checks?.values ??
    Object.fromEntries(
      attendance.players.map((p) => [p.player.id, p.draft_state]),
    );
  const cost = attendance.cost_grosz ?? 0;
  const present = attendance.players
    .filter((row) => row.confirmed_state === "present")
    .map((row) => row.player.id);
  const initialShares = splitShares(
    cost,
    Object.keys(values).filter((id) => values[id] === "present"),
  );
  const currentShares = splitShares(cost, present);
  const changed = attendance.players.find(
    (row) => row.event_id === correction?.event,
  )?.player.id;
  const correctedShares =
    changed && correction
      ? splitShares(
          cost,
          correction.value === "present"
            ? [...present.filter((id) => id !== changed), changed]
            : present.filter((id) => id !== changed),
        )
      : currentShares;
  function updateChecks(id: string, value: State) {
    setChecks({
      version: checks?.version ?? attendance.version,
      values: { ...values, [id]: value },
    });
    setConfirmation(false);
  }
  const eligible =
    people.data?.filter(
      (p) =>
        p.is_active &&
        !attendance.players.some((row) => row.player.id === p.id) &&
        !attendance.reservations.some((row) => row.player.id === p.id),
    ) ?? [];

  return (
    <section className="room-section" aria-label="Obecność">
      <div className="section-title">
        <h3>Obecność</h3>
        <SignatureListButton
          meetingId={attendance.meeting_id}
          ready={!!attendance.confirmed_at}
        />
      </div>
      <details className="room-disclosure" ref={details} open={initiallyOpen}>
        <summary>
          <strong>Lista obecności</strong>
          {attendance.confirmed_at ? (
            <span className="room-disclosure-meta">
              {present.length} obecnych
            </span>
          ) : (
            <span className="room-disclosure-meta">Do zatwierdzenia</span>
          )}
        </summary>
        <div className="room-disclosure-content">
          <p className="form-note">
            {attendance.confirmed_at
              ? "Obecność zatwierdzona. Każda poprawka wymaga powodu; wpis źródłowy pozostaje w prywatnej historii."
              : "Sprawdź, kto jest już na sali. Szkic nie tworzy oznaczeń nieobecności w historii."}
          </p>
          {presenceLocked && (
            <p className="form-note">
              {attendance.completed_matches > 1 ||
              (attendance.completed_matches === 1 &&
                attendance.status !== "completed")
                ? "Zatwierdzona lista obecności jest wspólna dla wszystkich meczów tego spotkania."
                : attendance.status === "completed"
                  ? "Obecność i skład poprawisz razem z wynikiem w sekcji „Mecz 1”."
                  : "Aby zmienić faktyczną obecność, najpierw otwórz drużyny do poprawy."}
            </p>
          )}
          {staleChecks && (
            <p className="form-error" role="alert">
              Lista zmieniła się od rozpoczęcia edycji. Zachowaliśmy Twój szkic.{" "}
              <button
                className="button small"
                onClick={() => {
                  setChecks(null);
                  setConfirmation(false);
                }}
              >
                Wczytaj aktualną listę
              </button>
            </p>
          )}
          {!attendance.confirmed_at && (
            <button
              className="button small"
              disabled={locked || staleChecks}
              onClick={() => {
                setChecks({
                  version: checks?.version ?? attendance.version,
                  values: Object.fromEntries(
                    attendance.players.map((p) => [
                      p.player.id,
                      "present" as State,
                    ]),
                  ),
                });
                setConfirmation(false);
              }}
            >
              Wszyscy obecni
            </button>
          )}
          <ul className="attendance-list">
            {attendance.players.map((row) => (
              <li key={row.player.id}>
                <div className="attendance-name">
                  <strong>
                    {row.player.first_name} {row.player.last_name}
                  </strong>
                  {row.player.nickname && <small>{row.player.nickname}</small>}
                  {attendance.confirmed_at && (
                    <Link
                      className="text-link"
                      to={`/admin/players/${row.player.id}/history`}
                    >
                      Prywatna historia
                    </Link>
                  )}
                </div>
                {attendance.confirmed_at ? (
                  <div className="attendance-controls">
                    <span className={`presence-label ${row.confirmed_state}`}>
                      {row.confirmed_state === "present"
                        ? "Obecny/a"
                        : "Nieobecny/a"}
                    </span>
                    {row.event_id && (
                      <button
                        className="button small"
                        disabled={locked}
                        onClick={() => {
                          setCorrection({
                            event: row.event_id!,
                            value:
                              row.confirmed_state === "present"
                                ? "no_show"
                                : "present",
                            name: `${row.player.first_name} ${row.player.last_name}`,
                          });
                          setCorrectionReason("");
                        }}
                      >
                        Korekta
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className="attendance-controls"
                    role="group"
                    aria-label={`Obecność: ${row.player.first_name} ${row.player.last_name}`}
                  >
                    <button
                      className="button small"
                      aria-pressed={values[row.player.id] === "present"}
                      disabled={locked || staleChecks}
                      onClick={() => updateChecks(row.player.id, "present")}
                    >
                      <Check size={20} aria-hidden="true" />
                      <span className="attendance-choice">Obecny/a</span>
                    </button>
                    <button
                      className="button small"
                      aria-pressed={values[row.player.id] === "absent"}
                      disabled={locked || staleChecks}
                      onClick={() => updateChecks(row.player.id, "absent")}
                    >
                      <X size={20} aria-hidden="true" />
                      <span className="attendance-choice">Nieobecny/a</span>
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!attendance.players.length && (
            <p className="form-note">
              Nie ma potwierdzonych uczestników. Oczekująca rezerwacja wymaga
              osobnej decyzji.
            </p>
          )}
          {!attendance.confirmed_at && (
            <div className="room-actions">
              <button
                className="button"
                disabled={locked || !checks || staleChecks}
                onClick={() =>
                  void action.run(
                    async (key) =>
                      unwrap(
                        await api.PUT(
                          "/api/v1/admin/meetings/{meeting_id}/attendance",
                          {
                            params: { ...params, header: headers(key) },
                            body: {
                              expected_version: checks!.version,
                              players: Object.entries(checks!.values).map(
                                ([player_id, state]) => ({ player_id, state }),
                              ),
                            },
                          },
                        ),
                      ),
                    () => setChecks(null),
                  )
                }
              >
                Zapisz szkic obecności
              </button>
              <button
                className="button primary"
                disabled={
                  locked ||
                  !!checks ||
                  !attendance.can_confirm ||
                  attendance.players.some((p) => p.draft_state === "unknown")
                }
                onClick={() => setConfirmation(true)}
              >
                Zatwierdź obecność
              </button>
            </div>
          )}
          {!attendance.confirmed_at &&
            attendance.can_confirm &&
            !staleChecks &&
            (checks ? (
              <p className="form-note" role="status">
                Masz niezapisane zmiany. Oznacz obecność wszystkich osób i
                kliknij „Zapisz szkic obecności”, aby odblokować zatwierdzenie.
              </p>
            ) : attendance.players.some((p) => p.draft_state === "unknown") ? (
              <p className="form-note" role="status">
                Oznacz każdą osobę jako obecną lub nieobecną albo wybierz
                „Wszyscy obecni”. Następnie kliknij „Zapisz szkic obecności” —
                wtedy zatwierdzenie będzie dostępne.
              </p>
            ) : null)}
          {!attendance.confirmed_at && !attendance.can_confirm && (
            <p className="form-note">
              Zatwierdzenie jest dostępne od godziny rozpoczęcia spotkania.
              Szkic możesz przygotować wcześniej.
            </p>
          )}
          {confirmation && (
            <div
              className="confirmation-panel"
              role="region"
              aria-label="Potwierdzenie obecności"
            >
              <h3>Zapisać faktyczną obecność?</h3>
              {cost > 0 && (
                <div>
                  <p>
                    Koszt spotkania {money(cost)} · obecnych{" "}
                    {initialShares.size}
                  </p>
                  <ul aria-label="Podział kosztu">
                    {attendance.players
                      .filter((row) => initialShares.has(row.player.id))
                      .map(({ player }) => (
                        <li key={player.id}>
                          {player.first_name} {player.last_name} ·{" "}
                          {money(initialShares.get(player.id)!)}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <p>
                Nieobecni z potwierdzonym miejscem otrzymają prywatny wpis
                „nieobecność bez odwołania”. Ich miejsca przejdą do obsługi
                rezerwy.
              </p>
              <div className="room-actions">
                <button
                  className="button"
                  disabled={locked}
                  onClick={() => setConfirmation(false)}
                >
                  Wróć do listy
                </button>
                <button
                  className="button primary"
                  disabled={locked || !!checks || !attendance.can_confirm}
                  onClick={() =>
                    void action.run(
                      async (key) =>
                        unwrap(
                          await api.POST(
                            "/api/v1/admin/meetings/{meeting_id}/attendance/confirm",
                            {
                              params: { ...params, header: headers(key) },
                              body: { expected_version: attendance.version },
                            },
                          ),
                        ),
                      () => {
                        setConfirmation(false);
                        if (details.current) details.current.open = false;
                        onConfirmed();
                      },
                    )
                  }
                >
                  Potwierdź sprawdzoną obecność
                </button>
              </div>
            </div>
          )}
          {correction && (
            <form
              className="confirmation-panel"
              onSubmit={(e) => {
                e.preventDefault();
                void action.run(
                  async (key) =>
                    unwrap(
                      await api.POST(
                        "/api/v1/admin/meetings/{meeting_id}/attendance/corrections",
                        {
                          params: { ...params, header: headers(key) },
                          body: {
                            expected_version: attendance.version,
                            event_id: correction.event,
                            value: correction.value,
                            reason: correctionReason,
                          },
                        },
                      ),
                    ),
                  () => setCorrection(null),
                );
              }}
            >
              <h3>Korekta: {correction.name}</h3>
              <label className="form-field">
                Poprawny stan
                <select
                  value={correction.value}
                  onChange={(e) =>
                    setCorrection({
                      ...correction,
                      value: e.target.value as typeof correction.value,
                    })
                  }
                >
                  <option value="present" disabled={presenceLocked}>
                    Obecny/a (także spóźniony/a)
                  </option>
                  <option value="no_show" disabled={presenceLocked}>
                    Nieobecność bez odwołania
                  </option>
                  <option
                    value="excused"
                    disabled={
                      presenceLocked &&
                      attendance.players.find(
                        (p) => p.event_id === correction.event,
                      )?.confirmed_state === "present"
                    }
                  >
                    Usprawiedliwiona nieobecność
                  </option>
                </select>
              </label>
              {cost > 0 && (
                <ChargeChanges
                  people={attendance.players.map((row) => row.player)}
                  before={currentShares}
                  after={correctedShares}
                />
              )}
              <label className="form-field">
                Powód korekty
                <textarea
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  required
                  maxLength={500}
                />
              </label>
              <div className="room-actions">
                <button
                  type="button"
                  className="button"
                  disabled={locked}
                  onClick={() => setCorrection(null)}
                >
                  Anuluj korektę
                </button>
                <button
                  className="button primary"
                  disabled={locked || !correctionReason.trim()}
                >
                  Zapisz korektę
                </button>
              </div>
            </form>
          )}
          {!presenceLocked && (
            <details className="room-admission">
              <summary>Osoby z rezerwy i dopisanie na sali</summary>
              <p className="form-note">
                Potwierdzaj wyłącznie osoby fizycznie obecne. Rezerwacja chroni
                miejsce swojego adresata. Komunikację prowadzisz na Messengerze.
              </p>
              {attendance.reservations.map((row) => (
                <div className="room-reservation" key={row.player.id}>
                  <strong>
                    {row.player.first_name} {row.player.last_name}
                  </strong>
                  <div className="room-actions">
                    <button
                      className="button small"
                      disabled={locked}
                      onClick={() =>
                        void action.run(async (key) =>
                          unwrap(
                            await api.POST(
                              "/api/v1/admin/meetings/{meeting_id}/attendance/admit",
                              {
                                params: { ...params, header: headers(key) },
                                body: {
                                  expected_version: attendance.version,
                                  player_id: row.player.id,
                                },
                              },
                            ),
                          ),
                        )
                      }
                    >
                      Jest na sali — potwierdź
                    </button>
                    <button
                      className="button small"
                      disabled={locked}
                      onClick={() => setReleaseId(row.player.id)}
                    >
                      Zwolnij rezerwację
                    </button>
                  </div>
                  {releaseId === row.player.id && (
                    <div className="confirmation-panel">
                      <p>
                        Wycofać tę rezerwację i przekazać miejsce kolejnej
                        osobie? Bez oznaczenia nieobecności.
                      </p>
                      <div className="room-actions">
                        <button
                          className="button small"
                          onClick={() => setReleaseId("")}
                        >
                          Zachowaj
                        </button>
                        <button
                          className="button small"
                          disabled={locked}
                          onClick={() =>
                            void action.run(
                              async (key) =>
                                unwrap(
                                  await api.POST(
                                    "/api/v1/admin/meetings/{meeting_id}/attendance/release-reservation",
                                    {
                                      params: {
                                        ...params,
                                        header: headers(key),
                                      },
                                      body: {
                                        expected_version: attendance.version,
                                        player_id: row.player.id,
                                      },
                                    },
                                  ),
                                ),
                              () => setReleaseId(""),
                            )
                          }
                        >
                          Zwolnij i przekaż dalej
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <p className="form-note">
                Wolne, niezarezerwowane miejsca: {attendance.free_count}.
              </p>
              {people.isError ? (
                <button
                  className="button"
                  onClick={() => void people.refetch()}
                >
                  Ponów wczytanie profili
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action.run(
                      async (key) =>
                        unwrap(
                          await api.POST(
                            "/api/v1/admin/meetings/{meeting_id}/attendance/admit",
                            {
                              params: { ...params, header: headers(key) },
                              body: {
                                expected_version: attendance.version,
                                player_id: admitId,
                              },
                            },
                          ),
                        ),
                      () => setAdmitId(""),
                    );
                  }}
                >
                  <label className="form-field">
                    Dopisz istniejący profil
                    <select
                      required
                      value={admitId}
                      onChange={(e) => setAdmitId(e.target.value)}
                    >
                      <option value="">Wybierz osobę obecną na sali</option>
                      {eligible.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.first_name} {p.last_name}
                          {p.nickname ? ` — ${p.nickname}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  {cost > 0 && attendance.confirmed_at && admitId && (
                    <ChargeChanges
                      people={[
                        ...attendance.players.map((row) => row.player),
                        ...eligible.filter((person) => person.id === admitId),
                      ]}
                      before={currentShares}
                      after={splitShares(cost, [...present, admitId])}
                    />
                  )}
                  <button
                    className="button"
                    disabled={locked || !admitId || !attendance.free_count}
                  >
                    Potwierdź i dopisz obecną osobę
                  </button>
                </form>
              )}
            </details>
          )}
        </div>
      </details>
      {attendance.confirmed_at && <CostCorrection attendance={attendance} />}
    </section>
  );
}

function ChargeChanges({
  people,
  before,
  after,
}: {
  people: components["schemas"]["PublicPlayer"][];
  before: Map<string, number>;
  after: Map<string, number>;
}) {
  const changes = people.filter(
    (player) => (before.get(player.id) ?? 0) !== (after.get(player.id) ?? 0),
  );
  if (!changes.length) return null;
  return (
    <ul aria-label="Zmiany opłat">
      {changes.map((player) => (
        <li key={player.id}>
          {player.first_name} {player.last_name} ·{" "}
          {money(before.get(player.id) ?? 0)} →{" "}
          {money(after.get(player.id) ?? 0)}
        </li>
      ))}
    </ul>
  );
}
