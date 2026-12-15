// Each stage arranges its Now, owner answer, prompt, pictures and job from the same story data.
import { NeedRow } from "../board/NeedRow.jsx";
import { Copy } from "./Copy.jsx";
import { Codex } from "./Codex.jsx";

const NOW = {
  inbox: ["Waits in the Inbox", "You choose where it goes", "Move it when you are ready"],
  todo: ["Waits in To do", "A spec, then the tests and the build", "Copy the prompt to start it"],
  spec: ["The spec is being written", "Tests come next, written to fail first", "Answer when a question comes"],
  tests: ["Tests are being written", "Then a builder starts", "Nothing to do"],
  building: ["Waits for a builder", "A builder takes it, or you start it yourself", "Nothing to do"],
  checks: ["Checks run", "Then you look at it", "Nothing to do"],
  look: ["Waits for your answer", "Yes starts the build, a change goes back to Spec", "Answer below"],
  merge: ["Checks and reviews passed", "It merges by itself", "Nothing to do"],
  hold: ["On hold", "Move it when it is ready", "Nothing to do"],
  done: ["What changed", "The story is finished", "Nothing to do"],
};
export function Stage({ row, stage, data, state, queue, off, reload }) {
  const need = (state.meta.status?.needsList || []).find((one) => one.id === row.id), entry = queue.get(row.id);
  let now = NOW[row.stage === "hold" ? "hold" : stage] || [stage, "The story continues in this stage", "Nothing to do"];
  const job = data.codex;
  if (stage === "building" && data.runs?.some((one) => one.outcome === "running" && one.role !== "codex")) now = ["Builder is running the last tests", "Three reviews, then it merges by itself", "Nothing to do"];
  if (job) now = ({ running: ["Codex is working", "You collect its change", "Nothing to do"], done: job.files.length ? ["Codex finished the change", "Collect it, then its checks run", "Read the changes, then run the command"] : ["Codex changed no file", "Run the job again, or give it to a builder", "Decide which"], red: ["Codex’s change did not pass", "Run it again, or give it to a builder", "Run the command, or move the story"], collected: ["The change is collected", "Checks, then reviews", "Nothing to do"], unreadable: ["Codex finished the change", "Collect it, then its checks run", "Try again, or open the job’s folder"] })[job.state] || now;
  if (data.prompt) now = [now[0], now[1], "Copy the prompt to start it"];
  const answer = need && ["question", "blocker", "round cap", "look", "merge", "proposal"].includes(need.kind);
  return <div class="story-stage" data-stage-form={stage}>
    {answer && <section class="story-answer"><h3>{need.kind === "look" ? "Your look" : "Answer"}</h3><NeedRow item={{ need, row }} entry={entry} queue={queue} off={off} window /></section>}
    <section><h3>Now</h3><div class="story-box" data-win-now><p>{stage === "done" ? data.resolution?.reason || data.details || now[0] : now[0]}</p><p><span>Next</span>{now[1]}</p><p><span>You</span>{row.needs ? "Answer below" : !data.prompt && stage === "todo" ? "Nothing to do" : now[2]}</p></div></section>
    {(row.pictures || []).length > 0 && <section><h3>Pictures <span>{row.pictures.length}</span></h3><div class="story-pictures">{row.pictures.map((picture) => <figure data-picture key={picture.name}><a href={`/api/pictures/${encodeURIComponent(picture.name)}`} target="_blank" rel="noopener"><img src={`/api/pictures/${encodeURIComponent(picture.name)}`} alt={picture.label || "Story picture"} /></a><figcaption>{picture.label || picture.name}</figcaption></figure>)}</div></section>}
    {data.prompt && <section><h3>Start prompt</h3><Copy prompt text={data.prompt} hint="Paste it into Claude Code in this project. The story moves when work starts." /></section>}
    <Codex job={job} id={row.id} reload={reload} now={state.now} />
  </div>;
}
