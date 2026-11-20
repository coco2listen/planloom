# check-text.mjs 的像素检查：每个文字区域都要有足够的笔画像素（与主背景色差异明显的像素）。
import json
import sys
from collections import Counter

from PIL import Image

png, boxes = sys.argv[1], sys.argv[2]
im = Image.open(png).convert('RGB')
W, H = im.size
texts = json.load(open(boxes))
missing, checked, clipped = [], 0, 0
for t in texts:
    x0, y0 = max(0, round(t['x'])), max(0, round(t['y']))
    x1, y1 = min(W, round(t['x'] + t['w'])), min(H, round(t['y'] + t['h']))
    # 被画板边缘截去一半以上的文字视为可视范围外
    if x1 - x0 < 0.5 * t['w'] or y1 - y0 < 0.5 * t['h']:
        clipped += 1
        continue
    crop = im.crop((x0, y0, x1, y1))
    px = list(crop.get_flattened_data() if hasattr(crop, 'get_flattened_data') else crop.getdata())
    bg = Counter(px).most_common(1)[0][0]
    ink = sum(1 for p in px if max(abs(p[i] - bg[i]) for i in range(3)) > 60)
    checked += 1
    # 每个非空白字符至少应有约 1.5% 行高平方的笔画像素（细字符如“/”约 2%）；整行未绘制时为 0
    chars = t.get('chars') or sum(1 for ch in t['text'] if not ch.isspace())
    # 单行高度：取显式换行均分值与字号 1.6 倍中的较小者（软换行的段落也按单行估算）
    line_h = min(t['h'] / max(1, t.get('lines', 1)), t.get('size', 14) * 1.6)
    expected = 0.015 * line_h * line_h * max(1, chars)
    if ink < min(expected, 0.5 * len(px)):
        missing.append({**t, 'ink': ink, 'expected': round(expected)})
print(json.dumps({'size': [W, H], 'checked': checked, 'clipped': clipped, 'missing': missing}, ensure_ascii=False))
