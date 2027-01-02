import { expect, test } from 'claude-code/testing'
import { NIGHT, agent, buttons, mount, press, screen, startSession, world } from '../../test/helpers/section-kit'

// #1197 (docs/specs/menu-section.md): the short words of a narrow place
// Spec value 2: a press never changes the height. The size a line needs, in letters: words, a gap, each button with its frame
for (const [surface, columns, room] of [['terminal', 75, 71], ['desktop', 65, 81]] as const) for (const live of [[], ['a']]) for (const compact of [false, true]) {
  test(`${surface} ${columns}, ${live.length} agents${compact ? ', compact' : ''}: every question and message stays on one line`, { timeoutMs: 120000 }, async ($: any, on: any) => {
    const w = world(on, { store: compact ? { fold: 'compact' } : {}, refuse: true })
    w.live = live.map(id => agent(w, id))
    await startSession($)
    const ui = await mount($, surface, columns)
    const fits = async (words: RegExp) => {
      const block = (await ui.drawn()).children[0].children.find((node: any) => node.props?.key === 'block')
      const text = JSON.stringify(block)
      expect(await screen(ui)).toMatch(words)
      const shown = [...text.matchAll(/"(?:children|label)":(?:\["([^"\\]*(?:\\.[^"\\]*)*)"\]|"([^"\\]*(?:\\.[^"\\]*)*)")/g)].map(hit => (hit[1] ?? hit[2]).replace(/\\"/g, '"'))
      const count = (await buttons(ui, /^(Yes|No$|Close$|Try again$|Start$)/)).length
      expect([shown.join(' '), shown.join(' ').length + count * 4 <= room + (compact && surface === 'terminal' ? 4 : 0)]).toEqual([shown.join(' '), true])
    }
    await press(ui, /^Start night$/)
    await fits(/Night to 12:00\? Merges risky work unasked\./)
    w.box = 'my draft'
    await press(ui, /^(Yes|Start$)/)
    await fits(/Send or clear your text first\./)
    await press(ui, /^Close$/)
    w.box = ''
    await press(ui, /^End( session)?$/)
    await press(ui, /^Yes/)
    await fits(/[Nn]ot sent\. Or type "end the session"/)
    await press(ui, /^Close$/)
    w.state = NIGHT
    await startSession($)
    await ui.redraw()
    await press(ui, /^End( session)?$/)
    await press(ui, /^Yes/)
    await fits(surface === 'terminal' ? /Esc, then Enter (ends session and night|to end the session and the night run)\./ : /Press Enter to end the session and the night run\./)
    await press(ui, /^Close$/)
    await press(ui, /^Questions/) // the longest line of a refused press (#1514)
    await fits(/Questions did not start\./)
    await ui.unmount()
  })
}
