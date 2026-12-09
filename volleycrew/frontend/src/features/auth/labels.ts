export const priorityLabel = (value: string) =>
  ({ founder: "Założyciel", player: "Zawodnik", guest: "Gość" })[value] ??
  value;

export const initials = (first: string, last: string) =>
  `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
