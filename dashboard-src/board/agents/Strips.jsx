// The Agents section (docs/specs/board-agents-checks.md, "Agents at work"; drawn in board-sections-1.html): who works, on which story,
// for how long, what it committed; quiet ones first; a finished Codex job with its command. No Stop: no address stops an agent from a page.
import { useState } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { Button } from "../../shared/Button.jsx";
import { WARNING } from "../../shared/Copy.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Section, Segments, HeadSign } from "../Section.jsx";
import { useRows } from "../sizes.js";
import { Group } from "../../shared/List.jsx";
import { CutList } from "../../shared/Foot.jsx";
import { GridRow } from "../../shared/GridRow.jsx";
import { Opener } from "../../shared/Opener.jsx";
import { Reports, useReports } from "./Reports.jsx";
import { titleOf, span, quietFor } from "../../shared/words.js";

const MINUTE = 60000;
const toneOf = (role) => (/reviewer$/.test(role) ? "violet" : role === "builder" ? "blue" : role === "codex" ? "green" : "grey");

/** The cards in their order: quiet first, then the finished Codex jobs, then the longest running */
function cardsOf(meta, now) {
  const running = [...(meta.agents || []), ...(meta.codex || []).map((job) => ({ role: "codex", story: job.story, since: job.since }))].map((agent) => {
    return { ...agent, ran: now - Date.parse(agent.since), quiet: quietFor(agent.doingAt, meta.quietMinutes, now) };
  }).sort((a, b) => (b.quiet !== null) - (a.quiet !== null) || b.ran - a.ran);
  const done = (meta.codexDone || []).map((job) => ({ role: "codex", story: job.story, done: span(now - Date.parse(job.finishedAt)), files: job.files, quiet: null }));
  return [...running.filter((one) => one.quiet !== null), ...done, ...running.filter((one) => one.quiet === null)];
}

const timeOf = (card) => {
  if (card.waits) return "waiting for its run";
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

function AgentCard({ card, row, now }) {
  const [open,setOpen]=useState(false), id=card.story, title=row ? titleOf(row) : card.job || "No story", steps=card.steps || [];
  const canOpen=Boolean(steps.length || card.files?.total), done=Boolean(card.done);
  const details=done ? card.files && `${card.files.total} files changed` : steps.length ? `${steps.length} ${steps.length===1 ? "commit" : "commits"}` : "";
  const fields={ sign:<Tile role={card.role} />, kind:<span class="b"><span class="role-name">{card.role}</span><span>{done ? "finished" : card.model || null}</span></span>,
    story:<StoryLine own line={false} id={id ?? null} title={title} full={row?.title ?? title} facts={[id!=null && `#${id}`,details]} />,
    time:<span class="b"><span class={done ? "t-you" : undefined}>{done ? "to collect" : card.usual ? `${Math.floor(card.ran/MINUTE)} of ~${Math.round(card.usual/60)} min` : span(card.ran)}</span><span>{card.waits || done || card.quiet!==null ? timeOf(card) : steps.length ? `commit ${span(now-Date.parse(steps.at(-1).at))} ago` : null}</span></span> };
  const attrs={ "data-agent":id ?? "", "data-line":id ?? "", "data-quiet":card.quiet!==null ? "" : undefined };
  if (!canOpen) return <GridRow {...attrs} {...fields} class="cag" />;
  return <Opener as="div" {...attrs} class="cag" open={open} onOpen={setOpen} endSign headClass="grid-row-head" head={<GridRow {...fields} />}>
    {done ? <div class="agent-files">{card.files && <div class="files">{card.files.names.join(", ")}{card.files.total>card.files.names.length && ` and ${card.files.total-card.files.names.length} more`}</div>}<Collect id={id} /></div> : [...steps].reverse().map((step,at)=><GridRow key={at} data-agent-step class="agent-step" sign={<i />} kind={<span title={step.text}>{step.text}</span>} time={`${span(now-Date.parse(step.at))} ago`} />)}
  </Opener>;
}
export function AgentsStrip({ meta, rows }) {
  const now=Date.now(), cards=cardsOf(meta,now), report=useReports(meta), total=report.total || 0;
  const quiet=cards.filter(one=>one.quiet!==null).length, collect=cards.filter(one=>one.done).length, work=cards.length-quiet-collect;
  const size=useRows("agents",Math.max(cards.length,total),7), first=cards[0], row=first && rows[first.story];
  const lead=first ? <StoryLine line={false} id={first.story ?? null} title={row ? titleOf(row) : first.job || "No story"} full={row?.title} lead={<HeadSign><Icon name="wrench" size={18} /></HeadSign>} facts={[first.story!=null && `#${first.story}`,first.role,timeOf(first)]} /> : report.lead;
  const words=[work>0 && `${work} at work`,collect>0 && `${collect} to collect`].filter(Boolean).join(", ");
  const ran=cards.filter(one=>!one.done).map(one=>one.ran), longest=ran.length ? `the longest has run ${span(Math.max(...ran))}` : "";
  const empty=report.total===0 && !cards.length;
  return <Section name="agents" title="Agents and reports" strip inert={empty} answer={empty ? "Nobody at work, no reports yet" : <>{quiet>0 && <span class="t-quiet">{quiet} quiet</span>}{quiet>0 && words ? ", " : null}{words || (quiet ? null : "Nobody at work")}{report.total===0 && ", no reports yet"}</>}
    bar={cards.length>0 && <Segments tones={[...Array(quiet).fill("amber"),...Array(work).fill("work"),...Array(collect).fill("you")]} />}
    caption={[longest,report.news.size>0 && `${report.news.size} new reports`].filter(Boolean).join(", ")} lead={{closed:lead}}
    onOpen={value=>{if(value && report.docs.data) report.docs.retry();}} size={size.max>1 ? size : null} unit={51} sizeSay={`${size.value} rows in each half`}>
    <div class="agents-reports" data-both={cards.length>0 && total>0 ? "" : undefined}>
      <Group name="Agents" count={cards.length} empty="Nobody at work"><div class="row-grid">
        <CutList count={cards.length} rows={size.value}>{cards.map((card,at)=><AgentCard key={`${card.role}:${card.story}:${at}`} card={card} row={rows[card.story]} now={now} />)}</CutList>
      </div></Group>
      <Reports report={report} size={size} />
    </div>
  </Section>;
}
