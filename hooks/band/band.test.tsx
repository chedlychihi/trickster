import { expect, test } from 'claude-code/testing'

// #937: what only the module can show (the facts and drawings are tested in test/journeys/agents-band.test.js, test/unit/agents-band-rules.test.js)
async function running($: any, on: any, more: any = {}) {
  on('agent.spawn', () => ({ agentId: 'abc', model: 'claude-opus-5-5' }) as never)
  on('clock.now', () => ({ value: 720000 }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  await $.agent.spawn({ description: 'Build the band', prompt: 'Job card on story #920', subagentType: 'trickster:builder', ...more } as never)
}
const mount = ($: any, surface: 'desktop' | 'terminal') => $.ui.mount({ plugin: 'trickster', component: 'AbovePrompt', surface, props: { hasSurvey: false, bodyColumns: 80 } } as never)

test('Details opens the rows and Less closes them; the choice holds for the session', async ($, on) => {
  await running($, on)
  const first = await mount($, 'desktop')
  expect(Boolean(await first.find({ type: 'Button', label: 'Details' } as never))).toBe(true)
  await first.press({ key: 'details' } as never)
  // #954: beside the tall picture the button kept the chat from scrolling: it stands under it, and the picture's size is known before it loads
  const picture = (await first.find({ type: 'Svg' } as never)) as any
  expect(picture.props.width > 0 && picture.props.height > 50).toBe(true)
  expect(Boolean(await first.find({ type: 'Box', key: 'band', props: { flexDirection: 'column' } } as never))).toBe(true)
  expect(Boolean(await first.find({ type: 'Button', label: 'Less' } as never))).toBe(true)
  await first.unmount()
  const again = await mount($, 'desktop')
  expect(Boolean(await again.find({ type: 'Button', label: 'Less' } as never))).toBe(true)
  await again.unmount()
})

test('the terminal gets a plain bar: the marks and the words as text, no button, no picture', async ($, on) => {
  await running($, on)
  const ui = await mount($, 'terminal')
  expect((await ui.find({ type: 'Text', text: /Builder/ }))?.text).toMatch(/Builder.*#920.*Build the band/)
  expect(await ui.find({ type: 'Svg' } as never)).toBeFalsy()
  expect(await ui.find({ type: 'Button' } as never)).toBeFalsy()
  await ui.unmount()
})

test("another plugin's line in the same place stays, below the band", async ($, on) => {
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>ponytail</Text>
  })
  await running($, on)
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await mount($, surface)
    expect((await ui.find({ type: 'Text', text: /ponytail/ }))?.text).toBe('ponytail')
    await ui.unmount()
  }
})

test('an error inside draws nothing and stops no agent', async ($, on) => {
  let broken = false
  on('agent.spawn', () => ({ agentId: 'abc', model: 'claude-opus-5-5' }) as never)
  on('clock.now', () => { if (broken) throw new Error('boom'); return { value: 720000 } as never })
  on('ui.status', () => ({ value: undefined }) as never)
  const ran = await $.agent.spawn({ description: 'Build the band', prompt: 'story #920', subagentType: 'trickster:builder' } as never)
  expect((ran as any).agentId).toBe('abc')
  broken = true
  const ui = await mount($, 'desktop')
  expect(await ui.find({ type: 'Svg' } as never)).toBeFalsy()
  await ui.unmount()
})

// #955 (docs/specs/agents-band-details-always-fits-its-plac.md): pages and the room of the open band
async function many($: any, on: any) {
  let n = 0
  on('ui.scroll', () => ({}) as never) // the kit's end of the chain; the module's own hook reads contentRows and bodyRows from the event
  on('agent.spawn', () => ({ agentId: `a${n++}`, model: 'claude-opus-5-5' }) as never)
  on('clock.now', () => ({ value: 720000 }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  for (let i = 0; i < 7; i++) await $.agent.spawn({ description: `Job number ${i}`, prompt: `story #92${i}`, subagentType: 'trickster:builder' } as never)
}
const place = ($: any, maxRows: number) => $.ui.mount({ plugin: 'trickster', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, bodyColumns: 80, maxRows } } as never)
const picture = async (ui: any) => (await ui.find({ type: 'Svg' } as never)) as any
const sizeOf = async (ui: any) => (await picture(ui)).props.height as number
const rowsOf = async (ui: any) => ((await picture(ui)).props.source.match(/data-row="[^"]+"/g) ?? []).join()

test('+N more turns the page and comes round to the first, Less goes back to the first page', async ($, on) => {
  await many($, on)
  const ui = await place($, 12)
  await ui.press({ key: 'details' } as never)
  const first = await rowsOf(ui)
  expect(Boolean(await ui.find({ type: 'Button', key: 'more' } as never))).toBe(true)
  await ui.press({ key: 'more' } as never)
  expect(await rowsOf(ui)).not.toBe(first)
  let turns = 1
  while (turns < 8 && (await rowsOf(ui)) !== first) { await ui.press({ key: 'more' } as never); turns++ }
  expect(await rowsOf(ui)).toBe(first)
  await ui.press({ key: 'more' } as never)
  await ui.press({ key: 'details' } as never)
  expect(Boolean(await ui.find({ type: 'Button', label: 'Less' } as never))).toBe(true)
  expect(await rowsOf(ui)).toBe(first)
  await ui.unmount()
})

test('a report of a tree taller than its window makes the next drawing lower, a second one lower still, another maxRows starts again', async ($, on) => {
  await many($, on)
  const ui = await place($, 12)
  await ui.press({ key: 'details' } as never)
  const before = await sizeOf(ui)
  expect(before <= 12 * 20 - 68).toBe(true)
  await $.ui.scroll({ in: 'band', to: 'end' } as never)
  const once = await sizeOf(ui)
  expect(once).toBeLessThan(before)
  await $.ui.scroll({ in: 'band', to: 'end' } as never)
  expect(await sizeOf(ui)).toBeLessThan(once)
  await ui.unmount()
  const other = await place($, 14)
  expect(await sizeOf(other)).toBeGreaterThan(before)
  await other.unmount()
})

test('an agent that ends between two pages breaks nothing: the page still shows rows', async ($, on) => {
  await many($, on)
  const ui = await place($, 12)
  await ui.press({ key: 'details' } as never)
  await ui.press({ key: 'more' } as never)
  on('clock.now', () => ({ value: 720000 + 90 * 60000 }) as never)
  await ui.redraw()
  expect((await rowsOf(ui)).length).toBeGreaterThan(0)
  await ui.unmount()
})
