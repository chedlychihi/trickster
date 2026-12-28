import { expect, test } from 'claude-code/testing'

// #937: what only the module can show (the facts and drawings are tested in test/unit/agents-band.test.js, test/unit/agents-band-rules.test.js)
async function running($: any, on: any, more: any = {}) {
  on('agent.spawn', () => ({ agentId: 'abc', model: 'claude-opus-5-5' }) as never)
  on('clock.now', () => ({ value: 720000 }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  await $.agent.spawn({ description: 'Build the band', prompt: 'Job card on story #920', subagentType: 'trickster:builder', ...more } as never)
}
const mount = ($: any, surface: 'desktop' | 'terminal') => $.ui.mount({ plugin: 'trickster', component: 'AbovePrompt', surface, props: { hasSurvey: false, bodyColumns: 80 } } as never)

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

// #955, #1197: the pages of the rows and the room of the section
async function many($: any, on: any, scroll: any = () => ({})) {
  let n = 0
  on('ui.scroll', scroll)
  on('agent.spawn', () => ({ agentId: `a${n++}`, model: 'claude-opus-5-5' }) as never)
  on('clock.now', () => ({ value: 720000 }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  for (let i = 0; i < 7; i++) await $.agent.spawn({ description: `Job number ${i}`, prompt: `story #92${i}`, subagentType: 'trickster:builder' } as never)
}
const place = ($: any, maxRows: number) => $.ui.mount({ plugin: 'trickster', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, bodyColumns: 80, maxRows } } as never)
const buttonsOf = async (ui: any) => (await ui.findAll({ type: 'Button' })) as any[]
const rowsOf = async (ui: any) => (await buttonsOf(ui)).map(b => b.key).filter((k: string) => k.startsWith('title:')).join()
const has = async (ui: any, key: string) => (await buttonsOf(ui)).some(b => b.key === key)

test('the paging button turns the page, Back returns, and the page holds over a new drawing', async ($, on) => {
  await many($, on)
  const ui = await place($, 12)
  const first = await rowsOf(ui)
  await ui.press({ key: 'more' } as never)
  const second = await rowsOf(ui)
  expect(second === first).toBe(false)
  await ui.unmount()
  const again = await place($, 12)
  expect(await rowsOf(again)).toBe(second)
  await again.press({ key: 'back' } as never)
  expect(await rowsOf(again)).toBe(first)
  await again.unmount()
})

test('scroll events pass through unchanged; absent overflow measurements do not take rows away', async ($, on) => {
  const reports: any[] = []
  await many($, on, (_$: any, e: any) => { reports.push(e); return {} as never })
  const ui = await place($, 12)
  const before = await rowsOf(ui)
  expect(await $.ui.scroll({ in: 'band', to: 'end' } as never)).toEqual({})
  expect(await $.ui.scroll({ in: 'band', to: 'end' } as never)).toEqual({})
  expect(reports.length).toBe(2)
  expect(reports.every(e => e.contentRows == null && e.bodyRows == null)).toBe(true)
  expect(await rowsOf(ui)).toBe(before)
  await ui.unmount()
  const low = await place($, 6)
  expect((await rowsOf(low)).split(',')).toHaveLength(2)
  await low.unmount()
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
  await ui.press({ key: 'more' } as never)
  live = live.slice(0, 1)
  await start($)
  now += 4 * 60000
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('title:a0')
  expect(await has(ui, 'back')).toBe(false)
  await ui.unmount()
})

test('the poll reads lastRequest.at; old waits vanish and a new request brings one back with its own time', async ($, on) => {
  let now = 39 * 60 * 60000
  let live = [agent('old', now, { status: 'waiting', startTime: 0, lastRequest: { at: now - 61 * 60000 } }),
    agent('fresh', now, { status: 'waiting', startTime: 0, lastRequest: { at: now - 59 * 60000 } }), agent('busy', now, { startTime: 0 })]
  reports(on, () => live, () => now)
  await start($)
  const ui = await place($, 12)
  expect(await rowsOf(ui)).toBe('title:fresh,title:busy')
  now += 2 * 60000
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('title:busy')
  live = live.map(a => a.id === 'old' ? { ...a, lastRequest: { at: now } } : a)
  await start($)
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('title:old,title:busy')
  expect(Boolean(await ui.find({ type: 'Text', text: /39 h 02/ }))).toBe(true)
  await ui.unmount()
})

test('a stopped or dismissed agent that works again is one row, not two and not none', async ($, on) => {
  let live = [agent('s', 720000, { status: 'stopped' }), agent('f', 720000, { status: 'failed' })]
  const kept: Record<string, unknown> = {}
  reports(on, () => live, () => 720000)
  on('session.id', () => ({ value: 's1' }) as never)
  on('store.get', (_$: any, e: any) => ({ value: kept[e.key], ...(e.isVersioned ? { version: e.key in kept ? 1 : 0 } : {}) }) as never)
  on('store.set', (_$: any, e: any) => { kept[e.key] = e.value; return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: 1 } } as never })
  on('store.keys', () => ({ value: Object.keys(kept) }) as never)
  on('prompt.submit', (_$: any, e: any) => ({ text: e.text }) as never)
  await start($)
  const ui = await place($, 12)
  // #1258: Dismiss stands in the opened line, not in the row
  await ui.press({ key: 'title:f' } as never)
  await ui.press({ key: 'dismiss:f' } as never)
  await $.prompt.submit({ text: 'go on', origin: { kind: 'composer' }, wait: false } as never)
  await ui.redraw()
  expect(await rowsOf(ui)).toBe('')
  live = live.map(a => ({ ...a, status: 'running' }))
  await start($)
  await ui.redraw()
  expect((await rowsOf(ui)).split(',').sort().join()).toBe('title:f,title:s')
  expect(kept['dismissed/s1']).toEqual([])
  await ui.unmount()
})

test('wheel ticks arriving before the redraw take their overflow off once', async ($, on) => {
  let id = ''
  on('ui.render', ($: any, e: any, next: any) => { id = e.requestId; return next(e) })
  await many($, on)
  const ui = await place($, 8)
  expect((await rowsOf(ui)).split(',')).toHaveLength(4)
  const wheel = () => $.ui.scroll({ component: 'AbovePrompt', requestId: id, offset: 0, contentRows: 14, bodyRows: 12 } as never)
  await Promise.all([wheel(), wheel(), wheel()])
  await ui.redraw()
  expect((await rowsOf(ui)).split(',')).toHaveLength(2) // 2 rows of the place, once
  await ui.unmount()
})
