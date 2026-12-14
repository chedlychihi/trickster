// The button part (docs/specs/new-dashboard.md, values 2 and 11): its kinds and tones come from the one list (kinds.js). A control with an
// id is a row of controls.json; one that needs the key is off without it and says why next to itself. Every other button of a page is a
// plain button with an onClick of its own.
import controls from "./controls.json";
import { kindOf } from "./kinds";

const LOOK = "This browser can only look. To make changes, run: trickster dashboard --link";
const hasKey = () => { try { return Boolean(localStorage.getItem("trickster-key")); } catch { return false; } };

export function Button({ control, kind, tone, small, onClick, children }) {
  const row = control ? controls.find((one) => one.id === control) : null;
  if (control && !row) throw new Error(`the control "${control}" has no row in shared/controls.json`);
  const off = Boolean(row?.key) && !hasKey();
  return (
    <>
      <button type="button" class="btn" data-kind={kindOf("button", "kinds", kind)} data-tone={kindOf("button", "tones", tone)} data-small={small ? "" : undefined} data-control={control} disabled={off} onClick={onClick}>
        {children ?? row?.label}
      </button>
      {off && <span data-why class="why">{LOOK}</span>}
    </>
  );
}
