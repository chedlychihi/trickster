import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { render, cutAgentRows, scrollCorrection } from './draw.mjs'
import { bandOn } from './rows.mjs'
import { SPACE, drawLine, drawRule, withBlock } from './block.tsx'
import { asking, askBlock, askWhy, settle, userSent } from './ask.tsx'
import { buttonRow, engineVersion, menu, pictured, readState, startDashboard } from './buttons.tsx'

// The section above the message box (#937, #1197, docs/specs/menu-section.md): who works on what. Thin on purpose: the facts are in rows.mjs and
// draw.mjs (plain modules that node tests load); this file reads Claude Code's reports, the clock and the config text, and puts the answer on screen.
// The buttons and the only programs it starts are in buttons.tsx; what they ask or send is in ask.tsx.
// It starts and stops no agent and writes only which rows were dismissed; any error in it draws nothing.
const POLL_MS = 15000
// The opened row and the page hold for the session; the tick makes the screen draw again after a look or a change
const opened = atom({ plugin: 'trickster', key: 'bandOpen' } as const, '')
const page = atom({ plugin: 'trickster', key: 'bandPage' } as const, 0)
const tick = atom({ plugin: 'trickster', key: 'bandTick' } as const, 0)
const DONE = new Set(['completed', 'failed', 'killed', 'stopped', 'idle'])
// the user's own message, from any of their doors; a notification or another plugin clears no stopped row
const BY_USER = new Set(['composer', 'bridge', 'unclassified'])
const KEPT_SESSIONS = 20
// This session's reports (the module is loaded once per session); `drawing`: the last draw showed something, so the status line leaves its agents out
const seen = { list: [] as any[], enabled: true, drawing: false, stop: null as null | { cancel: () => void } }
let correction = scrollCorrection(undefined, undefined)
let place: null | { maxRows?: number; requestId: string } = null

const todoOf = (text: unknown) => {
  const found = /(?:to-?do|story) #(\d+)/i.exec(String(text || '')) || /#(\d+)\b/.exec(String(text || ''))
  return found ? `#${found[1]}` : null
}
const hex = (n: string | undefined) => Number(n).toString(16).padStart(2, '0')

const dismissKey = async ($: any) => `dismissed/${await $.session.id()}`
async function dismissedIds($: any): Promise<string[]> {
  try { return (await $.store.get(await dismissKey($))) ?? [] } catch { return [] }
}

async function dismiss($: any, ids: string[]) {
  const key = await dismissKey($)
  await $.store.set(key, [...new Set([...(await dismissedIds($)), ...ids])].slice(-150))
  // shortcut: the store lists keys in the order they were first set, which stands for age; keep a time in the value if that ever changes
  const others = (await $.store.keys()).filter((k: string) => k.startsWith('dismissed/') && k !== key)
  for (const old of others.slice(0, Math.max(0, others.length - (KEPT_SESSIONS - 1)))) await $.store.delete(old)
  await update($, tick, (n: number) => n + 1)
}

async function upsert($: any, one: any) {
  const at = seen.list.findIndex(x => x.id === one.id)
  // one that works again is a row again, whatever was dismissed or cleared
  if (at >= 0 && DONE.has(seen.list[at].status) && !DONE.has(one.status)) {
    one = { ...one, cleared: false }
    const ids = await dismissedIds($)
    if (ids.includes(one.id)) await $.store.set(await dismissKey($), ids.filter(id => id !== one.id))
  }
  seen.list = (at < 0 ? [...seen.list, one] : seen.list.map((x, i) => (i === at ? { ...x, ...one } : x))).slice(-150)
  return update($, tick, (n: number) => n + 1)
}

// Claude Code's own report of this session's agents, every 15 s; one that left the list is done
async function poll($: any, force = false) {
  try {
    const now = await $.clock.now()
    const root = await $.session.root().catch(() => '.')
    try { seen.enabled = bandOn(await $.fs.read(`${root}/trickster.config.json`)) } catch { seen.enabled = true }
    const live = await $.agent.list().catch(() => [])
    const ids = new Set(live.map((a: any) => a.id))
    seen.list = seen.list.map(x => (!x.backgroundTaskId && !DONE.has(x.status) && !ids.has(x.id) ? { ...x, status: 'completed', ended: now } : x))
    for (const a of live) {
      const known = seen.list.find(x => x.id === a.id)
      const again = known && DONE.has(known.status) && !DONE.has(a.status) // a resumed agent runs again with its own time
      await upsert($, {
        id: a.id, role: a.type, job: a.description, story: known?.story ?? todoOf(a.description), model: a.model ?? known?.model,
        status: a.status, started: again ? now : known?.started ?? (Number.isFinite(a.startTime) ? a.startTime : null), ended: DONE.has(a.status) ? known?.ended ?? now : null,
        lastRequest: Number.isFinite(a.lastRequest?.at) ? a.lastRequest.at : null,
      })
    }
    if (seen.enabled) await readState($, force || Boolean(asking.pending))
    settle(now)
    await update($, tick, (n: number) => n + 1)
  } catch { /* a failed look keeps the last picture */ }
}

