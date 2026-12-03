'use client'

import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent, type DragEvent, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FILE_ACCEPT, MAX_MESSAGE_CHARS } from '@/modules/chat/lib/constants'
import { filesProblem } from '@/modules/chat/lib/text'
import { splitMessage, type ChatProduct } from '@/modules/chat/lib/product-links'
import type { ClientMessage } from '@/modules/chat/lib/serialise'
import type { ChatSlots } from '@/modules/chat/lib/slots'

// The pieces every chat surface shares: the visitor's widget, the admin bubble
// on the site and the inbox tab. Colours are the site's own tokens throughout,
// so it follows the theme in light and dark without a palette of its own.

// Every class here carries the cch- prefix on purpose: core publishes global
// utility classes (.hide-mobile and friends hide the element outright at that
// breakpoint), and an unprefixed name collided with one - the whole chat, open
// window included, vanished on phones.
export const CHAT_CSS = `
.cch-root{font:inherit;font-size:15px;line-height:1.4;color:var(--color-text)}
.cch-root *{box-sizing:border-box}
.cch-root button{font:inherit;cursor:pointer}
.cch-root :focus-visible{outline:2px solid var(--color-border-focus);outline-offset:2px}
.cch-dock{position:fixed;bottom:calc(20px + var(--cactus-bottom-bar-offset,0px));z-index:2147483000;display:flex;flex-direction:column;gap:10px;max-width:calc(100vw - 32px)}
.cch-dock{pointer-events:none}
.cch-dock>:not(.cch-peeks),.cch-peek,.cch-peek-x{pointer-events:auto}
.cch-dock.right{right:20px;align-items:flex-end}
.cch-dock.left{left:20px;align-items:flex-start}
.cch-dock{transition:transform 240ms ease-out}
html[data-cch-cart=side] .cch-dock{transform:translateX(var(--cch-cart-x,0px))}
html[data-cch-cart=bottom] .cch-dock{transform:translateY(calc(var(--cch-cart-y,0px) * -1))}
html[data-cch-cart=full] .cch-dock{display:none}
.cch-launcher{display:inline-flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:12px 18px;background:var(--color-primary);color:var(--color-on-primary);font-weight:600;box-shadow:0 6px 20px rgba(0,0,0,.18)}
.cch-launcher:hover{background:var(--color-primary-hover)}
.cch-badge{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--color-destructive);color:var(--color-on-destructive,#fff);font-size:12px;display:inline-flex;align-items:center;justify-content:center}
.cch-peeks{display:flex;flex-direction:column;gap:8px;width:max-content;max-width:min(300px,100%)}
.cch-dock.right .cch-peeks{align-items:flex-end}
.cch-dock.left .cch-peeks{align-items:flex-start}
.cch-peek{position:relative;text-align:left;border:1px solid var(--color-border);border-radius:14px;padding:10px 32px 10px 12px;background:var(--color-surface);color:var(--color-text);box-shadow:0 6px 20px rgba(0,0,0,.14);width:auto;max-width:100%}
.cch-peek strong{display:block;font-size:13px;margin-bottom:2px}
.cch-peek span{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.cch-peek-x{position:absolute;top:4px;right:4px;border:0;background:transparent;color:var(--color-text-muted);width:24px;height:24px;border-radius:999px}
.cch-panel{width:370px;max-width:100%;height:min(580px,calc(100vh - 110px - var(--cactus-bottom-bar-offset,0px)));display:flex;flex-direction:column;background:var(--color-surface);border:1px solid var(--color-border);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.22);overflow:hidden}
@media (max-width:480px){.cch-dock{bottom:calc(12px + var(--cactus-bottom-bar-offset,0px))}.cch-dock.right{right:12px}.cch-dock.left{left:12px}.cch-panel{width:calc(100vw - 24px);height:calc(100vh - 90px - var(--cactus-bottom-bar-offset,0px))}}
@media (max-width:640px){.cch-dock.cch-no-launcher-mobile .cch-launcher{display:none}}
.cch-head{display:flex;align-items:center;gap:8px;padding:12px 14px;background:var(--color-primary);color:var(--color-on-primary)}
.cch-head h2{flex:1;margin:0;font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}
.cch-head button{display:inline-flex;align-items:center;justify-content:center;border:0;background:transparent;color:inherit;padding:4px 8px;border-radius:8px}
.cch-head button:hover{background:rgba(255,255,255,.15)}
.cch-avail{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--color-border-strong);background:var(--color-surface);color:var(--color-text);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:600;flex:none}
.cch-avail-dot{width:8px;height:8px;border-radius:999px;background:var(--color-text-muted)}
.cch-avail.on .cch-avail-dot{background:var(--color-success)}
.cch-avail.dark{background:transparent;border-color:currentColor;color:inherit}
.cch-avail.dark .cch-avail-dot{background:currentColor;opacity:.5}
.cch-avail.dark.on .cch-avail-dot{background:var(--color-success-bg);opacity:1}
.cch-avail:disabled{opacity:.6;cursor:default}
.cch-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:var(--color-bg-subtle)}
.cch-msg{max-width:82%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere}
.cch-msg.mine{align-self:flex-end;background:var(--color-primary);color:var(--color-on-primary);border-bottom-right-radius:4px}
.cch-msg.theirs{align-self:flex-start;background:var(--color-surface);border:1px solid var(--color-border);border-bottom-left-radius:4px}
.cch-msg.mine a{color:inherit}
.cch-meta{font-size:12px;color:var(--color-text-muted);margin:0 4px}
.cch-meta.mine{align-self:flex-end}
.cch-time{font-size:11px;color:var(--color-text-muted);margin:-4px 4px 0}
.cch-time.mine{align-self:flex-end}
.cch-system{align-self:center;font-size:12px;color:var(--color-text-muted);text-align:center}
.cch-msg a.cch-product{display:flex;align-items:center;gap:10px;margin:6px 0;padding:8px;min-width:min(240px,100%);border:1px solid var(--color-border);border-radius:10px;background:var(--color-surface);color:var(--color-text);text-decoration:none;white-space:normal}
.cch-msg a.cch-product:hover{border-color:var(--color-border-strong)}
.cch-product img{flex:none;width:56px;height:56px;border-radius:6px;object-fit:cover;border:1px solid var(--color-border)}
.cch-product-words{display:flex;flex-direction:column;min-width:0;gap:2px}
.cch-product-words strong{font-weight:600;text-decoration:underline}
.cch-product-opts{font-size:13px;color:var(--color-text-secondary)}
.cch-product-price{font-size:14px;font-weight:600}
.cch-product-delivery{font-size:13px;color:var(--color-text-secondary)}
.cch-file{display:block;margin-top:6px}
.cch-file img{display:block;max-width:220px;max-height:220px;border-radius:8px}
.cch-contact{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:8px 14px;background:var(--color-surface);border-bottom:1px solid var(--color-border);font-size:13px;flex:none;position:sticky;top:0;z-index:1}
.cch-contact.form{flex-direction:column;align-items:stretch;gap:8px}
.cch-contact p{margin:0}
.cch-contact-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.cch-contact-item{display:inline-flex;align-items:center;gap:2px;max-width:100%;min-width:0}
.cch-contact-value{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--color-text)}
.cch-contact-edit{display:inline-flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--color-text-muted);padding:4px;border-radius:6px;cursor:pointer}
.cch-contact-edit:hover{background:var(--color-bg-subtle);color:var(--color-text)}
.cch-contact-add{border:0;background:transparent;color:var(--color-text-muted);padding:0;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer}
.cch-card{background:var(--color-surface);border:1px solid var(--color-border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}
.cch-card p{margin:0}
.cch-row{display:flex;gap:8px;flex-wrap:wrap}
.cch-btn{border:1px solid var(--color-border-strong);background:var(--color-surface);color:var(--color-text);border-radius:8px;padding:6px 12px}
.cch-btn:hover{background:var(--color-bg-subtle)}
.cch-btn.primary{background:var(--color-primary);border-color:var(--color-primary);color:var(--color-on-primary)}
.cch-btn.primary:hover{background:var(--color-primary-hover)}
.cch-btn.danger{color:var(--color-destructive);border-color:var(--color-destructive-border)}
.cch-btn:disabled{opacity:.55;cursor:default}
.cch-input{width:100%;border:1px solid var(--color-border-strong);background:var(--color-surface);color:var(--color-text);border-radius:8px;padding:8px 10px;font:inherit;font-size:16px}
.cch-input::placeholder{color:var(--color-text-muted)}
.cch-composer{border-top:1px solid var(--color-border);background:var(--color-surface);padding:8px;display:flex;flex-direction:column;gap:6px}
.cch-composer-row{display:flex;align-items:flex-end;gap:6px}
.cch-composer textarea{flex:1;resize:none;max-height:120px;min-height:40px}
.cch-modal-back{position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}
.cch-modal{background:var(--color-surface);color:var(--color-text);border:1px solid var(--color-border);border-radius:12px;padding:16px;width:100%;max-width:360px;display:flex;flex-direction:column;gap:10px;box-shadow:0 12px 40px rgba(0,0,0,.3)}
.cch-modal h3{margin:0;font-size:16px;font-weight:600;color:inherit}
.cch-modal p{margin:0}
.cch-field-label{font-size:13px;font-weight:600;color:var(--color-text);padding:0}
.cch-notif{border:0;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:8px;min-width:0}
.cch-notif-kind{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;padding:8px 0;border-top:1px solid var(--color-border)}
.cch-notif-name{flex:1 1 100%;font-size:14px}
.cch-notif-check{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--color-text-secondary)}
.cch-notif-check:has(input:disabled){opacity:.6}
.cch-icon{border:0;background:transparent;color:var(--color-text-secondary);width:38px;height:38px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;flex:none}
.cch-icon:hover{background:var(--color-bg-subtle)}
.cch-send{background:var(--color-primary);color:var(--color-on-primary)}
.cch-send:hover{background:var(--color-primary-hover)}
.cch-chips{display:flex;flex-wrap:wrap;gap:6px}
.cch-chip{display:inline-flex;align-items:center;gap:4px;font-size:12px;border:1px solid var(--color-border);border-radius:999px;padding:2px 4px 2px 10px;background:var(--color-bg-subtle)}
.cch-chip button{border:0;background:transparent;color:var(--color-text-muted)}
.cch-error{font-size:13px;color:var(--color-destructive)}
.cch-muted{font-size:13px;color:var(--color-text-muted)}
.cch-list{flex:1;overflow-y:auto;background:var(--color-surface)}
.cch-item{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--color-border);background:transparent;color:var(--color-text);padding:10px 14px}
.cch-item:hover,.cch-item.active{background:var(--color-bg-subtle)}
.cch-item-top{display:flex;justify-content:space-between;gap:8px;font-weight:600}
.cch-item-top time{font-weight:400;font-size:12px;color:var(--color-text-muted);flex:none}
.cch-item-preview{font-size:13px;color:var(--color-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cch-item-tags{display:inline-flex;gap:4px;flex:none}
.cch-tag{font-size:11px;font-weight:600;border:1px solid var(--color-border-strong);border-radius:999px;padding:1px 8px;color:var(--color-text-secondary);background:var(--color-surface)}
.cch-meta .cch-tag{display:inline-block;margin-left:6px;padding:0 6px;line-height:16px;vertical-align:middle}
.cch-slot{display:flex;flex-wrap:wrap;gap:6px;max-width:82%}
.cch-slot.theirs{align-self:flex-start}
.cch-slot.mine{align-self:flex-end}
.cch-tabs{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid var(--color-border);background:var(--color-surface)}
.cch-visitor{display:flex;flex-direction:column;gap:6px;font-size:14px}
.cch-visitor p{margin:0}
.cch-visitor h3{margin:8px 0 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--color-text-secondary)}
.cch-visitor a{color:var(--color-primary)}
.cch-presence{display:inline-block;width:8px;height:8px;border-radius:999px;background:var(--color-text-muted);margin-right:6px;vertical-align:middle}
.cch-presence.on{background:var(--color-success)}
.cch-cart,.cch-trail{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.cch-cart li,.cch-trail li{display:flex;justify-content:space-between;gap:8px;min-width:0}
.cch-cart li span:first-child,.cch-trail li a{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.cch-cart-total{border-top:1px solid var(--color-border);padding-top:4px;font-weight:600}
.cch-trail time{flex:none}
.cch-about{border-bottom:1px solid var(--color-border);background:var(--color-surface)}
.cch-about summary{cursor:pointer;padding:6px 14px;font-size:13px;color:var(--color-text-secondary)}
.cch-about[open] summary{border-bottom:1px solid var(--color-border)}
.cch-about .cch-visitor{padding:10px 14px;max-height:240px;overflow-y:auto}
.cch-item.unread .cch-item-name::before{content:'';display:inline-block;width:8px;height:8px;border-radius:999px;background:var(--color-primary);margin-right:6px;vertical-align:middle}
.cch-item-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cch-item-name .cch-presence{margin-right:6px}
.cch-item.unread .cch-item-preview{color:var(--color-text);font-weight:600}
.cch-item-preview em{font-style:normal;color:var(--color-primary)}
.cch-count{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--color-primary);color:var(--color-on-primary);font-size:12px;font-weight:600;display:inline-flex;align-items:center;justify-content:center}
.cch-wait{display:inline-block;margin-top:4px;font-size:11px;font-weight:600;border-radius:999px;padding:1px 8px;background:var(--color-warning-bg);color:var(--color-text);border:1px solid var(--color-border)}
.cch-typing{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--color-text-secondary);padding:6px 12px;border-radius:14px;background:var(--color-surface);border:1px solid var(--color-border)}
.cch-dots{display:inline-flex;gap:3px}
.cch-dots i{width:6px;height:6px;border-radius:999px;background:currentColor;opacity:.35;animation:cch-dot 1.2s infinite ease-in-out}
.cch-dots i:nth-child(2){animation-delay:.2s}
.cch-dots i:nth-child(3){animation-delay:.4s}
@keyframes cch-dot{0%,80%,100%{opacity:.35;transform:none}40%{opacity:1;transform:translateY(-2px)}}
.cch-receipt{margin-top:-4px}
.cch-jump{position:sticky;bottom:4px;align-self:center;display:inline-flex;align-items:center;gap:6px;border:0;border-radius:999px;padding:6px 12px;background:var(--color-primary);color:var(--color-on-primary);font-size:13px;font-weight:600;box-shadow:0 4px 14px rgba(0,0,0,.18)}
.cch-jump:hover{background:var(--color-primary-hover)}
.cch-composer.dragging{outline:2px dashed var(--color-primary);outline-offset:-4px}
.cch-spinner{width:16px;height:16px;border-radius:999px;border:2px solid currentColor;border-right-color:transparent;animation:cch-spin .8s linear infinite}
@keyframes cch-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.cch-dots i,.cch-spinner{animation:none}.cch-dots i{opacity:.7}}
.cch-banner{padding:6px 14px;font-size:13px;border-bottom:1px solid var(--color-border);background:var(--color-warning-bg);color:var(--color-text)}
.cch-head .cch-back-count{margin-left:4px}
.cch-search{margin:8px 10px 0;width:calc(100% - 20px);padding:6px 10px}
.cch-inbox{display:flex;border:1px solid var(--color-border);border-radius:12px;overflow:hidden;height:calc(100vh - 220px);min-height:420px;background:var(--color-surface)}
.cch-inbox-side{width:320px;max-width:40%;display:flex;flex-direction:column;border-right:1px solid var(--color-border);min-width:0;background:var(--color-surface)}
.cch-inbox-main{flex:1;display:flex;flex-direction:column;min-width:0;background:var(--color-bg-subtle)}
.cch-inbox-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:10px;border-bottom:1px solid var(--color-border)}
.cch-inbox-tabs .cch-btn{padding:5px 10px;font-size:14px}
.cch-inbox-empty{margin:auto;padding:24px;text-align:center}
@media (max-width:720px){.cch-inbox{height:calc(100dvh - 170px)}.cch-inbox-side{width:100%;max-width:none;border-right:0}.cch-inbox[data-pane=main] .cch-inbox-side{display:none}.cch-inbox:not([data-pane=main]) .cch-inbox-main{display:none}}
`

