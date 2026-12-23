import { chip } from './chips.mjs'

// How the section's parts stand on screen (#1197): a line of columns, and the block (a sentence with one or two buttons).

/** The ground of a pressed button or label: only Yes is a primary button */
export const LIT = 'userMessageBackground'

/** The thin line under the button row, in an app only */
export const drawRule = (ui: any) => <ui.Box key="rule" height={0.05} backgroundColor="promptBorderShimmer" />

/** The spaces of the sheets in an app (#1207). Down, 1 is half a line (10 px); across, one digit. A terminal has none */
export const SPACE = { frame: 0.7, labels: 0.5, rows: 0.5, buttons: 0.5 }
const spread = (ui: any, rows: any[], app: boolean) => (app && rows.length ? [<ui.Box key="rows" flexDirection="column" gap={SPACE.rows}>{rows}</ui.Box>] : rows)

/** A button of a desktop that draws pictures (#1206): `plain` and one card, or the app draws its own large button around it */
export function chipButton(ui: any, b: { key: string; label: string; run: () => unknown; words?: boolean; icon?: any; spans?: any; tone?: string; lit?: boolean; height?: number }) {
  const { Button, Svg } = ui
  const { svg, width, height } = chip({ icon: b.icon, words: b.words === false ? '' : b.label, spans: b.spans, tone: b.tone, lit: b.lit, height: b.height })
  return <Button key={b.key} plain label={b.label} onPress={() => b.run()}><Svg source={svg} alt={b.label} width={width} height={height} /></Button>
}

/** An icon where the surface draws one, then words or a button; `end` parts stand at the right edge. `pictures`: every button is one small card */
export function drawLine(ui: any, line: any, press: (what: any) => unknown, pictures = false) {
  const { Box, Text, Button, Svg } = ui
  const words = (p: any) => <Button key={p.key} plain label={p.text} onPress={() => press(p.press)}><Box><Text bold={p.bold} color={p.color} wrap="truncate-end">{p.text}</Text></Box></Button>
  const part = (p: any, i: number) => p.button && pictures ? (
    <Box key={p.key ?? i} flexShrink={0}>{chipButton(ui, { key: p.key, label: p.text, run: () => press(p.press), icon: p.icon, spans: p.spans, tone: p.tone, lit: p.lit, height: 22 })}</Box>
  ) : (
    <Box key={p.key ?? i} flexDirection="row" alignItems={pictures ? 'center' : undefined} flexShrink={p.bold ? 1 : 0} width={p.w} gap={p.svg ? 1 : undefined} backgroundColor={p.lit ? LIT : undefined}>
      {p.svg && <Svg source={p.svg} alt={p.alt} width={14} height={14} />}
      {p.press && pictures ? words(p) : p.press
        ? <Button key={p.key} plain={p.button ? undefined : true} onPress={() => press(p.press)}>
          {p.bold || p.color ? <Text bold={p.bold} color={p.color}>{p.text}</Text> : p.text}
        </Button>
        : <Text bold={p.bold} color={p.color} dimColor={p.dim} wrap="truncate-end">{p.text}</Text>}
    </Box>
  )
  const middle = pictures ? 'center' : undefined
  const left = line.parts.filter((p: any) => !p.end), right = line.parts.filter((p: any) => p.end)
  return (
    <Box key={line.key} flexDirection="row" alignItems={middle} justifyContent="space-between" gap={1} paddingLeft={line.indent}>
      <Box flexDirection="row" alignItems={middle} gap={pictures && line.labels ? SPACE.buttons : 1}>{left.map(part)}</Box>
      {right.length > 0 && <Box flexDirection="row" gap={pictures ? SPACE.buttons : 1}>{right.map(part)}</Box>}
    </Box>
  )
}

/** The sentence in two lines of a terminal: the first as wide as the section, the second beside the buttons */
function twoLines(text: string, room: number) {
  if (text.length <= room) return [text, '']
  const at = text.lastIndexOf(' ', room)
  return at > 0 ? [text.slice(0, at), text.slice(at + 1)] : [text, '']
}

type Block = { title: string; reason?: string; mark?: string; cut?: boolean; tint?: boolean; pictures?: boolean; split?: number; actions: { key: string; label: string; primary?: boolean; run: () => unknown }[] }

/** `title` never gives way, `reason` does (the narrow form leaves a failed start's out before the call); a question's reason wraps.
 * Over two lines: an app tints the ground (`tint`), a terminal `split` cells wide puts the buttons on the second line */
export function drawBlock(ui: any, block: Block, height?: number) {
  const { Box, Text, Button } = ui
  const buttons = block.actions.map(a => block.pictures
    ? chipButton(ui, { key: a.key, label: a.label, run: a.run, tone: a.primary ? 'yes' : undefined })
    : <Button key={a.key} variant={a.primary ? 'primary' : undefined} onPress={() => a.run()}>{a.label}</Button>)
  if (block.split && height === 2) {
    const lead = block.mark ? 2 : 0
    const [first, second] = twoLines(`${block.title} ${block.reason ?? ''}`.trim(), block.split - lead)
    return (
      <Box key="block" flexDirection="column">
        <Box flexDirection="row" gap={1}>
          {block.mark && <Text color="warning">{block.mark}</Text>}
          <Text wrap="truncate-end"><Text bold>{first.slice(0, block.title.length)}</Text>{first.slice(block.title.length)}</Text>
        </Box>
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Box flexShrink={1} paddingLeft={lead}><Text wrap="truncate-end">{second}</Text></Box>
          <Box flexDirection="row" flexShrink={0} gap={1}>{buttons}</Box>
        </Box>
      </Box>
    )
  }
  return (
    <Box key="block" flexDirection="row" alignItems={block.pictures ? 'center' : undefined} justifyContent="space-between" gap={1} minHeight={block.pictures && block.tint && height === 2 ? 2 + SPACE.rows / 2 : height} backgroundColor={block.tint && height ? LIT : undefined} paddingX={block.tint && height ? 1 : undefined}>
      <Box flexDirection="row" flexShrink={1} gap={1}>
        {block.mark && <Box flexShrink={0}><Text color="warning">{block.mark}</Text></Box>}
        <Text wrap={block.cut ? 'truncate-end' : 'wrap'}><Text bold>{block.title}</Text>{block.reason ? ` ${block.reason}` : ''}</Text>
      </Box>
      <Box flexDirection="row" flexShrink={0} gap={block.pictures ? SPACE.buttons : 1}>{buttons}</Box>
    </Box>
  )
}

/** The block takes the two calmest lines; without agents it stands where the button row is, so the height stays. `app`: the full view with the sheets' spaces */
export function withBlock(ui: any, head: any, lines: any[], block: any, fold: any, rule: any, app = false) {
  if (!block) return [head, ...rule, ...spread(ui, lines, app)]
  if (!lines.length) return [drawBlock(ui, { ...block, actions: [...block.actions, fold] })]
  return [head, ...(block.tint ? rule : []), ...spread(ui, [...lines.slice(0, Math.max(0, lines.length - 2)), drawBlock(ui, block, Math.min(2, lines.length))], app)]
}
