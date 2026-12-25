import { expect, test } from 'claude-code/testing'
import { M, agent, buttons, fails, mount, press, screen, startSession, task, world } from '../../test/helpers/section-kit'

// #1197 part A (docs/specs/menu-section.md, Spec values 1-3): the agent rows

test('a failed background task stays in its row after 3 minutes, until Dismiss takes it away', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  await startSession($)
  await task($, 'bgsuite1')
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/bgsuite1/)
  await fails($, 'bgsuite1')
  await w.pass(4 * M)
  await ui.redraw()
  expect(await screen(ui)).toMatch(/Command bgsuite1 .*Failed \d\d:\d\d/)
  expect(await buttons(ui, /Dismiss/)).toHaveLength(0)
  await press(ui, /bgsuite1/)
  await press(ui, /Dismiss/)
  expect(await screen(ui)).not.toMatch(/bgsuite1/)
  await ui.unmount()
})

test('a row dismissed before a reload stays away, the other failed one stays', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { store: { 'dismissed/s1': ['bgdocs11'] } })
  await startSession($)
  await task($, 'bgsuite1')
  await task($, 'bgdocs11')
  await fails($, 'bgsuite1')
  await fails($, 'bgdocs11')
  await w.pass(4 * M)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/bgsuite1 .*Failed/)
  expect(await screen(ui)).not.toMatch(/bgdocs11/)
  await ui.unmount()
})

test('a running and a waiting agent stand as rows without Details; a pressed row shows its model', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  w.live = [agent(w, 'Never stuck', { model: 'claude-opus-5-5' }), agent(w, 'Small findings', { status: 'waiting' })]
  await startSession($)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/Small findings .*Standing by.*Never stuck .*12 min/)
  expect(await screen(ui)).not.toMatch(/Working/)
  expect(await buttons(ui, /Details/)).toHaveLength(0)
  expect(await screen(ui)).not.toMatch(/opus 5\.5/)
  await press(ui, /Never stuck/)
  expect(await screen(ui)).toMatch(/Ran 12 min, opus 5\.5/)
  await ui.unmount()
})

test('a stopped agent stays past 3 minutes and leaves at the next message of the user, not at a notification', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  w.live = [agent(w, 'Menu section', { status: 'stopped' })]
  await startSession($)
  await w.pass(4 * M)
  const ui = await mount($)
  expect(await screen(ui)).toMatch(/Menu section/)
  await $.prompt.submit({ text: 'done', origin: { kind: 'task-notification' }, wait: false })
  await ui.redraw()
  expect(await screen(ui)).toMatch(/Menu section/)
  await $.prompt.submit({ text: 'go on', origin: { kind: 'composer' }, wait: false })
  await ui.redraw()
  expect(await screen(ui)).not.toMatch(/Menu section/)
  await ui.unmount()
})

test('seven agents show four rows and a button that names the three behind it', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  w.live = Array.from({ length: 7 }, (_, i) => agent(w, `Job${i}`, { startTime: w.now - (20 - i) * M }))
  await startSession($)
  const ui = await mount($)
  expect((await screen(ui)).match(/Job\d/g)).toHaveLength(4)
  await press(ui, /3 more.*working/)
  expect(await screen(ui)).toMatch(/Job6/)
  expect(await screen(ui)).not.toMatch(/Job0/)
  expect(await buttons(ui, /Back/)).toHaveLength(1)
  await ui.unmount()
})
