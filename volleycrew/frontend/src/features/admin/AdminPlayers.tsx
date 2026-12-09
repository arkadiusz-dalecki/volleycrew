import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  HandCoins,
  KeyRound,
  Search,
  UserPlus,
} from "lucide-react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { api, message, unwrap } from "../../lib/api/client";
import { initials, priorityLabel } from "../auth/labels";
import { money } from "../settlements/money";
import {
  copyText,
  useAdminPlayers,
  useTeamSettlements,
  type AdminPlayer,
  type Priority,
} from "./queries";
import "./admin.css";

type Filter = "all" | Priority | "blocked";

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "Wszyscy" },
  { value: "founder", label: "Założyciele" },
  { value: "player", label: "Zawodnicy" },
  { value: "guest", label: "Goście" },
  { value: "blocked", label: "Zablokowani" },
];

const priorities: Priority[] = ["founder", "player", "guest"];

function matches(player: AdminPlayer, filter: Filter) {
  if (filter === "blocked") return !player.is_active;
  if (filter === "all") return true;
  return player.is_active && player.priority_status === filter;
}

const fold = (value: string) =>
  value
    .toLocaleLowerCase("pl")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ł/g, "l");

function fullName(player: AdminPlayer) {
  return `${player.first_name} ${player.last_name}`;
}

