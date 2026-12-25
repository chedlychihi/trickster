import { expect, test } from 'claude-code/testing'
import { M, NIGHT, agent, buttons, everyButtonSmall, lit, mount, nodes, press, screen, startSession, world } from '../../test/helpers/section-kit'

// #1206 (docs/specs/section-small-buttons.md): on a desktop that draws pictures every button is one small card.
// Needs a `claude plugin test` of 2.1.354 or later: an older kit draws nothing for a button that holds a picture.
const LIT = '#45464d', VIOLET = '#b3a6ff', PRIMARY = '#6d5aa2'
const open = async ($: any, on: any, more: any = {}) => {
  const w = world(on, { version: '2.1.354', ...more })
  await startSession($)
  return { w, ui: await mount($, 'desktop') }
}
/** The one Svg of the button that says `label`, as { height, source } */
async function chip(ui: any, label: RegExp) {
  const [button] = await buttons(ui, label)
  expect(Boolean(button)).toBe(true)
  const node = nodes(await ui.drawn(), 'Button').find(one => one.props.key === button.key)
  const [svg] = nodes(node, 'Svg')
  return { height: svg?.props.height, source: String(svg?.props.source) }
}
/** The button row's chips: label, height and drawing */
async function row(ui: any) {
  const box = nodes(await ui.drawn(), 'Box').find(node => node.props?.key === 'buttons')
  return nodes(box, 'Button').map(node => {
    const svg = nodes(node, 'Svg')[0]
    return { label: node.props.label, height: svg?.props.height, source: svg?.props.source }
  })
}
const chipsDrawn = async (ui: any) => nodes(await ui.drawn(), 'Button').flatMap(node => nodes(node, 'Svg')).filter(svg => [22, 26].includes(svg.props.height))

test('(#1206) the button row is small chips, violet at night, and no chip on a phone or in VS Code', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { w, ui } = await open($, on)
  await everyButtonSmall(ui)
  const quiet = await row(ui)
  expect(quiet.map(c => c.label)).toEqual(['Start night', 'Questions', 'Recap', 'Dashboard', 'GitHub', 'End session', 'Less'])
  expect(quiet.map(c => c.height)).toEqual([26, 26, 26, 26, 26, 26, 26])
  w.state = NIGHT
  await startSession($)
  await ui.redraw()
  await everyButtonSmall(ui)
  for (const label of [/^End night$/, /^Night status$/]) {
    const night = await chip(ui, label)
    expect(night.height).toBe(26)
    expect(night.source).toContain(VIOLET)
  }
  expect((await chip(ui, /^Recap$/)).source).not.toContain(VIOLET)
  await ui.unmount()
  for (const surface of ['mobile', 'vscode']) {
    const other = await mount($, surface)
    expect(await chipsDrawn(other)).toHaveLength(0)
    await other.unmount()
  }
})

test('(#1206) End session pressed lights its own chip, Yes and No are chips, No puts the row back', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { w, ui } = await open($, on)
  // with agents at work the question stands under the button row, not in its place
  w.live = [agent(w, 'Docs')]
  await startSession($)
  await ui.redraw()
  await everyButtonSmall(ui)
  const before = await row(ui)
  await press(ui, /^End session$/)
  await everyButtonSmall(ui)
  const asked = await chip(ui, /^End session$/)
  expect(asked.source).toContain(LIT)
  expect(asked.source).not.toBe(before.find(c => c.label === 'End session')!.source)
  expect(await lit(ui)).toEqual([])
  const yes = await chip(ui, /^Yes/), no = await chip(ui, /^No$/)
  expect([yes.height, no.height]).toEqual([26, 26])
  expect(yes.source).toContain(PRIMARY)
  await press(ui, /^No$/)
  await everyButtonSmall(ui)
  expect(await row(ui)).toEqual(before)
  await ui.unmount()
})

test('(#1206) a failed agent has no button in its row; its title opens small Ask why and Dismiss, Dismiss takes the row away', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { w, ui } = await open($, on)
  w.live = [agent(w, 'Never stuck', { status: 'failed' })]
  await startSession($)
  await ui.redraw()
  await everyButtonSmall(ui)
  expect(await buttons(ui, /^Dismiss$/)).toHaveLength(0)
  await press(ui, /Never stuck/)
  expect((await chip(ui, /^Dismiss$/)).height).toBe(22)
  await everyButtonSmall(ui)
  expect((await chip(ui, /^Ask why$/)).height).toBe(22)
  await press(ui, /^Dismiss$/)
  await everyButtonSmall(ui)
  expect(await screen(ui)).not.toMatch(/Never stuck/)
  await ui.unmount()
})

test('(#1206) grouped failures, Dismiss all and the paging chips are small on both pages', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { w, ui } = await open($, on)
  w.live = [...['f1', 'f2', 'f3'].map(id => agent(w, id, { status: 'failed' })), ...Array.from({ length: 6 }, (_, i) => agent(w, `Job${i}`, { startTime: w.now - (20 - i) * M }))]
  await startSession($)
  await ui.redraw()
  await everyButtonSmall(ui)
  await press(ui, /f\d, f\d, f\d/)
  await everyButtonSmall(ui)
  expect((await chip(ui, /^Dismiss all$/)).height).toBe(22)
  expect((await chip(ui, /more.*›/)).height).toBe(22)
  await press(ui, /more.*›/)
  await everyButtonSmall(ui)
  expect((await chip(ui, /Back/)).height).toBe(22)
  await ui.unmount()
})

test('(#1206) compact: a pressed label is lit, and a failed Dashboard start has Try again and Close as chips', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { w, ui } = await open($, on, { store: { fold: 'compact' }, ensure: { exitCode: 1, stdout: 'port 4100 is taken' } })
  w.live = [agent(w, 'Ship', { status: 'failed' }), agent(w, 'Docs')]
  await startSession($)
  await ui.redraw()
  await everyButtonSmall(ui)
  expect((await chip(ui, /Ship failed/)).source).not.toContain(LIT)
  await press(ui, /Ship failed/)
  await everyButtonSmall(ui)
  expect((await chip(ui, /Ship failed/)).source).toContain(LIT)
  expect((await chip(ui, /Docs/)).source).not.toContain(LIT)
  await press(ui, /^Dashboard$/)
  await everyButtonSmall(ui)
  expect([(await chip(ui, /^Try again$/)).height, (await chip(ui, /^Close$/)).height]).toEqual([26, 26])
  await press(ui, /^Close$/)
  await everyButtonSmall(ui)
  expect(await screen(ui)).not.toMatch(/port 4100 is taken/)
  await ui.unmount()
})

test('(#1206) engine 2.1.353 draws no chip', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const { ui } = await open($, on, { version: '2.1.353', state: NIGHT })
  expect(await chipsDrawn(ui)).toHaveLength(0)
  await ui.unmount()
})
