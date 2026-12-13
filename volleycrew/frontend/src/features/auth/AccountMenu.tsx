import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, History, LogOut, UserRound } from "lucide-react";
import { InstallApp } from "../install/InstallApp";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { initials, priorityLabel } from "./labels";
import { useSession } from "./useSession";
import { useViewMode } from "./ViewMode";

/**
 * Account menu under the avatar: profile, attendance history, app install and
 * logout for everyone, plus the view switch for organizers.
 */
export function AccountMenu({
  busy,
  onLogout,
}: {
  busy: boolean;
  onLogout: () => void;
}) {
  const session = useSession();
  const { playerView, setPlayerView } = useViewMode();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const me = session.data;
  if (!me) return null;
  const admin = me.role === "admin";
  function choose(player: boolean) {
    setPlayerView(player);
    setOpen(false);
    if (player && location.pathname.startsWith("/admin")) void navigate("/");
  }
  return (
    <>
      <button
        type="button"
        className="account-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {admin && (
          <span className="mode-pill" data-player={playerView || undefined}>
            <span className="mode-dot" aria-hidden="true" />
            {playerView ? "Widok zawodnika" : "Organizator"}
          </span>
        )}
        <span className="avatar" aria-hidden="true">
          {initials(me.first_name, me.last_name)}
        </span>
        <span className="sr-only">Menu konta</span>
      </button>
      {open && (
        <ConfirmDialog
          title={`${me.first_name} ${me.last_name}`}
          className="account-sheet"
          sheet
          onDismiss={() => setOpen(false)}
        >
          <p className="sheet-subtitle">
            {me.username ? `${me.username} · ` : ""}
            {priorityLabel(me.priority_status)}
          </p>
          {admin && (
            <div className="sheet-group">
              <span className="sheet-label" id="view-mode-label">
                Widok aplikacji
              </span>
              <div
                className="segmented"
                role="group"
                aria-labelledby="view-mode-label"
              >
                <button
                  type="button"
                  aria-pressed={!playerView}
                  onClick={() => choose(false)}
                >
                  Administrator
                </button>
                <button
                  type="button"
                  aria-pressed={playerView}
                  onClick={() => choose(true)}
                >
                  Użytkownik
                </button>
              </div>
              <p className="sheet-hint">
                „Użytkownik” pokazuje aplikację tak, jak widzi ją reszta ekipy.
              </p>
            </div>
          )}
          <ul className="action-list">
            <li>
              <Link to="/profile" onClick={() => setOpen(false)}>
                <span className="action-icon" aria-hidden="true">
                  <UserRound size={18} />
                </span>
                <span className="action-text">
                  <strong>Mój profil</strong>
                  <small>Dane, hasło, logowanie Google</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link to="/profile#historia" onClick={() => setOpen(false)}>
                <span className="action-icon" aria-hidden="true">
                  <History size={18} />
                </span>
                <span className="action-text">
                  <strong>Moja historia obecności</strong>
                  <small>Widoczna tylko dla Ciebie i organizatora</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
            <li>
              <button type="button" disabled={busy} onClick={onLogout}>
                <span className="action-icon" aria-hidden="true">
                  <LogOut size={18} />
                </span>
                <span className="action-text">
                  <strong>Wyloguj</strong>
                </span>
              </button>
            </li>
          </ul>
          <InstallApp />
          <button
            type="button"
            className="button sheet-close"
            onClick={() => setOpen(false)}
          >
            Zamknij
          </button>
        </ConfirmDialog>
      )}
    </>
  );
}
