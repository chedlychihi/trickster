// A story's card (docs/specs/board-cards.md; drawings board-cards-parts, board-cards-1 and -5; #965): above the line what the story
// is, below it what moves. The title's link covers the card; the Parts row lies above it. The words come from card-model.js; a card is
// drawn again only when one of them changed, so a live update moves only its own card and opened parts stay open.
import { createContext } from "preact";
import { memo } from "preact/compat";
import { useContext, useState } from "preact/hooks";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { Box } from "../Box.jsx";
import { cardOf } from "../card-model.js";
import { PictureStrip } from "../../shared/PictureStrip.jsx";
import { RightClick } from "../../shared/RightClick.jsx";

/** { meta, rows, askOf, onPicture } of the Board, so that the columns between need not hand it on */
export const CardData = createContext({ meta: {}, rows: {} });

const Pieces = ({ tones, label }) => <span class="segs" role="img" aria-label={label}>{tones.map((tone, at) => <i key={at} data-tone={tone || undefined} />)}</span>;

/** Every picture of the story, one in view; a click opens it in the picture window */
function Pictures({ pictures }) {
  const [at, setAt] = useState(0), { onPicture } = useContext(CardData);
  const shown = Math.min(at, pictures.length - 1), picture = pictures[shown];
  return <span class="kp" data-card-picture>
    <PictureStrip pictures={pictures} at={shown} onAt={setAt} onOpen={(n) => onPicture?.(pictures, n)} />
    <span class="kpn"><span title={picture.name}>{picture.name}</span>{" "}<span>{shown + 1} of {pictures.length}</span></span>
  </span>;
}

function StepBar({ bar, attr }) {
  return <span class="kst" {...attr}><Icon name="steps" size={16} />
    <span class="prog"><Pieces tones={bar.pieces} label={bar.count || "steps"} /></span>{bar.count && <em>{bar.count}</em>}
    {bar.next && <span class="ksn" title={bar.next}>{bar.next}</span>}
  </span>;
}

function CardView({ card }) {
  const [open, setOpen] = useState(false);
  const { id, tone, workers, check, reason, steps, partsBar, parts, pictures } = card;
  const below = workers.length || check || reason || steps || parts;
  const sign = card.facts.find((fact) => fact.sign)?.sign; // it stands in the card's one sign column (#1316)
  const cls = ["k", tone === "red" ? "bad" : tone, card.hold && "hold", card.need && "asks"].filter(Boolean).join(" ");
  return (
    <article class={cls} data-card={id} data-s={card.edge} data-tone={tone || undefined}>
      <div class="ks">
        <span class="kt2" data-card-title title={card.full}><a class="klink" href={`/story/${id}`} title={card.full}>{card.title}</a></span>
        {card.need && <span class="x-m you" data-card-need role="img" aria-label={card.need} title={card.need}>!</span>}
        <span class="ktop"><em>#{id}</em>
          <span class={card.track ? "ktr" : "ktr none"} title={card.track ? `Track: ${card.track}` : undefined}><Icon name="flag" size={13} /><span>{card.track || "No track"}</span></span>
          <RightClick />
          {card.place && <b class={card.place.n === 1 ? "kchip next pl" : "kchip pl"} data-card-place title="Place in the plan">{card.place.word}</b>}
          {card.held && <span class="kn pl">{card.held}</span>}
        </span>
        {card.facts.length > 0 && <span class="ku3">{sign && <span class={`ksign ${sign}`}>{sign === "spec" ? <Glyph stage="spec" /> : <Icon name="done" size={13} />}</span>}<span class="ktx">{card.facts.map((fact) => <span key={fact.text} title={fact.tip || undefined}>{fact.text}</span>).flatMap((one, at) => (at ? [" · ", one] : [one]))}</span></span>}
      </div>
      {pictures.length > 0 && <Pictures pictures={pictures} />}
      {below ? <div class={workers.length || check ? "kf" : "kf plain"}>
        {workers.map((one, at) => <span class="kw1" key={at} data-card-agent data-quiet={one.quiet ? "" : undefined}>
          <span class="tile" data-role-tone={one.tone}><Icon name="wrench" size={12} /></span><b>{one.role}</b><span class={one.quiet ? "t-quiet" : undefined}>{one.time}</span>
        </span>)}
        {check && <span class={check.passed ? "kck ok" : "kck"} data-card-check><Icon name="shield" size={16} />
          <span class="prog">{check.pieces.length > 0 && <Pieces tones={check.pieces} label={check.lines.join(". ")} />}
            {check.lines.map((line) => <span key={line} class={check.failed ? "t-bad" : undefined}>{line}</span>)}</span>
        </span>}
        {reason && <span class="kev" data-card-hold><Icon name="pause" size={16} />
          <span><span class="kwhy" title={reason.text}>{reason.text}</span>{reason.day && <> <b class="kday">{reason.day}</b></>}</span>
        </span>}
        {steps && <StepBar bar={steps} attr={{ "data-card-steps": true }} />}
        {parts && <div class={open ? "kpt open" : "kpt"}>
          <button type="button" class="kph" data-card-parts aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="right" size={14} /><b>Parts</b>{" "}<span>{parts.done} of {parts.list.length} done</span></button>
          {partsBar && !open && <StepBar bar={partsBar} />}
          {open && parts.list.map((part, at) => <div class="kpr" key={at} data-part-row={id}><Box done={part.done} /><span title={part.text}>{part.text}</span></div>)}
        </div>}
      </div> : null}
    </article>
  );
}

const View = memo(CardView, (a, b) => a.sig === b.sig);

export function Card({ row, column, tone, now }) {
  const card = cardOf(useContext(CardData), row, column, tone || null, now);
  return <View card={card} sig={JSON.stringify(card)} />;
}
