from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

import pytest

from app.domain.rating import BASE_RATING, evaluate, mean, player_delta
from app.domain.replay import Match, replay
from tests.test_auth import PREFIX, mutate
from tests.test_auth import system as system
from tests.test_enrollment import as_player, setup_group
from tests.test_meetings import calendar_system as calendar_system
from tests.test_room import change, confirm, draft, read, start
from tests.test_schedule_changes import fresh


def prepare(system, count=4):
    group = setup_group(system, count)
    _, clock, admin, _, _, _, meeting, _ = group
    start(clock, meeting)
    assert draft(admin, meeting).status_code == 200
    confirm(admin, meeting)
    assert change(admin, meeting, "teams/generate", {"mode": "balanced"}).status_code == 200
    assert change(admin, meeting, "teams/confirm").status_code == 200
    return group


def preview(admin, meeting, sets_a=5, sets_b=3, correction=None):
    body = {
        "expected_version": fresh(admin, meeting)["version"],
        "sets_a": sets_a,
        "sets_b": sets_b,
        **(correction or {}),
    }
    response = mutate(
        admin,
        f"/admin/meetings/{meeting['id']}/result-correction-preview"
        if correction
        else f"/admin/meetings/{meeting['id']}/result-preview",
        body,
    )
    assert response.status_code == 200, response.text
    return body, response.json()


def save(admin, meeting, sets_a=5, sets_b=3, correction=None, key=None):
    body, view = preview(admin, meeting, sets_a, sets_b, correction)
    body["expected_rating_version"] = view["rating_version"]
    response = mutate(
        admin,
        f"/admin/meetings/{meeting['id']}/result/corrections"
        if correction
        else f"/admin/meetings/{meeting['id']}/result",
        body,
        **{"Idempotency-Key": str(key or uuid4())},
    )
    assert response.status_code == 200, response.text
    return response.json(), body


def result(client, meeting):
    response = client.get(PREFIX + f"/meetings/{meeting['id']}/result")
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize(
    "sets_a,sets_b,delta", [(5, 0, "16"), (3, 2, "3.2"), (6, 4, "3.2"), (3, 3, "0"), (0, 0, "0")]
)
def test_rating_examples(sets_a, sets_b, delta):
    value = evaluate(BASE_RATING, BASE_RATING, sets_a, sets_b)
    assert value.delta_a == Decimal(delta) and value.delta_b == -value.delta_a
    assert (value.share_a is None) == (sets_a + sets_b == 0)


def test_unequal_strength_and_invalid_inputs():
    assert evaluate(Decimal(1000), Decimal(1200), 3, 3).delta_a > 0
    assert evaluate(Decimal(1200), Decimal(1000), 3, 2).delta_a < 0
    assert (
        evaluate(Decimal(1000), Decimal(1200), 5, 0).delta_a
        > evaluate(Decimal(1000), Decimal(1200), 3, 2).delta_a
    )
    for a, b in [(-1, 0), (True, 3), (3.5, 2)]:
        with pytest.raises(ValueError):
            evaluate(BASE_RATING, BASE_RATING, a, b)


def test_individual_expectation_moves_top_and_bottom_players():
    team = evaluate(Decimal(1000), Decimal(1000), 3, 2)
    share = team.share_a
    top_win = player_delta(Decimal(1080), team.expected_a, Decimal(1000), share)
    bottom_win = player_delta(Decimal(920), team.expected_a, Decimal(1000), share)
    top_loss = player_delta(Decimal(1080), team.expected_a, Decimal(1000), 1 - share)
    bottom_loss = player_delta(Decimal(920), team.expected_a, Decimal(1000), 1 - share)
    # Equal ratings keep the old team-ELO result.
    assert player_delta(Decimal(1000), team.expected_a, Decimal(1000), share) == team.delta_a
    assert Decimal("1.3") < top_win < Decimal("1.5") and Decimal("4.9") < bottom_win < Decimal(
        "5.1"
    )
    assert Decimal("-5.1") < top_loss < Decimal("-4.9") and -2 < bottom_loss < Decimal("-1.3")
    assert top_win + top_loss < 0 < bottom_win + bottom_loss


