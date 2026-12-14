import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { render, cutAgentRows } from './draw.mjs'
import { bandOn } from './rows.mjs'

// The agents band (#937, docs/specs/agents-band.md): who works on what, above the message box. Thin on purpose: the facts are in rows.mjs and
// draw.mjs (plain modules that node tests load); this file reads Claude Code's reports, the clock and the config text, and puts the answer on screen.
// It starts, stops and writes nothing; any error in it draws nothing.
const POLL_MS = 15000
// The choice of Details holds for the session; the tick makes the screen draw again after a look or a change
const details = atom({ plugin: 'trickster', key: 'bandDetails' } as const, false)
const tick = atom({ plugin: 'trickster', key: 'bandTick' } as const, 0)
const DONE = new Set(['completed', 'failed', 'killed', 'stopped', 'idle'])
// This session's reports (the module is loaded once per session); `drawing`: the last draw showed something, so the status line leaves its agents out
const seen = { list: [] as any[], enabled: true, drawing: false, stop: null as null | (() => void) }

const todoOf = (text: unknown) => {
  const found = /(?:to-?do|story) #(\d+)/i.exec(String(text || '')) || /#(\d+)\b/.exec(String(text || ''))
  return found ? `#${found[1]}` : null
}
const hex = (n: string | undefined) => Number(n).toString(16).padStart(2, '0')

function upsert($: any, one: any) {
  const at = seen.list.findIndex(x => x.id === one.id)
  seen.list = (at < 0 ? [...seen.list, one] : seen.list.map((x, i) => (i === at ? { ...x, ...one } : x))).slice(-150)
  return update($, tick, (n: number) => n + 1)
}

// Claude Code's own report of this session's agents, every 15 s; one that left the list is done
async function poll($: any) {
  try {
    const now = await $.clock.now()
    try { seen.enabled = bandOn(await $.fs.read(`${await $.session.root()}/trickster.config.json`)) } catch { seen.enabled = true }
    const live = await $.agent.list()
    const ids = new Set(live.map((a: any) => a.id))
    seen.list = seen.list.map(x => (!x.backgroundTaskId && !DONE.has(x.status) && !ids.has(x.id) ? { ...x, status: 'completed', ended: now } : x))
    for (const a of live) {
      const known = seen.list.find(x => x.id === a.id)
      const again = known && DONE.has(known.status) && !DONE.has(a.status) // a resumed agent runs again with its own time
      await upsert($, {
        id: a.id, role: a.type, job: a.description, story: known?.story ?? todoOf(a.description), model: a.model ?? known?.model,
        status: a.status, started: again ? now : known?.started ?? (Number.isFinite(a.startTime) ? a.startTime : null), ended: DONE.has(a.status) ? known?.ended ?? now : null,
      })
    }
    await update($, tick, (n: number) => n + 1)
  } catch { /* a failed look keeps the last picture */ }
}

async function started($: any, e: any, next: any) {
  try {
    seen.stop?.() // a reload fires session.start again: one timer only
    seen.stop = $.clock.every(POLL_MS, () => void poll($))
  } catch { /* no look, no band; the session goes on */ }
  return next(e)
}

// An agent started: its brief names the story; its start time is exact
async function spawned($: any, e: any, next: any) {
  let at: number | null = null
  try { at = await $.clock.now() } catch { at = null }
  const ran = await next(e)
  try {
    if (ran?.agentId) await upsert($, { id: ran.agentId, role: e.subagentType, job: e.description, story: todoOf(e.prompt) ?? todoOf(e.description), model: ran.model, status: 'running', started: at, ended: null })
  } catch { /* the band never stops an agent */ }
  return ran
}

// A background command: Claude Code's task number tells it from an agent
async function shell($: any, e: any, next: any) {
  if (!e.run_in_background) return next(e)
  const ran = await next(e)
  try {
    const id = /ID:?\s*([a-z0-9]{6,})/i.exec(JSON.stringify(ran))?.[1]
    if (id) await upsert($, { id, backgroundTaskId: id, job: String(e.description || e.command || ''), story: null, status: 'running', started: await $.clock.now(), ended: null })
  } catch { /* never stops the tool */ }
  return ran
}

// A background command that finished says so in its task notification
async function appended($: any, e: any, next: any) {
  try {
    const text = JSON.stringify(e.message)
    if (text.includes('task-notification')) {
      const now = await $.clock.now()
      for (const hit of text.matchAll(/<task-id>([^<]+)<\/task-id>[\s\S]*?<status>([^<]+)<\/status>/g)) seen.list = seen.list.map(x => (x.backgroundTaskId === hit[1] ? { ...x, status: hit[2], ended: now } : x))
    }
  } catch { /* never stops a row */ }
  return next(e)
}

// Above the message box: a picture where the surface draws one, text in a terminal. Other plugins' rows stay below ours
async function abovePrompt($: any, e: any, next: any) {
  const below = await next(e).catch(() => undefined)
  seen.drawing = false
  try {
    if (e.props.hasSurvey || !seen.enabled) return below ?? null
    await read($, tick)
    const open = await read($, details)
    const terminal = e.surface === 'terminal'
    const out = render(seen.list, await $.clock.now(), { surface: e.surface, width: terminal ? e.props.bodyColumns : Math.min(640, e.props.bodyColumns * 8), open, maxRows: e.props.maxRows })
    if (!out) return below ?? null
    seen.drawing = true
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const mine = out.kind === 'text' ? (
      <Box flexDirection="column">
        {out.lines.map((line: string, i: number) => (
          <Text key={i}>
            {line.split(/(\x1b\[38;2;\d+;\d+;\d+m[^\x1b]\x1b\[39m)/).map((bit: string, j: number) => {
              const mark = /^\x1b\[38;2;(\d+);(\d+);(\d+)m([^\x1b])/.exec(bit)
              return mark ? <Text key={j} color={`#${hex(mark[1])}${hex(mark[2])}${hex(mark[3])}`}>{mark[4]}</Text> : bit
            })}
          </Text>
        ))}
      </Box>
    ) : (
      <Box key="band" flexDirection={open ? 'column' : 'row'} alignItems={open ? undefined : 'flex-end'} gap={1}>
        <ui.Svg source={out.source} alt={out.alt} width={out.width} height={out.height} />
        <ui.Button key="details" plain label={open ? 'Less' : 'Details'} onPress={() => update($, details, (v: boolean) => !v)} />
      </Box>
    )
    return <Box flexDirection="column">{mine}{below}</Box>
  } catch {
    return below ?? null
  }
}

// The status line shows trickster's agents too: while the band draws them, its agent rows go (the others stay)
function statusLine($: any, e: any, next: any) {
  try {
    if (seen.drawing && typeof e.props.text === 'string') return next({ ...e, props: { ...e.props, text: cutAgentRows(e.props.text) } })
  } catch { /* the status line stays as it is */ }
  return next(e)
}

export const register: Register = on => {
  on('session.start', started)
  on('agent.spawn', spawned)
  on('tool.call', { tool: 'Bash' }, shell)
  on('tool.call', { tool: 'PowerShell' }, shell)
  on('session.append', appended)
  on('ui.render', { component: 'AbovePrompt' }, abovePrompt)
  on('ui.render', { component: 'StatusLine' }, statusLine)
}
