// #1211 (docs/specs/setup-asks.md): the ready sets, topics and questions as one table. A question is a row, a set a column.
const SETS = { balanced: { label: "Balanced" }, careful: { label: "Careful", profile: "normal" }, fast: { label: "Fast", profile: "turbo" } };
const TOPICS = { pace: "Pace and night runs", control: "Control", agents: "Agents and cost", messages: "Messages and clean-up" };
const options = (...rows) => rows.map(([id, label, ...value]) => ({ id, label, value: value.length ? value : [id] }));
const models = (opus) => options(["sonnet", "Sonnet: good and quick"], ["opus", opus]);
// `follow`: no script enforces it, Claude follows it as a rule. `hidden`: written by a set, never asked. No `topic`: asked on its own
// (#1260: `place`, only while nothing is set; no set carries a value for it)
const QUESTIONS = [
  { id: "place", label: "where agents test", knobs: ["builderCheckOn"], profiles: true, question: "Where do agents test their finished work?",
    options: options(["github", "GitHub: your PC stays free; 3 to 9 minutes; a fault only on Windows may show after the merge"], ["pc", "This PC"]) },
  { id: "pace", topic: "pace", label: "jobs at once / stories", knobs: ["builders", "stories"], question: "How many jobs may run at the same time?",
    options: options(["one", "one", 1, 3], ["few", "two", 2, 6], ["many", "three, for a strong PC", 3, 8]) },
  { id: "stop", topic: "pace", label: "weekly stop", knobs: ["modes.usageCap"], follow: true, question: "After which share of your weekly Claude limit should no new work start?",
    options: options(["75", "75 percent", 75], ["85", "85 percent", 85], ["95", "95 percent", 95]) },
  { id: "refine", topic: "control", label: "second reader of a plan", knobs: ["refinement"], follow: true, question: "Should a second agent check each plan before anything is built? It costs some minutes and some of your limit.",
    options: options(["ask", "offered when the work is big"], ["always", "always"]) },
  { id: "short", label: "short way for text changes", knobs: ["shortLines"], hidden: true },
  { id: "looks", topic: "control", label: "better versions of a screen", knobs: ["uxFindings.proposals"], question: "How many better versions of a screen should you be offered?",
    options: options(["1", "1", 1], ["3", "3", 3], ["5", "5", 5]) },
  { id: "build", topic: "agents", label: "model that writes the code", knobs: ["agents.builder.model", "agents.test-writer.model"], question: "Which model writes the code and its tests?",
    options: models("Opus: stronger on hard work, uses your limit faster").map((one) => ({ ...one, value: [one.id, one.id] })) },
  { id: "review", topic: "agents", label: "model that reads the code", knobs: ["agents.card-reviewer.model"], question: "Which model reads the finished code?",
    options: models("Opus: finds more, uses your limit faster") },
  { id: "lines", topic: "messages", label: "message length", knobs: ["messageLines"], follow: true, question: "How long may a message to you be?",
    options: options(["3", "3 lines", 3], ["6", "6 lines", 6], ["12", "12 lines", 12]) },
  { id: "recap", topic: "messages", label: "summary of what is new", knobs: ["recap"], question: "Do you want a summary of what is new after a night or a batch of work?",
    options: options(["auto", "yes"], ["ask", "only when you ask"]) },
  { id: "cleanup", topic: "messages", label: "clean-up after a merge", knobs: ["cleanup"], question: "What goes away once a change is merged?",
    options: options(["on", "its folder and both branches"], ["local", "the branch on GitHub stays"], ["off", "nothing"]) },
  { id: "runTokens", topic: "messages", label: "tokens beside time", knobs: ["runTokens"], profiles: true, question: "Should these lines also show tokens?",
    options: options(["off", "no"], ["on", "yes"]) },
];

module.exports = { SETS, TOPICS, QUESTIONS };
