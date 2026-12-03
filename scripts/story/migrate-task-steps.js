// Format 8, Fix 2 followed by Fix 3: task types and expired-finding grace. Pure parts of migrate-workflow's transaction.
const { noTick } = require("./steps");
const DAY = 86400000;

function migrateTaskSteps(raw, ctx) {
  const ideas = [];
  let next = Math.max(raw.next || 1, ...raw.items.map((item) => item.id + 1));
  let order = Math.max(0, ...raw.items.map((item) => item.order || 0));
  const items = raw.items.map((original) => {
    const item = { ...original };
    item.steps = (item.steps || []).flatMap(({ stage, type, ...step }) => {
      const open = !step.done && !noTick(step);
      if ((item.stage === "done" || (item.resolution && item.resolution.kind !== "parked")) && open) {
        const idea = { id: next++, title: step.text.slice(0, 120), details: step.text, kind: item.kind, level: "story", stage: "inbox", inbox: true,
          from: item.id, steps: [], nextStep: 1, doneWhen: [], log: [], link: null, order: ++order, by: "migration",
          addedAt: ctx.at, updatedAt: ctx.at, touchedAt: ctx.at, expiresAt: new Date(ctx.now + 14 * DAY).toISOString() };
        ideas.push(idea);
        ctx.added(idea);
        ctx.fact(item.id, { step: step.id, idea: idea.id, expiresAt: idea.expiresAt });
        ctx.printed.push(`#${item.id}.${step.id}: moved to Inbox idea #${idea.id}, expires in 14 days`);
        return [];
      }
      const task = type !== "question";
      const main = raw.items.find((one) => one.id === item.parent);
      if (task && open && !item.doneWhen?.length && !main?.doneWhen?.length) item.doneWhen = [item.title];
      if (type !== "task" && task) {
        ctx.fact(item.id, { step: step.id, type: "task", serves: 1 });
        ctx.printed.push(`#${item.id}.${step.id}: task serves Done-when line 1`);
      }
      return [{ ...step, type: task ? "task" : "question", ...(task ? { serves: step.serves || 1 } : {}) }];
    });
    return item;
  });
  return { ...raw, next, items: [...items, ...ideas] };
}

function migrateFindings(raw, ctx) {
  let count = 0;
  const items = raw.items.map((item) => {
    if (!(item.inbox || item.stage === "inbox") || item.expiresAt || item.snoozeUntil || item.snoozeOn) return item;
    count++;
    const expiresAt = new Date(ctx.now + 14 * DAY).toISOString();
    ctx.fact(item.id, { expiresAt });
    return { ...item, expiresAt };
  });
  if (count) ctx.printed.push(`Inbox: ${count} ideas given a 14-day grace expiry`);
  return { ...raw, items };
}

module.exports = { migrateTaskSteps, migrateFindings };
