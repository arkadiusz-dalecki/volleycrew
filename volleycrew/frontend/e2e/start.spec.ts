import { expect, test } from "@playwright/test";
import { openAccountMenu } from "./admin-helpers";
import { audit } from "./ui-helpers";

test("players sign up and resign from the Start card and find the rest under the avatar", async ({
  page,
}, info) => {
  await page.goto(`/join#${process.env.E2E_INVITE}`);
  await page.getByLabel("Imię", { exact: true }).fill("Ola");
  await page.getByLabel("Nazwisko", { exact: true }).fill("Startowa");
  await page
    .getByLabel("Login", { exact: true })
    .fill(`start-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await page
    .getByLabel("Twoje hasło", { exact: true })
    .fill("Player-test-passphrase-456");
  await page
    .getByLabel("Powtórz hasło", { exact: true })
    .fill("Player-test-passphrase-456");
  await page.getByRole("button", { name: "Dołączam do gry" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Cześć, Ola" }),
  ).toBeVisible();

  const nav = page.getByRole("navigation", {
    name: info.project.name !== "desktop" ? "Nawigacja mobilna" : "Menu główne",
    exact: true,
  });
  await expect(nav.getByRole("link")).toHaveText([
    /Start/,
    /Terminy/,
    /Ranking/,
    /Rozliczenia/,
  ]);
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);

  const card = page.getByRole("region", { name: "Twoje najbliższe granie" });
  await expect(card.getByText(/wolne? miejsc|wolnych miejsc/)).toBeVisible();
  await card.getByRole("button", { name: "Gram", exact: true }).click();
  // The shared next meeting may already be full, so a reserve place counts too.
  await expect(
    card.getByText(/^(Grasz|Rezerwa, \d+\. w kolejce)$/),
  ).toBeVisible();
  const who = page.getByRole("region", { name: "Kto gra" });
  await who.getByRole("button", { name: "Pokaż listę" }).click();
  await expect(who.getByText("Ola Startowa", { exact: true })).toBeVisible();
  expect(await audit(page)).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("start-signed-up.png"),
    fullPage: true,
  });

  await card
    .getByRole("button", { name: "Nie mogę jednak grać", exact: true })
    .click();
  await page.getByRole("button", { name: "Potwierdzam rezygnację" }).click();
  await expect(card.getByText("Nie grasz", { exact: true })).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Gram", exact: true }),
  ).toBeVisible();

  const menu = await openAccountMenu(page);
  await expect(
    menu.getByRole("link", { name: /Moja historia obecności/ }),
  ).toBeVisible();
  await expect(menu.getByText("Widok aplikacji")).toHaveCount(0);
  await menu.getByRole("link", { name: /Mój profil/ }).click();
  await expect(
    page.getByRole("heading", { name: "Mój profil", exact: true }),
  ).toBeVisible();
});
