# CI 用：把金幣圖示縮放後放進 Android 專案
import os, glob
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
res = os.path.join(here, '..', 'android', 'app', 'src', 'main', 'res')
fg = Image.open(os.path.join(here, 'foreground-432.png'))
legacy = Image.open(os.path.join(here, 'legacy-192.png'))
rnd = Image.open(os.path.join(here, 'round-192.png'))
scale = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, f in scale.items():
    folder = os.path.join(res, 'mipmap-' + d)
    os.makedirs(folder, exist_ok=True)
    fg.resize((round(108 * f),) * 2, Image.LANCZOS).save(os.path.join(folder, 'ic_launcher_foreground.png'))
    legacy.resize((round(48 * f),) * 2, Image.LANCZOS).save(os.path.join(folder, 'ic_launcher.png'))
    rnd.resize((round(48 * f),) * 2, Image.LANCZOS).save(os.path.join(folder, 'ic_launcher_round.png'))
# 啟動畫面：白底中間一枚金幣
coin = Image.open(os.path.join(here, 'coin-1024.png')).convert('RGBA')
for p in glob.glob(os.path.join(res, 'drawable*', 'splash.png')):
    w, h = Image.open(p).size
    out = Image.new('RGBA', (w, h), (255, 255, 255, 255))
    c = round(min(w, h) * 0.32)
    out.alpha_composite(coin.resize((c, c), Image.LANCZOS), ((w - c) // 2, (h - c) // 2))
    out.convert('RGB').save(p)
print('icons applied')
