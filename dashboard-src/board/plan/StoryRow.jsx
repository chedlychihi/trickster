// One story in two lines, for Steps and the tiles (docs/specs/plan-panel.md, value 4, #1096): the title, then its facts parted by " · ".
import { Fragment } from "preact";

export const PrLink = ({ pr, url }) => <span>PR <a class="plan-number" href={url} aria-disabled={url ? undefined : "true"} title={url ? `Open PR ${pr}` : "No GitHub remote configured"}>{pr}</a></span>;

export function StoryRow({ kind, title, full = title, lead, facts, tip, end, ...attrs }) {
  return <div class={kind ? `plan-row ${kind}` : "plan-row"} {...attrs}>
    {lead}
    <span class="plan-row-text">
      <b title={full}>{title}</b>
      <span title={tip}>{facts.filter(Boolean).map((fact, at) => <Fragment key={at}>{at > 0 && " · "}{fact}</Fragment>)}</span>
    </span>
    {end}
  </div>;
}