export function AdminPlayers() {
  const players = useAdminPlayers();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const sorted = useMemo(
    () =>
      [...(players.data ?? [])].sort(
        (a, b) =>
          Number(b.role === "admin") - Number(a.role === "admin") ||
          Number(b.is_active) - Number(a.is_active) ||
          fullName(a).localeCompare(fullName(b), "pl"),
      ),
    [players.data],
  );
  const needle = fold(query.trim());
  const shown = sorted.filter(
    (player) =>
      matches(player, filter) &&
      (!needle ||
        fold(
          `${fullName(player)} ${player.nickname ?? ""} ${player.username ?? ""}`,
        ).includes(needle)),
  );
  const open = sorted.find((player) => player.id === openId);
  return (
    <div className="admin-page">
      <Link className="text-link back-link" to="/admin">
        <ChevronLeft size={16} aria-hidden="true" /> Ekipa
      </Link>
      <div className="page-heading admin-heading">
        <div>
          <h1>Zawodnicy</h1>
          <p>Status jest prywatny: widzisz go Ty i dany zawodnik.</p>
        </div>
        <Link className="button small primary" to="/admin/invites">
          <UserPlus size={16} aria-hidden="true" /> Zaproś
        </Link>
      </div>
      {players.isPending ? (
        <p role="status">Wczytujemy zawodników…</p>
      ) : players.isError ? (
        <div role="alert">
          <p>Nie udało się pobrać zawodników.</p>
          <button className="button" onClick={() => void players.refetch()}>
            Ponów
          </button>
        </div>
      ) : (
        <>
          <label className="admin-search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Szukaj zawodnika</span>
            <input
              type="search"
              value={query}
              placeholder="Szukaj po imieniu lub loginie"
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div
            className="filter-chips"
            role="group"
            aria-label="Pokaż zawodników"
          >
            {filters.map(({ value, label }) => {
              const total = sorted.filter((p) => matches(p, value)).length;
              if (value !== "all" && value !== filter && !total) return null;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label} <span className="chip-count">{total}</span>
                </button>
              );
            })}
          </div>
          {shown.length === 0 ? (
            <p className="admin-empty">Nikt nie pasuje do wyszukiwania.</p>
          ) : (
            <ul className="player-rows">
              {shown.map((player) => (
                <li
                  key={player.id}
                  data-testid={`player-${player.id}`}
                  data-blocked={!player.is_active || undefined}
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(player.id)}
                    aria-haspopup="dialog"
                  >
                    <span className="avatar" aria-hidden="true">
                      {initials(player.first_name, player.last_name)}
                    </span>
                    <span className="action-text">
                      <strong>{fullName(player)}</strong>
                      <small>
                        {[
                          player.nickname && `„${player.nickname}”`,
                          player.username ?? "Google",
                          player.role === "admin" && "organizator",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    <StatusChip player={player} />
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {open && (
        <PlayerSheet
          key={open.id}
          player={open}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function StatusChip({ player }: { player: AdminPlayer }) {
  return player.is_active ? (
    <span className="status-chip" data-status={player.priority_status}>
      {priorityLabel(player.priority_status)}
    </span>
  ) : (
    <span className="status-chip" data-status="blocked">
      Zablokowany
    </span>
  );
}

function PlayerSheet({
  player,
  onClose,
}: {
  player: AdminPlayer;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const settlements = useTeamSettlements();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [resetLink, setResetLink] = useState("");
  const [confirmBlock, setConfirmBlock] = useState(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const blockButton = useRef<HTMLButtonElement>(null);
  const confirmed = useRef(false);
  // The confirmation replaces the sheet content in the same dialog, so move
  // focus explicitly: to "Anuluj" when it opens, back to the trigger after.
  useEffect(() => {
    if (confirmBlock) cancelButton.current?.focus();
    else if (confirmed.current) blockButton.current?.focus();
    confirmed.current = confirmBlock;
  }, [confirmBlock]);
  const account = settlements.data?.find((a) => a.player_id === player.id);
  const name = fullName(player);

  async function action(run: () => Promise<void>) {
    setNotice("");
    setBusy(true);
    try {
      await run();
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function changePriority(priority: Priority) {
    if (priority === player.priority_status) return;
    await action(async () => {
      unwrap(
        await api.PATCH("/api/v1/admin/players/{player_id}", {
          params: { path: { player_id: player.id } },
          body: { priority_status: priority },
        }),
      );
      await Promise.all(
        [
          "admin-players",
          "meeting",
          "participation",
          "seat-offers",
          "next-meeting",
          "calendar",
          "me",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
    });
  }
  async function reset() {
    await action(async () => {
      const data = unwrap(
        await api.POST("/api/v1/admin/players/{player_id}/password-reset", {
          params: { path: { player_id: player.id } },
        }),
      );
      setResetLink(data.url);
    });
  }
  async function toggleBlock() {
    await action(async () => {
      unwrap(
        await api.PATCH("/api/v1/admin/players/{player_id}", {
          params: { path: { player_id: player.id } },
          body: { is_active: !player.is_active },
        }),
      );
      setConfirmBlock(false);
      await client.invalidateQueries({ queryKey: ["admin-players"] });
    });
  }

  if (confirmBlock)
    return (
      <ConfirmDialog
        title={player.is_active ? "Zablokować profil?" : "Odblokować profil?"}
        sheet
        busy={busy}
        onDismiss={() => setConfirmBlock(false)}
      >
        {notice && (
          <p className="form-error" role="alert">
            {notice}
          </p>
        )}
        <p>{name}</p>
        <p className="form-note">
          {player.is_active
            ? "Zawodnik zostanie wylogowany i utraci dostęp. Jego przyszłe miejsca, rezerwacje i oferty zostaną zwolnione. Historia i wyniki pozostają zachowane."
            : "Zawodnik będzie mógł ponownie zalogować się swoim hasłem."}
        </p>
        <div className="row-actions">
          <button
            ref={cancelButton}
            className="button"
            disabled={busy}
            onClick={() => setConfirmBlock(false)}
          >
            Anuluj
          </button>
          <button
            className="button primary"
            disabled={busy}
            onClick={() => void toggleBlock()}
          >
            Potwierdź
          </button>
        </div>
      </ConfirmDialog>
    );

  return (
    <ConfirmDialog
      title={name}
      className="player-sheet"
      sheet
      busy={busy}
      onDismiss={onClose}
    >
      <p className="sheet-subtitle">
        {player.username
          ? `Login: ${player.username}`
          : "Logowanie przez Google"}
        {" · "}
        {player.is_active ? "aktywny profil" : "profil zablokowany"}
        {player.role === "admin" ? " · organizator" : ""}
      </p>
      <div className="sheet-group">
        <span className="sheet-label" id="player-status-label">
          Status (prywatny)
        </span>
        <div
          className="segmented"
          role="group"
          aria-labelledby="player-status-label"
        >
          {priorities.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={player.priority_status === value}
              disabled={busy}
              onClick={() => void changePriority(value)}
            >
              {priorityLabel(value)}
            </button>
          ))}
        </div>
        <p className="sheet-hint">
          Pierwszeństwo przy zapisach do 24 h przed startem: założyciel,
          zawodnik, gość.
        </p>
      </div>
      <p className="form-notice" role="status">
        {notice}
      </p>
      <span className="sheet-label sheet-label-spaced">Podgląd</span>
      <ul className="action-list">
        <li>
          <Link to={`/admin/players/${player.id}/history`}>
            <span className="action-icon" aria-hidden="true">
              <CalendarCheck size={18} />
            </span>
            <span className="action-text">
              <strong>Historia obecności</strong>
              <small>Spotkania, zapisy i obecność tej osoby</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>
        <li>
          <Link to="/admin/settlements">
            <span className="action-icon" aria-hidden="true">
              <HandCoins size={18} />
            </span>
            <span className="action-text">
              <strong>Rozliczenia</strong>
              <small>
                {!account
                  ? "Brak opłat"
                  : account.due > 0
                    ? `Do zapłaty ${money(account.due)}`
                    : account.pending > 0
                      ? `Czeka na potwierdzenie ${money(account.pending)}`
                      : "Rozliczony"}
              </small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>
      </ul>
      <span className="sheet-label sheet-label-spaced">Dostęp</span>
      <ul className="action-list">
        {player.is_active && (
          <li>
            <button type="button" disabled={busy} onClick={() => void reset()}>
              <span className="action-icon" aria-hidden="true">
                <KeyRound size={18} />
              </span>
              <span className="action-text">
                <strong>Reset hasła</strong>
                <small>Jednorazowy link ważny 30 minut</small>
              </span>
            </button>
          </li>
        )}
        {player.role !== "admin" && (
          <li className={player.is_active ? "is-danger" : undefined}>
            <button
              ref={blockButton}
              type="button"
              disabled={busy}
              onClick={() => {
                setNotice("");
                setConfirmBlock(true);
              }}
            >
              <span className="action-icon" aria-hidden="true">
                <Ban size={18} />
              </span>
              <span className="action-text">
                <strong>{player.is_active ? "Zablokuj" : "Odblokuj"}</strong>
                <small>
                  {player.is_active
                    ? "Wyloguje i zwolni przyszłe miejsca"
                    : "Przywróci logowanie tym samym hasłem"}
                </small>
              </span>
            </button>
          </li>
        )}
      </ul>
      {resetLink && (
        <div className="share-box">
          <label className="form-field">
            Link do przekazania
            <input
              readOnly
              value={resetLink}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            type="button"
            className="button"
            onClick={() => void copyText(resetLink).then(setNotice)}
          >
            <Copy size={16} aria-hidden="true" /> Kopiuj
          </button>
          <p className="sheet-hint">
            Przekaż ten jednorazowy link zawodnikowi. Działa przez 30 minut.
          </p>
        </div>
      )}
      <button
        type="button"
        className="button sheet-close"
        disabled={busy}
        onClick={onClose}
      >
        Zamknij
      </button>
    </ConfirmDialog>
  );
}
