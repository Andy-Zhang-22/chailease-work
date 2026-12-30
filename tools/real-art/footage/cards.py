# 本月旅程、行事曆拜訪卡的小圖：從實拍影片的第一張裁成 840×504（city-night 煙火之夜照舊）
from PIL import Image
D = 'assets/img/real/'
M = {'car': 'coast-day cliff-dusk highway-night', 'palm': 'lagoon-day red-dusk palm-night', 'isle': 'gulls-day cape-dusk bridge-night', 'boat': 'ocean-day ocean-dusk sanchong-night',
     'balloon': 'sanchong-day sanchong-dusk taipei-night', 'city': 'taipei-day taipei-dusk', 'hills': 'cape-day basin-dusk hill-night'}
for k, v in M.items():
    for t, n in zip(['day', 'dusk', 'night'], v.split()):
        m = Image.open(f'{D}cg/r-{n}.webp').convert('RGB'); m.crop((50, 0, 1550, 900)).resize((840, 504), Image.LANCZOS).save(f'{D}card/{k}-{t}.webp', quality=80, method=6)
