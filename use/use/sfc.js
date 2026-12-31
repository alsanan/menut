/**
 * sfc.js — single-file components for uses, plain JS.
 * Load it on its own (it does not need use.js):
 *   <script src="use/sfc.js" path="my-components"></script>
 * (or <html sfc.path="my-components"> as a fallback)
 *
 * A component is a <template> with optional <style> and <script>:
 *   <define-component name="x-counter">
 *     <template count:number="0">
 *       <p>Clicks: <b></b></p>
 *       <script>this.el.querySelector('b').textContent = this.count</script>
 *     </template>
 *   </define-component>
 *   <define-component src="x-counter.html"></define-component>
 *   <x-counter count="10"></x-counter>
 *
 * Declarative surface (attributes only):
 *   <template name:type="default"      prop (string number boolean date array object)
 *             shadowrootmode="open"    shadow DOM instead of light DOM
 *             shadowrootdelegatesfocus>
 *   <define-component name="tag" | src="file.html">
 *   <x-counter count="10">             props come from the element attributes
 *
 * The <script> runs once per instance with `this` = { ...props, el, signal }.
 * It may assign onpropchange, onconnected and ondisconnected. There is no
 * reactivity: props are read on demand and onpropchange tells you when one
 * changed. API: sfc.define(tag, template) · sfc.register(root)
 *
 * Written without optional chaining, nullish coalescing or class fields so
 * older WebView engines (e.g. Via on old Android) can parse it too.
 */
