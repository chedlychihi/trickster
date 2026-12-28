// Both halves take their columns from one parent grid, including opened commits and files.
export const GridRow = ({ sign, kind, story, time, arrow, class: name = "", ...attrs }) => <div {...attrs} class={`grid-row ${name}`}>
  <span class="grid-sign">{sign}</span><span class="grid-kind">{kind}</span><span class="grid-story">{story}</span><span class="grid-time">{time}</span><span class="grid-arrow">{arrow}</span>
</div>;
