"""
每天第一次打開的空拍開場（使用者 2026/12/28 選「做」）：鏡頭從雲上面往下降，停在那個場景平常的鏡位，最後一格對得上首頁那張圖。
  SC=isles TOD=dusk [WX=rain CWX=cloud] FMT=m SIZE=540x1170 FRAMES=72 FROM=0 STEP=1 SPP=16 OUT=資料夾 python intro.py → 0000.png…，再用 intro_post.py 疊雲、調色、接成短片
  畫面比例可以比原本的圖高：左右的視角不變、上下多出來，所以網頁上照原本那張圖的寬度擺就對得準。
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'scene.py'), encoding='utf8').read().split('# ── 主程式 ──')[0]); exec(open(os.path.join(HERE, 'scenes.py'), encoding='utf8').read())
FLY = True; world(); globals()['sc_' + SC](); FEST and exec(open(os.path.join(HERE, 'fest.py'), encoding='utf8').read()); N = int(E('FRAMES', '72')); W, H = [int(v) for v in E('SIZE', '540x1170').split('x')]; S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, 100
citystage(int(E('ST', '2'))); C = S.camera; C.data.clip_end = 200000; P1 = C.location.copy(); R1 = C.rotation_euler.copy()
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -.9)); under = bpy.context.object; under.scale = (240000, 240000, 1); under.data.materials.append(bpy.data.materials['water'])   # 原本的海只鋪在鏡頭前面，從高處往下看要補滿
for o in bpy.data.objects:   # 海浪 60 公尺重複一次：往後、往兩側多接幾段，最後一格還是原本那一片
    d = o.modifiers.get('o') if o.type == 'MESH' else None
    if d and d.type == 'OCEAN': n = 13 - d.repeat_x; n += n % 2; d.repeat_x += n; d.repeat_y += 7; o.location.x -= 30 * n; o.location.y -= 420
HAZE = [(n, n.inputs[0].default_value) for m in bpy.data.materials if m.name.startswith('hill') for n in m.node_tree.nodes if n.type == 'MIX_SHADER']   # 遠山的霧：從雲上面看薄一點，山才有明暗，降下來再回到平常那麼濃
SUN2 = None
if DAY:   # 白天太陽在海面上的反光，從高處看會被去雜訊抹成一塊一塊：高的時候換成不照出反光的那顆，快落地再換回來
    SUN1 = bpy.data.objects['sun']; SUN2 = SUN1.copy(); SUN2.data = SUN1.data.copy(); SUN2.visible_glossy = False; S.collection.objects.link(SUN2); SUNP = SUN1.data.energy
SIDE = [o for o in bpy.data.objects if o.type == 'MESH' and round(o.scale.x) in (3000, 14000)]   # 原本鋪兩側和遠處的平面：從高處看得到邊，高的時候收起來
H0, B0, T0, X0 = ([float(v) for v in E('PATH3', '470,-150,-50').split(',')] + [60 if SC == 'isles' else -60])[:4]   # 起點：高度（雲上面）、往後退、往下看幾度、往旁邊
import json; cams = []


def cam(t):   # t 0～1：先穩穩往下，越接近越慢
    k = (1 - t) ** 2.6 * (1 + 1.1 * t); r = R1.copy(); r.x += math.radians(T0) * k ** .62; r.z += math.radians(7) * k; return P1 + Vector((X0 * k, B0 * k, H0 * k)), r


for f in range(N): C.location, C.rotation_euler = cam(f / (N - 1)); bpy.context.view_layer.update(); cams.append([list(C.location), [list(v)[:3] for v in C.matrix_world.to_3x3()], C.data.sensor_width / C.data.lens / 2])
json.dump({'cam': cams, 'sun': list(SD)}, open(os.path.join(OUT, 'cam.json'), 'w'))
if FEST == 'newyear' and not NIGHT: exec(open(os.path.join(HERE, 'deco.py'), encoding='utf8').read())   # 跨年的白天、黃昏：氣球排的年份飄在落地的地方（彩旗不放，從上面看會浮在半空）
FIRE = FEST in ('newyear', 'guoqing') and NIGHT   # 煙火只在晚上放
if FIRE:   # 跨年、國慶：從雲上面就看得到煙火，落地前最後一朵剛好熄掉，網站上即時的煙火接著放
    DIS, LIFE = 620, 1.55; F = [(.05, -.35, .55, 1.0, 0), (.35, .40, .80, 1.2, 1), (.65, -.05, .95, 1.35, 5), (.90, .52, .50, 1.0, 3), (1.10, -.50, .85, 1.15, 4), (1.32, .16, .70, 1.4, 2)]; WX_ = DIS * 18 / C.data.lens; HX = (430, 190) if H > W else (230, 120); R0 = 120 if H > W else 95
    exec(open(os.path.join(HERE, 'fw.py'), encoding='utf8').read())
for f in range(int(E('FROM', '0')), N, int(E('STEP', '1'))):
    p = os.path.join(OUT, '%04d.png' % f)
    if os.path.exists(p): continue
    C.location, C.rotation_euler = cam(f / (N - 1)); S.cycles.seed = f; S.render.filepath = p; [setattr(o, 'hide_render', C.location.z > 22) for o in SIDE]; t = time.time()
    if FIRE: fire(f * 3 / N)
    if SUN2: k = min(1, max(0, (C.location.z - 6) / 22)); SUN1.data.energy, SUN2.data.energy = SUNP * (1 - k), SUNP * k
    for n, v in HAZE: n.inputs[0].default_value = v * (1 - .5 * min(1, max(0, (C.location.z - 25) / 180)))
    bpy.ops.render.render(write_still=True); print('RENDER', f, round(time.time() - t, 1), flush=True)
