// The Agents section (docs/specs/new-dashboard.md, value 4; dash-1, dash-6, dash-8): who works, on which story, since when.
// An agent has no Stop here: no address stops one from a page, and a control without a result is not there (value 11).
import { Dot } from "../../shared/Dot.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Section, Segments } from "../Section.jsx";
import { titleOf, span } from "../../shared/words.js";

export function AgentsStrip({ meta, rows, items }) {
  const agents = meta.agents || [];
  const story = (agent) => rows[agent.story];
  const codex = items.filter((item) => item.need.kind === "codex").length;
  const collect = codex ? `${codex} to collect` : "";
  const gone = (agent) => Date.now() - Date.parse(agent.since);
  const first = agents[0];
  const next = meta.plan?.next;
  const lead = first
    ? <StoryLine line={false} id={story(first)?.id ?? null} title={story(first) ? titleOf(story(first)) : "No story"} full={story(first)?.title} lead={<span class="h-kind"><Icon name="wrench" size={18} /></span>}
      facts={[first.story != null && `#${first.story}`, `${first.role}, ${span(gone(first))}`]} />
    : next && <StoryLine line={false} id={next.id ?? null} title={next.short} lead={<span class="x-m todo" />} facts={[next.id != null && `#${next.id}`, "next in the plan"]} />;
  const longest = agents.length > 0 && span(Math.max(...agents.map(gone)));
  return (
    <Section name="agents" title="Agents" strip inert={!agents.length}
      answer={[agents.length ? `${agents.length} at work` : "Nobody is working", collect].filter(Boolean).join(", ")}
      bar={(agents.length > 0 || codex > 0) && <Segments tones={[...agents.map(() => "work"), ...Array.from({ length: codex }, () => "you")]} />}
      caption={longest ? `${agents.length > 1 ? "the longest has run" : "has run"} ${longest}` : undefined} lead={{ closed: lead }}>
      {agents.length > 0 && <div class="agents">
        {agents.map((agent, at) => {
          const row = story(agent), ran = gone(agent);
          return (
            <div class="agent" key={`${agent.role}${agent.story}${at}`}>
              <span class="tile"><Icon name="wrench" size={18} /></span>
              <div class="agent-t">
                <b title={row?.title}>{row ? titleOf(row) : "No story"}</b>
                <p><span class="role">{agent.role}</span>{agent.story != null && ` #${agent.story}`}</p>
                {agent.usual ? <div class="bar" role="img" aria-label={`${span(ran)} of usually ${span(agent.usual * 1000)}`}><i style={{ width: `${Math.min(100, Math.round((ran / 1000 / agent.usual) * 100))}%` }} /></div> : null}
              </div>
              <span class="elapsed">{span(ran)}</span>
              {agent.story != null && <a class="btn" data-small href={`/story/${agent.story}`}>Open story</a>}
            </div>
          );
        })}
      </div>}
    </Section>
  );
}
