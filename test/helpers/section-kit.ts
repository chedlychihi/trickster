// The engine beneath the section's journeys (#1197, docs/specs/menu-section.md): clock, agents, store, message box,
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
  hold: null | Promise<void>
  held: () => void
  runs: { argv: string[]; stdin: string }[]
  sent: { text: string; origin: any; byPerson: boolean }[]
  fills: { text: string; mode?: string }[]
  commands: string[]
}

export const STATE = { dir: '/copy', night: null, nightSince: null, autoMerge: true, repo: 'o/r', titles: {} }
export const NIGHT = { ...STATE, night: '12:00', nightSince: '2026-12-22T22:00:00.000Z' }

export function world(on: any, more: Partial<World> = {}): World {
  const clock = mock.clock(on, { now: 3600 * M })
  const w = {
    pass: (ms: number) => clock.advance(ms), live: [], config: '{}', state: STATE, version: '2.1.353', store: {}, box: '', fill: 'ok',
    ensure: { exitCode: 0, stdout: 'http://127.0.0.1:1' }, refuse: false, hold: null, held: () => {}, runs: [], sent: [], fills: [], commands: [], ...more,
  } as World
  Object.defineProperty(w, 'now', { get: () => clock.now() })
  on('agent.list', () => ({ value: w.live }))
  on('agent.spawn', (_$: any, e: any) => ({ agentId: e.description, model: 'claude-opus-5-5' }))
  on('session.start', (_$: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 's1' }))
  on('session.version', () => { if (w.version === null) throw new Error('no version'); return { value: { version: w.version } } })
  on('fs.read', () => ({ value: w.config }))
  on('ui.status', () => ({ value: undefined }))
  on('store.get', (_$: any, e: any) => ({ value: w.store[e.key] }))
  on('store.set', (_$: any, e: any) => { w.store[e.key] = e.value; return { value: undefined } })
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
  on('command.run', (_$: any, e: any) => { w.commands.push(e.command); return { text: 'ok' } })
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
  on('tool.call', (_$: any, e: any) => ({ result: {}, text: `Command running in background with ID: ${e.description}` }))
  return w
}

export const startSession = ($: any) => $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
export const agent = (w: World, id: string, more: any = {}) => ({ id, type: 'trickster:builder', description: id, status: 'running', startTime: w.now - 12 * M, ...more })
export const mount = ($: any, surface = 'terminal', bodyColumns = 115) =>
  $.ui.mount({ plugin: 'trickster', component: 'AbovePrompt', surface, props: { hasSurvey: false, bodyColumns } })

/** A background command that started; `fails` sends its task notification */
export const task = ($: any, id: string) => $.tool.call({ tool: 'Bash', command: 'npm test', description: id, run_in_background: true })
export const fails = ($: any, id: string) =>
  $.session.append({ message: { type: 'user', content: [{ type: 'text', text: `<task-notification><task-id>${id}</task-id><status>failed</status></task-notification>` }] }, door: 'prompt' })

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