async function started($: any, e: any, next: any) {
  try {
    seen.stop?.cancel() // a reload fires session.start again: one timer only
    seen.stop = $.clock.every(POLL_MS, () => void poll($))
    await poll($, true)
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

// The user sent a message: the stopped rows they have seen leave, and their Enter on the night's words shows as "Night starting…"
async function submitted($: any, e: any, next: any) {
  let night = false
  try {
    if (e.origin?.kind === 'composer') night = userSent(e.text, await $.clock.now())
    if (BY_USER.has(e.origin?.kind)) {
      seen.list = seen.list.map(x => (x.status === 'stopped' || x.status === 'killed' ? { ...x, cleared: true } : x))
      await update($, tick, (n: number) => n + 1)
    }
  } catch { /* never stops a message */ }
  const ran = await next(e)
  // the switch hook has run by now: read the state at once
  if (night) try { await readState($, true); settle(await $.clock.now()); await update($, tick, (n: number) => n + 1) } catch { /* the next poll looks */ }
  return ran
}

// the box changed: the next drawing looks whether "Press Enter" still holds
async function boxChanged($: any, e: any, next: any) {
  const ran = await next(e)
  try { if (asking.open?.q === 'press') await update($, tick, (n: number) => n + 1) } catch { /* never stops typing */ }
  return ran
}

async function press($: any, what: { open?: string; page?: number; dismiss?: string[]; why?: string }) {
  if (what.why) return askWhy($, what.why)
  if (what.dismiss) return dismiss($, what.dismiss)
  if (what.page !== undefined) {
    await update($, opened, () => '')
    return update($, page, () => what.page!)
  }
  return update($, opened, (now: string) => (now === what.open ? '' : what.open!))
}

const isCompact = async ($: any) => { try { return (await $.store.get('fold')) === 'compact' } catch { return false } }

async function fold($: any) {
  await $.store.set('fold', (await isCompact($)) ? 'full' : 'compact')
  await update($, opened, () => '')
}

const running = () => {
  const now = seen.list.filter(x => !DONE.has(x.status))
  return { agents: now.filter(x => !x.backgroundTaskId).length, tasks: now.filter(x => x.backgroundTaskId).length }
}

// Above the message box: full in a frame of its own, or compact without; other plugins' rows stay below it, outside
async function abovePrompt($: any, e: any, next: any) {
  const below = await next(e).catch(() => undefined)
  seen.drawing = false
  place = null
  try {
    if (e.props.hasSurvey || !seen.enabled) return below ?? null
    await read($, tick)
    const terminal = e.surface === 'terminal'
    if (!terminal) correction = scrollCorrection(correction, e.props.maxRows)
    const compact = await isCompact($)
    await engineVersion($)
    const out = render(seen.list.filter(x => !x.cleared), await $.clock.now(), {
      surface: e.surface, width: e.props.bodyColumns, open: await read($, opened), page: await read($, page), compact,
      maxRows: e.props.maxRows, over: terminal ? 0 : correction.over, dismissed: await dismissedIds($), titles: menu.state?.titles,
    })
    seen.drawing = Boolean(out)
    if (!terminal) place = { maxRows: e.props.maxRows, requestId: e.requestId }
    const ui = $.ui.resolve(e)
    const { Box } = ui, app = pictured(e.surface)
    const wide = e.props.bodyColumns >= (terminal ? 115 : 95)
    const redraw = () => update($, tick, (n: number) => n + 1)
    const width = e.props.bodyColumns, count = out?.lines.length ?? 0
    const asked = await askBlock($, { terminal, wide, compact, lines: count, width, running: running(), redraw }) ?? (menu.failure ? {
      title: 'The dashboard did not start.', reason: wide ? menu.failure : undefined, cut: true,
      actions: [{ key: 'retry', label: 'Try again', run: () => startDashboard($, redraw) }, { key: 'close', label: 'Close', run: () => { menu.failure = ''; return redraw() } }],
    } : null)
    const block = asked && { ...asked, tint: !terminal && !compact, pictures: pictured(e.surface), split: terminal && !compact ? width - 4 : undefined }
    const folding = { key: 'fold', label: compact ? 'More' : 'Less', run: () => fold($) }
    const head = buttonRow($, ui, { surface: e.surface, compact, wide, fold: () => fold($), redraw })
    const lines = (out?.lines ?? []).map((line: any) => drawLine(ui, line, what => press($, what), pictured(e.surface)))
    const openAt = (out?.lines ?? []).findIndex((line: any) => line.key === 'open')
    // an app's thin line between the buttons and the rows, in the compact view above an opened label's line
    const rule = !terminal && (compact ? openAt >= 0 : count > 0) ? [drawRule(ui)] : []
    if (compact && !block) lines.splice(openAt, 0, ...rule.splice(0))
    return (
      <Box flexDirection="column">
        <Box key="band" flexDirection="column" borderStyle={compact ? undefined : 'round'} borderDimColor={compact ? undefined : true} paddingX={compact ? undefined : 1}
          paddingY={app && !compact ? SPACE.frame : undefined} gap={app ? (compact ? SPACE.labels : SPACE.frame) : undefined}>{withBlock(ui, head, lines, block, folding, rule, app && !compact)}</Box>
        {below}
      </Box>
    )
  } catch {
    return below ?? null
  }
}

// Let the engine move its window as usual. Only our app band adapts to a report; a failed correction changes nothing.
async function scrolled($: any, e: any, next: any) {
  const before = correction
  try {
    if (place && e.component === 'AbovePrompt' && e.requestId === place.requestId) {
      const after = scrollCorrection(before, place.maxRows, e)
      if (after.over !== before.over) {
        correction = after
        place = null // one correction per drawing: more wheel ticks report the same overflow until the redraw
        await update($, tick, (n: number) => n + 1)
      }
    }
  } catch { correction = before }
  return next(e)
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
  on('prompt.submit', submitted)
  on('prompt.edit', boxChanged)
  on('prompt.change', boxChanged)
  on('ui.render', { component: 'AbovePrompt' }, abovePrompt)
  on('ui.render', { component: 'StatusLine' }, statusLine)
  on('ui.scroll', scrolled)
}
