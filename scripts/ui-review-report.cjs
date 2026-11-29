'use strict'
const fs = require('node:fs')
const path = require('node:path')
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
function writeReviewReport(output, { results, routes, mode, profiles = [] }) {
  const inventory = path.join(output, 'captures.jsonl')
  const captures = fs.existsSync(inventory) ? fs.readFileSync(inventory, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : []
  const missingRoutes = routes.filter(route => !captures.some(c => c.route === route && !c.blank))
  const missingCases = profiles.flatMap(profile => routes.filter(route => !captures.some(c => c.profile === profile.name && c.route === route && !c.blank)).map(route => ({profile:profile.name,route})))
  const metricsFile = path.join(output, 'views', 'metrics.json')
  if (fs.existsSync(metricsFile)) {
    const metrics = JSON.parse(fs.readFileSync(metricsFile, 'utf8')).metrics
    for (const c of captures) {
      const m = metrics.find(m => 'views/' + m.filename === c.filename)
      c.unreachableControls = m?.blocked?.filter(b => !b.reachable) || []
    }
  }
  const issues = captures.filter(c => c.pageOverflow || c.modalOverflow || c.blank || c.unreachableControls?.length).map(c => ({ filename: c.filename,
    reason: [c.pageOverflow && 'Horizontaler Seitenüberlauf', c.modalOverflow && 'Dialogüberlauf', c.blank && 'Leere Ansicht', c.unreachableControls?.length && 'Verdeckte Bedienelemente'].filter(Boolean).join(', ') }))
  const report = { mode, profiles, passed: results.every(r => r.passed) && !missingRoutes.length && !missingCases.length && !issues.length, results, routes, missingRoutes, missingCases, issues, captures }
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  const options = values => [...new Set(values)].sort().map(v => `<option>${escapeHtml(v)}</option>`).join('')
  const issueMap = new Map(issues.map(i => [i.filename, i.reason]))
  const cards = captures.map(c => {
    const label = path.basename(c.filename, '.png')
    const issue = issueMap.get(c.filename)
    return `<article data-device="${escapeHtml(c.device)}" data-view="${escapeHtml(c.route)}" data-theme="${c.theme}" data-width="${c.width}" data-issue="${Boolean(issue)}" data-search="${escapeHtml(`${label} ${c.route} ${c.suite} ${c.device}`.toLowerCase())}">
<a href="${escapeHtml(c.filename)}" target="_blank" rel="noopener"><img loading="lazy" src="${escapeHtml(c.filename)}" alt="${escapeHtml(`${c.route}: ${label}, ${c.width} × ${c.height}, ${c.theme}`)}"></a>
<div class="caption"><strong>${escapeHtml(label)}</strong><p>${escapeHtml(c.device)} · ${escapeHtml(c.route)} · ${c.width} × ${c.height} · ${c.theme}</p>${issue ? `<p class="bad">${escapeHtml(issue)}</p>` : ''}<a href="${escapeHtml(c.filename)}" target="_blank" rel="noopener">Screenshot öffnen ↗</a></div></article>`
  }).join('\n')
  const failures = results.filter(r => !r.passed).map(r => `<li>${escapeHtml(r.id)}: ${escapeHtml(r.error || (r.timedOut ? 'Zeitlimit erreicht' : 'Prüfung fehlgeschlagen'))} – <a href="${r.id}/run.log">Protokoll</a></li>`).join('')
  fs.writeFileSync(path.join(output, 'index.html'), `<!doctype html>
<html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>smartL3arn UI Review</title>
<style>
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;background:#f5f3fa;color:#252035}header{padding:24px 28px;background:white;border-bottom:1px solid #d9d2e5}h1{margin:0;font-size:26px}p{margin:6px 0}a{color:#6240b8}.bad{color:#a32136}.filters{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;gap:12px;padding:16px 28px;background:#fff;border-bottom:1px solid #d9d2e5}label{display:grid;gap:4px;font-size:13px}input,select{font:inherit;padding:8px;border:1px solid #aaa0bc;border-radius:6px}input[type=checkbox]{width:20px;height:20px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:20px;padding:24px 28px}article{background:white;border:1px solid #d9d2e5;border-radius:10px;overflow:hidden}article[hidden]{display:none}article img{display:block;width:100%;height:290px;object-fit:contain;object-position:top;background:#eae6f1}.caption{padding:14px;overflow-wrap:anywhere}.caption strong{font-size:14px}#count{padding:12px 28px 0}footer{padding:20px 28px}#empty{padding:28px}[hidden]{display:none!important}:focus-visible{outline:3px solid #7751d4;outline-offset:3px}
</style>
<header><h1>smartL3arn UI Review</h1><p>${captures.length} Screenshots · Modus: ${escapeHtml(mode)} · ${report.passed ? 'Automatische Prüfungen bestanden' : 'Befunde vorhanden'}</p>
<p>${routes.length - missingRoutes.length}/${routes.length} Views erfasst · ${issues.length} Layoutbefunde · ${missingCases.length} fehlende View/Gerät-Kombinationen · <a href="report.json">JSON-Bericht</a></p>
${missingCases.length ? `<details class="bad"><summary>Fehlende View/Gerät-Kombinationen (${missingCases.length})</summary><ul>${missingCases.map(c => `<li>${escapeHtml(c.profile)}: ${escapeHtml(c.route)}</li>`).join('')}</ul></details>` : ''}
${missingRoutes.length ? `<p class="bad">Nicht erfasste Views: ${missingRoutes.map(escapeHtml).join(', ')}</p>` : ''}${failures ? `<ul class="bad">${failures}</ul>` : ''}
<p>Beispieldaten, isolierte Profile, simulierte KI. Screenshots zeigen jeweils einen sichtbaren Ausschnitt; Top-/Bottom-Aufnahmen sind separat benannt. Die automatischen Checks ergänzen die visuelle Review.</p></header>
<div class="filters"><label>Suche<input id="search" type="search" placeholder="View oder Zustand …"></label><label>View<select id="view"><option value="">Alle</option>${options(captures.map(c => c.route))}</select></label><label>Gerät<select id="device"><option value="">Alle</option>${options(captures.map(c => c.device))}</select></label><label>Theme<select id="theme"><option value="">Alle</option>${options(captures.map(c => c.theme))}</select></label><label>Breite (CSS px)<select id="width"><option value="">Alle</option>${options(captures.map(c => c.width))}</select></label><label>Nur Layoutbefunde<input id="issues" type="checkbox"></label></div>
<p id="count" role="status" aria-live="polite"></p><main class="grid">${cards}</main><p id="empty" hidden>Keine passenden Screenshots.</p>
<footer>Jeder Screenshot lässt sich in Originalgröße öffnen. Fehlgeschlagene Teilprüfungen können weitere Zustände ausgelassen haben; Details stehen im jeweiligen Protokoll. Kein vollständiger Barrierefreiheitstest und kein automatischer Pixelvergleich mit einem Sollbild.</footer>
<script>
const ids=['search','view','device','theme','width','issues'];const controls=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));const cards=[...document.querySelectorAll('article')];
function filter(){let shown=0;for(const card of cards){const d=card.dataset;card.hidden=!(d.search.includes(controls.search.value.toLowerCase())&&(!controls.view.value||d.view===controls.view.value)&&(!controls.device.value||d.device===controls.device.value)&&(!controls.theme.value||d.theme===controls.theme.value)&&(!controls.width.value||d.width===controls.width.value)&&(!controls.issues.checked||d.issue==='true'));if(!card.hidden)shown++}document.getElementById('count').textContent=shown+' von '+cards.length+' Screenshots';document.getElementById('empty').hidden=shown>0}for(const c of Object.values(controls))c.addEventListener('input',filter);filter();
</script></html>`)
  return report
}
module.exports = { writeReviewReport }
