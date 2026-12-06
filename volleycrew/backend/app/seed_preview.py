"""Explicit local development accounts for reviewing both application roles."""

import asyncio
from datetime import time, timedelta
from uuid import UUID, uuid5

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import SystemClock
from app.core.config import get_settings
from app.core.database import Database
from app.core.security import hash_password
from app.domain.schedule import first_date_on_or_after, occurrence
from app.models.auth import Player
from app.models.meetings import Meeting, ScheduleVersion
from app.models.settlements import MeetingCharge, PaymentAllocation, PaymentReport
from app.services.meetings import rule_of
from app.services.settlements import recipient

PROFILES = (
    (UUID("d80b3a15-f958-4b52-9d96-9e5fe2200001"), "Admin", "admin", "founder"),
    (UUID("d80b3a15-f958-4b52-9d96-9e5fe2200002"), "User", "player", "player"),
)


DEMO_PLAYERS = (
    ("Anna", "Kowalska"),
    ("Michał", "Nowak"),
    ("Julia", "Wiśniewska"),
    ("Tomasz", "Wójcik"),
    ("Katarzyna", "Kamińska"),
    ("Piotr", "Lewandowski"),
    ("Marta", "Zielińska"),
    ("Paweł", "Szymański"),
    ("Aleksandra", "Woźniak"),
    ("Kamil", "Dąbrowski"),
    ("Agnieszka", "Kozłowska"),
    ("Mateusz", "Jankowski"),
)


async def _seed_profiles(db: AsyncSession):
    for identifier, name, role, priority in PROFILES:
        player = await db.get(Player, identifier)
        if player is None:
            db.add(
                Player(
                    id=identifier,
                    username=("admin-demo" if role == "admin" else "user-demo"),
                    first_name=name,
                    last_name="Demo",
                    nickname="Podgląd lokalny",
                    role=role,
                    priority_status=priority,
                    password_hash=await hash_password("Preview-test-password-123"),
                    created_at=SystemClock().now(),
                )
            )
        elif not player.has_password:
            # Pre-password demo profiles survived migration 0012 with no credentials.
            player.username = "admin-demo" if role == "admin" else "user-demo"
            player.password_hash = await hash_password("Preview-test-password-123")
    password_hash = await hash_password("Preview-test-password-123")
    for first_name, last_name in DEMO_PLAYERS:
        identifier = uuid5(PROFILES[0][0], f"{first_name}:{last_name}")
        player = await db.get(Player, identifier)
        if player is None:
            db.add(
                Player(
                    id=identifier,
                    username="demo-" + identifier.hex[:24],
                    first_name=first_name,
                    last_name=last_name,
                    nickname="Podgląd lokalny",
                    role="player",
                    priority_status="player",
                    password_hash=password_hash,
                    created_at=SystemClock().now(),
                )
            )
        elif not player.has_password:
            player.username = "demo-" + identifier.hex[:24]
            player.password_hash = password_hash


SETTLEMENT_SCHEDULE = uuid5(PROFILES[0][0], "preview-settlements")
# Past Tuesdays, newest first: (weeks ago, cost per player in grosz).
PREVIEW_MEETINGS = ((1, 1500), (2, 1500), (3, 1500), (5, 1800), (6, 1500), (8, 1500), (9, 1500))


def _demo_id(first_name, last_name):
    return uuid5(PROFILES[0][0], f"{first_name}:{last_name}")


