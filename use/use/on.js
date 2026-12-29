/**
 * on — listeners written as attributes, right on the element (locality of behavior).
 *
 *   <ul use="sortable on" on:sorted="save(e.detail)">
 *   <button use="on" on:click.once="alert('hola')">
 *   <div use="on" on:--saluda="log(e.source.textContent)">            invoker command
 *   <input use="on" on:input.debounce.400="buscar(this.value)">
 *
 * `e` is the event and `this` the element; `await` works at the top level of the code.
 * Event names and modifiers are those of sugar.js (.once .prevent .stop .self .capture
 * .passive .outside .debounce.300). Compiled functions are cached per expression.
 * The code is compiled with AsyncFunction, so a CSP needs 'unsafe-eval' — as inline
 * onclick="" needs 'unsafe-inline'. sugar.js is loaded from next to use.js if the
 * page did not load it already, so modifiers keep working with a custom `path`.
 */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
const cache = new Map()                      // expression → compiled function (shared by every element)

if (!EventTarget.prototype.on) {
  const tag = document.querySelector('script[src*="use.js"]')
  await import(new URL('sugar.js', tag?.src ?? location.href).href)
    .catch(() => console.warn('[on] sugar.js not found: modifiers are ignored'))
}

export default (el, { signal }) => {
  for (const a of [...el.attributes]) {
    if (!a.name.startsWith('on:')) continue
    let fn = cache.get(a.value)
    if (!fn) {
      try { fn = new AsyncFunction('e', a.value); cache.set(a.value, fn) }
      catch (err) { console.warn('[on]', a.name, err.message); continue }
    }
    const run = e => fn.call(el, e).catch(err => console.warn('[on]', a.name, err))
    if (el.on) el.on(a.name.slice(3), run, { signal })
    else el.addEventListener(a.name.slice(3).split('.')[0], run, { signal })
  }
}
