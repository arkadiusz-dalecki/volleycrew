import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";

export function useMeetingResults(meetingId: string, enabled = true) {
  return useQuery({
    queryKey: ["result", meetingId],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/v1/meetings/{meeting_id}/results", {
          params: { path: { meeting_id: meetingId } },
          signal,
        }),
      ),
    enabled,
    refetchInterval: 30_000,
  });
}