def test_replay_gives_individual_deltas_and_team_averages():
    a, b, c, d = (UUID(int=i) for i in range(1, 5))
    at = datetime(2026, 11, 10, tzinfo=UTC)
    first = Match(UUID(int=10), UUID(int=20), at, (a,), (b,), 5, 0)
    second = Match(UUID(int=11), UUID(int=21), at + timedelta(days=7), (a, c), (b, d), 3, 2)
    _, _, entries, calculations = replay([first, second])
    later = [e for e in entries if e.match == second]
    by_player = {e.player_id: e.delta for e in later}
    assert by_player[a] < by_player[c] and by_player[d] < by_player[b]
    outcome = calculations[1].outcome
    assert outcome.delta_a == mean([by_player[a], by_player[c]])
    assert outcome.delta_b == mean([by_player[b], by_player[d]])


def test_legacy_matches_replay_with_team_elo():
    a, b, c, d = (UUID(int=i) for i in range(1, 5))
    at = datetime(2026, 11, 10, tzinfo=UTC)
    first = Match(UUID(int=10), UUID(int=20), at, (a,), (b,), 5, 0, algorithm="elo-sets-v1")
    second = Match(
        UUID(int=11),
        UUID(int=21),
        at + timedelta(days=7),
        (a, c),
        (b, d),
        3,
        2,
        algorithm="elo-sets-v1",
    )
    _, _, entries, calculations = replay([first, second])
    outcome = calculations[1].outcome
    assert outcome == evaluate(Decimal(1008), Decimal(992), 3, 2)
    later = {e.player_id: e.delta for e in entries if e.match == second}
    assert later[a] == later[c] == outcome.delta_a and later[b] == later[d] == outcome.delta_b


def test_pure_replay_is_stable_chronological_and_zero_sets_skip_entries():
    a, b, c = UUID(int=1), UUID(int=2), UUID(int=3)
    at = datetime(2026, 11, 10, tzinfo=UTC)
    first = Match(UUID(int=10), uuid4(), at, (a,), (b,), 5, 0)
    second = Match(UUID(int=20), uuid4(), at, (b,), (c,), 3, 2)
    zero = Match(UUID(int=30), uuid4(), at + timedelta(days=7), (a,), (c,), 0, 0)
    expected = replay([first, second, zero])
    assert replay([zero, second, first]) == expected
    assert len(expected[2]) == 4 and expected[1] == {a: 1, b: 2, c: 1}
    assert expected[3][1].before[b] == Decimal(984)
    assert sum(e.player_id == b for e in expected[2]) == 2
    corrected = Match(
        first.meeting_id, first.result_id, first.starts_at, first.team_a, first.team_b, 0, 5
    )
    assert replay([corrected, second])[0] != expected[0]
    assert replay([second, corrected])[0] == replay([corrected, second])[0]


