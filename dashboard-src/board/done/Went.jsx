// "How it went" (docs/specs/done-section-look.md, part 2): what was started and is not finished at the top of the left half, main at
// the top of the right one (board-hotfix.md, value 5); the night report heads the left list. Every text is a string of the page.
import { useRef, useState } from "preact/hooks";
import { useWheel } from "../../shared/wheel.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { plural, stageWord } from "../../shared/words.js";
import { Opener } from "../../shared/Opener.jsx";
import { Open } from "./Rows.jsx";
import { timeWords } from "./words.js";

const short = (at, now) => timeWords(Date.parse(at), now).replace(/^today, /, "");

export function Report({ report, clock, reports }) {
  const [doc, setDoc] = useState(null);
  const open = () => { reports.read(report); setDoc({ ...report, kind: "night" }); };
  return <div class="went-b" data-went-report>
    <span class="went-sign"><Icon name="file" size={18} /></span>
    <button type="button" class="b went-open" onClick={open}>
      <span title={report.title}>{report.title}</span>
      <span>{reports.unread(report) && <><span class="t-new">New</span> · </>}written at {short(report.at, clock)}</span>
    </button>
    {doc && <reports.Window key={`${doc.dir}/${doc.name}`} doc={doc} onClose={() => setDoc(null)} />}
  </div>;
}

const Sign = ({ row }) => <span class="went-sign" data-tone={row.waits ? "you" : undefined} style={{ "--c": row.waits ? "var(--you)" : `var(--stage-${row.stage}, var(--accent))` }}><Glyph stage={row.stage} /></span>;

function Unfinished({ rows, meta }) {
  const [open, setOpen] = useState(false), list = useRef(null);
  useWheel(list, ".done-one");
  const stageOf = (row) => stageWord(meta.columns?.find((column) => column.id === row.stage) || { id: row.stage });
  const line = (row, facts, inList) => <StoryLine line={inList} id={row.id} title={row.short || row.title} full={row.title} lead={<Sign row={row} />} facts={facts} />;
  if (rows.length === 1) return <div class="went-b" data-went-open>{line(rows[0], [`#${rows[0].id}`, `not finished, in ${stageOf(rows[0])}`], false)}</div>;
  return <Opener as="div" class="went-many" data-went-open open={open} onOpen={setOpen} sign={false} headClass="went-b" head={<>
      <Open open={open} onClick={() => setOpen(!open)}><span class="b"><span>{rows.length} not finished</span><span title={rows.map((row) => `#${row.id}`).join(", ")}>{rows.map((row) => `#${row.id}`).join(", ")}</span></span></Open>
    </>}>
    {<div class="scroll went-list" ref={list}>{rows.map((row) => <div key={row.id} class="done-r done-one">{line(row, [`#${row.id}`, stageOf(row)], true)}</div>)}</div>}
  </Opener>;
}

/** Main's words (done-section-data.md): [sign, title, second line] */
function wordsOf(main, since, clock) {
  if (main.state === "unread") return [null, "Main not read", ""];
  if (main.state === "green") return ["ok", "Main is green", `again since ${short(main.since, clock)}`];
  const title = main.system ? `Main is red on ${main.system}` : "Main is red";
  if (main.capped) return ["bad", title, `the last ${main.runs} runs, none passed`];
  // "none passed" says enough while the red began since you last looked; else its real start
  const fresh = !main.passed && Date.parse(main.since) > since;
  return ["bad", title, fresh ? `${plural(main.runs, "run")}, none passed` : `red since ${short(main.since, clock)}, ${plural(main.runs, "run")}`];
}

function Main({ main, since, clock }) {
  const [sign, title, more] = wordsOf(main, since, clock);
  return <div class="went-b" data-went-main>
    <span class="went-sign">{sign ? <span class={`x-m ${sign}`} aria-hidden="true">{sign === "ok" ? "✓" : "✕"}</span> : <Icon name="alert" size={18} />}</span>
    <span class="b"><span>{main.url ? <a href={main.url} target="_blank" rel="noreferrer">{title}</a> : title}</span><span>{more}</span></span>
  </div>;
}

export function Went({ data, meta, clock }) {
  const { main, open = [], since } = data;
  if (!main && !open.length) return null;
  return <div class="done-went">
    <div class="went-left">{open.length > 0 && <Unfinished rows={open} meta={meta} />}</div>
    <div class="went-right">{main && <Main main={main} since={since} clock={clock} />}</div>
  </div>;
}
