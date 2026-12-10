// ?lg=1 trial: grafts Liquid Glass UI (MIT, https://github.com/bilalgursen/liquid-glass) onto
// existing parts of the site without touching their logic. Each graft finds its element, keeps
// the original control (hidden where it is replaced) and forwards to it, so all site behaviour
// (saving, undo, sync) is unchanged. Grafts are undone when the site re-renders the element away.
import { createRoot, type Root } from 'react-dom/client'
import { useEffect, useMemo, useState } from 'react'

type Kit = Record<string, any>
type Live = { el: Element; root: Root; off?: () => void }

const en = () => (document.documentElement.lang || '').startsWith('en')
const T = (zh: string, e: string) => (en() ? e : zh)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const glob = (name: string) => { try { return (0, eval)(name) } catch { return undefined } }
const wrapDiv = (cls: string) => { const d = document.createElement('div'); d.className = 'lg-tw ' + cls; return d }

export function features(K: Kit) {
  const { GlassLayer, GlassLens, GlassSlideToConfirm, GlassActionButton, GlassBadge, GlassDateReel, createDateInputController, Mover } = K
  const style = document.createElement('style')
  style.textContent = K.css
  document.head.appendChild(style)
  document.documentElement.classList.add('lg-more')

  const done = new WeakSet<Element>()
  const live: Live[] = []
  const rules: { sel: string; mount: (el: HTMLElement) => Live | null }[] = []

  // 1. Film page: "分享影片 / 分享海报" on the poster become clear glass that bends the poster.
  rules.push({ sel: '.fd-act', mount: (btn) => {
    const host = document.createElement('span')
    host.className = 'lg-tw lg-btnhost'
    host.setAttribute('data-glass-host', '')
    btn.prepend(host)
    btn.classList.add('lg-glass-btn')
    const root = createRoot(host)
    root.render(<GlassLayer material="clear" tint={0.22} blur={1} trigger=".fd-act" except=".fd-act" />)
    return { el: btn, root, off: () => { host.remove(); btn.classList.remove('lg-glass-btn') } }
  } })

  // 2. Segmented switches (时间轴 / 清单, 中 / EN, 外观): a travelling lens like the tab bar's.
  // The site re-renders these on click, so the lens remembers where it was per switch and
  // slides from there into the new copy.
  const SEG = ['.view-switch', '.lang-btn', '.theme-seg']
  const prevIdx = new Map<string, number>()
  const segKey = (el: Element) => { const s = SEG.find((x) => el.matches(x))!; return location.hash.split('=')[0] + s + ':' + [...document.querySelectorAll(s)].indexOf(el) }
  rules.push({ sel: SEG.join(','), mount: (seg) => {
    const opts = () => [...seg.children].filter((c) => c.matches(seg.matches('.lang-btn') ? 'b' : 'button')) as HTMLElement[]
    const sel = () => opts().findIndex((o) => o.matches('.on,[aria-pressed="true"],[aria-checked="true"]'))
    if (opts().length < 2 || sel() < 0) return null
    const key = segKey(seg)
    seg.classList.add('lg-seg')
    seg.setAttribute('data-glass-host', '')
    const mark = (i: number) => opts().forEach((o, j) => {
      if (!o.getAttribute('role') || o.getAttribute('role') === 'radio') o.setAttribute('role', 'radio')
      o.setAttribute('aria-checked', String(j === i))
      o.classList.add('lg-segopt')
      let hl = o.querySelector(':scope > [data-glass-highlight]')
      if (j === i && !hl) { hl = document.createElement('span'); hl.setAttribute('data-glass-highlight', ''); hl.className = 'lg-seghl'; o.prepend(hl) }
      else if (j !== i && hl) hl.remove()
    })
    let set: (i: number) => void = () => {}
    function Seg({ start }: { start: number }) {
      const [v, setV] = useState(start)
      useEffect(() => { set = (i) => { mark(i); setV(i) } }, [])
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
    // Slide only once the lens has measured its start (its canvas is in place and has drawn a frame).
    if (from !== now) {
      const t0 = Date.now()
      const go = () => { if (seg.querySelector(':scope > canvas') || Date.now() - t0 > 1500) requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => set(now), 30))); else requestAnimationFrame(go) }
      requestAnimationFrame(go)
    }
    // A switch that changes in place (外观) without being re-rendered.
    const mo = new MutationObserver(() => { const i = opts().findIndex((o) => o.matches('.on,[aria-pressed="true"]')); if (i >= 0 && !o_has(i)) set(i) })
    const o_has = (i: number) => !!opts()[i]?.querySelector(':scope > [data-glass-highlight]')
    opts().forEach((o) => mo.observe(o, { attributes: true, attributeFilter: ['class', 'aria-pressed'] }))
    return { el: seg, root, off: () => { mo.disconnect(); box.remove() } }
  } })

  // 3. Slide to confirm: 现场签到 and 整理排片「直接删除这个范围的全部 N 场」.
  rules.push({ sel: '#ci-go,[data-tidy="all"]', mount: (btn) => {
    const label = (btn.textContent || '').trim()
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
        onConfirm={async () => { btn.click(); await sleep(400) }}
      >{T('向右拖动 · ', 'Slide to ') + label}</GlassSlideToConfirm>,
    )
    return { el: btn, root, off: () => { box.remove(); btn.classList.remove('lg-replaced') } }
  } })

  // 4. Action buttons with progress: 生成结算长图 and 海报墙导出.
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

  // 5. Flowing badges: 「新场次」 on film cards and 「新」 on the guide row.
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

  // 6. Date seen in the viewing-diary sheet: a date reel with 今天 / 昨天 / 上周末.
  // The sheet repaints its body on every change, so the reel sits just above that body and
  // writes into whichever date field is there now.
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
        // The screening select also moves the date: follow it.
        const mo = new MutationObserver(() => { const v = field()?.value; if (v && ctl.getValue() !== v) ctl.setValue(v) })
        mo.observe(body, { childList: true })
        return () => mo.disconnect()
      }, [])
      const today = new Date(max + 'T12:00')
      const day = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d) }
      const lastWeekend = () => { const d = new Date(today); const back = ((d.getDay() + 1) % 7) || 7; d.setDate(d.getDate() - back); return iso(d) } // the last Saturday before today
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

  let queued = false
  const scan = () => {
    queued = false
    for (let i = live.length - 1; i >= 0; i--) if (!live[i].el.isConnected) { const l = live[i]; live.splice(i, 1); try { l.root.unmount() } catch {} l.off?.() }
    for (const r of rules) for (const el of document.querySelectorAll<HTMLElement>(r.sel)) {
      if (done.has(el) || el.closest('.lg-tw')) continue
      done.add(el)
      try { const l = r.mount(el); if (l) live.push(l) } catch (e) { console.warn('[lg]', r.sel, e) }
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(scan) } }
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true })
  queue()
}
