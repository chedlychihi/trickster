// The button part (docs/specs/new-dashboard.md, values 2 and 11): its kinds and tones come from the one list (kinds.js). A control with an
// id is a row of controls.json; one that needs the key is off without it, and a page can switch it off for another reason (`off`: the
// connection is lost). The page that holds such controls says why in one line ([data-why], see board/needs/Needs.jsx), not beside each. Every
// other button of a page is a plain button with an onClick of its own.
import controls from "./controls.json";
import { kindOf } from "./kinds";
import { keyOf } from "./write.js";

// the attribute is set by hand: one function for each state, so a button that stays as it is is not touched when the page is drawn again
const turnOff = (el) => el?.setAttribute("disabled", "");
const turnOn = (el) => el?.removeAttribute("disabled");

export function Button({ control, choice, kind, tone, small, off, pressed, onClick, children, label }) {
  const row = control ? controls.find((one) => one.id === control) : null;
  if (control && !row) throw new Error(`the control "${control}" has no row in shared/controls.json`);
  const disabled = Boolean(off) || (Boolean(row?.key) && !keyOf());
  return (
    <button type="button" class="btn" aria-label={label} aria-pressed={pressed} ref={disabled ? turnOff : turnOn} data-kind={kindOf("button", "kinds", kind)} data-tone={kindOf("button", "tones", tone)} data-small={small ? "" : undefined} data-control={control} data-answer={choice} onClick={(event) => !disabled && onClick?.(event)}>
      {children ?? row?.label}
    </button>
  );
}
