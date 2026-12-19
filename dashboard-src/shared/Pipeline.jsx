// The six bars of the pipeline, one per step; `hint` words the hover, else it is the step's name.

export const Pipeline = ({ steps, hint }) => <div data-pipeline>{steps.map((step) => <i key={step.name} data-step={step.name} data-state={step.state} data-tone={step.tone} title={hint ? hint(step) : step.name} />)}</div>;