def test_save_retry_zero_sets_and_private_correction(calendar_system):
    device, _, admin, _, member, _, meeting, ids = prepare(calendar_system)
    key = uuid4()
    view, body = save(admin, meeting, 5, 3, key=key)
    assert view["state"] == "played" and len(view["players"]) == 4
    assert {Decimal(p["delta"]) for p in view["players"]} == {Decimal(4), Decimal(-4)}
    repeated = mutate(
        admin, f"/admin/meetings/{meeting['id']}/result", body, **{"Idempotency-Key": str(key)}
    )
    assert repeated.status_code == 200, repeated.text
    assert repeated.json() == view
    assert result(member, meeting)["revision"] == 1
    assert "reasons" not in result(member, meeting)
    teams = member.get(PREFIX + f"/meetings/{meeting['id']}/teams").json()
    correction = {
        "team_a": [p["player"]["id"] for p in teams["team_a"]],
        "team_b": [p["player"]["id"] for p in teams["team_b"]],
        "reason": "Błąd w zapisanych setach",
    }
    changed, _ = save(admin, meeting, 0, 0, correction)
    assert changed["state"] == "no_sets" and changed["players"] == []
    assert changed["reasons"]["2"] == correction["reason"]
    assert len(changed["revisions"]) == 2
    public = result(member, meeting)
    assert "Błąd" not in str(public) and "reasons" not in public
    ranking = member.get(PREFIX + "/ranking").json()
    assert ranking["items"] == [] and ranking["total"] == 0
    assert all(points_of(member, p)[0] == BASE_RATING for p in ids[:4])
    assert all(points_of(member, p)[1] == 0 for p in ids[:4])
    assert (
        as_player(device, ids[0])
        .get(PREFIX + f"/admin/meetings/{meeting['id']}/result")
        .status_code
        == 403
    )
    assert fresh(admin, meeting)["participant_count"] == 4


def test_full_correction_updates_presence_pdf_teams_and_rating_privately(calendar_system):
    device, _, admin, _, member, _, meeting, ids = prepare(calendar_system)
    initial, _ = save(admin, meeting)
    teams = member.get(PREFIX + f"/meetings/{meeting['id']}/teams").json()
    a = [p["player"]["id"] for p in teams["team_a"]]
    b = [p["player"]["id"] for p in teams["team_b"]]
    removed = a[0]
    added = ids[4]
    a[0] = added
    correction = {
        "team_a": a,
        "team_b": b,
        "reason": "Poprawiony skład",
        "presence_changes": [
            {"player_id": removed, "value": "excused", "reason": "Prywatny powód nieobecności"},
            {"player_id": added, "value": "present", "reason": "Brakowało wpisu obecności"},
        ],
    }
    changed, _ = save(admin, meeting, 3, 2, correction)
    assert changed["revision"] == 2
    assert removed in {p["id"] for p in changed["squads"]["1"]["team_a"]}
    assert added in {p["id"] for p in changed["squads"]["2"]["team_a"]}
    assert {p["player"]["id"] for p in changed["players"]} == set(a + b)
    assert removed not in str(changed["players"])
    assert "Prywatny" not in str(result(member, meeting))
    history = as_player(device, removed).get(PREFIX + "/me/attendance-history").json()["items"][0]
    assert (
        history["current_kind"] == "excused"
        and history["corrections"][-1]["reason"] == "Prywatny powód nieobecności"
    )
    new_history = as_player(device, added).get(PREFIX + "/me/attendance-history").json()["items"][0]
    assert new_history["source_reason"] == "Brakowało wpisu obecności"
    assert new_history["current_kind"] == "present"
    current_teams = member.get(PREFIX + f"/meetings/{meeting['id']}/teams").json()
    assert {p["player"]["id"] for p in current_teams["team_a"]} == set(a)
    assert {p["id"] for p in fresh(member, meeting)["participants"]} == set(a + b)
    assert member.get(PREFIX + f"/players/{removed}/rating-history").json()["total"] == 0
    assert member.get(PREFIX + f"/players/{added}/rating-history").json()["total"] == 1
    assert admin.get(PREFIX + f"/admin/meetings/{meeting['id']}/signature-list").status_code == 200


def second_match(admin, clock, ids, a, b, manual=True, day="2026-11-17"):
    from app.models.auth import Player
    from app.services.enrollment import declare
    from tests.test_meetings import resolve_day

    meeting = resolve_day(admin, day)

    async def enroll():
        async with admin.app.state.database.sessions() as db:
            for identifier in ids:
                await declare(
                    db,
                    UUID(meeting["id"]),
                    await db.get(Player, UUID(identifier)),
                    "going",
                    1,
                    clock.now(),
                    uuid4(),
                )
            await db.commit()

    admin.portal.call(enroll)
    start(clock, meeting)
    assert draft(admin, meeting).status_code == 200
    confirm(admin, meeting)
    assert (
        change(
            admin, meeting, "teams/generate", {"mode": "random" if manual else "balanced"}
        ).status_code
        == 200
    )
    if manual:
        assert change(admin, meeting, "teams", {"team_a": a, "team_b": b}, "PUT").status_code == 200
    assert change(admin, meeting, "teams/confirm").status_code == 200
    return meeting


