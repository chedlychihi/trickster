// The six bars of the pipeline, one per step; the step's time shows on hover.
import { time } from "./Runs.jsx";

export const Pipeline = ({ steps }) => <div data-pipeline>{steps.map((step) => <i key={step.name} data-step={step.name} data-state={step.state} data-tone={step.tone} title={`${step.name}: ${step.at ? time(step.at) : "not recorded"}`} />)}</div>;
