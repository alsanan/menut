/**
 * sugar.js — small helpers over the DOM you already have. No wrapper objects:
 * $() returns real elements and .on() returns the element, so everything chains
 * and mixes with plain DOM code. Everything is also exposed on window.uses.
 *
 *   $('#x')  $$('li')  el.$('.a')  el.$$('.a')       querySelector / querySelectorAll (array)
 *                                                    on an <input>/<img> (no children) el.$() searches from its
 *                                                    parent, so inline handlers work:
 *   <label><input oninput="this.$('output').value = this.value"><output></output></label>
 *
 *   el.on('click', fn)                               addEventListener
 *   el.on('click', 'button', fn)                     delegation; `this` = the matched button
 *   el.on('click.once.prevent', fn)                  modifiers after dots:
 *       .prevent .stop .once .self .capture .passive
 *       .outside        fires for events outside el (listens on document)
 *       .debounce=300   or  .debounce.300   (ms; default 200)  — note: .prevent/.stop then run late
 *   el.on('--greet', fn)                            custom invoker command, e.command === '--greet'
 *                                                    (<button commandfor="id" command="--greet">)
 *   3rd arg is the usual options object, e.g. { signal }.
 *
 *   el.state('on')                                   reads a state attribute
 *   el.state({ on: true, mode: 'edit' })              sets/removes state attributes: attributes are the state
 *   el.take('on')                                    attribute on el, removed from its siblings (tabs, menus)
 *
 *   await wait(500)                                  sleep
 *   await wait(el, 'transitionend')                  next event on el
 *   await wait(el)                                   all running animations/transitions of el
 *   debounce(fn, ms=200)
 *   transition(() => …)                              View Transition if available, returns a promise
 */
const uses = (window.uses ??= {})
const debounce = (fn, ms = 200) => {
  let t
  return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms) }
}

// Modifier grammar: `.modifier` is boolean; `.modifier.VALUE` gives one value
// to a modifier that declares it here. In JS specs `=` also works:
// `.debounce=400`. Adding a new value modifier is one entry in this registry.
const MODIFIERS = { debounce: 1 }

function on(spec, sel, fn, opts) {
  if (typeof sel === 'function') [sel, fn, opts] = [null, sel, fn]
  const [type, ...mods] = spec.split('.')
  const m = {}
  let wants = null
  for (const x of mods) {
    const i = x.indexOf('=')
    if (i > -1) { m[x.slice(0, i)] = x.slice(i + 1); wants = null }
    else if (wants) { m[wants] = x; wants = null }
    else { m[x] = true; wants = MODIFIERS[x] ? x : null }
  }
  const cmd = type.startsWith('--')
  // a local controller is only needed for `.once`; otherwise reuse the caller's signal
  const ac = m.once ? new AbortController() : null
  const signal = ac ? (opts?.signal ? AbortSignal.any([opts.signal, ac.signal]) : ac.signal) : opts?.signal
  let h = e => {
    if (cmd && e.command !== type) return
    if (m.self && e.target !== this) return
    if (m.outside && this.contains(e.target)) return
    let that = this
    if (sel) { that = e.target.closest?.(sel); if (!that || !this.contains(that)) return }
    if (m.prevent) e.preventDefault()
    if (m.stop) e.stopPropagation()
    if (m.once) ac.abort()
    return fn.call(that, e)
  }
  if (m.debounce) h = debounce(h, m.debounce === true ? 200 : +m.debounce)
  const root = m.outside ? document : this
  root.addEventListener(cmd ? 'command' : type, h, { signal, capture: !!m.capture || !!opts?.capture, passive: m.passive ? true : opts?.passive })
  return this
}

const define = (proto, props) => {
    for (const [k, v] of Object.entries(props)) Object.defineProperty(proto, k, { value: v, configurable: true, writable: true })
}
const scope = el => /^(INPUT|IMG|HR|BR)$/.test(el.tagName) ? el.parentElement ?? el : el
define(Element.prototype, {
  $(s) { return scope(this).querySelector(s) },
  $$(s) { return [...scope(this).querySelectorAll(s)] },
  take(attr = 'on') { for (const s of this.parentElement.children) s.toggleAttribute(attr, s === this); return this },
  state(s) {
    if (typeof s === 'string') return this.hasAttribute(s)
    for (const [k, v] of Object.entries(s)) v === false || v == null ? this.removeAttribute(k) : this.setAttribute(k, v === true ? '' : v)
    return this
  },
})
define(Document.prototype, { $(s) { return this.querySelector(s) }, $$(s) { return [...this.querySelectorAll(s)] } })
define(EventTarget.prototype, { on })

const wait = (a, b) =>
  typeof a === 'number' ? new Promise(r => setTimeout(r, a))
  : b ? new Promise(r => a.addEventListener(b, r, { once: true }))
  : Promise.allSettled(a.getAnimations({ subtree: true }).map(x => x.finished))

const transition = fn => {
  if (!document.startViewTransition) return Promise.resolve(fn())
  // weblin neutralises the whole-page root cross-fade with this class;
  // without it every same-document transition flashes the entire page.
  const root = document.documentElement
  root.classList.add('weblin-same-vt')
  return document.startViewTransition(fn).finished.finally(() => root.classList.remove('weblin-same-vt'))
}

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
Object.assign(window, { $, $$, wait, debounce, transition })
Object.assign(uses, { $, $$, wait, debounce, transition, on: (el, ...a) => on.apply(el, a) })
export { wait, debounce, transition }

// As a behavior it has nothing to do on the element: loading the module is the point.
export default () => {}
