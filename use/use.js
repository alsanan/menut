/**
 * use.js — behavior loader. The project is `uses`; the attribute stays `use`.
 *   <ul use="sortable">          → imports use/sortable.js
 *   <input use="filter mask">    → several behaviors, space separated
 * A behavior is an ES module whose default export is a function:
 *   export default (el, { signal }) => { ... }
 * `signal` is aborted by unwire()/destroy(), so listeners added with { signal }
 * clean up. A behavior may also return a cleanup function (or { destroy }).
 * Arguments come from attributes on the element itself (no parser, no API).
 * Include: <script type="module" src="use.js"></script>   (behaviors/ next to it; or path="…")
 * `path` is resolved against the page; without it, behaviors/ is resolved next to use.js.
 * No observers: content inserted later needs an explicit  uses.wire(container).
 *
 * window.uses is the single namespace (shared with sugar.js):
 *   uses.wire(root)       wire [use] elements inside root → promise
 *   uses.unwire(root)     abort every behavior and run its cleanup
 *   uses.ready            promise of the initial wiring
 *   uses.define(name, fn) register a behavior without a file
 *   uses.behaviors        Map(name → behavior)
 *   uses.of(el)           active handles: [{ name, el, signal, api, active, destroy() }]
 */
const tag = document.querySelector('script[src*="use.js"]')
const uses = (window.uses ??= {})
const base = `${(tag?.getAttribute('path') ?? 'use').replace(/\/+$/, '')}/`
const baseURL = new URL(base, tag?.hasAttribute('path') ? location.href : tag?.src ?? location.href)
const targets = root => [...(root.matches?.('[use]') ? [root] : []), ...(root.querySelectorAll?.('[use]') ?? [])]

const modules = new Map()                       // url → import promise: each behavior loads once
const behaviors = (uses.behaviors = new Map())   // name → behavior function

const load = name => {
  const url = new URL(`${name}.js`, baseURL).href
  let p = modules.get(url)
  if (!p) {
    p = import(url)
    modules.set(url, p)
    p.catch(() => modules.delete(url))           // a failed import can be retried
  }
  return p
}

export function define(name, fn) {
  if (!/^[\w-]+$/.test(name)) throw new TypeError('[uses] define(name, fn): bad name')
  if (typeof fn !== 'function') throw new TypeError('[uses] define(name, fn) needs a function')
  behaviors.set(name, fn)
  return uses
}

export const of = el => [...(el.__uses ?? [])]

const handleFor = (el, name) => {
  const ac = new AbortController()
  const h = {
    name, el, signal: ac.signal, cleanup: null, api: null,
    get active() { return !ac.signal.aborted },
    destroy() {
      if (ac.signal.aborted) return
      ac.abort()
      try { h.cleanup?.() } catch (e) { console.warn(`[uses] ${name} cleanup:`, e) }
      const i = el.__uses ? el.__uses.indexOf(h) : -1
      if (i > -1) el.__uses.splice(i, 1)
      if (el.__uses && !el.__uses.length) delete el.__uses
    },
  }
  ;(el.__uses ??= []).push(h)
  return h
}

const run = h => {
  const fn = behaviors.get(h.name)
  if (typeof fn !== 'function') return h.destroy()
  const fail = e => console.warn(`[uses] ${h.name}:`, e)
  try {
    Promise.resolve(fn(h.el, { signal: h.signal }))
      .then(res => {
        if (res && typeof res === 'object') h.api = res
        const cleanup = typeof res === 'function' ? res : res?.destroy
        if (typeof cleanup !== 'function') return
        if (h.signal.aborted) cleanup()          // destroyed while it was starting
        else h.cleanup = cleanup
      })
      .catch(fail)
  } catch (e) { fail(e) }
}

export function wire(root = document) {
  const jobs = []
  for (const el of targets(root)) {
    for (const name of (el.getAttribute('use') ?? '').trim().split(/\s+/).filter(Boolean)) {
      if (!/^[\w-]+$/.test(name)) { console.warn('[uses] bad name:', name); continue }
      if (el.__uses?.some(h => h.name === name)) continue   // already wired: no duplicates
      jobs.push(handleFor(el, name))
    }
  }
  return Promise.all(jobs.map(h => behaviors.has(h.name) ? null : load(h.name)
    .then(m => { if (typeof m?.default === 'function' && !behaviors.has(h.name)) behaviors.set(h.name, m.default) })
    .catch(e => { console.warn(`[uses] ${h.name}:`, e); h.destroy() })
  )).then(() => jobs.forEach(h => !h.signal.aborted && run(h)))
}

export function unwire(root = document) {
  for (const el of targets(root)) of(el).forEach(h => h.destroy())
}

Object.assign(uses, { wire, unwire, define, of })
uses.ready = wire()
