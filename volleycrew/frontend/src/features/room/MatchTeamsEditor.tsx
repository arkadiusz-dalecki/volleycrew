import { useState } from "react";
import { Check, Scale, Shuffle } from "lucide-react";
import { api, unwrap } from "../../lib/api/client";
import { Court, type Teams, type TeamPlayer } from "./Court";
import { headers, type RoomAction } from "./useRoomAction";

export function MatchTeamsEditor({
  meetingId,
  version,
  firstMatch,
  teams,
  action,
}: {
  meetingId: string;
  version: number;
  firstMatch: boolean;
  teams: Teams | null;
  action: RoomAction;
}) {
  const params = { path: { meeting_id: meetingId } };
  const locked = action.busy || action.canRetry;
  const [teamEdit, setTeamEdit] = useState<{
    version: number;
    a: TeamPlayer[];
    b: TeamPlayer[];
  } | null>(null);
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState("");
  const staleTeams = teamEdit !== null && teamEdit.version !== version;
  const currentTeams =
    teams && teamEdit
      ? {
          ...teams,
          team_a: teamEdit.a,
          team_b: teamEdit.b,
          average_a:
            teamEdit.a.reduce((sum, p) => sum + p.rating, 0) /
            teamEdit.a.length,
          average_b:
            teamEdit.b.reduce((sum, p) => sum + p.rating, 0) /
            teamEdit.b.length,
        }
      : teams;
  function selectPlayer(id: string) {
    if (!currentTeams || !teams) return;
    const a = [...currentTeams.team_a],
      b = [...currentTeams.team_b];
    const previousA = a.findIndex((p) => p.player.id === selected),
      previousB = b.findIndex((p) => p.player.id === selected);
    const nextA = a.findIndex((p) => p.player.id === id),
      nextB = b.findIndex((p) => p.player.id === id);
    if (previousA >= 0 && nextB >= 0)
      [a[previousA], b[nextB]] = [b[nextB], a[previousA]];
    else if (previousB >= 0 && nextA >= 0)
      [a[nextA], b[previousB]] = [b[previousB], a[nextA]];
    else {
      setSelected(id === selected ? "" : id);
      return;
    }
    setTeamEdit({ version: teamEdit?.version ?? version, a, b });
    setSelected("");
  }
  function transfer() {
    if (!currentTeams) return;
    const a = [...currentTeams.team_a],
      b = [...currentTeams.team_b];
    const fromA = a.findIndex((p) => p.player.id === selected),
      fromB = b.findIndex((p) => p.player.id === selected);
    if (fromA >= 0 && a.length > b.length) b.push(...a.splice(fromA, 1));
    else if (fromB >= 0 && b.length > a.length) a.push(...b.splice(fromB, 1));
    else return;
    setTeamEdit({ version: teamEdit?.version ?? version, a, b });
    setSelected("");
  }
  function generate(mode: "random" | "balanced" | "preliminary") {
    void action.run(
      async (key) =>
        unwrap(
          await api.POST("/api/v1/admin/meetings/{meeting_id}/teams/generate", {
            params: { ...params, header: headers(key) },
            body: { expected_version: version, mode },
          }),
        ),
      () => {
        setTeamEdit(null);
        setSelected("");
      },
    );
  }
  const selectedInLarger =
    !!currentTeams &&
    !!selected &&
    ((currentTeams.team_a.length > currentTeams.team_b.length &&
      currentTeams.team_a.some((p) => p.player.id === selected)) ||
      (currentTeams.team_b.length > currentTeams.team_a.length &&
        currentTeams.team_b.some((p) => p.player.id === selected)));

  return (
    <div className="room-match-teams">
      <h4>Składy</h4>
      {teams?.state !== "confirmed" && (
        <>
          <p className="form-note">
            Podział obejmuje wyłącznie faktycznie obecnych. Wybierz sposób
            podziału.
          </p>
          <div className="room-actions">
            {firstMatch && (
              <button
                className="button primary"
                disabled={locked || !!teamEdit}
                onClick={() => generate("preliminary")}
              >
                Użyj wstępnego podziału
              </button>
            )}
            <button
              className="button"
              disabled={locked || !!teamEdit}
              onClick={() => generate("random")}
            >
              <Shuffle size={17} /> Losuj składy
            </button>
            <button
              className="button"
              disabled={locked || !!teamEdit}
              onClick={() => generate("balanced")}
            >
              <Scale size={17} /> Wyrównaj według rankingu
            </button>
          </div>
        </>
      )}
      {staleTeams && (
        <p className="form-error" role="alert">
          Skład lub obecność zmieniły się w innej karcie. Twoje poprawki są
          zachowane.{" "}
          <button
            className="button small"
            onClick={() => {
              setTeamEdit(null);
              setSelected("");
            }}
          >
            Wczytaj aktualne składy
          </button>
        </p>
      )}
      {currentTeams ? (
        <>
          <p className="room-team-state">
            {teams?.state === "confirmed"
              ? "Składy zatwierdzone — widoczne dla ekipy"
              : "Szkic — widoczny tylko dla organizatora"}
          </p>
          {teams?.state === "draft" && (
            <p className="form-note" role="status">
              {selected
                ? "Teraz dotknij osoby z przeciwnej drużyny, aby je zamienić."
                : "Dotknij zawodnika, a potem osoby z drugiej drużyny. Zamiana działa także przy 7:7."}
            </p>
          )}
          <Court
            teams={currentTeams}
            selected={selected}
            disabled={locked || staleTeams}
            onSelect={teams?.state === "draft" ? selectPlayer : undefined}
          />
          {selectedInLarger && (
            <button
              className="button"
              disabled={locked || staleTeams}
              onClick={transfer}
            >
              Przenieś wybraną osobę do mniejszej drużyny
            </button>
          )}
          {teams?.state === "draft" ? (
            <div className="room-actions">
              <button
                className="button"
                disabled={locked || !teamEdit || staleTeams}
                onClick={() =>
                  void action.run(
                    async (key) =>
                      unwrap(
                        await api.PUT(
                          "/api/v1/admin/meetings/{meeting_id}/teams",
                          {
                            params: { ...params, header: headers(key) },
                            body: {
                              expected_version: teamEdit!.version,
                              team_a: teamEdit!.a.map((p) => p.player.id),
                              team_b: teamEdit!.b.map((p) => p.player.id),
                            },
                          },
                        ),
                      ),
                    () => {
                      setTeamEdit(null);
                      setSelected("");
                    },
                  )
                }
              >
                Zapisz poprawki składów
              </button>
              {teamEdit && (
                <button
                  className="button"
                  disabled={locked}
                  onClick={() => {
                    setTeamEdit(null);
                    setSelected("");
                  }}
                >
                  Odrzuć poprawki
                </button>
              )}
              <button
                className="button primary"
                disabled={locked || !!teamEdit}
                onClick={() =>
                  void action.run(async (key) =>
                    unwrap(
                      await api.POST(
                        "/api/v1/admin/meetings/{meeting_id}/teams/confirm",
                        {
                          params: { ...params, header: headers(key) },
                          body: { expected_version: version },
                        },
                      ),
                    ),
                  )
                }
              >
                <Check size={17} /> Zatwierdź składy
              </button>
            </div>
          ) : (
            <form
              className="room-reopen"
              onSubmit={(e) => {
                e.preventDefault();
                void action.run(
                  async (key) =>
                    unwrap(
                      await api.POST(
                        "/api/v1/admin/meetings/{meeting_id}/teams/reopen",
                        {
                          params: { ...params, header: headers(key) },
                          body: {
                            expected_version: version,
                            reason,
                          },
                        },
                      ),
                    ),
                  () => setReason(""),
                );
              }}
            >
              <label className="form-field">
                Powód otwarcia składów do poprawy
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  maxLength={500}
                />
                <small>
                  Dotychczasowy skład pozostanie w historii zmian. Nowy szkic
                  wymaga ponownego zatwierdzenia.
                </small>
              </label>
              <button className="button" disabled={locked || !reason.trim()}>
                Otwórz składy do poprawy
              </button>
            </form>
          )}
        </>
      ) : (
        <p className="form-note">
          Nie ma jeszcze podziału. Potrzeba od 2 do 14 obecnych osób.
        </p>
      )}
    </div>
  );
}
