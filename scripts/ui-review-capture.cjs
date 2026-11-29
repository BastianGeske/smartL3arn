'use strict'
const fs = require('node:fs')
const path = require('node:path')

// Shared by the existing Electron checks. Only the review runner enables the
// extra theme captures and machine-readable inventory; standalone checks retain
// their original filenames and behavior.
async function captureReviewScreenshot(win, filename, profile) {
  const enabled = Boolean(process.env.UI_REVIEW_OUTPUT)
  const run = code => win.webContents.executeJavaScript(code)
  const theme = await run("document.body.classList.contains('dark')")
  const capture = async (file, alternate = false) => {
    await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
    fs.writeFileSync(file, (await win.webContents.capturePage()).toPNG())
    if (!enabled) return
    const details = await run(`(()=>{
      const router=document.querySelector('#app').__vue_app__?.config.globalProperties.$router;
      const modal=document.querySelector('dialog[open],.modal');
      const workspace=document.querySelector('main');
      const rect=e=>e?{width:e.getBoundingClientRect().width,left:e.getBoundingClientRect().left}:null;
      return {route:router?.currentRoute.value.name,path:location.hash,theme:document.body.classList.contains('dark')?'dark':'light',width:innerWidth,height:innerHeight,devicePixelRatio,scrollY,
        pageOverflow:document.documentElement.scrollWidth>innerWidth+1,
        modalOverflow:!!modal&&modal.scrollWidth>modal.clientWidth+1,
        blank:!document.querySelector('#app')?.textContent.trim(),workspace:rect(workspace),study:rect(document.querySelector('.path-study'))};
    })()`)
    fs.appendFileSync(path.join(process.env.UI_REVIEW_OUTPUT, 'captures.jsonl'), JSON.stringify({
      suite: process.env.UI_REVIEW_SUITE, profile: profile?.name || 'task-format', device: profile?.label || require('./ui-review-profiles.cjs').profiles.find(p => p.name === profile?.name)?.label || profile?.name || 'Task format sample', filename: path.relative(process.env.UI_REVIEW_OUTPUT, file), alternate, ...details,
    }) + '\n')
  }
  await capture(filename)
  if (enabled && process.env.UI_REVIEW_THEMES !== 'single') {
    const settings = "document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('settings')"
    try {
      await run(`${settings}.dark=${!theme}`)
      await capture(filename.replace(/\.png$/, `-${theme ? 'light' : 'dark'}.png`), true)
    } finally { await run(`${settings}.dark=${theme}`) }
  }
}
module.exports = { captureReviewScreenshot }
