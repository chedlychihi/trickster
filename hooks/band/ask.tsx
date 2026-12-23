// The buttons that ask or send (#1197, docs/specs/menu-section.md, Spec values 6 to 9): End session, the night, its status, Recap
// and Ask why. Only a press sends; nothing here runs from an agent, a timer or a hook's own decision. The night is switched by
// the user's own Enter: Yes only puts the words in the message box.
import { menu, readState } from './buttons.tsx'

const UNTIL = '12:00'
const WAIT_MS = 60000
/** The whole messages the switch hook takes */
const WORDS = { start: `night run until ${UNTIL}`, stop: 'night run off', session: 'end the session and the night run' } as const
const ENTER = { start: 'to start the night run.', stop: 'to end the night run.', session: 'to end the session and the night run.' } as const

type Kind = keyof typeof WORDS
type Open =
  | { q: 'session' | 'start' | 'stop'; until?: string }
  | { q: 'press'; kind: Kind }
  | { q: 'note'; title: string; reason?: string; again?: boolean }

/** `open`: the block on screen; `pending`: the user's Enter was seen, the night has not changed yet */
export const asking = { open: null as null | Open, pending: null as null | { kind: Kind; at: number }, status: false }

type Redraw = () => unknown

const note = (title: string, reason?: string, again?: boolean) => { asking.open = { q: 'note', title, reason, again } }
const typeIt = (kind: Kind) => note(`Type "${WORDS[kind]}" in the message box.`)

/** The button of a question opens it; the same button again closes it */
export function question(q: 'session' | 'start' | 'stop', redraw: Redraw) {
  asking.open = asking.open?.q === q ? null : { q, until: menu.state?.night ?? undefined }
  menu.failure = ''
  return redraw()
}

async function fill($: any, kind: Kind) {
  try {
    if ((await $.prompt.read()).text !== '') return note('Send or clear your text first.')
    const done = await $.prompt.fill({ text: WORDS[kind], mode: 'append' })
    if (!done.isFilled || done.text !== WORDS[kind]) return typeIt(kind)
    asking.open = { q: 'press', kind }
  } catch { typeIt(kind) }
}

async function endSession($: any) {
  try {
    const sent = await $.prompt.submit({ text: 'end the session', asUser: true, consent: 'Pressed "Yes, end session"' })
    if (sent?.drop !== undefined) throw new Error(sent.drop)
  } catch { note('End session was not sent.', 'Try again, or type "end the session" in the message box.', true) }
}

// a narrow terminal has no room for the time in a sentence
let narrow = false
const ended = (until?: string) => note('The night run has already ended.', until && !narrow ? `It ran until ${until}. Nothing was sent.` : 'Nothing was sent.')

async function yes($: any, mine: Open, redraw: Redraw) {
  if (asking.open !== mine) return // Yes works once
  asking.open = null
  await redraw()
  await readState($, true)
  const night = menu.state?.night
  if (mine.q === 'session') await (night ? fill($, 'session') : endSession($))
  else if (mine.q === 'start') { if (!night) await fill($, 'start') }
  else if (mine.q === 'stop') await (night ? fill($, 'stop') : ended(mine.until))
  await redraw()
}

/** Night status: one press, sent at once; the message box is not touched */
export async function nightStatus($: any) {
  const { night, nightSince } = menu.state ?? {}
  if (!night || asking.status) return
  asking.status = true
  try {
    const text = `Night status, change nothing: run "trickster story status --no-file --since ${nightSince}". Answer in at most 6 short lines: on until ${night}, on since, merged, being built, failed, waits for me.`
    await $.prompt.submit({ text, asUser: true, consent: 'Pressed "Night status"' })
  } catch { /* nothing was sent; the button stays */ } finally { asking.status = false }
}

export async function recap($: any) {
  try { await $.command.run({ command: 'trickster:recap' }) } catch { /* nothing ran; the button stays */ }
}

/** Framed as the plugin's message: the job's words are an agent's, never the user's own */
export async function askWhy($: any, text: string) {
  try { await $.prompt.submit({ text, consent: 'Pressed "Ask why"' }) } catch { /* nothing was sent; the button stays */ }
}

/** The user's own Enter on one of the words */
export function userSent(text: unknown, now: number) {
  const kind = (Object.keys(WORDS) as Kind[]).find(one => WORDS[one] === String(text).trim())
  if (!kind) return false
  asking.pending = { kind, at: now }
  asking.open = null
  return true
}

/** After a look at the state: the night changed, or 60 s have passed without it */
export function settle(now: number) {
  const wait = asking.pending
  if (!wait) return
  if (Boolean(menu.state?.night) === (wait.kind === 'start')) asking.pending = null
  else if (now - wait.at >= WAIT_MS) {
    asking.pending = null
    note(wait.kind === 'start' ? 'The night run did not start.' : 'The night run did not end.')
  }
}

// a changed or emptied box closes "Press Enter"
async function checkBox($: any) {
  if (asking.open?.q !== 'press') return
  try { if ((await $.prompt.read()).text !== WORDS[asking.open.kind]) asking.open = null } catch { /* the block stays */ }
}

const counted = (n: number, one: string) => (n ? `${n} ${one}${n > 1 ? 's' : ''}` : '')

function sessionReason(agents: number, tasks: number) {
  const running = [counted(agents, 'agent'), counted(tasks, 'background task')].filter(Boolean).join(' and ')
  const stop = running ? `${running} ${agents + tasks === 1 ? 'finishes or is' : 'finish or are'} stopped.` : ''
  return [stop, menu.state?.night ? 'The night run ends too.' : ''].filter(Boolean).join(' ')
}

/** The block of drawBlock, or null. `running`: the agents and background tasks at work now */
export async function askBlock($: any, view: { terminal: boolean; wide: boolean; running: { agents: number; tasks: number }; redraw: Redraw }) {
  narrow = view.terminal && !view.wide
  await checkBox($)
  if (asking.open?.q === 'stop' && !menu.state?.night) ended(asking.open.until)
  const open = asking.open
  if (!open) return null
  const { terminal, wide, redraw } = view
  const shut = (label: string, key: string) => ({ key, label, run: () => { asking.open = null; return redraw() } })
  const close = [shut('Close', 'close')]
  if (open.q === 'press') return { title: `Press ${terminal ? 'Esc, then ' : ''}Enter ${ENTER[open.kind]}`, actions: close }
  if (open.q === 'note') {
    const again = { key: 'again', label: 'Try again', primary: true, run: async () => { asking.open = null; await redraw(); await endSession($); await redraw() } }
    return { title: open.title, reason: open.reason, actions: open.again ? [again, ...close] : close }
  }
  const answer = (long: string) => [{ key: 'yes', label: !wide && long !== 'Yes, start' ? 'Yes, end' : long, primary: true, run: () => yes($, open, redraw) }, shut('No', 'no')]
  const mark = terminal ? '?' : undefined
  if (open.q === 'session') return { mark, title: wide ? 'End this session?' : 'End session?', reason: sessionReason(view.running.agents, view.running.tasks), actions: answer('Yes, end session') }
  if (open.q === 'stop') {
    return { mark, title: 'End the night run now?', reason: 'Claude asks again before risky merges.', actions: answer('Yes, end night') }
  }
  const risk = menu.state?.autoMerge === false ? 'Merges still need your yes.' : terminal && !wide ? 'Merges risky work unasked.' : 'Claude may merge risky changes without asking.'
  return { mark, title: wide ? `Start a night run until ${UNTIL}?` : `Night to ${UNTIL}?`, reason: risk, actions: answer('Yes, start') }
}
