"""Volleycrew ELO v2: set share versus expectation, no display rounding in state.

v2 (2026-12): each player's expectation blends the team expectation with the player's own
rating against the opposing team mean, so strong players gain less and lose more, and weak
players the reverse. This lets players move away from the top and bottom of the ranking.
"""

from dataclasses import dataclass
from decimal import Decimal, localcontext

ALGORITHM = "elo-sets-v2"
# Each saved result keeps the algorithm it was first recorded with, so matches played
# before v2 replay exactly as they were published.
LEGACY_ALGORITHM = "elo-sets-v1"
PRECISION = 50
BASE_RATING = Decimal(1000)
K = Decimal(32)
SCALE = Decimal(400)
# Share of a player's expectation that comes from their own rating (0 = pure team ELO).
INDIVIDUAL_WEIGHT = Decimal("0.5")
# Players stay off the public ranking until they have this many rated matches.
MIN_RANKED_MATCHES = 3


@dataclass(frozen=True)
class Outcome:
    expected_a: Decimal
    share_a: Decimal | None
    delta_a: Decimal
    delta_b: Decimal


def expectation(rating: Decimal, opponent: Decimal) -> Decimal:
    with localcontext() as context:
        context.prec = PRECISION
        return Decimal(1) / (1 + Decimal(10) ** ((opponent - rating) / SCALE))


def complement(value: Decimal) -> Decimal:
    """1 - value at full precision: the other team's expectation or set share."""
    with localcontext() as context:
        context.prec = PRECISION
        return 1 - value


def individual_weight(algorithm: str) -> Decimal:
    return Decimal(0) if algorithm == LEGACY_ALGORITHM else INDIVIDUAL_WEIGHT


def player_delta(
    rating: Decimal,
    team_expected: Decimal,
    opponent_mean: Decimal,
    share: Decimal,
    weight: Decimal = INDIVIDUAL_WEIGHT,
):
    """Points change for one player whose team scored `share` of the sets."""
    with localcontext() as context:
        context.prec = PRECISION
        own = expectation(rating, opponent_mean)
        expected = team_expected + weight * (own - team_expected)
        return K * (share - expected)


def evaluate(mean_a: Decimal, mean_b: Decimal, sets_a: int, sets_b: int) -> Outcome:
    if type(sets_a) is not int or type(sets_b) is not int or min(sets_a, sets_b) < 0:
        raise ValueError("Sets must be non-negative integers")
    with localcontext() as context:
        context.prec = PRECISION
        expected = expectation(mean_a, mean_b)
        if sets_a + sets_b == 0:
            return Outcome(expected, None, Decimal(0), Decimal(0))
        share = Decimal(sets_a) / Decimal(sets_a + sets_b)
        delta = K * (share - expected)
        return Outcome(expected, share, delta, -delta)


def mean(values):
    with localcontext() as context:
        context.prec = PRECISION
        return sum(values, Decimal(0)) / len(values)


def apply_delta(value, delta):
    with localcontext() as context:
        context.prec = PRECISION
        return value + delta
