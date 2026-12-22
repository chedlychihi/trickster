// The agents under the needs (docs/specs/new-dashboard.md, value 4; dash-1, dash-6, dash-8): one line that opens in place.
// PlanStrip.jsx and ChecksStrip.jsx hold the other rows. An agent has no Stop here: no address stops one from a page, and a control without a
// result is not there (value 11).
import { Strip } from "../../shared/Strip.jsx";
import { Dot } from "../../shared/Dot.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { titleOf, plural, span } from "../../shared/words.js";

export function AgentsStrip({ agents, rows, codex, ready }) {
  const story = (agent) => rows[agent.story];
  const jobs = codex ? `${plural(codex, "Codex job")} ready` : "";
  if (!agents.length) return <Strip name="Agents" plain lead="Nobody is working" time={jobs || (ready ? `${plural(ready, "story", "stories")} ready to start` : undefined)} />;
  const first = agents[0];
  return (
    <Strip name="Agents" lead={<><Dot status="running" />{agents.length} at work</>} said={<>{story(first) ? <b title={story(first).title}>{titleOf(story(first))}</b> : null}<span class="soft">{first.role} works on it</span></>} time={jobs || undefined}>
      <div class="agents">
        {agents.map((agent, at) => {
          const gone = Date.now() - Date.parse(agent.since), row = story(agent);
          return (
            <div class="agent" key={`${agent.role}${agent.story}${at}`}>
              <span class="tile"><Icon name="wrench" size={18} /></span>
              <div class="agent-t">
                <b title={row?.title}>{row ? titleOf(row) : "No story"}</b>
                <p><span class="role">{agent.role}</span>{agent.story != null && ` #${agent.story}`}</p>
                {agent.usual ? <div class="bar" role="img" aria-label={`${span(gone)} of usually ${span(agent.usual * 1000)}`}><i style={{ width: `${Math.min(100, Math.round((gone / 1000 / agent.usual) * 100))}%` }} /></div> : null}
              </div>
              <span class="elapsed">{span(gone)}</span>
              {agent.story != null && <a class="btn" data-small href={`/story/${agent.story}`}>Open story</a>}
            </div>
          );
        })}
      </div>
    </Strip>
  );
}
