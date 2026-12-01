import { Link } from "react-router-dom";
import type { components } from "../../lib/api/schema";
import { dateLabel, hour } from "../meetings/dates";
import { Court } from "../room/Court";
import { delta, points } from "./format";
import { useMeetingResults } from "./useMeetingResults";
export type Result = components["schemas"]["ResultView"];
export function ResultSummary({ result }: { result: Result }) {
  return (
    <div className="result-summary">
      <div
        className="result-score"
        aria-label={`Wynik ${result.sets_a} do ${result.sets_b}`}
      >
        <span>Drużyna A</span>
        <strong>
          {result.sets_a} : {result.sets_b}
        </strong>
        <span>Drużyna B</span>
      </div>
      {result.state === "no_sets" ? (
        <p className="form-note">
          Bez rozegranych setów. Obecność zachowana, bez punktów ELO za ten
          mecz.
        </p>
      ) : (
        <>
          <div className="result-deltas">
            <span>
              A <strong>{delta(result.outcome.delta_a)}</strong>
            </span>
            <span>
              B <strong>{delta(result.outcome.delta_b)}</strong>
            </span>
          </div>
          <p className="form-note">
            Zmiana dla każdej osoby w drużynie, również rotującej. Średnie przed
            meczem: A {points(result.outcome.mean_a)} · B{" "}
            {points(result.outcome.mean_b)}.
          </p>
        </>
      )}
      <details className="result-revisions">
        <summary>Historia wyniku ({result.revisions.length})</summary>
        <ol>
          {result.revisions.map((r) => (
            <li key={r.revision}>
              <strong>
                {r.sets_a}:{r.sets_b}
              </strong>{" "}
              · wersja {r.revision} · {r.actor.first_name} {r.actor.last_name}
              <small>
                {dateLabel(r.created_at)}, {hour(r.created_at)}
              </small>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
export function ResultTeams({ result }: { result: Result }) {
  return (
    <details className="result-revisions">
      <summary>Składy meczu {result.match_number}</summary>
      <Court
        showRatings={false}
        teams={{
          team_a: result.teams.team_a.map((player, position) => ({
            player,
            position,
            rating: 0,
          })),
          team_b: result.teams.team_b.map((player, position) => ({
            player,
            position,
            rating: 0,
          })),
          average_a: 0,
          average_b: 0,
        }}
      />
    </details>
  );
}

export function ResultCard({ meetingId }: { meetingId: string }) {
  const query = useMeetingResults(meetingId);
  if (query.isPending)
    return (
      <section className="card" role="status">
        Wczytujemy wynik…
      </section>
    );
  if (query.isError)
    return (
      <section className="card">
        <p role="alert">Nie udało się pobrać wyniku.</p>
        <button className="button" onClick={() => void query.refetch()}>
          Ponów
        </button>
      </section>
    );
  return query.data.length ? (
    <section className="card">
      <h2>{query.data.length > 1 ? "Wyniki spotkania" : "Wynik spotkania"}</h2>
      {query.data.map((result) => (
        <article className="meeting-match-result" key={result.match_number}>
          <h3>Mecz {result.match_number}</h3>
          <ResultSummary result={result} />
          <ResultTeams result={result} />
        </article>
      ))}
      <Link className="text-link" to="/ranking">
        Zobacz ranking i historię punktów
      </Link>
    </section>
  ) : null;
}
