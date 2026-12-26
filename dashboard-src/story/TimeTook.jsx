// The last line of "Where it stands" (docs/specs/cost-on-screen.md): one sentence, and one line a step on a click.
import { Opener } from "../shared/Opener.jsx";
import { took } from "../shared/words.js";

const count = (n, word) => `${n}\u00a0${word}${n === 1 ? "" : "s"}`;

function tokenWords({ written, codex, runs }) {
  if (written === null) return "Tokens not measured.";
  const without = [codex && "Codex", runs && count(runs, "run")].filter(Boolean).join(" and ");
  return `${written}\u00a0tokens written${without ? `, without ${without}` : ""}.`;
}

function sentence({ kind, days, seconds, agentSeconds, untimed, tokens }) {
  if (kind === "old") return `Not measured. Numbers go back ${days}\u00a0days.`;
  if (kind === "none") return "Not measured.";
  return [seconds !== null && `${took(seconds)} ${kind === "merged" ? "from start to merge" : "since the start"}.`,
    agentSeconds !== null && `Agents ran ${took(agentSeconds)}${seconds !== null && agentSeconds > seconds ? ", some side by side" : ""}.`,
    untimed > 0 && `${count(untimed, "run")} ${untimed === 1 ? "was" : "were"} not measured.`,
    tokens && tokenWords(tokens)].filter(Boolean).join(" ");
}

export function TimeTook({ time }) {
  const head = <><b class="story-label">{time.finished ? "Time it took" : "Time so far"}</b><span class="story-line-text">{sentence(time)}</span></>;
  if (!time.steps.length) return <div class="story-time" data-time><div class="story-line"><i class="story-mark" />{head}</div></div>;
  return <Opener as="div" class="story-time" data-time headClass="story-line" head={head}>
    <div class="story-steps">{time.steps.map(({ step, seconds, wrote }) => <div key={step} data-time-step={step}>
      <span>{step}</span><span>{took(seconds)}</span><span>{step === "Checks" ? " on GitHub" : wrote ? " · " : ""}</span><span>{wrote}</span>
    </div>)}</div>
    <p class="story-without">Without the main conversation, which works on many stories at once.</p>
  </Opener>;
}
