import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

function setPhone(phone: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: phone }) as MediaQueryList),
  );
}

function renderSheet(onDismiss = vi.fn(), busy = false) {
  render(
    <ConfirmDialog title="Płatność" sheet busy={busy} onDismiss={onDismiss}>
      <p>Treść</p>
    </ConfirmDialog>,
  );
  const zone = screen.getByTestId("sheet-drag-zone");
  zone.setPointerCapture = vi.fn();
  return { zone, onDismiss };
}

function drag(zone: HTMLElement, to: number, durationMs = 400) {
  fireEvent.pointerDown(zone, {
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientY: 100,
    timeStamp: 0,
  });
  fireEvent.pointerMove(zone, {
    pointerId: 1,
    clientY: 100 + to,
    timeStamp: durationMs,
  });
  fireEvent.pointerUp(zone, {
    pointerId: 1,
    clientY: 100 + to,
    timeStamp: durationMs,
  });
}

describe("ConfirmDialog sheet", () => {
  beforeEach(() => {
    // jsdom has no modal dialog support.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    setPhone(true);
  });

  it("dismisses when the handle is dragged down far enough", () => {
    const { zone, onDismiss } = renderSheet();
    drag(zone, 160);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { hidden: true }).style.transform).toBe(
      "",
    );
  });

  it("snaps back after a short slow drag", () => {
    const { zone, onDismiss } = renderSheet();
    drag(zone, 40, 800);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("ignores drags while busy", () => {
    const busy = renderSheet(vi.fn(), true);
    drag(busy.zone, 200);
    expect(busy.onDismiss).not.toHaveBeenCalled();
  });

  it("does not drag on desktop", () => {
    setPhone(false);
    const { zone, onDismiss } = renderSheet();
    drag(zone, 200);
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
