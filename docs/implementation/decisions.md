# Register of open decisions

The suggestions given are not approved rules. The agent can implement independent elements and test technical mechanisms; cannot mark a dependent stage as completed without resolution. Once the user responds, record the date, decision, and update the appropriate specification.

| ID  | Question and proposal for discussion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Blocks                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| D1  | How does internet access work? Determine the domain, HTTPS, reverse proxy/tunnel and trusted proxy addresses. Confirm available PostgreSQL and HA host architecture.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Target ingress, publication and E10              |
| D2  | Approved 2026-11-06: reservation for the first person in the queue, proposals and manual closing, without automatic timeout. A refusal or manual closure due to lack of response withdraws the application for that period; rewrite has a new time. Several free places mean separate reservations for other people. Rules in domain-api.md.                                                                                                                                                                                                                                                                                                | Resolved                                         |
| D3  | Approved 2026-11-06: before the 24-hour limit, a change in status recalculates priority, maintaining the time of the original notification; in the last 24 hours does not take away the occupied place. Status is not visible to other players; your own profile and admin view remain as specified.                                                                                                                                                                                                                                                                                                                                        | Resolved; rules in domain-api.md and frontend.md |
| D4  | Approved 2026-11-06: each change of date requires a new confirmation, while maintaining the original order and reservation of places. Spaces are released manually by the administrator, without timeout. This includes waitlist proposals; old offers and confirmations are out of date, acceptance requires acceptance of the new date. Rules in domain-api.md.                                                                                                                                                                                                                                                                           | Resolved                                         |
| D5  | Approved 2026-11-06: corrections and justifications with mandatory reason and private audit without deleting the source entry; tardy is present without any separate penalty. The administrator adds a person without declaration from an existing, unblocked profile only if there is a free, unreserved space and a limit of 14. Rules in domain-api.md.                                                                                                                                                                                                                                                                                  | Resolved                                         |
| D6  | Approved 2026-11-06: block invalidates sessions, blocks login, releases future places and reservations, closes offers; the history and results remain. Rule in domain-api.md. A nickname distinguishing identical names/surnames has also been approved; the school printout contains only the name and surname. The nickname is set and changed by the player himself in the profile (approved on 2026-11-06). Before logging in, the profile list shows the first name, the first and last letters of the last name, and asterisks instead of the middle; profile selection and six-digit PIN. API rules and projection in domain-api.md. | Resolved                                         |
| D7  | Changed on 2026-11-08 at the user's request: PDF of confirmed enrollments available before the meeting for printing at home; after confirmation of attendance from those actually present. No waitlists/offers/pending, no printout impact on attendance.                                                                                                                                                                                                                                                                                                                                                                                   | Resolved; details below                          |
| D8  | Approved on 2026-11-06/07: K=32, expectation scale 400, no intermediate rounding, presentation to one decimal place; 0:0 no ELO; corrections of result, historical attendance and lineups with reason and full recount. Order by start time and permanent ID.                                                                                                                                                                                                                                                                                                                                                                               | Resolved; details below and in domain-api.md     |
| D9  | Acceptance of the scope of the first version from the README and release criteria; support horizon, expected backup and acceptable data loss.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Final acceptance testing E11                     |
| D10 | Approved 2026-11-06: as in maybe-finance - HA application repository, local build via Supervisor with Dockerfile (since 0.1.1 without deprecated build.yaml; compatibility fix after HA attempt 2026-11-08), manual installs/updates after config.yaml version change. No publication of your own finished GHCR images required. Reference confirmed by reading manifests and Dockerfile.                                                                                                                                                                                                                                                   | Resolved                                         |

## Conversation order

Update 2026-11-06: [findings E0](e0-foundations.md) saves user replies. D1: Raspberry Pi 4 aarch64, separate PostgreSQL server, Cloudflare Tunnel access configured by the user; implementation details postponed until E10. D9: full scope, daily off-host backup and pre-upgrade backup approved; there is no backup yet, retention/target and recovery time remain open. D10 approved: local build via HA and manual updates like in maybe-finance, without a pipeline for publishing your own image. D7 approved: PDF of those actually present after inspection, generated again after corrections. D2 approved according to the table; D3 approved with status privacy; D4 approved (any change requires reconfirmation, preserves order and reservations, includes offers); D5 approved (corrections/excuses, late arrival, addition without declaration); D6 approved (block, nickname and login list with masked names); D8 closed 2026-11-07: K=32, scale 400, precision, 0:0, full corrections of results/attendances/lineups with recalculation and order by start and ID; details in table and section E8. The above proposals in the table should be read with this status.

