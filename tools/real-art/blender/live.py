"""
各區首頁「會動的影片」（使用者 2026/12/30：「我只不要影片是指點進網站的影片，不是指各區不要影片」）：鏡頭不動，河水、雲、草木、橋上的車在動，頭尾接得起來。
  SC=sanchong TOD=day FMT=d OUT=資料夾 FPS=24 SEC=8 python live.py → 0000.png…；STILL=1 只算第一格。頭尾用 loop.py 接。
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.environ.setdefault('SUNAZ', '-78'); os.environ.setdefault('SKYSEED', '8')
exec(open(os.path.join(HERE, 'scene.py'), encoding='utf8').read().split('# ── 主程式 ──')[0])
for a in ('scenes', 'areas', 'areas_tpe', 'areas_ntp', 'areas_tyc', 'nature', 'live_areas'): exec(open(os.path.join(HERE, a + '.py'), encoding='utf8').read())
if DAY and not WET: CLK *= 1.55; SUNE *= 1.12; S.view_settings.exposure += .30 + .62 * bool(E('REAL'))   # 白天要像出太陽：雲亮、影子清楚
t0 = time.time(); world(); globals()['sc_' + SC](); FPS, SEC, LAP = int(E('FPS', '24')), float(E('SEC', '8')), float(E('LAP', '1')); N = round(FPS * SEC); S.cycles.seed = 7; S.world.cycles.sampling_method = 'MANUAL'; S.world.cycles.sample_map_resolution = 512
S.cycles.use_adaptive_sampling = True; S.cycles.transparent_max_bounces = 16
OC = [o.modifiers['o'] for o in bpy.data.objects if o.type == 'MESH' and 'o' in o.modifiers]; WT = bpy.data.materials['water'].node_tree; NZ = [n for n in WT.nodes if n.type == 'TEX_NOISE']
for n in NZ: n.noise_dimensions = '4D'
wt = S.world.node_tree; uvn = [n for n in wt.nodes if n.type == 'TEX_IMAGE'][0].inputs[0].links[0]; ad = wt.nodes.new('ShaderNodeVectorMath'); src = uvn.from_socket; dst = uvn.to_socket; wt.links.new(src, ad.inputs[0]); wt.links.new(ad.outputs[0], dst)


def at(i):   # 第 i 格：會重複的（風、車）用 i/N；不會重複的（水、雲）一直往前走，頭尾由 loop.py 疊接
    s = i / FPS; wind((i % N) / N)
    for m in OC: m.time = 4 + s * .8
    for n in NZ: n.inputs['W'].default_value = s * .55
    ad.inputs[1].default_value = ((0 if PSKY else -.25) - s * float(E('CLOUDV', '.26')) / 160, 0, 0); bpy.context.view_layer.update()


print('BUILD', round(time.time() - t0, 1), len(bpy.data.objects), flush=True)
for i in ([int(E('FRAME', '0'))] if E('STILL') else range(int(E('FROM', '0')), int(E('TO', str(N + round(LAP * FPS)))), int(E('STEP', '1')))):
    p = os.path.join(OUT, '%04d.png' % i)
    if os.path.exists(p) and not E('STILL'): continue
    at(i); S.render.filepath = p; t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', i, round(time.time() - t, 1), flush=True)
