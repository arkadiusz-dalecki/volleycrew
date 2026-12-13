import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, message, unwrap } from "../../lib/api/client";
import type { components } from "../../lib/api/schema";
import { debtNotice } from "../settlements/debtNoticeStore";

type Meeting = components["schemas"]["MeetingDetail"];
export type Participation = components["schemas"]["MyParticipation"];

/**
 * The player's own signup for one meeting: current state plus the declare,
 * offer and resignation actions. Shared by the Start card and the meeting
 * page so both follow the same seat, idempotency and debt-reminder rules.
 */
export function useParticipation(meeting: Meeting) {
  const client = useQueryClient();
  const own = useQuery({
    queryKey: ["participation", meeting.id],
    enabled: meeting.persisted,
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/meetings/{meeting_id}/my-participation", {
          params: { path: { meeting_id: meeting.id } },
          signal,
        }),
      ),
    refetchInterval: 30_000,
  });
  const settlements = useQuery({
    queryKey: ["settlements", "mine"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/me/settlements", { signal })),
    refetchInterval: 30_000,
  });
  function remindAboutDebt() {
    if (settlements.data?.reminder) debtNotice.show(settlements.data.due);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const pending = useRef<{
    declaration: "going" | "not-going";
    key: string;
    term: number;
    late: boolean;
  } | null>(null);
  const state = own.data;
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["meeting"] }),
      client.invalidateQueries({ queryKey: ["next-meeting"] }),
      client.invalidateQueries({ queryKey: ["calendar"] }),
      client.invalidateQueries({ queryKey: ["participation"] }),
      client.invalidateQueries({ queryKey: ["seat-offers"] }),
      client.invalidateQueries({ queryKey: ["preliminary-teams"] }),
    ]);
  }
  async function declare(declaration: "going" | "not-going") {
    setBusy(true);
    setError("");
    try {
      const persisted = meeting.persisted
        ? meeting
        : unwrap(
            await api.POST("/api/v1/meetings/resolve", {
              body: {
                schedule_version_id: meeting.schedule_version_id,
                source_date: meeting.source_date,
              },
            }),
          );
      const term = state?.term_version ?? persisted.term_version;
      const late =
        declaration === "not-going" && state?.cancellation_kind === "late";
      if (
        !pending.current ||
        pending.current.declaration !== declaration ||
        pending.current.term !== term ||
        pending.current.late !== late
      )
        pending.current = { declaration, term, late, key: crypto.randomUUID() };
      const result = await api.PUT(
        "/api/v1/meetings/{meeting_id}/my-declaration",
        {
          params: {
            path: { meeting_id: persisted.id },
            header: { "Idempotency-Key": pending.current.key },
          },
          body: { declaration, term_version: term, acknowledge_late: late },
        },
      );
      if (result.response.status >= 400 && result.response.status < 500)
        pending.current = null;
      const data = unwrap(result);
      pending.current = null;
      client.setQueryData(["participation", meeting.id], data.participation);
      client.setQueryData(["meeting", meeting.id], data.meeting);
      setConfirm(false);
      if (declaration === "going") remindAboutDebt();
      await refresh();
    } catch (e) {
      setError(message(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  async function respond(action: "accept" | "decline") {
    if (!state?.offer) return;
    setBusy(true);
    setError("");
    try {
      const params = {
        params: { path: { offer_id: state.offer.id } },
        body: { term_version: state.term_version },
      };
      unwrap(
        action === "accept"
          ? await api.POST("/api/v1/offers/{offer_id}/accept", params)
          : await api.POST("/api/v1/offers/{offer_id}/decline", params),
      );
      setConfirm(false);
      if (action === "accept") remindAboutDebt();
      await refresh();
    } catch (e) {
      setError(message(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  const closed =
    meeting.status !== "scheduled" || (!!state && !state.can_declare);
  const allocated = state?.declaration === "going";
  const deadline =
    state?.deadline ??
    new Date(new Date(meeting.starts_at).getTime() - 86400000).toISOString();
  return {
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
  };
}

/** Short status of the player's own signup, in everyday words. */
export function participationLabel(state: Participation | undefined) {
  if (!state || state.declaration !== "going")
    return state?.declaration === "not-going" ||
      state?.declaration === "withdrawn"
      ? "Nie grasz"
      : null;
  if (state.needs_reconfirmation) return "Potwierdź udział w nowym terminie";
  if (state.allocation === "seat") return "Grasz";
  if (state.offer?.state === "pending") return "Mamy dla Ciebie wolne miejsce";
  if (state.allocation === "reserved")
    return "Zwolniło się miejsce, organizator napisze do Ciebie";
  return `Rezerwa, ${state.position ?? "—"}. w kolejce`;
}

/** Explains a resignation before it is confirmed. */
export function resignationText(state: Participation | undefined) {
  return state?.cancellation_kind === "late"
    ? "Do gry zostało mniej niż 24 godziny. W prywatnej historii zostanie późna rezygnacja."
    : state?.cancellation_kind === "late_offer_exception"
      ? "Miejsce przyjęto z rezerwy w ostatnich 24 godzinach. Ta rezygnacja nie będzie oznaczona jako późna."
      : state?.cancellation_kind === "normal"
        ? "Zgłaszasz rezygnację co najmniej 24 godziny przed grą."
        : "Wycofasz zgłoszenie na ten termin, bez oznaczenia nieobecności.";
}

/** Polish plural of "wolne miejsce" for a free-seat count. */
export function freeSeats(count: number) {
  const tens = count % 100;
  const ones = count % 10;
  if (count === 1) return "1 wolne miejsce";
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14))
    return `${count} wolne miejsca`;
  return `${count} wolnych miejsc`;
}

export function shortDate(value: string, zone = "Europe/Warsaw") {
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "numeric",
  }).format(new Date(value));
}
