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
