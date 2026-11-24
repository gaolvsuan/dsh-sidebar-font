/**
 * Client half of dsh-sidebar-font.
 *
 * The sidebar sizes are hardcoded per component: the sidebar root declares 14px,
 * row titles pin 14px of their own, glyph boxes are 18px and row heights are set
 * in pixels. No setting reaches them, so this module scales the whole sidebar
 * instead of patching each size: it marks the sidebar root and applies one `zoom`
 * factor there, which shrinks text, line heights, icon boxes and paddings by the
 * same ratio. The root keeps the column's own size because width and height are
 * divided by that factor before the zoom is applied.
 *
 * The scroll area publishes `data-sidebar-scrollport` while the sidebar is
 * expanded; it is the stable hook used to find the root (`<hash>_root` above the
 * scroll region, with a fixed-depth fallback). React keeps those elements across
 * re-renders, and a MutationObserver re-marks after a remount or a drawer cycle.
 *
 * The size is chosen in the sidebar's More menu, which takes contributions in
 * `sidebar.panellist.actions`. The chosen value lives in localStorage per browser
 * and is pushed into `--dsh-sidebar-font-scale` on the document element.
 */
window.__ModuleLoader__.load({
  id: 'dsh-sidebar-font',
  factory(require) {
    /* The size row needs React from the browser module table; the scaling does not, so a
       missing module must not take the stylesheet and the marking down with it. */
    let React = null
    try {
      React = require('react')
    } catch {
      React = null
    }
    const h = React === null ? null : React.createElement

    /** Sidebar base text size in DSH; the zoom factor is the chosen size over it. */
    const BASE_SIZE = 14
    /** Chosen sidebar text size bounds in CSS pixels. */
    const MIN_SIZE = 11
    const MAX_SIZE = 16
    const DEFAULT_SIZE = 13
    /** Attribute marking the sidebar root the zoom applies to. */
    const MARK = 'data-dsh-sidebar-font-root'
    /** Document property carrying the zoom factor. */
    const SCALE_VAR = '--dsh-sidebar-font-scale'
    /** Id of the injected stylesheet, so a re-mount replaces it instead of stacking. */
    const STYLE_ID = 'dsh-sidebar-font'
    /** Panel id of the size page and its sidebar launcher row. */
    const PANEL_ID = 'sidebar-font'
    /** Per-browser storage of the chosen size. */
    const STORAGE_KEY = 'dsh-sidebar-font:size'
    /** Locale namespace for the More-menu row. */
    const NAMESPACE = 'sidebar-font'
    /** Stable hook: present on the sidebar scroll area while it is expanded. */
    const ANCHOR = '[data-sidebar-scrollport]'
    /**
     * Columns the shell frame renders beside the sidebar. Finding one as a direct
     * sibling proves the walk reached the frame, so the search stops at the
     * sidebar column instead of climbing onto the frame.
     */
    const SHELL_SIBLINGS = ':scope > [data-rightbar-col], :scope > [data-shell-overlay], :scope > [data-shell-bottom]'
    /** Strings of the More-menu row, used when the locale service is unavailable. */
    const DICTIONARIES = {
      zh: {
        title: '侧边栏字号',
        smaller: '减小字号',
        larger: '增大字号',
        description: '文字、行高和图标一起按比例缩放，范围 11–16px。会话正文仍使用「设置 → 通用」里的字号。',
      },
      en: {
        title: 'Sidebar text size',
        smaller: 'Smaller text',
        larger: 'Larger text',
        description: 'Scales the sidebar text, row heights and icons together, 11–16px. The conversation keeps the size from Settings.',
      },
    }
    const FALLBACK_SCALE = (DEFAULT_SIZE / BASE_SIZE).toFixed(4)
    const CSS = `
[${MARK}]:has([data-sidebar-scrollport]) {
  zoom: var(${SCALE_VAR}, ${FALLBACK_SCALE}) !important;
  width: 100% !important;
  height: 100% !important;
}
.dsh-sb-font-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 6px 0 10px;
  margin: 2px 0 0;
  box-sizing: border-box;
  border-radius: var(--dsw-radius-md, 8px);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  font-family: inherit;
  line-height: 20px;
}
.dsh-sb-font-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14)); }
.dsh-sb-font-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-sb-font-value {
  flex: none;
  min-width: 30px;
  text-align: right;
  color: var(--dsw-alias-label-secondary, inherit);
  font-variant-numeric: tabular-nums;
}
.dsh-sb-font-step {
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}
.dsh-sb-font-step:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.2)); }
.dsh-sb-font-step:disabled { opacity: 0.4; cursor: default; }
.dsh-sb-font-stepper { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.dsh-sb-font-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 16px 0 4px;
  padding: 14px 16px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  border-radius: var(--dsw-radius-md, 10px);
  color: var(--dsw-alias-label-primary, inherit);
  font-family: inherit;
}
.dsh-sb-font-card-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.dsh-sb-font-card-title { font-size: 14px; font-weight: 600; line-height: 22px; }
.dsh-sb-font-card-desc {
  margin: 0;
  font-size: 12px;
  line-height: 19px;
  color: var(--dsw-alias-label-tertiary, inherit);
}
.dsh-sb-font-page { height: 100%; overflow: auto; padding: 24px 28px; box-sizing: border-box; }
.dsh-sb-font-page-inner { max-width: 680px; margin: 0 auto; }
.dsh-sb-font-page .dsh-sb-font-card { margin-top: 0; }
`

    /** Read the stored size, falling back to the default when absent or invalid. */
    function readStoredSize() {
      try {
        const stored = Number(window.localStorage.getItem(STORAGE_KEY))
        if (Number.isInteger(stored) && stored >= MIN_SIZE && stored <= MAX_SIZE) return stored
      } catch {
        /* Storage can be unavailable; the default still applies. */
      }
      return DEFAULT_SIZE
    }

    /** Chosen sidebar text size; the stylesheet derives its zoom factor from it. */
    let currentSize = readStoredSize()
    /** Components rendering the chosen size. */
    const listeners = new Set()
    /** Marked sidebar root, or null until the sidebar first renders. */
    let target = null

    /** Publish the chosen size as the document zoom factor. */
    function applyScale() {
      document.documentElement.style.setProperty(SCALE_VAR, String(currentSize / BASE_SIZE))
    }

    /** Store and publish a new size within the accepted range. */
    function setSize(next) {
      const clamped = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(next)))
      if (clamped === currentSize) return
      currentSize = clamped
      try {
        window.localStorage.setItem(STORAGE_KEY, String(clamped))
      } catch {
        /* The in-memory value still applies for this page. */
      }
      applyScale()
      for (const listener of listeners) listener()
    }

    /** React subscription to the chosen size. */
    function subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }

    /**
     * Collect the sidebar ancestors: the scroll area, every wrapper above it, and
     * the shell's sidebar column.
     * @returns the elements, or null while the sidebar is collapsed.
     */
    function sidebarChain() {
      const anchor = document.querySelector(ANCHOR)
      if (anchor === null) return null
      const chain = []
      let element = anchor
      while (element !== null && element !== document.body) {
        chain.push(element)
        const parent = element.parentElement
        if (parent === null) return null
        if (parent.querySelector(SHELL_SIBLINGS) !== null || parent.style.gridTemplateColumns !== '') return chain
        element = parent
      }
      return null
    }

    /**
     * Resolve the sidebar root: the chain member owning the column's content, whose
     * class ends in `_root`. The fixed-depth fallback is scroll area, scroll region,
     * root.
     * @returns the root element, or null while the sidebar is collapsed.
     */
    function sidebarRoot() {
      const chain = sidebarChain()
      if (chain === null) return null
      for (const element of chain) {
        if (typeof element.className === 'string' && /(?:^|\s)\S*_root(?:\s|$)/.test(element.className)) return element
      }
      return chain[2] ?? null
    }

    /** Drop the mark from the previously marked root. */
    function unmark() {
      target?.removeAttribute(MARK)
      target = null
    }

    /** Mark the current sidebar root, reusing an unchanged one. */
    function mark() {
      const root = sidebarRoot()
      if (root === null || root === target) return
      unmark()
      root.setAttribute(MARK, '')
      target = root
    }

    /** Smaller / current size / larger, shared by the More row and the bundle page card. */
    function Stepper(props) {
      const [size, setLocalSize] = React.useState(currentSize)
      React.useEffect(() => {
        setLocalSize(currentSize)
        return subscribe(() => { setLocalSize(currentSize) })
      }, [])
      return h('div', { className: 'dsh-sb-font-stepper' },
        h('button', {
          type: 'button',
          className: 'dsh-sb-font-step',
          'aria-label': props.translate('smaller'),
          disabled: size <= MIN_SIZE,
          onClick: () => { setSize(currentSize - 1) },
        }, '−'),
        h('span', { className: 'dsh-sb-font-value', 'aria-live': 'polite' }, `${size}px`),
        h('button', {
          type: 'button',
          className: 'dsh-sb-font-step',
          'aria-label': props.translate('larger'),
          disabled: size >= MAX_SIZE,
          onClick: () => { setSize(currentSize + 1) },
        }, '+'),
      )
    }

    /** One More-menu row: the current size with smaller and larger steps. */
    function SidebarFontRow() {
      const translate = React.useContext(TranslateContext)
      return h('div', { className: 'dsh-sb-font-row', role: 'group', 'aria-label': translate('title') },
        h('span', { className: 'dsh-sb-font-title' }, translate('title')),
        h(Stepper, { translate }),
      )
    }

    /** The bundle page card, rendered under the description and above the plugin rows. */
    function SidebarFontCard() {
      const translate = React.useContext(TranslateContext)
      return h('section', { className: 'dsh-sb-font-card', 'aria-label': translate('title') },
        h('div', { className: 'dsh-sb-font-card-row' },
          h('span', { className: 'dsh-sb-font-card-title' }, translate('title')),
          h(Stepper, { translate }),
        ),
        h('p', { className: 'dsh-sb-font-card-desc' }, translate('description')),
      )
    }

    /** Launcher row icon: a sidebar panel with text lines. */
    function SidebarFontIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 16
      return h('svg', { viewBox: '0 0 36 36', width: size, height: size, 'aria-hidden': 'true', fill: 'none' },
        h('rect', { x: 6, y: 7.5, width: 9, height: 21, rx: 2.2, stroke: 'currentColor', strokeWidth: 2.6 }),
        h('rect', { x: 19, y: 11, width: 11, height: 2.8, rx: 1.4, fill: 'currentColor' }),
        h('rect', { x: 19, y: 16.7, width: 8.6, height: 2.8, rx: 1.4, fill: 'currentColor' }),
        h('rect', { x: 19, y: 22.4, width: 6.2, height: 2.8, rx: 1.4, fill: 'currentColor' }),
      )
    }

    /** The panel page opened from the sidebar launcher. */
    function SidebarFontPanel() {
      return h('div', { className: 'dsh-sb-font-page' },
        h('div', { className: 'dsh-sb-font-page-inner' }, h(SidebarFontCard)),
      )
    }

    /** Translation supplied to the row so it follows the interface language. */
    const TranslateContext = React === null ? null : React.createContext((key) => DICTIONARIES.en[key] ?? key)

    return {
      apply(ctx) {
        /* No ctx.locale: this plugin does not inject the locale service, and touching an
           uninjected service leaves the fiber waiting on it. The interface language comes
           from the browser instead, which is what the document itself was set up from. */
        const language = String(navigator.language || document.documentElement.lang || 'en').toLowerCase()
        const dictionary = language.startsWith('zh') ? DICTIONARIES.zh : DICTIONARIES.en
        const translate = (key) => dictionary[key] ?? key

        ctx.effect(() => {
          document.getElementById(STYLE_ID)?.remove()
          const style = document.createElement('style')
          style.id = STYLE_ID
          style.textContent = CSS
          document.head.append(style)

          let frame = 0
          const schedule = () => {
            if (frame !== 0) return
            frame = requestAnimationFrame(() => {
              frame = 0
              mark()
            })
          }
          const observer = new MutationObserver(schedule)
          observer.observe(document.body, { childList: true, subtree: true })
          applyScale()
          mark()

          return () => {
            observer.disconnect()
            if (frame !== 0) cancelAnimationFrame(frame)
            unmark()
            style.remove()
            document.documentElement.style.removeProperty(SCALE_VAR)
          }
        }, 'dsh-sidebar-font: sidebar scale')

        /* Both surfaces are optional: a missing React or slot must not take the scaling down. */
        if (React === null || h === null) return
        const withTranslate = (View) => function Translated() {
          return h(TranslateContext.Provider, { value: translate }, h(View))
        }
        const registerViews = (scope) => {
          try {
            /* More menu in the sidebar. */
            scope.slots.inject('sidebar.panellist.actions', () => scope.slots.register({
              name: 'sidebar.panellist.actions',
              id: 'sidebar-font-row',
              order: 40,
            }, withTranslate(SidebarFontRow)))
          } catch (error) {
            console.warn('[dsh-sidebar-font] the More-menu size row is unavailable:', error)
          }
          try {
            /* This bundle's own page in the Plugins panel. */
            scope.slots.inject('plugins.bundle.config', () => scope.slots.register({
              name: 'plugins.bundle.config',
              key: 'dsh-sidebar-font',
            }, withTranslate(SidebarFontCard)))
          } catch (error) {
            console.warn('[dsh-sidebar-font] the bundle-page size card is unavailable:', error)
          }
          try {
            /* Panel launcher row: the stock sidebar puts it in its panel list, sidebars that
               replace that list (such as the codex-ui one) list it under their More menu. */
            scope.slots.inject('sidebar.panellist', () => scope.slots.register({
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 40,
              label: () => translate('title'),
            }, SidebarFontIcon))
          } catch (error) {
            console.warn('[dsh-sidebar-font] the sidebar launcher row is unavailable:', error)
          }
          try {
            /* The page that launcher opens. */
            scope.slots.inject('main', () => scope.slots.register({
              name: 'main',
              key: PANEL_ID,
            }, withTranslate(SidebarFontPanel)))
          } catch (error) {
            console.warn('[dsh-sidebar-font] the size panel page is unavailable:', error)
          }
        }
        if (typeof ctx.inject === 'function') ctx.inject(['slots'], (scope) => { registerViews(scope ?? ctx) })
        else registerViews(ctx)
      },
    }
  },
})
