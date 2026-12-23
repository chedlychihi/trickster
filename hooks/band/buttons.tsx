import { chipSvg, drawsPictures } from './chips.mjs'

// The button row (#1197, docs/specs/menu-section.md, Spec value 5): Dashboard, GitHub, the fold, and what they ask the
// program for. Every program gets an argument list; no text of an agent or a story goes into one.
const STATE_EVERY_MS = 60000
/** The last readable answer of menu-section (an unreadable one keeps it), and the engine's version, read once */
export const menu = { state: null as any, at: -Infinity, version: undefined as undefined | string | null, starting: false, failure: '' }

// the session's folder; left out when the engine does not say, and the program then runs where the session does
async function rootOf($: any) { try { return await $.session.root() } catch { return undefined } }

async function ask($: any, request: { do: 'state' | 'github' }) {
  const ran = await $.process.run(['node', `${$.plugin.root}/hooks/pinned.js`, 'menu-section'], { cwd: await rootOf($), stdin: JSON.stringify(request), timeoutMs: 30000 })
  return JSON.parse(ran.stdout)
}

export async function readState($: any, force = false) {
  try {
    const now = await $.clock.now()
    if (!force && now - menu.at < STATE_EVERY_MS) return
    menu.at = now
    const out = await ask($, { do: 'state' })
    if (typeof out?.dir === 'string') menu.state = out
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
    await redraw()
    const dir = menu.state?.dir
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

/** The row, right aligned: Dashboard, GitHub (with a repository), the fold */
export function buttonRow($: any, ui: any, view: { surface: string; compact: boolean; fold: () => unknown; redraw: () => unknown }) {
  const { Box, Text, Button, Link, Svg } = ui
  const phone = view.surface === 'mobile'
  const pictures = view.surface === 'desktop' && drawsPictures(menu.version)
  const repo = menu.state?.repo
  const chip = (key: string, label: string, run: () => unknown, words = true) => pictures
    ? <Button key={key} label={label} onPress={() => run()}>
      <Box flexDirection="row" gap={1}><Svg source={chipSvg(label)} alt={label} width={14} height={14} />{words && <Text>{label}</Text>}</Box>
    </Button>
    : <Button key={key} onPress={() => run()}>{label}</Button>
  return (
    <Box key="buttons" flexDirection="row" justifyContent="flex-end" gap={1}>
      {!phone && (menu.starting ? <Text dimColor>Dashboard starting…</Text> : chip('dashboard', 'Dashboard', () => startDashboard($, view.redraw)))}
      {repo && (phone ? <Link href={`https://github.com/${repo}`} /> : chip('github', 'GitHub', () => openGithub($), false))}
      {chip('fold', view.compact ? 'More' : 'Less', view.fold, false)}
    </Box>
  )
}
