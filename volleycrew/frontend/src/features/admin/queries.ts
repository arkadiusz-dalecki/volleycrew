import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";

export function useAdminPlayers() {
  return useQuery({
    queryKey: ["admin-players"],
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/players")),
  });
}

export function useAdminInvites() {
  return useQuery({
    queryKey: ["admin-invites"],
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/invites")),
  });
}

export function useTeamSettlements() {
  return useQuery({
    queryKey: ["settlements", "admin"],
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/v1/admin/settlements", { signal })),
    refetchInterval: 30_000,
  });
}

export type AdminPlayer = NonNullable<
  ReturnType<typeof useAdminPlayers>["data"]
>[number];

export type Priority = AdminPlayer["priority_status"];

/** Clipboard with a readable fallback message when the browser refuses. */
export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return "Link skopiowany.";
  } catch {
    return "Zaznacz i skopiuj link z pola powyżej.";
  }
}
