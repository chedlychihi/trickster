// The Agents section (docs/specs/board-agents-checks.md, "Agents at work"; drawn in board-sections-1.html): who works, on which story,
// for how long, what it committed; quiet ones first; a finished Codex job with its command. No Stop: no address stops an agent from a page.
import { useState } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { Button } from "../../shared/Button.jsx";
import { WARNING } from "../../shared/Copy.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Section, Segments } from "../Section.jsx";
import { useSize } from "../sizes.js";
import { titleOf, span } from "../../shared/words.js";

const MINUTE = 60000;
const toneOf = (role) => (/reviewer$/.test(role) ? "violet" : role === "builder" ? "blue" : role === "codex" ? "green" : "grey");

/** The cards in their order: quiet first, then the finished Codex jobs, then the longest running */
function cardsOf(meta, now) {
  const limit = (meta.quietMinutes ?? 0) * MINUTE;
  const running = [...(meta.agents || []), ...(meta.codex || []).map((job) => ({ role: "codex", story: job.story, since: job.since }))].map((agent) => {
    const silent = now - Date.parse(agent.doingAt);
    return { ...agent, ran: now - Date.parse(agent.since), quiet: limit > 0 && silent >= limit ? Math.floor(silent / MINUTE) : null };
  }).sort((a, b) => (b.quiet !== null) - (a.quiet !== null) || b.ran - a.ran);
  const done = (meta.codexDone || []).map((job) => ({ role: "codex", story: job.story, done: span(now - Date.parse(job.finishedAt)), files: job.files, quiet: null }));
  return [...running.filter((one) => one.quiet !== null), ...done, ...running.filter((one) => one.quiet === null)];
}

const timeOf = (card) => {
  if (card.done) return `done ${card.done} ago`;
  if (card.quiet !== null) return <span class="t-quiet">quiet for {card.quiet} min</span>;
  return card.usual ? `${Math.floor(card.ran / MINUTE)} of ~${Math.round(card.usual / 60)} min` : span(card.ran);
};
const Tile = ({ role }) => <span class="tile" data-role-tone={toneOf(role)}><Icon name="wrench" size={18} /></span>;

/** The command that takes a finished job's work, with its own Copy above the card's link */
function Collect({ id }) {
  const [result, setResult] = useState("");
  const command = `trickster codex collect ${id}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(command); setResult("Copied"); }
    catch { setResult("The browser did not allow copying. Click the text, then press Ctrl C."); }
  };
  return <>
    <div class="c-cmd" title={WARNING}><code tabindex="0">{command}</code><Button control="copy-command" label="Copy command" small onClick={copy}>{result === "Copied" ? result : "Copy"}</Button></div>
    {result && <p class="c-said" role="status">{result === "Copied" ? WARNING : result}</p>}
  </>;
}

function Files({ files }) {
  const { names, total } = files, more = total - names.length;
  return <div class="files">
    <span>{names.slice(0, 2).join(", ")}</span>
    {(names.length > 2 || more > 0) && <span>{names[2]}{more > 0 && ` and ${more} more`}</span>}
  </div>;
}

function AgentCard({ card, row, now }) {
  const id = card.story, title = row ? titleOf(row) : card.job || "No story";
  const what = card.done ? card.files && `${card.files.total} ${card.files.total === 1 ? "file" : "files"} changed` : card.model || card.doing;
  const steps = card.steps || [];
  return (
    <div class="cag" data-agent={id ?? ""} data-line={id ?? ""} data-quiet={card.quiet !== null ? "" : undefined} data-full={card.done || steps.length ? "" : undefined}>
      <StoryLine line={false} id={id ?? null} title={title} full={row?.title ?? title} facts={[id != null && `#${id}`, what]}
        lead={<span class="pair"><Tile role={card.role} /><span class="b"><span class="role-name">{card.role}</span><span>{timeOf(card)}</span></span></span>} />
      {card.done ? <div class="rest">{card.files && <Files files={card.files} />}<Collect id={id} /></div> : steps.length > 0 && <div class="rest">
        {[...steps].reverse().map((step, at) => <div class="st" data-agent-step key={at}><span class="x-m ok" aria-hidden="true">✓</span><span title={step.text}>{step.text}</span><span>{span(now - Date.parse(step.at))} ago</span></div>)}
      </div>}
    </div>
  );
}

export function AgentsStrip({ meta, rows }) {
  const now = Date.now(), cards = cardsOf(meta, now);
  const quiet = cards.filter((one) => one.quiet !== null).length;
  const collect = cards.filter((one) => one.done).length;
  const work = cards.length - quiet - collect;
  const ran = cards.filter((one) => !one.done).map((one) => one.ran);
  // the height in steps of one card row (80px); the lower edge shows once there is more than one row
  const lines = Math.ceil(cards.reduce((sum, one) => sum + (one.done || one.steps?.length ? 2 : 1), 0) / 2);
  const size = useSize("agents", 8, Math.min(2, lines), Math.min(20, lines));
  const first = cards[0], next = meta.plan?.next;
  const row = first && rows[first.story];
  const lead = first
    ? <StoryLine line={false} id={first.story ?? null} title={row ? titleOf(row) : first.job || "No story"} full={row?.title}
      lead={first.quiet !== null ? <span class="x-m quiet" /> : <span class="h-kind" data-role-tone={toneOf(first.role)}><Icon name="wrench" size={18} /></span>}
      facts={[first.story != null && `#${first.story}`, <span><span class="role-name">{first.role}</span>, {timeOf(first)}</span>]} />
    : next && <StoryLine line={false} id={next.id ?? null} title={next.short} lead={<span class="x-m todo" />} facts={[next.id != null && `#${next.id}`, "next in the plan"]} />;
  const words = [quiet > 0 && <span class="t-quiet">{quiet} quiet</span>, work > 0 ? `${work} at work` : !quiet && "Nobody is working", collect > 0 && <span class="t-you">{collect} to collect</span>].filter(Boolean);
  const longest = ran.length > 0 && span(Math.max(...ran));
  return (
    <Section name="agents" title="Agents" strip inert={!cards.length}
      answer={words.map((word, at) => <>{at > 0 && ", "}{word}</>)}
      bar={cards.length > 0 && <Segments tones={[...Array(quiet).fill("amber"), ...Array(work).fill("work"), ...Array(collect).fill("you")]} />}
      caption={longest ? `${ran.length > 1 ? "the longest has run" : "has run"} ${longest}` : undefined} lead={{ closed: lead }}
      size={lines > 1 ? size : undefined} unit={80} sizeSay={`${size.value} of ${lines} rows`}>
      {cards.length > 0 && <div class="c-scroll" style={size.value < size.max ? { maxHeight: `${size.value * 80 - 12}px` } : undefined}>
        <div class="c-grid">{cards.map((card, at) => <AgentCard key={`${card.role}${card.story}${at}`} card={card} row={rows[card.story]} now={now} />)}</div>
      </div>}
    </Section>
  );
}
