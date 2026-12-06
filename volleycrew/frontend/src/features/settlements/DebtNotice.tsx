import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { money } from "./money";
import { debtNotice } from "./debtNoticeStore";

/** Shown after a signup when the player has an overdue balance. */
export function DebtNoticeDialog() {
  const due = useSyncExternalStore(debtNotice.subscribe, debtNotice.get);
  if (due === null) return null;
  return (
    <ConfirmDialog
      title="Masz zaległe rozliczenia"
      onDismiss={debtNotice.clear}
    >
      <p>
        Zapis przyjęty. Do zapłaty masz <strong>{money(due)}</strong>. Rozlicz
        się z organizatorem przed grą.
      </p>
      <div className="participation-actions">
        <Link className="button" to="/settlements" onClick={debtNotice.clear}>
          Przejdź do rozliczeń
        </Link>
        <button className="button primary" autoFocus onClick={debtNotice.clear}>
          OK, rozumiem
        </button>
      </div>
    </ConfirmDialog>
  );
}
