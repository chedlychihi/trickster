import { atom, update } from 'claude-code'

import { bandOn, clean, usualKey } from './rows.mjs'
import { hashOf, rememberRun } from './usual.mjs'
import { DONE, closedBy, dismissIds, dismissedIds, keepRefs, keptRefs, norm, othersAtWork, refsOf, restoreId } from './work.mjs'
import { asking, settle } from './ask.tsx'
import { menu, readState } from './buttons.tsx'

// What this session has seen of its agents and background commands (#937, #1258): Claude Code's list, its reports and
// notices, when each one ended, which failure a start closes, and which run is remembered. A command's text stays here.
const tick = atom({ plugin: 'trickster', key: 'bandTick' } as const, 0)
export const seen = { list: [] as any[], enabled: true, looked: false }

function redraw($: any) { return update($, tick, (n: number) => n + 1) }
const titles = () => [menu.state?.titles, menu.state?.prs] as const

export async function dismiss($: any, ids: string[]) {
  await dismissIds($, ids)
  await redraw($)
}

// what just started closes the failure of the same work that ended before it
async function close($: any, fresh: any) {
  const ids = closedBy(seen.list, fresh, ...titles()).map(one => one.id)
  if (ids.length) await dismiss($, ids)
}

async function upsert($: any, one: any) {
  const at = seen.list.findIndex(x => x.id === one.id)
  // one that works again is a row again, whatever was dismissed or cleared
  if (at >= 0 && DONE.has(seen.list[at].status) && !DONE.has(one.status)) {
    one = { ...one, cleared: false }
    if ((await dismissedIds($)).includes(one.id)) await restoreId($, one.id)
  }
  seen.list = (at < 0 ? [...seen.list, one] : seen.list.map((x, i) => (i === at ? { ...x, ...one } : x))).slice(-150)
  return redraw($)
}

// only a run seen to start and reported completed counts for the usual time
async function count($: any, one: any) {
  if (!one.spawned || one.resumed || one.counted || !one.usualName || one.status !== 'completed' || one.started === null || one.ended === null) return
  one.counted = true
  try { await rememberRun($, one.usualName, one.ended - one.started, await $.clock.now()) } catch { /* this one time is dropped */ }
}

// Claude Code's own list of this session's agents, every 15 s; one that left the list is done
export async function poll($: any, force = false) {
  try {
    const now = await $.clock.now()
    const root = await $.session.root().catch(() => '.')
    try { seen.enabled = bandOn(await $.fs.read(`${root}/trickster.config.json`)) } catch { seen.enabled = true }
    const live = await $.agent.list().catch(() => [])
    const ids = new Set(live.map((a: any) => a.id))
    seen.list = seen.list.map(x => (!x.backgroundTaskId && !DONE.has(x.status) && !ids.has(x.id) ? { ...x, status: 'completed', ended: now } : x))
    const kept = await keptRefs($)
    const failed: string[] = []
    for (const a of live) {
      const known = seen.list.find(x => x.id === a.id)
      // still listed as running after its report: the same run, until it asks again
      if (known?.reported && !DONE.has(a.status) && !(a.lastRequest?.at > known.ended)) continue
      const again = known && DONE.has(known.status) && !DONE.has(a.status) // a resumed agent runs again with its own time
      // the first end known keeps its time; what the first look finds ended has none
      const ended = !DONE.has(a.status) ? null : known && DONE.has(known.status) ? known.ended : seen.looked ? now : null
      if (a.status === 'failed' && known?.status !== 'failed' && ended !== null) failed.push(a.id)
      await upsert($, {
        id: a.id, role: a.type, job: a.description, refs: known?.refs ?? kept[a.id] ?? refsOf('', a.description), model: a.model ?? known?.model,
        status: a.status, started: again ? now : known?.started ?? (Number.isFinite(a.startTime) ? a.startTime : null), ended,
        lastRequest: Number.isFinite(a.lastRequest?.at) ? a.lastRequest.at : null, ...(again ? { resumed: true, reported: false } : {}),
      })
    }
    for (const one of seen.list) if (failed.includes(one.id)) one.shared = othersAtWork(seen.list, one, ...titles())
    seen.looked = true
    if (seen.enabled) await readState($, force || Boolean(asking.pending))
    settle(now)
    await redraw($)
  } catch { /* a failed look keeps the last picture */ }
}

// An agent started: its brief names the work; its start time is exact
export async function spawned($: any, e: any, next: any) {
  let at: number | null = null
  try { at = await $.clock.now() } catch { at = null }
  const ran = await next(e)
  try {
    if (ran?.agentId) {
      const refs = refsOf(e.prompt, e.description)
      const one = { id: ran.agentId, role: e.subagentType, job: e.description, refs, model: ran.model, status: 'running', started: at, ended: null, spawned: true, usualName: usualKey(e.subagentType) }
      await upsert($, one)
      if (refs.length) await keepRefs($, ran.agentId, refs)
      await close($, one)
    }
  } catch { /* the band never stops an agent */ }
  return ran
}

// An agent's end is its report; what the hooks beneath answer goes on unchanged
export async function reported($: any, e: any, next: any) {
  const ran = await next(e)
  try {
    // the clock first: a poll while it is read replaces the row
    const now = await $.clock.now()
    const one = seen.list.find(x => x.id === e.agentId)
    if (one) {
      const first = one.ended === null || one.ended === undefined
      Object.assign(one, { status: e.status, ended: first ? now : one.ended, reported: true })
      if (first && e.status === 'failed') one.shared = othersAtWork(seen.list, one, ...titles())
      await count($, one)
      await redraw($)
    }
  } catch { /* the band never changes a report */ }
  return ran
}

// A background command: Claude Code's task number tells it from an agent
export async function shell($: any, e: any, next: any) {
  if (!e.run_in_background) return next(e)
  const ran = await next(e)
  try {
    const id = /ID:?\s*([a-z0-9]{6,})/i.exec(JSON.stringify(ran))?.[1]
    if (id) {
      const description = clean(e.description), root = await $.session.root().catch(() => '.')
      const one = { id, backgroundTaskId: id, job: description, command: String(e.command || '').slice(0, 2000), status: 'running', started: await $.clock.now(), ended: null, spawned: true,
        usualName: norm(description) ? `cmd:${hashOf(`${root}\n${norm(description)}`)}` : null }
      await upsert($, one)
      await close($, one)
    }
  } catch { /* never stops the tool */ }
  return ran
}

// A background command that finished says so in its task notification
export async function appended($: any, e: any, next: any) {
  try {
    const text = JSON.stringify(e.message)
    if (text.includes('task-notification')) {
      const now = await $.clock.now()
      for (const hit of text.matchAll(/<task-id>([^<]+)<\/task-id>[\s\S]*?<status>([^<]+)<\/status>/g)) {
        const one = seen.list.find(x => x.backgroundTaskId === hit[1])
        if (!one || DONE.has(one.status)) continue
        Object.assign(one, { status: hit[2], ended: now })
        await count($, one)
      }
    }
  } catch { /* never stops a row */ }
  return next(e)
}
