// The one section header of the window: icon, bold title, count pill, ghost action.
import { Icon } from "../shared/Icon.jsx";
import { Label } from "../shared/Label.jsx";

export const Head = ({ icon = "file", title, count, action, boxed, children }) => (
  <h3 class="story-h" data-head><span class="story-h-icon" data-boxed={boxed || undefined}><Icon name={icon} size={15} /></span><b>{title}</b>{count != null && <Label>{count}</Label>}{children}{action && <span class="story-h-go">{action}</span>}</h3>
);
