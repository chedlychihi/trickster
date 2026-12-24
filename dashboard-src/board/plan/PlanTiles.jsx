// The Plan's lists beside Now and Next (docs/specs/board-look.md, "What each list holds"): Needs you and Drift live from /api/state,
// Done and Detours from /api/plan. Every text of a story is drawn as text.
import { useEffect, useState } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { Left } from "../../shared/Left.jsx";
import { Copy } from "../../shared/Copy.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { titleOf } from "../../shared/title.js";
import { ago } from "../../shared/words.js";
import { sayOf, askOf, VERBS } from "../needs/say.js";
import { Group } from "../Group.jsx";
import { CutList } from "../ListFoot.jsx";
import { shownOf } from "../sizes.js";

const NEEDS = 5, DETOURS = 4, DRAWN = 20;
// the gap kinds in their order, and the words the head and a row say
const GAPS = { "merged-not-done": "merged, not done", "outside-batch": "below the line", "no-description": "no description" };
const FILL = /<[^>]*>/;

const nameOf = (row, fallback) => ({ title: row ? titleOf(row) : fallback, full: row?.title || row?.short || fallback });

function NeedLine({ item, queue }) {
  const { need } = item, id = need.id;
  const entry = id != null ? queue.get(id) : null, failed = entry?.state === "failed", answered = entry && !failed;
  const href = need.kind === "codex" && need.address ? need.address : need.kind === "check" ? "/runs" : `/story/${id}`;
  const end = !answered ? <a class="btn p-btn" href={href}>{VERBS[need.kind]}</a>
    : entry.state === "held" ? <span class="need-undo"><button type="button" data-undo onClick={() => queue.undo(id)}>Undo</button><Left due={entry.due} /></span> : <span class="when">Sent</span>;
  const said = failed ? <span class="err" data-reason title={entry.reason}>{entry.reason}</span> : answered ? `Answered: ${entry.said}` : sayOf(item);
  return <div class="prow">
    <StoryLine copy id={id ?? null} {...nameOf(item.row, "A check is red")} lead={<span class="p-tile"><span class="x-m you" role="img" aria-label="Waits for you">!</span></span>}
      facts={[!failed && id != null && `#${id}`, said]} tip={failed ? undefined : answered ? entry.said : askOf(item)} end={end} />
  </div>;
}

export const NeedsList = ({ items, open, queue }) => <Group name="Needs you" list="needs" count={items.length && open} empty="Nothing waits">
  <CutList count={items.length} rows={NEEDS}>{items.map((item) => <NeedLine key={item.need.kind + (item.need.id ?? item.need.run)} item={item} queue={queue} />)}</CutList>
</Group>;

/** Copies, never runs. A refused copy leaves the command selectable */
function useCopy(command) {
  const [state, set] = useState("");
  useEffect(() => { if (state !== "done") return; const timer = setTimeout(() => set(""), 2000); return () => clearTimeout(timer); }, [state]);
  return [state, async () => { try { await navigator.clipboard.writeText(command); set("done"); } catch { set("refused"); } }];
}
const Refused = ({ command }) => <div class="p-refused"><Copy text={command} line /><span class="hint">The browser did not allow copying. Click the text, then press Ctrl C.</span></div>;

function DriftLine({ need, row, what }) {
  const { command, id } = need, [state, copy] = useCopy(command), pr = row?.link?.pr;
  return <>
    <div class="prow" data-gap={need.gap}>
      <StoryLine copy id={id} {...nameOf(row, `#${id}`)}
        lead={pr ? <span class="prt"><small>PR</small>{pr}</span> : <span class="p-sign"><Icon name="triangle" size={16} /></span>}
        facts={[`#${id}`, what && (GAPS[need.gap] || need.gap), what && FILL.test(command || "") && "Replace the <…> words first"]}
        end={what && command && <button type="button" class="p-copy" title={command} aria-label={state === "done" ? "Copied" : `Copy the fix command of #${id}`} onClick={copy}><Icon name={state === "done" ? "done" : "copy"} size={14} /></button>} />
    </div>
    {state === "refused" && <Refused command={command} />}
  </>;
}

export function DriftList({ gaps, rows }) {
  const kinds = [...Object.keys(GAPS), ...gaps.map((item) => item.need.gap)].filter((gap, at, all) => all.indexOf(gap) === at);
  const count = kinds.map((gap) => [gaps.filter((item) => item.need.gap === gap).length, gap]).filter(([n]) => n).map(([n, gap]) => `${n} ${GAPS[gap] || gap}`).join(", ");
  const { command } = gaps[0]?.need || {};
  // one button in the head only when one command fixes every row
  const one = Boolean(command) && gaps.every((item) => item.need.gap === "merged-not-done" && item.need.command === command);
  const [state, copy] = useCopy(command);
  const sorted = kinds.flatMap((gap) => gaps.filter((item) => item.need.gap === gap));
  return <Group name="Drift" list="drift" count={gaps.length && count} empty="None"
    action={one && <button type="button" class="btn" data-fix title={command} onClick={copy}><Icon name={state === "done" ? "done" : "copy"} size={13} />{state === "done" ? "Copied" : "Copy fix command"}</button>}>
    {one && state === "refused" && <Refused command={command} />}
    <CutList count={sorted.length} rows={Math.max(2, rows)}>{sorted.map(({ need, row }) => <DriftLine key={`${need.id}-${need.gap}`} need={need} row={row} what={!one} />)}</CutList>
  </Group>;
}
/** Drift's rows: one less than Needs you shows */
export const driftRows = (needs) => shownOf(needs, NEEDS) - 1;

const PrLink = ({ pr, url }) => <span>PR <a class="p-pr" href={url} aria-disabled={url ? undefined : "true"} title={url ? `Open PR ${pr}` : "No GitHub remote configured"}>{pr}</a></span>;

const FinishedLine = ({ one, fact, tip }) => <div class="prow">
  <StoryLine copy id={one.id} title={one.short} full={one.title} lead={<span class="p-sign"><span class="x-m ok" role="img" aria-label="Done">✓</span></span>}
    facts={[`#${one.id}`, one.pr && <PrLink pr={one.pr} url={one.prUrl} />, fact]} tip={tip} />
</div>;

export const DetourList = ({ rows }) => <Group name="Detours" list="detours" count={rows.length} empty="None">
  <CutList count={rows.length} rows={DETOURS}>{rows.map((one) => <FinishedLine key={one.id} one={one} fact={one.why} tip={one.why} />)}</CutList>
</Group>;

/** Every row is here already; 20 are drawn and 20 more near the end. One row less than Detours shows, at least 3 */
export function DoneList({ rows, total, detours, clock }) {
  const [drawn, setDrawn] = useState(DRAWN);
  const some = rows.slice(0, drawn);
  return <Group name="Done in this plan" list="done" count={total > 0 && `${total} ${total === 1 ? "story" : "stories"}`} empty="Nothing finished yet">
    <CutList watch count={some.length} total={rows.length} more={() => setDrawn(some.length + DRAWN)} rows={Math.max(3, shownOf(detours, DETOURS) - 1)}>
      {some.map((one) => <FinishedLine key={one.id} one={one} fact={ago(one.at, clock)} />)}
    </CutList>
  </Group>;
}
