// The red line of a lost connection (docs/specs/new-dashboard.md, value 12; dash-9): how old the page is, when it tries again, and
// "Try now". The words are here, in one place (the drawing's wording; a changed drawing changes these lines only).
import { Button } from "./Button.jsx";
import { Dot } from "./Dot.jsx";

const WORDS = { title: "Connection lost", old: "Page is ", older: " old.", again: (seconds) => ` Retry in ${seconds} s.` };
/** "under a minute", "2 min", "1 h 5 min": how old the page is, in the words of the drawing */
const ageOf = (since, now) => {
  const minutes = Math.max(0, Math.floor((now - since) / 60000));
  return minutes < 1 ? "under a minute" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

export const Lost = ({ since, retryIn, onRetry, note }) => (
  <div data-lost role="alert" class="lost">
    <Dot status="red" />
    <b>{WORDS.title}</b>
    <span class="why">{WORDS.old}<time datetime={new Date(since).toISOString()}>{ageOf(since, Date.now())}</time>{WORDS.older}{WORDS.again(retryIn)}</span>
    {note ? <span class="why note" data-why>{note}</span> : null}
    <Button control="retry" onClick={onRetry} />
  </div>
);
