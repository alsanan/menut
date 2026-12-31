# uses behavior conventions

Every behavior in `use/` follows this contract. It is the internal style
manual: new behaviors must comply by contract, not by convenience.

## 1. Event names: `<behavior>:<event>`

- Always namespaced with the behavior name and a colon: `sortable:sorted`,
  `filter:filtered`, `copy:copied`, `sse:received`, `render:rendered`,
  `html:injected`, `mask:changed`, `persist:restored`, `sort-table:sorted`.
- Lowercase. When the event reports a result or an action, use the past
  participle (`received`, `opened`, `errored`, `sorted`, `injected`).
- Events are `CustomEvent` with `bubbles: true`.
- The namespace makes listeners searchable and avoids collisions:
  `on:sse:received="…"` or `el.addEventListener('sse:received', fn)`.

## 2. Event detail: `{ data, meta }`

Always both keys (`meta` may be `{}`), never ad-hoc top-level keys:

```js
{ data, meta }
```

- `data`: the payload (what arrived or what happened).
- `meta`: context (counters, mode, direction, id, URL, raw text…).

| Event | data | meta |
|---|---|---|
| `sortable:sorted` | the moved item (or `null` for a command) | `{ from, to }` · `{ command }` |
| `filter:filtered` | the query | `{ shown, total }` |
| `sort-table:sorted` | the header text | `{ index, direction }` |
| `copy:copied` | the copied text | `{}` |
| `mask:changed` | the input value | `{ complete, valid }` |
| `persist:restored` | the restored value | `{ key }` |
| `sse:received` | parsed JSON, or the raw string | `{ raw, event, id, url }` |
| `sse:opened` | `null` | `{ url }` |
| `sse:errored` | `null` | `{ url, readyState, event }` |
| `render:rendered` | items (the data that was rendered) | `{ count, mode }` |
| `html:injected` | the injected value | `{ count, mode }` |

## 3. State: plain attributes

Every behavior with internal state exposes a plain, non-ARIA attribute as its
public hook:

- `[copied]`, `[streaming]`, `[error]`, `[complete]`, `[dragging]`, `[grabbed]`
- `[sorted-by="ascending|descending"]` on the active `<th>`

ARIA is **additional**, never the only hook: `sort-table` also sets
`aria-sort` for accessibility, but users of the behavior read `[sorted-by]`.

Attributes are removed on unwire (through the abort signal). Presence means
true; a value carries the state when there is more than one.

**Exception:** `persist` keeps its state in `localStorage` / `sessionStorage`
by design (that is its purpose). It exposes no DOM attribute; a restore is
announced with `persist:restored` plus the native `input` / `change` events.

## 4. Modifiers: `.modifier` or `.modifier.VALUE`

- Boolean modifiers are bare: `.once .prevent .stop .self .capture .passive .outside`.
- Parameterised modifiers take exactly one value: `.debounce.400`.
  In JavaScript specs `=` is also accepted: `.debounce=400`.
- Read left to right; a value belongs to the modifier before it.
- Value-taking modifiers are declared in the `MODIFIERS` registry in
  `sugar.js` (`{ debounce: 1 }`). Adding `throttle` is one entry (`throttle: 1`),
  and `.throttle.200` starts working with no parser changes.
- New modifiers must fit one of the two forms.

## 5. Input/output symmetry

- **Input**: element attributes.
- **Output**: events (section 1).
- **Side effects**: attributes (section 3).

A behavior that changes internal state emits an event describing it
(`mask:changed`, `sort-table:sorted`, `persist:restored`). Exceptions are
deliberate and listed here:

- `on` emits nothing: it is the raw listener primitive (it runs your code).
- `persist` re-emits real `input`/`change` events on restore, in addition to
  `persist:restored`, so native form logic reacts.
- `sse` also re-emits nothing else: the native stream events are consumed and
  exposed through `sse:received`.

## 6. Lifetime

Each behavior instance gets its own `AbortController`. `signal` aborts on
`unwire()` / `handle.destroy()`. Use `addEventListener(…, { signal })` for
listeners and `signal.addEventListener('abort', …)` for resources that do
not accept a signal (timers, `EventSource`, observers). A behavior may also
return a cleanup function or an object with `destroy`; an object is exposed
as `uses.of(el)[0].api`.
