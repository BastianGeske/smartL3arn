// The preview accepts HTML/CSS only. Scripts, frames, navigation and network
// are blocked independently by the opaque-origin sandbox and the page CSP.
const owner = parent
document.addEventListener('click', event => event.preventDefault(), true)
document.addEventListener('submit', event => event.preventDefault(), true)
let initialized = false
addEventListener('message', ({ source, data }) => {
  if (source !== owner || initialized || data?.type !== 'coding-preview') return
  initialized = true
  const parsed = new DOMParser().parseFromString(data.html, 'text/html')
  parsed.querySelectorAll('script,iframe,frame,object,embed,meta,base,link,form').forEach(el => el.remove())
  for (const el of parsed.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      if (/^on/i.test(attr.name) || ['src', 'srcset', 'action', 'formaction', 'target'].includes(attr.name)) el.removeAttribute(attr.name)
    }
  }
  document.body.replaceChildren(...parsed.body.childNodes)
  const style = document.createElement('style')
  style.textContent = [...parsed.querySelectorAll('style')].map(el => el.textContent).join('\n') + '\n' + data.css
  document.head.append(style)
  ;(() => {
    const tests = data.tests.map(test => {
      try {
        const element = document.querySelector(test.selector)
        const actual = test.kind === 'exists' ? String(!!element) : test.kind === 'text' ? element?.textContent ?? ''
          : test.kind === 'attribute' ? element?.getAttribute(test.property) ?? ''
            : element ? getComputedStyle(element).getPropertyValue(test.property).trim() : ''
        const expected = test.kind === 'exists' ? 'true' : test.expected
        return { id: test.id, actual: actual.slice(0, 4000), expected, passed: !!element && actual === expected }
      } catch { return { id: test.id, actual: 'Invalid selector or property', expected: test.expected ?? '', passed: false } }
    })
    owner.postMessage({ type: 'coding-preview-result', tests }, '*')
  })()
})
owner.postMessage({ type: 'coding-preview-ready' }, '*')
