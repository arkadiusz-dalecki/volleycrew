import type { Page } from "@playwright/test";

/** Organizer account sheet: view switch, profile and logout. */
export async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: /Menu konta/ }).click();
  return page.getByRole("dialog");
}

export async function switchView(
  page: Page,
  view: "Administrator" | "Użytkownik",
) {
  const menu = await openAccountMenu(page);
  await menu.getByRole("button", { name: view, exact: true }).click();
}

export async function logoutAdmin(page: Page) {
  const menu = await openAccountMenu(page);
  await menu.getByRole("button", { name: "Wyloguj", exact: true }).click();
}

/** Opens the player sheet from the organizer's player list. */
export async function openPlayer(page: Page, text: string | RegExp) {
  await page
    .locator(".player-rows li")
    .filter({ hasText: text })
    .first()
    .getByRole("button")
    .click();
  return page.getByRole("dialog");
}
