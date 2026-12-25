// The Reports section (#965, #980); a row opens in the one reader (shared/Reader.jsx). Every text is drawn as page nodes, never as markup.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { ReportWindow } from "../../shared/Reader.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { planDate } from "../plan/plan.js";
import { HeadSign } from "../Section.jsx";
import { Group } from "../../shared/List.jsx";
import { GridRow } from "../../shared/GridRow.jsx";
import { CutList } from "../../shared/Foot.jsx";

import { StoryLine } from "../../shared/StoryLine.jsx";
import { plural } from "../../shared/words.js";
import { namedOf } from "../report-names.js";

/** One read per url (null: none); `retry` asks again, `more` appends the next page, one read at a time; `again` after it failed */
function useDocs(url) {
  const [state, set] = useState({}), [turn, setTurn] = useState(0);
  const asked = useRef(""); // the page on its way, or failed: a scroll does not ask for it again
  useLayoutEffect(() => {
    let stale = false;
    asked.current = "";
    set((old) => (old.url === url || !old.url ? old : {})); // the same list read again stays drawn; an empty state is not cleared again (it would run this twice)
    if (url) fetch(url).then((answer) => { if (!answer.ok) throw new Error("Read failed"); return answer.json(); })
      .then((data) => { if (!stale) set({ url, data }); }, () => { if (!stale) set({ url, failed: true }); });
    return () => { stale = true; };
  }, [url, turn]);
  const more = () => {
    const from = state.data.rows.length, page = `${url} ${from}`;
    if (asked.current === page) return;
    asked.current = page;
    fetch(`${url}${url.includes("?") ? "&" : "?"}from=${from}`)
      .then((answer) => { if (!answer.ok) throw new Error("Read failed"); return answer.json(); })
      // a list read again meanwhile is shorter: these rows do not follow it
      .then((next) => set((old) => old.url === url && old.data.rows.length === from ? { url, data: { ...next, rows: [...old.data.rows, ...next.rows] } } : old),
        () => set((old) => (old.url === url ? { ...old, moreFailed: true } : old)));
  };
  const again = () => { asked.current = ""; set(({ moreFailed, ...old }) => old); more(); };
  return { ...(state.url === url ? state : {}), loading: Boolean(url) && state.url !== url, retry: () => setTurn(turn + 1), more, again };
}

/** The skeleton or the failure line of a section, else null */
function waiting(docs, bars = 3) {
  if (docs.loading) return <div class="plan-skeleton doc-skeleton" data-docs-skeleton role="status" aria-label="Loading the documents">{Array.from({ length: bars }, (_, n) => <i key={n} />)}</div>;
  if (docs.failed) return <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not load the documents · <button type="button" class="lk" data-retry onClick={docs.retry}>Try again</button></p>;
  return null;
}
const MoreFailed = ({ again }) => <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not load more documents · <button type="button" class="lk" data-retry onClick={again}>Try again</button></p>;

const clock = (at) => { const date = new Date(at); return Number.isFinite(date.getTime()) ? `${two(date.getDate())}-${two(date.getMonth() + 1)}, ${two(date.getHours())}:${two(date.getMinutes())}` : ""; };

