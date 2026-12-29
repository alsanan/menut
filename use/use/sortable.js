/**
 * sortable — drag to reorder the direct children of an element.
 *
 *   <ul use="sortable">…</ul>
 *   <ul use="sortable" handle=".grip">…</ul>     drag only from a handle
 *
 * Pointer (mouse, touch, pen) and keyboard:
 *   focus an item → Space/Enter grabs → arrows move → Space/Enter drops, Esc cancels.
 * Styling hooks: [dragging] on the item being dragged, [grabbed] while keyboard-moving.
 * Fires a bubbling `sorted` event on the container: detail = { item, from, to }.
 * Invoker commands (HTML only, no JS):
 *   <button commandfor="list" command="--reverse">   <button commandfor="list" command="--shuffle">
 *   (these fire `sorted` too, with detail = { item: null, command })
 * Only direct children are sortable; dynamic ones need no re-wiring.
 */
export default (el, { signal }) => {
  const handleSel = el.getAttribute('handle')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const items = () => [...el.children]
  const itemOf = t => t?.closest ? items().find(c => c.contains(t)) : null
  const FIELDS = 'input,textarea,select,button,a[href],[contenteditable]'

  const prep = () => {
    const list = items()
    list.forEach((c, i) => {
      if (!c.hasAttribute('tabindex') && !c.matches(FIELDS)) c.tabIndex = 0
      if (!handleSel) c.style.touchAction = 'none'
      c.setAttribute('aria-keyshortcuts', 'Space ArrowUp ArrowDown ArrowLeft ArrowRight Home End Escape')
      if (c.matches('li') || c.getAttribute('role') === 'listitem') {
        c.setAttribute('aria-posinset', i + 1)
        c.setAttribute('aria-setsize', list.length)
      }
    })
  }
  if (handleSel) el.querySelectorAll(handleSel).forEach(h => (h.style.touchAction = 'none'))
  prep()
  const mo = new MutationObserver(prep)            // new children become focusable without re-wiring
  mo.observe(el, { childList: true })
  signal.addEventListener('abort', () => mo.disconnect())

  // run `change` (which reorders the DOM) and animate every other child from its old spot (FLIP)
  const flip = (change, skip) => {
    const before = new Map(items().map(c => [c, c.getBoundingClientRect()]))
    change()
    if (reduce.matches) return
    for (const c of items()) {
      if (c === skip) continue
      const a = before.get(c), b = c.getBoundingClientRect()
      const dx = a.left - b.left, dy = a.top - b.top
      if (!dx && !dy) continue
      c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' })
    }
  }

  // move `item` so it sits at position `to`
  const place = (item, to) => {
    const list = items()
    if (list.indexOf(item) === to) return false
    flip(() => el.insertBefore(item, list.filter(c => c !== item)[to] ?? null), item)
    prep()                                    // keep aria-posinset / aria-setsize in sync
    return true
  }

  const done = (item, from) => {
    const to = items().indexOf(item)
    if (to !== from) el.dispatchEvent(new CustomEvent('sorted', { bubbles: true, detail: { item, from, to } }))
  }

  // ---- pointer ----
  let drag = null
  el.addEventListener('pointerdown', e => {
    if (e.button || drag) return
    const item = itemOf(e.target)
    if (!item) return
    if (handleSel ? !e.target.closest(handleSel) : e.target.closest(FIELDS)) return
    drag = { item, from: items().indexOf(item), id: e.pointerId, x: e.clientX, y: e.clientY, live: false }
  }, { signal })

  el.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return
    if (!drag.live) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return
      drag.live = true
      el.setPointerCapture(e.pointerId)       // the container never moves, so capture survives reordering
      drag.item.setAttribute('dragging', '')
    }
    const over = items().find(c => {
      if (c === drag.item) return false
      const r = c.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    })
    if (!over) return
    const r = over.getBoundingClientRect()
    // axis: a row layout if the two items differ more in x than in y
    const list = items(), i = list.indexOf(over), j = list.indexOf(drag.item)
    const a = list[j].getBoundingClientRect()
    const horizontal = Math.abs(a.left - r.left) > Math.abs(a.top - r.top)
    const frac = horizontal ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height
    // only swap once the pointer passes the middle of the other item (avoids flicker)
    if (j < i && frac > .5) place(drag.item, i)
    else if (j > i && frac < .5) place(drag.item, i)
  }, { signal })

  const end = e => {
    if (!drag || e.pointerId !== drag.id) return
    const d = drag
    drag = null
    d.item.removeAttribute('dragging')
    if (d.live) {
      // a drag must not also count as a click on whatever is under the pointer
      const ac = new AbortController()
      el.addEventListener('click', ev => ev.stopPropagation(), { capture: true, once: true, signal: AbortSignal.any([signal, ac.signal]) })
      setTimeout(() => ac.abort())               // drop the guard if no click follows
      done(d.item, d.from)
    }
    prep()
  }
  el.addEventListener('pointerup', end, { signal })
  // while a drag is active, the native drag of images/links/text must not start
  el.addEventListener('dragstart', e => { if (drag) e.preventDefault() }, { signal })
  el.addEventListener('pointercancel', e => {
    if (!drag || e.pointerId !== drag.id) return
    place(drag.item, drag.from)
    drag.item.removeAttribute('dragging')
    drag = null
  }, { signal })

  // ---- keyboard ----
  // Moving a focused node makes the browser fire focusout; `moving` keeps that from counting as a drop.
  let held = null, moving = false
  const move = (item, fn) => { moving = true; try { fn(); item.focus() } finally { moving = false } }
  el.addEventListener('keydown', e => {
    const item = itemOf(e.target)
    if (!item || e.target !== item) return
    const k = e.key
    if (!held) {
      if (k === ' ' || k === 'Enter') {
        e.preventDefault()
        held = { item, from: items().indexOf(item) }
        item.setAttribute('grabbed', '')
      }
      return
    }
    if (item !== held.item) return
    const i = items().indexOf(item), last = items().length - 1
    const target = { ArrowUp: i - 1, ArrowLeft: i - 1, ArrowDown: i + 1, ArrowRight: i + 1, Home: 0, End: last }[k]
    if (target != null) { e.preventDefault(); move(item, () => place(item, Math.min(last, Math.max(0, target)))) }
    else if (k === ' ' || k === 'Enter') { e.preventDefault(); item.removeAttribute('grabbed'); done(item, held.from); held = null }
    else if (k === 'Escape') { e.preventDefault(); move(item, () => place(item, held.from)); item.removeAttribute('grabbed'); held = null }
  }, { signal })
  el.addEventListener('focusout', e => {
    if (moving || !held || e.target !== held.item) return
    held.item.removeAttribute('grabbed'); done(held.item, held.from); held = null
  }, { signal })

  // ---- commands ----
  el.addEventListener('command', e => {
    const fn = { '--reverse': l => l.reverse(), '--shuffle': l => {
      for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] }
      return l } }[e.command]
    if (!fn) return
    flip(() => el.append(...fn(items())))
    el.dispatchEvent(new CustomEvent('sorted', { bubbles: true, detail: { item: null, from: -1, to: -1, command: e.command } }))
  }, { signal })
}
