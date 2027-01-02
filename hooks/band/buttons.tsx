import { chip as picture, chipSvg, drawsPictures } from './chips.mjs'
import { LIT, SPACE, chipButton } from './block.tsx'
import { asking, litQuestion, nightStatus, question, questions, recap } from './ask.tsx'

// The button row (#1197, docs/specs/menu-section.md; #1258, values 5 and 6): the night rectangle on the left; in pairs on the
// right Questions, Recap · Dashboard, GitHub · End session, fold; and what Dashboard and GitHub ask the program for. Every program gets an argument list; no
// text of an agent or a story goes into one. What the other buttons ask or send is in ask.tsx.
const STATE_EVERY_MS = 60000
const VIOLET = '#af95fa', NIGHT_GROUND = '#2c2a45'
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

/** The row: the night left; Questions and Recap, Dashboard and GitHub (with a repository), End session and the fold right */
export function buttonRow($: any, ui: any, view: View) {
  const { Box, Text, Button, Link, Svg } = ui
  const phone = view.surface === 'mobile', terminal = view.surface === 'terminal'
  const pictures = pictured(view.surface)
  const narrow = !view.wide
  const repo = menu.state?.repo, night = menu.state?.night, wait = asking.pending?.kind, open = litQuestion()
  const chip = (key: string, label: string, run: () => unknown, more: { words?: boolean; tone?: string; lit?: boolean; icon?: string | null; spans?: any; corners?: string } = {}) => {
    if (pictures) return chipButton(ui, { key, label, run, icon: more.icon === null ? undefined : more.icon ?? label, words: more.words, tone: more.tone, lit: more.lit, spans: more.spans, corners: more.corners })
    // a narrow terminal has no room for the engine's frame: the label alone between brackets
    const bare = terminal && narrow
    // a part of the words in amber (the count): the name of the button stays the whole label
    const said = more.spans ? <Text>{`${more.spans[0][0]} `}<Text color="warning">{more.spans[1][0]}</Text></Text> : label
    const button = <Button key={key} label={label} plain={bare ? true : undefined} onPress={() => run()}>{said}</Button>
    const ground = more.lit ? <Box key={`lit-${key}`} backgroundColor={LIT}>{button}</Box> : button
    return bare && !label.startsWith('[') ? <Box key={`frame-${key}`} flexDirection="row"><Text>[</Text>{ground}<Text>]</Text></Box> : ground
  }
  // at 520 px words without icons
  const worded = (name: string) => (narrow ? null : name)
  // a button of the night: words in a terminal and where no picture is drawn; else its name shows after both on hover
  const action = (key: string, name: string, short: string, run: () => unknown, corners: string, lit = false) => {
    const more = { words: false, tone: 'night', lit, corners }
    if (terminal) return chip(key, short, run, more)
    return pictures ? <Box key={`scope-${key}`} hover={{ scope: key }}>{chip(key, name, run, more)}</Box> : chip(key, name, run, more)
  }
  const hoverName = (key: string, name: string) => pictures && view.wide &&
    <Box key={`name-${key}`} display="none" hover={{ scope: key, display: 'flex' }}><Text>{name}</Text></Box>
  const middle = pictures ? 'center' : undefined
  const gap = terminal ? 1 : pictures ? SPACE.buttons : 'xs'
  // one violet block: what runs and its two actions, as pictures without a gap so that its corners stay round
  const block = (text: string, actions: any[]) => {
    const piece = pictures && picture({ icon: 'Away', words: text, tone: 'night', corners: actions.length ? 'left' : undefined })
    return (
      <Box key="night" flexDirection="row" alignItems={middle} gap={pictures || (terminal && narrow) ? undefined : 1} backgroundColor={terminal ? NIGHT_GROUND : undefined}>
        {piece ? <Svg source={piece.svg} alt={text} width={piece.width} height={piece.height} /> : <Text color={VIOLET} wrap="truncate-end">{terminal && narrow ? `☾ ${text} ` : text}</Text>}
        {actions}
      </Box>
    )
  }
  // what runs now, in its button's place
  const busy = (key: string, icon: string, text: string) => <Box key={key} flexDirection="row" alignItems={middle} gap={1}>{pictures && <Svg source={chipSvg(icon)} alt={icon} width={14} height={14} />}<Text dimColor>{text}</Text></Box>
  const left = wait ? [block(wait === 'start' ? 'Away starting…' : 'Away ending…', [])]
    : !menu.state ? []
      : !night ? [chip('night', 'Away', () => question('start', view.redraw), { lit: open === 'start' })]
        : [
          block(menu.state?.over ? 'Away: time is up' : narrow ? night : `Away to ${night}`, [
            action('endNight', 'End away', terminal && narrow ? '[x]' : 'x', () => question('stop', view.redraw), 'none', open === 'stop'),
            action('status', 'Away status', 'Status', () => nightStatus($, view.redraw), 'right'),
          ]),
          hoverName('endNight', 'End away'),
          hoverName('status', 'Away status'),
        ]
  const asked = Number.isInteger(menu.state?.questions) && menu.state.questions > 0 ? menu.state.questions : 0
  const pair = (key: string, ...buttons: any[]) => <Box key={key} flexDirection="row" alignItems={middle} gap={terminal && narrow ? 0 : gap}>{buttons}</Box>
  return (
    <Box key="buttons" flexDirection="row" alignItems={middle} justifyContent="space-between" gap={1}>
      <Box flexDirection="row" alignItems={middle} gap={gap}>{left}</Box>
      <Box flexDirection="row" alignItems={middle} flexShrink={0} gap={terminal ? (narrow ? 1 : 2) : pictures ? 1.5 : 'sm'}>
        {pair('ask',
          chip('questions', asked ? `Questions ${asked}` : 'Questions', () => questions($, view.redraw), { icon: worded('Questions'), spans: asked ? [['Questions'], [String(asked), 'long']] : undefined }),
          chip('recap', 'Recap', () => recap($, view.redraw), { icon: worded('Recap') }))}
        {pair('open',
          !phone && (menu.starting ? busy('dashboard', 'Dashboard', view.wide ? 'Dashboard starting…' : 'Dashboard…') : chip('dashboard', 'Dashboard', () => startDashboard($, view.redraw), { icon: worded('Dashboard') })),
          repo && (phone ? <Link href={`https://github.com/${repo}`} /> : chip('github', 'GitHub', () => openGithub($), { words: false })))}
        {pair('session',
          wait === 'session' ? busy('end', 'End session', 'Ending…') : chip('end', narrow ? 'End' : 'End session', () => question('session', view.redraw), { lit: open === 'session', icon: worded('End session') }),
          chip('fold', terminal && narrow ? (view.compact ? '^' : 'v') : view.compact ? 'More' : 'Less', view.fold, { words: false }))}
      </Box>
    </Box>
  )
}
