import { expect, test } from 'claude-code/testing'
import { NIGHT, agent, buttons, mount, press, screen, startSession, world } from '../../test/helpers/section-kit'

// #1514 (docs/specs/dashboard-clicks-and-lists.md, Spec value 1): a refused press says what to type.
// `refuse`: command.run throws (Recap, Questions), prompt.submit answers `drop` (Night status, Ask why).
/** A night and one failed agent: every one of the four buttons can be pressed */
async function open($: any, on: any) {
  const w = world(on, { state: NIGHT, refuse: true })
  w.live = [agent(w, 'f1', { description: 'Fix story #920' })]
  await startSession($)
  const ui = await mount($)
  // the agent fails while the session looks on: only then is there a row with Ask why
  w.live = w.live.map(a => ({ ...a, status: 'failed' }))
  await w.pass(15000)
  await ui.redraw()
  return { w, ui }
}

for (const [name, presses, words] of [
  ['Recap', [/^Recap$/], 'Recap did not start. Type "/trickster:recap" in the message box.'],
  ['Questions', [/^Questions/], 'Questions did not start. Type "/trickster:questions" in the message box.'],
  ['Night status', [/Status/], 'Night status was not sent. Type "night status" in the message box.'],
  ['Ask why', [/Fix story/, /Ask why/], 'Ask why was not sent. Ask in your own words in the message box.'],
] as const) {
  test(`a refused ${name} says what to type, offers no Try again, and Close removes the line`, { timeoutMs: 120000 }, async ($: any, on: any) => {
    const { ui } = await open($, on)
    for (const button of presses) await press(ui, button)
    expect(await screen(ui)).toContain(words)
    expect(await buttons(ui, /^Try again$/)).toHaveLength(0)
    await press(ui, /^Close$/)
    expect(await screen(ui)).not.toContain(words.slice(0, words.indexOf('.')))
    await ui.unmount()
  })
}

test('at terminal 80, compact, with one agent, a refused Questions and Recap show their shorter words', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { refuse: true, store: { fold: 'compact' } })
  w.live = [agent(w, 'a')]
  await startSession($)
  const ui = await mount($, 'terminal', 75)
  for (const [button, words] of [
    [/^Questions/, 'Questions did not start. Type "/trickster:questions".'],
    [/^Recap$/, 'Recap did not start. Type "/trickster:recap".'],
  ] as const) {
    await press(ui, button)
    expect(await screen(ui)).toContain(words)
    await press(ui, /^Close$/)
  }
  await ui.unmount()
})

test('in a compact view 60 columns wide a refused Ask why shows its shorter words', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { w, ui } = await open($, on)
  await press(ui, /Fix story/)
  await press(ui, /Ask why/)
  await ui.unmount()
  // wider than this the long line always fits beside an agent's row
  w.store.fold = 'compact'
  const narrow = await mount($, 'terminal', 60)
  expect(await screen(narrow)).toContain('Ask why was not sent. Ask in your own words.')
  await narrow.unmount()
})

test('at terminal 80 a refused Night status shows its shorter words', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { state: NIGHT, refuse: true })
  await startSession($)
  const ui = await mount($, 'terminal', 75)
  await press(ui, /Status/)
  expect(await screen(ui)).toContain('Night status was not sent. Type "night status".')
  expect(w.sent).toHaveLength(0)
  await ui.unmount()
})
