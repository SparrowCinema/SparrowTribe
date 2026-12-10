// Liquid Glass UI (MIT, https://github.com/bilalgursen/liquid-glass) grafts onto Sparrow Cinema Passport.
// Each graft preserves the original control (hidden where replaced) and forwards all interactions to it,
// so saving, undo, sync, i18n, and routing stay untouched.
import { createRoot, type Root } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'

type Kit = Record<string, any>
type Live = { el: Element; root: Root; off?: () => void }

const en = () => (document.documentElement.lang || '').startsWith('en')
const T = (zh: string, e: string) => (en() ? e : zh)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const glob = (name: string) => { try { return (0, eval)(name) } catch { return undefined } }
const wrapDiv = (cls: string) => { const d = document.createElement('div'); d.className = 'lg-tw ' + cls; return d }

const WARM_SWEEP: [string, string, string, string] = ['#8e2a22', '#c85a48', '#d4a259', '#f8f2e6']
const DARK_SWEEP: [string, string, string, string] = ['#211b15', '#4b2a22', '#8e2a22', '#d4a259']
const LIGHT_SWEEP: [string, string, string, string] = ['#f8f2e6', '#ebd9be', '#d4a259', '#8e2a22']

export function features(K: Kit) {
  const {
    GlassLayer, GlassLens, GlassSlideToConfirm, GlassActionButton, GlassBadge, GlassDateReel,
    GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator,
    GlassToaster, glassToast,
    GlassSelect,
    GlassPopover, GlassPopoverTrigger, GlassPopoverContent,
    GlassDialog, GlassDialogContent, GlassDialogTitle, GlassDialogDescription, GlassDialogFooter, GlassDialogClose,
    GlassSearch,
    GlassAccordion, GlassAccordionList, GlassAccordionItem, GlassAccordionTrigger, GlassAccordionContent, createAccordionController,
    GlassInput,
    sweepPage, sweepFrom, SWEEP_CSS,
    createDateInputController, Mover, bumpGlass,
    RangeSlider, useGlassCap,
  } = K

  const style = document.createElement('style')
  style.textContent = (K.css || '') + '\n' + (SWEEP_CSS || '')
  document.head.appendChild(style)
  document.documentElement.classList.add('lg-more')

  const done = new WeakSet<Element>()
  const live: Live[] = []
  const rules: { sel: string; mount: (el: HTMLElement) => Live | null }[] = []

  // =========================================================================
  // Global 1: GlassToaster replacing #toast (stacks cleanly above the tabbar)
  // =========================================================================
  if (GlassToaster && glassToast) {
    const toastHost = wrapDiv('lg-toaster-root')
    document.body.appendChild(toastHost)
    createRoot(toastHost).render(
      <GlassToaster
        side="bottom"
        align="center"
        gather={false}
        offset={86}
        title={T('通知', 'Notifications')}
        labels={{ less: T('收起', 'Show less'), clear: T('清空', 'Clear') }}
      />,
    )
    let lastSig = ''
    let lastAt = 0
    const watchToast = (el: HTMLElement) => {
      const fire = () => {
        if (!el.classList.contains('visible')) return
        const actBtn = el.querySelector<HTMLButtonElement>('.toast-act')
        let msg = ''
        for (const n of el.childNodes) {
          if (n.nodeType === 3) msg += n.textContent || ''
        }
        msg = msg.trim()
        if (!msg) return
        const actLabel = actBtn ? (actBtn.textContent || '').trim() : ''
        const sig = msg + '|' + actLabel
        const now = Date.now()
        if (sig === lastSig && now - lastAt < 250) return
        lastSig = sig
        lastAt = now
        glassToast(msg, {
          duration: actBtn ? 5500 : 2800,
          ...(actBtn ? { action: { label: actLabel, onAction: () => actBtn.click() } } : {}),
        })
      }
      new MutationObserver(fire).observe(el, {
        attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true,
      })
      fire()
    }
    const existingToast = document.getElementById('toast')
    if (existingToast) watchToast(existingToast)
    else {
      const bodyWatch = new MutationObserver(() => {
        const el = document.getElementById('toast')
        if (el) { bodyWatch.disconnect(); watchToast(el) }
      })
      bodyWatch.observe(document.body, { childList: true })
    }
  }

  // =========================================================================
  // Global 2: sweepPage liquid wave on Appearance theme switch ([data-theme-set])
  // =========================================================================
  if (sweepPage && sweepFrom) {
    let replayingTheme = false
    document.addEventListener('click', (e) => {
      if (replayingTheme) return
      const btn = (e.target as Element | null)?.closest?.('[data-theme-set]') as HTMLElement | null
      if (!btn || btn.getAttribute('aria-checked') === 'true') return
      const targetTheme = btn.dataset.themeSet
      const colors = targetTheme === 'dark' ? DARK_SWEEP : targetTheme === 'light' ? LIGHT_SWEEP : WARM_SWEEP
      e.preventDefault()
      e.stopImmediatePropagation()
      const ran = sweepPage({
        ...sweepFrom(btn, 'center'),
        colors,
        change: () => {
          replayingTheme = true
          btn.click()
          replayingTheme = false
          bumpGlass?.()
        },
      })
      if (!ran) {
        replayingTheme = true
        btn.click()
        replayingTheme = false
        bumpGlass?.()
      }
    }, true)
  }

  // =========================================================================
  // 1. GlassButtonGroup: Film page share actions (.fd-acts) & Venue map zoom (.vm-zbtns)
  // =========================================================================
  rules.push({ sel: '.fd-acts', mount: (bar) => {
    const btns = [...bar.querySelectorAll<HTMLButtonElement>('button.fd-act')]
    if (btns.length < 2) return null
    const box = wrapDiv('lg-btngroup lg-fd-acts')
    bar.after(box)
    bar.classList.add('lg-replaced')
    const root = createRoot(box)
    const items = btns.map((b) => ({
      el: b,
      svg: b.querySelector('svg')?.outerHTML || '',
      label: (b.textContent || '').trim(),
    }))
    root.render(
      <GlassButtonGroup material="clear" size="sm" aria-label={T('分享', 'Share')}>
        {items.map((it, i) => (
          <span key={i} className="contents">
            {i > 0 && <GlassButtonGroupSeparator />}
            <GlassButtonGroupItem onClick={() => it.el.click()}>
              {it.svg && <span className="inline-flex items-center" dangerouslySetInnerHTML={{ __html: it.svg }} />}
              <span>{it.label}</span>
            </GlassButtonGroupItem>
          </span>
        ))}
      </GlassButtonGroup>,
    )
    return { el: bar, root, off: () => { box.remove(); bar.classList.remove('lg-replaced') } }
  } })

  // Fallback for any standalone .fd-act not inside a 2-button .fd-acts
  rules.push({ sel: '.fd-act', mount: (btn) => {
    if (btn.closest('.fd-acts')?.classList.contains('lg-replaced')) return null
    const host = document.createElement('span')
    host.className = 'lg-tw lg-btnhost'
    host.setAttribute('data-glass-host', '')
    btn.prepend(host)
    btn.classList.add('lg-glass-btn')
    const root = createRoot(host)
    root.render(<GlassLayer material="clear" tint={0.22} blur={1} trigger=".fd-act" except=".fd-act" />)
    return { el: btn, root, off: () => { host.remove(); btn.classList.remove('lg-glass-btn') } }
  } })

  rules.push({ sel: '.vm-zbtns', mount: (grp) => {
    const btns = [...grp.querySelectorAll<HTMLButtonElement>('button')]
    if (btns.length < 2) return null
    const box = wrapDiv('lg-btngroup lg-vm-zbtns')
    grp.after(box)
    grp.classList.add('lg-replaced')
    const root = createRoot(box)
    root.render(
      <GlassButtonGroup orientation="horizontal" material="clear" size="sm" aria-label={T('地图缩放', 'Map zoom')}>
        {btns.map((b, i) => (
          <span key={i} className="contents">
            {i > 0 && <GlassButtonGroupSeparator />}
            <GlassButtonGroupItem aria-label={b.getAttribute('aria-label') || b.textContent || ''} onClick={() => b.click()}>
              {(b.textContent || '').trim()}
            </GlassButtonGroupItem>
          </span>
        ))}
      </GlassButtonGroup>,
    )
    return { el: grp, root, off: () => { box.remove(); grp.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 2. GlassLens on ALL 11 segmented switches (fixes stuck aria-checked theme-seg!)
  // =========================================================================
  const SEG = [
    '.view-switch', '.tt-dens', '.lang-btn', '.fp-tabs', '.theme-seg',
    '.pw-view-seg', '.mr-tier-seg', '.gt', '.taste-tabs', '.vm-sort', '.vm-seg:not(.vm-sort)',
  ]
  const SEL_MATCH = '.on,[aria-pressed="true"],[aria-checked="true"],[aria-selected="true"]'
  const prevIdx = new Map<string, number>()
  const segKey = (el: Element) => {
    const s = SEG.find((x) => el.matches(x))!
    return location.hash.split('=')[0] + s + ':' + [...document.querySelectorAll(s)].indexOf(el)
  }
  rules.push({ sel: SEG.join(','), mount: (seg) => {
    const opts = () => [...seg.children].filter((c) => c.matches(seg.matches('.lang-btn') ? 'b' : 'button')) as HTMLElement[]
    // The site's own state (.on / aria-pressed) wins: mark() writes aria-checked on every option, and a
    // switch that only toggles .on in place (地图「街道 / 手绘」) would otherwise keep a stale aria-checked.
    const sel = () => { const o = opts(); const i = o.findIndex((x) => x.matches('.on,[aria-pressed="true"]')); return i >= 0 ? i : o.findIndex((x) => x.matches(SEL_MATCH)) }
    if (opts().length < 2 || sel() < 0) return null
    const key = segKey(seg)
    seg.classList.add('lg-seg')
    seg.setAttribute('data-glass-host', '')
    let marking = false
    const syncTone = (i: number) => {
      if (!seg.matches('.mr-tier-seg')) return
      const opt = opts()[i]
      const tone = opt ? ['t1', 't2', 't3'].find((t) => opt.classList.contains(t)) : undefined
      if (tone) seg.setAttribute('data-glass-tone', tone)
      else seg.removeAttribute('data-glass-tone')
    }
    const mark = (i: number) => {
      marking = true
      try {
        opts().forEach((o, j) => {
          if (!o.getAttribute('role') || o.getAttribute('role') === 'radio') o.setAttribute('role', 'radio')
          if (o.getAttribute('aria-checked') !== String(j === i)) o.setAttribute('aria-checked', String(j === i))
          o.classList.add('lg-segopt')
          let hl = o.querySelector(':scope > [data-glass-highlight]')
          if (j === i && !hl) {
            hl = document.createElement('span')
            hl.setAttribute('data-glass-highlight', '')
            hl.className = 'lg-seghl'
            o.prepend(hl)
          } else if (j !== i && hl) hl.remove()
        })
        syncTone(i)
      } finally {
        marking = false
      }
    }
    let set: (i: number) => void = () => {}
    function Seg({ start }: { start: number }) {
      const [v, setV] = useState(start)
      useEffect(() => { set = (i) => { prevIdx.set(key, i); mark(i); setV(i) } }, [])
      return <GlassLens value={v} />
    }
    const now = sel()
    const from = prevIdx.has(key) && prevIdx.get(key)! !== now && prevIdx.get(key)! < opts().length ? prevIdx.get(key)! : now
    prevIdx.set(key, now)
    mark(from)
    const box = document.createElement('div')
    document.body.appendChild(box)
    const root = createRoot(box)
    root.render(<Mover host={seg}><Seg start={from} /></Mover>)
    if (from !== now) {
      const t0 = Date.now()
      const go = () => {
        if (seg.querySelector(':scope > canvas') || Date.now() - t0 > 1500) {
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => set(now), 30)))
        } else requestAnimationFrame(go)
      }
      requestAnimationFrame(go)
    }
    // Watch ALL selection attributes (class, aria-pressed, aria-checked, aria-selected) for in-place switches like 外观.
    const o_has = (i: number) => !!opts()[i]?.querySelector(':scope > [data-glass-highlight]')
    const mo = new MutationObserver(() => {
      if (marking) return
      const i = sel()
      if (i >= 0 && !o_has(i)) set(i)
    })
    opts().forEach((o) => mo.observe(o, { attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-checked', 'aria-selected'] }))
    return { el: seg, root, off: () => { mo.disconnect(); box.remove() } }
  } })

  // =========================================================================
  // 3. GlassSlideToConfirm: 现场签到 (#ci-go + sweepPage) & 整理排片批量删 ([data-tidy="all"])
  // =========================================================================
  rules.push({ sel: '#ci-go,[data-tidy="all"]', mount: (btn) => {
    const label = (btn.textContent || '').trim()
    const isCheckin = btn.id === 'ci-go'
    const box = wrapDiv('lg-slide')
    btn.after(box)
    btn.classList.add('lg-replaced')
    const root = createRoot(box)
    root.render(
      <GlassSlideToConfirm
        className="w-full"
        fillClassName="bg-[#7d241d]! text-white!"
        pendingLabel={T('处理中', 'Working')}
        successLabel={T('完成', 'Done')}
        hint
        onConfirm={async () => {
          if (isCheckin && sweepPage && sweepFrom) {
            const ran = sweepPage({
              ...sweepFrom(box, 'center'),
              colors: WARM_SWEEP,
              change: () => { btn.click() },
            })
            if (!ran) btn.click()
          } else {
            btn.click()
          }
          await sleep(400)
        }}
      >{T('向右拖动 · ', 'Slide to ') + label}</GlassSlideToConfirm>,
    )
    return { el: btn, root, off: () => { box.remove(); btn.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 4. GlassActionButton: 生成结算长图 (.rc-go) & 海报墙导出 (#pw-export)
  // =========================================================================
  rules.push({ sel: '.rc-go,#pw-export', mount: (btn) => {
    const box = wrapDiv('lg-action')
    btn.after(box)
    btn.classList.add('lg-replaced')
    const root = createRoot(box)
    const busy = () => !!glob('recapBusy')
    const run = async () => {
      if ((btn as HTMLButtonElement).disabled) throw new Error('disabled')
      btn.click()
      await sleep(80)
      const t0 = Date.now()
      while (Date.now() - t0 < 60000) {
        if (!btn.isConnected) return
        if (!busy() && !(btn as HTMLButtonElement).disabled) return
        await sleep(120)
      }
    }
    function Act() {
      const [dis, setDis] = useState((btn as HTMLButtonElement).disabled)
      const [text, setText] = useState((btn.textContent || '').trim())
      useEffect(() => {
        const mo = new MutationObserver(() => { setDis((btn as HTMLButtonElement).disabled && !busy()); setText((btn.textContent || '').trim()) })
        mo.observe(btn, { attributes: true, childList: true, characterData: true, subtree: true })
        return () => mo.disconnect()
      }, [])
      return (
        <GlassActionButton material="tinted" className="bg-[#5c1a14]! text-white!" disabled={dis}
          pendingLabel={T('生成中', 'Generating')} successLabel={T('已生成', 'Done')} errorLabel={T('没有生成', 'Not generated')}
          resetAfter={2500} onAction={run}>{text}</GlassActionButton>
      )
    }
    root.render(<Act />)
    return { el: btn, root, off: () => { box.remove(); btn.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 5. GlassBadge: 「新场次」 & 「新」
  // =========================================================================
  rules.push({ sel: 'i.new,i.me-new', mount: (tag) => {
    const text = (tag.textContent || '').trim()
    if (!text) return null
    const box = document.createElement('span')
    box.className = 'lg-tw lg-badge'
    tag.after(box)
    tag.classList.add('lg-replaced')
    const root = createRoot(box)
    root.render(<GlassBadge className="bg-[#7d241d]! text-white!" speed={0.35}>{text}</GlassBadge>)
    return { el: tag, root, off: () => { box.remove(); tag.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 6. GlassDateReel: Viewing diary date seen (#lg-sheet .dy-body)
  // =========================================================================
  rules.push({ sel: '#lg-sheet .dy-body', mount: (body) => {
    const field = () => document.querySelector<HTMLInputElement>('#lg-sheet input[data-lg-f="d"]')
    if (!field()) return null
    const box = wrapDiv('lg-reelbox')
    body.before(box)
    document.documentElement.classList.add('lg-reel-on')
    const root = createRoot(box)
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const write = (v: string) => {
      const f = field()
      if (!f || !/^\d{4}-\d{2}-\d{2}$/.test(v) || f.value === v) return
      if (f.max && v > f.max) v = f.max
      f.value = v
      f.dispatchEvent(new Event('change', { bubbles: true }))
    }
    function Reel() {
      const ctl = useMemo(() => createDateInputController(), [])
      const f = field()!
      const max = f.max || iso(new Date())
      useEffect(() => {
        const mo = new MutationObserver(() => { const v = field()?.value; if (v && ctl.getValue() !== v) ctl.setValue(v) })
        mo.observe(body, { childList: true })
        return () => mo.disconnect()
      }, [])
      const today = new Date(max + 'T12:00')
      const day = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d) }
      const lastWeekend = () => { const d = new Date(today); const back = ((d.getDay() + 1) % 7) || 7; d.setDate(d.getDate() - back); return iso(d) }
      const chips: [string, string][] = [[T('今天', 'Today'), day(0)], [T('昨天', 'Yesterday'), day(1)], [T('上周末', 'Last weekend'), lastWeekend()]]
      const pick = (v: string) => { ctl.setValue(v); write(v) }
      return (
        <div className="lg-reel">
          <div className="lg-chips">{chips.map(([t, v]) => <button key={t} type="button" className="lg-chip" onClick={() => pick(v)}>{t}</button>)}</div>
          <GlassDateReel mode="date" controller={ctl} defaultValue={f.value} min="1950-01-01" max={max}
            locale={en() ? 'en' : 'zh-CN'} aria-label={T('观影日期', 'Date seen')}
            onValueChange={(v: string | null) => v && write(v)} />
        </div>
      )
    }
    root.render(<Reel />)
    return { el: body, root, off: () => { box.remove(); if (!document.querySelector('.lg-reelbox')) document.documentElement.classList.remove('lg-reel-on') } }
  } })

  // =========================================================================
  // 7. GlassSelect: Check-in screening (#ci-show), Ticket wall export selects (.ticket-ex-select)
  // =========================================================================
  rules.push({ sel: '#ci-show, select.ticket-ex-select', mount: (selEl) => {
    const select = selEl as HTMLSelectElement
    if (!select.options.length) return null
    const box = wrapDiv('lg-select-wrap')
    select.after(box)
    select.classList.add('lg-replaced')
    const root = createRoot(box)
    const readOpts = () => [...select.options].map((o) => ({ value: o.value, label: o.textContent || o.value, disabled: o.disabled }))
    function SelectMirror() {
      const [opts, setOpts] = useState(readOpts)
      const [val, setVal] = useState(select.value)
      useEffect(() => {
        const mo = new MutationObserver(() => { setOpts(readOpts()); setVal(select.value) })
        mo.observe(select, { childList: true, subtree: true, attributes: true })
        const onChange = () => setVal(select.value)
        select.addEventListener('change', onChange)
        return () => { mo.disconnect(); select.removeEventListener('change', onChange) }
      }, [])
      return (
        <GlassSelect
          label={<span className="sr-only">{select.getAttribute('aria-label') || T('选择', 'Select')}</span>}
          options={opts}
          value={val}
          tempo="quick"
          onValueChange={(v: string | null) => {
            if (v === null || select.value === v) return
            select.value = v
            setVal(v)
            select.dispatchEvent(new Event('change', { bubbles: true }))
          }}
        />
      )
    }
    root.render(<SelectMirror />)
    return { el: select, root, off: () => { box.remove(); select.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 8. GlassPopover: Recap programme picker (.rc-programme-picker)
  // =========================================================================
  rules.push({ sel: '.rc-programme-picker', mount: (details) => {
    const sum = details.querySelector('summary')
    const chips = [...details.querySelectorAll<HTMLButtonElement>('.rc-prog-options button')]
    if (!sum || !chips.length) return null
    const box = wrapDiv('lg-pop-wrap')
    details.after(box)
    details.classList.add('lg-replaced')
    const root = createRoot(box)
    const readLabel = () => (sum.querySelector('span')?.textContent || sum.textContent || '').trim()
    const readChips = () => [...details.querySelectorAll<HTMLButtonElement>('.rc-prog-options button')].map((b) => ({
      el: b,
      text: (b.textContent || '').trim(),
      on: b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true',
    }))
    function RecapPopover() {
      const [label, setLabel] = useState(readLabel)
      const [items, setItems] = useState(readChips)
      const [q, setQ] = useState('')
      useEffect(() => {
        const mo = new MutationObserver(() => { setLabel(readLabel()); setItems(readChips()) })
        mo.observe(details, { subtree: true, childList: true, attributes: true, characterData: true })
        return () => mo.disconnect()
      }, [])
      const filtered = q.trim() ? items.filter((it) => it.text.toLowerCase().includes(q.trim().toLowerCase())) : items
      return (
        <GlassPopover tempo="quick">
          <GlassPopoverTrigger className="w-full justify-between text-left">{label}</GlassPopoverTrigger>
          <GlassPopoverContent>
            <div className="lg-pop-body">
              <GlassInput
                size="sm"
                clearable
                clearLabel={T('清空', 'Clear')}
                placeholder={T('搜索专题', 'Search programmes')}
                value={q}
                onChange={(e: any) => setQ(e.target.value)}
                className="w-full"
              />
              <div className="lg-pop-chips">
                {filtered.map((it, i) => (
                  <button
                    key={i}
                    type="button"
                    className={'lg-pop-chip' + (it.on ? ' on' : '')}
                    onClick={() => { it.el.click(); setTimeout(() => { setLabel(readLabel()); setItems(readChips()) }, 30) }}
                  >
                    {it.text}
                  </button>
                ))}
                {!filtered.length && <p className="text-xs opacity-60">{T('没有匹配的专题', 'No matching programmes')}</p>}
              </div>
            </div>
          </GlassPopoverContent>
        </GlassPopover>
      )
    }
    root.render(<RecapPopover />)
    return { el: details, root, off: () => { box.remove(); details.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 9. GlassDialog: First-save backup reminder (#safe-nudge)
  // =========================================================================
  rules.push({ sel: '#safe-nudge', mount: (nudge) => {
    const title = (nudge.querySelector('b')?.textContent || T('记录只存在这台设备的浏览器里', 'Your records live only in this browser')).trim()
    const desc = (nudge.querySelector('p')?.textContent || '').trim()
    const syncBtn = nudge.querySelector<HTMLButtonElement>('[data-sn="sync"]')
    const backupBtn = nudge.querySelector<HTMLButtonElement>('[data-sn="backup"]')
    const closeBtn = nudge.querySelector<HTMLButtonElement>('[data-sn="close"]')
    const box = wrapDiv('lg-dialog-root')
    document.body.appendChild(box)
    const root = createRoot(box)
    function SafeDialog() {
      const [open, setOpen] = useState(true)
      return (
        <GlassDialog
          open={open}
          onOpenChange={(next: boolean) => {
            setOpen(next)
            if (!next && nudge.isConnected) closeBtn?.click()
          }}
        >
          <GlassDialogContent dim={0.28}>
            <GlassDialogTitle>{title}</GlassDialogTitle>
            {desc && <GlassDialogDescription>{desc}</GlassDialogDescription>}
            <GlassDialogFooter>
              <GlassDialogClose variant="quiet" onClick={() => closeBtn?.click()}>{T('稍后', 'Later')}</GlassDialogClose>
              {backupBtn && (
                <GlassDialogClose variant="quiet" onClick={() => backupBtn.click()}>
                  {(backupBtn.textContent || T('下载备份', 'Download backup')).trim()}
                </GlassDialogClose>
              )}
              {syncBtn && (
                <GlassDialogClose variant="solid" onClick={() => syncBtn.click()}>
                  {(syncBtn.textContent || T('开启同步', 'Turn on sync')).trim()}
                </GlassDialogClose>
              )}
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      )
    }
    root.render(<SafeDialog />)
    return { el: nudge, root, off: () => { box.remove() } }
  } })

  // =========================================================================
  // 10. GlassSearch: Films library multi-layer search (label.fsearch / #fq)
  // =========================================================================
  rules.push({ sel: 'label.fsearch', mount: (labelEl) => {
    const input = labelEl.querySelector<HTMLInputElement>('#fq')
    if (!input) return null
    const box = wrapDiv('lg-search-wrap')
    labelEl.after(box)
    labelEl.classList.add('lg-replaced')
    const root = createRoot(box)
    // GlassSearch has no initial-query prop. When the films page comes back with a stored search (#fq
    // keeps it), type it into the glass box once it renders so the box matches the filtered list.
    ;(() => {
      const q = input.value
      if (!q) return
      let n = 0
      const fill = () => {
        const el = box.querySelector('input')
        if (!el) {
          if (n++ < 90) requestAnimationFrame(fill)
          else { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })) }
          return
        }
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, q)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }
      requestAnimationFrame(fill)
    })()
    const iconSvg = (d: string) => (
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="size-4">
        <path d={d} />
      </svg>
    )
    function FilmsSearch() {
      const layers = useMemo(() => {
        const films: any[] = glob('FILMS') || []
        const isWant = glob('isWant') as ((id: string) => boolean) | undefined
        const isWatched = glob('isWatched') as ((id: string) => boolean) | undefined
        const toItem = (f: any) => ({
          value: String(f.id),
          label: String((en() && f.en) ? f.en : (f.cn || f.id)),
          description: [f.dir, f.year, f.ver].filter(Boolean).join(' · '),
          keywords: [f.cn, f.en, f.dir, f.cast, f.country, f.year ? String(f.year) : ''].filter(Boolean).map(String),
        })
        const allItems = films.map(toItem)
        const wantItems = isWant ? films.filter((f) => isWant(f.id)).map(toItem) : []
        const watchedItems = isWatched ? films.filter((f) => isWatched(f.id)).map(toItem) : []
        return [
          { value: 'all', label: T('全部影片', 'All films'), icon: iconSvg('M4 6h16M4 12h16M4 18h10'), items: allItems },
          { value: 'want', label: T('想看', 'Watchlist'), icon: iconSvg('M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 16.8l-5.3 2.8 1.1-5.8-4.3-4.1 5.9-.8Z'), items: wantItems },
          { value: 'watched', label: T('已看', 'Seen'), icon: iconSvg('M5 13l4 4L19 7'), items: watchedItems },
        ]
      }, [])
      return (
        <GlassSearch
          className="w-full!"
          tempo="quick"
          layers={layers}
          layersAfter={1200}
          label={input.getAttribute('aria-label') || T('搜索片名、导演、演员、影展', 'Search films, directors, festivals')}
          placeholder={input.placeholder || T('搜索片名、导演、演员、影展', 'Search films, directors, festivals')}
          empty={T('没有匹配的影片', 'No matching films')}
          limit={12}
          onQueryChange={(q: string) => {
            if (input.value !== q) {
              input.value = q
              input.dispatchEvent(new Event('input', { bubbles: true }))
            }
          }}
          onAction={(item: any) => {
            if (item?.value) location.hash = '#film-' + item.value
          }}
        />
      )
    }
    root.render(<FilmsSearch />)
    return { el: labelEl, root, off: () => { box.remove(); labelEl.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 11. GlassAccordion: Guide chapters (.guide-page .gd-ch)
  // =========================================================================
  rules.push({ sel: '.guide-page', mount: (page) => {
    const chs = [...page.querySelectorAll<HTMLElement>('.gd-ch')]
    if (!chs.length) return null
    const chapters = chs.map((sec) => ({
      id: sec.id.replace(/^gd-/, '') || sec.id,
      domId: sec.id,
      title: (sec.querySelector('h3')?.textContent || '').trim(),
      html: sec.querySelector('ol')?.outerHTML || '',
    }))
    const box = wrapDiv('lg-guide-acc')
    chs[0].before(box)
    chs.forEach((s) => s.classList.add('lg-replaced'))
    const navBtns = [...page.querySelectorAll<HTMLButtonElement>('.gd-nav [data-gd]')]
    const cleanups: (() => void)[] = []
    const root = createRoot(box)
    function GuideAcc() {
      const ctl = useMemo(() => createAccordionController(), [])
      const wrapRef = useRef<HTMLDivElement>(null)
      useEffect(() => {
        navBtns.forEach((b) => {
          const handler = (e: Event) => {
            const id = b.dataset.gd
            if (!id) return
            e.preventDefault()
            e.stopImmediatePropagation()
            const cur = ctl.getValue()
            if (!cur.includes(id)) ctl.setValue([...cur, id])
            requestAnimationFrame(() => {
              const target = wrapRef.current?.querySelector(`[data-gd-item="${id}"]`)
              target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            })
          }
          b.addEventListener('click', handler, true)
          cleanups.push(() => b.removeEventListener('click', handler, true))
        })
        return () => { cleanups.forEach((fn) => fn()); cleanups.length = 0 }
      }, [ctl])
      return (
        <div ref={wrapRef} className="w-full">
          <GlassAccordion variant="tiles" multiple collapsible tempo="quick" controller={ctl} defaultValue={[chapters[0].id]} className="w-full! items-stretch!">
            <GlassAccordionList className="w-full!">
              {chapters.map((c) => (
                <GlassAccordionItem key={c.id} value={c.id} data-gd-item={c.id} className="w-full!">
                  <GlassAccordionTrigger className="w-full! justify-between">{c.title}</GlassAccordionTrigger>
                  <GlassAccordionContent>
                    <div dangerouslySetInnerHTML={{ __html: c.html }} />
                  </GlassAccordionContent>
                </GlassAccordionItem>
              ))}
            </GlassAccordionList>
          </GlassAccordion>
        </div>
      )
    }
    root.render(<GuideAcc />)
    return {
      el: page,
      root,
      off: () => {
        cleanups.forEach((fn) => fn())
        box.remove()
        chs.forEach((s) => s.classList.remove('lg-replaced'))
      },
    }
  } })

  // =========================================================================
  // 12. GlassInput: Cloud sync code (#sync-input) & Archive title/note (#tidy-name, #tidy-note)
  // =========================================================================
  rules.push({ sel: '#sync-input, #tidy-name, #tidy-note', mount: (inEl) => {
    const input = inEl as HTMLInputElement
    const box = wrapDiv('lg-input-wrap')
    input.after(box)
    input.classList.add('lg-replaced')
    const root = createRoot(box)
    function InputMirror() {
      const [val, setVal] = useState(input.value)
      useEffect(() => {
        const sync = () => setVal(input.value)
        input.addEventListener('input', sync)
        input.addEventListener('change', sync)
        return () => { input.removeEventListener('input', sync); input.removeEventListener('change', sync) }
      }, [])
      return (
        <GlassInput
          size="md"
          clearable
          clearLabel={T('清空', 'Clear')}
          className="w-full! min-w-0! max-w-full!"
          value={val}
          placeholder={input.placeholder}
          aria-label={input.getAttribute('aria-label') || input.placeholder || ''}
          maxLength={input.maxLength > 0 ? input.maxLength : undefined}
          autoComplete={input.autocomplete || 'off'}
          onChange={(e: any) => {
            const v = e.target.value
            setVal(v)
            input.value = v
            input.dispatchEvent(new Event('input', { bubbles: true }))
            input.dispatchEvent(new Event('change', { bubbles: true }))
          }}
        />
      )
    }
    root.render(<InputMirror />)
    return { el: input, root, off: () => { box.remove(); input.classList.remove('lg-replaced') } }
  } })

  // =========================================================================
  // 第二批（2026-12-10，用户选定）：玻璃按钮、只看我的排片勾选框、票根裁切滑块、AI 评语卡片
  // =========================================================================
  const WINE = '#7d241d'
  // 按钮：在原按钮里垫一层玻璃（原按钮、事件、文字都不变）。主按钮是酒红色玻璃（图二），次按钮是透明玻璃（图三）。
  const PRIMARY = '.fd-add:not(.on),.tr-make,.aip-btn-primary'
  rules.push({ sel: '.fd-add,.fd-see,.tr-make,.aip-btn-primary', mount: (btn) => {
    const tinted = btn.matches(PRIMARY)
    const host = document.createElement('span')
    host.className = 'lg-tw lg-btnhost' + (tinted ? ' lg-tint' : '')
    host.setAttribute('data-glass-host', '')
    btn.prepend(host)
    btn.classList.add('lg-pillbtn', tinted ? 'lg-pill-tint' : 'lg-pill-clear')
    const root = createRoot(host)
    root.render(tinted
      ? <GlassLayer material="tinted" pull={false} />
      : <GlassLayer material="clear" tint={0.5} blur={2} pull={false} />)
    return { el: btn, root, off: () => { host.remove(); btn.classList.remove('lg-pillbtn', 'lg-pill-tint', 'lg-pill-clear') } }
  } })

  // 只看我的排片：圆点换成玻璃勾选框（图四），勾选状态跟随按钮的 aria-pressed，点击仍由原按钮处理。
  const CHECK = [[-0.27, 0.02], [-0.08, 0.2], [0.29, -0.2]]
  rules.push({ sel: '.mine-chip > i', mount: (dot) => {
    const chip = dot.parentElement as HTMLElement
    const box = document.createElement('span')
    box.className = 'lg-tw lg-checkbox'
    dot.after(box)
    dot.classList.add('lg-replaced')
    chip.classList.add('lg-mine')
    const size = chip.classList.contains('fd-mine-chip') ? 14 : 16
    function Cap() {
      const read = () => chip.getAttribute('aria-pressed') === 'true' || chip.classList.contains('on')
      const [on, setOn] = useState(read)
      const pressed = useRef(false)
      useEffect(() => {
        const mo = new MutationObserver(() => setOn(read()))
        mo.observe(chip, { attributes: true, attributeFilter: ['aria-pressed', 'class'] })
        const dn = () => { pressed.current = true }, up = () => { pressed.current = false }
        chip.addEventListener('pointerdown', dn); chip.addEventListener('pointerup', up)
        chip.addEventListener('pointerleave', up); chip.addEventListener('pointercancel', up)
        return () => { mo.disconnect(); chip.removeEventListener('pointerdown', dn); chip.removeEventListener('pointerup', up); chip.removeEventListener('pointerleave', up); chip.removeEventListener('pointercancel', up) }
      }, [])
      const canvas = useGlassCap({
        box: size, radius: 50, on, pressed: () => pressed.current, swell: 1.18, color: WINE,
        drawMark(ctx: CanvasRenderingContext2D, p: number, cx: number, cy: number, b: number) {
          if (p <= 0.02) return
          const pts = CHECK.map(([x, y]) => [cx + x * b, cy + y * b])
          const l = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) + Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
          ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = b * 0.13; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
          ctx.setLineDash([l, l]); ctx.lineDashOffset = l * (1 - p)
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke(); ctx.restore()
        },
      })
      return <span className="relative block" style={{ width: size, height: size, borderRadius: size / 2 }}>{canvas}</span>
    }
    const root = createRoot(box)
    root.render(<Cap />)
    return { el: dot, root, off: () => { box.remove(); dot.classList.remove('lg-replaced'); chip.classList.remove('lg-mine') } }
  } })

  // 票根裁切：玻璃滑块（图一）。拖动时把值写回原滑杆并触发 input，保存、撤销照旧；原滑杆被脚本改值时滑块跟着变。
  rules.push({ sel: '.te-crop .te-range', mount: (el) => {
    const input = el as HTMLInputElement
    const box = document.createElement('div')
    box.className = 'lg-tw lg-range'
    input.after(box)
    input.classList.add('lg-replaced')
    const min = Number(input.min || 0), max = Number(input.max || 100)
    function Range() {
      const [v, setV] = useState(Number(input.value))
      useEffect(() => {
        const t = setInterval(() => { const n = Number(input.value); setV((o) => (o === n ? o : n)) }, 250)
        return () => clearInterval(t)
      }, [])
      return (
        <RangeSlider value={v} min={min} max={max} label="" showValue={false} size="sm" color={WINE}
          onChange={(n: number) => {
            const r = Math.round(n)
            setV(r)
            if (String(r) !== input.value) { input.value = String(r); input.dispatchEvent(new Event('input', { bubbles: true })) }
          }} />
      )
    }
    const root = createRoot(box)
    root.render(<Range />)
    return { el: input, root, off: () => { box.remove(); input.classList.remove('lg-replaced') } }
  } })

  // AI 观影评语卡片：整张卡片垫一层玻璃（图五，GlassCard 的光学参数），内容不动。
  const CARD_OPTICS = {
    bendMode: 'radial', borderColor: '#000000', borderAlpha: 0, borderWidth: 0.95, outlineColor: '#000000', outlineAlpha: 0,
    outlineWidth: 0.1, frostMix: 1, frostEdge: 1, saturation: 1.5, refraction: 1, bendDepth: 0.7, bendCurve: 12, dispersion: 0,
    magnify: 0, light: 0, cursorLight: false, shadow: 0,
    dark: { tintColor: '#282828', tint: 0.62, borderColor: '#ffffff', borderAlpha: 0.45, outlineColor: '#000000', outlineAlpha: 0.17 },
  }
  rules.push({ sel: '#ai-portrait', mount: (card) => {
    const host = document.createElement('span')
    host.className = 'lg-tw lg-cardhost'
    host.setAttribute('data-glass-host', '')
    card.prepend(host)
    card.classList.add('lg-card')
    const root = createRoot(host)
    root.render(<GlassLayer material="clear" tint={0.85} blur={3} swell={false} pull={false} except="#ai-portrait" optics={CARD_OPTICS} />)
    return { el: card, root, off: () => { host.remove(); card.classList.remove('lg-card') } }
  } })

  // 个人排片按天卡片 + 排片首页「今日我的排片」：透明玻璃卡片（第 4 条）。
  // 一页可能有几十天，玻璃只在卡片靠近屏幕时挂上，离远了卸掉，避免整页重拍快照。
  const lazyIO = new IntersectionObserver((ents) => {
    for (const e of ents) (e.target as any).__lgVis?.(e.isIntersecting)
  }, { rootMargin: '700px 0px' })
  let cardSeq = 0
  const dayCard = (card: HTMLElement) => {
    if (card.closest('.share-paper')) return null
    if (card.classList.contains('pday') && card.closest('.my-today')) return null
    card.classList.add('lg-daycard')
    // 玻璃只折射卡片后面的页面，卡片自己的字不进快照，不然边缘会有叠影。
    if (!card.dataset.lgCard) card.dataset.lgCard = String(++cardSeq)
    const except = '[data-lg-card="' + card.dataset.lgCard + '"]'
    let host: HTMLElement | null = null
    let root: any = null
    const on = () => {
      if (root) return
      host = document.createElement('span')
      host.className = 'lg-tw lg-cardhost'
      host.setAttribute('data-glass-host', '')
      card.prepend(host)
      root = createRoot(host)
      root.render(<GlassLayer material="clear" tint={0.5} blur={3} swell={false} pull={false} except={except} optics={CARD_OPTICS} />)
    }
    const offGlass = () => {
      if (!root) return
      try { root.unmount() } catch {}
      host?.remove(); host = null; root = null
    }
    ;(card as any).__lgVis = (v: boolean) => (v ? on() : offGlass())
    lazyIO.observe(card)
    return {
      el: card,
      root: { unmount: () => offGlass() },
      off: () => { lazyIO.unobserve(card); delete (card as any).__lgVis; card.classList.remove('lg-daycard') },
    }
  }
  rules.push({ sel: '.pday', mount: dayCard })
  rules.push({ sel: '.my-today', mount: dayCard })

  // =========================================================================
  // Mutation scanner (cleans up unmounted grafts and mounts newly rendered ones)
  // =========================================================================
  let queued = false
  const scan = () => {
    queued = false
    for (let i = live.length - 1; i >= 0; i--) {
      if (!live[i].el.isConnected) {
        const l = live[i]
        live.splice(i, 1)
        try { l.root.unmount() } catch {}
        l.off?.()
      }
    }
    for (const r of rules) {
      for (const el of document.querySelectorAll<HTMLElement>(r.sel)) {
        if (done.has(el) || el.closest('.lg-tw')) continue
        done.add(el)
        try { const l = r.mount(el); if (l) live.push(l) } catch (e) { console.warn('[lg]', r.sel, e) }
      }
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(scan) } }
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true })
  queue()
}
