import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  MapPin,
  Trophy,
  Wallet,
} from "lucide-react";
import { api, unwrap } from "../../lib/api/client";
import type { components } from "../../lib/api/schema";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { LoadingCard } from "../../components/LoadingCard";
import { useSession } from "../auth/useSession";
import { initials } from "../auth/labels";
import { AddToCalendar } from "../meetings/AddToCalendar";
import { dateLabel, hour, localDate } from "../meetings/dates";
import { useOpenMeeting } from "../meetings/useOpenMeeting";
import {
  freeSeats,
  participationLabel,
  resignationText,
  shortDate,
  useParticipation,
} from "../meetings/useParticipation";
import { money } from "../settlements/money";
import "./home.css";

type Meeting = components["schemas"]["MeetingDetail"];
type Summary = components["schemas"]["MeetingSummary"];
type Player = components["schemas"]["PublicPlayer"];
type TeamPlayer = components["schemas"]["TeamPlayer"];

const DAY = 86_400_000;

function dayAndMonth(value: string, zone: string) {
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: zone,
    day: "numeric",
    month: "long",
  }).format(new Date(value));
}

function weekday(value: string, zone: string) {
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: zone,
    weekday: "long",
  }).format(new Date(value));
}

/** "dziś", "jutro", "za 3 dni" counted in calendar days of the meeting zone. */
function relativeDay(value: string, zone: string, now = Date.now()) {
  const days = Math.round(
    (Date.parse(localDate(value, zone)) -
      Date.parse(localDate(new Date(now).toISOString(), zone))) /
      DAY,
  );
  if (days <= 0) return "dziś";
  if (days === 1) return "jutro";
  return `za ${days} dni`;
}