def points_of(client, player_id):
    history = client.get(PREFIX + f"/players/{player_id}/rating-history").json()
    return Decimal(history["points"]), history["total"]


def test_ranking_hides_new_players_and_reports_position_change(calendar_system):
    device, clock, admin, _, member, _, first, ids = prepare(calendar_system)
    a, b = team_ids(member, first)
    save(admin, first, 5, 3)
    save(admin, second_match(admin, clock, ids[:4], a, b), 5, 3)
    viewer = as_player(device, a[0]).get(PREFIX + "/ranking").json()
    assert viewer["items"] == [] and viewer["total"] == 0
    assert viewer["min_matches"] == 3 and viewer["viewer_matches"] == 2

    save(admin, second_match(admin, clock, ids[:4], a, b, day="2026-11-24"), 5, 3)
    ranked = member.get(PREFIX + "/ranking").json()
    assert ranked["total"] == 4 and ranked["viewer_matches"] == 0
    assert all(row["previous_position"] is None for row in ranked["items"])
    assert sorted(row["position"] for row in ranked["items"]) == [1, 1, 3, 3]
    before = {row["player"]["id"]: row["position"] for row in ranked["items"]}

    mixed_a, mixed_b = [a[0], b[0]], [a[1], b[1]]
    save(admin, second_match(admin, clock, ids[:4], mixed_a, mixed_b, day="2026-12-01"), 0, 5)
    after = member.get(PREFIX + "/ranking").json()["items"]
    assert {row["player"]["id"]: row["previous_position"] for row in after} == before
    moved = {row["player"]["id"]: row["previous_position"] - row["position"] for row in after}
    assert moved[a[0]] < 0 and moved[b[1]] > 0


def test_correction_keeps_the_original_algorithm(calendar_system):
    from sqlalchemy import update

    from app.models.results import ResultRevision

    _, _, admin, _, member, _, meeting, _ = prepare(calendar_system)
    saved, _ = save(admin, meeting)
    assert saved["algorithm"] == "elo-sets-v2"

    async def legacy():
        async with admin.app.state.database.sessions() as db:
            await db.execute(update(ResultRevision).values(algorithm="elo-sets-v1"))
            await db.commit()

    admin.portal.call(legacy)
    a, b = team_ids(member, meeting)
    corrected, _ = save(admin, meeting, 3, 5, {"team_a": a, "team_b": b, "reason": "Pomylone sety"})
    assert corrected["revision"] == 2 and corrected["algorithm"] == "elo-sets-v1"


def team_ids(client, meeting):
    teams = client.get(PREFIX + f"/meetings/{meeting['id']}/teams").json()
    return [p["player"]["id"] for p in teams["team_a"]], [
        p["player"]["id"] for p in teams["team_b"]
    ]


