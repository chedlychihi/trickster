import { expect, test } from 'claude-code/testing'
import { agent, buttons, mount, press, screen, startSession, world } from '../../test/helpers/section-kit'

// #1197 part B (docs/specs/menu-section.md, Spec value 4): full or compact, remembered

test('Less makes the section compact and stores the choice; More makes it full again', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on)
  w.live = [agent(w, 'Ship and merge', { status: 'failed' })]
  await startSession($)
  const ui = await mount($)
  await press(ui, /^Less$/)
  expect(w.store.fold).toBe('compact')
  expect(await screen(ui)).toMatch(/Builder Ship and merge (✗ )?failed/)
  await press(ui, /^More$/)
  expect(w.store.fold).toBe('full')
  expect(await screen(ui)).not.toMatch(/Builder Ship and merge (✗ )?failed/)
  await ui.unmount()
})

test('a new session starts compact when the stored choice says so', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { store: { fold: 'compact' } })
  w.live = [agent(w, 'Ship and merge', { status: 'failed' })]
  await startSession($)
  const ui = await mount($)
  expect(await buttons(ui, /^More$/)).toHaveLength(1)
  expect(await screen(ui)).toMatch(/Builder Ship and merge (✗ )?failed/)
  await ui.unmount()
})
