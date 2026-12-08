const formatter = new Intl.NumberFormat("pl-PL", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export function points(value: string | number) {
  const n = Number(value);
  return formatter.format(Math.abs(n) < 0.05 ? 0 : n);
}
export function delta(value: string | number) {
  return `${Number(value) >= 0.05 ? "+" : ""}${points(value)}`;
}

function few(count: number) {
  return (
    count % 10 >= 2 &&
    count % 10 <= 4 &&
    !(count % 100 >= 12 && count % 100 <= 14)
  );
}

export function rankedMeetings(count: number) {
  if (count === 1) return "1 mecz rankingowy";
  return `${count} ${few(count) ? "mecze rankingowe" : "meczów rankingowych"}`;
}

export function matches(count: number) {
  if (count === 1) return "1 mecz";
  return `${count} ${few(count) ? "mecze" : "meczów"}`;
}

export function places(count: number) {
  if (count === 1) return "1 miejsce";
  return `${count} ${few(count) ? "miejsca" : "miejsc"}`;
}

/** Genitive, e.g. "co najmniej 3 meczów". */
export function matchesGenitive(count: number) {
  return count === 1 ? "1 meczu" : `${count} meczów`;
}
