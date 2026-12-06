const zone = "Europe/Warsaw";
export const dayNumber = new Intl.DateTimeFormat("pl-PL", {
  timeZone: zone,
  day: "2-digit",
});
export const weekdayShort = new Intl.DateTimeFormat("pl-PL", {
  timeZone: zone,
  weekday: "short",
});
const yearOf = new Intl.DateTimeFormat("pl-PL", {
  timeZone: zone,
  year: "numeric",
});

/** "wtorek, 12 listopada" (+ year when it is not the current one). */
export function chargeDay(value: string, now = new Date()) {
  const date = new Date(value);
  const sameYear = yearOf.format(date) === yearOf.format(now);
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: zone,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

/** "12 listopada" (+ year when it is not the current one). */
export function shortDay(value: string, now = new Date()) {
  const date = new Date(value);
  const sameYear = yearOf.format(date) === yearOf.format(now);
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: zone,
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

/** Polish plural of "spotkanie". */
export function meetings(count: number) {
  const tens = count % 100;
  const units = count % 10;
  const word =
    count === 1
      ? "spotkanie"
      : units >= 2 && units <= 4 && (tens < 12 || tens > 14)
        ? "spotkania"
        : "spotkań";
  return `${count} ${word}`;
}
