import { useId } from "react";

export const DEFAULT_CAPACITY = 14;
export const MIN_CAPACITY = 2;

export function CapacityField({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>Maksymalna liczba osób</label>
      <input
        id={id}
        name="meeting-capacity"
        type="number"
        inputMode="numeric"
        min={MIN_CAPACITY}
        max={DEFAULT_CAPACITY}
        step={1}
        required
        aria-describedby={id + "-hint"}
        disabled={disabled}
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <small id={id + "-hint"}>
        Od {MIN_CAPACITY} do {DEFAULT_CAPACITY} osób. Kolejne osoby trafią do
        rezerwy.
      </small>
    </div>
  );
}
