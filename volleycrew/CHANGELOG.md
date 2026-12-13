# Changelog

## 0.3.14

- New player Start screen instead of the long meeting page: a greeting, one card with the next game (weekday and „za 2 dni”, date and hour, venue linked to a map, free seats with a fill bar) and one big „Gram” button with a smaller „Nie gram”. After signing up the card shows „Grasz · Drużyna A” (or the reserve place), „Dodaj do kalendarza” and a small „Nie mogę jednak grać” link with the same confirmation as before.
- Below the card: teams (only when there is a split, with the player highlighted), „Kto gra” as initials with an expandable list of players, waiting and reserve, a debt tile when something is due (red past the existing reminder thresholds), the next two dates and the player's ranking place with its change.
- Navigation has four tabs: Start, Terminy, Ranking, Rozliczenia. Organizers in organizer view keep „Ekipa” as the fifth tab on phones and see the same meeting page with „Prowadź” on Start as before.
- Every user now has the account menu under the avatar: Mój profil, Moja historia obecności, adding the app to the phone and Wyloguj. The view switch is still only for organizers. The separate „Wyloguj” button is gone from the top bar.
- Removed the red „Zaległe rozliczenia” banner from the top of every page (the red Rozliczenia tab, the Start tile and the dialog after signing up stay), the footer line and the „Połączenie z usługą działa” badge, which now appears only when the service is unreachable.
- Simpler signup wording also on the meeting page: „Gram / Nie gram”, „Grasz”, „Rezerwa, 2. w kolejce”, „N wolnych miejsc z 14” and „Rezygnacja bez konsekwencji do pon., 14.12, 18:00”.
- No new database migrations and no API changes. Back up before updating the Home Assistant app normally.

## 0.3.13

- The organizer who receives payments no longer owes money to themselves. Their share still counts when the hall cost is split, but on „Rozliczenia” it shows as „Rozliczone”, never as an amount due, and it does not turn the „Rozliczenia” tab red or show the reminder after signing up.
- Applies to past meetings too: charges already posted for the organizer are settled at once, and payments they reported to themselves disappear from balances, history and „Nowe wpłaty”. Other players' amounts do not change.
- The organizer can no longer report a payment to themselves (`409 own_share`).
- No new database migrations and no API changes. Back up before updating the Home Assistant app normally.

## 0.3.12

- New organizer area „Ekipa”: in organizer view the fifth tab on phones is „Ekipa” (instead of „Mój profil”), and the desktop sidebar has an „Organizator” section. The overview shows new payments waiting for confirmation, outstanding debts, the next meeting and links to players, invitations, team settlements and meeting series.
- „Zawodnicy” is a compact list with search and filters (founders, players, guests, blocked). Tapping a person opens a sheet with the private status as a three-way switch, attendance history, settlements, password reset link and blocking, which is separated and asks for confirmation.
- „Zaproszenia” has its own view: a new link opens in a sheet with „Kopiuj” and „Udostępnij” (system share on phones) and can be revoked right away; the list shows active and revoked links.
- The „Widok Administrator/Użytkownik” bar is gone from the top of every page. The switch, „Mój profil” and „Wyloguj” are in the account menu under the avatar in the top bar, next to a small „Organizator” / „Widok zawodnika” label. Players without admin rights keep the previous top bar.
- `/admin/settings` redirects to the new player list.
- No new database migrations and no API changes. Back up before updating the Home Assistant app normally.

## 0.3.11

- The ranking shows a player only after at least 3 ranked matches. Points still count from the first match and are used to balance teams. A player who is not listed yet sees how many matches are left.
- Each ranking row shows the position change since the latest meeting with a result: up or down by how many places, unchanged, or „Nowy” for a player who just entered the ranking.
- New rating formula `elo-sets-v2` for matches saved from this version on: each player's expected result is half the team's and half their own points against the other team's average. Players high in the ranking gain less for a win and lose more for a loss, and players low in the ranking the reverse, so it is easier to climb from the bottom and to drop from the top. Matches already recorded keep their previous calculation (`elo-sets-v1`), also when corrected, so no historical points change after the update. Team changes in results now show the average per person.
- Remove the explanatory text above the ranking list.
- API: `GET /ranking` adds `min_matches`, `viewer_matches` and per-row `previous_position`, and no longer lists players below the threshold.
- No new database migrations. Back up before updating the Home Assistant app normally.

