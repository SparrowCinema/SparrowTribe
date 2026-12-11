// Liquid Glass UI (MIT, https://github.com/bilalgursen/liquid-glass) entry for Sparrow Cinema Passport.
import { createRoot } from 'react-dom/client'
import { useLayoutEffect, useRef, useState } from 'react'
import { GlassLens } from '../../lg/src/src/components/liquid-glass/glass-lens'
import { GlassLayer } from '../../lg/src/src/components/liquid-glass/glass-layer'
import { getGlassEngine } from '../../lg/src/src/components/liquid-glass/engine'
import { GlassSlideToConfirm } from '../../lg/src/src/components/liquid-glass/glass-slide-to-confirm'
import { GlassActionButton } from '../../lg/src/src/components/liquid-glass/glass-action-button'
import { GlassBadge } from '../../lg/src/src/components/liquid-glass/glass-badge'
import { GlassDateReel } from '../../lg/src/src/components/liquid-glass/glass-date-reel'
import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from '../../lg/src/src/components/liquid-glass/glass-button-group'
import { GlassToaster, toast as glassToast } from '../../lg/src/src/components/liquid-glass/glass-toast'
import { GlassSelect } from '../../lg/src/src/components/liquid-glass/glass-select'
import { GlassPopover, GlassPopoverTrigger, GlassPopoverContent } from '../../lg/src/src/components/liquid-glass/glass-popover'
import { GlassDialog, GlassDialogContent, GlassDialogTitle, GlassDialogDescription, GlassDialogFooter, GlassDialogClose } from '../../lg/src/src/components/liquid-glass/glass-dialog'
import { GlassSearch } from '../../lg/src/src/components/liquid-glass/glass-search'
import { GlassAccordion, GlassAccordionList, GlassAccordionItem, GlassAccordionTrigger, GlassAccordionContent, createAccordionController } from '../../lg/src/src/components/liquid-glass/glass-accordion'
import { GlassInput } from '../../lg/src/src/components/liquid-glass/glass-input'
import { sweepPage, sweepFrom, SWEEP_CSS } from '../../lg/src/src/components/liquid-glass/glass-sweep'
import { createDateInputController } from '@ui-sdk/react/date-input'
import { RangeSlider } from '../../lg/src/src/components/liquid-glass/controls/RangeSlider'
import { useGlassCap } from '../../lg/src/src/components/liquid-glass/controls/Checkbox'
import twCss from '../css/lg.min.css'
import { features } from './features'

const bar = document.querySelector('.tabbar .in') as HTMLElement | null
const tabs = () => [...(bar?.querySelectorAll<HTMLElement>('.tab') ?? [])]
const current = () => tabs().findIndex((t) => t.getAttribute('aria-current') === 'page')

// Trigger engine.ts's invalidateAll() cleanly (it observes style/class/data-theme on documentElement)
// whenever routes or main content change, eliminating stale glass backdrop ghosts before scroll.
let lgTick = 0
let lgBumpQueued = false
let lgBumpTimer: number | null = null
const bumpGlass = () => {
  if (!lgBumpQueued) {
    lgBumpQueued = true
    requestAnimationFrame(() => {
      lgBumpQueued = false
      document.documentElement.style.setProperty('--lg-v', String(++lgTick))
    })
  }
  if (lgBumpTimer) clearTimeout(lgBumpTimer)
  lgBumpTimer = window.setTimeout(() => {
    lgBumpTimer = null
    document.documentElement.style.setProperty('--lg-v', String(++lgTick))
  }, 160)
}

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
        // The current tab sits above the lens (z-index 31): the lens must not paint its own copy of it
        // (patched into glass-lens paintOptions: elements with data-lg-noglass are skipped).
        // The other tabs drop under the lens while it moves (app.css), so the lens bends them: refraction
        // only while sliding, a clean icon at rest, never two copies on top of each other.
        if (i === current() || t.classList.contains('lg-top')) t.setAttribute('data-lg-noglass', '')
        else t.removeAttribute('data-lg-noglass')
        // …and its rim must not mirror them either (drawAround skips data-glass-skip).
        t.setAttribute('data-glass-skip', '')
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
    tabs().forEach((t) => mo.observe(t, { attributes: true, attributeFilter: ['aria-current', 'class'] }))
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
  createRoot(pill).render(<GlassLayer material="clear" tint={0.56} blur={3.2} except=".tabbar" swell={false} pull={false} />)
  // The lens canvas (z-index 30) covers the tabs and paints still copies of the icons while it
  // travels. Play the icon's switch animation at once and lift that tab above the lens
  // (.lg-top) while the animation runs or the lens is still moving; at rest the lens is on top again.
  const LIFT_MS = 800
  const lift = (t: HTMLElement) => {
    t.classList.add('lg-top')
    clearTimeout((t as any)._lgT)
    const drop = () => {
      if (bar.hasAttribute('data-glass-moving')) { (t as any)._lgT = setTimeout(drop, 80); return }
      t.classList.remove('lg-top')
    }
    ;(t as any)._lgT = setTimeout(drop, LIFT_MS)
  }
  tabs().forEach((t) => {
    let had = false
    new MutationObserver(() => {
      const has = t.classList.contains('tab-anim') || t.classList.contains('tab-nudge')
      if (has && !had) lift(t)
      had = has
    }).observe(t, { attributes: true, attributeFilter: ['class'] })
  })
  const mount = document.createElement('div')
  document.body.appendChild(mount)
  createRoot(mount).render(
    <>
      <Mover host={bar}><Lens /></Mover>
    </>,
  )
  // Repaint glass backdrops whenever routes or main view content changes.
  window.addEventListener('hashchange', bumpGlass)
  const mainEl = document.querySelector('main')
  if (mainEl) new MutationObserver(bumpGlass).observe(mainEl, { childList: true })
}

if (getGlassEngine()) {
  features({
    GlassLayer,
    GlassLens,
    GlassSlideToConfirm,
    GlassActionButton,
    GlassBadge,
    GlassDateReel,
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassButtonGroupSeparator,
    GlassToaster,
    glassToast,
    GlassSelect,
    GlassPopover,
    GlassPopoverTrigger,
    GlassPopoverContent,
    GlassDialog,
    GlassDialogContent,
    GlassDialogTitle,
    GlassDialogDescription,
    GlassDialogFooter,
    GlassDialogClose,
    GlassSearch,
    GlassAccordion,
    GlassAccordionList,
    GlassAccordionItem,
    GlassAccordionTrigger,
    GlassAccordionContent,
    createAccordionController,
    GlassInput,
    sweepPage,
    sweepFrom,
    SWEEP_CSS,
    createDateInputController,
    Mover,
    bumpGlass,
    RangeSlider,
    useGlassCap,
    css: twCss,
  })
}
