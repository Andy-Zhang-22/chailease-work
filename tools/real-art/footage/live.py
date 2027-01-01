"""一張真的照片 → 會動的影片（沒有實拍影片的區用；版本 755 起）。
天空換成真的縮時影片（雲真的在動），河面有波紋、照著天空，鏡頭像空拍機一樣慢慢晃，夜裡窗戶亮燈。
python live.py 區 day|dusk|night 0|1 輸出.mp4   （多給一個檔名＝只存一格）   設定在 AREA；照片 PH、天空影片 SK 資料夾"""
import cv2, numpy as np, os, subprocess, sys
RM = lambda a, x, y, *k, **kw: cv2.remap(a.astype(np.float32), x.astype(np.float32), y.astype(np.float32), *k, **kw)
PH, SK = os.environ.get('PH', '/tmp/cg/wm/'), os.environ.get('SK', '/tmp/cg/px/')
K, TOD, WET, OUT = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]; W, H, N = 1600, 900, 240
# 照片、裁切（左、上、寬，佔照片寬的比例；高照 16:9）、地平線、河面多邊形（佔畫面）、天空門檻、白天加亮、關掉亮窗的下緣
AREA = {   # ridge＝手畫的稜線（霧裡的山、天空跟雲分不開時用）；mist＝天邊的霧多厚；sky＝用哪一段天空
    'xinzhuang': dict(ph='xz', c=(.02, .0, .96), hz=.50, win=(.28, .62), mist=.04, sky=(0, 0, 0), roads=[[(.180, .65), (.368, .98)], [(.80, .63), (.53, .98)]]),
    'luzhou': dict(ph='loo', c=(.03, .0, .2525), hz=.68, water=[(0, .715), (1, .73), (1, 1), (0, 1)], win=(.35, .69), mist=.05, sky=(1, 1, 2)),
    'bali': dict(ph='bl', c=(.0, .10, 1.0), hz=.80, water=[(0, .855), (1, .845), (1, 1), (0, 1)], win=(.40, .82), mist=.08, wl=34, sky=(1, 1, 2), ridge=[(0, .45), (.05, .425), (.085, .402), (.10, .398), (.14, .356), (.17, .34), (.20, .362), (.23, .38), (.27, .37), (.295, .392), (.315, .394), (.34, .372), (.395, .36), (.435, .392), (.47, .38), (.52, .36), (.55, .325), (.58, .298), (.60, .315), (.63, .352), (.665, .357), (.70, .383), (.75, .435), (.80, .468), (.90, .50), (.96, .515), (1, .54)]),
    'wugu': dict(ph='wg', c=(.0, .0, 1.0), hz=.215, win=(.20, .80), mist=.05, sky=(0, 1, 1), ridge=[(0, .137), (.06, .145), (.10, .155), (.155, .157), (.19, .174), (.213, .165), (.25, .175), (.29, .19), (.35, .213), (.40, .21), (.43, .215), (.55, .213), (.66, .21), (.68, .19), (.70, .20), (.75, .213), (1, .213)]),
    'tamsui': dict(ph='ts', c=(.06, .214, .75), hz=.64, water=[(0, .676), (1, .676), (1, 1), (0, 1)], win=(.32, .632), mist=.07, sky=(1, 2, 0), keep=1, ridge=[(0, .47), (.05, .482), (.11, .447), (.18, .428), (.30, .411), (.337, .411), (.339, .406), (.35, .401), (.415, .397), (.423, .405), (.425, .411), (.52, .413), (.62, .43), (.678, .425), (.680, .345), (.707, .335), (.72, .312), (.757, .312), (.764, .345), (.768, .39), (.85, .362), (.915, .348), (.945, .336), (.948, .29), (1, .27)]),
    'linkou': dict(ph='lk', c=(.0, .14, 1.0), hz=.62, win=(.40, .66), gain=1.35, mist=.03, sky=(0, 1, 2)),
    'shulin': dict(ph='sl', c=(.0, .0, 1.0), hz=.13, win=(.12, .95), mist=.05, sky=(1, 0, 0), roads=[[(.51, .985), (.60, .85), (.70, .755), (.79, .715), (.88, .69), (.903, .65), (.916, .565), (.906, .477), (.888, .42)]], ridge=[(0, .125), (.10, .115), (.20, .10), (.33, .093), (.40, .09), (.43, .102), (.46, .087), (.55, .086), (.59, .098), (.64, .092), (.70, .095), (.75, .105), (.85, .12), (1, .125)]),
    'taishan': dict(ph='tn', c=(.0, .06, .86), hz=.46, win=(.30, .60), mist=.09, own=1, sky=(0, 2, 1), ridge=[(0.000,0.407), (0.099,0.395), (0.105,0.314), (0.151,0.314), (0.159,0.310), (0.207,0.310), (0.209,0.372), (0.252,0.372), (0.253,0.340), (0.291,0.340), (0.293,0.372), (0.331,0.349), (0.334,0.316), (0.387,0.314), (0.395,0.305), (0.424,0.305), (0.430,0.316), (0.471,0.316), (0.486,0.305), (0.502,0.308), (0.549,0.323), (0.552,0.349), (0.570,0.349), (0.572,0.314), (0.593,0.299), (0.645,0.299), (0.667,0.312), (0.671,0.337), (0.685,0.337), (0.686,0.312), (0.709,0.294), (0.745,0.294), (0.767,0.310), (0.771,0.349), (0.907,0.349), (1.000,0.355)]),
}
# 第二批（版本 756）。keep＝照片自己的天空很好看，白天就用它（雲慢慢飄）；區@時段＝那個時段另有真的黃昏、夜景照片；wb＝校正偏色（藍、綠、紅）；nosky＝畫面裡沒有天空；rf＝河面映不映岸上
AREA.update({
    'taishan@night': dict(ph='tnn', c=(.0, .10, 1.0), hz=.30, real=1, flow=[(0, 1.0), (.93, .37)], win=(0, 0), mist=.01, sky=(0, 0, 0)),   # 真的夜景：中山高泰山段的車流
    'banqiao': dict(ph='a_banqiao', c=(.10, .02, .78), hz=.78, win=(.48, .80), mist=.04, sky=(0, 1, 0), keep=1),
    'banqiao@night': dict(ph='n_banqiao', c=(.02, .0, .598), hz=.60, real=1, sat=.78, gain=.78),
    'zhonghe': dict(ph='a_zhonghe2', c=(.0, .10, 1.0), hz=.34, lim=.232, win=(.30, .9), mist=.05, sky=(1, 0, 2)),
    'zhonghe@dusk': dict(ph='a_zhonghe', c=(.0, .02, .95), hz=.46, lim=.215, real=1, gain=1.25),
    'tucheng': dict(ph='a_tucheng', c=(.05, .05, .94), hz=.27, lim=.162, th=16, win=(.18, .95), mist=.07, sky=(0, 1, 2)),
    'xindian': dict(ph='a_xindian2', c=(.0, .0, 1.0), hz=.28, win=(.0, .32), mist=.04, sky=(0, 1, 2), fall=[(.27, .56), (.74, .56), (.76, .92), (.14, .92)]),
    'xindian@night': dict(ph='n_xindian', c=(.0, .05, 1.0), hz=.42, real=1),
    'sanxia': dict(ph='a_sanxia', c=(.0, .15, .95), hz=.43, lim=.30, win=(.44, .95), mist=.05, sky=(2, 2, 1), keep=1),
    'sanxia@dusk': dict(ph='d_sanxia', c=(.0, .18, .97), hz=.39, real=1),
    'sanxia@night': dict(ph='n_sanxia', c=(.0, .10, .90), hz=.53, real=1),
    'xizhi': dict(ph='a_xizhi', c=(.0, .06, 1.0), hz=.52, win=(.60, .88), mist=.05, sky=(0, 0, 0), keep=1),
    'ruifang': dict(ph='a_ruifang', c=(.0, .0, 1.0), hz=.16, win=(.18, .80), mist=.03, sky=(0, 0, 0), nosky=1, gain=1.12, wp=[[(.10, .55), (.3, .58), (.55, .70), (1, .84), (1, .93), (.7, .86), (.3, .77), (.05, .62)], [(.55, .25), (1, .25), (1, .36), (.55, .32)], [(.25, .22), (.45, .22), (.45, .29), (.25, .29)]]),
    'yonghe': dict(ph='a_yonghe', c=(.0, .0, 1.0), hz=.50, win=(.22, .56), mist=.03, sky=(0, 0, 0), nosky=1, water=[(0, .70), (1, .72), (1, 1), (0, 1)]),
    'daan': dict(ph='a_daan', c=(.0, .02, .98), hz=.50, win=(.36, .98), mist=.05, sky=(1, 0, 0)),
    'beitou': dict(ph='a_beitou', c=(.0, .27, .86), hz=.56, win=(.58, .97), mist=.05, sky=(1, 2, 2), keep=1),
    'shilin': dict(ph='a_shilin', c=(.02, .16, .90), hz=.60, win=(.48, .60), mist=.04, sky=(0, 1, 0), keep=1, rf=.5, water=[(.60, .82), (1, .84), (1, 1), (.36, 1)]),
    'songshan': dict(ph='a_songshan', c=(.0, .04, .90), hz=.42, win=(.42, .98), mist=.06, sky=(1, 1, 0), keep=1, wb=(.95, 1, 1.05)),
    'neihu': dict(ph='a_neihu', c=(.22, .04, .60), hz=.60, win=(.25, .85), mist=.05, sky=(1, 0, 2)),
    'nangang': dict(ph='a_nangang2', c=(.22, .0, .76), hz=.45, wl=34, win=(.10, .66), mist=.008, sky=(0, 1, 2), keep=1),
    'wanhua': dict(ph='a_wanhua', c=(.0, .08, 1.0), hz=.36, lim=.335, solid=[[(.637, .125), (.643, .125), (.648, .165), (.664, .20), (.667, .5), (.612, .5), (.614, .20), (.632, .165)], [(.538, .296), (.560, .29), (.563, .262), (.612, .262), (.612, .5), (.538, .5)]], win=(.20, .98), mist=.06, sky=(1, 1, 1), wb=(.90, 1.05, 1.02), gain=1.15),
    'datong': dict(ph='a_datong2', c=(.0, .0, .72), hz=.42, water=[(0, .49), (.05, .505), (.10, .60), (.165, .75), (.215, .87), (.255, 1), (0, 1)], rf=.4, wl=50, clear=[[(0, 0), (1, 0), (1, .385), (.91, .395), (.90, .38), (.855, .38), (.85, .405), (.53, .405), (.52, .37), (.495, .37), (.49, .40), (.40, .40), (.398, .35), (.355, .35), (.35, .372), (0, .378)]], win=(.38, .92), mist=.05, sky=(0, 0, 0)),
    'datong@dusk': dict(ph='a_datong', c=(.0, .0, 1.0), hz=.50, real=1),
    'zhongshan': dict(ph='a_zhongshan', c=(.0, .10, 1.0), hz=.60, win=(.55, .80), mist=.05, sky=(1, 1, 2), keep=1),
    'wenshan': dict(ph='a_wenshan', c=(.0, .0, 1.0), hz=.45, win=(.43, .62), mist=.05, sky=(2, 1, 0), keep=1),
    'taoyuan': dict(ph='a_taoyuan', c=(.0, .02, .96), hz=.50, win=(.46, .95), mist=.07, sky=(1, 0, 2)),
    'zhongli': dict(ph='a_zhongli', c=(.0, .0, .92), hz=.61, clear=[[(0, 0), (1, 0), (1, .56), (.85, .52), (.75, .488), (.70, .488), (.55, .512), (.46, .51), (.40, .534), (.3, .555), (.2, .58), (0, .612)]], win=(.66, .95), mist=.05, sky=(0, 0, 2), keep=1),
    'pingzhen': dict(ph='a_pingzhen', c=(.0, .10, 1.0), hz=.63, win=(.55, .97), mist=.03, sky=(1, 1, 1), keep=1),
    'pingzhen@night': dict(ph='n_pingzhen', c=(.0, .06, .84), hz=.69, real=1, gain=1.25),
    'luzhu': dict(ph='a_luzhu', c=(.0, .05, .82), hz=.66, clear=[[(0, 0), (1, 0), (1, .513), (.955, .513), (.948, .553), (.925, .553), (.92, .585), (.847, .585), (.843, .55), (.825, .53), (.782, .53), (.778, .565), (.76, .575), (.73, .57), (.70, .575), (.69, .575), (.54, .57), (.542, .368), (.512, .36), (.511, .322), (.406, .325), (.405, .362), (.381, .366), (.38, .575), (0, .575)]], win=(.38, .97), mist=.008, sky=(2, 1, 0), keep=1),
    'luzhu@night': dict(ph='n_luzhu', c=(.0, .0, 1.0), hz=.45, real=1),
    'keelung': dict(ph='a_keelung', c=(.0, .10, 1.0), hz=.34, win=(.32, .97), mist=.03, sky=(1, 1, 2), keep=1, rf=0, water=[(.22, .47), (.60, .43), (.61, .56), (.78, .64), (.95, .72), (.95, .76), (.60, .67), (.42, .64), (.22, .60)]),
})
AREA.update({   # 第三批
    'shiding': dict(ph='s_shiding', c=(.14, .02, .98), hz=.28, lim=.36, win=(.20, .55), mist=.03, sky=(1, 2, 0), solid=[[(.652, .115), (.76, -.05), (1, -.05), (1, .45), (.652, .45)]], wp=[[(0, .37), (.20, .42), (.40, .55), (.40, .63), (0, .66)]], water=[(.33, .55), (.42, .55), (.40, .95), (.30, 1), (.12, 1), (.22, .80)], rf=.3),
    'pinglin': dict(ph='s_pinglin', c=(.0, .0, 1.0), hz=.16, win=(.0, .2), mist=.02, sky=(0, 0, 0), nosky=1, rf=.12, wl=60, wp=[[(0, .035), (.95, .02), (.95, .085), (0, .11)], [(.68, .12), (.86, .10), (.86, .22), (.68, .22)]], water=[(.0, .74), (.25, .69), (.50, .58), (.62, .43), (.76, .45), (.77, .64), (.86, .82), (1, .86), (1, 1), (0, 1)]),
    'shenkeng': dict(ph='s_shenkeng', c=(.0, .10, 1.0), hz=.16, win=(.30, .72), mist=.02, sky=(0, 0, 0), nosky=1, gain=1.15, wl=60),
    'sanzhi': dict(ph='s_sanzhi', c=(.0, .0, 1.0), hz=.24, win=(.30, .55), mist=.04, sky=(0, 1, 2), rf=.35, water=[(.50, .62), (.86, .63), (.80, .70), (.40, 1), (.18, 1), (.24, .84)]),
    'sanzhi@dusk': dict(ph='s_sanzhi_d', c=(.0, .13, 1.0), hz=.30, real=1),
    'shimen': dict(ph='s_shimen', c=(.0, .0, .94), hz=.385, win=(0, 0), mist=.02, sky=(1, 0, 0), keep=1, water=[(0, .39), (1, .395), (1, .52), (.80, .56), (.62, .62), (.48, .72), (.47, .84), (.36, .94), (.0, 1)]),
    'shimen@dusk': dict(ph='s_shimen_d', c=(.0, .10, 1.0), hz=.42, real=1),
    'jinshan': dict(ph='s_jinshan', c=(.0, .15, 1.0), hz=.50, win=(.40, .46), wp=[[(0, .405), (1, .405), (1, .455), (0, .465)]], mist=.04, sky=(1, 1, 0), keep=1, water=[(0, .545), (.55, .55), (.80, .56), (1, .575), (.92, .62), (.65, .68), (.30, .76), (0, .82)]),
    'wanli': dict(ph='s_wanli', c=(.0, .0, 1.0), hz=.38, win=(.44, .59), wp=[[(0, .54), (.33, .54), (.34, .46), (.42, .46), (.42, .53), (.52, .50), (.66, .50), (.68, .56), (.85, .51), (1, .52), (1, .59), (0, .59)]], mist=.04, sky=(0, 0, 1), keep=1, rf=.55, water=[(0, .60), (1, .60), (1, .90), (.80, .92), (.74, 1), (.62, 1), (.55, .97), (.35, .94), (.20, .93), (0, .92)]),
    'gongliao': dict(ph='s_gongliao', c=(.0, .20, 1.0), hz=.50, win=(0, 0), mist=.04, sky=(2, 1, 2), keep=1, rf=.25, water=[(.02, .72), (.20, .62), (.40, .56), (.42, .63), (.50, .68), (.75, .74), (1, .80), (1, 1), (0, 1)]),
    'shuangxi': dict(ph='s_shuangxi', c=(.0, .0, .93), hz=.34, win=(.44, .72), wp=[[(0, .46), (1, .46), (1, .58), (.55, .62), (.55, .72), (0, .72)]], mist=.04, sky=(0, 2, 0), keep=1),
    'pingxi': dict(ph='s_pingxi', c=(.0, .15, 1.0), hz=.16, win=(0, 0), mist=.02, sky=(0, 0, 0), nosky=1, gain=.92, fall=[(.21, .37), (.72, .35), (.83, .42), (.80, .97), (.60, .95), (.32, .75)]),
    'yingge': dict(ph='s_yingge', c=(.0, .0, .97), hz=.36, solid=[[(-.1, -.1), (.27, -.1), (.27, .045), (.40, .20), (.40, .6), (-.1, .6)]], win=(.20, .30), mist=.05, sky=(0, 0, 1), rf=.5, water=[(0, .69), (.40, .64), (.72, .60), (.72, .63), (.40, .72), (0, .75)]),
    'guishan': dict(ph='s_guishan', c=(.0, .14, .88), hz=.62, lim=.88, win=(.42, .92), mist=.03, sky=(1, 0, 0), keep=1),
    'dayuan': dict(ph='s_dayuan', c=(.0, .12, 1.0), hz=.255, lim=.20, win=(0, 0), mist=.03, sky=(0, 0, 1), keep=1, rf=.1, water=[(0.35, 0.314), (0.65, 0.320), (0.8, 0.415), (1, 0.474), (1, 1.000), (0.77, 1.000), (0.7, 0.877), (0.55, 0.806), (0.45, 0.889), (0.3, 1.000), (0, 1.000), (0, 0.533), (0.2, 0.450)]),
    'dayuan@night': dict(ph='s_dayuan_d', c=(.0, .10, 1.0), hz=.44, real=1, sat=.5),
    'guanyin': dict(ph='s_guanyin', c=(.0, .10, 1.0), hz=.33, win=(.24, .29), wp=[[(0, .235), (.30, .235), (.30, .28), (0, .28)]], mist=.03, sky=(0, 2, 2), keep=1, rf=.3, water=[(0, 0.367), (0.3, 0.367), (0.33, 0.427), (0.6, 0.450), (0.66, 0.592), (0.55, 0.711), (0.35, 0.806), (0, 0.782)]),
    'xinwu': dict(ph='s_xinwu', c=(.0, .02, 1.0), hz=.19, lim=.195, win=(0, 0), mist=.05, sky=(3, 1, 1), rf=.1, keep=1, gain=.9, sat=.85, water=[(0, 0.201), (1, 0.201), (1, 0.355), (0.85, 0.391), (0.62, 0.450), (0.35, 0.486), (0, 0.569)]),
    'fuxing': dict(ph='s_fuxing', c=(.0, .15, 1.0), hz=.52, wp=[[(.18, .56), (.50, .54), (1, .58), (1, .80), (.80, .78), (.5, .74), (.2, .68)]], win=(.54, .80), mist=.04, sky=(0, 2, 0), keep=1),
    'yangmei': dict(ph='s_yangmei', c=(.0, .10, 1.0), hz=.44, win=(.34, .43), wp=[[(0, .35), (1, .35), (1, .425), (0, .425)]], mist=.03, sky=(0, 0, 2), keep=1),
    'yangmei@night': dict(ph='s_yangmei_n', c=(.0, .10, 1.0), hz=.42, real=1, sat=.75, wb=(1.15, 1, .95)),
    'bade': dict(ph='s_bade', c=(.10, .05, 1.0), hz=.92, lim=.95, blue=55, win=(.10, .92), mist=.008, sky=(1, 2, 0), keep=1),
    'bade@dusk': dict(ph='a_bade', c=(.0, .05, 1.0), hz=.33, real=1),
    'longtan': dict(ph='s_longtan', c=(.0, .02, 1.0), hz=.17, win=(.10, .50), mist=.03, sky=(2, 1, 0), keep=1, rf=.4, wp=[[(0, 0.147), (0.22, 0.240), (0.35, 0.413), (0.45, 0.533), (1, 0.880), (1, 0.933), (0.35, 0.747), (0, 0.533)]], water=[(0.36, 0.320), (0.56, 0.327), (1, 0.360), (1, 0.800), (0.92, 0.853), (0.47, 0.707), (0.45, 0.560), (0.33, 0.507)]),
    'longtan@dusk': dict(ph='s_longtan_d', c=(.0, .08, .97), hz=.56, real=1),
    'wulai': dict(ph='s_wulai', c=(.0, .155, 1.0), hz=.16, nosky=1, win=(.0, .62), mist=.02, sky=(0, 0, 0), wp=[[(0.14, 0.020), (0.55, 0.020), (1, 0.000), (1, 0.753), (0.76, 0.673), (0.6, 0.460), (0.14, 0.380)]], rf=.3, water=[(0, 0.540), (0.25, 0.553), (0.42, 0.620), (0.5, 0.780), (0.7, 0.900), (0.85, 1.000), (0.2, 1.000), (0.1, 0.860), (0, 0.833)]),
    'wulai@night': dict(ph='s_wulai_n', c=(.0, .06, 1.0), hz=.30, real=1, gain=1.25),
    'daxi': dict(ph='s_daxi', c=(.0, .0, 1.0), hz=.27, ridge=[(0, .295), (.06, .31), (.061, .295), (.2, .28), (.35, .275), (.45, .25), (.5, .24), (.57, .245), (.583, .16), (.60, .155), (.605, .17), (.66, .17), (.665, .155), (.68, .155), (.69, .23), (.75, .235), (.85, .245), (.95, .265), (1, .27)], wl=60, wp=[[(.10, .64), (.55, .50), (.78, .43), (.78, .47), (.55, .56), (.10, .74)], [(.60, .40), (.90, .40), (.90, .46), (.60, .46)]], win=(.38, .74), mist=.03, sky=(1, 0, 2), keep=1, rf=.3, water=[(0.3, 0.829), (0.55, 0.794), (1, 0.806), (1, 0.972), (0.8, 0.936), (0.55, 0.829), (0.34, 0.877)]),
    'zhongzheng': dict(ph='s_zhongzheng', c=(.10, .02, .66), hz=.92, lim=.97, br=140, win=(0, 0), mist=.008, sky=(1, 1, 2), keep=1),
})
# 宜蘭 12 鄉鎮市（版本 761）
AREA.update({
    'suao': dict(ph='yl_suao', c=(.30, .0, .60), hz=.37, win=(.33, .56), mist=.03, sky=(1, 1, 2), keep=1, rf=.25, water=[(.23, .42), (.40, .42), (.41, .54), (.635, .64), (.855, .66), (.855, .56), (1, .56), (1, 1), (0, 1), (0, .715), (.18, .715), (.19, .70), (.33, .65), (.31, .54), (.24, .50)]),
    'luodong': dict(ph='yl_luodong', c=(.14, .0, .72), hz=.43, win=(.44, .98), mist=.04, sky=(0, 1, 2), keep=1, ridge=[(0, .395), (.15, .39), (.3, .375), (.45, .385), (1, .395)]),
    'toucheng': dict(ph='yl_toucheng', c=(.18, .0, .644), hz=.33, win=(.33, .60), mist=.03, sky=(1, 0, 2), keep=1, ridge=[(0, 0.265), (.1, 0.255), (.2, 0.230), (.3, 0.215), (.42, 0.200), (.55, 0.202), (.62, 0.225), (.7, 0.252), (.8, 0.285), (.9, 0.320), (.96, 0.345), (1, 0.375)]),
    'jiaoxi': dict(ph='yl_jiaoxi', c=(.14, .0, .72), hz=.40, win=(.42, .60), mist=.04, sky=(1, 0, 2), keep=1, ridge=[(0, .35), (.05, .36), (.12, .385), (.2, .405), (.27, .42), (.47, .42), (.49, .405), (.51, .42), (1, .42)]),
    'dongshan': dict(ph='yl_dongshan', c=(.14, .0, .72), hz=.41, win=(.41, .56), mist=.04, sky=(0, 2, 1), keep=1, ridge=[(0, .395), (.5, .40), (1, .405)]),
    'zhuangwei': dict(ph='yl_zhuangwei', c=(.0, .0, 1.0), hz=.15, win=(.08, .90), mist=.02, sky=(0, 0, 0), nosky=1),
    'yuanshan': dict(ph='yl_yuanshan', c=(.0, .0, 1.0), hz=.25, win=(.12, .24), mist=.03, sky=(0, 1, 2), keep=1, ridge=[(0, .21), (.2, .21), (.27, .17), (.33, .10), (.40, .04), (.45, 0), (1, 0)], rf=.3, water=[(0, .32), (1, .31), (1, .40), (.35, .42), (0, .52)]),
    'wujie': dict(ph='yl_wujie', c=(.0, .10, 1.0), hz=.64, win=(.55, .68), mist=.03, sky=(1, 0, 2), keep=1),
    'sanxing': dict(ph='yl_sanxing', c=(.0, .0, 1.0), hz=.46, win=(.40, .46), mist=.04, sky=(0, 1, 2)),
    'ydatong': dict(ph='yl_datong', c=(.0, .0, 1.0), hz=.41, lim=.30, win=(0, 0), mist=.03, sky=(0, 2, 1)),
    'nanao': dict(ph='yl_nanao', c=(.0, .08, 1.0), hz=.56, win=(0, 0), mist=.03, sky=(1, 1, 2), keep=1),
    'yilan': dict(ph='yl_yilan', c=(.41, .17, .59), hz=.43, win=(0, 0), mist=.03, sky=(1, 2, 0), keep=1, rf=.4, water=[(0, .63), (.62, .60), (.66, .65), (.45, .72), (.30, .82), (.10, .98), (0, 1)]),
})
if f'{K}@{TOD}' in AREA and not (WET and TOD == 'dusk'): AREA[K] = dict(dict(win=(0, 0), mist=.01, sky=(0, 0, 0)), **AREA[f'{K}@{TOD}'])
SMALL = K not in ('xinzhuang', 'luzhou', 'bali', 'wugu', 'tamsui', 'linkou', 'shulin', 'taishan')   # 第二批起少放一點大小：1280×720
SKY = {   # 影片、開始秒、快慢、用影片的上面多少、橫的用多少、左右翻
    'day': [('12945953', 0, .88, .98, 1, 0), ('12945953', 0, .88, .98, .8, 1), ('5487609', 0, .5, .80, 1, 0), ('5200486', .5, 1, .62, 1, 1)],
    'dusk': [('6049394', 0, .7, .78, 1, 0), ('5963242', 25, 1, .74, 1, 1), ('8669846', 0, 1, .38, .62, 0)],
    'night': [('28405639', 19, .4, .29, .45, 0), ('6049394', 11, .5, .77, 1, 1), ('28405639', 19, .4, .29, .55, 1)], 'rain': [('5487609', 1, 1, .95, 1, 0)],
}
A = AREA[K]; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); bl = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
im = cv2.imread(PH + A['ph'] + '.jpg').astype(np.float32) * np.array(A.get('wb', (1, 1, 1)), np.float32); im = im if 'sat' not in A else (lambda l: l + (im - l) * A['sat'])((im @ np.array([.114, .587, .299], np.float32))[..., None]); h0, w0 = im.shape[:2]; x, y, w = A['c']; x0, y0, cw = int(x * w0), int(y * w0), int(w * w0); ch = int(cw * 9 / 16)
MX = 1.06; W2, H2 = int(W * MX), int(H * MX)   # 多留 6% 給鏡頭晃
im = im[y0:y0 + ch, x0:x0 + cw]; im = cv2.resize(im, (W2, H2), interpolation=cv2.INTER_AREA if cw > W2 else cv2.INTER_CUBIC); yy, xx = np.mgrid[0:H2, 0:W2].astype(np.float32); v = yy / H2; G_ = lambda s: s @ np.array([.114, .587, .299], np.float32)
# ── 天空遮罩：從上緣連過來、跟那一列的天空顏色差不多、比較平的地方；再照原圖的邊修細 ──
hz = A['hz']; g = G_(im); RG = np.interp(np.arange(W2) / W2, *zip(*A['ridge'])).astype(np.float32) * H2 if 'ridge' in A else None; grad = np.abs(bl(g, .8) - bl(g, 4)); sk = (v < hz * .25)
for it in range(6):
    m = np.repeat((sk.sum(1) > 40)[:, None], 1, 1); rows = np.where(m[:, 0])[0]; ref = np.zeros((H2, 3), np.float32)
    for r in rows: ref[r] = np.median(im[r][sk[r]], 0)
    for c in range(3): ref[:, c] = np.interp(np.arange(H2), rows, ref[rows, c])
    ref = cv2.GaussianBlur(ref, (1, 0), 0, sigmaY=9) if False else ref; loc = bl(im * sk[..., None], 25) / np.maximum(bl(sk.astype(np.float32), 25), .02)[..., None]; have = (bl(sk.astype(np.float32), 25) > .05)[..., None]
    d = np.abs(im - np.where(have, loc, ref[:, None])).max(2); ok = ((d < A.get('th', 34)) & (grad < 13) & (v < A.get('lim', hz + .03))).astype(np.uint8); ok = cv2.morphologyEx(ok, cv2.MORPH_CLOSE, np.ones((3, 3))); n, lab = cv2.connectedComponents(ok); keep = np.unique(lab[: max(3, int(H2 * .02))]); sk = np.isin(lab, keep[keep > 0])
