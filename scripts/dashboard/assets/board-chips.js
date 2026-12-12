// The "+N more" chip of the In flight summary (#890): shows or hides the chips past the budget. preventDefault keeps the
// click from folding the band (the button sits inside the <summary>). Delegated, so it survives part swaps.
document.addEventListener("click", (event) => {
  const more = event.target.closest?.("[data-sum-more]");
  if (!more) return;
  event.preventDefault();
  const rest = more.closest("[data-inflight]")?.querySelector("[data-sum-rest]");
  if (!rest) return;
  rest.hidden = !rest.hidden;
  more.setAttribute("aria-expanded", String(!rest.hidden));
  if (!more.getAttribute("data-fold")) more.setAttribute("data-fold", more.textContent); // the drawn "+N more"
  more.textContent = rest.hidden ? more.getAttribute("data-fold") : "less";
});
