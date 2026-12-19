/**
 * Self check for the client module in a real Chromium.
 *
 * Loads `self-check.html`, which supplies a loader facade, a cordis context and a
 * slot registry around the shipped `client.js`, then reports what the module did:
 * the marked root, the geometry after zooming, the registered More-menu row, a
 * second size, sidebar lifecycle, interface language, and cleanup after disposal.
 * Run with `node tools/self-check.mjs` from the package directory.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const BOOT = `(async () => {
  Object.defineProperty(navigator, 'language', { value: 'en-US' })
  window.__boot()
  await new Promise(resolve => setTimeout(resolve, 150))
  const root = document.getElementById('root')
  const glyph = document.getElementById('glyph')
  const title = document.getElementById('title')
  return {
    marked: root.hasAttribute('data-dsh-sidebar-font-root'),
    rootWidth: Number(root.getBoundingClientRect().width.toFixed(2)),
    rootHeight: Number(root.getBoundingClientRect().height.toFixed(2)),
    zoom: getComputedStyle(root).zoom,
    glyphWidth: Number(glyph.getBoundingClientRect().width.toFixed(2)),
    titleFontSize: getComputedStyle(title).fontSize,
    titleLineHeight: getComputedStyle(title).lineHeight,
    scaleVariable: document.documentElement.style.getPropertyValue('--dsh-sidebar-font-scale'),
    stylePresent: document.getElementById('dsh-sidebar-font') !== null,
    registrations: window.__registrations.map(entry => entry.options),
    effectLabels: window.__effects.map(entry => entry.label),
  }
})()`

const STORAGE = `(async () => {
  const peer = document.createElement('iframe')
  document.body.append(peer)
  const key = 'dsh-sidebar-font:size'
  const scale = () => Number(document.documentElement.style.getPropertyValue('--dsh-sidebar-font-scale'))
  const write = value => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Missing storage event')), 1500)
    window.addEventListener('storage', () => {
      clearTimeout(timer)
      resolve(scale())
    }, { once: true })
    if (value === null) peer.contentWindow.localStorage.removeItem(key)
    else peer.contentWindow.localStorage.setItem(key, value)
  })
  const remote = await write('16')
  const reset = await write(null)
  peer.remove()
  return { remote, reset }
})()`

const MUTATIONS = `(async () => {
  const root = document.getElementById('root')
  const marked = () => root.hasAttribute('data-dsh-sidebar-font-root')
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const chat = document.createElement('main')
  document.body.append(chat)
  await settle()
  const query = document.querySelectorAll
  let scans = 0
  document.querySelectorAll = function (selector) {
    if (selector === '[data-sidebar-scrollport]') scans++
    return query.call(this, selector)
  }
  try {
    for (let index = 0; index < 10; index++) {
      chat.insertAdjacentHTML('beforeend', '<p><span>Message</span></p>')
      chat.append('Stream update')
      await settle()
    }
    chat.remove()
    await settle()
  } finally {
    delete document.querySelectorAll
  }
  const sibling = document.querySelector('[data-rightbar-col]')
  const frame = sibling.parentElement
  sibling.remove()
  await settle()
  const detached = marked()
  frame.append(sibling)
  await settle()
  return { scans, detached, restored: marked() }
})()`

const REMOUNT = `(async () => {
  const mark = 'data-dsh-sidebar-font-root'
  const anchor = document.querySelector('[data-sidebar-scrollport]')
  const root = document.getElementById('root')
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  anchor.removeAttribute('data-sidebar-scrollport')
  await settle()
  const collapsed = root.hasAttribute(mark)
  anchor.setAttribute('data-sidebar-scrollport', '')
  await settle()
  const expanded = root.hasAttribute(mark)
  const replacement = root.cloneNode(true)
  replacement.removeAttribute(mark)
  replacement.style.gridTemplateColumns = '1fr'
  root.replaceWith(replacement)
  await settle()
  return { collapsed, expanded, oldMarked: root.hasAttribute(mark), replacementMarked: replacement.hasAttribute(mark) }
})()`

const LABELS = `(() => {
  const { options } = window.__registrations.find(entry => entry.options.name === 'sidebar.panellist')
  const moreRow = window.__registrations.find(entry => entry.options.name === 'sidebar.panellist.actions').component
  const bundleCard = window.__registrations.find(entry => entry.options.name === 'plugins.bundle.config').component
  const labels = () => [options.label(), moreRow().props['aria-label'], bundleCard().props['aria-label']]
  const chinese = labels()
  document.documentElement.lang = 'en'
  return { chinese, english: labels() }
})()`

const ADJACENT = `(async () => {
  const marker = 'data-dsh-sidebar-font-root'
  const root = document.getElementById('root')
  const sidebar = root.parentElement.parentElement
  const frame = sidebar.parentElement
  const center = document.createElement('div')
  center.className = 'test_centerCol'
  frame.prepend(center)
  sidebar.classList.add('test_sidebarCol')
  const detached = document.createElement('aside')
  document.body.prepend(detached)
  const right = frame.querySelector('[data-rightbar-col]')
  const addDecoy = (parent) => {
    const decoy = document.createElement('div')
    decoy.className = 'test_root'
    decoy.innerHTML = '<div><div data-sidebar-scrollport></div></div>'
    parent.append(decoy)
    return decoy
  }
  const decoys = [addDecoy(detached), addDecoy(center), addDecoy(right)]
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await settle()
  const expanded = [root, ...decoys].map(element => element.hasAttribute(marker))
  const anchor = root.querySelector('[data-sidebar-scrollport]')
  anchor.removeAttribute('data-sidebar-scrollport')
  await settle()
  const collapsed = [root, ...decoys].map(element => element.hasAttribute(marker))
  anchor.setAttribute('data-sidebar-scrollport', '')
  await settle()
  return { expanded, collapsed, restored: root.hasAttribute(marker) }
})()`

const SMALLER = `(async () => {
  const more = window.__registrations.find(({ options }) => options.name === 'sidebar.panellist.actions').component()
  findControls(more, 'dsh-sb-font-preset')[0].props.onClick()
  await new Promise(resolve => setTimeout(resolve, 80))
  const root = document.getElementById('root')
  const glyph = document.getElementById('glyph')
  return {
    rootWidth: Number(root.getBoundingClientRect().width.toFixed(2)),
    zoom: getComputedStyle(root).zoom,
    glyphWidth: Number(glyph.getBoundingClientRect().width.toFixed(2)),
  }
})()`

const PRESETS = `(() => {
  const render = (name) => window.__registrations.find(({ options }) => options.name === name).component()
  const surfaces = ['sidebar.panellist.actions', 'plugins.bundle.config', 'main']
  const controls = (name, className) => findControls(render(name), className)
  const values = () => surfaces.map(name => controls(name, 'dsh-sb-font-value')[0].children[0])
  const active = () => surfaces.map(name => controls(name, 'dsh-sb-font-preset')
    .find(button => button.props['aria-pressed'])?.props['aria-label'] ?? null)
  const set = (name, preset) => controls(name, 'dsh-sb-font-preset')[preset].props.onClick()
  const root = document.getElementById('root')
  const width = root.getBoundingClientRect().width
  const compact = { values: values(), active: active() }
  controls('main', 'dsh-sb-font-step')[1].props.onClick()
  const next = values()
  controls('plugins.bundle.config', 'dsh-sb-font-step')[0].props.onClick()
  const minimum = {
    values: values(),
    disabled: surfaces.map(name => controls(name, 'dsh-sb-font-step')[0].props.disabled),
    stored: localStorage.getItem('dsh-sidebar-font:size'),
  }
  set('main', 1)
  const comfortable = { values: values(), active: active(), zoom: Number(getComputedStyle(root).zoom) }
  controls('plugins.bundle.config', 'dsh-sb-font-step')[1].props.onClick()
  const custom = { values: values(), active: active() }
  set('sidebar.panellist.actions', 2)
  const reset = { values: values(), active: active(), stored: localStorage.getItem('dsh-sidebar-font:size') }
  return { compact, next, minimum, comfortable, custom, reset, widthUnchanged: root.getBoundingClientRect().width === width }
})()`

const DISPOSE = `(async () => {
  for (const entry of window.__effects) entry.dispose()
  await new Promise(resolve => setTimeout(resolve, 80))
  const root = document.getElementById('root')
  return {
    marked: root.hasAttribute('data-dsh-sidebar-font-root'),
    stylePresent: document.getElementById('dsh-sidebar-font') !== null,
    scaleVariable: document.documentElement.style.getPropertyValue('--dsh-sidebar-font-scale'),
  }
})()`

const directory = mkdtempSync(join(tmpdir(), 'dsh-sidebar-check-'))
const page = join(directory, 'self-check.html')
const base = pathToFileURL(import.meta.dirname + sep).href
const testScript = `
<pre id="self-check-result"></pre>
<script>
const result = document.getElementById('self-check-result')
// Give MutationObserver callbacks deterministic frame boundaries in headless mode.
window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 0)
window.cancelAnimationFrame = clearTimeout
function findControls(element, className) {
  if (typeof element?.type === 'function') return findControls(element.type(element.props ?? {}), className)
  if (element?.props?.className === className) return [element]
  return element?.children?.flatMap(child => findControls(child, className)) ?? []
}
;(async () => {
  const boot = await ${BOOT}
  const storage = await ${STORAGE}
  const mutations = await ${MUTATIONS}
  const smaller = await ${SMALLER}
  const remount = await ${REMOUNT}
  const adjacent = await ${ADJACENT}
  const labels = await ${LABELS}
  const presets = await ${PRESETS}
  const disposed = await ${DISPOSE}
  result.textContent = encodeURIComponent(JSON.stringify({ boot, storage, mutations, smaller, remount, adjacent, labels, presets, disposed }))
})().catch(error => { result.textContent = encodeURIComponent(JSON.stringify({ error: error.message })) })
</script>`

try {
  const fixture = readFileSync(join(import.meta.dirname, 'self-check.html'), 'utf8')
  writeFileSync(page, fixture.replace('<head>', `<head><base href="${base}">`).replace('</body>', testScript + '</body>'), 'utf8')
  const html = execFileSync(EDGE, [
    '--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
    '--window-size=1200,700', '--virtual-time-budget=5000', '--dump-dom',
    `--user-data-dir=${join(directory, 'profile')}`, pathToFileURL(page).href,
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000, windowsHide: true })
  const report = /<pre id="self-check-result">([^<]+)<\/pre>/.exec(html)
  assert.ok(report, 'Edge did not finish the sidebar self-check')
  const results = JSON.parse(decodeURIComponent(report[1]))
  assert.equal(results.error, undefined)
  const { boot, storage, mutations, smaller, remount, adjacent, labels, presets, disposed } = results
  console.log(JSON.stringify(results, null, 2))
  assert.equal(boot.marked, true)
  assert.deepEqual(storage, { remote: 16 / 14, reset: 13 / 14 })
  assert.deepEqual(mutations, { scans: 0, detached: false, restored: true })
  assert.equal(boot.rootWidth, smaller.rootWidth)
  assert.ok(Math.abs(Number(smaller.zoom) - 10 / 14) < 0.00001)
  assert.ok(smaller.glyphWidth < boot.glyphWidth)
  assert.ok(boot.registrations.some(({ name }) => name === 'sidebar.panellist.actions'))
  assert.deepEqual(remount, { collapsed: false, expanded: true, oldMarked: false, replacementMarked: true })
  assert.deepEqual(adjacent, { expanded: [true, false, false, false], collapsed: [false, false, false, false], restored: true })
  assert.deepEqual(labels, {
    chinese: ['侧边栏字号', '侧边栏字号', '侧边栏字号'],
    english: ['Sidebar text size', 'Sidebar text size', 'Sidebar text size'],
  })
  assert.deepEqual(presets.compact, { values: Array(3).fill('10px'), active: Array(3).fill('Compact (10px)') })
  assert.deepEqual(presets.next, Array(3).fill('11px'))
  assert.deepEqual(presets.minimum, { values: Array(3).fill('10px'), disabled: Array(3).fill(true), stored: '10' })
  assert.ok(Math.abs(presets.comfortable.zoom - 15 / 14) < 0.00001)
  assert.deepEqual(presets.comfortable.values, Array(3).fill('15px'))
  assert.deepEqual(presets.comfortable.active, Array(3).fill('Comfortable (15px)'))
  assert.deepEqual(presets.custom, { values: Array(3).fill('16px'), active: Array(3).fill(null) })
  assert.deepEqual(presets.reset, { values: Array(3).fill('13px'), active: Array(3).fill('Restore default (13px)'), stored: '13' })
  assert.equal(presets.widthUnchanged, true)
  assert.deepEqual(disposed, { marked: false, stylePresent: false, scaleVariable: '' })
} finally {
  const prefix = resolve(tmpdir(), 'dsh-sidebar-check-')
  if (resolve(directory).startsWith(prefix)) rmSync(directory, { recursive: true, force: true, maxRetries: 3 })
}