sk = sk | ((cv2.dilate(sk.astype(np.uint8), np.ones((9, 9))) > 0) & (d < A.get('th', 34) * .55))   # 樓邊那一圈補回來
if RG is not None: sk = yy < RG
if 'blue' in A: sk = cv2.morphologyEx(((im[..., 0] - im[..., 2] > A['blue']) & (v < A.get('lim', hz))).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))) > 0   # 藍天前面有很多陽台、樹葉：直接看夠不夠藍
if 'br' in A: sk = (g > A['br']) & (v < A.get('lim', hz))   # 樹葉縫裡的天空：直接看夠不夠亮
if 'lim' in A: sk = sk & (v < A['lim'])   # 霧裡的遠樓跟天空一樣白：天空最低到這裡
for key, val in (('solid', False), ('clear', True)):   # 手動圈：這塊一定不是天空／一定是天空
    for P in A.get(key, []): m = np.zeros((H2, W2), np.uint8); cv2.fillPoly(m, [np.array([(a * W2, b * H2) for a, b in P], np.int32)], 1); sk = np.where(m > 0, val, sk)
hole = (~sk).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(hole); big = np.isin(lab, [k for k in range(1, n) if st[k, 1] + st[k, 3] > hz * H2]); sk = ~big   # 飛鳥、小雲這種小洞補起來
def guided(I, p, r, e):
    b = lambda q: cv2.blur(q, (r, r)); mi, mp = b(I), b(p); a = (b(I * p) - mi * mp) / (b(I * I) - mi * mi + e); return b(a) * I + b(mp - a * mi)
