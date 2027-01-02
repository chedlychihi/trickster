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
/** A message's words; `shorter`: the same in fewer, for one narrow line */
type Words = { title: string; reason?: string }
type Open =
  | { q: 'session' | 'start' | 'stop'; until?: string }
  | { q: 'press'; kind: Kind }
  | { q: 'note'; title: string; reason?: string; again?: boolean; shorter?: Words[] }

/** `open`: the block on screen; `pending`: the user's Enter was seen, the night has not changed yet */
export const asking = { open: null as null | Open, pending: null as null | { kind: Kind; at: number }, status: false }

type Redraw = () => unknown

const note = (title: string, reason?: string, shorter?: Words[], again?: boolean) => { asking.open = { q: 'note', title, reason, again, shorter } }
const typeIt = (kind: Kind) => note(`Type "${WORDS[kind]}" in the message box.`, undefined, [{ title: `Type "${WORDS[kind]}".` }])

/** The question whose button stays lit: while it is asked, until the user's Enter, and while a refused one offers Try again */
export function litQuestion() {
  const open = asking.open
  if (open?.q === 'press') return open.kind
  return open?.q === 'note' ? (open.again ? 'session' : undefined) : open?.q
}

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

const NOT_SENT = ['End session was not sent.', 'Not sent.'].map(title => ({ title, reason: 'Or type "end the session".' }))

async function endSession($: any) {
  try {
    const sent = await $.prompt.submit({ text: 'end the session', asUser: true, consent: 'Pressed "Yes, end session"' })
    if (sent?.drop !== undefined) throw new Error(sent.drop)
  } catch { note('End session was not sent.', 'Try again, or type "end the session" in the message box.', NOT_SENT, true) }
}

// a narrow terminal has no room for the time in a sentence
let narrow = false
const ended = (until?: string) => note('The night run has already ended.', until && !narrow ? `It ran until ${until}. Nothing was sent.` : 'Nothing was sent.', [{ title: 'The night run has already ended.', reason: 'Nothing was sent.' }])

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

/** A press that runs or sends. A throw, or an answer with `drop`, is a refusal: one line says what to type instead */
async function sending(run: () => Promise<any>, redraw: Redraw, title: string, reason: string, shorter: string) {
  try { if ((await run())?.drop === undefined) return } catch { /* refused */ }
  note(title, reason, [{ title, reason: shorter }])
  await redraw()
}

/** Night status: one press, sent at once; the message box is not touched */
export async function nightStatus($: any, redraw: Redraw) {
  const { night, nightSince, nightTable } = menu.state ?? {}
  if (!night || asking.status) return
  asking.status = true
  try {
    const text = nightTable ? 'Night status: run "trickster story status --night" and answer with its output as it is, nothing else. Change nothing.'
      : `Night status, change nothing: run "trickster story status --no-file --since ${nightSince}". Answer in at most 6 short lines: on until ${night}, on since, merged, being built, failed, waits for me.`
    await sending(() => $.prompt.submit({ text, asUser: true, consent: 'Pressed "Night status"' }), redraw,
      'Night status was not sent.', 'Type "night status" in the message box.', 'Type "night status".')
  } finally { asking.status = false }
}

// declarations: Claude Code follows $ past an import only into one
export function questions($: any, redraw: Redraw) {
  return sending(() => $.command.run({ command: 'trickster:questions' }), redraw,
    'Questions did not start.', 'Type "/trickster:questions" in the message box.', 'Type "/trickster:questions".')
}

export function recap($: any, redraw: Redraw) {
  return sending(() => $.command.run({ command: 'trickster:recap' }), redraw,
    'Recap did not start.', 'Type "/trickster:recap" in the message box.', 'Type "/trickster:recap".')
}

/** The plugin's message, without `consent`: the job's words are an agent's and never get the user's standing */
export function askWhy($: any, text: string, redraw: Redraw) {
  return sending(() => $.prompt.submit({ text }), redraw,
    'Ask why was not sent.', 'Ask in your own words in the message box.', 'Ask in your own words.')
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
  const running = [counted(agents, 'agent'), counted(tasks, 'command')].filter(Boolean).join(' and ')
  const stop = running ? `${running} ${agents + tasks === 1 ? 'finishes or is' : 'finish or are'} stopped.` : ''
  return [stop, menu.state?.night ? 'The night run ends too.' : ''].filter(Boolean).join(' ')
}

