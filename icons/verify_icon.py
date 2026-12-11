# CI 用：檢查編好的 APK 裡有金幣圖示（沒有就讓編譯失敗，不會再默默編出舊圖示）
import io, sys, zipfile
from PIL import Image
z = zipfile.ZipFile(sys.argv[1])
best = (0, '')
for n in z.namelist():
    if not (n.startswith('res/') and n.endswith('.png')):
        continue
    im = Image.open(io.BytesIO(z.read(n))).convert('RGBA')
    if im.size[0] < 96 or im.size[0] != im.size[1]:
        continue
    data = im.tobytes()
    total = len(data) // 4
    gold = 0
    for i in range(0, len(data), 4):
        r, g, b, a = data[i], data[i + 1], data[i + 2], data[i + 3]
        if a > 200 and r > 200 and 150 < g < 210 and b < 80:
            gold += 1
    share = gold / total
    if 'launcher' in n or share > 0.1:
        print(f'{n}: {im.size[0]}px, 金色 {share:.0%}')
    if share > best[0]:
        best = (share, n)
if best[0] < 0.15:
    sys.exit('APK 裡找不到金幣圖示，請檢查 icons/apply_icons.py')
print('icon check passed:', best[1])
