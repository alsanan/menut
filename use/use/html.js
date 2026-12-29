/**
 * html — inject HTML (a string, a Node or a node list) into an element.
 *
 *   <div use="html" from="#fragment"></div>
 *   <div use="sse html" src="/events"></div>
 *   <button commandfor="zone" command="--html" html="<b>hello</b>">…</button>
 *
 * Attributes: from (selector read on wire) · url (fetched on wire) · event
 *   (default sse) · mode (inner|replace|append|prepend|before|after, default inner).
 * Strings are parsed in a <template>; scripts inserted this way do not run.
 * Emits `injected` ({ count, mode }) and sets [error] on a failed fetch.
 * API (handle.api): { inject(value, mode?) }
 */
import { emit, swap } from './_swap.js'

export default (el, { signal }) => {
  const mode = el.getAttribute('mode') ?? 'inner'
  const event = el.getAttribute('event') ?? 'sse'

  const inject = (value, m = mode) => {
    if (value == null) return []
    const nodes = swap(el, value, m)
    el.removeAttribute('error')
    emit(el, 'injected', { count: nodes.length, mode: m })
    return nodes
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
      emit(el, 'injected-error', { error, url })
    })

  el.addEventListener(event, e => inject(e.detail?.html ?? e.detail?.data ?? e.detail), { signal })
  el.addEventListener('command', e => {
    if (e.command === '--html') inject(e.source?.getAttribute('html') ?? e.source?.textContent)
    else if (e.command === '--clear') el.replaceChildren()
  }, { signal })

  return { inject }
}
