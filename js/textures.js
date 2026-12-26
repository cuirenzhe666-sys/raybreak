/* Raybreak · 程序化写实材质（噪声高度图 + 法线光照，全部在启动时生成） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});

  /* ---------------- 噪声工具 ---------------- */
  function ihash(x, y, seed) {
    var n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((seed | 0) + 101, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n = n ^ (n >>> 16);
    return (n >>> 0) / 4294967296;
  }
  /* 可平铺的 value noise：per 为格子数，自动取模 */
  function vnoise(x, y, per, seed) {
    var ix = Math.floor(x), iy = Math.floor(y);
    var fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var x0 = ((ix % per) + per) % per, x1 = (x0 + 1) % per;
    var y0 = ((iy % per) + per) % per, y1 = (y0 + 1) % per;
    var a = ihash(x0, y0, seed), b = ihash(x1, y0, seed), c = ihash(x0, y1, seed), d = ihash(x1, y1, seed);
    var top = a + (b - a) * ux, bot = c + (d - c) * ux;
    return top + (bot - top) * uy;
  }
  /* 分形噪声：u,v ∈ [0,1)，per 为基础周期（整数）→ 可无缝平铺 */
  function fbm(u, v, per, seed, oct, gain) {
    gain = gain === undefined ? 0.5 : gain;
    var sum = 0, amp = 1, norm = 0, p = per, f = per;
    for (var o = 0; o < oct; o++) {
      sum += amp * vnoise(u * f, v * f, p, seed + o * 31);
      norm += amp; amp *= gain; f *= 2; p *= 2;
    }
    return sum / norm;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* ---------------- 高度图 → 法线光照 → RGBA 纹理 ---------------- */
  function texRelief(S, fn, opt) {
    opt = opt || {};
    var N = S * S;
    var H = new Float32Array(N), R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), SP = new Float32Array(N), SH = new Float32Array(N), AL = new Float32Array(N);
    var out = { r: 0, g: 0, b: 0, h: 0, s: 0, sh: 24, a: 1 };
    var x, y;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      out.r = 128; out.g = 128; out.b = 128; out.h = 0; out.s = 0; out.sh = 24; out.a = 1;
      fn(x / S, y / S, x, y, out);
      var i = y * S + x;
      H[i] = out.h; R[i] = out.r; G[i] = out.g; B[i] = out.b; SP[i] = out.s; SH[i] = out.sh; AL[i] = out.a;
    }
    var strength = opt.strength === undefined ? 6 : opt.strength;
    var lx = opt.lx === undefined ? -0.42 : opt.lx, ly = opt.ly === undefined ? -0.62 : opt.ly, lz = opt.lz === undefined ? 0.66 : opt.lz;
    // 归一化光线方向
    var ll = Math.sqrt(lx * lx + ly * ly + lz * lz); lx /= ll; ly /= ll; lz /= ll;
    // 半程向量（视线 0,0,1）
    var hx = lx, hy = ly, hz = lz + 1; var hl = Math.sqrt(hx * hx + hy * hy + hz * hz); hx /= hl; hy /= hl; hz /= hl;
    var ambient = opt.ambient === undefined ? 0.42 : opt.ambient;
    var diffuse = opt.diffuse === undefined ? 0.78 : opt.diffuse;
    var buf = new Uint32Array(N);
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      var i2 = y * S + x;
      var xm = x === 0 ? S - 1 : x - 1, xp = x === S - 1 ? 0 : x + 1;
      var ym = y === 0 ? S - 1 : y - 1, yp = y === S - 1 ? 0 : y + 1;
      var dx = (H[y * S + xp] - H[y * S + xm]) * strength;
      var dy = (H[yp * S + x] - H[ym * S + x]) * strength;
      var nx = -dx, ny = -dy, nz = 1;
      var nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= nl; ny *= nl; nz *= nl;
      var ndl = nx * lx + ny * ly + nz * lz; if (ndl < 0) ndl = 0;
      var light = ambient + diffuse * ndl;
      var spec = 0;
      if (SP[i2] > 0) {
        var ndh = nx * hx + ny * hy + nz * hz; if (ndh < 0) ndh = 0;
        spec = Math.pow(ndh, SH[i2]) * SP[i2];
      }
      var r = R[i2] * light + spec * 255, g = G[i2] * light + spec * 250, b = B[i2] * light + spec * 240;
      var a = clamp(AL[i2], 0, 1);
      buf[i2] = ((((a * 255) | 0) << 24) | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0;
    }
    return { w: S, h: S, d: buf };
  }

  /* ================================ 墙面 256x256 ================================ */

  /* 砖墙：老红砖 + 灰浆 + 污渍 */
  function texBrick() {
    return texRelief(256, function (u, v, x, y, o) {
      var row = (y / 32) | 0;
      var ox = (x + ((row & 1) ? 32 : 0)) & 255;
      var bx = (ox / 64) | 0, lx = ox & 63, ly = y & 31;
      var ed = Math.min(lx, 63 - lx, ly, 31 - ly);          // 到砖边的距离
      var n1 = fbm(u, v, 16, 7, 4);                          // 表面粗糙
      var n2 = fbm(u, v, 4, 11, 3);                          // 大块色差
      var n3 = fbm(u, v, 48, 13, 2);                         // 细颗粒
      var brick = smooth((ed - 2.2) / 2.6);                  // 0=灰浆 1=砖面
      var bh = ihash(bx, row, 5);
      var pit = fbm(u, v, 64, 17, 2);
      // 高度：灰浆低、砖面圆角凸起 + 粗糙
      o.h = brick * (0.62 + (n1 - 0.5) * 0.32 + (n3 - 0.5) * 0.10) - (pit > 0.62 ? (pit - 0.62) * 2.2 * brick : 0);
      // 颜色
      var tone = 0.86 + bh * 0.3 + (n2 - 0.5) * 0.35;
      var br = 118 * tone, bg = 66 * tone, bb = 52 * tone;
      // 砖面内部颗粒与色带
      br += (n3 - 0.5) * 26; bg += (n3 - 0.5) * 16; bb += (n3 - 0.5) * 12;
      var mr = 88 + (n3 - 0.5) * 22, mg = 82 + (n3 - 0.5) * 20, mb = 76 + (n3 - 0.5) * 18;
      var r = mr + (br - mr) * brick, g = mg + (bg - mg) * brick, b = mb + (bb - mb) * brick;
      // 底边积灰
      var grime = (v > 0.7 ? (v - 0.7) / 0.3 : 0) * 0.35 + (n2 > 0.58 ? (n2 - 0.58) * 0.9 : 0);
      grime = clamp(grime, 0, 0.55);
      r *= (1 - grime); g *= (1 - grime); b *= (1 - grime);
      o.r = r; o.g = g; o.b = b; o.s = brick * 0.10 * (0.4 + n2); o.sh = 10;
    }, { strength: 7.5, ambient: 0.46, diffuse: 0.8 });
  }

  /* 大石块：灰白石灰岩 + 裂纹 + 污渍 */
  function texStone(seed, mossy) {
    return texRelief(256, function (u, v, x, y, o) {
      var row = (y / 64) | 0;
      var ox = (x + ((row & 1) ? 64 : 0)) & 255;
      var bx = (ox / 128) | 0, lx = ox & 127, ly = y & 63;
      var ed = Math.min(lx, 127 - lx, ly, 63 - ly);
      var block = smooth((ed - 3) / 4.5);
      var n1 = fbm(u, v, 8, seed, 5);
      var n2 = fbm(u, v, 3, seed + 5, 3);
      var n3 = fbm(u, v, 40, seed + 9, 3);
      var bh = ihash(bx, row, seed + 2);
      // 裂纹：脊状噪声
      var cr = Math.abs(fbm(u, v, 6, seed + 21, 4) - 0.5);
      var crack = smooth(1 - cr / 0.028) * block;
      // 麻点
      var pit = fbm(u, v, 56, seed + 31, 2);
      var pitM = pit > 0.66 ? (pit - 0.66) * 3 : 0;
      o.h = block * (0.6 + (n1 - 0.5) * 0.42 + (n3 - 0.5) * 0.12) - crack * 0.22 - pitM * 0.25 * block;
      var tone = 0.84 + bh * 0.26 + (n2 - 0.5) * 0.3 + (n1 - 0.5) * 0.35;
      var r = 126 * tone, g = 118 * tone, b = 108 * tone;
      r += (n3 - 0.5) * 18; g += (n3 - 0.5) * 17; b += (n3 - 0.5) * 15;
      // 灰缝
      var mr = 52 + (n3 - 0.5) * 16, mg = 48 + (n3 - 0.5) * 14, mb = 50 + (n3 - 0.5) * 14;
      r = mr + (r - mr) * block; g = mg + (g - mg) * block; b = mb + (b - mb) * block;
      // 裂纹变暗
      r *= (1 - crack * 0.75); g *= (1 - crack * 0.75); b *= (1 - crack * 0.75);
      // 水渍 / 污迹
      var stain = clamp((fbm(u, v, 5, seed + 41, 3) - 0.5) * 1.6, 0, 0.6) + clamp((v - 0.72) * 1.8, 0, 0.35) * (0.5 + n2);
      stain = clamp(stain, 0, 0.6);
      r *= 1 - stain * 0.85; g *= 1 - stain * 0.82; b *= 1 - stain * 0.72;
      // 苔藓
      if (mossy) {
        var mn = fbm(u, v, 7, seed + 51, 5);
        var mv = mn + (v > 0.6 ? (v - 0.6) * 0.35 : 0) + (1 - smooth((ed - 4) / 26)) * 0.22;
        var moss = smooth((mv - 0.56) / 0.12);
        if (moss > 0) {
          var fine = fbm(u, v, 60, seed + 61, 2);
          var mr2 = 56 + fine * 34, mg2 = 86 + fine * 40, mb2 = 40 + fine * 22;
          r = r + (mr2 - r) * moss; g = g + (mg2 - g) * moss; b = b + (mb2 - b) * moss;
          o.h += moss * (0.12 + (fine - 0.5) * 0.2);
          o.s = moss * 0.02;
        }
      }
      if (o.s === undefined) o.s = 0;
      o.r = r; o.g = g; o.b = b;
      if (!mossy) { o.s = block * (0.06 + (n2 - 0.5) * 0.1); o.sh = 12; }
    }, { strength: 7, ambient: 0.44, diffuse: 0.82 });
  }

  /* 石柱：圆柱浮雕 + 凹槽 + 柱头柱础 */
  function texPillar() {
    return texRelief(256, function (u, v, x, y, o) {
      var cx = (x - 127.5) / 127.5;
      var cyl = Math.sqrt(Math.max(0, 1 - cx * cx * 0.94));
      var flute = 0.5 - 0.5 * Math.cos(u * Math.PI * 2 * 6);       // 6 条凹槽
      var n1 = fbm(u, v, 16, 301, 4);
      var n2 = fbm(u, v, 5, 303, 4);
      var n3 = fbm(u, v, 48, 305, 2);
      var cap = y < 26 ? 1 : 0, base = y > 228 ? 1 : 0;
      var band = smooth((y - 22) / 6) * (1 - smooth((y - 26) / 4));
      var h = cyl * 0.8 - flute * 0.10 * (cap || base ? 0 : 1) + (n1 - 0.5) * 0.16 + (n3 - 0.5) * 0.05;
      if (cap) h = 0.88 - (y < 6 ? (6 - y) * 0.04 : 0) + (n1 - 0.5) * 0.1;
      if (base) h = 0.9 - (y > 250 ? (y - 250) * 0.035 : 0) + (n1 - 0.5) * 0.1;
      // 大理石纹
      var vein = Math.abs(fbm(u * 1.0 + n2 * 0.08, v * 2.0, 6, 307, 4) - 0.5);
      var veinM = smooth(1 - vein / 0.05) * 0.5;
      var tone = 0.82 + (n2 - 0.5) * 0.26 + (n1 - 0.5) * 0.22 + (cap || base ? 0.1 : 0);
      var r = 142 * tone + veinM * 26, g = 130 * tone + veinM * 26, b = 114 * tone + veinM * 24;
      // 凹槽里更暗
      r *= 1 - flute * 0.22 * (cap || base ? 0 : 1); g *= 1 - flute * 0.22 * (cap || base ? 0 : 1); b *= 1 - flute * 0.22 * (cap || base ? 0 : 1);
      // 接缝阴影线
      var seam = (y > 22 && y < 27) || (y > 226 && y < 231) ? 0.55 : 0;
      r *= 1 - seam; g *= 1 - seam; b *= 1 - seam;
      // 底部污渍
      var grime = clamp((v - 0.75) * 1.6, 0, 0.35) + clamp((n2 - 0.58) * 1.2, 0, 0.25);
      r *= 1 - grime * 0.6; g *= 1 - grime * 0.6; b *= 1 - grime * 0.55;
      o.r = r; o.g = g; o.b = b; o.h = h; o.s = 0.16 + (n2 - 0.5) * 0.1; o.sh = 22;
    }, { strength: 5.5, ambient: 0.46, diffuse: 0.8 });
  }

  /* 木门：橡木板 + 铁箍 + 铜环 */
  function texDoor(locked) {
    return texRelief(256, function (u, v, x, y, o) {
      if (!locked) {
        var px = x & 63, plank = (x >> 6);
        var seam = Math.min(px, 63 - px);
        var plankM = smooth((seam - 1.2) / 2.4);
        var grain = fbm(u * 1.0, v * 0.5, 40, 401 + plank, 4);        // 纵向木纹
        var grain2 = fbm(u, v * 0.25, 12, 403, 3);
        var n2 = fbm(u, v, 8, 405, 3);
        // 铁箍
        var bandY = -1;
        if (y >= 44 && y <= 78) bandY = y - 61;
        if (y >= 180 && y <= 214) bandY = y - 197;
        var inBand = bandY >= 0 ? 1 : 0;
        // 铆钉（圆顶）
        var rivet = 0, rivDx = ((x + 8) % 32) - 16, rivDy = bandY;
        if (inBand) {
          var rd = Math.sqrt(rivDx * rivDx + rivDy * rivDy);
          if (rd < 7) rivet = Math.sqrt(Math.max(0, 1 - (rd / 7) * (rd / 7)));
        }
        // 铜环
        var rdx = x - 128, rdy = y - 128, rr = Math.sqrt(rdx * rdx + rdy * rdy);
        var ringT = Math.abs(rr - 34);
        var ring = smooth((8 - ringT) / 2.5);
        var plate = rr < 15 ? Math.sqrt(Math.max(0, 1 - (rr / 15) * (rr / 15))) : 0;
        var h = plankM * (0.55 + (grain - 0.5) * 0.16 + (grain2 - 0.5) * 0.1);
        if (inBand) h = 0.66 + rivet * 0.22 + (n2 - 0.5) * 0.05;
        if (ring > 0) h = Math.max(h, 0.62 + ring * 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow(ringT / 8, 2))) + 0.12);
        if (plate > 0) h = Math.max(h, 0.6 + plate * 0.14);
        // 颜色
        var wr = 118, wg = 74, wb = 42;
        var wt = 0.78 + (grain - 0.5) * 0.62 + (grain2 - 0.5) * 0.42;
        var r = wr * wt, g = wg * wt, b = wb * wt;
        // 门板缝阴影
        var shade = 0.35 + 0.65 * plankM;
        r *= shade; g *= shade; b *= shade;
        // 铁箍
        if (inBand) {
          var mt = 0.72 + (fbm(u * 2, v * 2, 20, 407, 2) - 0.5) * 0.3 + rivet * 0.35;
          r = 96 * mt; g = 102 * mt; b = 114 * mt;
        }
        if (ring > 0) { var rg = 0.8 + ring * 0.25; r = 196 * rg; g = 152 * rg; b = 72 * rg; }
        if (plate > 0) { r = 60 + plate * 30; g = 64 + plate * 30; b = 72 + plate * 32; }
        // 边框
        var edge = Math.min(x, 255 - x, y, 255 - y);
        if (edge < 8) { var em = 0.5 + edge / 16; r *= em; g *= em; b *= em; }
        // 污渍
        var grime = clamp((v - 0.78) * 1.8, 0, 0.4);
        r *= 1 - grime; g *= 1 - grime; b *= 1 - grime;
        o.r = r; o.g = g; o.b = b; o.h = h;
        o.s = inBand ? 0.5 + rivet * 0.5 : (ring > 0 || plate > 0 ? 0.75 : 0.1 + plankM * 0.06);
        o.sh = inBand ? 26 : (ring > 0 ? 30 : 10);
      } else {
        // 铁门：深色钢 + 拉丝 + 铆钉 + 金锁
        var brushed = fbm(u * 1.0, v * 14, 24, 501, 3);
        var n2b = fbm(u, v, 6, 503, 4);
        var plate2 = Math.min(x, 255 - x, y, 255 - y);
        var frame = plate2 < 14 ? 1 : 0;
        // 斜向加强筋
        var diag = Math.abs(((x - y + 512) & 255) - 128);
        var rib = diag < 12 ? Math.sqrt(Math.max(0, 1 - (diag / 12) * (diag / 12))) : 0;
        // 铆钉
        var gxm = ((x + 16) % 48) - 24, gym = ((y + 16) % 48) - 24, rdd = Math.sqrt(gxm * gxm + gym * gym);
        var riv = rdd < 8 ? Math.sqrt(Math.max(0, 1 - (rdd / 8) * (rdd / 8))) : 0;
        // 锁徽
        var lx2 = x - 128, ly2 = y - 126, lr = Math.sqrt(lx2 * lx2 + ly2 * ly2);
        var ringL = Math.abs(lr - 46) < 7 ? Math.sqrt(Math.max(0, 1 - Math.pow((lr - 46) / 7, 2))) : 0;
        var disc = lr < 32 ? Math.sqrt(Math.max(0, 1 - (lr / 32) * (lr / 32))) : 0;
        var kh = (Math.abs(lx2) < 9 && ly2 > -4 && ly2 < 30) || (lx2 * lx2 + (ly2 + 8) * (ly2 + 8) < 100) ? 1 : 0;
        var h2 = 0.5 + (brushed - 0.5) * 0.06 + riv * 0.24 + rib * 0.18 + ringL * 0.3 + disc * 0.14;
        if (frame) h2 = 0.42 + (n2b - 0.5) * 0.08;
        var st = 0.78 + (n2b - 0.5) * 0.25 + (brushed - 0.5) * 0.2;
        var r2 = 76 * st, g2 = 82 * st, b2 = 96 * st;
        if (riv > 0) { r2 = 76 * st + riv * 62; g2 = 82 * st + riv * 64; b2 = 96 * st + riv * 70; }
        if (rib > 0) { r2 += rib * 22; g2 += rib * 24; b2 += rib * 28; }
        if (frame) { r2 *= 0.55; g2 *= 0.55; b2 *= 0.6; }
        // 锁徽发光金色
        var emis = clamp(ringL * 1.2 + disc * 0.65, 0, 1);
        if (emis > 0) {
          var gr = 236, gg = 178, gb = 72;
          r2 = r2 * (1 - emis) + gr * emis; g2 = g2 * (1 - emis) + gg * emis; b2 = b2 * (1 - emis) + gb * emis;
        }
        if (kh) { r2 = 255; g2 = 222; b2 = 118; }
        // 锁徽光晕
        var halo = clamp(1 - Math.abs(lr - 62) / 34, 0, 1) * 0.35;
        r2 += 70 * halo; g2 += 44 * halo; b2 += 8 * halo;
        o.r = r2; o.g = g2; o.b = b2; o.h = h2; o.s = frame ? 0.1 : 0.45 + riv * 0.4 + ringL * 0.6; o.sh = 28;
      }
    }, { strength: 6.5, ambient: 0.46, diffuse: 0.8 });
  }

  /* 传送门：石框 + 能量漩涡（自发光，不做法线光照） */
  function texExit() {
    var S = 256, N = S * S, buf = new Uint32Array(N);
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var u = x / S, v = y / S;
      var dx = x - 127.5, dy = y - 127.5, rr = Math.sqrt(dx * dx + dy * dy) / 128;
      var a = Math.atan2(dy, dx);
      var r, g, b;
      if (rr > 0.86) {
        // 石框（噪声粗糙）
        var n = fbm(u, v, 10, 601, 4);
        var t = 0.55 + (n - 0.5) * 0.6;
        var hi = smooth((0.93 - rr) / 0.06);
        r = 74 * t + hi * 40; g = 72 * t + hi * 40; b = 86 * t + hi * 46;
        // 符文点环
        var ra = ((a + Math.PI) / (Math.PI * 2) * 24) % 1;
        var rd = Math.abs(ra - 0.5);
        if (rd < 0.16 && Math.abs(rr - 0.93) < 0.025) { r = 140; g = 250; b = 232; }
        if (rr > 0.985) { r *= 0.6; g *= 0.6; b *= 0.65; }
      } else {
        // 漩涡能量：极坐标噪声
        var sx = dx / 128, sy = dy / 128;
        var sw = Math.atan2(sy, sx) / (Math.PI * 2) + 0.5;
        var sr = rr / 0.86;
        var n1 = fbm(sw * 2 + sr * 0.8, sr * 1.4, 6, 611, 4);
        var n2 = fbm(sw * 4 - sr * 1.2, sr * 2.0, 10, 613, 3);
        var e = clamp(1 - sr, 0, 1);
        var inten = clamp((n1 - 0.36) * 2.2 + e * e * 0.85, 0, 1.4);
        // 色带：深蓝 → 青 → 白
        var c0r = 8, c0g = 22, c0b = 52;
        var c1r = 26, c1g = 160, c1b = 190;
        var c2r = 190, c2g = 255, c2b = 240;
        var t1 = clamp(inten, 0, 1), t2 = clamp((inten - 0.55) / 0.6, 0, 1);
        r = c0r + (c1r - c0r) * t1; g = c0g + (c1g - c0g) * t1; b = c0b + (c1b - c0b) * t1;
        r = r + (c2r - r) * t2; g = g + (c2g - g) * t2; b = b + (c2b - b) * t2;
        // 电弧丝
        var arc = Math.abs(n2 - 0.5);
        if (arc < 0.03) { r = 220; g = 255; b = 250; }
        // 边缘收暗
        r *= 0.55 + 0.45 * e; g *= 0.55 + 0.45 * e; b *= 0.6 + 0.4 * e;
      }
      buf[y * S + x] = (0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0;
    }
    return { w: S, h: S, d: buf };
  }

  /* ================================ 地面 / 天花板 256x256 ================================ */

  function texFloor(seed, base) {
    return texRelief(256, function (u, v, x, y, o) {
      var row = (y / 64) | 0;
      var ox = (x + ((row & 1) ? 64 : 0)) & 255;
      var bx = (ox / 128) | 0, lx = ox & 127, ly = y & 63;
      var ed = Math.min(lx, 127 - lx, ly, 63 - ly);
      var slab = smooth((ed - 2.5) / 5);
      var n1 = fbm(u, v, 10, seed, 5);
      var n2 = fbm(u, v, 4, seed + 7, 3);
      var n3 = fbm(u, v, 48, seed + 11, 2);
      var bh = ihash(bx, row, seed + 3);
      var cr = Math.abs(fbm(u, v, 7, seed + 19, 3) - 0.5);
      var crack = smooth(1 - cr / 0.025) * slab;
      o.h = slab * (0.6 + (n1 - 0.5) * 0.34 + (n3 - 0.5) * 0.1) - crack * 0.18;
      var tone = 0.82 + bh * 0.24 + (n2 - 0.5) * 0.3 + (n1 - 0.5) * 0.3;
      var r = base * tone * 1.04, g = base * tone * 0.98, b = base * tone * 1.08;
      r += (n3 - 0.5) * 14; g += (n3 - 0.5) * 13; b += (n3 - 0.5) * 14;
      // 缝
      var mr = base * 0.36, mg = base * 0.34, mb = base * 0.4;
      r = mr + (r - mr) * slab; g = mg + (g - mg) * slab; b = mb + (b - mb) * slab;
      r *= 1 - crack * 0.7; g *= 1 - crack * 0.7; b *= 1 - crack * 0.7;
      var stain = clamp((fbm(u, v, 3, seed + 29, 3) - 0.5) * 1.4, 0, 0.45);
      r *= 1 - stain * 0.7; g *= 1 - stain * 0.7; b *= 1 - stain * 0.62;
      o.r = r; o.g = g; o.b = b; o.s = slab * 0.12 + (n2 - 0.5) * 0.1; o.sh = 16;
    }, { strength: 6.5, ambient: 0.46, diffuse: 0.8 });
  }

  function texCeil() {
    return texRelief(256, function (u, v, x, y, o) {
      // 大块石板 + 横梁
      var row = (y / 128) | 0, col = (x / 128) | 0;
      var lx = x & 127, ly = y & 127;
      var ed = Math.min(lx, 127 - lx, ly, 127 - ly);
      var slab = smooth((ed - 5) / 7);
      var beam = (Math.abs(ly - 64) < 10 && slab > 0.2) ? 1 : 0;
      var n1 = fbm(u, v, 8, 701, 4), n2 = fbm(u, v, 3, 703, 3), n3 = fbm(u, v, 40, 705, 2);
      o.h = slab * (0.5 + (n1 - 0.5) * 0.3) + beam * 0.25;
      var tone = 0.8 + (n2 - 0.5) * 0.3 + (n1 - 0.5) * 0.3;
      var r = 44 * tone + (n3 - 0.5) * 8, g = 42 * tone + (n3 - 0.5) * 8, b = 56 * tone + (n3 - 0.5) * 10;
      if (beam) { r *= 0.72; g *= 0.72; b *= 0.78; }
      var mr = 16, mg = 15, mb = 22;
      r = mr + (r - mr) * slab; g = mg + (g - mg) * slab; b = mb + (b - mb) * slab;
      o.r = r; o.g = g; o.b = b; o.s = 0; o.sh = 16;
    }, { strength: 6, ambient: 0.5, diffuse: 0.75 });
  }

  /* ================================ 写实精灵（用 canvas 绘制后转像素数组） ================================ */
  function texFrom(w, h, draw) {
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d');
    draw(ctx, w, h);
    var img = ctx.getImageData(0, 0, w, h);
    return { w: w, h: h, d: new Uint32Array(img.data.buffer) };
  }
  function L(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  function Rg(ctx, x0, y0, r0, x1, y1, r1, stops) {
    var g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  function glowSpot(ctx, x, y, r, c0, c1) {
    ctx.fillStyle = Rg(ctx, x, y, 0, x, y, r, [[0, c0], [0.5, c1], [1, 'rgba(0,0,0,0)']]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  /* 在路径内叠加一层细颗粒（给精灵加材质感） */
  function grainOverlay(ctx, x, y, w, h, seed, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var R = mulberry(seed);
    for (var i = 0; i < 260; i++) {
      var px = x + R() * w, py = y + R() * h, r = 0.6 + R() * 1.8;
      ctx.fillStyle = R() > 0.5 ? 'rgba(255,240,225,0.5)' : 'rgba(0,0,0,0.6)';
      ctx.beginPath(); ctx.arc(px, py, r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---- 写实精灵：改良版（在 textures-real.js 中实现并覆盖） ---- */
  RB.Textures = {
    build: function () {
      return { walls: [texBrick(), texStone(100, false), texStone(200, true), texPillar(), texDoor(false), texDoor(true), texExit()], floor: texFloor(61, 74), floorDark: texFloor(63, 48), ceil: texCeil(), sprites: (RB.Sprites ? RB.Sprites.build() : {}) };
    },
    texFrom: texFrom, texRelief: texRelief, fbm: fbm, ihash: ihash, vnoise: vnoise,
    L: L, Rg: Rg, glowSpot: glowSpot, grainOverlay: grainOverlay, mulberry: mulberry
  };
})();
