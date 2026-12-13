# 影展足迹地图

网页默认先画印页，再检测同域代理。GitHub Pages 只能提供静态文件。未配置代理时仍能看印页和城市记录，也可点击高德多点地图链接。链接按每组最多 10 个城市分开，只包含城市名称和中心点。小程序使用微信原生地图，单独上传审核。

## 启用内嵌地图

1. 在高德开放平台确认 Web 端 JS API Key 的域名白名单包含 sparrowcinema.org，核对服务许可及平台要求。公开 Key 已写入客户端和代理，安全密钥只放在服务器。
2. 若域名已由 Cloudflare 代理，可在 Workers & Pages 创建模块 Worker，粘贴本目录 worker.mjs。在 Settings → Variables and Secrets 添加 Secret 类型的 AMAP_SECURITY_CODE，值为同一 Key 的安全密钥。关闭无关的公开预览地址。不要在 GitHub、聊天或前端填写该值。
3. 只绑定 sparrowcinema.org/_AMapService/* 路由，保留其余 GitHub Pages 流量。设置限流、配额告警，日志不得记录带签名的上游地址。无需为此更换 DNS。若域名未接入 Cloudflare，可在现有服务端按高德文档配置反向代理，再于 JS 加载前设置 window.SPARROW_ROUTE_MAP 对象的 key 和 serviceHost 两个字段，后者是带 /_AMapService 后缀的 HTTPS 地址。不同域名要限制跨域来源。
4. 访问 /_AMapService/ready，应返回 204 与 X-Sparrow-Map: ready。该检查只判断配置存在。用真实设备打开「我的影展档案」，确认授权成功、版权标识与审图号可见，切换年份、点标记、点城市、切换印页。若官方 SDK 需要其他渲染接口，在测试环境核对后再调整代理白名单。未启用搜索、导航和任意转发。
5. 断网应显示印页。导出图只用本地 Canvas，按影展开幕日排序，每城一站，超过 12 站分页。组图日期是各城首个影展的开幕日。移除代理路由可退回静态模式。

[高德安全代理文档](https://lbs.amap.com/api/javascript-api-v2/guide/abc/jscode) · [多点链接](https://lbs.amap.com/api/uri-api/guide/mobile-web/points) · [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