def test_older_result_and_correction_replay_later_matches_exactly(calendar_system):
    _, clock, admin, _, member, _, first, ids = prepare(calendar_system)
    a, b = team_ids(member, first)
    second = second_match(admin, clock, ids[:4], a, b)
    later_before, _ = save(admin, second, 3, 2)
    assert Decimal(later_before["outcome"]["mean_a"]) == 1000
    first_result, _ = save(admin, first, 5, 0)
    later = result(member, second)
    assert Decimal(later["outcome"]["mean_a"]) == 1016
    assert Decimal(later["outcome"]["mean_b"]) == 984
    assert (
        Decimal(later["outcome"]["delta_a"]) == evaluate(Decimal(1016), Decimal(984), 3, 2).delta_a
    )
    corrected, _ = save(
        admin, first, 0, 5, {"team_a": a, "team_b": b, "reason": "Odwrotnie zapisane sety"}
    )
    assert corrected["revision"] == 2
    later = result(member, second)
    expected = evaluate(Decimal(984), Decimal(1016), 3, 2).delta_a
    assert Decimal(later["outcome"]["delta_a"]) == expected
    assert Decimal(later["players"][0]["before"]) in {Decimal(984), Decimal(1016)}
    from app.domain.rating import apply_delta

    actual = {p: points_of(member, p)[0] for p in a + b}
    assert all(actual[p] == apply_delta(Decimal(984), expected) for p in a)
    assert all(actual[p] == apply_delta(Decimal(1016), expected.copy_negate()) for p in b)
    # Repeating a deterministic full replay does not accumulate rounding or double-count.
    from app.services.results import matches, persist_replay, state_lock

    async def repeat():
        async with admin.app.state.database.sessions() as db:
            state = await state_lock(db, write=True)
            await persist_replay(db, replay(await matches(db)), state)
            await db.commit()

    admin.portal.call(repeat)
    assert {p: points_of(member, p)[0] for p in a + b} == actual
    assert first_result["revision"] == 1


def test_stale_preview_permissions_and_mid_write_failure_roll_back(calendar_system, monkeypatch):
    from app.services import results as service

    _, _, admin, _, member, _, meeting, _ = prepare(calendar_system)
    body, view = preview(admin, meeting)
    body["expected_rating_version"] = view["rating_version"]
    key = uuid4()
    path = f"/admin/meetings/{meeting['id']}/result"
    assert mutate(member, path, body, **{"Idempotency-Key": str(key)}).status_code == 403
    assert (
        mutate(
            member,
            f"/admin/meetings/{meeting['id']}/result-preview",
            {k: v for k, v in body.items() if k != "expected_rating_version"},
        ).status_code
        == 403
    )
    original = service.persist_replay

    async def fail(db, calculation, state):
        await original(db, calculation, state)
        raise RuntimeError("Injected transaction failure after rating write")

    monkeypatch.setattr(service, "persist_replay", fail)
    with pytest.raises(RuntimeError, match="Injected transaction failure"):
        mutate(admin, path, body, **{"Idempotency-Key": str(key)})
    assert result(member, meeting) is None
    assert fresh(admin, meeting)["status"] == "teams_confirmed"
    assert all(
        Decimal(row["points"]) == 1000 for row in member.get(PREFIX + "/ranking").json()["items"]
    )
    monkeypatch.setattr(service, "persist_replay", original)
    saved = mutate(admin, path, body, **{"Idempotency-Key": str(key)})
    assert saved.status_code == 200, saved.text
    assert (
        mutate(admin, path, {**body, "sets_a": 9}, **{"Idempotency-Key": str(key)}).status_code
        == 409
    )
    assert mutate(admin, path, body, **{"Idempotency-Key": str(uuid4())}).status_code == 409


def test_bad_scores_and_roster_correction_do_not_mutate_data(calendar_system):
    _, _, admin, _, member, _, meeting, ids = prepare(calendar_system)
    for sets in [
        {"sets_a": True, "sets_b": 1},
        {"sets_a": -1, "sets_b": 2},
        {"sets_a": 3.5, "sets_b": 2},
    ]:
        assert (
            mutate(
                admin,
                f"/admin/meetings/{meeting['id']}/result-preview",
                {"expected_version": fresh(admin, meeting)["version"], **sets},
            ).status_code
            == 422
        )
    save(admin, meeting)
    a, b = team_ids(member, meeting)
    correction = {
        "expected_version": fresh(admin, meeting)["version"],
        "sets_a": 5,
        "sets_b": 3,
        "reason": "Poprawka",
        "team_a": [ids[4], *a[1:]],
        "team_b": b,
    }
    assert (
        mutate(
            admin, f"/admin/meetings/{meeting['id']}/result-correction-preview", correction
        ).status_code
        == 422
    )
    correction["team_a"] = [a[0], a[0]]
    assert (
        mutate(
            admin, f"/admin/meetings/{meeting['id']}/result-correction-preview", correction
        ).status_code
        == 422
    )
    assert result(member, meeting)["revision"] == 1


