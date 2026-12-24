// The small sign that says how the quick look opens (docs/specs/board-follow-ups.md, value 5); the style shows it on hover.
import { Icon } from "./Icon.jsx";

export const RightClick = () => <span class="rc" aria-hidden="true"><Icon name="eye" size={15} />Right click</span>;
