// The small sign that says how the quick look opens (docs/specs/board-follow-ups.md, value 5); the style shows it on hover.
import { Icon } from "./Icon.jsx";

export const RightClick = () => <button type="button" class="rc" title="Quick view (right click)" aria-label="Quick view (right click)"><Icon name="eye" size={15} /></button>;
