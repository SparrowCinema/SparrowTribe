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
// 标签页 onShow 里调 TB.select(this, 序号)（0 排片 1 专题 2 片目 3 我的）。
// 由页面显式告知自己的序号，不按 getCurrentPages() 猜路由；从别的标签切过来时，新页底栏透镜先无动画停在上一页位置，下一帧滑到本页并回弹。
let last = -1;
const select = (page, i) => {
  try {
    const prev = last;
    last = i;
    const tb = page.getTabBar && page.getTabBar();
    if (!tb) return;
    clearTimeout(tb._slide);
    tb._going = false;
    if (prev >= 0 && prev !== i) {
      tb.setData({ selected: prev, own: i, snap: true }, () => {
        tb._slide = setTimeout(() => tb.setData({ selected: i, snap: false }), 24);
      });
    } else if (tb.data.selected !== i || tb.data.own !== i || !tb.data.snap) {
      tb.setData({ selected: i, own: i, snap: true });
    }
  } catch (e) { }
};
const reset = () => { last = -1; };
module.exports = { watch, select, reset };
