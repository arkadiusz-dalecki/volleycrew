import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Check,
  ChevronDown,
  CircleCheck,
  Copy,
  ExternalLink,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useAdminView } from "../auth/ViewMode";
import { api, message, unwrap } from "../../lib/api/client";
import type { components } from "../../lib/api/schema";
import { money } from "./money";
import {
  chargeDay,
  dayNumber,
  meetings,
  shortDay,
  weekdayShort,
} from "./format";
import "./settlements.css";

type Account = components["schemas"]["PlayerSettlements"];
type Charge = Account["charges"][number];
type Report = Account["reports"][number];
type Recipient = components["schemas"]["Recipient"];
type MyAccount = components["schemas"]["MySettlements"];
type Selection = components["schemas"]["ReportPayment"];
type Review = components["schemas"]["ReviewPayment"];

const reportStatus: Record<Report["status"], { label: string; tone: string }> =
  {
    paid: { label: "Opłacone", tone: "ok" },
    pending: { label: "Czeka na potwierdzenie", tone: "warn" },
    rejected: { label: "Odrzucone", tone: "danger" },
  };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function paidTotal(account: Account) {
  return account.reports.reduce(
    (total, report) => total + (report.status === "paid" ? report.amount : 0),
    0,
  );
}

function byDate(a: Charge, b: Charge) {
  return a.starts_at.localeCompare(b.starts_at);
}

