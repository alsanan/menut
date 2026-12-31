/**
 * html — inject HTML (a string, a Node or a node list) into an element.
 *
 *   <div use="html" from="#fragment"></div>
 *   <div use="sse html" src="/events"></div>
 *   <button commandfor="zone" command="--html" html="<b>hello</b>">…</button>
 *
 * Attributes: from (selector read on wire) · url (fetched on wire) · event
 *   (default sse:received) · mode (inner|replace|append|prepend|before|after, default inner).
 * Strings are parsed in a <template>; scripts inserted this way do not run.
 * Fires `html:injected` with detail = { data: value, meta: { count, mode } },
 * `html:errored` on a failed fetch, and sets [error].
 * API (handle.api): { inject(value, mode?) }
 */
import { emit, swap } from './_util.js'

export default (el, { signal }) => {
  const mode = el.getAttribute('mode') ?? 'inner'
  const event = el.getAttribute('event') ?? 'sse:received'

  const inject = (value, m = mode) => {
    if (value == null) return []
    const nodes = swap(el, value, m)
    el.removeAttribute('error')
    emit(el, 'html:injected', value, { count: nodes.length, mode: m })
    return nodes
  }

  // From a normalized event: raw HTML can live in data (string) or meta.raw.
  const htmlOf = detail => {
    if (detail == null) return null
    if (typeof detail === 'string') return detail
    if (detail.html != null) return detail.html
    if (detail.meta != null && detail.meta.raw != null && typeof detail.data !== 'string') return detail.meta.raw
    return detail.data != null ? detail.data : detail
  }

  const from = el.getAttribute('from')
  if (from) {
    const src = document.querySelector(from)
    if (src) inject(src.tagName === 'TEMPLATE' ? src.innerHTML : src.value ?? src.textContent)
  }
  const url = el.getAttribute('url')
  if (url) fetch(url, { signal })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text() })
    .then(text => inject(text))
    .catch(error => {
      if (error.name === 'AbortError') return
      el.setAttribute('error', '')
      emit(el, 'html:errored', null, { error, url })
    })

  el.addEventListener(event, e => inject(htmlOf(e.detail)), { signal })
  el.addEventListener('command', e => {
    if (e.command === '--html') inject(e.source?.getAttribute('html') ?? e.source?.textContent)
    else if (e.command === '--clear') el.replaceChildren()
  }, { signal })

  return { inject }
}
