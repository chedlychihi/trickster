// A story's card (docs/specs/board-cards.md; drawings board-cards-parts, board-cards-1 and -5; #965): above the line what the story
// is, below it what moves. The title's link covers the card; the Parts row lies above it. The words come from card-model.js; a card is
// drawn again only when one of them changed, so a live update moves only its own card and opened parts stay open.
import { createContext } from "preact";
import { memo } from "preact/compat";
import { useContext, useState } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { cardOf } from "./card-model.js";

/** { meta, rows } of the Board, so that the columns between need not hand it on */
export const CardData = createContext({ meta: {}, rows: {} });

export const Box = ({ done, work }) => <svg class={done ? "kbox ok" : work ? "kbox work" : "kbox"} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
  <rect x="1.5" y="1.5" width="13" height="13" rx="3" />{done ? <path d="m4.5 8.2 2.4 2.4 4.6-4.8" /> : work ? <path d="M5 8h6" /> : null}
</svg>;

const Pieces = ({ tones, label }) => <span class="segs" role="img" aria-label={label}>{tones.map((tone, at) => <i key={at} data-tone={tone || undefined} />)}</span>;

function Picture({ picture }) {
  const [seen, setSeen] = useState({});
  const mine = seen.src === picture.src ? seen : {};
  return <span class="kp" data-card-picture>
    {mine.failed ? <span class="no">Could not read the picture</span>
      : <span class="frame-img"><img src={picture.src} alt="" loading="lazy" class={mine.wide ? "wide" : undefined}
        onLoad={(event) => setSeen({ src: picture.src, wide: event.currentTarget.naturalWidth >= 1000 })} onError={() => setSeen({ src: picture.src, failed: true })} /></span>}
    <span class="kpn"><span title={picture.name}>{picture.name}</span>{" "}<span>{picture.count}</span></span>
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
  const { id, tone, workers, check, reason, steps, partsBar, parts, picture } = card;
  const below = workers.length || check || reason || steps || parts;
  const cls = ["k", tone === "red" ? "bad" : tone, card.hold && "hold", card.need && "asks"].filter(Boolean).join(" ");
  return (
    <article class={cls} data-card={id} data-tone={tone || undefined}>
      <div class="ks">
        <span class="kt2" data-card-title title={card.full}><a class="klink" href={`/story/${id}`} title={card.full}>{card.title}</a></span>
        {card.need && <span class="x-m you" data-card-need role="img" aria-label={card.need} title={card.need}>!</span>}
        <span class="ktop"><em>#{id}</em>
          <span class={card.track ? "ktr" : "ktr none"} title={card.track ? `Track: ${card.track}` : undefined}><Icon name="flag" size={13} /><span>{card.track || "No track"}</span></span>
          <span class="ql" aria-hidden="true"><Icon name="eye" size={15} /><kbd>Space</kbd></span>
          {card.place && <b class={card.place.n === 1 ? "kchip next pl" : "kchip pl"} title="Place in the plan">{card.place.word}</b>}
          {card.held && <span class="kn pl">{card.held}</span>}
        </span>
        {card.facts.length > 0 && <span class="ku3">{card.facts.map((fact, at) => <span key={fact.text} title={fact.tip || undefined}>{fact.text}</span>).flatMap((one, at) => (at ? [" · ", one] : [one]))}</span>}
      </div>
      {picture && <Picture picture={picture} />}
      {below ? <div class={workers.length || check ? "kf" : "kf plain"}>
        {workers.map((one, at) => <span class="kw1" key={at} data-card-agent data-quiet={one.quiet ? "" : undefined}>
          <span class="tile" data-role-tone={one.tone}><Icon name="wrench" size={12} /></span><b>{one.role}</b><span class={one.quiet ? "t-quiet" : undefined}>{one.time}</span>
        </span>)}
        {check && <span class="kck" data-card-check><Icon name="shield" size={16} />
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
