/**
 * sfc.js — minimal single-file components. Load it with its own script tag:
 *   <script type="module" src="use/sfc.js"></script>
 * It does not need use.js: it works with plain HTML + any CSS (for example weblin).
 * <define-component> wraps a <template> (props: `name:type="default"`) with
 * optional <style>/<script>. The script runs once per instance with
 * `this` = { ...props, el }: no reactivity, directives or lifecycle.
 * API: sfc.define(tag, template) · sfc.register(root)
 */
const components = new Map(), injected = new Set()
const json = v => { try { return JSON.parse(v) } catch { return null } }
const coercers = {
  string: String, number: Number,
  boolean: v => v != null && v !== 'false',
  date: v => new Date(v),
  array: v => json(v) ?? [],
  object: v => json(v) ?? {},
}
const propsOf = tpl => [...tpl.attributes].flatMap(a => {
  const i = a.name.indexOf(':')
  if (i < 1) return []
  const coerce = coercers[a.name.slice(i + 1)] ?? String
  return [{ name: a.name.slice(0, i), coerce, default: coerce(a.value) }]
})

export function define(tag, tpl) {
  if (components.has(tag)) return
  const kids = [...tpl.content.children]
  const style = kids.find(n => n.tagName === 'STYLE'), script = kids.find(n => n.tagName === 'SCRIPT')
  if (style) {
    style.remove()
    if (!injected.has(tag)) { injected.add(tag); document.head.append(style.cloneNode(true)) }
  }
  script?.remove()
  const def = { tpl, script: script?.textContent, props: propsOf(tpl) }
  components.set(tag, def)

  const C = class extends HTMLElement {
    connectedCallback() {
      if (this.__sfc) return
      const state = (this.__sfc = { el: this })
      for (const p of def.props) state[p.name] = this.hasAttribute(p.name) ? p.coerce(this.getAttribute(p.name)) : p.default
      this.append(def.tpl.content.cloneNode(true))
      try { def.script && new Function(def.script).call(state) }
      catch (e) { console.warn(`[sfc] <${tag}>:`, e) }
    }
  }
  if (!customElements.get(tag)) {
    try { customElements.define(tag, C) } catch (e) { console.warn(`[sfc] <${tag}>:`, e.message) }
  }
}

const load = async src => {
  // src is page-relative, or relative to sfc.path on <html>.
  const path = document.documentElement.getAttribute('sfc.path') ?? ''
  const base = new URL(path ? path.replace(/\/+$/, '') + '/' : '', location.href)
  const tag = src.split(/[\/\\]/).pop().split('?')[0].replace(/\.html$/i, '')
  try {
    const r = await fetch(new URL(src, base))
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const tpl = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('template')
    if (!tpl) throw new Error('no <template>')
    define(tag, tpl)
  } catch (e) { console.warn(`[sfc] ${tag}:`, e.message) }
}

export function register(root = document) {
  for (const b of [...root.querySelectorAll('define-component')]) {
    const src = b.getAttribute('src'), name = b.getAttribute('name'), tpl = b.querySelector('template')
    b.remove()
    if (src) load(src)
    else if (name && tpl) define(name, tpl)
    else console.warn('[sfc] <define-component> needs name + <template>, or src')
  }
}

window.sfc = { define, register }
document.readyState === 'loading'
  ? document.addEventListener('DOMContentLoaded', () => register(), { once: true })
  : register()
