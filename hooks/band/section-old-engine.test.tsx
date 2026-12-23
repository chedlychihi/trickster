import { expect, test } from 'claude-code/testing'
import { NIGHT, agent, buttons, mount, screen, startSession, world } from '../../test/helpers/section-kit'

// #1197 (docs/specs/menu-section.md, Spec value 10): below 2.1.354, or with no readable version, buttons are words.
// The terminal and desktop widths of the Layout note stand here too: they are the same words at another size.

for (const version of ['2.1.353', null]) {
  test(`(part B) engine ${version ?? 'unreadable'}: Dashboard, GitHub and the fold are word buttons`, { timeoutMs: 120000 }, async ($: any, on: any) => {
    world(on, { version })
    await startSession($)
    const ui = await mount($, 'desktop')
    for (const label of [/^Questions$/, /^Dashboard$/, /^GitHub$/, /^Less$/]) expect(await buttons(ui, label)).toHaveLength(1)
    expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
    await ui.unmount()
  })

  test(`(part C) engine ${version ?? 'unreadable'}: the night, its status, Recap and End session are word buttons`, { timeoutMs: 120000 }, async ($: any, on: any) => {
    world(on, { version, state: NIGHT })
    await startSession($)
    const ui = await mount($, 'desktop')
    for (const label of [/^End night$/, /^Night status$/, /^Recap$/, /^End session$/]) expect(await buttons(ui, label)).toHaveLength(1)
    await ui.unmount()
  })
}

test('(part C) at 115 columns the night says Night to 12:00; at 75 it says 12:00 and End', { timeoutMs: 120000 }, async ($: any, on: any) => {
  const w = world(on, { state: NIGHT })
  w.live = [agent(w, 'Never stuck')]
  await startSession($)
  const wide = await mount($, 'terminal', 115)
  expect(await screen(wide)).toMatch(/Night to 12:00/)
  expect(await buttons(wide, /^End session$/)).toHaveLength(1)
  await wide.unmount()
  const narrow = await mount($, 'terminal', 75)
  expect(await screen(narrow)).toMatch(/12:00/)
  expect(await screen(narrow)).not.toMatch(/run until|Night to/)
  expect(await buttons(narrow, /^End$/)).toHaveLength(1)
  expect(await buttons(narrow, /^End session$/)).toHaveLength(0)
  await narrow.unmount()
})