function LoadState({
  query,
}: {
  query: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  };
}) {
  return (
    <>
      {query.isPending && <p role="status">Wczytujemy rozliczenia…</p>}
      {query.isError && (
        <p role="alert">
          {message(query.error)}{" "}
          <button className="button" onClick={() => void query.refetch()}>
            Ponów
          </button>
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Shared payment logic                                                */
/* ------------------------------------------------------------------ */

function usePayment(account: Account, admin: boolean) {
  const client = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const attempt = useRef<Selection | null>(null);
  const available = account.charges.filter((charge) => charge.due > 0);
  const chosen = available.filter((charge) =>
    selected.includes(charge.meeting_id),
  );
  const amount = chosen.reduce((total, charge) => total + charge.due, 0);
  const submit = useMutation({
    mutationFn: async (body: Selection) => {
      const response = admin
        ? await api.POST(
            "/api/v1/admin/settlements/players/{player_id}/payments",
            { params: { path: { player_id: account.player_id } }, body },
          )
        : await api.POST("/api/v1/me/settlements/payments", { body });
      if (!response.response.ok) unwrap(response);
    },
    onSuccess: async () => {
      setSelected([]);
      attempt.current = null;
      setOpen(false);
      setNotice(
        admin ? "Wpłata zapisana." : "Wpłata zgłoszona do potwierdzenia.",
      );
      await client.invalidateQueries({ queryKey: ["settlements"] });
    },
    onError: async () =>
      client.invalidateQueries({ queryKey: ["settlements"] }),
  });
  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }
  function openPayment() {
    setOpen(true);
    submit.reset();
  }
  function selectAll() {
    setSelected(available.map((charge) => charge.meeting_id));
  }
  function payAll() {
    selectAll();
    openPayment();
  }
  function report(event: FormEvent) {
    event.preventDefault();
    if (!amount || submit.isPending) return;
    setNotice("");
    const ids = chosen.map((charge) => charge.meeting_id);
    if (
      !attempt.current ||
      attempt.current.amount !== amount ||
      attempt.current.meeting_ids.join() !== ids.join()
    ) {
      attempt.current = { id: crypto.randomUUID(), amount, meeting_ids: ids };
    }
    submit.mutate(attempt.current);
  }
  return {
    available,
    chosen,
    amount,
    selected,
    toggle,
    selectAll,
    payAll,
    openPayment,
    report,
    submit,
    open,
    close: () => setOpen(false),
    notice,
  };
}

/* ------------------------------------------------------------------ */
/* Player view                                                         */
/* ------------------------------------------------------------------ */

export function SettlementsPage() {
  const query = useQuery({
    queryKey: ["settlements", "mine"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/me/settlements", { signal })),
    refetchInterval: 30_000,
  });
  const adminView = useAdminView();
  return (
    <div className="settlements-page">
      <div className="page-heading settlement-heading">
        <h1>Rozliczenia</h1>
        {adminView && (
          <Link className="button" to="/admin/settlements">
            Rozliczenia ekipy
          </Link>
        )}
      </div>
      <LoadState query={query} />
      {query.data && <PlayerAccount account={query.data} />}
    </div>
  );
}

function PlayerAccount({ account }: { account: MyAccount }) {
  const payment = usePayment(account, false);
  const due = [...payment.available].sort(byDate);
  const settled = account.charges
    .filter((charge) => charge.due === 0)
    .sort((a, b) => byDate(b, a));
  const partial =
    payment.chosen.length > 0 &&
    payment.chosen.length < payment.available.length;
  return (
    <div className="settlement-layout">
      <div className="settlement-main">
        <section className="settlement-hero" aria-label="Moje saldo">
          <dl className="settlement-hero-totals">
            <div className="settlement-hero-due">
              <dt>{account.due > 0 ? "Do zapłaty" : "Saldo"}</dt>
              <dd>{money(account.due)}</dd>
            </div>
            <div
              className="settlement-hero-chip"
              hidden={account.pending === 0 || undefined}
            >
              <dt>Czeka na potwierdzenie</dt>
              <dd>{money(account.pending)}</dd>
            </div>
            {account.credit > 0 && (
              <div className="settlement-hero-chip">
                <dt>Nadpłata</dt>
                <dd>{money(account.credit)}</dd>
              </div>
            )}
          </dl>
          {account.due > 0 ? (
            <p className="settlement-hero-meta">
              {meetings(due.length)}
              {account.oldest_due_at && (
                <> · najstarsze od {shortDay(account.oldest_due_at)}</>
              )}
            </p>
          ) : (
            <p className="settlement-hero-meta settlement-hero-done">
              <CircleCheck size={18} aria-hidden="true" />
              {account.pending > 0
                ? "Wpłata czeka na potwierdzenie organizatora."
                : "Wszystko rozliczone. Dzięki!"}
            </p>
          )}
          {account.reminder && (
            <p className="settlement-reminder-chip">
              Zaległość wymaga rozliczenia.
            </p>
          )}
          {payment.available.length > 0 && (
            <button
              type="button"
              className="button settlement-pay-all"
              disabled={payment.submit.isPending}
              onClickCapture={(event) => event.currentTarget.focus()}
              onClick={payment.payAll}
            >
              Zapłać wszystko · {money(account.due)}
            </button>
          )}
        </section>

        {due.length > 0 && (
          <section className="settlement-panel" aria-labelledby="charges-due">
            <div className="settlement-panel-head">
              <h2 id="charges-due">Do zapłaty</h2>
              {due.length > 1 && <small>zaznacz, by zapłacić część</small>}
            </div>
            <ChargeList
              label="Opłaty za spotkania"
              charges={due}
              selected={payment.selected}
              disabled={payment.submit.isPending}
              onToggle={payment.toggle}
            />
          </section>
        )}

        {partial && (
          <div className="settlement-dock">
            <p>
              <span>Wybrane: {meetings(payment.chosen.length)}</span>
              <strong>{money(payment.amount)}</strong>
            </p>
            <button
              type="button"
              className="button primary"
              disabled={payment.submit.isPending}
              onClickCapture={(event) => event.currentTarget.focus()}
              onClick={payment.openPayment}
            >
              Zapłać wybrane
            </button>
          </div>
        )}

        <p role="status" className="form-notice settlement-notice">
          {payment.notice}
        </p>
      </div>
      <aside className="settlement-side">
        <RecipientCard recipient={account.recipient} />
        {account.reports.length > 0 && (
          <section
            className="settlement-panel"
            aria-labelledby="payment-history"
          >
            <div className="settlement-panel-head">
              <h2 id="payment-history">Historia wpłat</h2>
            </div>
            <ReportList reports={account.reports} charges={account.charges} />
          </section>
        )}

        {settled.length > 0 && (
          <details className="settlement-panel settlement-settled">
            <summary>
              <span>Rozliczone spotkania</span>
              <span className="settlement-count">{settled.length}</span>
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <ChargeList label="Rozliczone spotkania" charges={settled} />
          </details>
        )}
      </aside>
      {payment.open && (
        <SettlementPaymentDialog
          amount={payment.amount}
          charges={payment.chosen}
          admin={false}
          recipient={account.recipient}
          busy={payment.submit.isPending}
          error={
            payment.submit.isError ? message(payment.submit.error) : undefined
          }
          onReport={payment.report}
          onClose={payment.close}
        />
      )}
    </div>
  );
}

function RecipientCard({ recipient }: { recipient?: Recipient | null }) {
  if (!recipient || (!recipient.blik_phone && !recipient.revolut_link))
    return null;
  return (
    <section
      className="settlement-panel settlement-recipient"
      aria-labelledby="payment-recipient"
    >
      <h2 id="payment-recipient">Dane do przelewu</h2>
      <dl>
        <div>
          <dt>Odbiorca</dt>
          <dd>{recipient.name}</dd>
        </div>
        {recipient.blik_phone && (
          <div>
            <dt>BLIK na telefon</dt>
            <dd className="settlement-method-value">{recipient.blik_phone}</dd>
          </div>
        )}
        {recipient.revolut_link && (
          <div>
            <dt>Revolut</dt>
            <dd className="settlement-method-link">
              <a
                href={recipient.revolut_link}
                target="_blank"
                rel="noopener noreferrer"
              >
                {recipient.revolut_link.replace(/^https?:\/\//, "")}
                <ExternalLink size={14} aria-hidden="true" />
                <span className="sr-only">(otwiera się w nowej karcie)</span>
              </a>
            </dd>
          </div>
        )}
      </dl>
      <p className="settlement-meta">
        Po przelewie zgłoś wpłatę przyciskiem „Zapłać”, a organizator ją
        potwierdzi.
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Lists                                                               */
/* ------------------------------------------------------------------ */

function DateBadge({ value }: { value: string }) {
  const date = new Date(value);
  return (
    <span className="settlement-date-badge" aria-hidden="true">
      <b>{dayNumber.format(date)}</b>
      <span>{weekdayShort.format(date).replace(".", "").toUpperCase()}</span>
    </span>
  );
}

function ChargeList({
  label,
  charges,
  selected,
  disabled = false,
  onToggle,
}: {
  label: string;
  charges: Charge[];
  selected?: string[];
  disabled?: boolean;
  onToggle?: (id: string) => void;
}) {
  return (
    <ul className="settlement-charges" aria-label={label}>
      {charges.map((charge) => {
        const day = chargeDay(charge.starts_at);
        const selectable = !!onToggle && charge.due > 0;
        const checked = selectable && !!selected?.includes(charge.meeting_id);
        const body = (
          <>
            <DateBadge value={charge.starts_at} />
            <span className="settlement-charge-text">
              <time dateTime={charge.starts_at}>{day}</time>
              <ChargeMeta charge={charge} />
            </span>
            <span className="settlement-amount">
              {money(charge.due > 0 ? charge.due : charge.amount)}
            </span>
          </>
        );
        return (
          <li
            key={charge.meeting_id}
            data-selected={checked || undefined}
            data-selectable={selectable || undefined}
          >
            {selectable ? (
              <button
                type="button"
                className="settlement-charge"
                data-charge-id={charge.meeting_id}
                aria-pressed={checked}
                disabled={disabled}
                onClick={() => onToggle(charge.meeting_id)}
              >
                <span className="settlement-check" aria-hidden="true">
                  <Check size={15} strokeWidth={3} />
                </span>
                <span className="sr-only">Wybierz opłatę za </span>
                {body}
              </button>
            ) : (
              <div className="settlement-charge">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ChargeMeta({ charge }: { charge: Charge }) {
  if (charge.due > 0) {
    const parts: ReactNode[] = [];
    if (charge.due !== charge.amount)
      parts.push(<span key="of">z {money(charge.amount)}</span>);
    if (charge.pending > 0)
      parts.push(
        <span key="pending">
          {money(charge.pending)} czeka na potwierdzenie
        </span>,
      );
    if (charge.paid > 0)
      parts.push(<span key="paid">{money(charge.paid)} opłacone</span>);
    return parts.length ? (
      <span className="settlement-meta">
        {parts.map((part, index) => (
          <span key={index}>
            {index > 0 && " · "}
            {part}
          </span>
        ))}
      </span>
    ) : null;
  }
  return (
    <span className="settlement-meta">
      {charge.pending > 0 ? (
        <span className="settlement-chip" data-tone="warn">
          Czeka na potwierdzenie
          {charge.pending !== charge.amount && <> {money(charge.pending)}</>}
        </span>
      ) : charge.paid > 0 ? (
        <span className="settlement-chip" data-tone="ok">
          Opłacone
          {charge.paid !== charge.amount && <> {money(charge.paid)}</>}
        </span>
      ) : (
        <span className="settlement-chip" data-tone="ok">
          Rozliczone
        </span>
      )}
    </span>
  );
}

function reportScope(report: Report, charges: Charge[]) {
  if (report.meeting_ids.length === 1) {
    const charge = charges.find(
      (item) => item.meeting_id === report.meeting_ids[0],
    );
    if (charge) return `za ${shortDay(charge.starts_at)}`;
  }
  return report.meeting_ids.length
    ? `za ${meetings(report.meeting_ids.length)}`
    : "";
}

function ReportList({
  reports,
  charges,
}: {
  reports: Report[];
  charges: Charge[];
}) {
  return (
    <ul className="settlement-reports">
      {reports.map((item) => {
        const state = reportStatus[item.status];
        const scope = reportScope(item, charges);
        return (
          <li key={item.id}>
            <div className="settlement-report-text">
              <p className="settlement-report-description">
                <strong>{money(item.amount)}</strong> ·{" "}
                {shortDay(item.created_at)}
                <span className="sr-only"> · {state.label}</span>
              </p>
              {scope && <p className="settlement-meta">{scope}</p>}
              {item.reason && (
                <p className="settlement-reason">Powód: {item.reason}</p>
              )}
            </div>
            <span
              className="settlement-chip"
              data-tone={state.tone}
              aria-hidden="true"
            >
              {item.status === "pending" ? "Czeka" : state.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Admin view                                                          */
/* ------------------------------------------------------------------ */

export function AdminSettlementsPage() {
  const query = useQuery({
    queryKey: ["settlements", "admin"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/admin/settlements", { signal })),
    refetchInterval: 30_000,
  });
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [notice, setNotice] = useState("");
  const accounts = useMemo(
    () =>
      query.data
        ?.filter((account) => account.charges.length || account.reports.length)
        .sort(
          (a, b) =>
            b.due - a.due ||
            b.pending - a.pending ||
            a.name.localeCompare(b.name, "pl"),
        ),
    [query.data],
  );
  const open = accounts?.filter(
    (account) => account.due > 0 || account.pending > 0,
  );
  const shown = filter === "open" ? open : accounts;
  return (
    <div className="settlements-page">
      <div className="page-heading">
        <h1>Rozliczenia ekipy</h1>
      </div>
      <LoadState query={query} />
      {accounts?.length === 0 && (
        <p className="settlement-empty">Brak opłat i wpłat do rozliczenia.</p>
      )}
      {!!accounts?.length && (
        <div className="settlement-layout settlement-layout-admin">
          <aside className="settlement-side">
            <TeamTotals accounts={accounts} />
          </aside>
          <div className="settlement-main">
            <PendingInbox accounts={accounts} onNotice={setNotice} />
            <p role="status" className="form-notice settlement-notice">
              {notice}
            </p>
            <div
              className="settlement-filter"
              role="group"
              aria-label="Pokaż osoby"
            >
              <button
                type="button"
                aria-pressed={filter === "open"}
                onClick={() => setFilter("open")}
              >
                Do rozliczenia <span className="tab-count">{open?.length}</span>
              </button>
              <button
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                Wszyscy <span className="tab-count">{accounts.length}</span>
              </button>
            </div>
            {shown?.length === 0 ? (
              <p className="settlement-panel settlement-empty">
                <CircleCheck size={20} aria-hidden="true" /> Wszyscy rozliczeni.
              </p>
            ) : (
              <ul
                className="settlement-panel settlement-people"
                aria-label="Osoby"
              >
                {shown?.map((account) => (
                  <PersonRow key={account.player_id} account={account} />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TeamTotals({ accounts }: { accounts: Account[] }) {
  const totals = accounts.reduce(
    (total, account) => ({
      due: total.due + account.due,
      pending: total.pending + account.pending,
      paid: total.paid + paidTotal(account),
    }),
    { due: 0, pending: 0, paid: 0 },
  );
  return (
    <dl className="settlement-stats" aria-label="Podsumowanie rozliczeń">
      <div data-highlight={totals.pending > 0 || undefined}>
        <dt>Do potwierdzenia</dt>
        <dd>{money(totals.pending)}</dd>
      </div>
      <div>
        <dt>Do odebrania</dt>
        <dd>{money(totals.due)}</dd>
      </div>
      <div>
        <dt>Wpłacono</dt>
        <dd>{money(totals.paid)}</dd>
      </div>
    </dl>
  );
}

function PendingInbox({
  accounts,
  onNotice,
}: {
  accounts: Account[];
  onNotice: (value: string) => void;
}) {
  const items = accounts.flatMap((account) =>
    account.reports
      .filter((report) => report.status === "pending")
      .map((report) => ({ account, report })),
  );
  if (!items.length) return null;
  return (
    <section className="settlement-inbox" aria-labelledby="pending-payments">
      <div className="settlement-panel-head">
        <h2 id="pending-payments">Nowe wpłaty</h2>
        <span className="settlement-count" data-tone="warn">
          {items.length}
        </span>
      </div>
      <ul>
        {items.map(({ account, report }) => (
          <InboxItem
            key={report.id}
            account={account}
            report={report}
            onNotice={onNotice}
          />
        ))}
      </ul>
    </section>
  );
}

function InboxItem({
  account,
  report,
  onNotice,
}: {
  account: Account;
  report: Report;
  onNotice: (value: string) => void;
}) {
  const client = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const review = useMutation({
    mutationFn: async (body: Review) => {
      const result = await api.POST(
        "/api/v1/admin/settlements/payments/{report_id}",
        { params: { path: { report_id: report.id } }, body },
      );
      if (!result.response.ok) unwrap(result);
    },
    onSuccess: async () => {
      onNotice("Zapisano decyzję o wpłacie.");
      await client.invalidateQueries({ queryKey: ["settlements"] });
    },
    onError: async () =>
      client.invalidateQueries({ queryKey: ["settlements"] }),
  });
  const scope = reportScope(report, account.charges);
  return (
    <li className="settlement-inbox-item" aria-label={account.name}>
      <div className="settlement-inbox-head">
        <span className="settlement-avatar" aria-hidden="true">
          {initials(account.name)}
        </span>
        <span className="settlement-person-text">
          <strong>{account.name}</strong>
          <span className="settlement-meta">
            zgłoszono {shortDay(report.created_at)}
            {scope && ` · ${scope}`}
          </span>
        </span>
        <span className="settlement-amount">{money(report.amount)}</span>
      </div>
      {!rejecting ? (
        <div className="settlement-inbox-actions">
          <button
            type="button"
            className="button primary"
            disabled={review.isPending}
            aria-label="Potwierdź wpływ"
            onClick={() => review.mutate({ status: "paid" })}
          >
            <Check size={16} aria-hidden="true" /> Potwierdź
          </button>
          <button
            type="button"
            className="button"
            disabled={review.isPending}
            onClick={() => {
              setRejecting(true);
              setReason("");
            }}
            aria-label="Odrzuć zgłoszenie"
          >
            Odrzuć
          </button>
        </div>
      ) : (
        <form
          className="settlement-review-form"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) review.mutate({ status: "rejected", reason });
          }}
        >
          <label className="form-field">
            Powód odrzucenia
            <textarea
              name="reason"
              value={reason}
              maxLength={500}
              required
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="settlement-inbox-actions">
            <button className="button primary" disabled={review.isPending}>
              Potwierdź odrzucenie
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setRejecting(false)}
            >
              Anuluj
            </button>
          </div>
        </form>
      )}
      {review.isError && <p role="alert">{message(review.error)}</p>}
    </li>
  );
}

function PersonRow({ account }: { account: Account }) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const nameId = useId();
  const detailsId = useId();
  const dueCount = account.charges.filter((charge) => charge.due > 0).length;
  const meta =
    account.due > 0
      ? `${meetings(dueCount)}${account.oldest_due_at ? ` · od ${shortDay(account.oldest_due_at)}` : ""}`
      : account.pending > 0
        ? "wpłata do potwierdzenia"
        : "rozliczone";
  return (
    <li className="settlement-person" data-expanded={expanded || undefined}>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-labelledby={nameId}
          aria-describedby={detailsId}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="settlement-avatar" aria-hidden="true">
            {initials(account.name)}
          </span>
          <span className="settlement-person-text">
            <span className="settlement-person-name" id={nameId}>
              {account.name}
            </span>
            <span className="settlement-meta" id={detailsId}>
              {meta}
              <span className="sr-only">
                {" "}
                · do zapłaty {money(account.due)}
                {account.reminder ? " · zaległość" : ""}
                {account.pending > 0 ? " · wpłata zgłoszona" : ""}
              </span>
            </span>
          </span>
          <span className="settlement-person-amount">
            <span className="settlement-amount">{money(account.due)}</span>
            {account.reminder ? (
              <span className="settlement-chip" data-tone="danger">
                Zaległość
              </span>
            ) : account.pending > 0 ? (
              <span className="settlement-chip" data-tone="warn">
                Zgłoszone
              </span>
            ) : null}
          </span>
          <ChevronDown
            className="settlement-chevron"
            size={20}
            aria-hidden="true"
          />
        </button>
      </h3>
      <div id={panelId} hidden={!expanded} className="settlement-person-panel">
        {expanded && <AdminAccount account={account} />}
      </div>
    </li>
  );
}

function AdminAccount({ account }: { account: Account }) {
  const payment = usePayment(account, true);
  const due = [...payment.available].sort(byDate);
  const settled = account.charges
    .filter((charge) => charge.due === 0)
    .sort((a, b) => byDate(b, a));
  return (
    <>
      <dl className="settlement-person-totals">
        <div>
          <dt>Do zapłaty</dt>
          <dd>{money(account.due)}</dd>
        </div>
        <div>
          <dt>Czeka na potwierdzenie</dt>
          <dd>{money(account.pending)}</dd>
        </div>
        <div>
          <dt>Wpłacono</dt>
          <dd>{money(paidTotal(account))}</dd>
        </div>
        {account.credit > 0 && (
          <div>
            <dt>Nadpłata</dt>
            <dd>{money(account.credit)}</dd>
          </div>
        )}
      </dl>
      {due.length > 0 && (
        <>
          <div className="settlement-subhead">
            <h4>Do zapłaty</h4>
            {payment.chosen.length < due.length && (
              <button
                type="button"
                className="text-link"
                onClick={payment.selectAll}
              >
                Zaznacz wszystkie
              </button>
            )}
          </div>
          <ChargeList
            label={`Opłaty: ${account.name}`}
            charges={due}
            selected={payment.selected}
            disabled={payment.submit.isPending}
            onToggle={payment.toggle}
          />
          <button
            type="button"
            className="button primary settlement-open-payment"
            disabled={payment.submit.isPending || payment.amount === 0}
            onClickCapture={(event) => event.currentTarget.focus()}
            onClick={payment.openPayment}
          >
            {payment.amount > 0
              ? `Zapisz wpłatę · ${money(payment.amount)}`
              : "Zaznacz opłaty, aby zapisać wpłatę"}
          </button>
        </>
      )}
      <p role="status" className="form-notice settlement-notice">
        {payment.notice}
      </p>
      {account.reports.length > 0 && (
        <>
          <div className="settlement-subhead">
            <h4>Historia wpłat</h4>
          </div>
          <ReportList reports={account.reports} charges={account.charges} />
        </>
      )}
      {settled.length > 0 && (
        <details className="settlement-settled">
          <summary>
            <span>Rozliczone spotkania</span>
            <span className="settlement-count">{settled.length}</span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <ChargeList label={`Rozliczone: ${account.name}`} charges={settled} />
        </details>
      )}
      {payment.open && (
        <SettlementPaymentDialog
          amount={payment.amount}
          charges={payment.chosen}
          admin
          busy={payment.submit.isPending}
          error={
            payment.submit.isError ? message(payment.submit.error) : undefined
          }
          onReport={payment.report}
          onClose={payment.close}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Payment sheet                                                       */
/* ------------------------------------------------------------------ */

function SettlementPaymentDialog({
  amount,
  charges,
  admin,
  recipient,
  busy,
  error,
  onReport,
  onClose,
}: {
  amount: number;
  charges: Charge[];
  admin: boolean;
  recipient?: Recipient | null;
  busy: boolean;
  error?: string;
  onReport: (event: FormEvent) => void;
  onClose: () => void;
}) {
  const [confirmClose, setConfirmClose] = useState(false);
  const summary = useRef<HTMLParagraphElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const closeDescription = useId();
  useEffect(() => {
    if (confirmClose) continueButton.current?.focus();
    else summary.current?.focus();
  }, [confirmClose]);

  function requestClose() {
    if (admin || confirmClose) onClose();
    else setConfirmClose(true);
  }
  const scope =
    charges.length === 1
      ? `za ${shortDay(charges[0]!.starts_at)}`
      : charges.length === 2
        ? `za ${shortDay(charges[0]!.starts_at)} i ${shortDay(charges[1]!.starts_at)}`
        : `za ${meetings(charges.length)}`;
  return (
    <ConfirmDialog
      className="settlement-sheet"
      sheet
      title={
        confirmClose
          ? "Zamknąć bez zgłoszenia?"
          : admin
            ? "Zapisz wpłatę"
            : "Płatność"
      }
      busy={busy}
      onDismiss={requestClose}
    >
      {confirmClose ? (
        <>
          <p id={closeDescription}>
            Możesz wrócić do płatności albo zamknąć okno i zgłosić wpłatę
            później.
          </p>
          <div className="row-actions">
            <button
              type="button"
              className="button primary"
              ref={continueButton}
              aria-describedby={closeDescription}
              onClick={() => setConfirmClose(false)}
            >
              Wróć do płatności
            </button>
            <button type="button" className="button" onClick={onClose}>
              Zamknij bez zgłoszenia
            </button>
          </div>
        </>
      ) : (
        <form
          className="settlement-payment-panel"
          method="post"
          onSubmit={onReport}
        >
          <div className="settlement-payment-summary">
            <p
              className="settlement-payment-amount"
              tabIndex={-1}
              ref={summary}
            >
              <span>{admin ? "Kwota wpłaty" : "Kwota do przelania"}</span>{" "}
              <strong>{money(amount)}</strong>
            </p>
            {charges.length > 0 && (
              <p className="settlement-meta">
                {scope}
                {recipient && (
                  <>
                    {" "}
                    · odbiorca <strong>{recipient.name}</strong>
                  </>
                )}
              </p>
            )}
          </div>
          {!admin && recipient && <PaymentMethods recipient={recipient} />}
          {!admin && (
            <ol className="settlement-steps">
              <li>Przelej kwotę BLIK-iem lub Revolutem.</li>
              <li>Wróć tutaj i kliknij „Zgłoś wpłatę”.</li>
              <li>Organizator potwierdzi wpływ.</li>
            </ol>
          )}
          {admin && (
            <p className="settlement-meta">
              Zapisz wpłatę otrzymaną gotówką lub przelewem. Opłaty od razu
              zostaną oznaczone jako opłacone.
            </p>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="settlement-payment-submit">
            <button
              type="submit"
              className="button primary"
              disabled={busy || !amount}
            >
              {admin ? "Zapisz wpłatę" : "Zgłoś wpłatę"}
            </button>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={requestClose}
            >
              Zamknij
            </button>
          </div>
        </form>
      )}
    </ConfirmDialog>
  );
}

function PaymentMethods({ recipient }: { recipient: Recipient }) {
  const id = useId();
  const phone = recipient.blik_phone;
  const [feedback, setFeedback] = useState("");
  const value = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  async function copy(number: string) {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(number);
      setFeedback("Numer skopiowany.");
    } catch {
      setFeedback("Skopiuj ręcznie numer wyświetlony powyżej.");
    }
    timer.current = setTimeout(() => setFeedback(""), 2500);
  }
  useEffect(() => {
    const element = value.current;
    if (!element || !phone || !("CommandEvent" in window)) return;
    const listener = () => void copy(phone);
    element.addEventListener("command", listener);
    return () => element.removeEventListener("command", listener);
  }, [phone]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!phone && !recipient.revolut_link) return null;
  return (
    <div className="settlement-payment-methods">
      {phone && (
        <div className="settlement-method">
          <p>
            <span className="settlement-method-label">BLIK na telefon</span>
            <span className="settlement-method-value" ref={value} id={id}>
              {phone}
            </span>
          </p>
          <button
            type="button"
            className="button"
            aria-label="Kopiuj numer BLIK"
            {...{ command: "--copy", commandfor: id }}
            onClick={() => {
              if (!("CommandEvent" in window)) void copy(phone);
            }}
          >
            <Copy size={16} aria-hidden="true" /> Kopiuj
          </button>
        </div>
      )}
      {recipient.revolut_link && (
        <div className="settlement-method">
          <p>
            <span className="settlement-method-label">Revolut</span>
            <span className="settlement-method-link">
              {recipient.revolut_link.replace(/^https?:\/\//, "")}
            </span>
          </p>
          <a
            className="button"
            href={recipient.revolut_link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Otwórz Revolut"
          >
            <ExternalLink size={16} aria-hidden="true" /> Otwórz
          </a>
        </div>
      )}
      <p role="status" className="settlement-copy-notice">
        {feedback}
      </p>
    </div>
  );
}