AL = np.clip(guided(g / 255, sk.astype(np.float32), 9, 1e-4) * 1.25 - .12, 0, 1); AL = AL if RG is None else np.clip((RG - yy) / 3 + .5, 0, 1); AL = np.where(cv2.erode(sk.astype(np.uint8), np.ones((9, 9))) > 0, 1, np.where(cv2.dilate(sk.astype(np.uint8), np.ones((9, 9))) > 0, AL, 0)).astype(np.float32)
# 地面靠天空那一圈把天空的亮邊洗掉：從裡面的顏色推出來
inn = (cv2.dilate((AL > .04).astype(np.uint8), np.ones((3, 3))) == 0).astype(np.float32); ex = bl(im * inn[..., None], 2.2) / np.maximum(bl(inn, 2.2), .01)[..., None]; hv = np.clip(bl(inn, 2.2) * 12, 0, 1)[..., None]; GR = np.where(inn[..., None] > 0, im, np.minimum(im, ex * hv + im * (1 - hv)))
# 照片自己的天空要飄：樓和山後面先補上天空的顏色，飄的時候才不會帶著樓影
SKYIM = None
if A.get('real') or A.get('keep') and TOD == 'day' and not WET:
    a = (AL > .97).astype(np.float32); a = cv2.erode(a, np.ones((5, 5))); SKYIM = im * a[..., None]; w_ = a.copy()
    for sg in (5, 16, 50, 160): f = cv2.resize(cv2.GaussianBlur(cv2.resize(np.dstack([im * a[..., None], a]), None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), sg / 4), (W2, H2)); c = np.clip(f[..., 3] * 6, 0, 1) * (1 - w_); SKYIM += f[..., :3] / np.maximum(f[..., 3], 1e-3)[..., None] * c[..., None]; w_ += c
    SKYIM += np.median(im[AL > .97], 0) * (1 - w_)[..., None] if (AL > .97).any() else 0