## 0.3.10

- Redesign „Rozliczenia” for phones: a balance card with the amount due and one „Zapłać wszystko” button, charges as rows with a date badge, a docked „Zapłać wybrane” bar for partial payments, a bottom-sheet payment step with BLIK copy, Revolut and three short steps, and payment history with colored statuses. Settled meetings are collapsed.
- Close the payment sheet on phones by dragging its handle or title down. On wider screens both settlement views use two columns: payment details, history and team totals sit on the right.
- Redesign „Rozliczenia ekipy”: totals for amounts awaiting confirmation, outstanding and paid; a „Nowe wpłaty” list on top with confirm/reject actions; and a person list (to settle / everyone) that expands into charges, „Zapisz wpłatę” and history.
- Mark the „Rozliczenia” navigation item in red when a settlement reminder is due (over 100 zł or older than 30 days), and show a compact reminder strip on phones.
- After confirming attendance or accepting a seat with an overdue balance, show a „Masz zaległe rozliczenia” notice that the player acknowledges with „OK, rozumiem”. The signup is not blocked.
- The local preview (`npm run dev:preview`) seeds past meetings with charges and transfers so both settlement views have demo data.
- No new database migrations and no API changes. Back up before updating the Home Assistant app normally.

## 0.3.9

- Record multiple matches per meeting with separate lineups, scores and ranking updates. The matches share one attendance list and one settlement.
- Show the meeting cost on its own line below the venue in the meeting header.
- Keep signups and seat offers open until the organizer confirms attendance.
- Migration `0015_multiple_matches` runs at startup and preserves existing results as match 1. Back up the app and database before updating. To roll back, restore the backup alongside its matching app version.

## 0.3.8

- Set a default cost per meeting in a recurring series and edit the date, venue or cost of an individual occurrence. Confirmed attendance splits the cost among attendees to the grosz. Free meetings create no charges.
- View private balances, highlight overdue amounts, and report payment for selected charges or all amounts due. The organizer can save a BLIK phone number and Revolut.me link for players to use when paying.
- Review pending transfers and record received payments in the administrator dashboard. The team summary shows outstanding, reported and confirmed amounts, with totals visible while scrolling.
- Migration `0014_settlements` adds prices and settlement records. The app applies it on startup. Existing meetings and series start with a zero cost. Back up the app and database before updating. To roll back, restore the backup alongside its matching app version. Upgrades from 0.3.4 or earlier also require the 0.3.5 login migration and organizer setup described below.

## 0.3.7

- Preserve vertical scroll when switching meeting dates by button or swipe, and keep the home-screen layout stable.
- Keep the application shell mounted during navigation and use shorter, subtler card transitions without fully fading the card out. Preserve reduced-motion support and route error recovery.
- No new database migrations. Back up before updating the Home Assistant app normally. Upgrades from 0.3.4 or earlier still require the 0.3.5 login migration and organizer setup described below.

## 0.3.6

- Restore missing username/password credentials for existing local demo profiles when starting the development preview after the PIN migration; preserve their identity and existing credentials.
- Handle all uniqueness conflicts when simultaneous requests materialize the same meeting, preserving one stable meeting ID.

- Improve modal scroll containment without changing the page scrollbar or scroll position. Safari retains native focus isolation where backdrop containment is not supported.
- Identify mismatched passwords with an accessible field error and native focus handling across registration, reset, profile and Google password setup. Add a password visibility toggle that preserves autocomplete and the entered value.
- Respect larger browser text preferences, opt into OS text scaling where supported, and let controls and headings grow or wrap.
- Reserve space while routes and meeting/ranking data load to avoid the footer jumping through the initial viewport. Load private views on demand and show recovery controls when a view download fails.
- Accept new passwords of 8–128 characters and make invitation links work without preserving a URL fragment, including Messenger browser handoffs. Existing fragment invitations still work; reset/setup/Google grants remain fragment-only. External proxies must not log invitation query parameters.
- No new database migrations compared with 0.3.5. Back up before updating the Home Assistant app normally. Upgrades from 0.3.4 or earlier still require the 0.3.5 login migration and organizer setup described below.

## 0.3.5

