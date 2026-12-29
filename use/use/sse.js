/**
 * sse — Server-Sent Events as a behavior.
 *
 *   <div use="sse" src="/events"></div>
 *   <div use="sse" src="/events" events="message update" with-credentials></div>
 *
 * `events` lists the SSE event names to listen to (default: message).
 * Emits on the element:
 *   sse        { data, json, event, id, url }   (json = parsed data, or null)
 *   sse-open   { url }
 *   sse-error  { event, url, readyState }
 * It sets [streaming] while open and closes the connection on unwire.
 * API (handle.api): { close() }
 */
export default (el, { signal }) => {
  const url = el.getAttribute('src')
  if (!url) return console.warn('[sse] missing src', el)
  if (!window.EventSource) return console.warn('[sse] EventSource not available')

  const names = (el.getAttribute('events') ?? 'message').trim().split(/\s+/).filter(Boolean)
  const es = new EventSource(url, { withCredentials: el.hasAttribute('with-credentials') })
  const emit = (type, detail) => el.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }))
  const receive = (event, e) => {
    let json = null
    try { json = JSON.parse(e.data) } catch {}
    emit('sse', { data: e.data, json, event, id: e.lastEventId, url })
  }

  es.addEventListener('open', () => { el.setAttribute('streaming', ''); emit('sse-open', { url }) })
  es.addEventListener('error', e => emit('sse-error', { event: e, url, readyState: es.readyState }))
  for (const name of names) {
    if (name === 'open' || name === 'error') continue
    es.addEventListener(name, e => receive(name, e))
  }

  const close = () => { es.close(); el.removeAttribute('streaming') }
  signal.addEventListener('abort', close)
  return { close }
}
