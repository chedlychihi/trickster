// The segmented bar: one segment for each part of a plan or a check, its tone from the label list; no tone is an empty segment.
import { kindOf } from "./kinds";

export const Bar = ({ segments, label }) => (
  <div class="segs" role="img" aria-label={label}>
    {segments.map((tone, at) => <i key={at} data-tone={tone ? kindOf("chip", "tones", tone) : "none"} />)}
  </div>
);
