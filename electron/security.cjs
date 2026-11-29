'use strict'
const path = require('node:path')
const { fileURLToPath } = require('node:url')

function isAppUrl(url, expectedUrl) {
  return typeof url === 'string' && url.split('#')[0] === expectedUrl
}
function isTrustedSender(event, webContents, appUrl) {
  return Boolean(webContents && event.sender === webContents
    && event.senderFrame === webContents.mainFrame && isAppUrl(event.senderFrame?.url, appUrl))
}
function configureWindowSecurity(win, appUrl) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  for (const event of ['will-navigate', 'will-redirect']) {
    win.webContents.on(event, (navigation, url) => {
      if (!isAppUrl(typeof url === 'string' ? url : navigation.url, appUrl)) navigation.preventDefault()
    })
  }
  win.webContents.on('will-frame-navigate', navigation => {
    if (!isAppUrl(navigation.url, appUrl) && !(navigation.isMainFrame === false && navigation.url === 'about:srcdoc')) navigation.preventDefault()
  })
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  win.webContents.session.setPermissionCheckHandler(() => false)
  // Native private configuration lives outside web-dist. File-origin fetches
  // must not let a renderer read it (or arbitrary local files).
  const rendererRoot = fileURLToPath(new URL('.', appUrl))
  win.webContents.session.webRequest?.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    let allowed = false
    try {
      const url = new URL(details.url)
      if (url.protocol === 'file:') {
        const relative = path.relative(rendererRoot, fileURLToPath(url))
        allowed = relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
      } else allowed = ['about:', 'data:', 'blob:', 'devtools:'].includes(url.protocol)
    } catch { /* Malformed URLs are denied. */ }
    callback({ cancel: !allowed })
  })
}
module.exports = { isTrustedSender, configureWindowSecurity }
