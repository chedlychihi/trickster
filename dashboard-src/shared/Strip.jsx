// A strip of the Board's top: one line with its name, a bar (or a short text in its place), what it says and one time; it opens in place to
// its detail (value 4). A strip with nothing to show inside has no arrow.
import { Fold } from "./Fold.jsx";
import { Bar } from "./Bar.jsx";
import { Icon } from "./Icon.jsx";

export const Strip = ({ name, segments, lead, said, time, plain, children }) => (
  <Fold name={`strip-${name.toLowerCase()}`} strip={name.toLowerCase()} summary={<>
    <span class="chev" data-plain={plain ? "" : undefined}><Icon name="right" size={14} /></span>
    <b>{name}</b>
    {segments ? <Bar segments={segments} label={`${name}: ${typeof said === "string" ? said : ""}`} /> : <span class="lead">{lead}</span>}
    <span class="said">{said}</span><span class="when">{time}</span>
  </>}>
    {children}
  </Fold>
);
