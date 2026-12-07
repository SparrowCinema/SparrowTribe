// 自定义底部标签栏：液态玻璃悬浮胶囊（2026-12-06，与网站 app.css「底栏液态玻璃」一致）。
// 原生 tabBar 只能改颜色、做不了毛玻璃，所以 app.json 设了 "custom": true，list 仍保留给 switchTab 用。
// 外观（浅色 / 暗色、--r 缩放）走 utils/cfg.js 的 bind；文字走 utils/i18n.js（切语言会 reLaunch，组件随之重建）。
const cfg = require('../utils/cfg.js');
const I = require('../utils/i18n.js');
const TABS = [['schedule', '排片'], ['programmes', '专题'], ['films', '片目'], ['my', '我的']];

Component({
  // selected 由页面告诉底栏（页面 onShow 里调 utils/tabbar.js 的 select），底栏自己不再猜路由：
  // 切页那一刻 getCurrentPages() 可能还是上一页，猜错就会亮在别的标签上、来回跳。
  // snap 为真时透镜没有过渡（页面显示时直接停到位）；只有在本页底栏上点击（go）才有滑动动画。
  data: { selected: -1, own: -1, hide: false, items: [], ps: '', dk: false, snap: true },
  lifetimes: {
    attached() {
      this.setData({ items: TABS.map(([n, t]) => ({ n, t: I.tr(t), url: '/pages/' + n + '/' + n })) });
      cfg.bind(this);
    },
    detached() { if (this.__cfgOff) this.__cfgOff(); clearTimeout(this._slide); }
  },
  methods: {
    // own：本页自己的标签（页面 onShow 经 TB.select 设好）；selected 是透镜现在停在哪儿。
    // 切页时不抢先改本页透镜，交由目标页 onShow 的 TB.select 从上一页位置连续滑过来并回弹，避免切页瞬间回跳；
    // 正在切页（_going）时忽略重复点击，不误判为「回到顶部」。
    go(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (this._going) return;
      if (i === this.data.own) { wx.pageScrollTo({ scrollTop: 0, duration: 300 }); return; } // 再点当前标签：回到顶部
      clearTimeout(this._slide);
      this._going = true;
      wx.switchTab({
        url: this.data.items[i].url,
        complete: () => { this._going = false; }
      });
    }
  }
});
