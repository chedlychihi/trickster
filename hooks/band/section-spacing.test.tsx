import { expect, test } from 'claude-code/testing'
import { agent, mount, nodes, press, startSession, world } from '../../test/helpers/section-kit'

// #1207 (docs/specs/section-spacing.md): the spaces of the sheets, in an app only. A number down is half lines (10 px each), across it is digits.
const PX = 10
const keyed = (root: any, key: string) => nodes(root, 'Box').find(node => (node.key ?? node.props?.key) === key)
const open = async ($: any, on: any, surface: string, store = {}) => {
  const w = world(on, { version: '2.1.354', store })
  w.live = [agent(w, 'Docs'), agent(w, 'Ship', { status: 'failed' }), agent(w, 'Guard', { status: 'waiting' })]
  await startSession($)
  return mount($, surface)
}

test('(#1207) full view in the app: 7 px in the frame and around the thin line, rows apart, buttons 4 px apart', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const ui = await open($, on, 'desktop')
  const band = keyed(await ui.drawn(), 'band'), rows = keyed(band, 'rows')
  expect([band.props.paddingY * PX, band.props.gap * PX]).toEqual([7, 7])
  expect(rows.children.length).toBe(3)
  expect(rows.props.gap * PX).toBe(5)
  for (const side of nodes(keyed(band, 'buttons'), 'Box').slice(1, 3)) expect(side.props.gap).toBe(0.5)
  const rule = keyed(band, 'rule')
  expect([rule.props.height, rule.props.backgroundColor]).toEqual([0.05, 'promptBorderShimmer'])
  expect(keyed(band, 'night')?.props.paddingX ?? 1).toBe(1)
  // icon, words and button of a line share one middle
  for (const line of [keyed(band, 'night'), keyed(band, 'buttons'), rows.children[0]].filter(Boolean)) expect(line.props.alignItems).toBe('center')
  // a question over two rows is as tall as the two rows with their space
  await press(ui, /^End session$/)
  const asked = await ui.drawn()
  expect(keyed(asked, 'rows').children.length).toBe(2)
  expect(keyed(asked, 'block').props.minHeight).toBe(2.25)
  await ui.unmount()
})

test('(#1207) compact view in the app: the labels stand 5 px below the buttons and 4 px apart', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const ui = await open($, on, 'desktop', { fold: 'compact' })
  const band = keyed(await ui.drawn(), 'band')
  expect(band.props.gap * PX).toBe(5)
  expect(band.props.paddingY).toBe(undefined)
  expect(nodes(keyed(band, 'labels'), 'Box')[1].props.gap).toBe(0.5)
  await ui.unmount()
})

test('(#1207) a terminal keeps its lines: no space between them, one cell between buttons', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const ui = await open($, on, 'terminal')
  const band = keyed(await ui.drawn(), 'band')
  expect([band.props.gap, band.props.paddingY]).toEqual([undefined, undefined])
  expect(keyed(band, 'rows')).toBe(undefined)
  expect(nodes(keyed(band, 'buttons'), 'Box')[1].props.gap).toBe(1)
  expect(keyed(band, 'buttons').props.alignItems).toBe(undefined)
  await ui.unmount()
})