function mapsUrl(venue: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}`;
}

/** Teams for the Start card: confirmed teams win over the preliminary split. */
function useTeams(meeting: Meeting) {
  const confirmedState =
    meeting.persisted &&
    (meeting.status === "teams_confirmed" || meeting.next_match_in_progress);
  const preliminary = useQuery({
    queryKey: ["preliminary-teams", meeting.id],
    enabled:
      meeting.persisted && meeting.status === "scheduled" && !confirmedState,
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/meetings/{meeting_id}/preliminary-teams", {
          params: { path: { meeting_id: meeting.id } },
          signal,
        }),
      ),
    refetchInterval: 30_000,
  });
  const confirmed = useQuery({
    queryKey: ["public-teams", meeting.id],
    enabled: !!confirmedState,
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/meetings/{meeting_id}/teams", {
          params: { path: { meeting_id: meeting.id } },
          signal,
        }),
      ),
    refetchInterval: 30_000,
  });
  const teams = confirmedState ? confirmed.data : preliminary.data;
  if (!teams || !teams.team_a.length || !teams.team_b.length) return null;
  return {
    teamA: teams.team_a,
    teamB: teams.team_b,
    confirmed: !!confirmedState,
  };
}

function teamOf(
  teams: ReturnType<typeof useTeams>,
  playerId: string | undefined,
) {
  if (!teams || !playerId) return null;
  if (teams.teamA.some((p) => p.player.id === playerId)) return "A";
  if (teams.teamB.some((p) => p.player.id === playerId)) return "B";
  return null;
}

function NextGame({ meeting }: { meeting: Meeting }) {
  const { data: me } = useSession();
  const p = useParticipation(meeting);
  const teams = useTeams(meeting);
  const zone = meeting.timezone;
  const label = participationLabel(p.state);
  const myTeam = teamOf(teams, me?.id);
  const seat = p.allocated && p.state?.allocation === "seat";
  const cancelled = meeting.status === "cancelled";
  const finished = meeting.status === "completed";
  const filled = meeting.capacity
    ? Math.min(100, (meeting.participant_count / meeting.capacity) * 100)
    : 0;
  return (
    <>
      <section
        className={`home-hero${cancelled ? " is-cancelled" : ""}`}
        aria-label="Twoje najbliższe granie"
      >
        <p className="home-eyebrow">
          {weekday(meeting.starts_at, zone)} ·{" "}
          {relativeDay(meeting.starts_at, zone)}
        </p>
        <h2 className="home-date">
          <time dateTime={meeting.starts_at}>
            {dayAndMonth(meeting.starts_at, zone)},{" "}
            {hour(meeting.starts_at, zone)}
          </time>
        </h2>
        <p className="home-meta">
          <Clock3 size={15} aria-hidden="true" /> do{" "}
          {hour(meeting.ends_at, zone)}
          <span aria-hidden="true"> · </span>
          <a href={mapsUrl(meeting.venue)} target="_blank" rel="noreferrer">
            <MapPin size={15} aria-hidden="true" /> {meeting.venue}
            <span className="sr-only"> (mapa w nowej karcie)</span>
          </a>
        </p>
        {meeting.cost_grosz > 0 && (
          <p className="home-meta">
            <Wallet size={15} aria-hidden="true" /> Koszt sali{" "}
            {money(meeting.cost_grosz)}
          </p>
        )}
        {meeting.previous_starts_at && !cancelled && (
          <p className="home-change">
            Zmiana terminu. Poprzednio: {dateLabel(meeting.previous_starts_at)},{" "}
            {hour(meeting.previous_starts_at)}.
          </p>
        )}
        {cancelled ? (
          <p className="home-status-line">Spotkanie zostało odwołane.</p>
        ) : finished ? (
          <p className="home-status-line">To spotkanie jest już zakończone.</p>
        ) : (
          <>
            <div className="home-seats">
              {seat ? (
                <span className="home-chip is-in">
                  <Check size={15} aria-hidden="true" />
                  {label}
                  {myTeam && ` · Drużyna ${myTeam}`}
                </span>
              ) : (
                <span>
                  <strong>{freeSeats(meeting.free_count)}</strong> z{" "}
                  {meeting.capacity}
                </span>
              )}
              {seat ? (
                <span>
                  {meeting.participant_count} / {meeting.capacity}
                </span>
              ) : (
                label && <span className="home-chip">{label}</span>
              )}
            </div>
            {!seat && (
              <div
                className="home-bar"
                role="presentation"
                style={{ ["--filled" as string]: `${filled}%` }}
              />
            )}
            <Actions meeting={meeting} p={p} />
          </>
        )}
      </section>
      {p.confirm && (
        <ConfirmDialog
          title="Potwierdzić rezygnację?"
          busy={p.busy}
          onDismiss={() => p.setConfirm(false)}
        >
          {p.error && (
            <p className="form-error" role="alert">
              {p.error}
            </p>
          )}
          <p>{resignationText(p.state)}</p>
          <div className="participation-actions">
            <button
              className="button"
              disabled={p.busy}
              onClick={() => p.setConfirm(false)}
            >
              Zostaję
            </button>
            <button
              className="button primary"
              disabled={p.busy}
              onClick={() => void p.declare("not-going")}
            >
              Potwierdzam rezygnację
            </button>
          </div>
        </ConfirmDialog>
      )}
      {teams && <TeamsCard teams={teams} me={me?.id} />}
      {!cancelled && <WhoPlays meeting={meeting} />}
    </>
  );
}

function Actions({
  meeting,
  p,
}: {
  meeting: Meeting;
  p: ReturnType<typeof useParticipation>;
}) {
  const { state } = p;
  if (p.own.isPending && meeting.persisted)
    return (
      <p className="home-small" role="status">
        Sprawdzamy Twój zapis…
      </p>
    );
  if (p.own.isError)
    return (
      <div role="alert" className="home-small">
        Nie udało się odświeżyć Twojego zapisu.{" "}
        <button className="button small" onClick={() => void p.own.refetch()}>
          Ponów
        </button>
      </div>
    );
  if (p.closed)
    return <p className="home-small">Zapisy na to spotkanie są zamknięte.</p>;
  const error = p.error && !p.confirm && (
    <p className="home-error" role="alert">
      {p.error}
    </p>
  );
  const deadline = (
    <>
      bez konsekwencji do {shortDate(p.deadline, meeting.timezone)},{" "}
      {hour(p.deadline, meeting.timezone)}
    </>
  );
  if (state?.offer?.state === "pending")
    return (
      <>
        <p className="home-small">
          Przyjmij miejsce, a trafisz do grających w tym terminie.
        </p>
        <div className="home-actions">
          <button
            className="home-button primary"
            disabled={p.busy}
            onClick={() => void p.respond("accept")}
          >
            Przyjmuję miejsce
          </button>
          <button
            className="home-button"
            disabled={p.busy}
            onClick={() => void p.respond("decline")}
          >
            Odrzucam
          </button>
        </div>
        {error}
      </>
    );
  if (state?.needs_reconfirmation)
    return (
      <>
        <div className="home-actions">
          <button
            className="home-button primary"
            disabled={p.busy}
            onClick={() => void p.declare("going")}
          >
            Potwierdzam nowy termin
          </button>
          <button
            className="home-button"
            disabled={p.busy}
            onClick={() => p.setConfirm(true)}
          >
            Nie gram
          </button>
        </div>
        {error}
      </>
    );
  if (p.allocated)
    return (
      <>
        {state?.allocation === "reserved" &&
          state.offer?.state === "reserved" && (
            <p className="home-small">
              Organizator napisze do Ciebie na Messengerze.
            </p>
          )}
        <div className="home-links">
          <AddToCalendar meeting={meeting} compact />
          <button
            type="button"
            className="home-link"
            disabled={p.busy}
            onClickCapture={(event) => event.currentTarget.focus()}
            onClick={() => p.setConfirm(true)}
          >
            Nie mogę jednak grać
          </button>
        </div>
        <p className="home-small">Rezygnacja {deadline}.</p>
        {error}
      </>
    );
  return (
    <>
      <div className="home-actions">
        <button
          className="home-button primary"
          disabled={p.busy}
          onClick={() => void p.declare("going")}
        >
          Gram
        </button>
        {state?.declaration !== "not-going" && (
          <button
            className="home-button"
            disabled={p.busy}
            onClick={() => void p.declare("not-going")}
          >
            Nie gram
          </button>
        )}
      </div>
      {state?.declaration !== "not-going" && (
        <p className="home-small">Rezygnacja {deadline}.</p>
      )}
      {error}
    </>
  );
}

function shortName(player: Player) {
  return `${player.first_name} ${player.last_name.charAt(0)}.`;
}

function TeamsCard({
  teams,
  me,
}: {
  teams: NonNullable<ReturnType<typeof useTeams>>;
  me?: string;
}) {
  const side = (name: string, players: TeamPlayer[], tone: string) => (
    <div className={`home-team ${tone}`}>
      <h3>Drużyna {name}</h3>
      <ul>
        {players.map((p) => (
          <li
            key={p.player.id}
            className={p.player.id === me ? "is-me" : undefined}
          >
            {shortName(p.player)}
            {p.player.id === me && " (Ty)"}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <section className="card home-card" aria-label="Drużyny">
      <div className="home-card-title">
        <h2>Drużyny</h2>
      </div>
      <div className="home-teams">
        {side("A", teams.teamA, "team-a")}
        {side("B", teams.teamB, "team-b")}
      </div>
      <p className="home-note">
        {teams.confirmed
          ? "Składy zatwierdzone przez organizatora."
          : "Wstępny podział, organizator zatwierdzi go na sali."}
      </p>
    </section>
  );
}

function PlayerList({ title, players }: { title: string; players: Player[] }) {
  if (!players.length) return null;
  return (
    <>
      <h3 className="home-list-title">
        {title} · {players.length}
      </h3>
      <ol className="home-list">
        {players.map((player) => (
          <li key={player.id}>
            <span className="home-face" aria-hidden="true">
              {initials(player.first_name, player.last_name)}
            </span>
            <span>
              {player.first_name} {player.last_name}
              {player.nickname && <small>{player.nickname}</small>}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function WhoPlays({ meeting }: { meeting: Meeting }) {
  const [open, setOpen] = useState(false);
  const players = meeting.participants;
  const shown = players.slice(0, 7);
  const more = players.length - shown.length;
  const others = meeting.awaiting_confirmation.length + meeting.waitlist.length;
  return (
    <section className="card home-card" aria-label="Kto gra">
      <div className="home-card-title">
        <h2>Kto gra · {players.length}</h2>
        {players.length + others > 0 && (
          <button
            type="button"
            className="home-link"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "Zwiń" : "Pokaż listę"}
            {open ? (
              <ChevronUp size={16} aria-hidden="true" />
            ) : (
              <ChevronDown size={16} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {open ? (
        <>
          <PlayerList title="Grają" players={players} />
          <PlayerList
            title="Czekają na potwierdzenie"
            players={meeting.awaiting_confirmation}
          />
          <PlayerList title="Rezerwa" players={meeting.waitlist} />
        </>
      ) : players.length ? (
        <div className="home-faces" aria-hidden="true">
          {shown.map((player) => (
            <span key={player.id} className="home-face">
              {initials(player.first_name, player.last_name)}
            </span>
          ))}
          {more > 0 && <span className="home-face is-more">+{more}</span>}
        </div>
      ) : (
        <p className="home-note">Jeszcze nikt się nie zapisał.</p>
      )}
      {!open && (
        <p className="home-note">
          {meeting.waitlist.length
            ? `Rezerwa: ${meeting.waitlist.length}`
            : "Rezerwa pusta"}
        </p>
      )}
    </section>
  );
}

function DebtTile() {
  const settlements = useQuery({
    queryKey: ["settlements", "mine"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/me/settlements", { signal })),
    refetchInterval: 30_000,
  });
  const data = settlements.data;
  if (!data || data.due <= 0) return null;
  return (
    <Link
      to="/settlements"
      className={`home-debt${data.reminder ? " is-overdue" : ""}`}
    >
      <strong>{money(data.due)}</strong>
      <span>do zapłaty</span>
      <span className="home-debt-action">
        Zapłać <ArrowRight size={15} aria-hidden="true" />
      </span>
    </Link>
  );
}

function RankingTile() {
  const { data: me } = useSession();
  const ranking = useQuery({
    queryKey: ["ranking", 0],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/ranking", {
          params: { query: { limit: 20, offset: 0 } },
          signal,
        }),
      ),
    refetchInterval: 30_000,
  });
  const row = ranking.data?.items.find((item) => item.player.id === me?.id);
  if (!row) return null;
  const change =
    row.previous_position === null
      ? null
      : row.previous_position - row.position;
  return (
    <Link to="/ranking" className="card home-card home-rank">
      <span className="home-rank-place">{row.position}.</span>
      <span className="home-rank-text">
        <strong>Twoje miejsce w rankingu</strong>
        <small>{Number(row.points).toLocaleString("pl-PL")} pkt</small>
      </span>
      {change !== null && change !== 0 && (
        <span className={`home-rank-change${change < 0 ? " is-down" : ""}`}>
          {change > 0 ? "▲" : "▼"} {Math.abs(change)}
          <span className="sr-only">
            {change > 0 ? " w górę" : " w dół"} od ostatniego spotkania
          </span>
        </span>
      )}
      <Trophy size={18} aria-hidden="true" />
    </Link>
  );
}

function Upcoming({ after }: { after: Meeting }) {
  const from = localDate(after.starts_at, after.timezone);
  const to = localDate(
    new Date(Date.parse(after.starts_at) + 70 * DAY).toISOString(),
    after.timezone,
  );
  const calendar = useQuery({
    queryKey: ["calendar", "upcoming", from, to],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/calendar", {
          params: { query: { from, to, limit: 20 } },
          signal,
        }),
      ),
    refetchInterval: 60_000,
  });
  const opener = useOpenMeeting();
  const items: Summary[] =
    calendar.data?.items
      .filter(
        (item) =>
          item.id !== after.id &&
          item.status !== "cancelled" &&
          Date.parse(item.starts_at) > Date.parse(after.starts_at),
      )
      .slice(0, 2) ?? [];
  if (!items.length) return null;
  return (
    <section className="card home-card" aria-label="Kolejne terminy">
      <div className="home-card-title">
        <h2>Kolejne terminy</h2>
        <Link className="home-link" to="/calendar">
          Wszystkie <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <ul className="home-upcoming">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={!!opener.busy}
              onClick={() => void opener.open(item)}
            >
              <span className="home-day" aria-hidden="true">
                {new Intl.DateTimeFormat("pl-PL", {
                  timeZone: item.timezone,
                  day: "2-digit",
                }).format(new Date(item.starts_at))}
                <small>
                  {new Intl.DateTimeFormat("pl-PL", {
                    timeZone: item.timezone,
                    weekday: "short",
                  }).format(new Date(item.starts_at))}
                </small>
              </span>
              <span className="home-upcoming-text">
                <strong>
                  <span className="sr-only">
                    {dateLabel(item.starts_at, item.timezone)},{" "}
                  </span>
                  {hour(item.starts_at, item.timezone)} · {item.venue}
                </strong>
                <small>{freeSeats(item.free_count)}</small>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {opener.error && (
        <p className="form-error" role="alert">
          {opener.error}
        </p>
      )}
    </section>
  );
}

export function HomePage() {
  const { data: me } = useSession();
  const next = useQuery({
    queryKey: ["next-meeting"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/meetings/next", { signal })),
    refetchInterval: 30_000,
  });
  const item = next.data;
  return (
    <div className="home">
      <div className="home-greeting">
        <h1>Cześć{me ? `, ${me.first_name}` : ""}</h1>
        <p>Twoje najbliższe granie</p>
      </div>
      {next.isPending ? (
        <LoadingCard message="Wczytujemy spotkanie…" />
      ) : !item && next.isError ? (
        <section className="card" role="alert">
          <h2>Nie udało się wczytać spotkania</h2>
          <button className="button" onClick={() => void next.refetch()}>
            Spróbuj ponownie
          </button>
        </section>
      ) : !item ? (
        <section className="card empty-state">
          <CalendarDays size={36} />
          <h2>Nie ma kolejnego spotkania</h2>
          <p>Gdy pojawi się nowy termin, zobaczysz go tutaj.</p>
        </section>
      ) : (
        <>
          {next.isError && (
            <p role="alert" className="form-error">
              Nie udało się odświeżyć danych. Pokazujemy ostatnio pobrany
              termin.
            </p>
          )}
          <NextGame key={item.id} meeting={item} />
        </>
      )}
      <DebtTile />
      {item && <Upcoming after={item} />}
      <RankingTile />
    </div>
  );
}
