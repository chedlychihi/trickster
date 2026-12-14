// The one reader of scripts/dashboard/ui/kinds.json for the new parts (docs/specs/new-dashboard.md, value 2): a part asks here whether
// a kind is in its list, and a kind no list has is refused with its name, never drawn as something else.
import kinds from "../../scripts/dashboard/ui/kinds.json";

/** The kind itself when the part's list has it; the first of the list when none is asked for; an Error for any other */
export function kindOf(part, list, value) {
  const names = kinds[part][list];
  if (value === undefined) return names[0];
  if (!names.includes(value)) throw new Error(`${part}.${list} has no kind "${value}" (scripts/dashboard/ui/kinds.json)`);
  return value;
}
