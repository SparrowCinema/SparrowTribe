// 自定义液态玻璃底栏（custom-tab-bar）浮在页面之上，页面里的弹层盖不住它：弹层打开时把底栏收起来。
// 用法：在标签页 onLoad 里 TB.watch(this, ['selectorType'])；这些字段任一为真时收起底栏。
const watch = (page, keys) => {
  const raw = page.setData;
  let last = false;
  page.setData = function (d, cb) {
    raw.call(this, d, cb);
    if (!d || !Object.keys(d).some(x => keys.some(k => x === k || x.indexOf(k + '.') === 0 || x.indexOf(k + '[') === 0))) return;
    const h = keys.some(k => !!this.data[k]);
    if (h === last) return;
    last = h;
    try { const tb = this.getTabBar && this.getTabBar(); if (tb) tb.setData({ hide: h }); } catch (e) { }
  };
};
// 标签页 onShow 里调 TB.select(this, 序号)：把本页底栏直接、无动画地点亮到自己的标签（0 排片 1 专题 2 片目 3 我的）。
// pop 让透镜在原地淡入回弹、图标播切换动效：只在真正换了标签时触发；首次打开、从子页面返回或从后台切回不重播。
// 微信官方自定义 tabBar 的做法；不要改回让底栏按 getCurrentPages() 猜，切页瞬间会猜成上一页。
let lastTab = -1;
const select = (page, i) => {
  try {
    const tb = page.getTabBar && page.getTabBar();
    if (tb) {
      const switched = lastTab >= 0 && lastTab !== i;
      lastTab = i;
      tb._going = false;
      tb.setData({ selected: i, own: i, snap: true, nudge: 0, pop: switched ? (tb.data.pop === 1 ? 2 : 1) : 0 }); // 每次都 setData：只看 tb.data 判断「已经对了」不可靠，渲染层可能没收到
    }
  } catch (e) { }
};
// 标签页 onShow 里先问 TB.stale(this)：build 过、不到 FRESH（60 秒）、期间也没有云端同步改写本机记录，就不再整页重建。
// 数据、排片、看过、想看变了由各页的 onChange 订阅即时重建（页面在后台也会更新），所以切回来不用再算一遍；
// 以前每次切标签都整页重建一次（首次进入还在 onLoad、onShow 各建一次），快速切换时主线程被占住，点击要排队、底栏发卡。
// 60 秒兜底给按时间变化的内容（已散场场次隐藏等）；云端同步（utils/sync.js 的 apply）是静默写入、不触发 onChange，所以它调 touch() 让各页下次显示时重建。
// build() 开头写 TB.mark(this)；同一页有第二块独立重建的内容时用 key 区分（如「我的」的护照 TB.mark(this, 'pp')）。
const FRESH = 60000;
let rev = 0;
const touch = () => { rev++; };
const mark = (page, key) => { const k = '_tb' + (key || ''); page[k] = Date.now(); page[k + 'v'] = rev; };
const stale = (page, key) => { const k = '_tb' + (key || ''); return !page[k] || page[k + 'v'] !== rev || Date.now() - page[k] > FRESH; };
module.exports = { watch, select, stale, mark, touch, FRESH };