/** The same in one clause, for one narrow line: "3 agents, 2 commands and the night run end." */
function shortReason(agents: number, tasks: number, task: string) {
  const all = [counted(agents, 'agent'), counted(tasks, task), menu.state?.night ? 'the night run' : ''].filter(Boolean)
  if (!all.length) return ''
  const text = `${[all.slice(0, -1).join(', '), all.at(-1)].filter(Boolean).join(' and ')} ${all.length > 1 || agents + tasks > 1 ? 'end' : 'ends'}.`
  return text[0].toUpperCase() + text.slice(1)
}

type View = { terminal: boolean; wide: boolean; compact: boolean; lines: number; width: number; running: { agents: number; tasks: number }; redraw: Redraw }

/** The block of drawBlock, or null. `running`: the agents and background tasks at work now; `lines`: the agents' lines it stands over */
export async function askBlock($: any, view: View) {
  narrow = view.terminal && !view.wide
  await checkBox($)
  if (asking.open?.q === 'stop' && !menu.state?.night) ended(asking.open.until)
  const open = asking.open
  if (!open) return null
  const { terminal, wide, redraw } = view
  const shut = (label: string, key: string) => ({ key, label, run: () => { asking.open = null; return redraw() } })
  const close = [shut('Close', 'close')]
  const { compact, lines, running: { agents, tasks } } = view
  // one line only (compact, or fewer than two lines of agents): the longest form that fits, so that a press keeps the height
  const room = (terminal ? view.width - (compact ? 0 : 4) : view.width / 0.8) - (lines ? 0 : 9)
  type Form = Words & { actions: { label: string }[] }
  const cells = (b: Form) => 2 + b.title.length + 1 + (b.reason ?? '').length + b.actions.reduce((n, a) => n + a.label.length + 5, 0)
  const fitting = <B extends Form>(...forms: B[]) => (!compact && lines > 1 ? forms[0] : forms.find(b => cells(b) <= room) ?? forms[forms.length - 1])
  if (open.q === 'press') {
    const press = { title: `Press ${terminal ? 'Esc, then ' : ''}Enter ${ENTER[open.kind]}`, actions: close }
    return open.kind === 'session' && terminal ? fitting(press, { title: 'Esc, then Enter ends session and night.', actions: close }) : press
  }
  if (open.q === 'note') {
    const again = { key: 'again', label: 'Try again', primary: true, run: async () => { asking.open = null; await redraw(); await endSession($); await redraw() } }
    const actions = open.again ? [again, ...close] : close
    return fitting(...[{ title: open.title, reason: open.reason }, ...(open.shorter ?? [])].map(words => ({ ...words, actions })))
  }
  const mark = terminal ? '?' : undefined
  const say = (title: string, reason: string, label: string) => ({ mark, title, reason, actions: [{ key: 'yes', label, primary: true, run: () => yes($, open, redraw) }, shut('No', 'no')] })
  const yesEnd = (what: string) => (compact || (!terminal && !wide) ? 'Yes, end' : `Yes, end ${what}`)
  if (open.q === 'session') {
    const short = say('End session?', shortReason(agents, tasks, 'command'), 'Yes, end')
    return fitting(say(compact && terminal ? 'End session?' : 'End this session?', sessionReason(agents, tasks), yesEnd('session')), short)
  }
  if (open.q === 'stop') {
    const asks = 'Claude asks again before risky merges.', title = 'End the night run now?'
    const until = narrow && menu.state?.night ? `It runs until ${menu.state.night}. ` : ''
    return fitting(say(title, until + asks, yesEnd('night')), say(title, asks, yesEnd('night')), say(title, asks, 'Yes, end'), say(title, 'Merges ask again.', 'Yes, end'))
  }
  const brief = menu.state?.autoMerge === false ? 'Merges still need your yes.' : 'Merges risky work unasked.'
  const risk = menu.state?.autoMerge === false || narrow ? brief : 'Claude may merge risky changes without asking.'
  const title = wide ? `Start a night run until ${UNTIL}?` : `Night to ${UNTIL}?`
  return fitting(say(title, risk, 'Yes, start'), say(title, brief, 'Yes, start'), say(title, brief, 'Start'))
}