# ── 真的天空：讀一段縮時，頭尾疊接成 10 秒 ──
nm, at, sp, top, wd, flip = SKY['rain'][0] if WET else SKY[TOD][A['sky'][['day', 'dusk', 'night'].index(TOD)]]; SH = int((hz + .06) * H2)
def sky():
    q = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(at), '-t', str(11 * sp + .5), '-i', f'{SK}{nm}.mp4', '-vf', f'setpts=(PTS-STARTPTS)/{sp},fps=24,crop=iw*{wd}:ih*{top}:iw*(1-{wd})/2:0,scale={W2}:-2', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f'{SK}{nm}.mp4'], capture_output=True, text=True).stdout.strip().split(',')
    hh = int(int(r[1]) * top * W2 / int(r[0]) / wd / 2 + .5) * 2
    for c in range(hh - 8, hh + 9, 2):
        if len(q) % (c * W2 * 3) == 0: hh = c; break
    f = np.frombuffer(q, np.uint8).reshape(-1, hh, W2, 3); f = np.concatenate([f, np.repeat(f[-1:], max(0, 264 - len(f)), 0)])
    if hh > SH: f = f[:, hh - SH:]
    return f[:, :, ::-1] if flip else f
F = sky(); fh = F.shape[1]
def skyat(i):
    a = F[24 + i].astype(np.float32)
    if i >= N - 24: t = (i - N + 24) / 24; a = a * (1 - t) + F[i - N + 24].astype(np.float32) * t
    if fh < SH: a = cv2.resize(a, (W2, SH), interpolation=cv2.INTER_CUBIC)
    o = np.empty((H2, W2, 3), np.float32); o[:SH] = a[:SH]; o[SH:] = a[SH - 1]
    if WET: l = G_(o)[..., None]; b = {'day': 158, 'dusk': 104, 'night': 48}[TOD]; o = (b + (l - l.mean()) * {'day': .34, 'dusk': .28, 'night': .12}[TOD]) * np.array({'day': [1.03, 1, .97], 'dusk': [1.08, .98, .96], 'night': [1.35, 1, .92]}[TOD], np.float32)
    elif TOD == 'night': l = G_(o)[..., None]; o = (l + (o - l) * .8) * np.array([.78, .62, .60], np.float32) + np.array([14, 6, 6], np.float32)
    if TOD == 'night' and not WET: e = np.exp(-np.clip(hz - v, 0, None) / .17)[..., None]; o = o * 1.12 + e * np.array([34, 44, 62], np.float32)   # 城市的光把天邊映亮
    return o
