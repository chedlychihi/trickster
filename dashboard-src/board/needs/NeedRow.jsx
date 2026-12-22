// One thing that waits for the owner (docs/specs/new-dashboard.md, value 3; dash-1, dash-3, dash-11): a line that opens in place to its
// answers. An answer folds the line (it says what was answered, with Undo for 8 s), the page sends it afterwards, once. A refusal opens
// the line again with the server's reason, the answer still in its field. Text of a story is only ever drawn as text.
import { useEffect, useRef, useState } from "preact/hooks";
import { Button } from "../../shared/Button.jsx";
import { Dot } from "../../shared/Dot.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { sayOf } from "../data.js";
import { titleOf, cut } from "../../shared/words.js";
import { Copy as CommandCopy, WARNING } from "../../shared/Copy.jsx";

const VERBS = { question: "Answer", blocker: "Answer", "round cap": "Pick one", look: "Look", merge: "Merge", codex: "Collect", proposal: "Review", check: "Open" };
const CHOICES = [["more", "More rounds", "Give it two more fix rounds"], ["accept", "Accept as it is", "Take it as it is and go on"], ["split", "Split it", "Split it into smaller stories"], ["drop", "Drop it", "Drop the story"]];

const Left = ({ due }) => {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(timer); }, []);
  return <>{Math.max(0, Math.ceil((due - Date.now()) / 1000))} s</>;
};

export function NeedRow({ item, entry, queue, off, window: inWindow = false, hideUndo = false }) {
  const { need, row } = item, id = need.id;
  const [text, setText] = useState(""), [hint, setHint] = useState("");
  const [changing, setChanging] = useState(false);
  const box = useRef(null), field = useRef(null);
  const state = entry ? (entry.state === "failed" ? "failed" : "answered") : "open";
  useEffect(() => { if (state === "failed" && box.current) box.current.open = true; }, [state]);
  useEffect(() => { if (inWindow && box.current) box.current.open = true; }, [inWindow]);
  const title = row ? titleOf(row) : "A check is red";
  const hold = (said, address, body) => { setHint(""); queue.add({ id, said, address, body }); };
  const write = (verdict) => { // an answer from the field: empty says so and sends nothing
    const own = field.current ? field.current.value : text;
    if (!own.trim()) { setHint("Write your answer first."); field.current?.focus(); return; }
    if (verdict) hold(`Needs changes: ${cut(own, 80)}`, `/api/story/${id}/look`, { verdict: "changes", text: own.trim() });
    else hold(cut(own, 90), `/api/stories/${id}/answer`, { text: own.trim(), expect: need.updatedAt });
  };
  const asks = ["question", "blocker"].includes(need.kind) || (need.kind === "look" && !inWindow);
  const answerField = <textarea ref={(el) => { field.current = el; if (el && text && !el.value) el.value = text; }} data-answer-text aria-label={need.kind === "look" ? "What should change?" : "Your answer"} maxLength={need.kind === "look" ? 500 : 2000} rows={3} placeholder={need.kind === "look" ? "What should change?" : "Your answer"} onInput={(event) => setText(event.target.value)} />;
  const reason = entry?.reason || hint;
  return (
    <details class="need" ref={box} data-need={id ?? need.run} data-kind={need.kind} data-state={state}>
      <summary>
        <Dot status={state === "answered" ? "green" : state === "failed" ? "red" : "amber"} />
        <span class="need-t"><b data-title title={row?.title}>{title}</b>{id != null && <em class="n">#{id}</em>}{state === "answered" ? <span class="said">Answered: {entry.said}</span> : <p>{sayOf(item)}</p>}</span>
        {state === "answered" ? (entry.state === "held" ? <span class="need-undo">{!hideUndo && <button type="button" data-undo onClick={(event) => { event.stopPropagation(); queue.undo(id); }}>Undo</button>}<Left due={entry.due} /></span> : <span class="when">Sent</span>)
          : <span class="act">{VERBS[need.kind]}<Icon name="right" size={14} /></span>}
      </summary>
      {state !== "answered" && (
        <div class="need-in">
          {row?.needs && need.kind !== "round cap" ? <p class="ask">{row.needs}</p> : null}
          {inWindow && need.kind === "look" && !row?.needs && <p class="ask">Are these the screens to build?</p>}
          {need.kind === "round cap" && <><p class="ask">{row?.needs}</p><div class="btns">{CHOICES.map(([choice, label, what]) => (
            <Button key={choice} control="round-cap" choice={choice} off={off} onClick={() => hold(what, `/api/stories/${id}/answer`, { text: choice, expect: need.updatedAt })}>{label}</Button>))}</div></>}
          {asks && answerField}
          <div class="btns">
            {["question", "blocker"].includes(need.kind) && <Button control="answer" kind="primary" off={off} onClick={() => write()}>Send answer</Button>}
            {need.kind === "look" && <><Button control="look-ok" kind="primary" off={off} onClick={() => hold("Looks good", `/api/story/${id}/look`, { verdict: "ok" })}>{inWindow ? "Yes, build it" : undefined}</Button><Button control="look-changes" off={off} onClick={() => inWindow ? setChanging(true) : write("changes")}>{inWindow ? "Change something" : undefined}</Button></>}
            {need.command && <CommandCopy text={need.command} hint={need.kind === "codex" ? WARNING : undefined} />}
            {need.address && need.kind === "codex" && <a class="btn" href={need.address}>Open the change</a>}
            {need.kind === "check" && <a class="btn" href="/runs">Open the check</a>}
            {id != null && !inWindow && <a class="btn" href={`/story/${id}`}>Open story</a>}
          </div>
          {inWindow && need.kind === "look" && changing && <div class="story-look-feedback"><label>What should change?{answerField}</label><div class="btns"><button type="button" class="btn" data-kind="primary" data-send-changes disabled={off} onClick={() => !off && write("changes")}>Send</button><button type="button" class="btn" onClick={() => { setChanging(false); setText(""); }}>Cancel</button></div></div>}
          {reason ? <p class="err" data-reason><Icon name="x" size={14} />{reason}</p> : null}
        </div>
      )}
    </details>
  );
}
