/**
 * mask — format an <input> while typing.
 *   <input use="mask" mask="000 00 00 00">
 *   <input use="mask" mask="AA00 0000 0000 0000 0000 0000" upper>
 * Slots:  0 = digit   A = letter   * = letter or digit.   Anything else is literal.
 * Sets maxlength, inputmode (numeric if only digits), [complete] when every slot
 * is filled, and a validity message while it is incomplete (so :invalid works).
 * Fires `mask:changed` with detail = { data: value, meta: { complete, valid } }.
 */
import { emit } from './_util.js'

export default (el, { signal }) => {
  const mask = el.getAttribute('mask')
  if (!mask) return console.warn('[mask] missing mask="…"', el)
  const upper = el.hasAttribute('upper')
  const slot = c => c === '0' ? /\d/ : c === 'A' ? /\p{L}/u : c === '*' ? /[\p{L}\d]/u : null
  const total = [...mask].filter(slot).length

  const format = value => {
    let out = '', j = 0, n = 0
    for (const ch of value) {
      let lit = '', k = j
      while (k < mask.length && !slot(mask[k])) lit += mask[k++]
      if (k >= mask.length) break
      if (!slot(mask[k]).test(ch)) continue
      out += lit + (upper ? ch.toUpperCase() : ch)
      j = k + 1; n++
    }
    return [out, n]
  }

  const apply = () => {
    const caret = el.selectionStart
    const [out, n] = format(el.value)
    if (out !== el.value) {
      const pos = el.selectionStart == null ? null : format(el.value.slice(0, caret))[0].length
      el.value = out
      if (pos != null) el.setSelectionRange(pos, pos)
    }
    el.toggleAttribute('complete', n === total)
    el.setCustomValidity(!out || n === total ? '' : 'Incomplet')
  }

  el.maxLength = mask.length
  if (!el.hasAttribute('inputmode')) el.inputMode = /[A*]/.test(mask) ? 'text' : 'numeric'
  el.addEventListener('input', () => {
    apply()
    emit(el, 'mask:changed', el.value, { complete: el.hasAttribute('complete'), valid: el.validity.valid })
  }, { signal })
  apply()
  signal.addEventListener('abort', () => { el.removeAttribute('complete'); el.setCustomValidity('') })
}
