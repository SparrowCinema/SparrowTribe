# 腾讯云 COS 海报存储接入（默认关闭）

为扩大观影护照片库，在 Pages 构建阶段可选把公开的 `posters/` 原图及缩略图镜像到腾讯云对象存储。没有配置时不安装 COS SDK、不访问腾讯云、不改变现有网站。Git 仓库中的原始资源永远不由迁移脚本删除。

## 账号接入（用户有权限后）
1. 在腾讯云 COS 创建或选择只放公开影片海报的独立存储桶，使用标准存储；桶名包含 APPID，例如 `example-1250000000`。不要与个人观影资料、私密文件共用公开读桶。选择靠近主要观众的地域。
2. 设置对象匿名读取，并设置跨域访问 CORS：来源 `https://sparrowcinema.org`（如需要旧域名兼容，另加 `https://sparrowcinema.github.io`），方法 GET、HEAD，按实际请求允许必要请求头。参考 [腾讯云跨域访问](https://cloud.tencent.com/document/product/436/13318)。
3. 创建只对该桶 `posters/*` 有 PutObject、HeadObject 权限的 CAM 子账号/密钥，按最小权限配置；不要授予删除、管理其他桶或账号的权限。
4. GitHub Settings → Secrets and variables → Actions：Secrets 配置 `COS_SECRET_ID`、`COS_SECRET_KEY`，不要把密钥发到聊天、提交到 Git、写入网页或代码。Variables 配置：
   - `COS_BUCKET`：带 APPID 的桶名
   - `COS_REGION`：地域代码（例如 ap-shanghai）
   - `COS_POSTER_MODE`：先使用 `mirror`
   - `COS_DOWNLOAD_DOMAIN_VERIFIED`：暂不设置

## 两阶段启用
- **mirror**：发布时同步所有海报和三种缩略图；已匹配 SHA-256 / 大小的对象不重复上传；抽样检查匿名读取 & CORS。现有网站路径完全不变，也不删除任何文件。验证实际云端对象、网站画布、票根、分享、微信下载。
- 在切换前从最后一次 mirror 发布的 `data/cos-mirror-manifest.json` 取 `keys` 数组，保存为仓库中的 `data/cos-legacy.json`（这是公开文件路径列表，不含凭据）。把标准 COS 域名加到微信小程序后台 downloadFile 合法域名，使用新客户端实际检查海报墙、票根/分享长图、离线与普通影片页。确认后设置 `COS_DOWNLOAD_DOMAIN_VERIFIED=true`。
- **offload**：必须已有 keep list 和上述确认变量。后续新增的海报直接以腾讯 COS 标准 HTTPS 地址发布，缩略图同路径；每个要移出 Pages 的对象都必须通过匿名 HEAD / CORS 与大小校验。旧版已发布的所有海报与其缩略图留在 Pages，保证现有链接与收藏仍可读。仅从 Actions 临时发布目录省略已验证的新增海报，不删除 Git 仓库或 COS 对象。若检查失败则停止本次发布，保留之前站点。
- **回退**：将 `COS_POSTER_MODE` 改回 `off` 并重新发布；旧资源一直保留在 Git，COS 不删除对象。需先检查 Pages 仍在 1GB 内。

## 注意
本阶段使用标准 COS 域名，不假设已有自定义 CDN；后续配置 CDN 时需验证跨域头、域名白名单及身份映射。COS 存储、请求与下行流量可能产生费用；启用之前确认预算。镜像不直接降低 Pages 空间，进入 offload 模式才逐步释放新增资产。实际云桶、凭据和小程序域名配置是上线前置条件。当前未登录腾讯云，无线上迁移或资源创建。超大型片库仍应将原始素材逐步移至对象存储作为主存储，以避免 Git 仓库本身增长。
