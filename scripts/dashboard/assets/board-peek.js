// The card widened in place (docs/specs/board-redesign.md "Card peek"): a click held on a card opens it (`data-peek`;
// board.css widens it); one card at a time; Esc closes; the held click opens no story panel (client.js asks kit.held).
// Space on a focused card opens the story panel, as a click does (#681).
(function () {
  const HOLD_MS = 450;
  let timer = null, held = false;
  (window.trickster ||= {}).held = () => held;
  const close = () => { for (const one of document.querySelectorAll("a.story-card[data-peek]")) one.removeAttribute("data-peek"); };
  function peek(card) {
    const was = card.hasAttribute("data-peek");
    close();
    if (was) return;
    card.setAttribute("data-peek", "");
    for (const slot of card.querySelectorAll(".peek-shot[data-src]")) {
      if (slot.querySelector("img")) continue;
      const img = document.createElement("img");
      img.setAttribute("src", slot.dataset.src); img.setAttribute("alt", slot.dataset.alt || ""); img.setAttribute("loading", "lazy");
      slot.append(img);
    }
  }
  document.addEventListener("keydown", (event) => {
    held = false; // a hold whose click never came must not swallow the next key's click
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const card = document.activeElement?.closest?.("a.story-card[data-story]");
    // Space on a button in the card presses the button
    if (event.key === " " && card && !document.activeElement.closest("button")) { event.preventDefault(); close(); card.click(); }
    else if (event.key === "Escape" && document.querySelector("a.story-card[data-peek]")) { event.preventDefault(); close(); }
  });
  document.addEventListener("pointerdown", (event) => {
    const card = event.target.closest?.("a.story-card[data-story]");
    if (!card || event.button !== 0) return;
    held = false;
    timer = setTimeout(() => { held = true; peek(card); }, HOLD_MS);
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) document.addEventListener(type, () => { clearTimeout(timer); });
  // a #peek-<id> link opens that card's peek (shareable; the screen check shoots it)
  const linked = /^#peek-(\d+)$/.exec(location.hash || "");
  const target = linked && document.querySelector(`a.story-card[data-story="${linked[1]}"]`);
  if (target) peek(target);
  document.addEventListener("click", (event) => {
    if (held && event.target.closest?.("a.story-card[data-story]")) { event.preventDefault(); held = false; }
  });
})();
