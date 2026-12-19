// The one section header of the window: icon, bold title, count pill, ghost action.
import { Icon } from "../shared/Icon.jsx";
import { Label } from "../shared/Label.jsx";

export const Head = ({ icon = "file", title, count, action, children }) => (
  <h3 class="story-h" data-head><Icon name={icon} size={15} /><b>{title}</b>{count != null && <Label>{count}</Label>}{children}{action && <span class="story-h-go">{action}</span>}</h3>
);
