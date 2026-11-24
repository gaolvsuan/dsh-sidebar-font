/**
 * Measure the zoom candidates in a real Chromium.
 *
 * Launches headless Edge against `zoom-probe.html` on a fresh port and profile,
 * evaluates a measurement over every candidate column, prints the geometry as
 * JSON, and force-closes the browser tree. Run with `node tools/probe.mjs` from
 * the package directory.
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9400 + Math.floor(Math.random() * 400)
const PAGE = `${pathToFileURL(join(import.meta.dirname, 'zoom-probe.html')).href}?v=${Date.now()}`

const sleep = (ms) => new Promise(resolve => { setTimeout(resolve, ms) })

const browser = spawn(EDGE, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--window-size=1400,700',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'edge-probe-'))}`,
  PAGE,
], { stdio: 'ignore' })

/** Poll the DevTools HTTP endpoint until the page target appears. */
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

const MEASURE = `(() => [...document.querySelectorAll('.col')].map((col) => {
  const el = col.querySelector('.root')
  const rect = el.getBoundingClientRect()
  const colRect = col.getBoundingClientRect()
  const glyph = el.querySelector('.glyph').getBoundingClientRect()
  const text = el.querySelector('.inner').getBoundingClientRect()
  const style = getComputedStyle(el)
  return {
    id: el.id,
    classes: el.className,
    colWidth: Number(colRect.width.toFixed(2)),
    width: Number(rect.width.toFixed(2)),
    height: Number(rect.height.toFixed(2)),
    glyph: Number(glyph.width.toFixed(2)),
    innerWidth: Number(text.width.toFixed(2)),
    fontSize: style.fontSize,
    zoom: style.zoom,
    transform: style.transform,
  }
}))()`

try {
  const target = await pageTarget()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  const result = await new Promise((resolve, reject) => {
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id !== 1) return
      if (message.error !== undefined) reject(new Error(JSON.stringify(message.error)))
      else resolve(message.result)
    })
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: MEASURE, returnByValue: true } }))
  })
  console.log(JSON.stringify(result.result.value, null, 2))
  socket.close()
} finally {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(browser.pid)], { stdio: 'ignore' })
  } catch {
    /* Already gone. */
  }
}
