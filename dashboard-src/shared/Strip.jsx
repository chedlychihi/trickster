// A strip of the Board's top: one line with its name, a bar, what it says and one time; it opens in place to its detail (value 4).
import { Fold } from "./Fold.jsx";
import { Bar } from "./Bar.jsx";

export const Strip = ({ name, segments, said, time, children }) => (
  <Fold name={`strip-${name.toLowerCase()}`} summary={<><b>{name}</b><Bar segments={segments} label={`${name}: ${said}`} /><span class="said">{said}</span><span class="when">{time}</span></>}>
    {children}
  </Fold>
);
