#!/usr/bin/env python3
"""生成「添加到主屏幕」图标和网页小图标：icons/icon-512.png、icon-192.png、apple-touch-icon.png(180)、favicon-32.png、maskable-512.png

图标原稿（2026-12 定稿，香槟金皮套写实版）：皮套口袋里插着一本墨绿观影护照（金色胶片框光圈星）和一条 35mm 胶片，
口袋上压印 Film Passport 签名，右下角贴 SPARROW CINEMA PASSPORT 标签。两张 1024 原稿：
  brand/app-icon.png       带透明圆角（超椭圆）外形，用于一般图标和网页小图标
  brand/app-icon-full.png  满版不带圆角，用于 iOS 主屏（系统自己加圆角）和安卓自适应图标（系统自己裁形状）
原稿是位图，改图标就换这两张原稿再运行本脚本。用法：python3 tools/make-app-icons.py（需要 Pillow）。
微信小程序头像在微信公众平台后台「设置-基本设置」上传，不在代码里。
"""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
icons = root / 'icons'
shape = Image.open(root / 'brand/app-icon.png').convert('RGBA')
full = Image.open(root / 'brand/app-icon-full.png').convert('RGB')
assert shape.size == full.size == (1024, 1024), '两张原稿都要是 1024×1024'

def out(img, box, file, size):
    img.crop(box).resize((size, size), Image.LANCZOS).save(icons / file, optimize=True)
    print(file, size)

# 圆角外形在原稿中央 80–944 的范围，四周留一点边给外缘高光
out(shape, (72, 72, 952, 952), 'icon-512.png', 512)
out(shape, (72, 72, 952, 952), 'icon-192.png', 192)
out(shape, (78, 78, 946, 946), 'favicon-32.png', 32)  # 小图标尽量放大
out(full, (80, 80, 944, 944), 'apple-touch-icon.png', 180)  # iOS 自己加圆角，取和圆角版相同的画面
# 安卓自适应图标会被裁成圆形或圆角方：取几乎整张满版原稿，护照和胶片落在中心安全圆里
out(full, (8, 8, 1016, 1016), 'maskable-512.png', 512)