First D1 and D9, then D2–D6 before finalizing the enrollments model, then D7–D8. There is no need to resolve ELO before building your login and meeting basics. Technical foundations can be started after order E0/E1 and dependent functions left explicitly unfinished.

## Status extension approved - 2026-11-06

Three statuses: founder > player > guest. Guest is the default at registration and has the lowest priority. Status changes by an administrator are subject to approved D3 and status privacy remains in effect. The rule replaces the previous two levels; specification in domain-api.md. Nickname in D6 approved in the same conversation.

## E2 access parameters - approved 2026-11-06

User approved: session expires after 30 days without use, no later than 180 days from creation; the PIN reset grant is one-time and valid for 30 minutes; after 5 failed profile PINs in a 15-minute window, subsequent attempts are temporarily rejected until the end of this window. There is no permanent block due to incorrect PINs. Correct logging in before the limit is reached resets the profile counter. After the window has expired, you can try again. Separate technical source protection: 30 failed PINs/15 minutes; registration/bootstrap/reset: 10 attempts of the given operation/source/15 minutes. Counters are persistent in PostgreSQL. Trusting proxy headers requires explicit configuration; tunnel configuration and ingress test remain E10.

## E5 schedule change details - approved 2026-11-06

We move existing future meetings to a new day in the same week (Monday-Sunday). Canceled stays canceled. Previously manually rescheduled meetings retain their individual date and are marked separately in the preview. Accepted after reply from user “Yes, preserve individual meeting dates”. Conflicts of existing meetings and moves beyond the beginning of the scope should not be resolved by merging or deleting the data: the preview is intended to indicate a conflict requiring a scope change.

## Venue E6 service details - approved 2026-11-06

Split for 2-14 people present, size difference at most 1, maximum 7 per side. Less than 2 blocks the split. Approved lineups can be opened for correction with a mandatory reason; corrections lineups wait for E8 after saving the result.

After confirming attendance, we release the seats of those who are absent, maintaining waitlist priority. The organizer may confirm the physical presence of the addressee of his reservation at the venue. Latecomers return through corrections with the reason if there is still room. The user approved both policies in this conversation.

## D8 closure in E8 - approved 2026-11-07

The user approved an expectation scale of 400 with K=32. For average ratings of 1000 versus 1200, the weaker players receive +24.3 for 5:0, +11.5 for 3:2, and +8.3 for a draw; stronger players lose 5.1 points if they win only 3:2. The result is judged against expectations, not just the victory itself.

Allowing full correction of historical actual attendance and lineups in one operation with mandatory reason, keeping previous versions and recalculating this and subsequent fixtures. Reasons for attendance corrections are still available only to the organizer and the player concerned.

Matches are counted according to the starting time, and if the starting time is identical, according to the permanent match ID. The order in which the results are entered does not matter; adding an older result recalculates subsequent matches. Correction does not change the start time of the match; stable replay order does not depend on the revision number or the time it was saved.

## Deployment scope E10 - 2026-11-07

The user confirmed that he would add the repository to HA himself, generate a token and install the application. Agent scope: preparation of package and instructions as well as local tests of containers, Ingress and backup/restore. Without further action in the HA panel, tunnel configuration, repository publishing or using the production database. Acceptance testing on the target Pi 4, measurements and copy outside the host remain on the user's side. Retained D10: local build as in maybe-finance; BOOTSTRAP_TOKEN in options allows you to create your first administrator without SSH and an HA API token.

## Bundled database - approved 2026-11-08

The user does not have PostgreSQL and requested a database bundled with Volleycrew. This replaces the previous requirement for a separate server for new installations (D1/E0/E10). The 0.2.0 package includes PostgreSQL 17, a persistent /data/postgresql directory, an automatically created database/role/password, and a private loopback listener. DATABASE_MODE=auto selects the bundled database when POSTGRES_HOST is empty; the existing host retains external mode. Changing a persisted mode requires explicit data migration, without automatically creating an empty alternative. HA backup stops the application and copies the consistent cluster; Additionally, logical backup and restoration from the archive works when cluster files are missing. There is no automatic upgrade to the major version of PostgreSQL.

## Admin Calendar - 2026-11-08

