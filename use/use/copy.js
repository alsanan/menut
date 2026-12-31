/**
 * copy — copy text to the clipboard on click.
 *   <button use="copy" for="#code">Copy</button>     copies value/text of #code
 *   <button use="copy" text="hello">Copy</button>    copies a fixed text
 * Sets [copied] for 1.5 s (style it: [copied]::after { content: " ✓" }) and
 * fires `copy:copied` with detail = { data: text, meta: {} }.
 * Needs https or localhost (Clipboard API).
 */
import { emit } from './_util.js'

export default (el, { signal }) => {
  let timer
  el.addEventListener('click', async () => {
    const src = el.hasAttribute('for') ? document.querySelector(el.getAttribute('for')) : null
    const text = src ? (src.value ?? src.innerText) : el.getAttribute('text')
    if (text == null) return console.warn('[copy] nothing to copy: add for="#id" or text="…"')
    try { await navigator.clipboard.writeText(text) } catch (e) { return console.warn('[copy]', e.message) }
    el.setAttribute('copied', '')
    emit(el, 'copy:copied', text)
    clearTimeout(timer)
    timer = setTimeout(() => el.removeAttribute('copied'), 1500)
  }, { signal })
  signal.addEventListener('abort', () => { clearTimeout(timer); el.removeAttribute('copied') })
}
