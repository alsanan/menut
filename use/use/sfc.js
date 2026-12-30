/**
 * sfc.js — single-file components for uses, plain JS.
 * Load it on its own (it does not need use.js):
 *   <script src="use/sfc.js" path="components"></script>
 * (or <html sfc.path="components"> as a fallback)
 *
 * A component is a <template> with optional <style> and <script>:
 *   <define-component name="x-hello">
 *     <template msg:string="world">
 *       <p>Hello, <b></b>!</p>
 *       <script>this.el.querySelector('b').textContent = this.msg</script>
 *     </template>
 *   </define-component>
 *   <define-component src="x-hello.html"></define-component>
 *   <x-hello msg="uses"></x-hello>
 *
 * Declarative surface (attributes only):
 *   <template name:type="default"      prop (string number boolean date array object)
 *             shadowrootmode="open"    shadow DOM instead of light DOM
 *             shadowrootdelegatesfocus>
 *   <define-component name="tag" | src="file.html">
 *   <x-hello prop="value">             props come from the element attributes
 *
 * The <script> runs once per instance with `this` = { ...props, el, signal }.
 * It may assign onpropchange, onconnected and ondisconnected. There is no
 * reactivity: props are read on demand and onpropchange tells you when one
 * changed. API: sfc.define(tag, template) · sfc.register(root)
 */
;(() => {
const components = new Map(), injected = new Set()
const json = v => { try { return JSON.parse(v) } catch { return null } }
const auto = v => v == null ? v : v !== '' && !isNaN(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v
const coercers = {
  string: String, number: Number, auto,
  boolean: v => v != null && v !== 'false',
  date: v => new Date(v),
  array: v => json(v) ?? [],
  object: v => json(v) ?? {},
}
const propsOf = tpl => [...tpl.attributes].flatMap(a => {
  const i = a.name.indexOf(':')
  if (i < 1) return []
  const coerce = coercers[a.name.slice(i + 1)] ?? auto
  return [{ name: a.name.slice(0, i), coerce, default: coerce(a.value) }]
})

// Light-DOM styles are global: `:host` becomes the tag name.
const scopeCSS = (css, tag) => css.replace(/:host\b(?:\(([^)]*)\))?/g, (_, sel) => sel ? `${tag}${sel}` : tag)

function define(tag, tpl) {
  if (components.has(tag)) return
  const shadow = tpl.getAttribute('shadowrootmode')
  const delegatesFocus = tpl.hasAttribute('shadowrootdelegatesfocus')
  tpl.removeAttribute('shadowrootmode')
  tpl.removeAttribute('shadowrootdelegatesfocus')

  const kids = [...tpl.content.children]
  const script = kids.find(n => n.tagName === 'SCRIPT')
  const style = kids.find(n => n.tagName === 'STYLE')
  script?.remove()
  if (style && !shadow) {
    style.remove()
    if (!injected.has(tag)) {
      injected.add(tag)
      const s = document.createElement('style')
      s.textContent = scopeCSS(style.textContent, tag)
      document.head.append(s)
    }
  }

  const def = { tpl, script: script?.textContent ?? null, props: propsOf(tpl), shadow, delegatesFocus }
  components.set(tag, def)

  const C = class extends HTMLElement {
    static formAssociated = true
    static get observedAttributes() { return def.props.map(p => p.name) }
    constructor() {
      super()
      // Form participation: the script reaches it as this.el._internals.
      try { this._internals = this.attachInternals() } catch { this._internals = null }
    }
    connectedCallback() {
      if (this.__sfc) return this.__sfc.onconnected?.()
      const ac = new AbortController()
      this.__sfcAbort = ac
      const state = (this.__sfc = { el: this })
      Object.defineProperty(state, 'signal', { value: ac.signal, enumerable: false })
      Object.defineProperty(state, '_internals', { value: this._internals, enumerable: false })
      // Props are getters: they always read the current attribute, with the
      // declared default when it is absent.
      for (const p of def.props) Object.defineProperty(state, p.name, {
        enumerable: true, configurable: true,
        get: () => {
          const v = this.getAttribute(p.name)
          return v != null ? p.coerce(v) : p.default
        },
      })
      // Original light DOM, before the template is inserted.
      Object.defineProperty(state, '_content', { value: this.innerHTML, enumerable: false })
      Object.defineProperty(state, '_text', { value: this.textContent, enumerable: false })

      const root = def.shadow
        ? this.shadowRoot ?? this.attachShadow({ mode: def.shadow, delegatesFocus: def.delegatesFocus })
        : this
      root.append(def.tpl.content.cloneNode(true))

      try { def.script && new Function(def.script).call(state) }
      catch (e) { console.warn(`[sfc] <${tag}>:`, e) }
      state.onconnected?.()
    }
    disconnectedCallback() {
      const state = this.__sfc
      if (!state) return
      state._cleanup?.()
      this.__sfcAbort?.abort()
      state.ondisconnected?.()
    }
    attributeChangedCallback(name, oldV, newV) {
      const state = this.__sfc
      if (!state || oldV === newV) return
      state.onpropchange?.(name, state[name], oldV)
    }
  }
  if (!customElements.get(tag)) {
    try { customElements.define(tag, C) } catch (e) { console.warn(`[sfc] <${tag}>:`, e.message) }
  }
}

const load = async src => {
  const scriptTag = document.querySelector('script[src*="sfc.js"]')
  const path = scriptTag?.getAttribute('path') ?? document.documentElement.getAttribute('sfc.path') ?? ''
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

function register(root = document) {
  for (const b of [...root.querySelectorAll('define-component')]) {
    const src = b.getAttribute('src'), name = b.getAttribute('name'), tpl = b.querySelector('template')
    b.remove()
    if (src) load(src)
    else if (name && tpl) define(name, tpl)
    else console.warn('[sfc] <define-component> needs name + <template>, or src')
  }
  return root
}

window.sfc = { define, register }
document.readyState === 'loading'
  ? document.addEventListener('DOMContentLoaded', () => register(), { once: true })
  : register()
})()
