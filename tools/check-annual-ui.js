// Offline browser regression test for the annual ballot. Use isolated synthetic films.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function exercise() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const get = s => document.querySelector(s);
  const click = s => {
    const el = get(s);
    check(el && !el.disabled, 'missing ' + s);
    el.focus({ preventScroll:true });
    el.click();
    check(scrollY === y, 'jump ' + s);
  };
  const type = (el, value) => {
    el.focus({ preventScroll:true });
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles:true }));
    check(document.activeElement === el && scrollY === y, 'input ' + el.outerHTML);
  };
  atPhase = () => 'voting';
  atPools = () => ({ mainIds:new Set(Object.keys(F)), rereleaseIds:new Set() });
  atBrowseProgs = () => Object.values(PG);
  atPaintCanvas = atSaveDraft = () => {};
  atDraft = atDefaultDraft();
  atReceipt = false;
  main.innerHTML = '<section class="my-dashboard"><div class="my-menu my-pass">护照</div>' +
    annualMyEntryHTML() + '</section>';
  const gap = get('.at-my-card').getBoundingClientRect().top - get('.my-pass').getBoundingClientRect().bottom;
  check(gap === 14, 'passport to annual card gap: ' + gap);
  atRender();
  const bonus = get('#at-bonus'), custom = get('#at-custom');
  bonus.open = custom.open = true;
  const title = get('#at-custom-form [name=cn]'), q = get('#at-bonus-q');
  scrollTo(0, 560);
  const y = scrollY;
  check(y > 0, 'nonzero scroll required');
  type(title, '手填片名');
  type(q, '沙');
  type(q, '沙丘');
  check(bonus.open && get('.at-bonus-res'), 'results');
  get('.at-bonus-results').scrollTop = 30;
  click('[data-at-bonus-add]');
  check(get('.at-bonus-results').scrollTop === 30, 'nested list');
  click('[data-at-bonus-add]');
  check(get('#at-bonus summary small').textContent === '2/3', 'count');
  click('[data-at-bonus-add]');
  check(q.parentElement.hidden, 'limit');
  click('[data-at-bonus-del]');
  check(!q.parentElement.hidden && q.value === '沙丘' && q.isConnected, 'reopen search');

  get('.at-tabs').scrollLeft = 180;
  get('.at-grid').scrollLeft = 380;
  const tabs = get('.at-tabs').scrollLeft, grid = get('.at-grid').scrollLeft;
  check(tabs && grid, 'overflow');
  click('[data-at-pick="f10"]');
  click('[data-at-pick="f10"]');
  check(get('.at-grid').scrollLeft === grid, 'pick');
  click('[data-at-tab="p6"]');
  check(get('.at-tabs').scrollLeft === tabs, 'festival');
  click('[data-at-tab="main-2026"]');
  type(get('#at-search'), '沙丘');
  click('[data-at-clear-q]');
  check(get('.at-grid').scrollLeft === grid, 'clear query');
  click('[data-at-sort="early"]');
  check(get('.at-grid').scrollLeft === grid, 'sort strip');
  click('[data-at-expand]');
  get('.at-grid').scrollTop = 240;
  for (const id of ['f10','f11','f12']) click('[data-at-pick="' + id + '"]');
  check(get('.at-grid').scrollTop === 240, 'expanded');
  click('[data-at-sort="late"]');
  check(get('.at-grid').scrollTop === 240, 'sort expanded');
  const dragged = atDraft.picks[0];
  get('[data-at-row="0"]').dispatchEvent(new DragEvent('dragstart', {bubbles:true, dataTransfer:new DataTransfer()}));
  get('[data-at-row="2"]').dispatchEvent(new DragEvent('drop', {bubbles:true, cancelable:true}));
  check(scrollY === y && atDraft.picks[2] === dragged, 'drag rank');
  click('[data-at-down="0"]');
  click('[data-at-up="1"]');
  click('[data-at-unordered]');
  click('[data-at-duel]');
  click('[data-duel-pick]');
  click('[data-duel-undo]');
  click('#at-duel-dialog [data-at-close]');
  click('[data-at-rm="1"]');
  click('[data-at-layout="grid"]');
  click('[data-at-dock="theme"]');
  click('[data-at-theme="noir"]');
  click('[data-at-theme="specimen"]');
  click('[data-at-surface="dither"]');
  check(atDraft.theme === 'specimen' && atDraft.surface === 'dither', 'theme and surface');
  click('[data-at-dock="display"]');
  click('[data-at-opt="showRank"]');
  click('[data-at-opt="showSwatches"]');
  check(atDraft.showSwatches === false, 'showSwatches toggle');
  click('[data-at-dock="text"]');
  type(get('[data-at-field="title"]'), '我的十佳');
  type(get('[data-at-blurb]'), '推荐');
  atState.revBusy = true;
  atState.revStep = 1;
  atRender();
  check(get('.at-think-stage') && document.querySelectorAll('.at-think-node').length === 4, 'think stage');
  atState.revBusy = false;
  atState.remote = {ballotCount:20};
  atRender();
  check(document.activeElement === get('[data-at-blurb]') && scrollY === y, 'refresh');
  check(bonus.open && custom.open && title.isConnected && title.value === '手填片名', 'draft');
  for (let i = 13; i <= 20; i++) click('[data-at-pick="f' + i + '"]');
  get('#at-custom-form').requestSubmit();
  click('#at-swap-dialog [data-at-close]');
  check(title.value === '手填片名', 'cancel swap');
  get('#at-custom-form').requestSubmit();
  click('[data-at-swap-slot="1"]');
  check(!title.value && atDraft.picks[1].custom && bonus.open && custom.open, 'swap');
  window.confirm = () => true;
  click('[data-at-clear]');
  check(!atDraft.picks.length && !atDraft.bonus.length && bonus.open, 'clear');
}

