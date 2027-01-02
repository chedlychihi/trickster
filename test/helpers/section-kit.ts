// The engine beneath the section's journeys (#1197, docs/features/screens.md): clock, agents, store, message box,
// programs, and readers of the drawing. Used by hooks/band/section-*.test.tsx (claude plugin test).
import { expect, mock } from 'claude-code/testing'

export const M = 60000

export type World = {
  now: number
  pass: (ms: number) => Promise<void>
  live: any[]
  config: string
  state: any
  version: string | null
  store: Record<string, unknown>
  box: string
  fill: 'ok' | 'refused' | 'other'
  ensure: { exitCode: number; stdout: string }
  refuse: boolean
  /** how many conditional writes of `usual` find another session's write first */
  conflicts: number
  hold: null | Promise<void>
  held: () => void
  runs: { argv: string[]; stdin: string }[]
  sent: { text: string; origin: any; byPerson: boolean }[]
  fills: { text: string; mode?: string }[]
  commands: string[]
}

export const STATE = { dir: '/copy', night: null, nightSince: null, autoMerge: true, repo: 'o/r', titles: {}, questions: null, prs: {} }
export const NIGHT = { ...STATE, night: '12:00', nightSince: '2026-12-22T22:00:00.000Z' }

// ids apart from descriptions (#1258): spawn() and task() hand the next agent id and task number to the mocks beneath
let nextAgent: string | null = null
let nextTask: string | null = null

export function world(on: any, more: Partial<World> = {}): World {
  const clock = mock.clock(on, { now: 3600 * M })
  const w = {
    pass: (ms: number) => clock.advance(ms), live: [], config: '{}', state: STATE, version: '2.1.353', store: {}, box: '', fill: 'ok',
    ensure: { exitCode: 0, stdout: 'http://127.0.0.1:1' }, refuse: false, conflicts: 0, hold: null, held: () => {}, runs: [], sent: [], fills: [], commands: [], ...more,
  } as World
  Object.defineProperty(w, 'now', { get: () => clock.now() })
  on('agent.list', () => ({ value: w.live }))
  on('agent.spawn', (_$: any, e: any) => ({ agentId: nextAgent ?? e.description, model: 'claude-opus-5-5' }))
  on('agent.report', (_$: any, e: any) => ({ text: e.text }))
  on('session.start', (_$: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 's1' }))
  on('session.version', () => { if (w.version === null) throw new Error('no version'); return { value: { version: w.version } } })
  on('fs.read', () => ({ value: w.config }))
  on('ui.status', () => ({ value: undefined }))
  // the store with versions, as $.store answers them: 0 for an unset key, a conditional write only at that version
  const versions: Record<string, number> = {}
  const version = (key: string) => (key in w.store ? versions[key] ?? 1 : 0)
  const put = (key: string, value: unknown) => { versions[key] = version(key) + 1; w.store[key] = value }
  on('store.get', (_$: any, e: any) => ({ value: w.store[e.key], ...(e.isVersioned ? { version: version(e.key) } : {}) }))
  on('store.set', (_$: any, e: any) => {
    if (e.ifVersion === undefined) { put(e.key, e.value); return { value: undefined } }
    if (e.key === 'usual' && w.conflicts > 0) { w.conflicts--; put(e.key, w.store[e.key] ?? {}) } // another session wrote first
    const isSet = e.ifVersion === version(e.key)
    if (isSet) put(e.key, e.value)
    return { value: { isSet, version: version(e.key) } }
  })
  on('store.delete', (_$: any, e: any) => { delete w.store[e.key]; return { value: undefined } })
  on('store.keys', () => ({ value: Object.keys(w.store) }))
  on('prompt.read', () => ({ value: { text: w.box, cursor: w.box.length } }))
  on('prompt.fill', (_$: any, e: any) => {
    w.fills.push({ text: e.text, mode: e.mode })
    if (w.fill === 'refused') return { isFilled: false }
    w.box = (e.mode === 'append' ? w.box : '') + (w.fill === 'other' ? 'x ' : '') + e.text
    return { isFilled: true }
  })
  on('prompt.submit', (_$: any, e: any) => { if (w.refuse) return { drop: 'refused' }; w.sent.push({ text: e.text, origin: e.origin, byPerson: e.isByPerson === true }); return { text: e.text } })
  on('command.run', (_$: any, e: any) => { if (w.refuse) throw new Error('refused'); w.commands.push(e.command); return { text: 'ok' } }) // the real one rejects, it has no `drop`
  on('process.run', async (_$: any, e: any) => {
    const argv: string[] = [...e.argv]
    w.runs.push({ argv, stdin: e.init?.stdin ?? '' })
    const done = (exitCode: number, stdout: string) => ({ value: { exitCode, stdout, stderr: '' } })
    if (argv.includes('menu-section')) return done(0, w.state === null ? 'refused' : JSON.stringify(/"github"/.test(e.init?.stdin ?? '') ? { ok: true } : w.state))
    if (argv.includes('--ensure')) {
      if (w.hold) { w.held(); await w.hold }
      return done(w.ensure.exitCode, w.ensure.stdout)
    }
    return done(0, '')
  })
  on('tool.call', (_$: any, e: any) => ({ result: {}, text: `Command running in background with ID: ${nextTask ?? e.description}` }))
  return w
}

