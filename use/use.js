/**
 * use.js — behavior loader.
 *   <ul use="sortable">          → imports behaviors/sortable.js
 *   <input use="filter mask">    → several behaviors, space separated
 * A behavior is an ES module whose default export is a function:
 *   export default (el, { signal }) => { ... }
 * `signal` is aborted by unwire(), so listeners added with { signal } clean up.
 * Arguments come from attributes on the element itself (no parser, no API).
 * Include: <script type="module" src="use.js"></script>   (behaviors/ next to it; or path="…")
 * `path` is resolved against the page, like loader.js does.
 * No observers: content inserted later needs an explicit  use.wire(container).
 * wire() imports every module first and only then runs the behaviors, so they
 * can rely on each other being attached (e.g. persist restoring a value that
 * filter must react to). wire() returns a promise that resolves when all ran.
 */
const tag = document.querySelector('script[src*="use.js"]')
const base = (tag?.getAttribute('path') ?? 'use').replace(/\/+$/, '')
const targets = root => [...(root.matches?.('[use]') ? [root] : []), ...root.querySelectorAll('[use]')]

export function wire(root = document) {
  const jobs = []
  for (const el of targets(root)) {
    if (el.__use) continue
    const ac = (el.__use = new AbortController())
    for (const name of el.getAttribute('use').trim().split(/\s+/)) {
      if (!/^[\w-]+$/.test(name)) { console.warn('[use] bad name:', name); continue }
      const mod = import(new URL(`${base}/${name}.js`, location.href).href)
        .catch(e => (console.warn(`[use] ${name}:`, e), null))
      jobs.push({ el, name, ac, mod })
    }
  }
  return Promise.all(jobs.map(j => j.mod)).then(mods => mods.forEach((m, i) => {
    const { el, name, ac } = jobs[i], fail = e => console.warn(`[use] ${name}:`, e)
    if (!m || ac.signal.aborted) return
    try { Promise.resolve(m.default(el, { signal: ac.signal })).catch(fail) } catch (e) { fail(e) }
  }))
}
export function unwire(root = document) {
  for (const el of targets(root)) { el.__use?.abort(); delete el.__use }
}
window.use = { wire, unwire }
wire()
