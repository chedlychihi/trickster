// The Plan's documents (#980, dash-30 to dash-34): the latest two, a track's three, the table of five, the full list and one document
// read-only. Every text is drawn as a string, never as markup.
import { useLayoutEffect, useState } from "preact/hooks";
import { Window } from "../../shared/Window.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { Head } from "../../shared/Head.jsx";
import { StoryNumber } from "./PlanSteps.jsx";
import { planDate } from "./plan.js";
import { Section, Segments } from "../Section.jsx";
import { CutList } from "../ListFoot.jsx";
import { useRows, shownOf } from "../sizes.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { plural } from "../../shared/words.js";

const NAMED = { handoff: "hand-off", night: "night report", review: "review" };
const KINDS = { handoff: "Hand-off", night: "Night report", spec: "Spec", review: "Review", pictures: "Pictures" };

/** One read per url (null: none); `retry` asks again, `more` appends the next page */
export function useDocs(url) {
  const [state, set] = useState({}), [turn, setTurn] = useState(0);
  useLayoutEffect(() => {
    let stale = false;
    set((old) => (old.url === url || !old.url ? old : {})); // the same list read again stays drawn; an empty state is not cleared again (it would run this twice)
    if (url) fetch(url).then((answer) => { if (!answer.ok) throw new Error("Read failed"); return answer.json(); })
      .then((data) => { if (!stale) set({ url, data }); }, () => { if (!stale) set({ url, failed: true }); });
    return () => { stale = true; };
  }, [url, turn]);
  const more = () => fetch(`${url}${url.includes("?") ? "&" : "?"}from=${state.data.rows.length}`)
    .then((answer) => { if (!answer.ok) throw new Error("Read failed"); return answer.json(); })
    .then((next) => set((old) => old.url === url ? { url, data: { ...next, rows: [...old.data.rows, ...next.rows] } } : old), () => set((old) => ({ ...old, moreFailed: true })));
  return { ...(state.url === url ? state : {}), loading: Boolean(url) && state.url !== url, retry: () => setTurn(turn + 1), more };
}

const Chip = ({ kind }) => <span class="doc-chip" data-kind={kind}>{KINDS[kind]}</span>;
const When = ({ at }) => { const date = planDate(at); return <span class="doc-date" data-doc-date title={date?.exact}>{date?.relative}</span>; };
const Owner = ({ story }) => <span class="doc-story">{story ? <><span>{story.short}</span> <StoryNumber id={story.id} /></> : "Whole goal"}</span>;

function Row({ doc, open, order }) {
  const date = <When at={doc.at} />, chip = <Chip kind={doc.kind} />;
  return <div class="doc-row" data-doc data-kind={doc.kind} data-order={order}>
    {order === "short" ? chip : date}{order === "short" ? null : chip}
    <button type="button" class="doc-title" data-doc-open data-doc-title onClick={() => open(doc)}>{doc.title}</button>
    {order === "short" ? date : <Owner story={doc.story} />}
  </div>;
}

/** The skeleton or the failure line of a section, else null */
function waiting(docs, bars = 3) {
  if (docs.loading) return <div class="plan-skeleton doc-skeleton" data-docs-skeleton role="status" aria-label="Loading the documents">{Array.from({ length: bars }, (_, n) => <i key={n} />)}</div>;
  if (docs.failed) return <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not load the documents · <button type="button" class="lk" data-retry onClick={docs.retry}>Try again</button></p>;
  return null;
}
const Empty = ({ children }) => <div class="doc-empty"><b>No reports yet</b><p>{children}</p></div>;

export function Latest({ docs, open }) {
  const list = docs.data?.latest || [];
  return <section class="plan-docs" data-docs="latest"><Head icon="activity" title="Latest" />
    {waiting(docs, 2) || (list.length ? list.map((doc) => <Row key={`${doc.dir}/${doc.name}`} doc={doc} open={open} order="short" />)
      : <Empty>Hand-offs, night reports and specs show here once an agent writes one.</Empty>)}
  </section>;
}

const clock = (at) => { const date = new Date(at); return Number.isFinite(date.getTime()) ? `${two(date.getDate())}-${two(date.getMonth() + 1)}, ${two(date.getHours())}:${two(date.getMinutes())}` : ""; };