/** A row of the Reports section: the whole row opens the document, the story's title opens the story */
function ReportRow({ doc, open, isNew }) {
  const at = new Date(doc.at), { name, second, sign, icon } = namedOf(doc);
  return <GridRow class="rep" data-doc data-kind={doc.kind} role="button" tabIndex={0}
    onClick={event => { if (!event.target.closest("a")) open(doc); }} onKeyDown={event => { if (event.target === event.currentTarget && ["Enter"," "].includes(event.key)) { event.preventDefault(); open(doc); } }}
    sign={<span class="rep-ico" data-sign={sign}><Icon name={icon} size={16} /></span>}
    kind={<span class="b"><button type="button" class="rep-open" data-doc-open data-doc-title title={doc.title}>{name}</button><span><span class="rep-said" data-sign={sign}>{second}</span>{isNew && <> · <span class="t-new">New</span></>}</span></span>}
    story={<span class="b">{doc.story ? <><span><a href={`/story/${doc.story.id}`} title={doc.story.title || doc.story.short}>{doc.story.short || doc.story.title}</a></span><span>#{doc.story.id}</span></> : <><span class="wg">Whole goal</span><span /></>}</span>}
    time={<span class="b" data-doc-date title={planDate(doc.at)?.exact}><span>{Number.isFinite(at.getTime()) ? DAYS[at.getDay()] : ""}</span><span>{clock(doc.at)}</span></span>} />;
}

function AllReports({ docs, open, size, news }) {
  const rows = docs.data?.rows || [];
  return <div class="grid-rows" data-docs="all">
    {waiting(docs, 5) || <CutList count={rows.length} total={docs.data.total} more={docs.more} rows={size.value} failed={docs.moreFailed && <MoreFailed again={docs.again} />}>{rows.map((doc) => <ReportRow key={`${doc.dir}/${doc.name}`} doc={doc} open={open} isNew={news.has(keyOf(doc))} />)}</CutList>}
  </div>;
}

const keyOf = (doc) => `${doc.dir}/${doc.name}@${doc.at}`;
const KEPT = 200;
const store = () => `trickster-read:${document.getElementById("app")?.getAttribute("data-project") ?? ""}`;
/** The opened `dir/name@at` this browser keeps; null: none yet, or unreadable */
function readKept() {
  try { const kept = JSON.parse(localStorage.getItem(store())); return Array.isArray(kept) && kept.every((one) => typeof one === "string") ? kept : null; } catch { return null; }
}
const keep = (keys) => {
  const newest = [...new Set(keys)].sort((a, b) => (a.slice(a.lastIndexOf("@") + 1) < b.slice(b.lastIndexOf("@") + 1) ? 1 : -1)).slice(0, KEPT);
  try { localStorage.setItem(store(), JSON.stringify(newest)); } catch { /* no storage: nothing counts as new */ }
};
/** Which of the newest documents this browser has not opened; the first visit, and an unreadable value, count all as read */
function newOnes(recent) {
  if (!recent) return new Map();
  let kept = readKept();
  if (!kept) { kept = recent.map(([key]) => key); keep(kept); }
  // a full list says nothing of what is older than its oldest
  const oldest = kept.length >= KEPT ? kept.map((key) => key.slice(key.lastIndexOf("@") + 1)).sort()[0] : "";
  const read = new Set(kept);
  return new Map(recent.filter(([key]) => !read.has(key) && key.slice(key.lastIndexOf("@") + 1) > oldest));
}

export { keyOf, readKept, keep }; // the Done section opens a night report and marks it read (Board.jsx hands them on)
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const two = (n) => String(n).padStart(2, "0");
/** "Sunday 20-12" */
const dayOf = (at) => { const date = new Date(at); return Number.isFinite(date.getTime()) ? `${DAYS[date.getDay()]} ${two(date.getDate())}-${two(date.getMonth() + 1)}` : ""; };

/** Read before the section opens because its closed head names the newest report. */
export function useReports(meta) {
  const docs = useDocs("/api/reports"), [, redraw] = useState(0);
  useLayoutEffect(() => { if (docs.data?.total === 0) docs.retry(); }, [meta]);
  const news = newOnes(docs.data?.recent), total = docs.data?.total, newest = docs.data?.newest;
  const top = newest && namedOf(newest);
  const lead = newest && <StoryLine line={false} id={newest.story?.id ?? null} title={top.name} full={newest.title} lead={<HeadSign data-sign={top.sign}><Icon name={top.icon} size={18} /></HeadSign>} facts={[newest.story && `#${newest.story.id}`, dayOf(newest.at)]} />;
  const read = (one) => { const kept = readKept(); if (kept) keep([...kept, keyOf(one)]); redraw((n) => n + 1); }; // the head counts it as read at once
  return { docs, news, read, total, lead, count: total > 0 ? news.size ? `${news.size} new, ${total-news.size} read` : `All read, ${plural(total,"document")}` : "" };
}
export function Reports({ report, size }) {
  const [doc, setDoc] = useState(null), { docs, news, read, total, count } = report;
  const open = (one) => { read(one); setDoc(one); };
  return <div data-section="reports"><Group name="Reports" count={count} show={docs.loading || docs.failed || total > 0} empty={docs.loading ? "Reading" : "No reports yet"}>
    <div class="row-grid reports-grid"><AllReports docs={docs} size={size} open={open} news={new Set(news.keys())} /></div>
  </Group>{doc && <ReportWindow key={`${doc.dir}/${doc.name}`} doc={doc} onClose={() => setDoc(null)} />}</div>;
}
