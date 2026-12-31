/**
 * _util.js — internal helpers shared by the behaviors. Not a behavior.
 *
 * The event contract (see CONVENTIONS.md):
 *   type   = "<behavior>:<event>"   (past participle when it reports a result)
 *   detail = { data, meta }         always both keys
 */
export const emit = (el, type, data = null, meta = {}) =>
  el.dispatchEvent(new CustomEvent(type, { bubbles: true, detail: { data, meta } }))

export const parse = text => { try { return JSON.parse(text) } catch { return null } }

const text = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
const path = (data, p) => p.split('.').reduce((v, k) => v?.[k], data)

export const toNodes = value => {
  if (value == null) return []
  if (value.nodeType != null) return [value]
  if (typeof value !== 'string' && value[Symbol.iterator]) return [...value]
  const t = document.createElement('template')
  t.innerHTML = String(value)
  return [...t.content.childNodes]
}

export const swap = (target, value, mode = 'inner') => {
  const nodes = toNodes(value)
  const fn = { inner: 'replaceChildren', replace: 'replaceChildren', append: 'append', prepend: 'prepend', before: 'before', after: 'after' }[mode] ?? 'replaceChildren'
  target[fn](...nodes)
  return nodes
}

// Clones a <template> and replaces {{ dotted.path }} in text and attributes.
// It never injects the value as HTML: textContent / setAttribute are always safe.
const walk = (node, fn) => {
  if (node.nodeType === 3) return fn(node)
  if (node.nodeType === 1) {
    fn(node)
    if (/^(SCRIPT|STYLE)$/.test(node.tagName)) return
  }
  for (const child of [...(node.childNodes ?? [])]) walk(child, fn)
}

export const fill = (tpl, data) => {
  const frag = tpl.content.cloneNode(true)
  const sub = s => s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, p) => text(path(data, p)))
  walk(frag, n => {
    if (n.nodeType === 3) {
      const v = sub(n.nodeValue)
      if (v !== n.nodeValue) n.nodeValue = v
      return
    }
    for (const a of [...n.attributes]) {
      if (/^on/i.test(a.name) || !a.value.includes('{{')) continue
      const v = sub(a.value)
      if (/^(href|src|action|xlink:href)$/i.test(a.name) && /^\s*javascript:/i.test(v)) n.removeAttribute(a.name)
      else n.setAttribute(a.name, v)
    }
  })
  return frag
}

// The data carried by an event: the normalized { data, meta } shape, a JSON
// string, or the legacy { json } / { data } shape.
export const dataOf = detail => {
  if (detail == null) return detail
  if (detail.meta != null) return detail.data
  if (detail.json != null) return detail.json
  if (detail.data != null) return parse(detail.data) ?? detail.data
  return typeof detail === 'string' ? parse(detail) ?? detail : detail
}
