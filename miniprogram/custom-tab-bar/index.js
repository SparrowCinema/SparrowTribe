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
  // snap 为真时透镜没有过渡（页面显示时直接停到位）；只有在本页底栏上点击（go）才有滑动动画。
  data: { selected: -1, own: -1, hide: false, items: [], ps: '', dk: false, snap: true },
  lifetimes: {
    // 第一帧就要对：在 created 里直接写进初始数据（此时还不能 setData，但改 this.data 会随首次渲染一起送出），
    // 文字按当前语言，透镜停在刚点的那个标签（go 里记在 globalData.tabNext，不是猜路由）。
    // 以前在 attached 里 setData，新页面的底栏先画一帧空白、没有透镜，再跳出文字，快速切换时像在闪。
    created() {
      this.data.items = itemsOf();
      let n = -1; try { const g = getApp().globalData; n = g.tabNext; } catch (e) { }
      if (n >= 0 && n < TABS.length) { this.data.selected = n; this.data.own = n; }
    },
    attached() {
      if (!this.data.items.length) this.setData({ items: itemsOf() }); // 兜底：极旧基础库 created 里改 data 不生效时
      cfg.bind(this);
    },
    detached() { if (this.__cfgOff) this.__cfgOff(); }
  },
  methods: {
    // own：本页自己的标签（页面 onShow 经 TB.select 设好）；selected 只是透镜现在停在哪儿。
    // 正在切页（_going）时再点：同一个标签忽略，不当成「回到顶部」；switchTab 失败就回到本页自己的标签。
    go(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (this._going) { if (i === this.data.selected) return; }
      else if (i === this.data.own) { wx.pageScrollTo({ scrollTop: 0, duration: 300 }); return; } // 再点当前标签：回到顶部
      this._going = true;
      try { getApp().globalData.tabNext = i; } catch (err) { }
      this.setData({ selected: i, snap: false });
      wx.switchTab({
        url: this.data.items[i].url,
        fail: () => { try { getApp().globalData.tabNext = -1; } catch (err) { } if (this.data.own >= 0) this.setData({ selected: this.data.own, snap: false }); },
        complete: () => { this._going = false; }
      });
    }
  }
});
