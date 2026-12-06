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
module.exports = { watch };