# ── 調光 ──
HOR = np.percentile(skyat(0)[max(0, SH - 60):SH].reshape(-1, 3), 78, axis=0); HOR = np.minimum(HOR, 215) * (1 if TOD == 'day' else .94); near = np.clip((v - hz) / (1 - hz), 0, 1)
def grade(q):
    q = q * (A.get('gain', 1) if TOD == 'day' or not WET else 1); x = np.clip(q / 255, 0, 1); l = G_(x)[..., None]
    if TOD == 'day' and not WET: return np.clip(((x - .5) * 1.06 + .5) * np.array([.98, 1.0, 1.03], np.float32), 0, 1) * 255
    if TOD == 'day': x = l + (x - l) * .62; x = x ** 1.08 * .84 * np.array([1.03, 1, .97], np.float32); k = .42
    elif TOD == 'dusk' and not WET: x = l + (x - l) * .78; x = x ** 1.2 * np.array([.64, .68, .88], np.float32); k = .26
    elif TOD == 'dusk': x = l + (x - l) * .5; x = x ** 1.15 * .52 * np.array([1.1, 1, .95], np.float32); k = .36
    else: x = l + (x - l) * .45; x = x ** 1.05 / (1 + 1.3 * x) * .56 * np.array([1.40, 1.04, .94], np.float32); k = .17
    f = (k * np.exp(-near * 5))[..., None]; return (x * (1 - f) + HOR / 255 * f) * 255