- Replace profile selection and PINs with a private username and password. Keep existing profiles, participation history and ELO; old PINs and sessions no longer work.
- Add optional Google login and invite-only Google registration, with editable first/last name suggestions and no password required. Protect the last login method and allow adding a local password after confirming the same Google account again.
- Keep invitation/reset secrets out of request URLs, show retry delays, and add bounded security logs and protection against bursts of authentication requests.
- Apply migrations 0011–0013 on upgrade from 0.3.4. Back up the app/database first. Set a new random BOOTSTRAP_TOKEN in HA, restart, and open PUBLIC_URL/setup#TOKEN to choose the existing organizer's username/password; then clear the token. See [the migration guide](DOCS.md#switching-from-pin-to-login-and-password).
- Google remains disabled until both client credentials and the canonical callback are configured. Rollback requires a matching database backup and app version; older versions do not support Google-only accounts.

## 0.3.4

- Move the entire meeting card with the swipe gesture and smoothly return it after a short or cancelled drag.
- Animate next/previous meeting transitions from gestures and buttons; load meeting details before sliding out to avoid a loading-screen flash.
- Keep the current meeting on a loading error and respect the system reduced-motion preference.
- No new database migrations. Update the Home Assistant app normally after taking a backup.

## 0.3.3

- Swipe left or right on the meeting screen to open the next or previous meeting; offer matching navigation buttons.
- Follow calendar order across months and years, including rescheduled and cancelled meetings while skipping deleted entries. Navigating does not change participation declarations.
- Keep the login profile list usable when a private request returns 401 after logout.
- No new database migrations. Update the Home Assistant app normally after taking a backup.

## 0.3.2

- Show preliminary ELO-balanced teams from confirmed enrollments before attendance, with shared administrator random/manual overrides and automatic resets when declarations change.
- Allow using the preliminary split after attendance confirmation; rebalance actual participants when the roster differs.
- Add migration 0010 for preliminary team overrides.
- Add a calendar picker to meeting details and calendar cards for individual events. Support Google Calendar, Outlook, Apple Calendar, and other compatible apps.
- Delete individual meetings, including cancelled entries, without regenerating them from recurring schedules.
- Edit or remove existing recurring series from the calendar, with previews, enrollment protection, and preserved game history.
- Print signature sheets before a meeting from confirmed enrollments; use actual attendance once confirmed.
- Clarify the signup action as “Potwierdzam obecność”.
- Add migration 0009 for hidden deleted-occurrence markers. Back up before updating.

## 0.3.1

- Fix mobile calendar forms, including date and time inputs overflowing their card in Safari.
- Replace login profile cards with a dropdown and remember the last successfully authenticated profile.
- Let administrators switch between administrator and player views on their own account.
- Add an installation button with browser prompts where supported, iPhone and Android instructions, and local app icons.
- Remove the introductory sentence below the next-meeting heading.

## 0.3.0

- Manage single meetings and weekly series directly from the calendar, including an optional end date and restoration of the previous schedule afterward.
- Reschedule or cancel a meeting from its calendar card, with confirmation and enrollment protection.
- Make meeting dates more prominent and show the actual next meeting in the sidebar.
- Clarify declaration buttons and attendance prerequisites. Adapt court formations to 1–6 players, center unequal teams, and keep the seventh player in rotation.
- Add an explicit local preview with 14 demo profiles and role switching; preview controls are excluded from production builds.
- Apply migration 0008 to distinguish additional meetings from recurring occurrences. Back up before updating.

## 0.2.0

Bundled PostgreSQL 17: no separate server or manual database password required. An empty host selects the bundled database; an existing host preserves the external database. Persistent data, a private listener, automatic backups and HA restore before migrations; implicit mode changes are blocked. Container tests cover restart, failure, upgrade and recovery. Validation reports invalid field names without their values.

## 0.1.1

Fix Home Assistant installation: the Debian base is pinned directly in the Dockerfile. Remove the deprecated `build.yaml`, whose validator rejected image references containing digests. The Supervisor's `BUILD_FROM` argument can no longer replace the base with Alpine. CI reproduces this argument for both architectures.

## 0.1.0

First package for self-installation in Home Assistant: local build, static variant A frontend, API, migrations, separate Ingress and direct entry points, token-based administrator bootstrap, PostgreSQL and configuration backups, and safe recovery into an empty database.

This does not confirm acceptance testing on the target Raspberry Pi or physical phones. Verification status is recorded in `docs/implementation/e10-report.md` in the repository.
