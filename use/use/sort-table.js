/**
 * sort-table — click a <th> to sort the table by that column.
 *
 *   <table use="sort-table">…</table>
 *   <th data-type="num">  numeric (default: text, locale-aware, numeric-aware)
 *   <td data-sort="2026-12-27">  optional explicit sort key for a cell
 * Sets aria-sort on the active header. Enter/Space on a focused <th> also sorts.
 */
export default (el, { signal }) => {
  const head = el.tHead?.rows[0]
  if (!head) return
  const coll = new Intl.Collator(document.documentElement.lang || undefined, { numeric: true, sensitivity: 'base' })
  const key = (row, i, num) => {
    const c = row.cells[i]
    const v = c?.dataset.sort ?? c?.textContent.trim() ?? ''
    return num ? parseFloat(v.replace(/[^\d.,-]/g, '').replace(',', '.')) || 0 : v
  }
  const sort = th => {
    const i = th.cellIndex, num = th.dataset.type === 'num'
    const dir = th.getAttribute('aria-sort') === 'ascending' ? -1 : 1
    for (const h of head.cells) h.removeAttribute('aria-sort')
    th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending')
    for (const body of el.tBodies) {
      const rows = [...body.rows].sort((a, b) => {
        const x = key(a, i, num), y = key(b, i, num)
        return dir * (num ? x - y : coll.compare(x, y))
      })
      body.append(...rows)
    }
  }
  for (const th of head.cells) th.tabIndex = 0
  head.addEventListener('click', e => { const th = e.target.closest('th'); if (th) sort(th) }, { signal })
  head.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('th')) { e.preventDefault(); sort(e.target) }
  }, { signal })
}
