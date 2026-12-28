import { expect, test } from 'claude-code/testing'
import { M, NIGHT, STATE, agent, buttons, completes, listed, mount, nodes, press, report, rowLines, screen, spawn, startSession, task, world } from '../../test/helpers/section-kit'

// #1258 journey section-progress (docs/specs/section-by-kind.md, Test plan): agent, title, progress; the remembered times; Questions; the night

const TITLES = { '1256': 'A finished step starts the next one by itself', '1208': 'Refuse early' }
/** One whole run of a role: started, at work `min` minutes, reported */
const run = async ($: any, w: any, id: string, min: number, type = 'trickster:builder', status = 'completed') => {
  await spawn($, w, id, { type })
  await w.pass(min * M)
  await report($, w, id, status)
}

test('(#1258) two agents and a command are three rows: agent, title with its number, progress; no button in a row', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { state: { ...STATE, titles: TITLES } })
  await startSession($)
  await spawn($, w, 'a1', { type: 'trickster:spec-reviewer', prompt: 'Job card on story #1256' })
  await w.pass(M)
  await spawn($, w, 'a2', { type: 'trickster:ci-fixer', prompt: 'Job card on story #1208' })
  await task($, 'bgmerge01', { description: 'Merge setup asks' })
  await w.pass(2 * M)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/Spec critic A finished step starts the next one by itself #1256 3 min.*Check fixer Refuse early #1208 2 min.*Command Merge setup asks 2 min/)
  expect(await rowLines(ui)).toHaveLength(3)
  expect(await buttons(ui, /Dismiss|^›|^⌄|Ask why/)).toHaveLength(0)
  expect(await screen(ui)).not.toMatch(/Working|background/i)
  await press(ui, /^End session$/)
  expect(await screen(ui)).toMatch(/2 agents and 1 command finish or are stopped\./)
  await ui.unmount()
})

test('(#1258) a role with a remembered time shows its share of it, a role without only the time; over the usual it says usually', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  await run($, w, 'first', 8)
  await task($, 'bgrun0001', { description: 'Run the suite' })
  await w.pass(6 * M)
  await completes($, 'bgrun0001')
  await w.pass(4 * M)
  // a new session: the same store
  await startSession($)
  await spawn($, w, 'second')
  await spawn($, w, 'fresh', { type: 'trickster:researcher' })
  await task($, 'bgrun0002', { description: 'run the  Suite' })
  await w.pass(2 * M)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/second .*?2 of about 8 min/)
  expect(await screen(ui)).toMatch(/run the Suite .*?2 of about 6 min/)
  expect(await screen(ui)).toMatch(/Researcher fresh 2 min/)
  await ui.unmount()
})

test('(#1258) over twice the median and over the longest of three runs the row says usually', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  for (const id of ['t1', 't2', 't3']) await run($, w, id, 10, 'trickster:test-writer')
  await w.pass(4 * M)
  await spawn($, w, 'late', { type: 'trickster:test-writer' })
  await w.pass(15 * M)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/late .*?15 min, usually 10/)
  await w.pass(6 * M)
  await ui.redraw()
  expect(await screen(ui)).toMatch(/late .*?21 min, usually 10/)
  await ui.unmount()
})

test('(#1258) only a run seen to start and reported completed is remembered', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  await run($, w, 'good', 8)
  await run($, w, 'bad', 8, 'trickster:researcher', 'failed')
  await run($, w, 'halted', 8, 'trickster:qa-runner', 'stopped')
  // first seen already ended
  w.live = [...w.live, agent(w, 'seen-ended', { type: 'trickster:retro' })]
  listed(w, 'seen-ended', { status: 'completed' })
  await w.pass(M)
  await report($, w, 'seen-ended')
  // gone from the list without a report
  await spawn($, w, 'lost', { type: 'trickster:docs-checker' })
  await w.pass(8 * M)
  w.live = w.live.filter(a => a.id !== 'lost')
  await w.pass(M)
  // the later part of a resumed agent
  await run($, w, 'resumed', 8, 'trickster:ux-reviewer')
  listed(w, 'resumed', { status: 'running', lastRequest: { at: w.now + M } })
  await w.pass(30 * M)
  await report($, w, 'resumed')
  // a command without a description
  await task($, 'bgnoname1', { description: '', command: 'npm run x' })
  await w.pass(8 * M)
  await completes($, 'bgnoname1')
  await w.pass(4 * M)
  w.store['dismissed/s1'] = ['bad', 'halted']
  w.live = []
  await startSession($)
  for (const [id, type] of [['n1', 'trickster:builder'], ['n2', 'trickster:ux-reviewer'], ['n3', 'trickster:researcher'], ['n4', 'trickster:retro'], ['n5', 'trickster:docs-checker']]) await spawn($, w, id, { type })
  await w.pass(2 * M)
  const ui = await mount($)
  const shown = await screen(ui)
  expect(shown).toMatch(/n1 .*?2 of about 8 min/)
  expect(shown).toMatch(/n2 .*?2 of about 8 min/)
  expect(shown.match(/of about/g)).toHaveLength(2)
  await ui.unmount()
  w.live = []
  await w.pass(4 * M)
  await spawn($, w, 'n6', { type: 'trickster:qa-runner' })
  await task($, 'bgnoname2', { description: '', command: 'npm run x' })
  await w.pass(2 * M)
  const again = await mount($)
  expect(await screen(again)).toMatch(/n6 2 min.*Background command 2 min/)
  await again.unmount()
})

