/**
 * render — <template> + data → DOM.
 *
 *   <ul use="render" template="#row" json='[{"name":"Ana"}]' mode="append"></ul>
 *   <div use="sse render" src="/events" template="#row"></div>
 *   <button commandfor="zone" command="--render" json='{"name":"Luis"}'>…</button>
 *
 * Attributes: template (selector; or a <template> child) · json (inline data)
 *   · from (selector of JSON text) · event (default sse:received) · mode
 *   (inner|replace|append|prepend|before|after, default inner).
 * Data is an object or an array (one render per item). Template holes are
 * {{ dotted.path }} in text or attributes; values are inserted as text.
 * Fires `render:rendered` with detail = { data, meta: { count, mode } } and
 * sets [error] on bad JSON.
 * API (handle.api): { render(data, mode?) }
 */
import { dataOf, emit, fill, parse, swap } from './_util.js'

export default (el, { signal }) => {
  const mode = el.getAttribute('mode') ?? 'inner'
  const event = el.getAttribute('event') ?? 'sse:received'
  const sel = el.getAttribute('template')
  const template = sel ? document.querySelector(sel) : el.querySelector('template')

  const render = (data, m = mode) => {
    if (!template) return console.warn('[render] no template', el)
    const list = Array.isArray(data) ? data : [data]
    const frag = document.createDocumentFragment()
    for (const item of list) frag.append(fill(template, item))
    const nodes = swap(el, [...frag.childNodes], m)
    el.removeAttribute('error')
    emit(el, 'render:rendered', data, { count: nodes.length, mode: m })
    return nodes
  }

  const json = el.getAttribute('json')
  const from = el.getAttribute('from')
  let source = json
  if (source == null && from) {
    const node = document.querySelector(from)
    source = node?.value ?? node?.textContent ?? null
  }
  if (source != null) {
    const data = parse(source)
    data == null ? el.setAttribute('error', '') : render(data)
  }

  el.addEventListener(event, e => render(dataOf(e.detail)), { signal })
  el.addEventListener('command', e => {
    if (e.command === '--render') render(parse(e.source?.getAttribute('json') ?? '') ?? e.source?.textContent)
    else if (e.command === '--clear') el.replaceChildren()
  }, { signal })

  return { render }
}
