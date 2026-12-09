import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Copy, Plus, Share2 } from "lucide-react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { api, message, unwrap } from "../../lib/api/client";
import { copyText, useAdminInvites } from "./queries";
import "./admin.css";

const day = (value: string) =>
  new Date(value).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function AdminInvites() {
  const invites = useAdminInvites();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [created, setCreated] = useState<{ id: string; url: string } | null>(
    null,
  );
  const [sheetNotice, setSheetNotice] = useState("");

  async function action(run: () => Promise<void>, onError = setNotice) {
    setNotice("");
    setSheetNotice("");
    setBusy(true);
    try {
      await run();
    } catch (e) {
      onError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function createInvite() {
    await action(async () => {
      const data = unwrap(await api.POST("/api/v1/admin/invites"));
      setCreated({ id: data.id, url: data.url });
      await client.invalidateQueries({ queryKey: ["admin-invites"] });
    });
  }
  async function revoke(id: string, fromSheet = false) {
    await action(
      async () => {
        unwrap(
          await api.POST("/api/v1/admin/invites/{invite_id}/revoke", {
            params: { path: { invite_id: id } },
          }),
        );
        if (created?.id === id) setCreated(null);
        setNotice("Link unieważniony. Nikt już przez niego nie dołączy.");
        await client.invalidateQueries({ queryKey: ["admin-invites"] });
      },
      fromSheet ? setSheetNotice : setNotice,
    );
  }
  async function share(url: string) {
    try {
      await navigator.share({
        title: "Dołącz do ekipy Volleycrew",
        url,
      });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setSheetNotice(await copyText(url));
    }
  }
  const canShare = typeof navigator.share === "function";
  const sorted = [...(invites.data ?? [])].sort(
    (a, b) =>
      Number(!!a.revoked_at) - Number(!!b.revoked_at) ||
      b.created_at.localeCompare(a.created_at),
  );

  return (
    <div className="admin-page">
      <Link className="text-link back-link" to="/admin">
        <ChevronLeft size={16} aria-hidden="true" /> Ekipa
      </Link>
      <div className="page-heading">
        <h1>Zaproszenia</h1>
        <p>
          Jeden link możesz wysłać wielu osobom. Działa, dopóki go nie
          unieważnisz. Nowe osoby dołączają ze statusem „Gość”.
        </p>
      </div>
      <button
        className="button primary admin-wide-button"
        onClick={() => void createInvite()}
        disabled={busy}
      >
        <Plus size={18} aria-hidden="true" /> Utwórz link z zaproszeniem
      </button>
      <p className="form-notice" role="status">
        {notice}
      </p>
      <h2 className="admin-section-title">Linki</h2>
      {invites.isPending ? (
        <p role="status">Wczytujemy zaproszenia…</p>
      ) : invites.isError ? (
        <div role="alert">
          <p>Nie udało się pobrać zaproszeń.</p>
          <button className="button" onClick={() => void invites.refetch()}>
            Ponów
          </button>
        </div>
      ) : sorted.length === 0 ? (
        <p className="admin-empty">Nie masz jeszcze żadnego linku.</p>
      ) : (
        <ul className="invite-rows">
          {sorted.map((invite) => (
            <li key={invite.id} data-testid={`invite-${invite.id}`}>
              <span className="action-text">
                <strong>Utworzony {day(invite.created_at)}</strong>
                <small>
                  {invite.revoked_at
                    ? `Unieważnione ${day(invite.revoked_at)}`
                    : "Aktywne · działa, dopóki go nie unieważnisz"}
                </small>
              </span>
              {invite.revoked_at ? (
                <span className="status-chip">Unieważniony</span>
              ) : (
                <>
                  <span className="status-chip" data-status="active">
                    Aktywny
                  </span>
                  <button
                    className="button small"
                    disabled={busy}
                    onClick={() => void revoke(invite.id)}
                  >
                    Unieważnij
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="sheet-hint admin-footnote">
        Pełny link pokazujemy tylko raz, zaraz po utworzeniu. Jeśli go zgubisz,
        utwórz nowy i unieważnij stary.
      </p>
      {created && (
        <ConfirmDialog
          title="Link gotowy"
          sheet
          busy={busy}
          onDismiss={() => setCreated(null)}
        >
          <p className="sheet-subtitle">
            Pełny link widzisz tylko teraz. Wyślij go od razu.
          </p>
          <div className="share-box">
            <label className="form-field">
              Link do przekazania
              <input
                readOnly
                value={created.url}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <div className="share-actions">
              <button
                type="button"
                className="button primary"
                onClick={() => void copyText(created.url).then(setSheetNotice)}
              >
                <Copy size={16} aria-hidden="true" /> Kopiuj
              </button>
              {canShare && (
                <button
                  type="button"
                  className="button"
                  onClick={() => void share(created.url)}
                >
                  <Share2 size={16} aria-hidden="true" /> Udostępnij
                </button>
              )}
            </div>
          </div>
          <p className="form-notice" role="status">
            {sheetNotice}
          </p>
          <button
            type="button"
            className="button admin-danger-button"
            disabled={busy}
            onClick={() => void revoke(created.id, true)}
          >
            Unieważnij ten link
          </button>
          <button
            type="button"
            className="button sheet-close"
            disabled={busy}
            onClick={() => setCreated(null)}
          >
            Gotowe
          </button>
        </ConfirmDialog>
      )}
    </div>
  );
}