The user ordered the meeting date to be displayed, the next date to be permanently displayed in the side panel, and the planning to be transferred from the settings to the calendar. The calendar allows the administrator to add a single date and plan a weekly series from-to. Postponing one existing meeting (e.g. Tuesday → Wednesday) remains an individual exception. Assumed series behavior: replaces the current schedule for the specified period; after the end date, the previous rule returns. Additional individual encounters remain independent. Details and acceptance testing: [report](calendar-management-report.md).

## Mobile fixes, login and admin preview - 2026-11-08

The user ordered the improvement of the single meeting form on the phone, removal of the signature under „Najbliższe spotkanie”, a drop-down login list with the default „Wybierz użytkownika” and remembering the last logged in profile, and a user/administrator switch. The preview works on your own administrator account, without impersonating another player and without changing API permissions. The user also instructed the install button on iOS/Android. Android uses the available system prompt, iOS uses the instructions to add via the Safari menu, according to platform limitations.

## Delete appointments and manage existing series - 2026-11-08

The user ordered the deletion of events without leaving them as canceled and the editing/deleting of existing series, including the default Tuesday one in production. The deleted date disappears from the calendar, next meeting and direct entries; its occurrence is not spawned by the weekly rule. Deleting a series includes the future part of the indicated rule, as well as the fixed and moved meeting occurrences belonging to it; independent encounters and history of played meetings remain. Editing a selected series changes its future part, preserves meeting IDs and reconfirmation rules, and shortening the range removes missing meeting occurrences from the view. Before changing/deleting a series, the user sees a preview of the effects; versions protect against changes from the second tab. We do not make changes to the production database.

## List of signatures before leaving home - 2026-11-08

The user changed D7: he needs to print the list before the meeting and collect signatures at the venue. Before confirming the actual presence, we generate a PDF of the current confirmed places (without waitlists, reservation offers and those waiting for re-confirmation). Once attendance is confirmed, the source is those present. The UI clearly states the source, the download always reads the current state. The printout itself does not confirm attendance and does not affect history/ELO. Replaces the previous export lock for presence approval.

## Adding a date to your personal calendar - 2026-11-08

The user requested application selection after clicking „Dodaj do kalendarza”. The menu includes Google Calendar, Outlook.com, Outlook Microsoft 365, Apple Calendar and other applications that accept an iCalendar file. This is an export of one date, with current times and place, without participants, sessions or Ingress link. Google/Outlook open the self-save form, Apple/others download `.ics`. Volleycrew changes and cancellations do not automatically sync your personal entry. We do not save events through the connected user account or send invitations.

## Calendar: export from tiles and multiple meeting occurrences - 2026-11-09

The user requested the same option on the calendar list tiles and adding multiple meetings at once. Above the list is „Dodaj wiele spotkań do kalendarza” with the choice of the displayed month or the next 12 months. Bulk export takes the current scope from the API, skips revoked/completed/past/deleted entries and creates one ICS file with separate VEVENTs. Google/Outlook/Apple and other applications support import; we don't open dozens of forms or create an endless series that ignores exceptions. This is a one-time import without automatic synchronization.

## Bulk Export Retirement - 2026-11-09

The user has given up mass transfer of meetings to his personal calendar. This replaces the month/12 month order above: we remove the bulk function and its code. We keep app selection per meeting on tiles and in details. Database migration 0009 for meeting deletion and series management features are not part of the deprecated export.

## Pre-attendance court - 2026-11-09

The user ordered the court before checking attendance, recalculated after enrollments/withdrawals, by default according to ELO, with the possibility of a different split by the administrator. The source of preliminary lineups are only people with a current confirmed place (no waitlists, offers or those waiting for reconfirmation). The preview is visible to the entire team and does not confirm attendance or affect the score/ELO. The default split is deterministic and balanced according to the current ELO. Manual/random admin split is saved per list; changing people, re-registration order, date or ELO invalidates it and restores the current ELO split. Once present, the administrator can explicitly use pre-split; with a difference in people, we generate a balanced split of the actual attendees.

## Participation declaration label - 2026-11-09

At user request, the „Będę” button has been changed to „Potwierdzam obecność”. It is still a declaration of participation before the meeting; actual presence is approved separately by the administrator.

## Shifting between meetings - 2026-11-11

The user instructed to move to the next and previous meeting with a gesture in the main view. Left we go to the next date, right to the previous one, in calendar order (current start, then ID). Buttons are also available. Deleted meeting occurrences are skipped, canceled ones remain visible as in the calendar. The passage itself does not declare participation.

## Smooth tile movement - 2026-11-11

