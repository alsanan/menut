/**
 * filter — live-filter a list/table by the text typed in an <input>.
 *
 *   <input use="filter" for="#people">           filters the children of #people
 *   <table id="people">…</table>                 (a table filters its <tbody> rows)
 *
 * Matching is case/accent-insensitive on textContent. Hidden items get [hidden].
 * A bubbling `filtered` event carries { shown, total } so any listener can
 * display it. Rows hidden for other reasons are restored as they were on unwire.
 */
export default (el, { signal }) => {
  const target = document.querySelector(el.getAttribute('for'))
  if (!target) return console.warn('[filter] no target for', el.getAttribute('for'))
  const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const rows = () => target.matches('table') ? [...target.tBodies].flatMap(b => [...b.rows]) : [...target.children]
  const touched = new Map()                       // row → its [hidden] before the filter touched it
  const run = () => {
    const q = norm(el.value).trim().split(/\s+/).filter(Boolean)
    const all = rows()
    let shown = 0
    for (const r of all) {
      const t = norm(r.textContent)
      const ok = q.every(w => t.includes(w))
      if (!touched.has(r)) touched.set(r, r.hidden)
      r.hidden = !ok
      shown += ok
    }
    el.dispatchEvent(new CustomEvent('filtered', { bubbles: true, detail: { shown, total: all.length } }))
  }
  el.addEventListener('input', run, { signal })
  signal.addEventListener('abort', () => touched.forEach((hidden, r) => (r.hidden = hidden)))
}
