import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronRight,
  HandCoins,
  Link2,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api, unwrap } from "../../lib/api/client";
import { money } from "../settlements/money";
import {
  useAdminInvites,
  useAdminPlayers,
  useTeamSettlements,
} from "./queries";
import "./admin.css";

const shortDate = (value: string, zone: string) =>
  new Intl.DateTimeFormat("pl-PL", {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "numeric",
  }).format(new Date(value));

function count(value: number, one: string, few: string, many: string) {
  const last = value % 10;
  const teen = value % 100 >= 12 && value % 100 <= 14;
  return `${value} ${value === 1 ? one : last >= 2 && last <= 4 && !teen ? few : many}`;
}

export function AdminHome() {
  const players = useAdminPlayers();
  const invites = useAdminInvites();
  const settlements = useTeamSettlements();
  const next = useQuery({
    queryKey: ["next-meeting"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/meetings/next", { signal })),
    refetchInterval: 30_000,
  });

  const pendingReports =
    settlements.data?.flatMap((account) =>
      account.reports
        .filter((report) => report.status === "pending")
        .map((report) => ({ name: account.name, amount: report.amount })),
    ) ?? [];
  const pendingAmount = pendingReports.reduce((sum, r) => sum + r.amount, 0);
  const debtors = settlements.data?.filter((account) => account.due > 0) ?? [];
  const due = debtors.reduce((sum, account) => sum + account.due, 0);
  const active = players.data?.filter((p) => p.is_active) ?? [];
  const guests = active.filter((p) => p.priority_status === "guest").length;
  const blocked = (players.data?.length ?? 0) - active.length;
  const activeInvites =
    invites.data?.filter((invite) => !invite.revoked_at).length ?? 0;

  const rows: {
    to: string;
    icon: LucideIcon;
    title: string;
    detail: string;
    badge?: number;
  }[] = [
    {
      to: "/admin/players",
      icon: Users,
      title: "Zawodnicy",
      detail: players.data
        ? [
            count(active.length, "osoba", "osoby", "osób"),
            guests ? count(guests, "gość", "gości", "gości") : "",
            blocked
              ? count(blocked, "zablokowany", "zablokowanych", "zablokowanych")
              : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : "Status, historia obecności, dostęp",
    },
    {
      to: "/admin/invites",
      icon: Link2,
      title: "Zaproszenia",
      detail: invites.data
        ? activeInvites
          ? count(
              activeInvites,
              "aktywny link",
              "aktywne linki",
              "aktywnych linków",
            )
          : "Brak aktywnych linków"
        : "Linki do dołączenia do ekipy",
    },
    {
      to: "/admin/settlements",
      icon: HandCoins,
      title: "Rozliczenia ekipy",
      detail: "Wpłaty, zaległości, korekty kosztów",
      badge: pendingReports.length,
    },
    {
      to: "/calendar",
      icon: CalendarDays,
      title: "Serie i terminy",
      detail: "Dodaj spotkanie, zaplanuj lub zmień serię",
    },
  ];

  return (
    <div className="admin-page">
      <div className="page-heading">
        <h1>Ekipa</h1>
        <p>Wszystko, czym zarządzasz jako organizator, w jednym miejscu.</p>
      </div>
      {pendingReports.length > 0 && (
        <section className="admin-hero" aria-labelledby="admin-pending">
          <span className="admin-hero-label">Do potwierdzenia</span>
          <h2 id="admin-pending">
            {count(
              pendingReports.length,
              "nowa wpłata",
              "nowe wpłaty",
              "nowych wpłat",
            )}{" "}
            · {money(pendingAmount)}
          </h2>
          <p>{[...new Set(pendingReports.map((r) => r.name))].join(", ")}</p>
          <Link className="button admin-hero-action" to="/admin/settlements">
            Przejdź do rozliczeń ekipy
          </Link>
        </section>
      )}
      <dl className="admin-tiles">
        <div data-tone={due > 0 ? "warn" : undefined}>
          <dt>Zaległości</dt>
          <dd>{settlements.data ? money(due) : "—"}</dd>
          <dd className="admin-tile-note">
            {settlements.data
              ? debtors.length
                ? count(debtors.length, "osoba", "osoby", "osób")
                : "Wszyscy rozliczeni"
              : settlements.isError
                ? "Nie udało się pobrać"
                : "Wczytujemy…"}
          </dd>
        </div>
        <div>
          <dt>Następne spotkanie</dt>
          <dd>
            {next.data
              ? shortDate(next.data.starts_at, next.data.timezone)
              : "—"}
          </dd>
          <dd className="admin-tile-note">
            {next.data
              ? `${next.data.participant_count}/${next.data.capacity} zapisanych`
              : next.isPending
                ? "Wczytujemy…"
                : "Brak terminu"}
          </dd>
        </div>
      </dl>
      <h2 className="admin-section-title">Zarządzaj</h2>
      <ul className="action-list admin-menu">
        {rows.map(({ to, icon: Icon, title, detail, badge }) => (
          <li key={to}>
            <Link to={to}>
              <span className="action-icon" aria-hidden="true">
                <Icon size={19} />
              </span>
              <span className="action-text">
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
              {!!badge && (
                <span className="nav-count">
                  {badge}
                  <span className="sr-only"> do potwierdzenia</span>
                </span>
              )}
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
