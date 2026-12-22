import { Button } from "../shared/Button.jsx";
import { Dot } from "../shared/Dot.jsx";
import { ago } from "../shared/words.js";
import { nameOf, fullNameOf, resultOf, summary } from "./data.js";

export function List({ runs, rows, selected, select, tab, setTab, often, setOften, now }) {
  return <aside class="checks-list" aria-label="Check runs">
    <div class="checks-tools"><div class="checks-tabs">{["all", "failed"].map((name) => <button type="button" data-checks-tab={name} aria-pressed={tab === name} key={name} onClick={() => setTab(name)}>{name === "all" ? "All" : "Failed"}</button>)}</div>
      <Button control="fail-often" small onClick={() => setOften(!often)} /></div>
    <div class="checks-runs">{["running", "earlier"].map((group) => {
      const entries = runs.filter((run) => run.running === (group === "running"));
      return entries.length > 0 && <section key={group}><h2>{group === "running" ? "Running" : "Earlier"}<span>{entries.length}</span></h2>
        <div data-checks-group={group}>{entries.map((run) => {
          const result = resultOf(run);
          return <button type="button" class="checks-run" key={run.id} data-run={run.id} data-result={result} aria-current={selected === run.id ? "true" : undefined} onClick={() => select(run.id)}>
            <Dot status={result === "failed" ? "red" : result === "passed" ? "green" : result === "lost" ? "stopped" : result} title={result} /><b data-title title={fullNameOf(run, rows)}>{nameOf(run, rows)}</b><time datetime={run.at}>{ago(run.at, now)}</time><span>{summary(run)}</span>
          </button>;
        })}</div></section>;
    })}{!runs.length && <p class="checks-empty">No checks match.</p>}</div>
  </aside>;
}
