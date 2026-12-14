// The dot part: a status from the one list (kinds.json); the title is its words for a person who does not see the colour.
import { kindOf } from "./kinds";

export const Dot = ({ status, title }) => <i class="dot" data-status={kindOf("dot", "statuses", status)} title={title} role={title ? "img" : undefined} aria-label={title} />;
