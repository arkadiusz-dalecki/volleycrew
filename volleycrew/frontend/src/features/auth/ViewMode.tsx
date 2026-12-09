import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { rememberUsername } from "./rememberedUsername";
import { useSession } from "./useSession";

const ViewModeContext = createContext({
  playerView: false,
  setPlayerView: (_value: boolean) => {
    void _value;
  },
});

export function ViewModeProvider({ children }: { children: ReactNode }) {
  const { data: me } = useSession();
  const storageKey = `volleycrew:view:${me?.id ?? "anonymous"}`;
  const [playerView, setPlayerView] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === "player";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, playerView ? "player" : "admin");
    } catch {
      /* The switch also works with storage disabled. */
    }
  }, [storageKey, playerView]);
  useEffect(() => {
    if (me) rememberUsername(me.username ?? "");
  }, [me]);
  return (
    <ViewModeContext.Provider value={{ playerView, setPlayerView }}>
      {children}
    </ViewModeContext.Provider>
  );
}

// This module keeps the view context and its consumer together.
// eslint-disable-next-line react-refresh/only-export-components
export function useAdminView() {
  const session = useSession();
  const { playerView } = useContext(ViewModeContext);
  return session.data?.role === "admin" && !playerView;
}

// This module keeps the view context and its consumer together.
// eslint-disable-next-line react-refresh/only-export-components
export function useViewMode() {
  return useContext(ViewModeContext);
}
