import { expect, test } from 'claude-code/testing'
import { NIGHT, STATE, agent, buttons, mount, press, screen, startSession, world } from '../../test/helpers/section-kit'

// #1197 part B (docs/specs/menu-section.md, Spec value 5 and Contract): Dashboard, GitHub, the short titles

test('Dashboard shows that it is starting, then why it did not start, and Try again starts it again', { timeoutMs: 120000 }, async ($: any, on: any) => {
  let release = () => {}, entered = () => {}
  const reached = new Promise<void>(done => { entered = done })
  const w = world(on, { ensure: { exitCode: 1, stdout: 'port 4100 is taken' }, hold: new Promise<void>(done => { release = done }), held: () => entered() })
  await startSession($)
  const ui = await mount($)
  expect(await buttons(ui, /^Dashboard$/)).toHaveLength(1)
  const pressing = press(ui, /^Dashboard$/)
  await reached
  await ui.redraw()
  expect(await screen(ui)).toMatch(/Dashboard starting…/)
  release()
  await pressing
  expect(await screen(ui)).toMatch(/port 4100 is taken/)
  expect(w.runs.some(r => r.argv.includes('--link'))).toBe(false)
  w.hold = null
  w.ensure = { exitCode: 0, stdout: 'http://127.0.0.1:4100' }
  await press(ui, /Try again/)
  const dashboard = w.runs.filter(r => r.argv.includes('dashboard')).map(r => r.argv.join(' ').replace(/\\/g, '/'))
  expect(dashboard.slice(-2)).toEqual(['node /copy/bin/trickster.js dashboard --ensure', 'node /copy/bin/trickster.js dashboard --link'])
  await ui.unmount()
})

test('the state comes from the verified copy through pinned.js, and GitHub asks it to open the project', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  const ui = await mount($)
  await press(ui, /^GitHub$/)
  const asked = w.runs.filter(r => r.argv.includes('menu-section'))
  expect(asked[0].argv.join(' ').replace(/\\/g, '/')).toMatch(/^node .*\/hooks\/pinned\.js menu-section$/)
  expect(asked.map(r => JSON.parse(r.stdin).do)).toContain('state')
  expect(asked.map(r => JSON.parse(r.stdin).do)).toContain('github')
  await ui.unmount()
})

test('without a GitHub repository there is no GitHub button, the others stay', { timeoutMs: 120000 }, async ($: any, on: any) => {
  world(on, { state: { ...STATE, repo: null } })
  await startSession($)
  const ui = await mount($)
  expect(await buttons(ui, /^Dashboard$/)).toHaveLength(1)
  expect(await buttons(ui, /GitHub/)).toHaveLength(0)
  await ui.unmount()
})

test('agentsBand false takes the section away and starts no program any more', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  const ran = w.runs.length
  expect(ran).toBeGreaterThan(0)
  w.config = '{"agentsBand": false}'
  await startSession($)
  const ui = await mount($)
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  expect(w.runs).toHaveLength(ran)
  await ui.unmount()
})

test("a row shows the story's short title instead of the job's words", { timeoutMs: 120000 }, async ($: any, on: any) => {
  world(on, { state: { ...STATE, titles: { '920': 'Menu section' } } })
  await startSession($)
  await $.agent.spawn({ description: 'Write the failing tests', prompt: 'Job card on story #920', subagentType: 'trickster:test-writer' })
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/Menu section/)
  expect(await screen(ui)).not.toMatch(/Write the failing tests/)
  await ui.unmount()
})

test('the phone gets GitHub as a link and no Dashboard button', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  w.live = [agent(w, 'Never stuck')]
  await startSession($)
  const ui = await mount($, 'mobile', 40)
  expect(Boolean(await ui.find({ type: 'Link', text: /github\.com\/o\/r/ }))).toBe(true)
  expect(await buttons(ui, /Dashboard/)).toHaveLength(0)
  await ui.unmount()
})

test('an answer that cannot be read keeps the last one', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  w.state = 'no answer' as any
  await startSession($)
  const ui = await mount($)
  expect(await buttons(ui, /^GitHub$/)).toHaveLength(1)
  await ui.unmount()
})

test('Dashboard runs only a copy that was checked just now, never the remembered one', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  const ui = await mount($)
  w.state = null
  await press(ui, /^Dashboard$/)
  expect(w.runs.some(r => r.argv.includes('dashboard'))).toBe(false)
  expect(await screen(ui)).toMatch(/this project's trickster did not answer/)
  await ui.unmount()
})

test('(#1258) at 80 columns the button row fits its line, also with twelve questions', { timeoutMs: 120000 }, async ($: any, on: any) => {
  world(on, { state: { ...NIGHT, questions: 12 } })
  await startSession($)
  const ui = await mount($, 'terminal', 75)
  const row = (await ui.drawn()).children[0].children[0]
  // cells: a framed button is its label and 4, a plain one its label; a row adds its gaps
  const wide = (node: any): number => {
    if (node === null || node === undefined || typeof node === 'boolean') return 0
    if (typeof node !== 'object') return [...String(node)].length
    if (Array.isArray(node)) return node.reduce((n, one) => n + wide(one), 0)
    if (node.type === 'Button') return String(node.props.label).length + (node.props.plain ? 0 : 4)
    const kids = [node.children].flat(Infinity).filter(one => one !== null && one !== undefined && one !== false)
    return wide(kids) + (node.type === 'Box' ? (node.props.gap ?? 0) * Math.max(0, kids.length - 1) : 0)
  }
  expect(wide(row)).toBeLessThan(72)
  expect(await buttons(ui, /^v$/)).toHaveLength(1)
  await ui.unmount()
})
