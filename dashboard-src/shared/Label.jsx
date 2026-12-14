// The label part (a chip): one list of tones in kinds.json, so a new label is one line there (docs/specs/new-dashboard.md, value 2).
import { kindOf } from "./kinds";

export const Label = ({ tone, children }) => <span class="chip" data-tone={kindOf("chip", "tones", tone)}>{children}</span>;
