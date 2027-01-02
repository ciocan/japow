import { memo, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { LINES } from '../engine/fox-index'
import { choice, connect, places, riderName, type Friends } from '../engine/friends'
import { CREATE, invitation, SEATS, type Group, type Rider } from '../engine/friend-wire'
import { JACKETS, css, ownJacket } from '../engine/jackets'
import { GROUP_DOORS } from '../engine/stats'
import { shortcut } from '../engine/menu'
import { shownName } from '../engine/name'
import { nickname } from '../engine/nickname'
import { HIRAFU, RUSUTSU } from '../resorts'
import { FoxIcon } from './fox-buttons'
import { Japow } from './japow'
import { useVisit } from './use-visit'

const first = LINES.findIndex((l) => l.id === 'white')
const place = (i: number) => (LINES[i].resort === 'rusutsu' ? RUSUTSU : HIRAFU)
const points = (n: number) => n.toLocaleString('en')
const Mountain = memo(Japow)

function Jacket({ colour }: { colour: number }) {
  const [chest, sleeve] = JACKETS[colour]
  return (
    <svg className="jacket" viewBox="0 0 42 40" aria-hidden="true">
      <g stroke="#0f2250" strokeWidth="2" strokeLinejoin="round">
        <path d="M3 38v-4q0-9 13-11h10q13 2 13 11v4Z" fill={css(sleeve)} />
        <path d="M10 38v-7l5-6h12l5 6v7Z" fill={css(chest)} stroke="none" />
        <path d="M12 24Q4 19 9 9Q12 2 21 2t12 7q5 10-3 15l-9 5z" fill="#33456d" />
        <path d="M11 23q10 3 20 0l-2 7-8 3-8-3z" fill={css(chest)} />
        <path d="M7 13q13-5 28 0v5q-1 5-9 4l-5-3-5 3q-8 1-9-4Z" fill="#79d9ff" />
        <path d="M13 18l3-4m2 3 2-3" stroke="#edf9ff" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function Back({ onLeave }: { onLeave?: () => void }) {
  return onLeave ? (
    <button id="group-leave" type="button" className="group-back" {...shortcut('Escape')} onClick={onLeave}>
      Leave group
    </button>
  ) : (
    <a id="back" className="group-back" {...shortcut('Escape')} href="/">
      Back to Japow
    </a>
  )
}

function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="group-heading">
      <FoxIcon />
      <h1>{children}</h1>
    </div>
  )
}

function Line({ line, onPick, draw }: { line: number; onPick?: (i: number) => void; draw?: number }) {
  const l = LINES[line]
  const trees = l.trees?.[draw === undefined ? 0 : choice({ line, draw }).path]
  return (
    <div className="group-line">
      {onPick ? (
        <fieldset id="group-line">
          <label htmlFor="group-pick" className="field">
            {place(line).name} · Pick a line
          </label>
          <select
            id="group-pick"
            {...shortcut('L')}
            value={line}
            onChange={(e) => onPick(Number(e.currentTarget.value))}
          >
            {[RUSUTSU, HIRAFU].map((where) => (
              <optgroup key={where.map} label={where.name}>
                {LINES.map(
                  (l, i) =>
                    l.resort === where.map && (
                      <option key={l.id} value={i}>
                        {l.name} · {l.difficulty}
                      </option>
                    ),
                )}
              </optgroup>
            ))}
          </select>
        </fieldset>
      ) : (
        <>
          <span className="field">
            {place(line).name} · {l.difficulty}
          </span>
          <strong>{l.name}</strong>
        </>
      )}
      <p>
        {points(l.metres)} m · {l.drop} m drop · {trees && draw !== undefined ? trees + '% trees' : l.style}
      </p>
    </div>
  )
}

function Entry({ invite, onJoin }: { invite: string | null; onJoin: (client: Friends) => void }) {
  const [line, setLine] = useState(first),
    [name, setName] = useState(shownName),
    [wrong, setWrong] = useState('')
  const creating = invite === CREATE
  return (
    <div id="group-entry" className="group-layer group-photo">
      <Back />
      <form
        className="group-sheet"
        onSubmit={(e) => {
          e.preventDefault()
          if (!invite) return
          const checked = name.trim() ? nickname(name) : { name: '' }
          if (checked.name === undefined) {
            setWrong(checked.wrong)
            return
          }
          onJoin(connect(invite, line, ownJacket(), checked.name))
        }}
      >
        <Banner>{creating ? 'Ride with friends' : 'Join your friends'}</Banner>
        {invite === null ? (
          <>
            <p role="alert">This link is incomplete. Ask a friend to share it again.</p>
            <a className="group-main" id="group-new" href="/friends" {...shortcut('Enter')}>
              Create a group
            </a>
          </>
        ) : (
          <>
            <p className="intro">
              {creating
                ? 'Invite up to five friends to follow the fox.'
                : 'You have an invitation to a private fox run.'}{' '}
              Same turns, same jumps. Highest score at the finish wins.
            </p>
            {creating && <Line line={line} onPick={setLine} />}
            <label className="group-name">
              <span className="field">Your name · Optional</span>
              <input
                id="group-name"
                type="text"
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                placeholder="Ride without a name"
                value={name}
                {...shortcut('N')}
                onChange={(e) => {
                  setName(e.currentTarget.value)
                  setWrong('')
                }}
                aria-invalid={!!wrong}
              />
            </label>
            {wrong && <p role="alert">{wrong}</p>}
            <button className="group-main" id={GROUP_DOORS[creating ? 0 : 1]} type="submit" {...shortcut('Enter')}>
              {creating ? 'Create group' : 'Join group'}
            </button>
            <p className="group-note">
              {creating ? 'Share the link once your group opens.' : 'Only the riders with the link can join.'}
            </p>
          </>
        )}
      </form>
    </div>
  )
}

function Invite({ link }: { link: string }) {
  const [copied, setCopied] = useState(false),
    [manual, setManual] = useState(false),
    share = typeof navigator.share === 'function'
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!copied) return undefined
    const id = setTimeout(() => setCopied(false), 2400)
    return () => clearTimeout(id)
  }, [copied])
  useEffect(() => {
    if (manual) {
      field.current?.focus()
      field.current?.select()
    }
  }, [manual])
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setManual(true)
      field.current?.select()
    }
  }
  async function send() {
    try {
      await navigator.share({ title: 'Japow', text: 'Follow the fox with me in Japow', url: link })
    } catch (e) {
      if (!(e instanceof DOMException) || e.name !== 'AbortError') setManual(true)
    }
  }
  return (
    <div className="group-invite">
      {share && (
        <button className="group-alt" id="group-share" {...shortcut('S')} type="button" onClick={() => void send()}>
          Invite friends
        </button>
      )}
      <button
        className="group-alt"
        id="group-copy"
        {...shortcut('C')}
        type="button"
        onClick={() => void copy()}
        aria-live="polite"
      >
        <svg
          width="20"
          height="20"
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="m9 15 6-6m-7 2-3 3a4 4 0 0 0 5 5l3-3m3-3 3-3a4 4 0 0 0-5-5l-3 3" />
        </svg>
        {copied ? 'Link copied' : share ? 'Copy link' : 'Copy invite link'}
      </button>
      {manual && (
        <input
          ref={field}
          readOnly
          aria-label="Select and copy this invitation"
          value={link}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  )
}

const state = {
  waiting: 'Waiting',
  ready: 'Ready',
  riding: 'Riding',
  finished: 'Finished',
  out: 'Out',
  next: 'Next run',
}

function Roster({ group, me }: { group: Group; me: Rider }) {
  const waiting = group.phase === 'waiting'
  const people = waiting ? group.riders.map((rider) => ({ rider, place: 0 })) : places(group.riders)
  return (
    <ol id="group-riders" aria-label="Riders">
      {people.map(({ rider: r, place }) => (
        <li key={r.id} data-mine={r.id === me.id ? '' : undefined} data-status={r.status}>
          {place > 0 && <span className="position">{place}</span>}
          <Jacket colour={r.colour} />
          <div className="group-person">
            <bdi>{riderName(r)}</bdi>
            <span>
              {[r.id === me.id ? 'You' : '', r.id === group.host ? 'Host' : '', !r.connected ? 'Offline' : '']
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          {(r.status === 'riding' || r.status === 'finished') && <strong>{points(r.score)}</strong>}
          <span className="group-mark">
            {r.vote
              ? r.vote === 1
                ? 'Again'
                : 'New line'
              : r.status === 'riding'
                ? Math.min(99, Math.round((r.metres * 100) / LINES[group.line].metres)) + '%'
                : state[r.status]}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Wait({ client, group, me, link }: { client: Friends; group: Group; me: Rider; link: string }) {
  const { ready, online, trouble } = client.get()
  const host = me.id === group.host,
    here = group.riders.filter((r) => r.connected),
    set = here.filter((r) => r.status === 'ready').length
  const canStart = host && here.length >= 2 && set === here.length
  const myself = me.status === 'ready'
  const message = !online
    ? 'Reconnecting…'
    : trouble ||
      (!ready
        ? 'Loading the mountain…'
        : here.length < 2
          ? 'Invite at least one friend.'
          : canStart
            ? 'Everyone is ready.'
            : set === here.length
              ? 'Waiting for the host to start.'
              : 'Ready ' + set + ' of ' + here.length)
  return (
    <div id="group-wait" className="group-sheet group-pair">
      <div className="group-left">
        <Banner>Fox run</Banner>
        <Line
          line={group.line}
          draw={group.draw}
          onPick={host && online ? (data) => client.act({ type: 'pick', data }) : undefined}
        />
        <Invite link={link} />
        <p className="group-note">Anyone with the link can join.</p>
      </div>
      <div className="group-right">
        <h2>
          Riders{' '}
          <span>
            {here.length} / {SEATS}
          </span>
        </h2>
        <Roster group={group} me={me} />
        <output className="group-hint">{message}</output>
        {canStart ? (
          <button
            className="group-main"
            id="group-start"
            {...shortcut('Enter')}
            type="button"
            disabled={!online || !!trouble}
            onClick={() => client.act({ type: 'start' })}
          >
            Start together
          </button>
        ) : (
          <button
            className="group-main"
            id="group-ready"
            {...shortcut('Enter')}
            type="button"
            disabled={!ready || !online || !!trouble}
            aria-pressed={myself}
            onClick={() => client.act({ type: 'ready', data: myself ? 0 : 1 })}
          >
            {myself ? 'Undo ready' : 'Ready'}
          </button>
        )}
      </div>
    </div>
  )
}

function Seconds({ client, until }: { client: Friends; until: number }) {
  const read = () => Math.max(0, Math.ceil((until - client.live.now()) / 1000))
  const [left, setLeft] = useState(read)
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - client.live.now()) / 1000)))
    tick()
    const id = setInterval(tick, 100)
    return () => clearInterval(id)
  }, [client, until])
  return <span key={left}>{left}</span>
}

function Watch({ client, group, me }: { client: Friends; group: Group; me: Rider }) {
  const { card, online, ended } = client.get()
  const done = group.phase === 'results'
  const finishers = places(group.riders).filter((p) => p.place === 1)
  const title = done
    ? !finishers.length
      ? 'No finishers'
      : finishers.length > 1
        ? 'Tied for first'
        : finishers[0].rider.id === me.id
          ? 'You won!'
          : 'Final scores'
    : me.status === 'next'
      ? 'Next run'
      : me.status === 'out' || ended === 'out'
        ? 'Run ended'
        : 'You finished!'
  const votes = (n: number) => group.riders.filter((r) => r.connected && r.vote === n).length
  const onTrack = group.riders.filter((r) => r.status === 'riding').length
  return (
    <div id="group-score" className="group-sheet group-pair">
      <div className="group-left">
        <Banner>{title}</Banner>
        <p className="group-course">
          {LINES[group.line].name} · {place(group.line).name}
        </p>
        {card && me.status === 'finished' && (
          <div className="group-card">
            <p>
              <b>{card.accuracy}%</b> on track · <b>{card.birds}</b> {card.birds === 1 ? 'bird' : 'birds'}
            </p>
            <dl>
              {['Distance', 'Tracks', 'Carves', 'Tricks'].map((label, i) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{points(card.points[i])}</dd>
                </div>
              ))}
              {card.lost > 0 && (
                <div>
                  <dt>Falls</dt>
                  <dd>−{points(card.lost)}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
        {!done && (
          <output className="group-hint">
            {!online
              ? 'Reconnecting…'
              : me.status === 'next'
                ? 'Your friends are on the snow. Join them on the next run.'
                : me.status === 'riding'
                  ? 'Sending your result…'
                  : onTrack === 1
                    ? 'One rider still on the snow.'
                    : onTrack + ' riders still on the snow.'}
          </output>
        )}
        {!done && group.until - client.live.now() <= 61000 && (
          <p className="group-note">
            <Seconds client={client} until={group.until} /> s left to finish
          </p>
        )}
      </div>
      <div className="group-right">
        <h2>{done ? 'Results' : 'On the mountain'}</h2>
        <Roster group={group} me={me} />
        {done && (
          <>
            <output className="group-hint">
              {!online ? (
                'Reconnecting…'
              ) : group.until ? (
                <>
                  <Seconds client={client} until={group.until} /> s left to vote
                </>
              ) : (
                'Vote for the next run'
              )}
            </output>
            <div className="group-vote">
              <button
                type="button"
                className="group-alt"
                id="group-again"
                {...shortcut('R')}
                aria-pressed={me.vote === 1}
                disabled={!online}
                onClick={() => client.act({ type: 'vote', data: 1 })}
              >
                Ride again {votes(1) || ''}
              </button>
              <button
                type="button"
                className="group-alt"
                id="group-next"
                {...shortcut('N')}
                aria-pressed={me.vote === 2}
                disabled={!online}
                onClick={() => client.act({ type: 'vote', data: 2 })}
              >
                New line {votes(2) || ''}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Count({ client, group, me }: { client: Friends; group: Group; me: Rider }) {
  const total = Math.max(...group.riders.map((r) => r.order + 1))
  return (
    <div id="group-count" className="group-layer" aria-live="polite">
      <button
        id="group-stop"
        type="button"
        className="group-back"
        {...shortcut('Escape')}
        onClick={() => client.finish()}
      >
        End my run
      </button>
      <div>
        <p>{LINES[group.line].name}</p>
        <strong>
          <Seconds client={client} until={client.start} />
        </strong>
        <p>
          Start {me.order + 1} of {total}
        </p>
      </div>
    </div>
  )
}

function LiveScore({ client, group, me }: { client: Friends; group: Group; me: Rider }) {
  const { online } = client.get()
  const racing = group.riders.filter((r) => r.status === 'riding' || r.status === 'finished')
  const ahead = racing.filter((r) => r.score > me.score).length
  return (
    <div id="group-live" className="pointer-events-none fixed text-white">
      {!online ? (
        'Reconnecting…'
      ) : (
        <>
          <svg viewBox="0 0 24 20" fill="currentColor" width="18" aria-hidden="true">
            <circle cx="8" cy="5" r="4" />
            <circle cx="17" cy="6" r="3" />
            <path d="M1 18v-3a7 5 0 0 1 14 0v3zm16 0v-3q0-3-3-4 9-2 9 5v2z" />
          </svg>
          <span>
            {ahead + 1} / {racing.length}
          </span>
          {group.until - client.live.now() <= 61000 && (
            <b>
              <Seconds client={client} until={group.until} /> s
            </b>
          )}
        </>
      )}
    </div>
  )
}

function Room({ client, leave }: { client: Friends; leave: () => void }) {
  const { group, me, ready, riding, ended, error } = useSyncExternalStore(client.subscribe, client.get, client.get)
  const link = group ? location.origin + '/friends#' + group.key : ''
  useEffect(() => {
    if (link && location.href !== link) history.replaceState(history.state, '', link)
  }, [link])
  if (error || !group || !me) {
    return (
      <div className="group-layer group-photo">
        <Back onLeave={leave} />
        <div className="group-sheet">
          <Banner>Fox run</Banner>
          <output>{error?.message ?? 'Connecting…'}</output>
          {error?.reload ? (
            <button
              id="group-reload"
              type="button"
              className="group-main"
              {...shortcut('Enter')}
              onClick={() => location.reload()}
            >
              Reload Japow
            </button>
          ) : error ? (
            <button id="group-back" type="button" className="group-main" {...shortcut('Enter')} onClick={leave}>
              Go back
            </button>
          ) : null}
        </div>
      </div>
    )
  }
  const waiting = group.phase === 'waiting'
  const going = group.phase === 'riding' && me.status === 'riding' && !ended
  return (
    <>
      {(waiting || going) && <Mountain key={group.number} friends={client} real={place(group.line)} />}
      {going ? (
        riding ? (
          <LiveScore client={client} group={group} me={me} />
        ) : (
          <Count client={client} group={group} me={me} />
        )
      ) : (
        <div className={'group-layer' + (!waiting || !ready ? ' group-photo' : '')}>
          <Back onLeave={leave} />
          {waiting ? (
            <Wait client={client} group={group} me={me} link={link} />
          ) : (
            <Watch client={client} group={group} me={me} />
          )}
        </div>
      )}
    </>
  )
}

function watchInvite(refresh: () => void) {
  window.addEventListener('hashchange', refresh)
  return () => window.removeEventListener('hashchange', refresh)
}

export function FriendsPage() {
  useVisit('friends')
  const key = useSyncExternalStore(
    watchInvite,
    () => invitation(location.hash),
    () => undefined,
  )
  const [client, setClient] = useState<Friends>()
  useEffect(() => {
    if (!client) return undefined
    client.live.start()
    const hide = (e: PageTransitionEvent) => {
      if (!e.persisted) client.leave()
    }
    window.addEventListener('pagehide', hide)
    return () => {
      window.removeEventListener('pagehide', hide)
      client.leave()
    }
  }, [client])
  const leave = () => {
    if (!client?.get().error || client.get().group) {
      history.replaceState(history.state, '', '/friends')
    }
    setClient(undefined)
  }
  return (
    <div id="friends">
      {client ? (
        <Room client={client} leave={leave} />
      ) : key !== undefined ? (
        <Entry invite={key} onJoin={setClient} />
      ) : (
        <div className="group-layer group-photo" />
      )}
    </div>
  )
}
