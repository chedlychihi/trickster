// Card peek (docs/specs/board-redesign.md "Card peek"): Space on a focused card, or a click held on it, opens it in place
// (`data-peek`; board.css widens it); one card at a time; Esc closes. A held click that opened the peek does not open
// the story panel.
(function () {
  const HOLD_MS = 450;
  let timer = null, held = false;
  const close = () => { for (const one of document.querySelectorAll("a.story-card[data-peek]")) one.removeAttribute("data-peek"); };
  function peek(card) {
    const was = card.hasAttribute("data-peek");
    close();
    if (!was) card.setAttribute("data-peek", "");
  }
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const card = document.activeElement?.closest?.("a.story-card[data-story]");
    if (event.key === " " && card) { event.preventDefault(); peek(card); }
    else if (event.key === "Escape" && document.querySelector("a.story-card[data-peek]")) { event.preventDefault(); close(); }
  });
  document.addEventListener("pointerdown", (event) => {
    const card = event.target.closest?.("a.story-card[data-story]");
    if (!card || event.button !== 0) return;
    held = false;
    timer = setTimeout(() => { held = true; peek(card); }, HOLD_MS);
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) document.addEventListener(type, () => { clearTimeout(timer); });
  document.addEventListener("click", (event) => {
    if (held && event.target.closest?.("a.story-card[data-story]")) { event.preventDefault(); held = false; }
  });
})();
