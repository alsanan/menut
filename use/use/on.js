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
 * .passive .outside .debounce.300). The code is compiled with AsyncFunction, so a CSP
 * needs 'unsafe-eval' — as inline onclick="" needs 'unsafe-inline'.
 * sugar.js is expected next to use.js (behaviors/ is one level below).
 */
import '../sugar.js'
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor

export default (el, { signal }) => {
  for (const a of [...el.attributes]) {
    if (!a.name.startsWith('on:')) continue
    let fn
    try { fn = new AsyncFunction('e', a.value) } catch (err) { console.warn('[on]', a.name, err.message); continue }
    el.on(a.name.slice(3), e => fn.call(el, e).catch(err => console.warn('[on]', a.name, err)), { signal })
  }
}
