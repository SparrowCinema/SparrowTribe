// 自定义底部标签栏：液态玻璃悬浮胶囊（2026-12-06，与网站 app.css「底栏液态玻璃」一致）。
// 原生 tabBar 只能改颜色、做不了毛玻璃，所以 app.json 设了 "custom": true，list 仍保留给 switchTab 用。
// 外观（浅色 / 暗色、--r 缩放）走 utils/cfg.js 的 bind；文字走 utils/i18n.js（切语言会 reLaunch，组件随之重建）。
const cfg = require('../utils/cfg.js');
const I = require('../utils/i18n.js');
const IC = require('./icons.js');
const TABS = [['schedule', '排片'], ['programmes', '专题'], ['films', '片目'], ['my', '我的']];
// off / on：未选中、选中两套分层图标（icons.js），随浅色 / 暗色重新生成
const itemsOf = dk => TABS.map(([n, t]) => ({ n, t: I.tr(t), url: '/pages/' + n + '/' + n, off: IC.layers(n, dk, false), on: IC.layers(n, dk, true) }));

Component({
  // selected 由页面告诉底栏（页面 onShow 里调 utils/tabbar.js 的 select），底栏自己不再猜路由：
  // 切页那一刻 getCurrentPages() 可能还是上一页，猜错就会亮在别的标签上、来回跳。
  // pop：页面显示时透镜在原地淡入、微微放大回弹（1 / 2 两个同样的动画轮换，换名字才会重播）；只看本实例自己的状态，不记跨页位置。
  // snap 为真时透镜没有过渡（页面显示时直接停到位）；只有在本页底栏上点击（go）才有滑动动画。
  data: { selected: -1, own: -1, hide: false, items: [], ps: '', dk: false, snap: true, pop: 0, nudge: 0 },
  lifetimes: {
    // 文字一定要在 attached 里 setData：在 created 里直接改 this.data 不会送到渲染层（2026-12-07 #846 这样做过，
    // 真机上底栏只剩一条空胶囊、没有图标和文字，#847 改回）。透镜位置也只能由 setData（TB.select）决定。
    // 外观也要在这一次 setData 里带上：新标签页底栏的第一帧还拿不到 setData 的数据（见 #846 的说明），
    // 以前先按默认浅色画、再由 cfg.bind 换成暗色，暗色下每个标签第一次打开时底栏会闪一下白。
    // 现在 ps 为空（还没收到外观）时整条底栏先不画（index.wxml 的 pre），收到时外观、文字、图标一次到位。
    attached() {
      const v = cfg.view();
      this._dk = v.dk;
      this.setData(Object.assign({ items: itemsOf(v.dk) }, v));
      cfg.bind(this);
    },
    detached() { if (this.__cfgOff) this.__cfgOff(); }
  },
  observers: {
    // 外观切换（cfg.bind 写入 dk）后换成对应颜色的图标
    dk(v) { if (this.data.items.length && v !== this._dk) { this._dk = v; this.setData({ items: itemsOf(v) }); } }
  },
  methods: {
    // own：本页自己的标签（页面 onShow 经 TB.select 设好）；selected 只是透镜现在停在哪儿。
    // 正在切页（_going）时再点：同一个标签忽略，不当成「回到顶部」；switchTab 失败就回到本页自己的标签。
    go(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (this._going) { if (i === this.data.selected) return; }
      else if (i === this.data.own) { this.setData({ nudge: this.data.nudge === 1 ? 2 : 1 }); wx.pageScrollTo({ scrollTop: 0, duration: 300 }); return; } // 再点当前标签：回到顶部 + 图标轻动
      this._going = true;
      this.setData({ selected: i, snap: false, nudge: 0 });
      wx.switchTab({
        url: this.data.items[i].url,
        fail: () => { if (this.data.own >= 0) this.setData({ selected: this.data.own, snap: false }); },
        complete: () => { this._going = false; }
      });
    }
  }
});