The user ordered a graphical transition between meeting occurrences: the entire meeting tile follows the horizontal gesture; short/cancelled gesture returns to the starting position. After the change, the current tile leaves in the direction of the gesture, and the new one enters from the opposite side. The buttons use the same transition. Fetching details precedes the output animation; error preserves the current deadline. The gesture is limited to the tile, retaining scrolling and excluding controls. The motion restriction preference disables animations.

### Quieter meeting transitions - 2026-11-16

The user requested less visible transitions and removal of the jump to the top when browsing dates by button or swipe. Adjacent navigation preserves scroll and the originating main-screen heading layout. Replace the full-card exit/fade with a short, subtle directional movement. Normal navigation to other pages retains its scroll/focus reset; reduced motion still disables animations.

## Supplement E2/E9 - links and access protection, 2026-11-14

The user commissioned point 5 of the review: improving links, monitoring and resistance to abuse. Scope: link token only in the fragment, removing it from the current address after reading into the form memory; rejection of old tokens in the path, Retry-After messages, safe and volume-limited security logs and additional limitation of sudden series of requests before the database. This is a complement to E2/E9; PIN policy, profile catalog, validity/multiple invitations and current permanent limits remain in line with previous decisions.

## Google as optional login - approved 2026-11-15

The user accepted the addition of the option described after the review: the existing profile connects to Google after logging in and fresh PIN confirmation; later you can log in with Google. The PIN remains available. New profiles are still created by invitation only; without automatic connection by email or name. The external identity is verified Google `sub`, assigned to one profile. E2/E9 execution scope: PIN disconnection with session invalidation, OAuth/OIDC authorization code with PKCE, nonce and one-time browser-related state and short deadline. Permanent callback under PUBLIC_URL; Ingress opens the main address in a new tab, without transferring the session between inputs. The configuration of your own OAuth client in Google and the real acceptance testing with a Google account remain with the operator. Integration disabled by default if both client credentials are missing.

Recovery clarification: Using the reset PIN issued by the organizer also disconnects Google, so that regaining access removes any foreign association. Changing your PIN yourself saves Google.

## Login and password instead of PIN - approved 2026-11-15

The user requested that the profile/PIN selection be replaced with a traditional login and selected a separate username (not email). He confirmed that only he is registered, so he does not require player migration. The new decision replaces parts D6 and E2 regarding the login directory and PIN. Google remains an additional method; Connection/disconnection confirmations use a password.

Executive details: login 3–32 ASCII characters (letters, numbers, dot, dash, underscore), normalized to lower case and unique; password 15-128 characters, no character set forcing and no truncation/trimming. Argon2id and the existing session limits and privacy remain. New accounts by invitation. Password reset via a one-time link from the organizer, without adding e-mail. Historical data remains; old PINs do not become passwords. The sole organizer profile can set new data via the operator's new 30-minute setup link; after setting the password bootstrap closes permanently again. Without simply logging in with the old PIN, migrating players or deleting the database.

## Registration by invitation via Google - approved 2026-11-15

The user accepted: link from the organizer → Join via Google → name and surname suggested by Google with the possibility of correction when joining → approval of the new guest profile and session. The account can only work with Google, without a login and password; the usual login/password registration remains. The invitation is validated again after OAuth and on approval, without open registration and without matching existing profiles by email/name. The verified sub remains the only Google key. Lack of name/surname information from the supplier means blank fields to fill in, no guesswork required.

Implementation details: the openid/profile scope follows the Google protocol, and name suggestions are stored only during joining; suggestions from a signed ID token are form data, not an immutable identity. One-time, short browser and invitation-related finalization grant; the account is created only after confirming the data. By repeating the registration, Google does not create another profile or change other people's data. An optional login/password can be set later after reconfirming the same Google account. Disconnecting Google without another access method is blocked. Recovery by the organizer is possible with a one-time password reset.

## Minimum passwords and links from Messenger - 2026-11-15

Upon user command, the new password is 8-128 characters long, with no character type requirements. This replaces the previous 15 character minimum; spaces/Unicode, no normalization, and hashing and limits remain. We also ordered a fix for opening invitations directly from Messenger; the same link copied to the browser works. You should not assume a specific URL modification without proof.

After the user clarified token transport, new invites use `/join?token=…`, independent of the URL fragment. This is an intentional invitation-only exception to the 2026-11-14 decision. The frontend reads the token into the form memory and immediately clears the query/fragment. Old `#…` invitations remain supported; reset/bootstrap/google grants remain in the fragment only. Nginx does not log URLs, the API has access logs disabled, and the production site has Referrer-Policy no-referrer. The operator should maintain this protection also in the external proxy. The invitation token is still subject to API validation/revocation; reading does not register and does not consume the link.

