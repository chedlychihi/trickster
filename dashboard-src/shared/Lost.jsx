// The red line of a lost connection (docs/specs/new-dashboard.md, value 12; dash-9): since when the page is old, when it tries again, and
// "Try now". The words are here, in one place (the drawing's wording of the spec; a changed drawing changes these lines only).
import { Button } from "./Button.jsx";
import { Dot } from "./Dot.jsx";

const WORDS = { title: "Connection lost", seen: "You see the page as it was ", again: (seconds) => `. Trying again in ${seconds} s.` };
const ago = (since, now) => { const minutes = Math.floor((now - since) / 60000); return minutes < 1 ? "a moment ago" : `${minutes} min ago`; };

export const Lost = ({ since, retryIn, onRetry }) => (
  <div data-lost role="alert" class="lost">
    <Dot status="red" />
    <b>{WORDS.title}</b>
    <span class="why">{WORDS.seen}<time datetime={new Date(since).toISOString()}>{ago(since, Date.now())}</time>{WORDS.again(retryIn)}</span>
    <Button control="retry" onClick={onRetry} />
  </div>
);
