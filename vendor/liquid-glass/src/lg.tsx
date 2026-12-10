// Prototype: Liquid Glass UI (MIT, https://github.com/bilalgursen/liquid-glass) on the site's tab bar.
import { createRoot } from 'react-dom/client'
import { useLayoutEffect, useRef, useState } from 'react'
import { GlassLens } from '../../lg/src/src/components/liquid-glass/glass-lens'
import { GlassLayer } from '../../lg/src/src/components/liquid-glass/glass-layer'
import { getGlassEngine } from '../../lg/src/src/components/liquid-glass/engine'
import { GlassSlideToConfirm } from '../../lg/src/src/components/liquid-glass/glass-slide-to-confirm'
import { GlassActionButton } from '../../lg/src/src/components/liquid-glass/glass-action-button'
import { GlassBadge } from '../../lg/src/src/components/liquid-glass/glass-badge'
import { GlassDateReel } from '../../lg/src/src/components/liquid-glass/glass-date-reel'
import { createDateInputController } from '@ui-sdk/react/date-input'
import twCss from '../css/lg.min.css'
import { features } from './features'

const bar = document.querySelector('.tabbar .in') as HTMLElement | null
const tabs = () => [...(bar?.querySelectorAll<HTMLElement>('.tab') ?? [])]
const current = () => tabs().findIndex((t) => t.getAttribute('aria-current') === 'page')

// Moves a rendered canvas into its real host before the glass's own effect reads canvas.parentElement.
function Mover({ host, children }: { host: HTMLElement; children: any }) {
  const box = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const c = box.current?.querySelector('canvas')
    if (c && c.parentElement !== host) host.insertBefore(c, host.firstChild)
  })
  return <span ref={box} style={{ display: 'none' }}>{children}</span>
}

function Lens() {
  const [v, setV] = useState(current())
  useLayoutEffect(() => {
    const sync = () => {
      tabs().forEach((t, i) => {
        t.setAttribute('role', 'tab')
        t.setAttribute('aria-selected', String(i === current()))
        let hl = t.querySelector<HTMLElement>('[data-glass-highlight]')
        if (i === current() && !hl) {
          hl = document.createElement('span')
          hl.setAttribute('data-glass-highlight', '')
          hl.className = 'lg-hl'
          t.insertBefore(hl, t.firstChild)
        } else if (i !== current() && hl) hl.remove()
      })
      setV(current())
    }
    sync()
    const mo = new MutationObserver(sync)
    tabs().forEach((t) => mo.observe(t, { attributes: true, attributeFilter: ['aria-current'] }))
    return () => mo.disconnect()
  }, [])
  return <GlassLens value={v < 0 ? null : v} orientation="horizontal" />
}

if (bar && getGlassEngine()) {
  bar.classList.add('lg-on')
  document.documentElement.classList.add('lg-on')
  bar.setAttribute('data-glass-host', '')
  bar.setAttribute('role', 'tablist')
  const pill = document.createElement('div')
  pill.className = 'lg-pill'
  pill.setAttribute('data-glass-host', '')
  bar.insertBefore(pill, bar.firstChild)
  createRoot(pill).render(<GlassLayer material="clear" tint={0.45} blur={2} except=".tabbar" swell={false} pull={false} />)
  // The lens canvas (z-index 30) covers the tabs and paints still copies of the icons while it
  // travels, which hid the icons' own switch animation. Hold the animation until the lens lands.
  let held: string | null = null
  new MutationObserver(() => {
    const moving = bar.hasAttribute('data-glass-moving')
    const t = tabs().find((x) => x.classList.contains('tab-anim') || x.classList.contains('tab-nudge'))
    if (moving && t) {
      held = t.classList.contains('tab-anim') ? 'tab-anim' : 'tab-nudge'
      t.classList.remove('tab-anim', 'tab-nudge')
    } else if (!moving && held) {
      const cur = tabs()[current()]
      if (cur) { void cur.offsetWidth; cur.classList.add(held) }
      held = null
    }
  }).observe(bar, { attributes: true, attributeFilter: ['data-glass-moving'] })
  // A class added while the lens is already moving is held too.
  tabs().forEach((t) => new MutationObserver(() => {
    if (!bar.hasAttribute('data-glass-moving')) return
    for (const c of ['tab-anim', 'tab-nudge']) if (t.classList.contains(c)) { held = c; t.classList.remove(c) }
  }).observe(t, { attributes: true, attributeFilter: ['class'] }))
  const mount = document.createElement('div')
  document.body.appendChild(mount)
  createRoot(mount).render(
    <>
      <Mover host={bar}><Lens /></Mover>
    </>,
  )
}

if (getGlassEngine()) features({ GlassLayer, GlassLens, GlassSlideToConfirm, GlassActionButton, GlassBadge, GlassDateReel, createDateInputController, Mover, css: twCss })
