// The box of a part or a step: ticked, being worked on, or empty (a card and Quick look draw the same one)
export const Box = ({ done, work }) => <svg class={done ? "kbox ok" : work ? "kbox work" : "kbox"} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
  <rect x="1.5" y="1.5" width="13" height="13" rx="3" />{done ? <path d="m4.5 8.2 2.4 2.4 4.6-4.8" /> : work ? <path d="M5 8h6" /> : null}
</svg>;
