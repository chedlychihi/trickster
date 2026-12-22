import { useState } from "preact/hooks";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { Head } from "../../shared/Head.jsx";
import { titleOf } from "../../shared/title.js";

export function StoryNumber({ id }) {
  const [copied, setCopied] = useState(false);
  const copy = async (event) => {
    event.preventDefault(); event.stopPropagation();
    try { await navigator.clipboard.writeText(`#${id}`); setCopied(true); } catch { setCopied(false); }
  };
  return id != null && <span class="plan-story-number"><a class="plan-number" href={`/story/${id}`} aria-label={`Open story #${id}`}>#{id}</a><button type="button" class="plan-copy" title={copied ? "Copied" : `Copy #${id}`} aria-label={copied ? `Copied #${id}` : `Copy story number #${id}`} onClick={copy}><Icon name="copy" size={12} /></button></span>;
}
const WORD = { done: "Done", building: "Building", waiting: "Waiting" };

function Step({ step }) {
  const state = step.done ? "done" : step.state === "building" ? "building" : "waiting";
  return <div class="plan-step" data-plan-step data-state={state}>
    <Glyph stage={state === "done" ? "done" : state === "building" ? "building" : "todo"} />
    <span class="plan-step-text"><span class="plan-step-line"><b title={step.title || step.text}>{step.short ? titleOf(step) : step.text}</b><StoryNumber id={step.story} /></span>{step.waits && <span class="plan-step-waits" data-step-waits title={step.waits}>{step.waits}</span>}</span>
    {step.parts && <span class="plan-pr">{step.parts}</span>}
    {step.pr && <span class="plan-pr">PR <a class="plan-number" href={step.prUrl} aria-disabled={step.prUrl ? undefined : "true"} title={step.prUrl ? `Open PR ${step.pr}` : "No GitHub remote configured"}>{step.pr}</a></span>}
    <span class="plan-step-state">{WORD[state]}</span>
  </div>;
}

export function PlanSteps({ steps, children }) {
  const [show, setShow] = useState(false), done = steps.filter((step) => step.done), left = steps.filter((step) => !step.done);
  return <section class="plan-steps" data-plan-steps>
    <Head icon="list" title="Steps" count={`${left.length} left`} />
    <div class="plan-scroll">
    {done.length > 0 && <div class="plan-earlier"><Glyph stage="done" /><span>{done.length} earlier steps</span><button type="button" class="lk" data-plan-show aria-expanded={show} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button><span class="plan-step-state">Done</span></div>}
    {show && done.map((step, at) => <Step key={`done-${at}`} step={step} />)}
    {left.map((step, at) => <Step key={`left-${at}`} step={step} />)}
    {children}
    </div>
  </section>;
}
