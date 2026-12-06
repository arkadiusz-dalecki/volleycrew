let due: number | null = null;
const listeners = new Set<() => void>();

function set(value: number | null) {
  due = value;
  listeners.forEach((listener) => listener());
}

export const debtNotice = {
  get: () => due,
  show: (value: number) => set(value),
  clear: () => set(null),
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
