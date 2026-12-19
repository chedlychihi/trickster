// Tabs: a row of buttons with one selected; the arrow keys move the choice, so everything is reachable by keyboard (value 11).
export function Tabs({ tabs, value, onChange, label }) {
  const move = (event, at) => {
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const to = (next + tabs.length) % tabs.length;
    event.currentTarget.parentElement?.children[to]?.focus?.();
    onChange(tabs[to].id);
  };
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, at) => (
        <button key={tab.id} type="button" role="tab" data-tab={tab.id} aria-selected={tab.id === value} tabindex={tab.id === value ? 0 : -1} onClick={() => onChange(tab.id)} onKeyDown={(event) => move(event, at)}>{tab.label}</button>
      ))}
    </div>
  );
}