;(() => {
var components = new Map(), injected = new Set();
var json = function (v) { try { return JSON.parse(v) } catch (e) { return null } };
var auto = function (v) {
  if (v == null) return v;
  if (v !== '' && !isNaN(v)) return Number(v);
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
};
var coercers = {
  string: String,
  number: Number,
  auto: auto,
  boolean: function (v) { return v != null && v !== 'false' },
  date: function (v) { return new Date(v) },
  array: function (v) { var x = json(v); return x == null ? [] : x },
  object: function (v) { var x = json(v); return x == null ? {} : x }
};
var toArray = function (list) { return Array.prototype.slice.call(list) };

// AbortController is native in any current engine; the small fallback keeps
// `signal.addEventListener('abort')` working on older WebViews.
var makeAbort = function () {
  if (typeof AbortController !== 'undefined') return new AbortController();
  var fns = [];
  var signal = {
    aborted: false,
    addEventListener: function (t, fn) { if (t === 'abort') fns.push(fn) },
    removeEventListener: function (t, fn) { fns = fns.filter(function (f) { return f !== fn }) }
  };
  return { signal: signal, abort: function () {
    if (signal.aborted) return;
    signal.aborted = true;
    fns.forEach(function (f) { try { f() } catch (e) {} });
  } };
};

var propsOf = function (tpl) {
  var defs = [];
  toArray(tpl.attributes).forEach(function (a) {
    var i = a.name.indexOf(':');
    if (i < 1) return;
    var coerce = coercers[a.name.slice(i + 1)] || auto;
    defs.push({ name: a.name.slice(0, i), coerce: coerce, default: coerce(a.value) });
  });
  return defs;
};

// Light-DOM styles are global: `:host` becomes the tag name.
var scopeCSS = function (css, tag) {
  return css.replace(/:host\b(?:\(([^)]*)\))?/g, function (_, sel) { return sel ? tag + sel : tag });
};

function define(tag, tpl) {
  if (components.has(tag)) return;
  var shadow = tpl.getAttribute('shadowrootmode');
  var delegatesFocus = tpl.hasAttribute('shadowrootdelegatesfocus');
  tpl.removeAttribute('shadowrootmode');
  tpl.removeAttribute('shadowrootdelegatesfocus');

  var kids = toArray(tpl.content.children);
  var script = null, style = null;
  kids.forEach(function (n) {
    if (n.tagName === 'SCRIPT' && !script) script = n;
    else if (n.tagName === 'STYLE' && !style) style = n;
  });
  if (script) script.remove();
  if (style && !shadow) {
    style.remove();
    if (!injected.has(tag)) {
      injected.add(tag);
      var s = document.createElement('style');
      s.textContent = scopeCSS(style.textContent, tag);
      document.head.appendChild(s);
    }
  }

  var def = { tpl: tpl, script: script ? script.textContent : null, props: propsOf(tpl), shadow: shadow, delegatesFocus: delegatesFocus };
  components.set(tag, def);

  var C = class extends HTMLElement {
    static get observedAttributes() { return def.props.map(function (p) { return p.name }) }
    constructor() {
      super();
      // Form participation: the script reaches it as this.el._internals.
      try { this._internals = this.attachInternals() } catch (e) { this._internals = null }
    }
    connectedCallback() {
      if (this.__sfc) {
        if (this.__sfc.onconnected) this.__sfc.onconnected();
        return;
      }
      var ac = makeAbort();
      this.__sfcAbort = ac;
      var state = (this.__sfc = { el: this });
      Object.defineProperty(state, 'signal', { value: ac.signal, enumerable: false });
      Object.defineProperty(state, '_internals', { value: this._internals, enumerable: false });
      // Props are getters: they always read the current attribute, with the
      // declared default when it is absent.
      var host = this;
      def.props.forEach(function (p) {
        Object.defineProperty(state, p.name, {
          enumerable: true, configurable: true,
          get: function () {
            var v = host.getAttribute(p.name);
            return v != null ? p.coerce(v) : p.default;
          }
        });
      });
      // Original light DOM, before the template is inserted.
      Object.defineProperty(state, '_content', { value: this.innerHTML, enumerable: false });
      Object.defineProperty(state, '_text', { value: this.textContent, enumerable: false });

      var root = def.shadow
        ? (this.shadowRoot || this.attachShadow({ mode: def.shadow, delegatesFocus: def.delegatesFocus }))
        : this;
      root.appendChild(def.tpl.content.cloneNode(true));

      try { if (def.script) new Function(def.script).call(state) }
      catch (e) { console.warn('[sfc] <' + tag + '>:', e) }
      if (state.onconnected) state.onconnected();
    }
    disconnectedCallback() {
      var state = this.__sfc;
      if (!state) return;
      if (state._cleanup) state._cleanup();
      if (this.__sfcAbort) this.__sfcAbort.abort();
      if (state.ondisconnected) state.ondisconnected();
    }
    attributeChangedCallback(name, oldV, newV) {
      var state = this.__sfc;
      if (!state || oldV === newV) return;
      if (state.onpropchange) state.onpropchange(name, state[name], oldV);
    }
  };
  C.formAssociated = true;
  if (!customElements.get(tag)) {
    try { customElements.define(tag, C) } catch (e) { console.warn('[sfc] <' + tag + '>:', e.message) }
  }
}

var load = function (src) {
  var scriptTag = document.querySelector('script[src*="sfc.js"]');
  var path = scriptTag ? scriptTag.getAttribute('path') : null;
  if (path == null) path = document.documentElement.getAttribute('sfc.path');
  if (path == null) path = '';
  var base = new URL(path ? path.replace(/\/+$/, '') + '/' : '', location.href);
  var tag = src.split(/[\/\\]/).pop().split('?')[0].replace(/\.html$/i, '');
  return fetch(new URL(src, base))
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    })
    .then(function (text) {
      var tpl = new DOMParser().parseFromString(text, 'text/html').querySelector('template');
      if (!tpl) throw new Error('no <template>');
      define(tag, tpl);
    })
    .catch(function (e) { console.warn('[sfc] ' + tag + ':', e.message) });
};

function register(root) {
  if (!root) root = document;
  toArray(root.querySelectorAll('define-component')).forEach(function (b) {
    var src = b.getAttribute('src'), name = b.getAttribute('name'), tpl = b.querySelector('template');
    b.remove();
    if (src) load(src);
    else if (name && tpl) define(name, tpl);
    else console.warn('[sfc] <define-component> needs name + <template>, or src');
  });
  return root;
}

window.sfc = { define: define, register: register };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { register() }, { once: true });
else register();
})()
