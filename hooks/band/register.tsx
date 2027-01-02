import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { render, cutAgentRows, scrollCorrection } from './draw.mjs'
import { SPACE, drawLine, drawRule, withBlock } from './block.tsx'
import { asking, askBlock, askWhy, settle, userSent } from './ask.tsx'
import { buttonRow, engineVersion, menu, pictured, readState, startDashboard } from './buttons.tsx'
import { appended, dismiss, poll, reported, seen, shell, spawned } from './seen.tsx'
import { readUsual } from './usual.mjs'
import { DONE, dismissIds, dismissedIds, seenByUser } from './work.mjs'

// The section above the message box (#937, #1197, docs/specs/menu-section.md): who works on what. Thin on purpose: the facts are in rows.mjs and
// draw.mjs (plain modules that node tests load); this file reads Claude Code's reports, the clock and the config text, and puts the answer on screen.
// The buttons and the only programs it starts are in buttons.tsx; what they ask or send is in ask.tsx.
// It starts and stops no agent and writes only which rows were dismissed; any error in it draws nothing.
const POLL_MS = 15000
// The opened row and the page hold for the session; the tick (seen.tsx) makes the screen draw again after a look or a change
const opened = atom({ plugin: 'trickster', key: 'bandOpen' } as const, '')
const page = atom({ plugin: 'trickster', key: 'bandPage' } as const, 0)
const tick = atom({ plugin: 'trickster', key: 'bandTick' } as const, 0)
// the user's own message, from any of their doors; a notification or another plugin clears no stopped row
const BY_USER = new Set(['composer', 'bridge', 'unclassified'])
// `drawing`: the last draw showed something, so the status line leaves its agents out
const drawn = { drawing: false, stop: null as null | { cancel: () => void } }
let correction = scrollCorrection(undefined, undefined)
let place: null | { maxRows?: number; requestId: string } = null

async function started($: any, e: any, next: any) {
  try {
    drawn.stop?.cancel() // a reload fires session.start again: one timer only
    drawn.stop = $.clock.every(POLL_MS, () => void poll($))
    await poll($, true)
  } catch { /* no look, no band; the session goes on */ }
  return next(e)
}

// The user sent a message: the stopped rows they have seen leave, and their Enter on the night's words shows as "Night starting…"
async function submitted($: any, e: any, next: any) {
  let night = false
  try {
    if (e.origin?.kind === 'composer') night = userSent(e.text, await $.clock.now())
    if (BY_USER.has(e.origin?.kind)) {
      // a failed command the user has seen leaves with their message
      const gone = seenByUser(seen.list, await $.clock.now()).map(x => x.id)
      if (gone.length) await dismissIds($, gone)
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
  if (what.why) return askWhy($, what.why, () => update($, tick, (n: number) => n + 1))
  if (what.dismiss) return dismiss($, what.dismiss)
  if (what.page !== undefined) {
    // paging keeps the shared row or the opened row, so that what did not fit stands on the next page
    await update($, opened, () => what.open ?? '')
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
  drawn.drawing = false
  place = null
  try {
    if (e.props.hasSurvey || !seen.enabled) return below ?? null
    await read($, tick)
    const terminal = e.surface === 'terminal'
    if (!terminal) correction = scrollCorrection(correction, e.props.maxRows)
    const compact = await isCompact($)
    await engineVersion($)
    const view = {
      surface: e.surface, width: e.props.bodyColumns, open: await read($, opened), page: await read($, page), compact,
      maxRows: e.props.maxRows, over: terminal ? 0 : correction.over, dismissed: await dismissedIds($), titles: menu.state?.titles, prs: menu.state?.prs, usual: await readUsual($),
    }
    const rows = seen.list.filter(x => !x.cleared), now = await $.clock.now()
    let out = render(rows, now, view)
    drawn.drawing = Boolean(out)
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
    // a question takes the place of the two calmest rows, in the compact view of two lines of chips
    if (block && count) out = render(rows, now, compact ? view : { ...view, keep: Math.max(0, count - 2) })
    const shown = block && compact ? (out?.lines ?? []).slice(0, Math.max(0, count - 2)) : out?.lines ?? []
    const lines = shown.map((line: any) => drawLine(ui, line, what => press($, what), pictured(e.surface)))
    const openAt = (out?.lines ?? []).findIndex((line: any) => line.key === 'open')
    // a thin line between the buttons and the rows; in the compact view of an app only, above an opened label's line
    const rule = (compact ? !terminal && openAt >= 0 : count > 0) ? [drawRule(ui, terminal ? width - 4 : undefined)] : []
    if (compact && !block) lines.splice(openAt, 0, ...rule.splice(0))
    return (
      <Box flexDirection="column">
        <Box key="band" flexDirection="column" borderStyle={compact ? undefined : 'round'} borderDimColor={compact ? undefined : true} paddingX={compact ? undefined : 1}
          paddingY={app && !compact ? SPACE.frame : undefined} gap={app ? (compact ? SPACE.labels : SPACE.frame) : undefined}>{withBlock(ui, head, lines, block, folding, rule, { app: app && !compact, total: count, first: !compact })}</Box>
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
    if (drawn.drawing && typeof e.props.text === 'string') return next({ ...e, props: { ...e.props, text: cutAgentRows(e.props.text) } })
  } catch { /* the status line stays as it is */ }
  return next(e)
}

export const register: Register = on => {
  on('session.start', started)
  on('agent.spawn', spawned)
  on('agent.report', reported)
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
