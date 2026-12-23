// One line that names a story (docs/specs/board-lists.md, "Story line"): the title is the only link and covers the whole line; buttons
// lie above it and keep their own action. Without a story it looks the same and is no link.
import { Fragment } from "preact";

/** `line={false}`: a header's or a report's story, drawn the same but counted in no list */
export function StoryLine({ id, title, full = title, href = id != null ? `/story/${id}` : null, lead, facts = [], tip, end, line = true }) {
  return <span class="sline" data-line={line ? id ?? "" : undefined}>
    {lead}
    <span class="b">
      <span>{href ? <a class="sl-a" href={href} title={full}>{title}</a> : <span title={full}>{title}</span>}</span>
      <span title={tip}>{facts.filter(Boolean).map((fact, at) => <Fragment key={at}>{at > 0 && " · "}{fact}</Fragment>)}</span>
    </span>
    {end}
  </span>;
}