const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'annual-ui-'));
try {
  const file = path.join(dir, 'test.html');
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">
    <style>${read('styles/annual-top10.css')}</style><main></main><footer style="height:900px"></footer>
    <script>
    window.onerror = msg => { document.body.textContent = 'FAIL ' + msg; };
    const LANG='zh', watched={}, main=document.querySelector('main'), tr=String, esc=String;
    const subBackHTML=()=>'', watchEntries=()=>[], toast=()=>{};
    const FILMS=Array.from({length:48}, (_,i)=>({ id:'f'+i, cn:'沙丘'+i, y:2026, release:'2026-01-'+String(1+i%28).padStart(2,'0') }));
    const F=Object.fromEntries(FILMS.map(f=>[f.id,f]));
    const PG=Object.fromEntries(Array.from({length:12},(_,i)=>['p'+i,{id:'p'+i,name:'电影节'+i,members:Object.keys(F)}]));
    </script>
    ${['shared/annual-vote.js','shared/annual-poster.js','js/annual-top10.js'].map(f=>'<script>'+read(f)+'</script>').join('')}
    <script>
    try {
      (${exercise.toString()})();
      if (main.isConnected) document.body.textContent = 'ANNUAL_UI_OK';
    } catch(e) { document.body.textContent = 'FAIL ' + e.stack; }
    </script>`);
  for (const size of ['390,844','1280,800']) {
    const output = execFileSync('/usr/bin/google-chrome', [
      '--headless', '--no-first-run', '--disable-background-networking', '--disable-gpu',
      '--user-data-dir=' + path.join(dir, 'profile'), '--window-size=' + size,
      '--dump-dom', pathToFileURL(file).href + '#top10-2026'
    ], { encoding:'utf8', timeout:25000, stdio:['ignore','pipe','pipe'] });
    const result = output.split('<body>').pop();
    assert(result.startsWith('ANNUAL_UI_OK'), result.slice(0, 600));
    console.log('PASS: annual studio scroll, search, bonus, poster and swap in Chrome ' + size);
  }
} finally {
  fs.rmSync(dir, {recursive:true, force:true});
}
