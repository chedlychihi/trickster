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
async function many($: any, on: any, scroll: any = () => ({})) {
  let n = 0
  on('ui.scroll', scroll)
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
  const second = await rowsOf(ui)
  await ui.unmount()
  const again = await place($, 12)
  expect(await rowsOf(again)).toBe(second)
  await again.press({ key: 'less' } as never)
  expect(Boolean(await again.find({ type: 'Button', label: 'Details' } as never))).toBe(true)
  await again.press({ key: 'details' } as never)
  expect(await rowsOf(again)).toBe(first)
  await again.unmount()
})

test('scroll events pass through unchanged; absent overflow measurements do not shrink the drawing', async ($, on) => {
  const reports: any[] = []
  await many($, on, (_$: any, e: any) => { reports.push(e); return {} as never })
  const ui = await place($, 12)
  await ui.press({ key: 'details' } as never)
  const before = await sizeOf(ui)
  expect(Boolean(await ui.find({ type: 'Button', label: 'Less' } as never))).toBe(true)
  expect(before <= 12 * 20 - 68).toBe(true)
  expect(await $.ui.scroll({ in: 'band', to: 'end' } as never)).toEqual({})
  expect(await $.ui.scroll({ in: 'band', to: 'end' } as never)).toEqual({})
  expect(reports.length).toBe(2)
  expect(reports.every(e => e.contentRows == null && e.bodyRows == null)).toBe(true)
  expect(await sizeOf(ui)).toBe(before)
  await ui.unmount()
  const other = await place($, 14)
  expect(await sizeOf(other)).toBeGreaterThan(before)
  await other.unmount()
})

const start = ($: any) => $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true } as never)
function reports(on: any, live: () => any[], now: () => number) {
  on('clock.now', () => ({ value: now() }) as never)
  on('clock.every', () => new Promise<never>(() => {}))
  on('agent.list', () => ({ value: live() }) as never)
  on('session.start', (_$: any, e: any) => ({ cwd: e.cwd }) as never)
}
const agent = (id: string, now: number, more: any = {}) => ({ id, type: 'trickster:builder', description: `Job ${id}`, status: 'running', startTime: now - 12 * 60000, ...more })

test('agents ending between pages clamp a vanished page to the last one', async ($, on) => {
  let now = 720000
  let live = Array.from({ length: 7 }, (_, i) => agent(`a${i}`, now))
  reports(on, () => live, () => now)
  await start($)
  const ui = await place($, 12)
  await ui.press({ key: 'details' } as never)
  await ui.press({ key: 'more' } as never)
  live = live.slice(0, 1)
  await start($)
  now += 4 * 60000
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('data-row="a0"')
  expect(await ui.find({ type: 'Button', key: 'more' } as never)).toBeFalsy()
  await ui.unmount()
})

test('the poll reads lastRequest.at; old waits vanish and a new request brings one back with its own time', async ($, on) => {
  let now = 39 * 60 * 60000
  let live = [agent('old', now, { status: 'waiting', startTime: 0, lastRequest: { at: now - 61 * 60000 } }),
    agent('fresh', now, { status: 'waiting', startTime: 0, lastRequest: { at: now - 59 * 60000 } }), agent('busy', now, { startTime: 0 })]
  reports(on, () => live, () => now)
  await start($)
  const ui = await place($, 12)
  await ui.press({ key: 'details' } as never)
  expect(await rowsOf(ui)).toBe('data-row="fresh",data-row="busy"')
  expect((await picture(ui)).props.alt).toMatch(/2 agents/)
  now += 2 * 60000
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('data-row="busy"')
  live = live.map(a => a.id === 'old' ? { ...a, lastRequest: { at: now } } : a)
  await start($)
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('data-row="old",data-row="busy"')
  expect((await picture(ui)).props.source).toMatch(/39 h 02/)
  await ui.unmount()
})

test('wheel ticks arriving before the redraw take their overflow off once', async ($, on) => {
  let id = ''
  on('ui.render', ($: any, e: any, next: any) => { id = e.requestId; return next(e) })
  await many($, on)
  const ui = await place($, 14)
  await ui.press({ key: 'details' } as never)
  const before = await sizeOf(ui)
  const wheel = () => $.ui.scroll({ component: 'AbovePrompt', requestId: id, offset: 0, contentRows: 14, bodyRows: 12 } as never)
  await Promise.all([wheel(), wheel(), wheel()])
  await ui.redraw()
  const off = before - (await sizeOf(ui))
  console.log('OFF', before, off)
  expect(off > 0 && off <= 2 * 20).toBe(true) // 2 rows of 20 px, once
  await ui.unmount()
})
