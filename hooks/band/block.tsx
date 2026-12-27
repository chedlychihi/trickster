import { chip } from './chips.mjs'

// How the section's parts stand on screen (#1197): a line of columns, and the block (a sentence with one or two buttons).

/** The ground of a pressed button or label: only Yes is a primary button */
export const LIT = 'userMessageBackground'

/** The thin line under the button row; a terminal (`cells` wide) draws it with letters (#1258, value 8) */
export const drawRule = (ui: any, cells?: number) => cells
  ? <ui.Box key="rule"><ui.Text dimColor>{'─'.repeat(cells)}</ui.Text></ui.Box>
  : <ui.Box key="rule" height={0.05} backgroundColor="promptBorderShimmer" />

/** The spaces of the sheets in an app (#1207). Down, 1 is half a line (10 px); across, one digit. A terminal has none */
export const SPACE = { frame: 0.7, labels: 0.5, rows: 0.5, buttons: 0.5 }
const spread = (ui: any, rows: any[], app: boolean) => (app && rows.length ? [<ui.Box key="rows" flexDirection="column" gap={SPACE.rows}>{rows}</ui.Box>] : rows)

/** A button of a desktop that draws pictures (#1206): `plain` and one card, or the app draws its own large button around it */
export function chipButton(ui: any, b: { key: string; label: string; run: () => unknown; words?: boolean; icon?: any; spans?: any; tone?: string; lit?: boolean; height?: number; accent?: string; progress?: number; mark?: any; corners?: string }) {
  const { Button, Svg } = ui
  const { svg, width, height } = chip({ icon: b.icon, words: b.words === false ? '' : b.label, spans: b.spans, tone: b.tone, lit: b.lit, height: b.height, accent: b.accent, progress: b.progress, mark: b.mark, corners: b.corners })
  return <Button key={b.key} plain label={b.label} onPress={() => b.run()}><Svg source={svg} alt={b.label} width={width} height={height} /></Button>
}

/** An icon where the surface draws one, then words or a button; `end` parts stand at the right edge. `pictures`: every button is one small card */
export function drawLine(ui: any, line: any, press: (what: any) => unknown, pictures = false) {
  const { Box, Text, Button, Svg } = ui
  const words = (p: any) => <Button key={p.key} plain label={p.text} onPress={() => press(p.press)}><Box><Text bold={p.bold} color={p.color} wrap="truncate-end">{p.text}</Text></Box></Button>
  // `svg` is an icon (14 px) or the progress bar, `slot` the cells it takes so that the words after it keep one edge
  const picture = (p: any) => <Svg source={p.svg} alt={p.alt} width={p.svgW ?? 14} height={p.svgH ?? 14} />
  const part = (p: any, i: number) => p.button && pictures ? (
    <Box key={p.key ?? i} flexShrink={0}>{chipButton(ui, { key: p.key, label: p.text, run: () => press(p.press), icon: p.icon, spans: p.spans, tone: p.tone, lit: p.lit, height: 22, accent: p.accent, progress: p.progress, mark: p.mark })}</Box>
  ) : (
    <Box key={p.key ?? i} flexDirection="row" alignItems={pictures ? 'center' : undefined} justifyContent={p.right ? 'flex-end' : undefined} flexShrink={p.bold ? 1 : 0} width={p.w} gap={p.svg || p.slot ? 1 : undefined} backgroundColor={p.lit ? LIT : undefined}>
      {p.slot ? <Box flexShrink={0} width={p.slot} justifyContent="flex-end">{p.svg && picture(p)}</Box> : p.svg && picture(p)}
      {p.press && pictures ? words(p) : p.press
        ? <Button key={p.key} plain={p.button ? undefined : true} onPress={() => press(p.press)}>
          {p.bold || p.color ? <Text bold={p.bold} color={p.color}>{p.text}</Text> : p.text}
        </Button>
        : <Text bold={p.bold} color={p.color} dimColor={p.dim} wrap="truncate-end">{p.text}</Text>}
    </Box>
  )
  // a `join` part stands in the column of the one before it: the number right after its title
  const columns: any[][] = []
  for (const p of line.parts.filter((p: any) => !p.end)) p.join && columns.length ? columns.at(-1)!.push(p) : columns.push([p])
  // buttons that follow one another stand as one pair, the small gap between them
  const paired = pictures ? columns.reduce((all: any[][], c) => (c[0].button && !line.labels && all.at(-1)?.[0].button ? (all.at(-1)!.push(...c), all) : [...all, c]), []) : columns
  // `apart`: the first command's chip stands off the agents' chips
  const column = (cell: any[], i: number) => {
    const [first, next] = cell
    if (next && first.button) return <Box key={`pair-${first.key}`} flexDirection="row" alignItems="center" gap={SPACE.buttons} flexShrink={0}>{cell.map(part)}</Box>
    return next
    ? <Box key={`column-${first.key ?? i}`} flexDirection="row" alignItems={pictures ? 'center' : undefined} gap={1} flexShrink={1} width={first.w + next.room}>{part({ ...first, w: undefined }, 0)}{part(next, 1)}</Box>
    : first.apart ? <Box key={`apart-${first.key}`} flexShrink={0} marginLeft={pictures ? 1 : undefined}>{part(first, i)}</Box> : part(first, i)
  }
  const middle = pictures ? 'center' : undefined
  const right = line.parts.filter((p: any) => p.end)
  return (
    <Box key={line.key} flexDirection="row" alignItems={middle} justifyContent={line.flow ? undefined : 'space-between'} gap={1} paddingLeft={line.indent} marginTop={pictures && line.apart ? SPACE.rows : undefined}>
      <Box flexDirection="row" alignItems={middle} gap={pictures && line.labels ? SPACE.buttons : 1}>{paired.map(column)}</Box>
      {right.length > 0 && <Box flexDirection="row" alignItems={middle} flexShrink={0} gap={pictures ? SPACE.buttons : 1}>{right.map(part)}</Box>}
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

/** A question takes the place of the two calmest rows (the lines come without them) and in the full view (`first`) stands
 * under the buttons; without agents it stands where the
 * button row is, so the height stays. `app`: the full view with the sheets' spaces; `total`: the lines without a question */
export function withBlock(ui: any, head: any, lines: any[], block: any, fold: any, rule: any, { app = false, total = lines.length, first = false } = {}) {
  if (!block) return [head, ...rule, ...spread(ui, lines, app)]
  if (!total) return [drawBlock(ui, { ...block, actions: [...block.actions, fold] })]
  const asked = drawBlock(ui, block, Math.min(2, total))
  return [head, ...rule, ...spread(ui, first ? [asked, ...lines] : [...lines, asked], app)]
}
