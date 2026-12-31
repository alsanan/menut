/**
 * persist — remember state across visits (localStorage; store="session" for sessionStorage).
 *
 *   <input id="search" use="persist">               value (text, number, range, select, textarea…)
 *   <input type="checkbox" id="dark" use="persist"> checked
 *   <input type="radio" name="size" value="m" use="persist">   the checked one of the group
 *   <form id="profile" use="persist">…</form>       every named field (never password or file)
 *   <details id="help" use="persist">             open/closed
 *   <ul id="list" use="sortable persist">        order of the children (they need an id)
 *   <div id="note" contenteditable use="persist">  text
 *
 * Key: id (or name), scoped to the page path. key="theme" makes it shared by all pages.
 * Restored values are applied at once and then announced with real `input`/`change`
 * events (after the other behaviors are wired), so  <form oninput="">, filter, mask…
 * react exactly as if the user had typed them. It also fires `persist:restored`
 * with detail = { data: saved, meta: { key } }. A form's `reset` clears its entry.
 */
import { emit } from './_util.js'

export default (el, { signal }) => {
  const store = (() => { try { return el.getAttribute('store') === 'session' ? sessionStorage : localStorage } catch { return null } })()
  if (!store) return console.warn('[persist] storage unavailable')
  const own = el.id || el.getAttribute('name')
  const shared = el.getAttribute('key')
  if (!shared && !own) return console.warn('[persist] needs id, name or key', el)
  if (el.type === 'password' || el.type === 'file') return console.warn('[persist] refuses', el.type)
  const k = shared ? `persist:${shared}`
    : `persist:${location.pathname}#${own}${el.type === 'checkbox' && !el.id ? ':' + el.value : ''}`

  const load = () => { try { return JSON.parse(store.getItem(k)) } catch { return null } }
  const save = v => { try { store.setItem(k, JSON.stringify(v)) } catch (e) { console.warn('[persist]', e.message) } }
  const fire = (t, ...types) => setTimeout(() => types.forEach(ty => t.dispatchEvent(new Event(ty, { bubbles: true }))))
  const on = (t, ty, fn) => t.addEventListener(ty, fn, { signal })
  const saved = load()

  // ---- form: every named control ----
  if (el instanceof HTMLFormElement) {
    const skip = f => !f.name || /^(password|file|submit|button|reset|image)$/.test(f.type)
    const read = () => {
      const o = {}
      for (const f of el.elements) {
        if (skip(f)) continue
        if (f.type === 'checkbox' || f.type === 'radio') { o[f.name] ??= []; if (f.checked) o[f.name].push(f.value) }
        else if (f.type === 'select-multiple') o[f.name] = [...f.selectedOptions].map(x => x.value)
        else o[f.name] = [f.value]
      }
      return o
    }
    if (saved) for (const f of el.elements) {
      const v = saved[f.name]
      if (skip(f) || !v) continue
      if (f.type === 'checkbox' || f.type === 'radio') f.checked = v.includes(f.value)
      else if (f.type === 'select-multiple') for (const o of f.options) o.selected = v.includes(o.value)
      else f.value = v[0] ?? ''
    }
    if (saved) { emit(el, 'persist:restored', saved, { key: k }); fire(el, 'input', 'change') }
    on(el, 'input', () => save(read()))
    on(el, 'change', () => save(read()))
    on(el, 'reset', () => setTimeout(() => store.removeItem(k)))
    return
  }

  // ---- <details> ----
  if (el instanceof HTMLDetailsElement) {
    if (saved != null) { el.open = !!saved; emit(el, 'persist:restored', saved, { key: k }) }
    on(el, 'toggle', () => save(el.open))
    return
  }

  // ---- single field ----
  if (el.matches('input, select, textarea')) {
    const check = el.type === 'checkbox', radio = el.type === 'radio', multi = el.type === 'select-multiple'
    if (saved != null) {
      if (check) el.checked = !!saved
      else if (radio) el.checked = saved === el.value
      else if (multi) for (const o of el.options) o.selected = saved.includes(o.value)
      else el.value = saved
      emit(el, 'persist:restored', saved, { key: k })
      fire(el, 'input', 'change')
    }
    const write = () => {
      if (check) save(el.checked)
      else if (radio) { if (el.checked) save(el.value) }
      else if (multi) save([...el.selectedOptions].map(o => o.value))
      else save(el.value)
    }
    on(el, 'input', write)
    on(el, 'change', write)
    return
  }

  // ---- contenteditable ----
  if (el.isContentEditable) {
    if (saved != null) { el.innerText = saved; emit(el, 'persist:restored', saved, { key: k }); fire(el, 'input') }
    on(el, 'input', () => save(el.innerText))
    return
  }

  // ---- container: order of children by id (listens to sortable's `sortable:sorted`) ----
  const ids = () => [...el.children].map(c => c.id)
  if (Array.isArray(saved)) {
    const by = new Map([...el.children].map(c => [c.id, c]))
    const known = saved.filter(id => by.has(id)).map(id => by.get(id))
    el.append(...known, ...[...el.children].filter(c => !known.includes(c)))
    emit(el, 'persist:restored', saved, { key: k })
  }
  if ([...el.children].some(c => !c.id)) console.warn('[persist] children need an id to keep their order', el)
  on(el, 'sortable:sorted', () => save(ids()))
}
