/**
 * sse — Server-Sent Events as a behavior.
 *
 *   <div use="sse" src="/events"></div>
 *   <div use="sse" src="/events" events="message update" with-credentials></div>
 *
 * `events` lists the SSE event names to listen to (default: message).
 * Emits on the element (detail = { data, meta }):
 *   sse:received  data = parsed JSON or raw text · meta = { raw, event, id, url }
 *   sse:opened    data = null · meta = { url }
 *   sse:errored   data = null · meta = { url, readyState, event }
 * It sets [streaming] while open, [error] on failure, and closes on unwire.
 * API (handle.api): { close() }
 */
import { emit } from './_util.js'

export default (el, { signal }) => {
  const url = el.getAttribute('src')
  if (!url) return console.warn('[sse] missing src', el)
  if (!window.EventSource) return console.warn('[sse] EventSource not available')

  const names = (el.getAttribute('events') ?? 'message').trim().split(/\s+/).filter(Boolean)
  const es = new EventSource(url, { withCredentials: el.hasAttribute('with-credentials') })
  const receive = (event, e) => {
    let json = null
    try { json = JSON.parse(e.data) } catch {}
    emit(el, 'sse:received', json != null ? json : e.data, { raw: e.data, event, id: e.lastEventId, url })
  }

  es.addEventListener('open', () => {
    el.setAttribute('streaming', '')
    el.removeAttribute('error')
    emit(el, 'sse:opened', null, { url })
  })
  es.addEventListener('error', e => {
    el.setAttribute('error', '')
    emit(el, 'sse:errored', null, { url, readyState: es.readyState, event: e })
  })
  for (const name of names) {
    if (name === 'open' || name === 'error') continue
    es.addEventListener(name, e => receive(name, e))
  }

  const close = () => { es.close(); el.removeAttribute('streaming') }
  signal.addEventListener('abort', close)
  return { close }
}
