import { chipSvg, drawsPictures } from './chips.mjs'
import { LIT, SPACE, chipButton } from './block.tsx'
import { asking, litQuestion, nightStatus, question, recap } from './ask.tsx'

// The button row (#1197, docs/specs/menu-section.md, Spec values 5 to 10): the night on the left; Dashboard, Recap, End session,
// GitHub and the fold on the right, and what Dashboard and GitHub ask the program for. Every program gets an argument list; no
// text of an agent or a story goes into one. What the other buttons ask or send is in ask.tsx.
const STATE_EVERY_MS = 60000
const VIOLET = '#af95fa'
/** The last readable answer of menu-section (an unreadable one keeps it), and the engine's version, read once */
export const menu = { state: null as any, at: -Infinity, version: undefined as undefined | string | null, starting: false, failure: '' }

// the session's folder; left out when the engine does not say, and the program then runs where the session does
async function rootOf($: any) { try { return await $.session.root() } catch { return undefined } }

async function ask($: any, request: { do: 'state' | 'github' }) {
  const ran = await $.process.run(['node', `${$.plugin.root}/hooks/pinned.js`, 'menu-section'], { cwd: await rootOf($), stdin: JSON.stringify(request), timeoutMs: 30000 })
  return JSON.parse(ran.stdout)
}

/** Gives the answer read just now; nothing when none was read or it cannot be read */
export async function readState($: any, force = false) {
  try {
    const now = await $.clock.now()
    if (!force && now - menu.at < STATE_EVERY_MS) return
    menu.at = now
    const out = await ask($, { do: 'state' })
    if (typeof out?.dir === 'string') return (menu.state = out)
  } catch { /* the last answer stays */ }
}

export async function engineVersion($: any) {
  if (menu.version === undefined) {
    try { menu.version = (await $.session.version()).version } catch { menu.version = null }
  }
  return menu.version
}

export async function startDashboard($: any, redraw: () => unknown) {
  if (menu.starting) return
  menu.starting = true
  let failed = ''
  try {
    menu.failure = ''
    asking.open = null
    await redraw()
    // only the copy checked now is run: the remembered answer is for display
    const dir = (await readState($, true))?.dir
    if (!dir) failed = "this project's trickster did not answer"
    for (const flag of dir ? ['--ensure', '--link'] : []) {
      const ran = await $.process.run(['node', `${dir}/bin/trickster.js`, 'dashboard', flag], { cwd: await rootOf($), timeoutMs: 120000 })
      if (ran.exitCode !== 0) {
        failed = String(ran.stderr || ran.stdout || '').trim().split('\n').pop() || `it ended with ${ran.exitCode}`
        break
      }
    }
  } catch (error: any) {
    failed = String(error?.message ?? error)
  } finally {
    menu.starting = false
  }
  menu.failure = failed
  await readState($, true)
  await redraw()
}

async function openGithub($: any) {
  try { await ask($, { do: 'github' }) } catch { /* nothing opened; the button stays */ }
  await readState($, true)
}

/** Whether this surface draws an icon inside a button */
export const pictured = (surface: string) => surface === 'desktop' && drawsPictures(menu.version)

type View = { surface: string; compact: boolean; wide: boolean; fold: () => unknown; redraw: () => unknown }

/** The row: the night left; Dashboard, Recap, End session, GitHub (with a repository) and the fold right */
export function buttonRow($: any, ui: any, view: View) {
  const { Box, Text, Button, Link, Svg } = ui
  const phone = view.surface === 'mobile', terminal = view.surface === 'terminal'
  const pictures = pictured(view.surface)
  const narrowTerminal = terminal && !view.wide
  const repo = menu.state?.repo, night = menu.state?.night, wait = asking.pending?.kind, open = litQuestion()
  const chip = (key: string, label: string, run: () => unknown, more: { words?: boolean; tone?: string; lit?: boolean; plain?: boolean } = {}) => {
    if (pictures) return chipButton(ui, { key, label, run, icon: label, words: more.words, tone: more.tone, lit: more.lit })
    const button = <Button key={key} plain={more.plain ? true : undefined} onPress={() => run()}>{label}</Button>
    return more.lit ? <Box key={`lit-${key}`} backgroundColor={LIT}>{button}</Box> : button
  }
  // an icon button of the night: words in a terminal and where no picture is drawn; else its name shows after both icons on hover
  const icon = (key: string, name: string, short: string, run: () => unknown, lit = false) => {
    const more = { words: false, tone: 'night', lit, plain: narrowTerminal }
    if (terminal) return chip(key, short, run, more)
    return pictures ? <Box key={`scope-${key}`} hover={{ scope: key }}>{chip(key, name, run, more)}</Box> : chip(key, name, run, more)
  }
  const hoverName = (key: string, name: string) => pictures && view.wide &&
    <Box key={`name-${key}`} display="none" hover={{ scope: key, display: 'flex' }}><Text>{name}</Text></Box>
  const middle = pictures ? 'center' : undefined
  const gap = terminal ? 1 : pictures ? SPACE.buttons : 'xs'
  const nightText = narrowTerminal ? 'Night' : view.compact || !view.wide ? `Night to ${night}` : `Night run until ${night}`
  const moon = (text: string) => <Box key="night" flexDirection="row" alignItems={middle} gap={1} paddingX={pictures ? 1 : undefined}>{pictures && view.wide && <Svg source={chipSvg('Start night', 'purple')} alt="Night" width={14} height={14} />}<Text color={VIOLET} wrap="truncate-end">{text}</Text></Box>
  // what runs now, in its button's place
  const busy = (key: string, icon: string, text: string) => <Box key={key} flexDirection="row" alignItems={middle} gap={1}>{pictures && <Svg source={chipSvg(icon)} alt={icon} width={14} height={14} />}<Text dimColor>{text}</Text></Box>
  const left = wait ? [moon(wait === 'start' ? 'Night starting…' : 'Night ending…')]
    : !menu.state ? []
      : !night ? [chip('night', 'Start night', () => question('start', view.redraw), { lit: open === 'start' })]
        : [
          moon(nightText),
          icon('endNight', 'End night', narrowTerminal ? '[x]' : 'x', () => question('stop', view.redraw), open === 'stop'),
          icon('status', 'Night status', 'Status', () => nightStatus($)),
          hoverName('endNight', 'End night'),
          hoverName('status', 'Night status'),
        ]
  return (
    <Box key="buttons" flexDirection="row" alignItems={middle} justifyContent="space-between" gap={1}>
      <Box flexDirection="row" alignItems={middle} gap={gap}>{left}</Box>
      <Box flexDirection="row" alignItems={middle} flexShrink={0} gap={gap}>
        {!phone && (menu.starting ? busy('dashboard', 'Dashboard', view.wide ? 'Dashboard starting…' : 'Dashboard…') : chip('dashboard', 'Dashboard', () => startDashboard($, view.redraw)))}
        {chip('recap', 'Recap', () => recap($))}
        {wait === 'session' ? busy('end', 'End session', 'Ending…') : chip('end', narrowTerminal ? 'End' : 'End session', () => question('session', view.redraw), { lit: open === 'session' })}
        {repo && (phone ? <Link href={`https://github.com/${repo}`} /> : chip('github', 'GitHub', () => openGithub($), { words: false }))}
        {chip('fold', view.compact ? 'More' : 'Less', view.fold, { words: false })}
      </Box>
    </Box>
  )
}