def test_concurrent_results_are_serialized_and_rankings_preserve_blocked_profiles(calendar_system):
    from concurrent.futures import ThreadPoolExecutor

    from tests.test_auth import login

    device, clock, admin, actor, member, _, meeting, ids = prepare(calendar_system)
    a, b = team_ids(member, meeting)
    body, view = preview(admin, meeting)
    second = second_match(admin, clock, ids[:4], a, b)
    other_body, other_view = preview(admin, second)
    body["expected_rating_version"] = view["rating_version"]
    other_body["expected_rating_version"] = other_view["rating_version"]
    other_admin = device()
    assert login(other_admin, actor, password="Admin-test-passphrase-123").status_code == 200

    def send(args):
        client, target, payload = args
        return mutate(
            client,
            f"/admin/meetings/{target['id']}/result",
            payload,
            **{"Idempotency-Key": str(uuid4())},
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(
            pool.map(send, [(admin, meeting, body), (other_admin, second, other_body)])
        )
    assert sorted(r.status_code for r in responses) == [200, 409]
    winner = meeting if responses[0].status_code == 200 else second
    loser = second if winner == meeting else meeting
    save(admin, loser)
    assert len(member.get(PREFIX + "/results").json()["items"]) == 2
    assert points_of(member, ids[0])[1] == 2
    save(admin, second_match(admin, clock, ids[:4], a, b, day="2026-11-24"))
    assert (
        mutate(admin, f"/admin/players/{ids[0]}", {"is_active": False}, "PATCH").status_code == 200
    )
    ranked = member.get(PREFIX + "/ranking?limit=100").json()
    player = next(p for p in ranked["items"] if p["player"]["id"] == ids[0])
    assert (
        player["meetings"] == 3
        and "priority_status" not in str(ranked)
        and "is_active" not in str(ranked)
    )
    assert member.get(PREFIX + "/ranking?limit=1").json()["next_offset"] == 1
    assert len(member.get(PREFIX + "/results?limit=1&offset=1").json()["items"]) == 1


def test_current_ratings_drive_balanced_teams(calendar_system):
    _, clock, admin, _, member, _, meeting, ids = prepare(calendar_system)
    a, b = team_ids(member, meeting)
    save(admin, meeting, 5, 0)
    second = second_match(admin, clock, ids[:4], a, b, manual=False)
    second_a, second_b = team_ids(member, second)
    assert len(set(second_a) & set(a)) == len(set(second_b) & set(a)) == 1
    teams = member.get(PREFIX + f"/meetings/{second['id']}/teams").json()
    assert teams["average_a"] == teams["average_b"] == 1000
    assert {Decimal(str(p["rating"])) for p in teams["team_a"]} == {Decimal(1016), Decimal(984)}


def test_unequal_team_sizes_keep_equal_delta_within_each_side():
    ids = [UUID(int=i + 1) for i in range(13)]
    match = Match(
        uuid4(), uuid4(), datetime(2026, 11, 10, tzinfo=UTC), tuple(ids[:6]), tuple(ids[6:]), 5, 0
    )
    ratings, _, entries, _ = replay([match])
    assert len(entries) == 13
    assert all(ratings[p] == 1016 for p in ids[:6]) and all(ratings[p] == 984 for p in ids[6:])
    assert sum(e.delta for e in entries) == -16  # 6 versus 7; do not change the per-team rule.


def test_global_rating_lock_without_http_identity_lock(calendar_system):
    import asyncio
    import os

    from sqlalchemy import func, select

    from app.api.errors import DomainError
    from app.api.result_schemas import SaveResult
    from app.core.database import Database
    from app.models.results import RatingEntry, ResultRevision
    from app.services import results as service

    _, clock, admin, actor, _, _, first, ids = prepare(calendar_system)
    a, b = team_ids(admin, first)
    second = second_match(admin, clock, ids[:4], a, b)
    body1, view1 = preview(admin, first)
    body2, view2 = preview(admin, second)
    body1["expected_rating_version"] = view1["rating_version"]
    body2["expected_rating_version"] = view2["rating_version"]

    async def race():
        database = Database(os.environ["VOLLEYCREW_TEST_DATABASE_URL"])
        try:

            async def one(meeting, body):
                async with database.sessions() as db:
                    try:
                        await service.save(
                            db,
                            UUID(meeting["id"]),
                            SaveResult(**body),
                            UUID(actor["id"]),
                            uuid4(),
                            clock,
                        )
                        await db.commit()
                        return "accepted"
                    except DomainError as error:
                        await db.rollback()
                        return error.code

            responses = await asyncio.gather(one(first, body1), one(second, body2))
            assert sorted(responses) == ["accepted", "version_conflict"]
            async with database.sessions() as db:
                assert await db.scalar(select(func.count()).select_from(ResultRevision)) == 1
                assert await db.scalar(select(func.count()).select_from(RatingEntry)) == 4
        finally:
            await database.engine.dispose()

    asyncio.run(race())


def test_multiple_matches_share_attendance_and_replay_independently(calendar_system):
    from tests.test_settlements import current

    device, _, admin, _, member, _, meeting, ids = prepare(calendar_system)
    payer = as_player(device, ids[0])
    assert (
        change(
            admin, meeting, "cost", {"cost_grosz": 20000, "reason": "Koszt sali"}, method="PUT"
        ).status_code
        == 200
    )
    original_settlement = current(payer)
    assert original_settlement["due"] == 5000
    admin_path = f"/admin/meetings/{meeting['id']}"
    public_path = PREFIX + f"/meetings/{meeting['id']}"
    first_key, next_key = uuid4(), uuid4()
    first, first_body = save(admin, meeting, 5, 0, key=first_key)
    original_attendance = read(admin, meeting)
    assert first["match_number"] == 1 and original_attendance["completed_matches"] == 1
    assert change(member, meeting, "matches/next").status_code == 403

    version = first["meeting_version"]
    assert change(admin, meeting, "matches/next", key=next_key, version=version).status_code == 200
    assert change(admin, meeting, "matches/next", key=next_key, version=version).status_code == 200
    assert change(admin, meeting, "matches/next", version=version).status_code == 409
    assert change(admin, meeting, "matches/next").status_code == 409
    detail = member.get(public_path).json()
    assert detail["status"] == "completed" and detail["next_match_in_progress"]
    assert member.get(PREFIX + "/meetings/next").json()["id"] == meeting["id"]
    assert member.get(f"{public_path}/teams").json() is None
    assert member.get(f"{public_path}/results").json()[0]["teams"] == first["teams"]
    assert read(admin, meeting)["status"] == "attendance_checked"

    assert change(admin, meeting, "teams/generate", {"mode": "random"}).status_code == 200
    first_a = [p["id"] for p in first["teams"]["team_a"]]
    first_b = [p["id"] for p in first["teams"]["team_b"]]
    second_a = [first_a[0], first_b[0]]
    second_b = [first_a[1], first_b[1]]
    assert (
        change(admin, meeting, "teams", {"team_a": second_a, "team_b": second_b}, "PUT").status_code
        == 200
    )
    assert change(admin, meeting, "teams/confirm").status_code == 200
    second, _ = save(admin, meeting, 2, 1)
    assert second["match_number"] == 2
    assert [p["id"] for p in second["teams"]["team_a"]] == second_a
    assert {Decimal(p["before"]) for p in second["players"]} == {Decimal(1016), Decimal(984)}
    assert not member.get(public_path).json()["next_match_in_progress"]

    retried = mutate(
        admin, f"{admin_path}/result", first_body, **{"Idempotency-Key": str(first_key)}
    )
    assert retried.status_code == 200 and retried.json()["match_number"] == 1
    assert retried.json()["rating_version"] == second["rating_version"]

    # A correction of the first match must replace exactly that result and replay the second.
    correction = {
        "expected_version": second["meeting_version"],
        "sets_a": 0,
        "sets_b": 0,
        "team_a": first_a,
        "team_b": first_b,
        "reason": "Korekta pierwszego meczu",
    }
    preview_path = f"{admin_path}/result-correction-preview?match_number=1"
    roster_change = mutate(
        admin,
        preview_path,
        {
            **correction,
            "team_b": first_b[:1],
            "presence_changes": [
                {"player_id": first_b[1], "value": "excused", "reason": "Zmiana obecności"}
            ],
        },
    )
    assert roster_change.status_code == 422
    assert roster_change.json()["code"] == "shared_attendance_locked"
    preview_response = mutate(admin, preview_path, correction)
    assert preview_response.status_code == 200, preview_response.text
    preview_view = preview_response.json()
    assert preview_view["recalculated_meetings"] == 2
    assert preview_view["settlement_deltas"] == []
    correction["expected_rating_version"] = preview_view["rating_version"]
    corrected = mutate(
        admin,
        f"{admin_path}/result/corrections?match_number=1",
        correction,
        **{"Idempotency-Key": str(uuid4())},
    )
    assert corrected.status_code == 200, corrected.text
    assert corrected.json()["revision"] == 2

    saved = member.get(f"{public_path}/results").json()
    assert [(r["match_number"], r["state"], r["revision"]) for r in saved] == [
        (1, "no_sets", 2),
        (2, "played", 1),
    ]
    assert saved[0]["teams"] == first["teams"]
    assert "reasons" not in saved[0] and "squads" not in saved[0]
    assert saved[1]["teams"] == second["teams"]
    assert all(Decimal(p["before"]) == 1000 for p in saved[1]["players"])
    assert [r["match_number"] for r in member.get(PREFIX + "/results").json()["items"]] == [2, 1]
    history = member.get(PREFIX + f"/players/{ids[0]}/rating-history").json()["items"]
    assert [r["match_number"] for r in history] == [2]
    assert [
        p["player"]["id"] for p in member.get(f"{public_path}/teams").json()["team_a"]
    ] == second_a
    attendance = read(admin, meeting)
    assert attendance["completed_matches"] == 2
    assert attendance["attendance_revision"] == original_attendance["attendance_revision"]
    assert attendance["players"] == original_attendance["players"]
    assert current(payer) == original_settlement


def test_upgrade_preserves_existing_result_and_retry(calendar_system):
    from alembic import command

    from app.core.database import migration_config

    _, _, admin, _, member, _, meeting, ids = prepare(calendar_system)
    key = uuid4()
    first, body = save(admin, meeting, key=key)
    rank_before = member.get(PREFIX + "/ranking").json()
    player_path = PREFIX + f"/players/{ids[0]}/rating-history"
    history_before = member.get(player_path).json()

    config = migration_config()
    command.downgrade(config, "0014_settlements")
    command.upgrade(config, "head")

    path = f"/admin/meetings/{meeting['id']}/result"
    retried = mutate(admin, path, body, **{"Idempotency-Key": str(key)})
    assert retried.status_code == 200, retried.text
    assert retried.json() == first
    assert member.get(PREFIX + "/ranking").json() == rank_before
    assert member.get(player_path).json() == history_before
    assert read(admin, meeting)["completed_matches"] == 1
    assert change(admin, meeting, "matches/next").status_code == 200