async def _seed_settlements(db: AsyncSession):
    """Past meetings with charges and transfers so the Rozliczenia views have content."""
    if await db.get(ScheduleVersion, SETTLEMENT_SCHEDULE) is not None:
        return
    now = SystemClock().now()
    first_day = first_date_on_or_after(now.date() - timedelta(weeks=10), 1)
    schedule = ScheduleVersion(
        id=SETTLEMENT_SCHEDULE,
        effective_from=first_day,
        weekday=1,
        local_time=time(19),
        duration_minutes=120,
        timezone="Europe/Warsaw",
        venue="Sala podglądu rozliczeń",
        created_at=now,
        superseded=True,
    )
    db.add(schedule)
    await db.flush()
    user = PROFILES[1][0]
    demo = [_demo_id(first, last) for first, last in DEMO_PLAYERS]
    # Who played on which meeting (index into PREVIEW_MEETINGS).
    roster = {
        user: range(len(PREVIEW_MEETINGS)),
        demo[0]: (0, 1, 2, 3),
        demo[1]: (0, 2, 4, 5, 6),
        demo[2]: (0, 1),
        demo[3]: (1, 3, 5),
        demo[4]: (0, 1, 2, 3, 4, 5, 6),
        demo[5]: (2, 4),
        demo[6]: (0,),
        demo[7]: (3, 4, 5, 6),
    }
    meetings = []
    for weeks_ago, share in PREVIEW_MEETINGS:
        source_day = first_date_on_or_after(now.date() - timedelta(weeks=weeks_ago), 1)
        if source_day >= now.date():
            source_day -= timedelta(weeks=1)
        slot = occurrence(rule_of(schedule), source_day)
        players = [player for player, played in roster.items() if len(meetings) in played]
        row = Meeting(
            id=uuid5(SETTLEMENT_SCHEDULE, source_day.isoformat()),
            schedule_version_id=schedule.id,
            source_date=source_day,
            starts_at=slot.starts_at,
            ends_at=slot.ends_at,
            timezone=slot.timezone,
            venue=slot.venue,
            calendar_schedule_id=schedule.id,
            calendar_source_date=source_day,
            is_additional=True,
            is_exception=True,
            cost_grosz=share * len(players),
            cost_overridden=True,
            status="attendance_checked",
            attendance_confirmed_at=slot.ends_at,
            attendance_revision=1,
            created_at=now,
        )
        db.add(row)
        meetings.append((row, share, players))
    await db.flush()
    for row, share, players in meetings:
        for player in players:
            db.add(
                MeetingCharge(
                    meeting_id=row.id,
                    player_id=player,
                    amount=share,
                    posted_at=row.attendance_confirmed_at,
                )
            )
    await db.flush()
    target = await recipient(db)
    if target is None:
        return
    if not target.blik_phone and not target.revolut_link:
        target.blik_phone = "+48500600700"
        target.revolut_link = "https://revolut.me/volleycrew-demo"

    def report(player, indexes, status, days_ago, reason=None):
        report_id = uuid5(SETTLEMENT_SCHEDULE, f"report:{player}:{indexes}")
        created = now - timedelta(days=days_ago)
        db.add(
            PaymentReport(
                id=report_id,
                player_id=player,
                recipient_id=target.id,
                status=status,
                created_at=created,
                reviewed_at=None if status == "pending" else created + timedelta(hours=5),
                reviewer_id=None if status == "pending" else target.id,
                reason=reason,
            )
        )
        return [(report_id, meetings[index][0].id, meetings[index][1]) for index in indexes]

    allocations = [
        # User Demo: two paid, one pending, one rejected; four still due (one older than 30 days).
        *report(user, (6, 5), "paid", 40),
        *report(user, (1,), "pending", 1),
        *report(user, (0,), "rejected", 2, "Nie widzę przelewu na koncie."),
        # Team: pending transfers for the admin inbox and a few settled players.
        *report(demo[0], (2, 3), "pending", 0),
        *report(demo[2], (0, 1), "paid", 3),
        *report(demo[4], (5, 6), "pending", 1),
        *report(demo[6], (0,), "paid", 4),
        *report(demo[7], (3, 4, 5, 6), "paid", 6),
    ]
    await db.flush()
    for report_id, meeting_id, amount in allocations:
        db.add(PaymentAllocation(report_id=report_id, meeting_id=meeting_id, amount=amount))


async def seed():
    settings = get_settings()
    url = make_url(settings.database_url.get_secret_value())
    if url.host not in {"localhost", "127.0.0.1", "::1"} or not (url.database or "").endswith(
        "_dev"
    ):
        raise SystemExit("Preview accounts require a loopback database ending in _dev.")
    database = Database(settings.database_url.get_secret_value())
    try:
        async with database.sessions() as db:
            await _seed_profiles(db)
            await db.flush()
            await _seed_settlements(db)
            await db.commit()
        print(
            "Local preview: admin-demo / user-demo + 12 players; "
            "password Preview-test-password-123. Rozliczenia have demo charges."
        )
    finally:
        await database.engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())