/** A row of the Reports section: the whole row opens the document, the story's title opens the story */
function ReportRow({ doc, open, isNew }) {
  const at = new Date(doc.at);
  return <div class="rep" data-doc data-kind={doc.kind}>
    <span class="rep-ico"><Icon name="file" size={18} /></span>
    <span class="b"><button type="button" class="rep-open" data-doc-open data-doc-title title={doc.title} onClick={() => open(doc)}>{doc.title}</button>
      <span>{KINDS[doc.kind]}{isNew && <> · <span class="t-new">New</span></>}</span></span>
    <span class="b">{doc.story ? <><span><a href={`/story/${doc.story.id}`} title={doc.story.short}>{doc.story.short}</a></span><span>#{doc.story.id}</span></> : <><span>Whole goal</span><span /></>}</span>
    <span class="b" data-doc-date title={planDate(doc.at)?.exact}><span>{Number.isFinite(at.getTime()) ? DAYS[at.getDay()] : ""}</span><span>{clock(doc.at)}</span></span>
    <span class="rep-go"><Icon name="right" size={14} /></span>
  </div>;
}

export function AllReports({ docs, open, size, news }) {
  const rows = docs.data?.rows || [];
  return <div data-docs="all">
    {waiting(docs, 5) || (rows.length ? <CutList count={rows.length} total={docs.data.total} more={docs.more} rows={size.value}>{rows.map((doc) => <ReportRow key={`${doc.dir}/${doc.name}`} doc={doc} open={open} isNew={news.has(keyOf(doc))} />)}</CutList>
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

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const two = (n) => String(n).padStart(2, "0");
/** "Sunday 20-12" */
const dayOf = (at) => { const date = new Date(at); return Number.isFinite(date.getTime()) ? `${DAYS[date.getDay()]} ${two(date.getDate())}-${two(date.getMonth() + 1)}` : ""; };

/** The Reports section: read with the page, as its header names them while it is closed; read again when it opens */
export function Reports() {
  const docs = useDocs("/api/reports");
  const [doc, setDoc] = useState(null);
  const rows = docs.data?.rows || [], total = docs.data?.total;
  const size = useRows("reports", rows.length);
  const news = newOnes(docs.data?.recent), read = total - news.size;
  const newest = docs.data?.newest;
  const open = (one) => { const kept = readKept(); if (kept) keep([...kept, keyOf(one)]); setDoc(one); };
  const toRead = Object.entries(NAMED).map(([id, word]) => [[...news.values()].filter((kind) => kind === id).length, word]).filter(([n]) => n).map(([n, word]) => plural(n, word)).join(", ");
  const lead = newest && <StoryLine line={false} id={newest.story?.id ?? null} title={newest.title} lead={<span class="h-kind"><Icon name="file" size={18} /></span>}
    facts={[newest.story && `#${newest.story.id}`, dayOf(newest.at)]} />;
  const answer = total === 0 ? "No documents yet" : total > 0 ? (news.size ? <><span class="t-new">{news.size} new</span>, {read} read</> : `All read, ${plural(total, "document")}`) : docs.failed ? "Not read" : "Reading";
  return <Section name="reports" title="Reports" inert={total === 0} answer={answer}
    bar={news.size ? <Segments tones={[...Array.from({ length: news.size }, () => "new"), ...Array.from({ length: read }, () => "read")]} /> : null}
    caption={toRead ? `to read: ${toRead}` : undefined} lead={{ closed: lead }} size={rows.length ? size : null} sizeSay={`${shownOf(rows.length, size.value)} of ${total} rows`} onOpen={(shown) => { if (shown && docs.data) docs.retry(); }}>
    <AllReports docs={docs} size={size} open={open} news={news} />
    {doc && <DocWindow key={`${doc.dir}/${doc.name}`} doc={doc} onClose={() => setDoc(null)} />}
  </Section>;
}

export function TrackDocs({ track, open, showAll }) {
  const docs = useDocs(`/api/reports?track=${encodeURIComponent(track)}`);
  if (docs.data && !docs.data.total) return null;
  return <section class="plan-docs track-docs" data-docs="track">
    <Head title="Notes and specs" count={docs.data?.total} action={docs.data && <button type="button" class="lk" data-docs-all onClick={() => showAll(track)}>All {docs.data.total} document{docs.data.total === 1 ? "" : "s"}</button>} />
    {waiting(docs) || docs.data?.rows.slice(0, 3).map((doc) => <Row key={`${doc.dir}/${doc.name}`} doc={doc} open={open} order="short" />)}
  </section>;
}

const WindowHead = ({ title, note, onClose, children }) => <div class="doc-window-head"><div><h2>{title}</h2><p>{children}</p></div><div class="doc-window-side">{note}<button type="button" class="doc-esc" data-doc-close aria-label="Close" onClick={onClose}><kbd>Esc</kbd></button></div></div>;
const Foot = ({ onClose, children }) => <div class="doc-window-foot"><span>{children}</span><button type="button" class="btn" data-doc-close onClick={onClose}>Close</button></div>;

export function DocList({ track, open, onClose }) {
  const [kind, setKind] = useState("");
  const query = new URLSearchParams({ ...(track != null ? { track } : {}), ...(kind ? { kind } : {}) }).toString();
  const docs = useDocs(`/api/reports${query ? `?${query}` : ""}`), data = docs.data;
  const left = data ? data.total - data.rows.length : 0;
  return <Window label="All reports" onClose={onClose} doc>
    <WindowHead title="All reports" onClose={onClose}>{data ? `${data.total} document${data.total === 1 ? "" : "s"}, newest first` : ""}</WindowHead>
    <div class="doc-filters">{[["", "All"], ...Object.entries(KINDS)].map(([id, word]) => <button key={id} type="button" data-docs-filter={id || "all"} aria-pressed={kind === id} onClick={() => setKind(id)}>{word}</button>)}</div>
    <div class="doc-window-body">
      {waiting(docs, 5) || (data.rows.length ? data.rows.map((doc) => <Row key={`${doc.dir}/${doc.name}`} doc={doc} open={open} />) : <Empty>Nothing of this kind.</Empty>)}
      {left > 0 && <button type="button" class="doc-more" data-docs-more onClick={docs.more}>Show more {Math.min(left, 20)} of {data.total}, 20 at a time</button>}
      {docs.moreFailed && <p class="plan-error" role="alert">Could not load more documents</p>}
    </div>
    <Foot onClose={onClose}>Opens a document in its own window</Foot>
  </Window>;
}

/** The leading "+" or "-" of a line in its own span; every part is a text node */
const marked = (text) => text.split(/^([+-])(?= )/m).map((part, n) => (n % 2 ? <span key={n} class="doc-mark" data-mark={part}>{part}</span> : part));

export function DocWindow({ doc, onClose }) {
  const pictures = doc.pictures;
  const [read, set] = useState({});
  useLayoutEffect(() => {
    let stale = false;
    if (!pictures) fetch(`/api/reports/${doc.dir}/${encodeURIComponent(doc.name)}?text`).then((answer) => { if (!answer.ok) throw new Error(answer.status === 404 ? "Not found: the file is gone or moved" : "Could not load the document"); return answer.json(); })
      .then((data) => { if (!stale) set({ data }); }, (error) => { if (!stale) set({ error: error.message }); });
    return () => { stale = true; };
  }, []);
  const { data, error } = read;
  return <Window label={doc.title} onClose={onClose} doc>
    <WindowHead title={doc.title} note="Read only" onClose={onClose}><Chip kind={doc.kind} /><span>{pictures ? doc.story.short : doc.path}</span><When at={doc.at} /></WindowHead>
    <div class="doc-window-body">
      {pictures ? pictures.map((one) => <figure key={one.name} class="doc-picture"><img src={`/api/pictures/${encodeURIComponent(one.name)}`} alt={one.label} /><figcaption>{one.label}</figcaption></figure>)
        : error ? <p class="plan-error" role="alert">{error}</p> : data ? <pre data-doc-text tabindex="0">{marked(data.text)}</pre> : <div class="plan-skeleton" role="status" aria-label="Loading the document"><i /><i /><i /></div>}
    </div>
    <Foot onClose={onClose}>{pictures ? "Pictures only" : data ? `Text only, nothing in it runs. ${(data.size / 1024).toFixed(1)} KB${data.truncated ? ", cut at 200 KB" : ""}` : "Text only, nothing in it runs."}</Foot>
  </Window>;
}
