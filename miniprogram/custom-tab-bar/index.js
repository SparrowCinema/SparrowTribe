// 自定义底部标签栏：液态玻璃悬浮胶囊（2026-12-06，与网站 app.css「底栏液态玻璃」一致）。
// 原生 tabBar 只能改颜色、做不了毛玻璃，所以 app.json 设了 "custom": true，list 仍保留给 switchTab 用。
// 外观（浅色 / 暗色、--r 缩放）走 utils/cfg.js 的 bind；文字走 utils/i18n.js（切语言会 reLaunch，组件随之重建）。
const cfg = require('../utils/cfg.js');
const I = require('../utils/i18n.js');
const TABS = [['schedule', '排片'], ['programmes', '专题'], ['films', '片目'], ['my', '我的']];
const itemsOf = () => TABS.map(([n, t]) => ({ n, t: I.tr(t), url: '/pages/' + n + '/' + n }));

Component({
  // selected 由页面告诉底栏（页面 onShow 里调 utils/tabbar.js 的 select），底栏自己不再猜路由：
  // 切页那一刻 getCurrentPages() 可能还是上一页，猜错就会亮在别的标签上、来回跳。
  // pop：页面显示时透镜在原地淡入、微微放大回弹（1 / 2 两个同样的动画轮换，换名字才会重播）；只看本实例自己的状态，不记跨页位置。
  // snap 为真时透镜没有过渡（页面显示时直接停到位）；只有在本页底栏上点击（go）才有滑动动画。
  // mov：透镜正在膨胀（按住标签，或点了别的标签、透镜滑过去的那一下）；停稳后收回成半透明小玻璃（见 index.wxss 的 .tb-bub）。
  data: { selected: -1, own: -1, hide: false, items: [], ps: '', dk: false, snap: true, pop: 0, mov: false },
  lifetimes: {
    // 文字一定要在 attached 里 setData：在 created 里直接改 this.data 不会送到渲染层（2026-12-07 #846 这样做过，
    // 真机上底栏只剩一条空胶囊、没有图标和文字，#847 改回）。透镜位置也只能由 setData（TB.select）决定。
    attached() {
      this.setData({ items: itemsOf() });
      cfg.bind(this);
    },
    detached() { clearTimeout(this._sw); if (this.__cfgOff) this.__cfgOff(); }
  },
  methods: {
    // 按下标签：透镜膨胀；松手后稍等收回（点的是别的标签时 go 会把膨胀延长到滑完）。只用 bind，不拦点击。
    press() { clearTimeout(this._sw); if (!this.data.mov) this.setData({ mov: true }); },
    release() { this.calm(260); },
    calm(ms) { clearTimeout(this._sw); this._sw = setTimeout(() => { if (this.data.mov) this.setData({ mov: false }); }, ms); },
    // own：本页自己的标签（页面 onShow 经 TB.select 设好）；selected 只是透镜现在停在哪儿。
    // 正在切页（_going）时再点：同一个标签忽略，不当成「回到顶部」；switchTab 失败就回到本页自己的标签。
    go(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (this._going) { if (i === this.data.selected) return; }
      else if (i === this.data.own) { wx.pageScrollTo({ scrollTop: 0, duration: 300 }); return; } // 再点当前标签：回到顶部
      this._going = true;
      this.setData({ selected: i, snap: false, mov: true });
      this.calm(560);
      wx.switchTab({
        url: this.data.items[i].url,
        fail: () => { if (this.data.own >= 0) this.setData({ selected: this.data.own, snap: false }); },
        complete: () => { this._going = false; }
      });
    }
  }
});