GD = grade(GR) if not A.get('real') else (im * A.get('gain', 1) + np.clip(1 - bl(g, 2) / 70, 0, 1)[..., None] * np.array([34, 17, 12], np.float32)) * (1 if not WET else .92)
if (A.get('real') and WET) or A.get('nosky'): AL[:] = 0
if A.get('own'): HOR = np.median(grade(im)[(yy > RG - .05 * H2) & (yy < RG)], 0)   # 本來就霧茫茫的：天邊用照片自己的霧
TOPY = (AL > .5).sum(0).astype(np.float32); TOPY = cv2.blur(TOPY[None], (W2 // 6 * 2 + 1, 1))[0] if RG is None else cv2.blur(TOPY[None], (261, 1), borderType=cv2.BORDER_REPLICATE)[0]; MIST = (np.exp(-np.clip(TOPY - yy, 0, None) / (A['mist'] * H2)) * (1 if A.get('own') else .75 if TOD == 'day' else .45))[..., None] * (A['mist'] > .009)   # 天邊的霧，山跟天才接得起來
# ── 亮著的窗：真的窗戶位置（建築上小塊的暗處）挑一些點亮 ──
WIN = np.zeros((H2, W2, 3), np.float32)
if TOD != 'day':
    y1, y2 = A['win']; d = bl(g, 6) - bl(g, .7); hs = cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV); green = (hs[..., 0] > 30) & (hs[..., 0] < 92) & (hs[..., 1] > 40); green = bl(green.astype(np.float32), 5) > .34
    k = ((d > 7) & (bl(g, 6) > A.get('wl', 78)) & (AL < .02) & (v > y1) & (v < y2) & ~green & ((v < min(b for _, b in A['water']) - .012) if 'water' in A and 'rf' not in A else True)).astype(np.uint8)
    for key in ('wp', 'water'):   # wp＝只有這幾塊有燈；水面不點燈
        if key in A: m = np.zeros((H2, W2), np.uint8); [cv2.fillPoly(m, [np.array([(a * W2, b * H2) for a, b in P], np.int32)], 1) for P in (A['wp'] if key == 'wp' else [A['water']])]; k = k * (m if key == 'wp' else 1 - m)
    n, lab, st, ct = cv2.connectedComponentsWithStats(k, connectivity=4); R = np.random.RandomState(8); far = np.clip((ct[:, 1] / H2 - hz) / (1 - hz), 0, 1)
    ok = (st[:, 4] >= 2) & (st[:, 4] < 70) & (st[:, 2] < 14) & (st[:, 3] < 14); lit = ok & (R.rand(n) < (.24 if TOD == 'dusk' else .56)); lit[0] = False
    col = np.array([[100, 178, 255], [132, 200, 255], [185, 228, 255], [240, 240, 235], [85, 160, 255]], np.float32)[R.choice(5, n, p=[.34, .26, .2, .1, .1])] * (R.uniform(.35, 1.0, n) ** 1.4)[:, None] * (1 if TOD == 'night' else .9); col[~lit] = 0; WIN = col[lab]
    GLOW = (bl(WIN, 9) * 1.7 + bl(WIN, 38) * 2.4) * np.array([.62, .86, 1.12], np.float32) * (GR / 255 * .9 + .06) if TOD == 'night' else bl(WIN, 20) * (GR / 255) * .8; GLOW = GLOW * (1 - AL[..., None])
    ph = R.rand(n) * 2 * np.pi; tw = (R.rand(n) < .10) & lit; TWI = np.where(tw, 1, 0)[lab].astype(np.float32); PHA = ph[lab].astype(np.float32); WIN = bl(WIN, .55) * 1.15; WIN = WIN + bl(WIN, 3) * .55 + bl(WIN, 14) * (1.0 if TOD == 'night' else .4) + GLOW
# ── 河面 ──
WM = np.zeros((H2, W2), np.float32)
if 'water' in A:
    p = np.zeros((H2, W2), np.uint8); cv2.fillPoly(p, [np.array([(a * W2, b * H2) for a, b in A['water']], np.int32)], 255); wy = min(b for _, b in A['water']) * H2
    hs = cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV); gr = ((hs[..., 0] > 24) & (hs[..., 0] < 88) & (hs[..., 1] > 62)) | (bl(g, 1.5) < 62); gr = cv2.morphologyEx(gr.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))); gr = cv2.dilate(cv2.morphologyEx(gr, cv2.MORPH_CLOSE, np.ones((25, 25))), np.ones((5, 5))); gr = gr * ('rf' not in A); WM = bl((p > 0) * (1. - gr), 1.3).astype(np.float32); pw = np.clip((yy - wy) / (H2 - wy), .03, 1)
    Gn = lambda s, e: (lambda q: q / q.std())(bl(np.tile(np.random.RandomState(e).randn(256, 256).astype(np.float32), (3, 3)), s)[256:512, 256:512]); n1, n2 = Gn(2.2, 1), Gn(4.5, 2)
    def rip(t):
        a, b = xx / pw * .15, 110 / pw; c = lambda n, kx, ky, e: RM(n, np.mod(a * kx + e, 256).astype(np.float32), np.mod(b * ky, 256).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); return c(n1, .9, 2.6, 256 * t) * .55 + c(n2, .8, 3.2, -256 * t) * .5 + c(n1, 2.1, 5.0, -256 * t + 90) * .3
