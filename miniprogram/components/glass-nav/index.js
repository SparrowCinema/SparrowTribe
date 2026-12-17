// 吸顶玻璃标题栏：页面顶部时透明（和页面同色），上滑后变成底边渐隐的毛玻璃，没有分隔线。
// 颜色用页面传下来的 --glass-thick / --fg，跟随「外观」浅色 / 暗色。
const GN = require('../../utils/glassnav.js');
Component({
  properties: { title: { type: String, value: '' }, on: { type: Boolean, value: false } },
  data: { sb: 20, nh: 44, pad: 96, h: 64 },
  lifetimes: { attached() { const g = GN.geo(); this.setData({ sb: g.sb, nh: g.nh, pad: g.pad, h: g.h }); } }
});
