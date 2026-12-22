import { titleOf } from "../../shared/words.js";

/** Group in first-seen order; the server's ordering within each bigger story is kept. */
export function bigGroups(cards, rows) {
  const byId = new Map(rows.map((row) => [row.id, row])), groups = new Map();
  for (const card of cards) {
    let parent = byId.get(card.parent), main = null;
    const seen = new Set([card.id]);
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      if (parent.level === "main") { main = parent; break; }
      parent = byId.get(parent.parent);
    }
    const id = main?.id ?? "none";
    if (!groups.has(id)) groups.set(id, { id, title: main ? titleOf(main) : "No bigger story", fullTitle: main?.title, cards: [] });
    groups.get(id).cards.push(card);
  }
  return [...groups.values()];
}
