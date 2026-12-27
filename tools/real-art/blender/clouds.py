"""
雲：真的有體積的雲（光線往雲裡走、算太陽穿過多少），給 scene.py 當天空用。
python clouds.py 輸出.npy 時段 太陽高度(度) 太陽方位(度) 種子 → (高, 寬, 4)，已乘上不透明度；左右各 80 度、上下 0～62 度。
"""
import os, sys, time, math, numpy as np
from numba import njit, prange
AZR, ELR = math.radians(80), math.radians(62)


@njit(cache=True)
def h3(x, y, z, s):
    n = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; n = ((n ^ (n >> 16)) * 2246822519) & 0xffffffff
    return ((n ^ (n >> 13)) & 0xffffff) / 16777215.0


@njit(cache=True)
def vnoise(x, y, z, per, s):
    xi, yi, zi = math.floor(x), math.floor(y), math.floor(z); f, g, h = x - xi, y - yi, z - zi
    f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10); h = h * h * h * (h * (h * 6 - 15) + 10); r = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2): r += h3(int(xi + a) % per, int(yi + b) % per, int(zi + c) % per, s) * (f if a else 1 - f) * (g if b else 1 - g) * (h if c else 1 - h)
    return r


@njit(cache=True)
def worley(x, y, z, per, s):
    xi, yi, zi = math.floor(x), math.floor(y), math.floor(z); m = 9.0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                i, j, k = int(xi + a), int(yi + b), int(zi + c); u, v, w = i % per, j % per, k % per
                d = (i + h3(u, v, w, s) - x) ** 2 + (j + h3(u, v, w, s + 1) - y) ** 2 + (k + h3(u, v, w, s + 2) - z) ** 2
                if d < m: m = d
    return max(0.0, 1 - math.sqrt(m))


@njit(parallel=True, cache=True)
def volume(n, seed):
    a = np.zeros((n, n, n), np.float32); b = np.zeros((n, n, n), np.float32)
    for i in prange(n):
        for j in range(n):
            for k in range(n):
                x, y, z = i / n, j / n, k / n; p = 0.0; am = .5; f = 4
                for o in range(5): p += am * vnoise(x * f, y * f, z * f, f, seed + o); am *= .5; f *= 2
                w = .625 * worley(x * 4, y * 4, z * 4, 4, seed + 20) + .25 * worley(x * 8, y * 8, z * 8, 8, seed + 23) + .125 * worley(x * 16, y * 16, z * 16, 16, seed + 26)
                p = p * 1.03; a[i, j, k] = min(1, max(0, (p - (w - 1) * .55) / (1 + .55) * 1.35 - .12))
                b[i, j, k] = .55 * worley(x * 6, y * 6, z * 6, 6, seed + 30) + .3 * worley(x * 12, y * 12, z * 12, 12, seed + 33) + .15 * worley(x * 24, y * 24, z * 24, 24, seed + 36)
    return a, b


@njit(cache=True)
def tri(t, x, y, z):
    n = t.shape[0]; x = (x % 1.0) * n; y = (y % 1.0) * n; z = (z % 1.0) * n; i, j, k = int(x), int(y), int(z); f, g, h = x - i, y - j, z - k; i %= n; j %= n; k %= n; I, J, K = (i + 1) % n, (j + 1) % n, (k + 1) % n
    return ((t[i, j, k] * (1 - f) + t[I, j, k] * f) * (1 - g) + (t[i, J, k] * (1 - f) + t[I, J, k] * f) * g) * (1 - h) + ((t[i, j, K] * (1 - f) + t[I, j, K] * f) * (1 - g) + (t[i, J, K] * (1 - f) + t[I, J, K] * f) * g) * h


@njit(cache=True)
def dens(A, B, x, y, z, P, fine):
    z0, z1, cov, scl, str_ = P[0], P[1], P[2], P[3], P[4]; h = (z - z0) / (z1 - z0)
    if h <= 0 or h >= 1: return 0.0
    big = tri(A, x / (scl * 5.3) + .37, y / (scl * 5.3 * str_) + .11, .5)
    c = cov + (big - .5) * 1.1; g = min(1, h * 9) * min(1, (1 - h) * 2.2) if P[5] < .5 else min(1, h * 4) * min(1, (1 - h) * 4)
    d = tri(A, x / scl, y / (scl * str_), z / scl); d = d * g - (1 - c)
    if d <= 0: return 0.0
    if fine:
        e = tri(B, x / (scl * .21), y / (scl * .21 * (1 + (str_ - 1) * .5)), z / (scl * .21)); d -= (1 - e) * .34 * (1 - min(1, d * 2.0)) * (.55 + .45 * h)
        if d <= 0: return 0.0
        e = tri(B, x / (scl * .052), y / (scl * .052), z / (scl * .052)); d -= (1 - e) * .11 * (1 - min(1, d * 3))
    return max(0.0, d) * P[6]


@njit(cache=True)
def hg(c, g): return (1 - g * g) / (4 * math.pi * (1 + g * g - 2 * g * c) ** 1.5)


