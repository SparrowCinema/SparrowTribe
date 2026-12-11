#!/usr/bin/env python3
"""导演头像裁成正方形（2026-12-12）：按脸的位置裁，免得圆形头像把头裁掉。

维基共享资源的人像多是竖幅半身照，网站和小程序把它放进圆形头像时按中间裁，脸靠上的照片头顶会被裁掉。
这里先用 OpenCV 的人脸检测模型 YuNet（tools/models/，MIT 许可，来自 opencv/opencv_zoo）找到最大的一张脸，
裁一个正方形，让脸的中心落在正方形从上往下约 42% 的位置；脸很小（全身照、远景）时适当放大，
但正方形边长不小于 200 像素。找不到脸时按竖幅照片偏上裁（多数人像脸在上方）。
裁好的照片覆盖 people/<编号>.jpg，data/people-photos.json 里这张写上 sq（1 = 按脸，2 = 没找到脸、偏上裁）和新的宽高，
已经有 sq 的不再处理；--all 全部按原文件重裁（只在原文件还没裁过时有意义）。

需要 opencv-python-headless：python3 -m pip install opencv-python-headless
用法：python3 tools/crop-director-photos.py [--all] [--dry]
"""
import json, os, sys

import cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STORE = os.path.join(ROOT, 'data', 'people-photos.json')
MIN_SIDE = 200      # 正方形最小边长（像素），再小在高分屏上会糊
OUT_SIDE = 320      # 裁好后最大边长：导演页头像最大显示约 112px，按 3 倍屏留够
FACE_AT = 0.42      # 脸的中心在正方形里从上往下的位置
FACE_SHARE = 0.30   # 脸高占正方形边长的比例上限：脸比这还小就放大
TOP_BIAS = 0.12     # 找不到脸时，竖幅照片从上方多余部分的 12% 处开始裁

MODEL = os.path.join(ROOT, 'tools', 'models', 'face_detection_yunet_2023mar.onnx')
DETECTOR = cv2.FaceDetectorYN.create(MODEL, '', (320, 320), 0.7, 0.3, 50)


def largest_face(img):
    h, w = img.shape[:2]
    DETECTOR.setInputSize((w, h))
    _, faces = DETECTOR.detect(img)
    if faces is None:
        return None
    # 最大的一张脸；太小（不到短边的 6%）或中心在下方 30% 的多半是背景里的人或误认，不用
    faces = [f for f in faces if f[3] >= min(w, h) * 0.06 and f[1] + f[3] / 2 < h * 0.7]
    if not faces:
        return None
    return max(faces, key=lambda f: f[2] * f[3])[:4]


def square_for(img):
    h, w = img.shape[:2]
    full = min(w, h)
    face = largest_face(img)
    if face is None:
        side = full
        x = (w - side) // 2
        y = int(round((h - side) * TOP_BIAS))
        return x, y, side, 2
    fx, fy, fw, fh = (int(v) for v in face)
    side = full
    if fh < side * FACE_SHARE:
        side = max(MIN_SIDE, int(round(fh / FACE_SHARE)))
        side = min(side, full)
    cx, cy = fx + fw / 2, fy + fh / 2
    x = int(round(cx - side / 2))
    y = int(round(cy - side * FACE_AT))
    x = max(0, min(x, w - side))
    y = max(0, min(y, h - side))
    return x, y, side, 1


def main():
    redo = '--all' in sys.argv
    dry = '--dry' in sys.argv
    with open(STORE, encoding='utf-8') as f:
        text = f.read()
    store = json.loads(text)
    done = {1: 0, 2: 0}
    for p in store.get('photos', []):
        if p.get('sq') and not redo:
            continue
        path = os.path.join(ROOT, p['f'])
        img = cv2.imread(path)
        if img is None:
            print('读不了 ' + p['f'])
            continue
        x, y, side, kind = square_for(img)
        done[kind] += 1
        if dry:
            print(p['id'], img.shape[1], img.shape[0], '->', x, y, side, '按脸' if kind == 1 else '偏上')
            continue
        crop = img[y:y + side, x:x + side]
        if side > OUT_SIDE:
            crop = cv2.resize(crop, (OUT_SIDE, OUT_SIDE), interpolation=cv2.INTER_AREA)
            side = OUT_SIDE
        cv2.imwrite(path, crop, [cv2.IMWRITE_JPEG_QUALITY, 85, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
        p['w'] = p['h'] = side
        p['sq'] = kind
    if not dry:
        # 与 tools/fetch-director-photos.js 的 writeStore 同一种写法：一张照片一行
        photos = sorted(store['photos'], key=lambda p: p['id'])
        out = ('{"note": ' + json.dumps(store.get('note', ''), ensure_ascii=False)
               + ',\n"hide": ' + json.dumps(store.get('hide', []), ensure_ascii=False, separators=(',', ':'))
               + ',\n"photos": [\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in photos) + '\n]}\n')
        with open(STORE, 'w', encoding='utf-8') as f:
            f.write(out)
    print('裁成正方形：按脸 %d 张，没找到脸、偏上裁 %d 张' % (done[1], done[2]))
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary and not dry:
        with open(summary, 'a', encoding='utf-8') as f:
            f.write('# 导演头像裁切\n\n- 按脸裁 %d 张\n- 没找到脸、偏上裁 %d 张\n' % (done[1], done[2]))


if __name__ == '__main__':
    main()
