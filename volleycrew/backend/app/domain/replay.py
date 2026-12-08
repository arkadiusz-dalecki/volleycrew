from dataclasses import dataclass, field, replace
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from app.domain.rating import (
    ALGORITHM,
    BASE_RATING,
    Outcome,
    apply_delta,
    complement,
    evaluate,
    individual_weight,
    mean,
    player_delta,
)


@dataclass(frozen=True)
class Match:
    meeting_id: UUID
    result_id: UUID
    starts_at: datetime
    team_a: tuple[UUID, ...]
    team_b: tuple[UUID, ...]
    sets_a: int
    sets_b: int
    match_number: int = 1
    algorithm: str = ALGORITHM

    @property
    def order(self):
        return self.starts_at, self.meeting_id, self.match_number


@dataclass(frozen=True)
class Entry:
    match: Match
    player_id: UUID
    side: str
    before: Decimal
    delta: Decimal
    after: Decimal


@dataclass(frozen=True)
class Calculation:
    match: Match
    mean_a: Decimal
    mean_b: Decimal
    outcome: Outcome
    before: dict[UUID, Decimal]
    # Individual changes; outcome.delta_a/delta_b hold each team's average change.
    deltas: dict[UUID, Decimal] = field(default_factory=dict)


def replay(matches: list[Match]):
    ratings, counts, entries, calculations = {}, {}, [], []
    for match in sorted(matches, key=lambda m: m.order):
        before = {
            identifier: ratings.get(identifier, BASE_RATING)
            for identifier in match.team_a + match.team_b
        }
        mean_a, mean_b = (
            mean([before[p] for p in match.team_a]),
            mean([before[p] for p in match.team_b]),
        )
        result = evaluate(mean_a, mean_b, match.sets_a, match.sets_b)
        if result.share_a is None:
            calculations.append(Calculation(match, mean_a, mean_b, result, before))
            continue
        deltas, weight = {}, individual_weight(match.algorithm)
        sides = [
            ("A", match.team_a, result.expected_a, mean_b, result.share_a),
            ("B", match.team_b, complement(result.expected_a), mean_a, complement(result.share_a)),
        ]
        for _, players, expected, opponent, share in sides:
            for player in players:
                deltas[player] = player_delta(before[player], expected, opponent, share, weight)
        if weight:
            result = replace(
                result,
                delta_a=mean([deltas[p] for p in match.team_a]),
                delta_b=mean([deltas[p] for p in match.team_b]),
            )
        calculations.append(Calculation(match, mean_a, mean_b, result, before, deltas))
        for side, players, *_ in sides:
            for player in players:
                after = apply_delta(before[player], deltas[player])
                ratings[player] = after
                counts[player] = counts.get(player, 0) + 1
                entries.append(Entry(match, player, side, before[player], deltas[player], after))
    return ratings, counts, entries, calculations