@njit(parallel=True, cache=True)
def march(A, B, W, H, S, L, SC, AT, AB, HZ):
    out = np.zeros((H, W, 4), np.float32)
    for py in prange(H):
        el = (py + .5) / H * ELR
        for px in range(W):
            az = ((px + .5) / W * 2 - 1) * AZR; dx, dy, dz = math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el); mu = dx * S[0] + dy * S[1] + dz * S[2]
            ph = .72 * hg(mu, .62) + .28 * hg(mu, -.18); ph2 = .7 * hg(mu, .3) + .3 * hg(mu, -.1); T = 1.0; r = g = b = 0.0
            for q in range(L.shape[0]):   # 由低到高一層一層走
                P = L[q]; R = 6.371e6; f = lambda z: math.sqrt((R * dz) ** 2 + 2 * R * z + z * z) - R * dz
                t0, t1 = f(P[0]), f(P[1])
                if t0 > 75000: continue
                t1 = min(t1, t0 + 30000); n = 84; st = (t1 - t0) / n; t = t0 + st * (h3(px, py, q, 5)); hzf = 1 - math.exp(-(t0 / HZ[3]) ** 1.4)
                sr = sg = sb = 0.0; T0 = T
                for i in range(n):
                    if T < .012: break
                    x, y = dx * t, dy * t; z = math.sqrt(R * R + t * t + 2 * R * t * dz) - R; d = dens(A, B, x + P[7], y, z, P, True)
                    if d > 0:
                        od = 0.0; ls = (P[1] - P[0]) * .055; lt = 0.0
                        for k in range(6): lt += ls; od += dens(A, B, x + P[7] + S[0] * lt, y + S[1] * lt, z + S[2] * lt, P, k < 2) * ls; ls *= 1.75
                        hh = (z - P[0]) / (P[1] - P[0]); lum = ph * math.exp(-od) + .55 * ph2 * math.exp(-od * .28) + .24 * ph2 * math.exp(-od * .07); pw = 1 - .55 * math.exp(-d * 220)
                        a = 1 - math.exp(-d * st); w = T * a
                        sr += w * (lum * SC[0] * pw + AT[0] * hh + AB[0] * (1 - hh)); sg += w * (lum * SC[1] * pw + AT[1] * hh + AB[1] * (1 - hh)); sb += w * (lum * SC[2] * pw + AT[2] * hh + AB[2] * (1 - hh)); T *= 1 - a
                    t += st
                al = T0 - T; k = 1 - hzf * .82   # 遠的雲融進地平線的霧
                r += sr * k; g += sg * k; b += sb * k; T = T0 - al * k
            out[py, px] = (r, g, b, 1 - T)
    return out


def make(tod, el, az, seed, W=3200, H=1240):
    A, B = volume(128, 100 + seed); a, e = math.radians(az), math.radians(max(el, 1.2)); S = np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
    o = seed * 7919.0   # 每層：底、頂、多寡、大小、拉長、片狀、濃度、位移
    if tod == 'day': L = [(1300, 2900, .40, 4600, 1, 0, .013, o), (7600, 8300, .42, 9000, 2.6, 1, .0011, o * 2)]; c = ((62, 59, 54), (2.4, 2.9, 3.7), (1.5, 1.8, 2.25), (0, 0, 0, 60000))
    elif tod == 'dusk': L = [(1500, 2500, .43, 5600, 1.5, 0, .007, o), (3900, 4600, .44, 5200, 1.6, 1, .0034, o * 3), (7800, 8500, .42, 10000, 3, 1, .0010, o * 2)]; c = ((60, 30, 13), (.40, .50, .92), (.36, .30, .52), (0, 0, 0, 62000))
    else: L = [(1500, 2600, .43, 5600, 1.3, 0, .008, o), (7600, 8300, .42, 9000, 2.6, 1, .0010, o * 2)]; c = ((5.0, 3.9, 2.7), (.045, .060, .15), (.045, .046, .125), (0, 0, 0, 60000))
    wx = os.environ.get('WX', '')   # 頁首的天氣：多雲（雲多、壓低）、下雨（整片雨層雲）
    if wx: L = [(1100, 2700, .60, 5200, 1.2, 0, .012, o), (3900, 4700, .62, 6200, 1.6, 1, .004, o * 3)] if wx == 'cloud' else [(700, 2600, .80, 6400, 1.3, 0, .010, o), (3600, 4700, .85, 9000, 1.6, 1, .006, o * 3)]; f = (.75, .9) if wx == 'cloud' else (.20, .62); c = (tuple(v * f[0] for v in c[0]), *[tuple((v * .5 + sum(q) / 3 * .5) * f[1] for v in q) for q in c[1:3]], c[3])
    return march(A, B, W, H, S, np.array(L, np.float64), *[np.array(v, np.float64) for v in c])


if __name__ == '__main__':
    t = time.time(); r = make(sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5]), *(map(int, sys.argv[6:8]) if len(sys.argv) > 6 else ())); np.save(sys.argv[1], r.astype(np.float16)); print('CLOUD', sys.argv[2:6], round(time.time() - t, 1), float(r[..., :3].max()), flush=True)