# ── 路上的車燈與路燈（roads＝一條一條的路）：路面照亮，燈順著路走 ──
def lights(t):
    L = np.zeros((H2, W2, 3), np.float32)
    for j, P in enumerate(A['roads']):
        P = np.array(P, np.float32) * [W2, H2]; sg = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; n = int(sg[-1] / 46); R = np.random.RandomState(j + 3); of = R.uniform(-.3, .3, n)
        for e in (-1, 1):
            for q in range(n):
                u = ((q + of[q]) / n + e * t * 2 / n * max(1, n // 9)) % 1 * sg[-1]; a, b = np.interp(u, sg, P[:, 0]), np.interp(u, sg, P[:, 1]); sc = .35 + 2.4 * max(0, b / H2 - hz) ; dx, dy = np.interp(u + 6, sg, P[:, 0]) - np.interp(u - 6, sg, P[:, 0]), np.interp(u + 6, sg, P[:, 1]) - np.interp(u - 6, sg, P[:, 1]); d = max(1, np.hypot(dx, dy)); o = e * (4.5 * sc + 1)
                f = min(1, u / 60, (sg[-1] - u) / 60); cv2.circle(L, (int((a - dy / d * o) * 16), int((b + dx / d * o) * 16)), int(max(.8, 1.7 * sc) * 16), tuple(float(c) * f for c in ((190, 225, 255) if e > 0 else (40, 50, 235))), -1, cv2.LINE_AA, 4)
    return L * 1.1 + bl(L, 3) * 1.2 + bl(L, 11) * 1.6
LAMP = 0
if 'roads' in A and TOD != 'day':
    p = np.zeros((H2, W2), np.float32)
    for P in A['roads']: cv2.polylines(p, [np.array([(a * W2, b * H2) for a, b in P], np.int32)], False, 1., 26, cv2.LINE_AA)
    LAMP = bl(p, 16)[..., None] * np.array([.55, .95, 1.35], np.float32) * (GR * (.62 if TOD == 'night' else .22))
if 'fall' in A: FM = np.zeros((H2, W2), np.uint8); cv2.fillPoly(FM, [np.array([(a * W2, b * H2) for a, b in A['fall']], np.int32)], 1); FM = (bl(FM * sm(120, 200, bl(g, 2)), 2))[..., None]; FN = (lambda q: q / q.std())(bl(np.tile(np.random.RandomState(3).randn(256, 256).astype(np.float32), (3, 3)), 2)[256:512, 256:512])
RAIN = None; BRI = sm(150, 235, bl(g, .8)) * .10 * (1 - AL) * sm(hz, hz + .03, v); BPH = (np.kron(np.random.RandomState(4).rand(H2 // 9 + 1, W2 // 9 + 1), np.ones((9, 9)))[:H2, :W2] * 6.283).astype(np.float32)
if WET: RAIN = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', SK + 'rain.mkv', '-f', 'rawvideo', '-pix_fmt', 'gray', '-vf', f'scale={W}:{H}', '-'], stdout=subprocess.PIPE)
dep = (.25 + .95 * near ** 1.1).astype(np.float32); ox, oy = (W2 - W) / 2, (H2 - H) / 2; Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
SWAY = float(os.environ.get('SWAY', '.5'))   # 版本 767：鏡頭晃動減半（原本是 1）
def frame(i):
    t = i / N; S = skyat(i); S = S * (1 - MIST) + HOR * MIST; q = GD
    if (A.get('real') or A.get('keep') and TOD == 'day') and not WET:   # 照片自己的天空：雲慢慢飄
        S = 0
        for e in (0, .5): p = (t + e) % 1; S = S + RM(SKYIM, xx - 46 * (p - .5), yy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT) * (1 - abs(2 * p - 1))
        if A.get('real'): S = S * A.get('gain', 1) + np.clip(1 - G_(S) / 70, 0, 1)[..., None] * np.array([34, 17, 12], np.float32)
    if A.get('real') and TOD != 'day': q = q * (1 + BRI * np.sin(2 * np.pi * t * 3 + BPH))[..., None]   # 燈一點一點閃
    if A.get('real') and 'flow' in A:   # 真的夜景：車流的光順著路走
        f = np.array(A['flow'], np.float32) * [W2, H2]; e = (f[1] - f[0]) / np.hypot(*(f[1] - f[0])); u = ((xx - f[0][0]) * e[0] + (yy - f[0][1]) * e[1]) / np.hypot(*(f[1] - f[0])); side = (xx - f[0][0]) * -e[1] + (yy - f[0][1]) * e[0]; k = (1 / (1.12 - np.clip(u, 0, 1))); m = sm(120, 215, bl(g, 1.2)) * sm(.95, .55, u); w_ = np.sin(2 * np.pi * (k * 3 - np.where(side < 0, -1, 1) * t * 6)) * .6 + np.sin(2 * np.pi * (k * 7 - np.where(side < 0, -1, 1) * t * 10 + .3)) * .4; q = q * (1 + (bl(m, 1) * .10 * w_)[..., None])
    if 'fall' in A: q = q * (1 + FM * (RM(FN, np.mod(xx * .5, 256), np.mod(yy * .35 - 256 * t, 256), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP) * .07)[..., None])   # 水從堰上流下來
    if 'roads' in A and TOD != 'day': q = q + LAMP + lights(t) * (1 if TOD == 'night' else .7)
    if TOD != 'day': q = q + WIN * (1 - TWI * (.35 + .35 * np.sin(2 * np.pi * t * 3 + PHA)))[..., None]
    if 'water' in A:
        r = rip(t) * np.clip((pw - .03) / .12, 0, 1); my = np.clip(2 * wy - yy + r * 15 * pw, 0, H2 - 1); a = AL[..., None]; comp = q * (1 - a) + S * a; rf = RM(bl(comp, 2.2), xx + r * 10 * pw, my.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        sh = RM(q, xx + r * 3.4 * pw, yy + r * 1.6 * pw, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); k = A.get('rf', 1) * {'day': .30, 'dusk': .62, 'night': .70}[TOD]; wt = (sh * (1 - k) + rf * k * (.92 if TOD != 'night' else .85)) * (1 + .10 * r)[..., None]; q = q * (1 - WM[..., None]) + wt * WM[..., None]
    q = q * (1 - AL[..., None]) + S * AL[..., None]; s, c = np.sin(2 * np.pi * t), (1 - np.cos(2 * np.pi * t)) / 2   # 鏡頭：左右飄一點、往前推一點，近的動得多
    z = 1 - .022 * SWAY * c; ux, uy = (X - W / 2) * z + W / 2 + ox, (Y - H * hz) * z + H * hz + oy; dp = RM(dep, ux, uy, cv2.INTER_LINEAR); o = RM(q, ux + 13 * SWAY * s * dp, uy - 5 * SWAY * c * dp, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if WET:
        b = RAIN.stdout.read(W * H); m = np.frombuffer(b, np.uint8).reshape(H, W, 1).astype(np.float32) * {'day': .55, 'dusk': .42, 'night': .34}[TOD] if len(b) == W * H else 0; hc = np.array({'day': [176, 170, 162], 'dusk': [118, 108, 102], 'night': [48, 38, 34]}[TOD], np.float32); o = bl(o, .6); o = o * .87 + hc * .13; o = 255 - (255 - o) * (255 - m) / 255
    return np.clip(o + (o - bl(o, 1.2)) * .22, 0, 255).astype(np.uint8)
if len(sys.argv) > 5: cv2.imwrite(sys.argv[5], frame(60)); cv2.imwrite(sys.argv[5] + '.m.png', (AL * 255).astype(np.uint8)) if os.environ.get('MASK') else None; sys.exit()
e = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-an', *(['-vf', 'scale=1280:-2:flags=lanczos'] if SMALL else []), '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '29' if SMALL else '28', '-maxrate', '760k' if SMALL else '1150k', '-bufsize', '1520k' if SMALL else '2300k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
for i in range(N): e.stdin.write(frame(i).tobytes())
e.stdin.close(); e.wait(); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', OUT, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', OUT[:-4] + '.webp'])