const noSubscribe = () => () => {}

/** The bubble and its panel, mounted on <body> rather than where the block was
 *  placed. The block lives in the header, and a header can hide, fade or stack
 *  what is inside it - core's "hide what scrolls away" marks a zero-height box in
 *  the top strip as away and sets visibility:hidden on it, which a fixed child
 *  inherits, so the chat opened invisibly on phones once the page had scrolled.
 *  On <body> nothing the header does can reach it. Nothing renders on the server:
 *  the bubble is fixed to the screen, so it was never part of the page's layout. */
export function BodyPortal({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false)
  return mounted ? createPortal(children, document.body) : null
}

/** Wraps a component another module put in one of Live chat's slots
 *  (lib/slots.ts). One that throws while drawing is dropped, quietly, and the
 *  chat carries on: a visitor's chat is worth more than somebody's button. */
export class SlotBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(error: unknown) {
    console.error('[chat] a component another module added to the chat failed, so it is left out', error)
  }

  override render() {
    return this.state.failed ? null : this.props.children
  }
}

export function ChatStyles() {
  return <style dangerouslySetInnerHTML={{ __html: CHAT_CSS }} />
}

export function timeLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  return sameDay
    ? date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** The time on a single message: just the clock today, date and clock before. */
export function messageTime(iso: string): string {
  const date = new Date(iso)
  const clock = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (date.toDateString() === new Date().toDateString()) return clock
  return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${clock}`
}

export async function readError(res: Response): Promise<string> {
  const json = (await res.json().catch(() => null)) as { error?: string } | null
  return json?.error ?? 'Something went wrong. Please try again.'
}

/** Two runs of messages as one, by id, oldest first - whichever order a reply
 *  and a poll carrying the same message came back in. */
export function mergeMessages(prev: ClientMessage[], incoming: ClientMessage[]): ClientMessage[] {
  if (incoming.length === 0) return prev
  const known = new Set(prev.map((m) => m.id))
  const added = incoming.filter((m) => !known.has(m.id))
  if (added.length === 0) return prev
  return [...prev, ...added].sort((a, b) => a.id - b.id)
}

/** "Sam is typing…", with three dots that breathe (still for anybody who asked
 *  for less motion). */
export function TypingNote({ who }: { who: string }) {
  return (
    <div className="cch-typing" role="status">
      <span className="cch-dots" aria-hidden="true"><i /><i /><i /></span>
      {who ? `${who} is typing…` : 'Typing…'}
    </div>
  )
}

const STUCK_PX = 48

/** Messages in order, oldest first. `mine` says which side is drawn on the
 *  right: the visitor's own words in their widget, ours in the admin's.
 *
 *  It follows the newest message while the reader is at the bottom, and leaves
 *  them be when they have scrolled up to read something - with a button to
 *  jump down when something new arrives meanwhile. Pictures that finish loading
 *  after the scroll keep the bottom in view too. */
export function MessageList({
  messages,
  mine,
  intro,
  children,
  theirName,
  receipt,
  productActions: ProductActions = null,
}: {
  messages: ClientMessage[]
  mine: 'visitor' | 'agent'
  intro?: string | null
  children?: React.ReactNode
  /** What to call the visitor on the team's side. */
  theirName?: string
  /** A small line under one message: "Seen", "Sent". */
  receipt?: { id: number; text: string } | null
  /** Another module's buttons under a message drawn with product cards
   *  (lib/slots.ts). The visitor's widget only. */
  productActions?: ChatSlots['productActions']
}) {
  const body = useRef<HTMLDivElement>(null)
  const stuck = useRef(true)
  const newest = useRef(0)
  const drawnLast = useRef(0)
  const [atBottom, setAtBottom] = useState(true)
  const [seenId, setSeenId] = useState(0)
  const last = messages[messages.length - 1]
  const lastId = last?.id ?? 0
  const lastMine = last?.sender === mine

  const toBottom = useCallback(() => {
    const el = body.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    stuck.current = true
  }, [])

  useEffect(() => { newest.current = lastId }, [lastId])

  // Every render may have added something (a message, a card, "typing…"): stay
  // at the bottom if that is where the reader was, or if they just sent it.
  useLayoutEffect(() => {
    const grew = lastId !== drawnLast.current
    drawnLast.current = lastId
    if (stuck.current || (grew && lastMine)) toBottom()
  })

  function onScroll() {
    const el = body.current
    if (!el) return
    const at = el.scrollHeight - el.scrollTop - el.clientHeight < STUCK_PX
    stuck.current = at
    setAtBottom(at)
    if (at) setSeenId(newest.current)
  }

  const showJump = !atBottom && lastId > seenId && !lastMine && last?.sender !== 'system'

  return (
    <div className="cch-body" role="log" aria-live="polite" ref={body} onScroll={onScroll}>
      {intro ? <div className="cch-msg theirs">{intro}</div> : null}
      {messages.map((m, i) => {
        if (m.sender === 'system') return <div key={m.id} className="cch-system">{m.body}</div>
        const isMine = m.sender === mine
        const prev = messages[i - 1]
        const showMeta = !prev || prev.sender !== m.sender || (prev.authorName ?? '') !== (m.authorName ?? '') || new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() > 5 * 60_000
        const who = m.sender === 'visitor' ? (mine === 'visitor' ? 'You' : (theirName || 'Visitor')) : (m.authorName ?? 'Us')
        const products = ProductActions ? Object.values(m.products ?? {}) : []
        return (
          <div key={m.id} style={{ display: 'contents' }}>
            {showMeta ? <div className={`cch-meta${isMine ? ' mine' : ''}`}>{who}{m.label ? <span className="cch-tag">{m.label}</span> : null}</div> : null}
            <div className={`cch-msg ${isMine ? 'mine' : 'theirs'}`}>
              <MessageText text={m.body} products={m.products ?? {}} sameTab={mine === 'visitor'} />
              {m.attachments.map((a) => (
                <a key={a.id} className="cch-file" href={a.url} target="_blank" rel="noopener noreferrer">
                  {a.contentType.startsWith('image/') && !a.contentType.includes('heic')
                    // eslint-disable-next-line @next/next/no-img-element -- a private, signed file; next/image cannot optimise it
                    ? <img src={a.url} alt={a.filename} loading="lazy" onLoad={() => { if (stuck.current) toBottom() }} />
                    : <>📎 {a.filename}</>}
                </a>
              ))}
            </div>
            {ProductActions && products.length > 0 ? (
              <div className={`cch-slot ${isMine ? 'mine' : 'theirs'}`}>
                <SlotBoundary><ProductActions products={products} /></SlotBoundary>
              </div>
            ) : null}
            <div className={`cch-time${isMine ? ' mine' : ''}`}><time dateTime={m.createdAt} title={new Date(m.createdAt).toLocaleString('en-GB')}>{messageTime(m.createdAt)}</time></div>
            {receipt && receipt.id === m.id ? <div className={`cch-meta cch-receipt${isMine ? ' mine' : ''}`}>{receipt.text}</div> : null}
          </div>
        )
      })}
      {children}
      {showJump ? (
        <button type="button" className="cch-jump" onClick={toBottom}>
          New message
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7" /></svg>
        </button>
      ) : null}
    </div>
  )
}

/** A message's words, with `[name](address)` drawn as a link and a product
 *  page drawn as the product - picture, name, price - the way the Unified Inbox
 *  shows one. Elements, never markup, so nothing in a message can be anything
 *  but text, an anchor or a card built from the shop's own data. */
function MessageText({ text, products, sameTab }: { text: string; products: Readonly<Record<string, ChatProduct>>; sameTab: boolean }) {
  return (
    <>
      {splitMessage(text, products).map((part, i) => {
        if (typeof part === 'string') return <span key={i}>{part}</span>
        if ('label' in part) return <a key={i} href={part.url} {...linkTarget(part.url, sameTab)}>{part.label}</a>
        return <ProductCard key={i} product={part.product} sameTab={sameTab} />
      })}
    </>
  )
}

/** Where a link in a message opens. In the visitor's own widget, a page of
 *  this site opens in the same tab - the chat reopens itself on the next page,
 *  so nothing is lost - and only an address off the site gets a new tab. On the
 *  team's side every link gets a new tab, so the inbox stays where it was. */
function linkTarget(url: string, sameTab: boolean): { target?: string; rel?: string } {
  if (sameTab && isThisSite(url)) return {}
  return { target: '_blank', rel: 'noopener noreferrer' }
}

function isThisSite(url: string): boolean {
  if (typeof window === 'undefined') return url.startsWith('/') && !url.startsWith('//')
  try {
    return new URL(url, window.location.href).origin === window.location.origin
  } catch {
    return false
  }
}

function ProductCard({ product, sameTab }: { product: ChatProduct; sameTab: boolean }) {
  return (
    <a className="cch-product" href={product.url} {...linkTarget(product.url, sameTab)}>
      {product.imageUrl
        // eslint-disable-next-line @next/next/no-img-element -- a picture inside a chat bubble on any site; next/image needs its host configured
        ? <img src={product.imageUrl} alt="" width={56} height={56} loading="lazy" />
        : null}
      <span className="cch-product-words">
        <strong>{product.name}</strong>
        {product.options ? <span className="cch-product-opts">{product.options}</span> : null}
        {product.price ? <span className="cch-product-price">{product.price}</span> : null}
        {product.delivery
          ? <span className="cch-product-delivery">Delivery: {product.delivery.label} - {product.delivery.price}</span>
          : null}
      </span>
    </a>
  )
}

// What was typed and not sent yet, per chat, for this tab: switching to another
// chat and back, or the window being shut and opened, loses nothing.
const DRAFT_PREFIX = 'cactus-chat-draft:'
function readDraft(key: string | undefined): string {
  if (!key || typeof window === 'undefined') return ''
  try { return sessionStorage.getItem(DRAFT_PREFIX + key) ?? '' } catch { return '' }
}
function writeDraft(key: string | undefined, value: string) {
  if (!key) return
  try {
    if (value) sessionStorage.setItem(DRAFT_PREFIX + key, value)
    else sessionStorage.removeItem(DRAFT_PREFIX + key)
  } catch { /* the draft just lasts as long as the box */ }
}

const COMPOSER_MAX_PX = 140

/** The writing box: words, up to a few files (picked, pasted or dropped), Enter
 *  to send, Shift+Enter for a new line. The box stays usable while a message
 *  goes, and anything typed meanwhile is kept. */
export function Composer({
  onSend,
  disabled,
  placeholder,
  allowFiles = true,
  autoFocus,
  draftKey,
  onTyping,
}: {
  onSend: (body: string, files: File[]) => Promise<boolean>
  disabled?: boolean
  placeholder?: string
  allowFiles?: boolean
  autoFocus?: boolean
  /** Keeps the unsent words for this tab under this name. */
  draftKey?: string
  /** Called as they type, so the other side can be told. */
  onTyping?: () => void
}) {
  const [body, setBodyState] = useState(() => readDraft(draftKey))
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  const setBody = useCallback((next: string | ((cur: string) => string)) => {
    setBodyState((cur) => {
      const value = typeof next === 'function' ? next(cur) : next
      writeDraft(draftKey, value)
      return value
    })
  }, [draftKey])

  // Grows with what is typed, up to a few lines, then scrolls.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight + 2, COMPOSER_MAX_PX)}px`
  }, [body])

  function addFiles(picked: File[]) {
    if (!allowFiles || picked.length === 0) return
    const next = [...files, ...picked]
    setFiles(next)
    setError(filesProblem(next) ?? '')
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (busy || disabled) return
    if (!body.trim() && files.length === 0) return
    const problem = filesProblem(files)
    if (problem) { setError(problem); return }
    const sentText = body
    const sentFiles = files
    setBusy(true)
    setError('')
    const ok = await onSend(sentText.trim(), sentFiles).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'That did not send. Please try again.')
      return false
    })
    if (ok) {
      // Only what went: anything typed while it was on its way stays put.
      setBody((cur) => (cur === sentText ? '' : cur.startsWith(sentText) ? cur.slice(sentText.length).replace(/^\s+/, '') : cur))
      setFiles((cur) => cur.filter((f) => !sentFiles.includes(f)))
      box.current?.focus()
    }
    setBusy(false)
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void submit()
    }
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    if (!allowFiles) return
    const pasted = Array.from(e.clipboardData.files)
    if (pasted.length === 0) return
    // A screenshot pasted in is a file to send, not text to type.
    if (!e.clipboardData.getData('text')) e.preventDefault()
    addFiles(pasted)
  }

  function onDrop(e: DragEvent<HTMLFormElement>) {
    setDragging(false)
    if (!allowFiles || e.dataTransfer.files.length === 0) return
    e.preventDefault()
    addFiles(Array.from(e.dataTransfer.files))
  }

  return (
    <form
      className={`cch-composer${dragging ? ' dragging' : ''}`}
      onSubmit={submit}
      onDragOver={(e) => { if (allowFiles && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }}
      onDrop={onDrop}
    >
      {files.length > 0 ? (
        <div className="cch-chips">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="cch-chip">
              {f.name}
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      {error ? <div className="cch-error" role="alert">{error}</div> : null}
      <div className="cch-composer-row">
        {allowFiles ? (
          <>
            <input
              ref={picker}
              type="file"
              multiple
              accept={FILE_ACCEPT}
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
            <button type="button" className="cch-icon" aria-label="Attach a file" title="Attach a file" disabled={disabled} onClick={() => picker.current?.click()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
            </button>
          </>
        ) : null}
        <textarea
          ref={box}
          className="cch-input"
          rows={1}
          value={body}
          maxLength={MAX_MESSAGE_CHARS}
          placeholder={placeholder ?? 'Type a message…'}
          aria-label="Message"
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={(e) => {
            setBody(e.target.value)
            if (e.target.value.trim()) onTyping?.()
          }}
          onKeyDown={onKey}
          onPaste={onPaste}
        />
        <button type="submit" className="cch-icon cch-send" aria-label={busy ? 'Sending' : 'Send'} title="Send" disabled={disabled || busy || (!body.trim() && files.length === 0)}>
          {busy
            ? <span className="cch-spinner" aria-hidden="true" />
            : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4 20-7z" /></svg>}
        </button>
      </div>
    </form>
  )
}

/** Posts a message as multipart when files go with it, JSON otherwise. */
export function messageRequest(fields: Record<string, string | null | undefined>, files: File[], headers: Record<string, string> = {}): RequestInit {
  if (files.length > 0) {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v)
    for (const f of files) form.append('files', f)
    return { method: 'POST', body: form, headers }
  }
  const clean: Record<string, string> = {}
  for (const [k, v] of Object.entries(fields)) if (v) clean[k] = v
  return { method: 'POST', body: JSON.stringify(clean), headers: { ...headers, 'content-type': 'application/json' } }
}