export const startSession = ($: any) => $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
export const agent = (w: World, id: string, more: any = {}) => ({ id, type: 'trickster:builder', description: id, status: 'running', startTime: w.now - 12 * M, ...more })
export const mount = ($: any, surface = 'terminal', bodyColumns = 115) =>
  $.ui.mount({ plugin: 'trickster', component: 'AbovePrompt', surface, props: { hasSurvey: false, bodyColumns } })

/** A background command that started (`command` is its own text); `fails` and `completes` send its task notification */
export async function task($: any, id: string, more: { description?: string; command?: string } = {}) {
  nextTask = id
  try { return await $.tool.call({ tool: 'Bash', command: more.command ?? `npm test -- ${id}`, description: more.description ?? id, run_in_background: true }) } finally { nextTask = null }
}
const notice = ($: any, id: string, status: string) =>
  $.session.append({ message: { type: 'user', content: [{ type: 'text', text: `<task-notification><task-id>${id}</task-id><status>${status}</status></task-notification>` }] }, door: 'prompt' })
export const fails = ($: any, id: string) => notice($, id, 'failed')
export const completes = ($: any, id: string) => notice($, id, 'completed')

/** An agent that starts now: seen by the spawn hook and listed by agent.list from here on */
export async function spawn($: any, w: World, id: string, more: { type?: string; prompt?: string; description?: string } = {}) {
  const type = more.type ?? 'trickster:builder', description = more.description ?? id
  nextAgent = id
  try { await $.agent.spawn({ description, prompt: more.prompt ?? 'Do the job', subagentType: type }) } finally { nextAgent = null }
  w.live = [...w.live, agent(w, id, { type, description, startTime: w.now, model: 'claude-opus-5-5' })]
}
export const listed = (w: World, id: string, more: any) => { w.live = w.live.map(a => (a.id === id ? { ...a, ...more } : a)) }
/** The agent's report (its end), and the list saying the same */
export async function report($: any, w: World, id: string, status = 'completed') {
  const found = w.live.find(a => a.id === id)
  await $.agent.report({ agentId: id, subagentType: found?.type ?? 'trickster:builder', provider: { kind: 'plugin', plugin: 'trickster' }, status, text: 'report' })
  listed(w, id, { status })
}
/** The lines under the button row (and its rule), in a terminal */
export const rowLines = async (ui: any): Promise<any[]> => (await ui.drawn()).children[0].children.filter((node: any) => node && !['buttons', 'rule'].includes(node.props?.key))

const words = (node: any): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node !== 'object') return String(node)
  if (Array.isArray(node)) return node.map(words).join(' ')
  const own = node.type === 'Button' && !node.children?.length ? node.props?.label : node.type === 'Svg' ? node.props?.alt : ''
  return [own, words(node.children)].filter(Boolean).join(' ')
}
/** Every word the drawing shows, in one line */
export const screen = async (ui: any): Promise<string> => words(await ui.drawn()).replace(/\s+/g, ' ')
export const buttons = async (ui: any, label: RegExp) => (await ui.findAll({ type: 'Button' })).filter((b: any) => label.test(b.text))
export async function press(ui: any, label: RegExp) {
  const [found] = await buttons(ui, label)
  if (!found) throw new Error(`no button ${label} on: ${await screen(ui)}`)
  return ui.press({ key: found.key })
}
/** The names of the buttons on the lit ground */
export const lit = async (ui: any): Promise<string[]> => {
  const found: string[] = []
  const walk = (node: any) => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (node.type === 'Box' && node.props?.backgroundColor && node.children?.length === 1 && node.children[0]?.type === 'Button') found.push(words(node).trim())
    walk(node.children)
  }
  walk(await ui.drawn())
  return found
}

/** Every node of one type in the drawing, or below `root` */
export const nodes = (root: any, type: string): any[] => {
  if (Array.isArray(root)) return root.flatMap(node => nodes(node, type))
  if (!root || typeof root !== 'object') return []
  return [...(root.type === type ? [root] : []), ...nodes(root.children, type)]
}
/** #1206: every Button is plain, has a label and holds one card: an Svg, or a Box without border and ground */
export async function everyButtonSmall(ui: any) {
  const all = nodes(await ui.drawn(), 'Button')
  expect(all.length).toBeGreaterThan(0)
  const card = (node: any) => node?.type === 'Svg' || (node?.type === 'Box' && !node.props?.borderStyle && !node.props?.backgroundColor)
  const large = all.filter(({ props, children }) => {
    const held = [children].flat().filter(Boolean)
    return !(props?.plain === true && props.label && held.length === 1 && card(held[0]))
  })
  expect(large.map(node => node.props?.key ?? node.props?.label)).toEqual([])
}
