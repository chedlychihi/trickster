// The Reports section (#965, #980); a row opens in the one reader (shared/Reader.jsx). Every text is drawn as page nodes, never as markup.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { ReportWindow } from "../../shared/Reader.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { planDate } from "./plan.js";
import { Section, Segments, HeadSign } from "../Section.jsx";
import { CutList } from "../ListFoot.jsx";
import { useRows, shownOf } from "../sizes.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { plural } from "../../shared/words.js";
import { namedOf } from "../report-names.js";

const NAMED = { handoff: "hand-off", night: "night report", review: "review", own: "report" };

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
const Empty = ({ children }) => <div class="doc-empty"><b>No reports yet</b><p>{children}</p></div>;

const clock = (at) => { const date = new Date(at); return Number.isFinite(date.getTime()) ? `${two(date.getDate())}-${two(date.getMonth() + 1)}, ${two(date.getHours())}:${two(date.getMinutes())}` : ""; };

/** A row of the Reports section: the whole row opens the document, the story's title opens the story */
function ReportRow({ doc, open, isNew }) {
  const at = new Date(doc.at), { name, second, sign, icon } = namedOf(doc);
  return <div class="rep" data-doc data-kind={doc.kind}>
    <span class="rep-ico" data-sign={sign}><Icon name={icon} size={18} /></span>
    <span class="b"><button type="button" class="rep-open" data-doc-open data-doc-title title={doc.title} onClick={() => open(doc)}>{name}</button>
      <span><span class="rep-said" data-sign={sign}>{second}</span>{isNew && <> · <span class="t-new">New</span></>}</span></span>
    <span class="b">{doc.story ? <><span><a href={`/story/${doc.story.id}`} title={doc.story.short}>{doc.story.short}</a></span><span>#{doc.story.id}</span></> : <><span class="wg">Whole goal</span><span /></>}</span>
    <span class="b" data-doc-date title={planDate(doc.at)?.exact}><span>{Number.isFinite(at.getTime()) ? DAYS[at.getDay()] : ""}</span><span>{clock(doc.at)}</span></span>
    <span class="rep-go"><Icon name="right" size={14} /></span>
  </div>;
}

function AllReports({ docs, open, size, news }) {
  const rows = docs.data?.rows || [];
  return <div data-docs="all">
    {waiting(docs, 5) || (rows.length ? <CutList count={rows.length} total={docs.data.total} more={docs.more} rows={size.value} failed={docs.moreFailed && <MoreFailed again={docs.again} />}>{rows.map((doc) => <ReportRow key={`${doc.dir}/${doc.name}`} doc={doc} open={open} isNew={news.has(keyOf(doc))} />)}</CutList>
      : <Empty>The first hand-off or night report an agent writes shows here.</Empty>)}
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

/** The Reports section: read with the page, as its header names them while it is closed; read again when it opens */
export function Reports({ meta }) {
  const docs = useDocs("/api/reports");
  // empty, the section cannot be opened: each new state reads it again
  useLayoutEffect(() => { if (docs.data?.total === 0) docs.retry(); }, [meta]);
  const [doc, setDoc] = useState(null);
  const rows = docs.data?.rows || [], total = docs.data?.total;
  const size = useRows("reports", rows.length);
  const news = newOnes(docs.data?.recent), read = total - news.size;
  const newest = docs.data?.newest;
  const open = (one) => { const kept = readKept(); if (kept) keep([...kept, keyOf(one)]); setDoc(one); };
  const toRead = Object.entries(NAMED).map(([id, word]) => [[...news.values()].filter((kind) => kind === id).length, word]).filter(([n]) => n).map(([n, word]) => plural(n, word)).join(", ");
  const top = newest && namedOf(newest);
  const lead = newest && <StoryLine line={false} id={newest.story?.id ?? null} title={top.name} full={newest.title} lead={<HeadSign data-sign={top.sign}><Icon name={top.icon} size={18} /></HeadSign>}
    facts={[newest.story && `#${newest.story.id}`, dayOf(newest.at)]} />;
  const answer = total === 0 ? "No documents yet" : total > 0 ? (news.size ? <><span class="t-new">{news.size} new</span>, {read} read</> : `All read, ${plural(total, "document")}`) : docs.failed ? "Not read" : "Reading";
  return <Section name="reports" title="Reports" inert={total === 0} answer={answer}
    bar={news.size ? <Segments tones={[...Array.from({ length: news.size }, () => "new"), ...Array.from({ length: read }, () => "read")]} /> : null}
    caption={toRead ? `to read: ${toRead}` : undefined} lead={{ closed: lead }} size={rows.length ? size : null} sizeSay={`${shownOf(rows.length, size.value)} of ${total} rows`} onOpen={(shown) => { if (shown && docs.data) docs.retry(); }}>
    <AllReports docs={docs} size={size} open={open} news={news} />
    {doc && <ReportWindow key={`${doc.dir}/${doc.name}`} doc={doc} onClose={() => setDoc(null)} />}
  </Section>;
}