for (const [count, more] of [[1, 1], [2, 1], [3, 0], [5, 0]] as const) {
  test(`(#1258) a row pressed with ${count} rows says how long and which model, and adds ${more} line`, { timeoutMs: 120000 }, async ($: any, on: any) => {
    const w = world(on)
    w.live = Array.from({ length: count }, (_, i) => agent(w, `Job${i}`, { model: 'claude-opus-5-5', startTime: w.now - (12 + count - i) * M }))
    w.live[0].startTime = w.now - 20 * M
    await startSession($)
    const ui = await mount($)
    const before = (await rowLines(ui)).length
    expect(before).toBe(count)
    await press(ui, /Job0/)
    expect(await screen(ui)).toMatch(/Ran 20 min, opus 5\.5/)
    expect(await screen(ui)).not.toMatch(/Model:|Job:/)
    expect((await rowLines(ui)).length).toBe(before + more)
    await ui.unmount()
  })
}

test('(#1258) Questions shows how many are open, none for 0 or unknown, and runs trickster:questions once', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { state: { ...STATE, questions: 2 } })
  await startSession($)
  const ui = await mount($)
  await press(ui, /^Questions 2$/)
  expect(w.commands).toEqual(['trickster:questions'])
  for (const questions of [0, null]) {
    w.state = { ...STATE, questions }
    await startSession($)
    await ui.redraw()
    expect(await buttons(ui, /^Questions$/)).toHaveLength(1)
  }
  await ui.unmount()
})

test('(#1258) a project without stories: Questions has no number and a row no story number', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  await spawn($, w, 'Sort the logs', { prompt: 'Job card on story #920' })
  await w.pass(2 * M)
  const ui = await mount($)
  expect(await buttons(ui, /^Questions$/)).toHaveLength(1)
  expect(await screen(ui)).toMatch(/Builder Sort the logs 2 min/)
  expect(await screen(ui)).not.toMatch(/#920/)
  await ui.unmount()
})

test('(#1258) a night on: X and status stand inside the night block and both still work', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { state: NIGHT, version: '2.1.354' })
  await startSession($)
  const ui = await mount($, 'desktop')
  const block = nodes(await ui.drawn(), 'Box').find(node => (node.key ?? node.props?.key) === 'night')
  expect(nodes(block, 'Button').map(node => node.props.label)).toEqual(['End night', 'Night status'])
  expect(block.props.gap ?? 0).toBe(0)
  expect(nodes(block, 'Svg').map(svg => svg.props.height)).toEqual([26, 26, 26])
  expect(await screen(ui)).toMatch(/Night to 12:00/)
  await press(ui, /^Night status$/)
  expect(w.sent).toHaveLength(1)
  await press(ui, /^End night$/)
  expect(await screen(ui)).toMatch(/End the night run now\?/)
  await ui.unmount()
})

test('(#1258) another session writing first costs one retry; a second time drops that run', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  w.conflicts = 1
  await run($, w, 'kept', 8)
  w.conflicts = 2
  await run($, w, 'dropped', 8, 'trickster:researcher')
  expect(w.conflicts).toBe(0)
  await w.pass(4 * M)
  await spawn($, w, 'n1')
  await spawn($, w, 'n2', { type: 'trickster:researcher' })
  await w.pass(2 * M)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/n1 .*?2 of about 8 min/)
  expect(await screen(ui)).toMatch(/Researcher n2 2 min/)
  await ui.unmount()
})

test('(#1258) in the app a time without a bar starts on the same edge as the others', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { version: '2.1.354' })
  await startSession($)
  await spawn($, w, 'n1')
  await w.pass(2 * M)
  const ui = await mount($, 'desktop')
  // the column that keeps the bar's place: its empty place and the words are one cell apart, as with a bar
  const column = nodes(await ui.drawn(), 'Box').find(box => [box.children].flat().some((child: any) => child?.type === 'Box' && child.props.justifyContent === 'flex-end' && child.props.width))
  expect(column.props.gap).toBe(1)
  await ui.unmount()
})
