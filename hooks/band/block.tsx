// How the section's parts stand on screen (#1197): a line of columns, and the block (a sentence with one or two buttons).

/** The ground of a pressed button or label: only Yes is a primary button */
export const LIT = 'userMessageBackground'

/** An icon where the surface draws one, then words or a button; `end` parts stand at the right edge */
export function drawLine(ui: any, line: any, press: (what: any) => unknown) {
  const { Box, Text, Button, Svg } = ui
  const part = (p: any, i: number) => (
    <Box key={p.key ?? i} flexDirection="row" flexShrink={p.bold ? 1 : 0} width={p.w} gap={p.svg ? 1 : undefined} backgroundColor={p.lit ? LIT : undefined}>
      {p.svg && <Svg source={p.svg} alt={p.alt} width={14} height={14} />}
      {p.press
        ? <Button key={p.key} plain={p.button ? undefined : true} onPress={() => press(p.press)}>
          {p.bold || p.color ? <Text bold={p.bold} color={p.color}>{p.text}</Text> : p.text}
        </Button>
        : <Text bold={p.bold} color={p.color} dimColor={p.dim} wrap="truncate-end">{p.text}</Text>}
    </Box>
  )
  const left = line.parts.filter((p: any) => !p.end), right = line.parts.filter((p: any) => p.end)
  return (
    <Box key={line.key} flexDirection="row" justifyContent="space-between" gap={1}>
      <Box flexDirection="row" gap={1}>{left.map(part)}</Box>
      {right.length > 0 && <Box flexDirection="row" gap={1}>{right.map(part)}</Box>}
    </Box>
  )
}

/** `title` never gives way, `reason` does (the narrow form leaves a failed start's out before the call); a question's reason wraps */
export function drawBlock(ui: any, block: { title: string; reason?: string; mark?: string; cut?: boolean; actions: { key: string; label: string; primary?: boolean; run: () => unknown }[] }, height?: number) {
  const { Box, Text, Button } = ui
  return (
    <Box key="block" flexDirection="row" justifyContent="space-between" gap={1} minHeight={height}>
      <Box flexDirection="row" flexShrink={1} gap={1}>
        {block.mark && <Box flexShrink={0}><Text color="warning">{block.mark}</Text></Box>}
        <Text wrap={block.cut ? 'truncate-end' : 'wrap'}><Text bold>{block.title}</Text>{block.reason ? ` ${block.reason}` : ''}</Text>
      </Box>
      <Box flexDirection="row" flexShrink={0} gap={1}>
        {block.actions.map(a => <Button key={a.key} variant={a.primary ? 'primary' : undefined} onPress={() => a.run()}>{a.label}</Button>)}
      </Box>
    </Box>
  )
}
