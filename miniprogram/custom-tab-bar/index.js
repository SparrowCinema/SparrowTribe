// 自定义底部标签栏：液态玻璃悬浮胶囊（2026-12-06，与网站 app.css「底栏液态玻璃」一致）。
// 原生 tabBar 只能改颜色、做不了毛玻璃，所以 app.json 设了 "custom": true，list 仍保留给 switchTab 用。
// 外观（浅色 / 暗色、--r 缩放）走 utils/cfg.js 的 bind；文字走 utils/i18n.js（切语言会 reLaunch，组件随之重建）。
const cfg = require('../utils/cfg.js');
const I = require('../utils/i18n.js');
const TABS = [['schedule', '排片'], ['programmes', '专题'], ['films', '片目'], ['my', '我的']];

Component({
  data: { selected: -1, hide: false, items: [], ps: '', dk: false, snap: false },
  lifetimes: {
    attached() {
      this.setData({ items: TABS.map(([n, t]) => ({ n, t: I.tr(t), url: '/pages/' + n + '/' + n })) });
      cfg.bind(this);
      this.pick();
    },
    detached() { if (this.__cfgOff) this.__cfgOff(); clearTimeout(this._slide); }
  },
  pageLifetimes: { show() { this.pick(); } },
  methods: {
    // 按当前页面路由点亮对应标签（每个标签页各有一个底栏实例）
    // 四个标签页各有一个底栏实例，互相不知道上一页点亮的是哪个：上一次点亮的序号记在 app.globalData.tabSel，
    // 新页面的透镜先无动画停在那个位置，下一帧再滑到自己的标签，看起来就是同一块玻璃从上一页滑过来。
    pick() {
      const ps = getCurrentPages(), r = (ps.length && ps[ps.length - 1].route) || '';
      const i = TABS.findIndex(([n]) => r === 'pages/' + n + '/' + n);
      if (i < 0) return;
      let g = null;
      try { g = getApp().globalData; } catch (e) { }
      const from = g && typeof g.tabSel === 'number' ? g.tabSel : -1;
      if (g) g.tabSel = i;
      if (from < 0 || from === i) { if (i !== this.data.selected || this.data.snap) this.setData({ selected: i, snap: false }); return; }
      this.setData({ selected: from, snap: true }, () => {
        clearTimeout(this._slide);
        this._slide = setTimeout(() => this.setData({ selected: i, snap: false }), 34);
      });
    },
    go(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (i === this.data.selected) { wx.pageScrollTo({ scrollTop: 0, duration: 300 }); return; } // 再点当前标签：回到顶部
      this.setData({ selected: i });
      wx.switchTab({ url: this.data.items[i].url });
    }
  }
});
