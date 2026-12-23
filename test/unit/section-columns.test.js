// #1207 (docs/specs/section-spacing.md): the columns of the agent rows in the app, against measured letter widths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "../../hooks/band/draw.mjs";
import { chipWidth } from "../../hooks/band/chips.mjs";

const NOW = 1_800_000_000_000, DIGIT = chipWidth("0");
const agent = (id, job, status = "running") => ({ id, role: "trickster:builder", job, story: "#1186", status, started: NOW - 720_000, ended: status === "failed" ? NOW - 60_000 : undefined });
const row = (list, width) => render(list, NOW, { surface: "desktop", width }).lines[0].parts;
const cells = (text) => chipWidth(text) / DIGIT;

test("the state's words fit their column beside the picture, whatever the state", () => {
  for (const status of ["running", "waiting", "failed"]) {
    const state = row([agent("a", "Docs", status)], 95)[1];
    assert.ok(state.text && state.w - 3 >= cells("Standing by"), `${status}: ${state.w}`);
  }
});

test("a long title is whole while the row has room for it", () => {
  const title = "Other old tests onto the new model of the list";
  const parts = row([agent("a", title)], 130);
  assert.equal(parts[2].text, title);
  assert.ok(parts[2].w >= cells(title));
});

test("a short title still gets 32 cells, so role and time stand apart as on the sheet", () => {
  assert.equal(row([agent("a", "Docs")], 110)[2].w, 32);
});

test("the story's number fits its column", () => {
  const story = row([agent("a", "Docs")], 130)[3];
  assert.equal(story.text, "#1186");
  assert.ok(story.w >= 6, String(story.w)); // the app cut it at 5: "#" is wider than a digit
});

test("at the sheet's 520 px a short title is whole beside the longest time", () => {
  const parts = row([agent("a", "Small findings", "waiting")], 70);
  assert.equal(parts.find((p) => p.bold).text, "Small findings");
});

test("a title too long is cut to its column, and the row stays inside the frame", () => {
  for (const width of [65, 95, 130]) {
    const parts = row([agent("a", "A very long title ".repeat(12)), agent("b", "Docs", "failed")], width);
    const title = parts.find((p) => p.bold);
    assert.ok(title.text.length > 3, title.text);
    assert.ok(cells(title.text) <= title.w, `${width}: ${title.text}`);
    assert.ok(parts.reduce((sum, p) => sum + (p.w ?? 0) + 1, -1) <= width - 4, `${width}`);
  }
});