## Meeting settlement settings - 2026-11-26

The user confirmed a default cost per meeting when setting up a series, profile settings for a BLIK phone number and a personal Revolut link, and a settlement screen that opens Revolut and lets the payer copy the BLIK phone number.

Implementation defaults for the first version use the organizer as recipient, preserve declarations on a cost-only change, and apply a strict 30-day threshold from the posting time. Amounts awaiting verification are excluded from the reminder. Corrections preserve the confirmed payment amounts and apply credit against the oldest outstanding charges first. Links with a preset Revolut amount remain a follow-up. The user requested a main navigation item for settlements, a charges table, and separate spacing for payment review actions. The user requested an always-visible charges table, highlighted selections an option to select all payable charges, row selection through a date button, and a collapsed payment history by default, and a payment dialog with confirmation when leaving without reporting. The user requested a team summary table above the individual settlement cards and restricted payment settings to administrators. [Settlements backlog](tasks.md#proposed-follow-up-e6---meeting-settlements)

2026-12-01: The user requested a separate cost row below the venue in the meeting header and a new package version that includes the multiple-match workflow.

2026-12-01: The user moved the enrollment cutoff from the scheduled start to the organizer's attendance confirmation. The existing capacity, reservations and 24-hour cancellation rules still apply.

## Modern Web Guidance Patch Pack - 2026-11-15

After the review, the user ordered all six fixes in one package: limiting dialog background scrolling, accessible password confirmation errors on all forms, stable content loading area, relative typography and text preference support, loading views on demand, and a show password button. We keep option A and the access policy. Native OS scaling is an improvement for supporting browsers; Safari/Firefox retain normal zoom. Scroll restriction does not use an overflow/position lock at the document root; Safari support limitations are explicitly documented. The order does not include publication or deployment. Addendum 2026-11-16: user ordered a version upgrade; manifest 0.3.5 → 0.3.6 and changelog entry cover the entire package.

## Multiple matches per meeting - 2026-11-26

The organizer requested repeated lineup selection and result entry within one meeting. Each match has an independent score, lineup and correction history. Matches share confirmed attendance and the meeting's settlement. Replay uses match number within a meeting. The existing single-match attendance correction remains available while only the first match exists. After the next match is started, score and team corrections preserve the shared roster.

The organizer requested a dedicated attendance section and one card per match, with lineup selection and score entry in the same card. Saved cards remain individually accessible during the next match.

2026-11-29: The organizer requested a segmented match bar above the card with direct selection, previous/next, horizontal swipes and a button to add the next match.

## Configurable meeting capacity - 2026-12-04

The user asked for a maximum number of participants in the meeting edit form, the single-meeting form and the series form, with a default of 14. The user chose a range of 2 to 14, so the team split (at most 7 per side), results and ELO stay unchanged. Lowering the limit below the number of people who already hold a seat or a reserved seat is refused with a message; it never moves anyone to the waitlist. Raising the limit offers the new seats to the waitlist in the usual order, as after a withdrawal. A series limit applies to its future meetings unless a meeting has its own limit set in the meeting edit form.

## Ranking threshold and position change - 2026-12-08

The user asked to hide players from the published ranking until they have played at least 3 ranked matches; the system keeps their hidden rating and uses it for team balancing. A player below the threshold sees a note with the number of matches still needed. Each ranked row shows how many places the player moved since the latest rated meeting (up, down, unchanged, or new). The explanatory text above the ranking list was removed at the user's request.

## Individual expectation in ELO - 2026-12-08

The user found it too hard to climb from the bottom or drop from the top of the ranking. Of three options (blended individual expectation, pulling ratings toward 1000 after each meeting, seasons with a soft reset) the user chose the blended individual expectation with a 50/50 weight (`elo-sets-v2`). The user did not want the production history recalculated: matches recorded before the change, and corrections of them, keep `elo-sets-v1`; only newly recorded matches use v2.

## Recipient's own share - 2026-12-09

The administrator who receives payments also plays and shares the hall cost, but found it pointless to mark their own share as paid to themselves. The recipient's share stays in the cost split and in the meeting charges, but is treated as settled: it shows as „Rozliczone”, never as an amount due, does not trigger the reminder, and the recipient cannot report a payment to themselves. Existing data needs no migration: earlier charges of the recipient become settled at once, and payment reports they filed to themselves are left out of balances, history and the review list.
