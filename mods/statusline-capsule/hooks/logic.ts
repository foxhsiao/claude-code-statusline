import type { Checks, Info, Limit, Remote } from '../types'

export type Tone = 'ok' | 'warn' | 'bad' | 'dim'
export type Chip = { text: string; tone: Tone }

// The terminal capsule's Nerd Font glyphs. The apps' font has none of them, so there the capsules are SVG
// pills (pill.ts) instead.
export type Glyphs = {
  capL: string
  capR: string
  dir: string
  branch: string
  diff: string
  user: string
  h5: string
  d7: string
  logo: string
  // one per eighth of the context used, emptiest first
  ctx: string[]
  ciPass: string
  ciFail: string
  ciPending: string
}

export const NERD: Glyphs = {
  capL: '\u{e0b6}',
  capR: '\u{e0b4}',
  dir: '\u{f114}',
  branch: '\u{f062c}',
  diff: '\u{f0993}',
  user: '\u{f1a0}',
  h5: '\u{f017}',
  d7: '\u{f455}',
  logo: '\u{f14de}',
  ctx: [0xf0a9e, 0xf0a9f, 0xf0aa0, 0xf0aa1, 0xf0aa2, 0xf0aa3, 0xf0aa4, 0xf0aa5].map(c => String.fromCodePoint(c)),
  // circle-check, circle-x, refresh: these line up with the other icons; the plain U+25CF dot used before
  // drew below the text baseline in the terminal
  ciPass: '\u{f058}',
  ciFail: '\u{f057}',
  ciPending: '\u{f021}',
}

// claude-sonnet-5-5 -> Sonnet 5.5, claude-3-5-sonnet-20241022 -> Sonnet 3.5; anything else as is
const cap1 = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
export const modelName = (id: string) => {
  const base = id.replace(/\[.*\]$/, '').replace(/ \(.*/, '')
  const m =
    /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(base) ??
    /^claude-(\d+)(?:-(\d{1,2}))?-([a-z]+)(?:-\d{8})?$/.exec(base)
  if (!m) return base
  const [family, major, minor] = /^\d/.test(m[1]) ? [m[3], m[1], m[2]] : [m[1], m[2], m[3]]
  return `${cap1(family)} ${major}${minor ? `.${minor}` : ''}`
}

// what each alias points at today; the settings keep the alias, so this has to follow new releases by hand
export const ALIASES: Record<string, string> = {
  fable: 'claude-fable-5-2',
  opus: 'claude-opus-5-5',
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
}

// the advisorModel setting is an alias (fable) or a model id (claude-fable-5-2); null when unset
export const advisorName = (raw: unknown): string | null => {
  if (typeof raw !== 'string' || raw.trim() === '') return null
  const v = raw.trim()
  const id = ALIASES[v.toLowerCase()] ?? v
  return id.startsWith('claude-') ? modelName(id) : cap1(id)
}

// gh's statusCheckRollup mixes CheckRun (status/conclusion) and StatusContext (state)
export const rollup = (items: unknown): Checks => {
  if (!Array.isArray(items) || items.length === 0) return 'none'
  let isPending = false
  for (const raw of items) {
    const it = (raw ?? {}) as Record<string, unknown>
    const state = String(it.state ?? '').toUpperCase()
    const status = String(it.status ?? '').toUpperCase()
    const conclusion = String(it.conclusion ?? '').toUpperCase()
    if (['FAILURE', 'ERROR'].includes(state)) return 'fail'
    if (['FAILURE', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(conclusion)) {
      return 'fail'
    }
    if (state === 'PENDING' || state === 'EXPECTED') isPending = true
    if (status && status !== 'COMPLETED') isPending = true
  }
  return isPending ? 'pending' : 'pass'
}

// what the git capsule says about the PR and CI; nothing when there is nothing to say
export const chips = (r: Remote, g: Glyphs = NERD): Chip[] => {
  const out: Chip[] = []

  if (r.pr) {
    const { number: n, state, isDraft, checks } = r.pr
    if (state === 'MERGED') out.push({ text: `#${n} 已合併`, tone: 'ok' })
    else if (state === 'CLOSED') out.push({ text: `#${n} 已關閉`, tone: 'bad' })
    else out.push({ text: `#${n}${isDraft ? ' 草稿' : ''}`, tone: 'warn' })

    if (checks === 'pass') out.push({ text: g.ciPass, tone: 'ok' })
    else if (checks === 'fail') out.push({ text: g.ciFail, tone: 'bad' })
    else if (checks === 'pending') out.push({ text: g.ciPending, tone: 'warn' })
  } else if (r.branch !== r.defaultBranch && r.isInMain) {
    out.push({ text: `已進 ${r.defaultBranch}`, tone: 'ok' })
  }

  return out
}

// a branch that was never pushed: no upstream and nothing showing it left the machine. A PR or a landed
// commit proves it was pushed, even when the upstream is not set (or is gone after the branch was deleted).
export const isUnpushed = (r: Remote, hasUpstream: boolean): boolean =>
  !hasUpstream && r.branch !== r.defaultBranch && r.pr === null && !r.isInMain

// What another app (Herdr's status bar) needs to draw the same capsules: the display values the band derives,
// with icon names instead of Nerd Font glyphs, and the limits' raw reset times so it counts down at draw time.
export type SnapshotChip = { text: string; tone: Tone; icon?: 'ciPass' | 'ciFail' | 'ciPending' }
export type Snapshot = {
  v: 1
  terminal: string
  at: number
  acct: string | null
  model: string
  dir: string
  branch: string | null
  add: number
  del: number
  sync: string
  chips: SnapshotChip[]
  ctx: number | null
  h5: Limit | null
  d7: Limit | null
}

const NAMED: Glyphs = { ...NERD, ciPass: 'ciPass', ciFail: 'ciFail', ciPending: 'ciPending' }
const ICONS = new Set(['ciPass', 'ciFail', 'ciPending'])

// the remote parts only once they belong to the branch on screen, as the band draws them
export const remoteFor = (i: Info, loaded: Remote | null): Remote | null =>
  loaded !== null && i.branch !== null && loaded.branch === i.branch ? loaded : null

// commits not pushed / not pulled, or ↑新 for a branch never pushed; empty when in sync
export const syncText = (i: Info, r: Remote | null): string =>
  `${i.ahead > 0 ? `↑${i.ahead} ` : ''}${i.behind > 0 ? `↓${i.behind} ` : ''}${r !== null && isUnpushed(r, i.hasUpstream) ? '↑新 ' : ''}`

export const snapshot = (i: Info, loaded: Remote | null, terminal: string, at: number): Snapshot => {
  const r = remoteFor(i, loaded)
  return {
    v: 1,
    terminal,
    at,
    acct: i.acct,
    model: i.model,
    dir: i.dir,
    branch: i.branch,
    add: i.add,
    del: i.del,
    sync: syncText(i, r).trimEnd(),
    chips: (r === null ? [] : chips(r, NAMED)).map(c =>
      ICONS.has(c.text) ? { text: '', tone: c.tone, icon: c.text as SnapshotChip['icon'] } : c,
    ),
    ctx: i.ctx,
    h5: i.h5,
    d7: i.d7,
  }
}
