// Each stage's words for the Now card, and its prompt, pictures and Codex job, from the same story data.
import { Copy } from "../shared/Copy.jsx";
import { Codex } from "./Codex.jsx";
import { Pictures } from "./Pictures.jsx";
import { Head } from "../shared/Head.jsx";

const NOW = {
  inbox: ["A new idea", "Ideas are sorted in chat", "Say in chat what to do with it"],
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
export function nowLines(row, stage, data) {
  let now = NOW[row.hold || row.stage === "hold" ? "hold" : stage] || [stage, "The story continues in this stage", "Nothing to do"];
  const job = data.codex;
  if (stage === "building" && data.runs?.some((one) => one.outcome === "running" && one.role !== "codex")) now = ["Builder is running the last tests", "Three reviews, then it merges by itself", "Nothing to do"];
  if (job) now = ({ running: ["Codex is working", "You collect its change", "Nothing to do"], done: job.files.length ? ["Codex finished the change", "Collect it, then its checks run", "Read the changes, then run the command"] : ["Codex changed no file", "Run the job again, or give it to a builder", "Decide which"], red: ["Codex’s change did not pass", "Run it again, or give it to a builder", "Run the command, or move the story"], collected: ["The change is collected", "Checks, then reviews", "Nothing to do"], unreadable: ["Codex finished the change", "Collect it, then its checks run", "Try again, or open the job’s folder"] })[job.state] || now;
  if (data.prompt) now = [now[0], now[1], "Copy the prompt to start it"];
  return [now[0], now[1], row.needs ? "Answer below" : !data.prompt && stage === "todo" ? "Nothing to do" : now[2]];
}
export function Stage({ row, stage, data, state, reload }) {
  return <div class="story-stage" data-stage-form={stage}>
    {data.prompt && <section class="story-card"><Head icon="spark" title="Start prompt" /><Copy prompt text={data.prompt} hint="Paste it into Claude Code in this project. The story moves when work starts." /></section>}
    <Codex job={data.codex} id={row.id} reload={reload} now={state.now} />
    <Pictures pictures={row.pictures} />
  </div>;
}
