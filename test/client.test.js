import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const key = 'dsh-sidebar-font:size'

function storage() {
  return {
    value: null,
    writes: 0,
    getItem(name) { return name === key ? this.value : null },
    setItem(name, value) {
      assert.equal(name, key)
      this.value = value
      this.writes++
    },
  }
}

function page(shared) {
  let entry, dispose, scale, row
  const handlers = new Set()
  const window = {
    __ModuleLoader__: { load(module) { entry = module } },
    get localStorage() {
      if (!shared) throw new Error('Storage blocked')
      return shared
    },
    addEventListener(type, fn) { if (type === 'storage') handlers.add(fn) },
    removeEventListener(type, fn) { if (type === 'storage') handlers.delete(fn) },
  }
  const style = {
    setProperty(name, value) { if (name === '--dsh-sidebar-font-scale') scale = Number(value) },
    removeProperty() { scale = undefined },
  }
  runInNewContext(source, {
    window,
    document: {
      documentElement: { style, lang: 'en' },
      head: { append() {} },
      getElementById: () => null,
      createElement: () => ({ remove() {} }),
      querySelectorAll: () => [],
    },
    MutationObserver: class { observe() {} disconnect() {} },
  })
  const plugin = entry.factory(() => ({
    createElement(type, props, ...children) {
      return typeof type === 'function' ? type(props) : { props, children }
    },
    useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
  }))
  function mount() {
    plugin.apply({
      effect(fn) { dispose = fn() },
      slots: {
        inject(_name, fn) { fn() },
        register(options, component) {
          if (options.name === 'sidebar.panellist.actions') row = component
        },
      },
    })
  }
  mount()
  const stepper = () => row().children.find(child => child.props.className === 'dsh-sb-font-stepper')
  return {
    mount,
    dispose: () => dispose(),
    handlers,
    scale: () => scale,
    size: () => stepper().children[1].children[0],
    increase: () => stepper().children[2].props.onClick(),
    event(overrides) {
      for (const callback of handlers) callback({ storageArea: shared, key, ...overrides })
    },
  }
}

test('other windows track the latest size without echoing writes or replaying stale events', () => {
  const shared = storage()
  const a = page(shared)
  const b = page(shared)
  a.increase()
  b.event({ newValue: '14' })
  assert.equal(b.size(), '14px')
  assert.equal(b.scale(), 1)
  b.increase()
  a.event({ newValue: '15' })
  b.event({ newValue: '14' })
  assert.equal(a.size(), '15px')
  assert.equal(b.size(), '15px')
  assert.equal(shared.writes, 2)
})

test('ignore unrelated keys and sessionStorage, reset on removal, clear or invalid values', () => {
  const shared = storage()
  const view = page(shared)
  shared.value = '10'
  view.event({ key: 'another-key' })
  view.event({ storageArea: storage() })
  assert.equal(view.size(), '13px')
  for (const invalid of [null, '9', '17', '11.5', 'invalid']) {
    shared.value = '10'
    view.event()
    assert.equal(view.size(), '10px')
    shared.value = invalid
    view.event({ newValue: invalid })
    assert.equal(view.size(), '13px')
  }
  view.increase()
  shared.value = null
  view.event({ key: null })
  assert.equal(view.size(), '13px')
  assert.equal(shared.writes, 1)
})

test('disposal detaches storage listeners and remount restores the scale and rereads storage', () => {
  const shared = storage()
  const view = page(shared)
  for (const size of [13, 16]) {
    view.dispose()
    assert.equal(view.handlers.size, 0)
    shared.value = String(size)
    view.event()
    assert.equal(view.scale(), undefined)
    view.mount()
    assert.equal(view.handlers.size, 1)
    assert.equal(view.scale(), size / 14)
  }
})

test('blocked storage and failed writes still allow local adjustments', () => {
  const blocked = page(null)
  blocked.increase()
  blocked.dispose()
  blocked.mount()
  assert.equal(blocked.size(), '14px')
  const readOnly = page({ getItem: () => '10', setItem() { throw new Error('Quota exceeded') } })
  readOnly.increase()
  assert.equal(readOnly.size(), '11px')
  assert.equal(readOnly.scale(), 11 / 14)
})
