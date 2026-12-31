/**
 * sort-table — click a <th> to sort the table by that column.
 *
 *   <table use="sort-table">…</table>
 *   <th data-type="num">  numeric (default: text, locale-aware, numeric-aware)
 *   <td data-sort="2026-12-27">  optional explicit sort key for a cell
 * Sets aria-sort on the active header (accessibility) and a plain
 * [sorted-by="ascending|descending"] attribute (the public state hook).
 * Fires `sort-table:sorted` with detail = { data: header text, meta: { index, direction } }.
 * Enter/Space on a focused <th> also sorts.
 * Numbers follow the page language: 1.250 is 1250 in ca; 1,250.5 is 1250.5 in en.
 */
import { emit } from './_util.js'

export default (el, { signal }) => {
  const head = el.tHead?.rows[0]
  if (!head) return
  const lang = document.documentElement.lang || undefined
  const coll = new Intl.Collator(lang, { numeric: true, sensitivity: 'base' })
  const num = (() => {
    const parts = new Intl.NumberFormat(lang).formatToParts(1234.5)
    const group = parts.find(p => p.type === 'group')?.value
    const decimal = parts.find(p => p.type === 'decimal')?.value ?? '.'
    return s => {
      let v = String(s).replace(/[^\d.,-]/g, '')
      if (group) v = v.split(group).join('')
      if (decimal !== '.') v = v.replace(decimal, '.')
      return parseFloat(v) || 0
    }
  })()
  const key = (row, i, numeric) => {
    const c = row.cells[i]
    const v = c?.dataset.sort ?? c?.textContent.trim() ?? ''
    return numeric ? num(v) : v
  }
  const sort = th => {
    const i = th.cellIndex, numeric = th.dataset.type === 'num'
    const dir = th.getAttribute('aria-sort') === 'ascending' ? -1 : 1
    for (const h of head.cells) { h.removeAttribute('aria-sort'); h.removeAttribute('sorted-by') }
    const direction = dir > 0 ? 'ascending' : 'descending'
    th.setAttribute('aria-sort', direction)
    th.setAttribute('sorted-by', direction)
    for (const body of el.tBodies) {
      const rows = [...body.rows].sort((a, b) => {
        const x = key(a, i, numeric), y = key(b, i, numeric)
        return dir * (numeric ? x - y : coll.compare(x, y))
      })
      body.append(...rows)
    }
    emit(el, 'sort-table:sorted', th.textContent.trim(), { index: i, direction })
  }
  for (const th of head.cells) th.tabIndex = 0
  head.addEventListener('click', e => { const th = e.target.closest('th'); if (th) sort(th) }, { signal })
  head.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('th')) { e.preventDefault(); sort(e.target) }
  }, { signal })
}
