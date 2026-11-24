/**
 * Self check for the client module in a real Chromium.
 *
 * Loads `self-check.html`, which supplies a loader facade, a cordis context and a
 * slot registry around the shipped `client.js`, then reports what the module did:
 * the marked root, the geometry after zooming, the registered More-menu row, a
 * second size applied through the CSS variable, and the cleanup after disposal.
 * Run with `node tools/self-check.mjs` from the package directory.
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const PAGE = `${pathToFileURL(join(import.meta.dirname, 'self-check.html')).href}?v=${Date.now()}`

const sleep = (ms) => new Promise(resolve => { setTimeout(resolve, ms) })

const browser = spawn(EDGE, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--window-size=1200,700',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'edge-check-'))}`,
  PAGE,
], { stdio: 'ignore' })

async function pageTarget() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const targets = await response.json()
      const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl)
      if (page !== undefined) return page
    } catch {
      /* Not listening yet. */
    }
    await sleep(250)
  }
  throw new Error('headless Edge did not expose a page target')
}

const BOOT = `(async () => {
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

const SMALLER = `(async () => {
  document.documentElement.style.setProperty('--dsh-sidebar-font-scale', String(11 / 14))
  await new Promise(resolve => setTimeout(resolve, 80))
  const root = document.getElementById('root')
  const glyph = document.getElementById('glyph')
  return {
    rootWidth: Number(root.getBoundingClientRect().width.toFixed(2)),
    zoom: getComputedStyle(root).zoom,
    glyphWidth: Number(glyph.getBoundingClientRect().width.toFixed(2)),
  }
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

try {
  const target = await pageTarget()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })

  let nextId = 1
  const evaluate = (expression) => new Promise((resolve, reject) => {
    const id = nextId
    nextId += 1
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id !== id) return
      socket.removeEventListener('message', onMessage)
      if (message.error !== undefined) reject(new Error(JSON.stringify(message.error)))
      else if (message.result.exceptionDetails !== undefined) reject(new Error(JSON.stringify(message.result.exceptionDetails)))
      else resolve(message.result.result.value)
    }
    socket.addEventListener('message', onMessage)
    socket.send(JSON.stringify({
      id,
      method: 'Runtime.evaluate',
      params: { expression, returnByValue: true, awaitPromise: true },
    }))
  })

  const ready = async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const state = await evaluate('({ ready: document.readyState, boot: typeof window.__boot })')
      if (state.ready === 'complete' && state.boot === 'function') return
      await sleep(200)
    }
    throw new Error('self-check page did not finish loading')
  }

  await ready()
  const boot = await evaluate(BOOT)
  const smaller = await evaluate(SMALLER)
  const disposed = await evaluate(DISPOSE)
  console.log(JSON.stringify({ boot, smaller, disposed }, null, 2))
  socket.close()
} finally {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(browser.pid)], { stdio: 'ignore' })
  } catch {
    /* Already gone. */
  }
}
