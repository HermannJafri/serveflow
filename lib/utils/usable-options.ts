export interface PickerOption {
  value: number;
  label: string;
}

/**
 * Options for picking something new: only what is active. Anything already
 * chosen that has since been switched off stays, marked "(inactive)", so it
 * shows by name and can be taken off — it just cannot be newly picked.
 */
export function usableOptions<T>(
  items: readonly T[],
  selected: readonly number[] | undefined,
  toOption: (item: T) => PickerOption,
  isActive: (item: T) => boolean,
): PickerOption[] {
  const chosen = new Set(selected ?? []);
  return items.flatMap((item) => {
    const option = toOption(item);
    if (isActive(item)) return [option];
    return chosen.has(option.value) ? [{ ...option, label: `${option.label} (inactive)` }] : [];
  });
}

/**
 * Active options, plus any chosen id they do not include — someone assigned
 * earlier and since switched off — named from `known` and marked "(inactive)".
 */
export function keepAssignedOptions(
  options: readonly PickerOption[],
  selected: readonly number[] | undefined,
  known: readonly { id: number; name: string }[] = [],
): PickerOption[] {
  const present = new Set(options.map((option) => option.value));
  const names = new Map(known.map((item) => [item.id, item.name]));
  const extra = (selected ?? [])
    .filter((id) => !present.has(id))
    .map((id) => ({ value: id, label: `${names.get(id) ?? `#${id}`} (inactive)` }));
  return [...options, ...extra];
}

/** Whether a record the API sent is switched on (records without the field are). */
export const isSwitchedOn = (item: object): boolean => (item as { isActive?: boolean }).isActive !== false;
