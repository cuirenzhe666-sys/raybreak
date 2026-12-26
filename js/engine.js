/* Raybreak · 光线投射渲染引擎 v3（DDA 墙面 + 地板/天花板投射 + 精灵 Z 缓冲 + 双线性采样 + mip 链 + 点光源 + 距离雾/枪口光） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});

  var K_DARK = 0.024;    // 距离衰减系数
  var K_FLASH = 0.2;     // 枪口闪光衰减系数
  var FOG_R = 9, FOG_G = 8, FOG_B = 14;

  /* 生成 2x 盒式滤波 mip 链（预乘 alpha，缓存到 tex._mips） */
  function buildMips(tex) {
    if (tex._mips) return tex._mips;
    var mips = [tex], cur = tex, level = 0;
    while (level < 4 && cur.w >= 32 && cur.h >= 32) {
      var nw = cur.w >> 1, nh = cur.h >> 1;
      var sd = cur.d, sw = cur.w, sh = cur.h;
      var nd = new Uint32Array(nw * nh);
      for (var y = 0; y < nh; y++) {
        var r0 = (y * 2) * sw, r1 = r0 + sw;
        for (var x = 0; x < nw; x++) {
          var i0 = r0 + x * 2, i1 = i0 + 1, i2 = r1 + x * 2, i3 = i2 + 1;
          var c0 = sd[i0], c1 = sd[i1], c2 = sd[i2], c3 = sd[i3];
          var a0 = c0 >>> 24, a1 = c1 >>> 24, a2 = c2 >>> 24, a3 = c3 >>> 24;
          var as = a0 + a1 + a2 + a3;
          if (as === 0) { nd[y * nw + x] = 0; continue; }
          var rr = ((c0 & 255) * a0 + (c1 & 255) * a1 + (c2 & 255) * a2 + (c3 & 255) * a3) / as | 0;
          var gg = (((c0 >> 8) & 255) * a0 + ((c1 >> 8) & 255) * a1 + ((c2 >> 8) & 255) * a2 + ((c3 >> 8) & 255) * a3) / as | 0;
          var bb = (((c0 >> 16) & 255) * a0 + ((c1 >> 16) & 255) * a1 + ((c2 >> 16) & 255) * a2 + ((c3 >> 16) & 255) * a3) / as | 0;
          nd[y * nw + x] = ((((as >> 2) | 0) << 24) | (bb << 16) | (gg << 8) | rr) >>> 0;
        }
      }
      cur = { w: nw, h: nh, d: nd };
      mips.push(cur); level++;
    }
    tex._mips = mips;
    return mips;
  }

  function Renderer(w, h, opt) {
    opt = opt || {};
    this.w = w; this.h = h;
    this.bilinear = opt.bilinear !== false;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(w, h);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.z = new Float32Array(w);
    this.meshZ = new Float32Array(w * h);
    this.horizon = h >> 1;
  }

  Renderer.prototype.render = function (v) {
    var W = this.w, H = this.h, buf = this.buf, z = this.z;
    var bil = this.bilinear;
    var px = v.px, py = v.py, dirX = v.dirX, dirY = v.dirY, planeX = v.planeX, planeY = v.planeY;
    var cells = v.cells, stride = v.stride, walls = v.wallTex;
    var ambient = v.ambient === undefined ? 1 : v.ambient;
    var flash = v.flash || 0;
    var time = v.time || 0;
    var halfH = (H >> 1) + (v.pitch | 0);
    var fogR = v.fogR === undefined ? FOG_R : v.fogR, fogG = v.fogG === undefined ? FOG_G : v.fogG, fogB = v.fogB === undefined ? FOG_B : v.fogB;
    var fog32 = (0xff000000 | (fogB << 16) | (fogG << 8) | fogR) >>> 0;
    buf.fill(fog32);

    /* 点光源（火把等）拆成并列数组 */
    var lights = v.lights || [], nL = lights.length;
    var lX = [], lY = [], lZ = [], lR = [], lG = [], lB = [], lK = [];
    for (var li = 0; li < nL; li++) {
      var lo = lights[li];
      lX.push(lo.x); lY.push(lo.y); lZ.push(lo.z === undefined ? 0.6 : lo.z); lR.push(lo.r * lo.i); lG.push(lo.g * lo.i); lB.push(lo.b * lo.i); lK.push(lo.k || 0.35);
    }

    /* ---------------- 地板 & 天花板 ---------------- */
    var fMips = buildMips(v.floorTex), cMips = buildMips(v.ceilTex);
    var posZ = 0.5 * H;
    var rdx0 = dirX - planeX, rdy0 = dirY - planeY;
    var rdx1 = dirX + planeX, rdy1 = dirY + planeY;
    var spanX = (rdx1 - rdx0) / W, spanY = (rdy1 - rdy0) / W;
    var invW = 1 / W;
    var planeLen = Math.sqrt(planeX * planeX + planeY * planeY);

    for (var y = halfH + 1; y < H; y++) {
      var p = y - halfH;
      var rowDist = posZ / p;
      if (rowDist > 40) rowDist = 40;
      var stepX = rowDist * spanX, stepY = rowDist * spanY;
      var fxA = px + rowDist * rdx0, fyA = py + rowDist * rdy0;
      var fxB = fxA + stepX * (W - 1), fyB = fyA + stepY * (W - 1);
      var darkL = ambient / (1 + rowDist * rowDist * K_DARK);
      var fl = flash / (1 + rowDist * rowDist * K_FLASH);
      var lFloor = darkL + fl; if (lFloor > 1.3) lFloor = 1.3;
      var lCeil = darkL * 0.72 + fl * 0.8; if (lCeil > 1.2) lCeil = 1.2;
      var fFloor = lFloor < 1 ? 1 - lFloor : 0;
      var fCeil = lCeil < 1 ? 1 - lCeil : 0;
      var frF = fogR * fFloor, fgF = fogG * fFloor, fbF = fogB * fFloor;
      var frC = fogR * fCeil, fgC = fogG * fCeil, fbC = fogB * fCeil;
      var rowF = y * W, rowC = (H - 1 - y) * W;
      var lF = lFloor * 0.95, lC = lCeil;

      /* mip 选择（按行足迹：每像素跨过的世界距离 × 贴图宽度） */
      var foot = Math.sqrt(stepX * stepX + stepY * stepY) * 256;
      var mlvl = foot > 7.2 ? 3 : (foot > 3.6 ? 2 : (foot > 1.8 ? 1 : 0));
      var fT = fMips[mlvl] || fMips[fMips.length - 1];
      var cT = cMips[mlvl] || cMips[cMips.length - 1];
      var fD = fT.d, cD = cT.d, fS = fT.w, fM = fS - 1, fShift = 8 - mlvl;

      var ar0 = 0, ag0 = 0, ab0 = 0, ar1 = 0, ag1 = 0, ab1 = 0;
      if (nL) {
        for (var j = 0; j < nL; j++) {
          var dxa = fxA - lX[j], dya = fyA - lY[j];
          var a0 = 1 / (1 + (dxa * dxa + dya * dya) * lK[j]);
          if (a0 > 0.003) { ar0 += a0 * lR[j]; ag0 += a0 * lG[j]; ab0 += a0 * lB[j]; }
          var dxb = fxB - lX[j], dyb = fyB - lY[j];
          var a1 = 1 / (1 + (dxb * dxb + dyb * dyb) * lK[j]);
          if (a1 > 0.003) { ar1 += a1 * lR[j]; ag1 += a1 * lG[j]; ab1 += a1 * lB[j]; }
        }
      }
      var dar = (ar1 - ar0) * invW, dag = (ag1 - ag0) * invW, dab = (ab1 - ab0) * invW;
      var ar = ar0, ag = ag0, ab = ab0;
      var fx = fxA, fy = fyA;

      for (var x = 0; x < W; x++) {
        var txf = fx - Math.floor(fx), tyf = fy - Math.floor(fy);
        var ccx = txf * fS - 0.5, ccy = tyf * fS - 0.5;
        var ix = Math.floor(ccx), iy = Math.floor(ccy);
        var rr, gg, bb, r2, g2, b2;
        if (bil) {
          var wx = ((ccx - ix) * 256) | 0, wy = ((ccy - iy) * 256) | 0;
          var x0 = ix & fM, x1 = (ix + 1) & fM, y0 = iy & fM, y1 = (iy + 1) & fM;
          var i00 = y0 * fS + x0, i10 = y0 * fS + x1, i01 = y1 * fS + x0, i11 = y1 * fS + x1;
          var w00 = (256 - wx) * (256 - wy), w10 = wx * (256 - wy), w01 = (256 - wx) * wy, w11 = wx * wy;
          var c00 = fD[i00], c10 = fD[i10], c01 = fD[i01], c11 = fD[i11];
          rr = ((c00 & 255) * w00 + (c10 & 255) * w10 + (c01 & 255) * w01 + (c11 & 255) * w11) >> 16;
          gg = (((c00 >> 8) & 255) * w00 + ((c10 >> 8) & 255) * w10 + ((c01 >> 8) & 255) * w01 + ((c11 >> 8) & 255) * w11) >> 16;
          bb = (((c00 >> 16) & 255) * w00 + ((c10 >> 16) & 255) * w10 + ((c01 >> 16) & 255) * w01 + ((c11 >> 16) & 255) * w11) >> 16;
          var d00 = cD[i00], d10 = cD[i10], d01 = cD[i01], d11 = cD[i11];
          r2 = ((d00 & 255) * w00 + (d10 & 255) * w10 + (d01 & 255) * w01 + (d11 & 255) * w11) >> 16;
          g2 = (((d00 >> 8) & 255) * w00 + ((d10 >> 8) & 255) * w10 + ((d01 >> 8) & 255) * w01 + ((d11 >> 8) & 255) * w11) >> 16;
          b2 = (((d00 >> 16) & 255) * w00 + ((d10 >> 16) & 255) * w10 + ((d01 >> 16) & 255) * w01 + ((d11 >> 16) & 255) * w11) >> 16;
        } else {
          var tix = (txf * fS) | 0; if (tix > fM) tix = fM;
          var tiy = (tyf * fS) | 0; if (tiy > fM) tiy = fM;
          var ci = (tiy * fS) | 0; ci += tix;
          var c = fD[ci], cd = cD[ci];
          rr = c & 255; gg = (c >> 8) & 255; bb = (c >> 16) & 255;
          r2 = cd & 255; g2 = (cd >> 8) & 255; b2 = (cd >> 16) & 255;
        }
        var oR = (rr * (lF + ar) + frF) | 0; if (oR > 255) oR = 255;
        var oG = (gg * (lF + ag) + fgF) | 0; if (oG > 255) oG = 255;
        var oB = (bb * (lF + ab) + fbF) | 0; if (oB > 255) oB = 255;
        buf[rowF + x] = (0xff000000 | (oB << 16) | (oG << 8) | oR) >>> 0;
        var pR = (r2 * (lC + ar) + frC) | 0; if (pR > 255) pR = 255;
        var pG = (g2 * (lC + ag) + fgC) | 0; if (pG > 255) pG = 255;
        var pB = (b2 * (lC + ab) + fbC) | 0; if (pB > 255) pB = 255;
        buf[rowC + x] = (0xff000000 | (pB << 16) | (pG << 8) | pR) >>> 0;
        fx += stepX; fy += stepY;
        ar += dar; ag += dag; ab += dab;
      }
    }

    /* ---------------- 墙面（DDA 光线投射） ---------------- */
    var mapX0 = px | 0, mapY0 = py | 0;
    var pulse = 0.92 + 0.08 * Math.sin(time * 5.5);
    var wMips = [];
    var footK = 2 * planeLen / W;
    for (var sx = 0; sx < W; sx++) {
      var cameraX = 2 * sx / W - 1;
      var rayDirX = dirX + planeX * cameraX;
      var rayDirY = dirY + planeY * cameraX;
      var mapX = mapX0, mapY = mapY0;
      var deltaX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      var deltaY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
      var stX, sdX, stY, sdY;
      if (rayDirX < 0) { stX = -1; sdX = (px - mapX) * deltaX; }
      else { stX = 1; sdX = (mapX + 1 - px) * deltaX; }
      if (rayDirY < 0) { stY = -1; sdY = (py - mapY) * deltaY; }
      else { stY = 1; sdY = (mapY + 1 - py) * deltaY; }
      var side = 0, cell = 0, guard = 0;
      while (guard++ < 96) {
        if (sdX < sdY) { sdX += deltaX; mapX += stX; side = 0; }
        else { sdY += deltaY; mapY += stY; side = 1; }
        cell = cells[mapY * stride + mapX];
        if (cell > 0) break;
      }
      var perp = side === 0 ? sdX - deltaX : sdY - deltaY;
      if (perp < 0.02) perp = 0.02;
      z[sx] = perp;

      var lineH = (H / perp) | 0;
      var dStart = halfH - (lineH >> 1); if (dStart < 0) dStart = 0;
      var dEnd = halfH + (lineH >> 1); if (dEnd > H - 1) dEnd = H - 1;
      if (dEnd < dStart) continue;

      var tex = walls[cell - 1] || walls[0];
      var mips = wMips[cell - 1] || (wMips[cell - 1] = buildMips(tex));
      var footV = tex.h / lineH, footH = tex.w * perp * footK;
      var footW = footV > footH ? footV : footH;
      var wlvl = footW > 7.2 ? 3 : (footW > 3.6 ? 2 : (footW > 1.8 ? 1 : 0));
      if (wlvl >= mips.length) wlvl = mips.length - 1;
      var texM = mips[wlvl];
      var td = texM.d, tw = texM.w, th = texM.h;

      var wallX;
      if (side === 0) wallX = py + perp * rayDirY; else wallX = px + perp * rayDirX;
      wallX -= Math.floor(wallX);
      var texXf = wallX * tw - 0.5;
      if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) texXf = tw - wallX * tw - 0.5;
      if (texXf < 0) texXf = 0; else if (texXf > tw - 1) texXf = tw - 1;

      var stepT = th / lineH;
      var texPos = (dStart - halfH + lineH * 0.5) * stepT;

      /* 墙面光照 */
      var wl = ambient / (1 + perp * perp * K_DARK) + flash / (1 + perp * perp * K_FLASH);
      if (side === 1) wl *= 0.72;
      var wrMul = wl, wgMul = wl, wbMul = wl;
      if (nL) {
        var hx = px + perp * rayDirX, hy = py + perp * rayDirY;
        var lr = 0, lg = 0, lb = 0;
        for (var j2 = 0; j2 < nL; j2++) {
          var ddx = hx - lX[j2], ddy = hy - lY[j2];
          var att = 1 / (1 + (ddx * ddx + ddy * ddy) * lK[j2]);
          if (att > 0.003) { lr += att * lR[j2]; lg += att * lG[j2]; lb += att * lB[j2]; }
        }
        if (side === 1) { lr *= 0.72; lg *= 0.72; lb *= 0.72; }
        wrMul += lr; wgMul += lg; wbMul += lb;
      }
      var emissive = cell === 7;
      if (emissive) { wrMul = pulse; wgMul = pulse; wbMul = pulse; }
      var maxM = wrMul; if (wgMul > maxM) maxM = wgMul; if (wbMul > maxM) maxM = wbMul;
      if (maxM > 1.6) { var sc = 1.6 / maxM; wrMul *= sc; wgMul *= sc; wbMul *= sc; }
      var wff = wl < 1 ? 1 - wl : 0;
      var wfr = fogR * wff, wfg = fogG * wff, wfb = fogB * wff;
      if (emissive) { wff = 0; wfr = 0; wfg = 0; wfb = 0; }

      if (bil) {
        var ix0 = Math.floor(texXf), twx = texXf - ix0;
        var wxw = (twx * 256) | 0;
        var tx0 = ix0 < 0 ? 0 : (ix0 >= tw ? tw - 1 : ix0);
        var tx1 = (ix0 + 1) < 0 ? 0 : (ix0 + 1 >= tw ? tw - 1 : ix0 + 1);
        var wL0 = (256 - wxw) * 256, wR0 = wxw * 256;
        for (var wy2 = dStart; wy2 <= dEnd; wy2++) {
          var yyf = texPos - 0.5; texPos += stepT;
          var iyf = Math.floor(yyf);
          var iy0 = iyf < 0 ? 0 : (iyf >= th ? th - 1 : iyf);
          var iy1 = (iyf + 1) < 0 ? 0 : (iyf + 1 >= th ? th - 1 : iyf + 1);
          var wyw = ((yyf - iyf) * 256) | 0;
          var k0 = 256 - wyw, k1 = wyw;
          var oA = iy0 * tw, oB = iy1 * tw;
          var cA = td[oA + tx0], cB = td[oA + tx1], cC = td[oB + tx0], cDd = td[oB + tx1];
          var rT = ((cA & 255) * wL0 + (cB & 255) * wR0) >> 8;
          var rB = ((cC & 255) * wL0 + (cDd & 255) * wR0) >> 8;
          var wr = (rT * k0 + rB * k1) >> 16;
          var gT = (((cA >> 8) & 255) * wL0 + ((cB >> 8) & 255) * wR0) >> 8;
          var gB = (((cC >> 8) & 255) * wL0 + ((cDd >> 8) & 255) * wR0) >> 8;
          var wg = (gT * k0 + gB * k1) >> 16;
          var bT = (((cA >> 16) & 255) * wL0 + ((cB >> 16) & 255) * wR0) >> 8;
          var bB = (((cC >> 16) & 255) * wL0 + ((cDd >> 16) & 255) * wR0) >> 8;
          var wb = (bT * k0 + bB * k1) >> 16;
          var rr2 = (wr * wrMul + wfr) | 0; if (rr2 > 255) rr2 = 255;
          var gg2 = (wg * wgMul + wfg) | 0; if (gg2 > 255) gg2 = 255;
          var bb2 = (wb * wbMul + wfb) | 0; if (bb2 > 255) bb2 = 255;
          buf[wy2 * W + sx] = (0xff000000 | (bb2 << 16) | (gg2 << 8) | rr2) >>> 0;
        }
      } else {
        var txi = texXf | 0; if (txi < 0) txi = 0; else if (txi >= tw) txi = tw - 1;
        for (var wy3 = dStart; wy3 <= dEnd; wy3++) {
          var tyi = texPos | 0; if (tyi < 0) tyi = 0; else if (tyi >= th) tyi = th - 1;
          texPos += stepT;
          var cw = td[tyi * tw + txi];
          var r4 = ((cw & 255) * wrMul + wfr) | 0; if (r4 > 255) r4 = 255;
          var g4 = (((cw >> 8) & 255) * wgMul + wfg) | 0; if (g4 > 255) g4 = 255;
          var b4 = (((cw >> 16) & 255) * wbMul + wfb) | 0; if (b4 > 255) b4 = 255;
          buf[wy3 * W + sx] = (0xff000000 | (b4 << 16) | (g4 << 8) | r4) >>> 0;
        }
      }
    }

    /* ---------------- 三维网格（道具 / 敌人 / 投射物） ---------------- */
    if (v.meshes && v.meshes.length) {
      this.drawMeshes(v, halfH, px, py, dirX, dirY, planeX, planeY, ambient, flash, time, lX, lY, lZ, lR, lG, lB, lK, nL, fogR, fogG, fogB);
    }

    /* ---------------- 精灵（公告板 + Z 缓冲遮挡） ---------------- */
    var sprites = v.sprites;
    if (sprites && sprites.length) {
      var invDet = 1 / (planeX * dirY - dirX * planeY);
      var hs = [];
      for (var i = 0; i < sprites.length; i++) {
        var s = sprites[i];
        var relX = s.x - px, relY = s.y - py;
        var tY = invDet * (-planeY * relX + planeX * relY);
        if (tY <= 0.15) continue;
        hs.push({ s: s, tX: invDet * (dirY * relX - dirX * relY), tY: tY });
      }
      hs.sort(function (a, b) { return b.tY - a.tY; });
      var meshZ = this.meshZ;

      for (var k = 0; k < hs.length; k++) {
        var h = hs[k], sp = h.s, tX = h.tX, tY2 = h.tY;
        var texS = sp.tex, sMips = buildMips(texS);
        var scale = sp.scale === undefined ? 1 : sp.scale;
        var hPix = (H / tY2) * scale;
        var wPix = hPix * (texS.w / texS.h);
        var floorY = halfH + (0.5 * H) / tY2;
        var bottom = floorY - ((sp.lift || 0) - (sp.drop || 0)) * (H / tY2);
        var top = bottom - hPix;
        var scrX = (W / 2) * (1 + tX / tY2);
        var x0 = Math.floor(scrX - wPix / 2), x1 = Math.ceil(scrX + wPix / 2);
        if (x1 < 0 || x0 >= W) continue;
        var y0 = Math.floor(top), y1 = Math.ceil(bottom);
        var sy0 = y0 < 0 ? 0 : y0, sy1 = y1 > H ? H : y1;
        if (sy1 <= sy0) continue;

        /* 精灵 mip：按缩放比 */
        var sFoot = texS.w / wPix;
        var sLvl = sFoot > 7.2 ? 3 : (sFoot > 3.6 ? 2 : (sFoot > 1.8 ? 1 : 0));
        if (sLvl >= sMips.length) sLvl = sMips.length - 1;
        var texM2 = sMips[sLvl], sd = texM2.d, sw = texM2.w, sh = texM2.h;

        /* 精灵光照 */
        var sl = ambient / (1 + tY2 * tY2 * K_DARK) + flash / (1 + tY2 * tY2 * K_FLASH);
        var srMul = sl, sgMul = sl, sbMul = sl;
        if (nL) {
          var slr = 0, slg = 0, slb = 0;
          for (var j3 = 0; j3 < nL; j3++) {
            var sdx = sp.x - lX[j3], sdy = sp.y - lY[j3];
            var satt = 1 / (1 + (sdx * sdx + sdy * sdy) * lK[j3]);
            if (satt > 0.003) { slr += satt * lR[j3]; slg += satt * lG[j3]; slb += satt * lB[j3]; }
          }
          srMul += slr; sgMul += slg; sbMul += slb;
        }
        if (sp.glow !== undefined && sp.glow !== 1) { srMul *= sp.glow; sgMul *= sp.glow; sbMul *= sp.glow; }
        if (sp.flicker) {
          var fk = 1 + 0.18 * Math.sin(time * 17 + sp.x * 7.3 + sp.y * 3.1) + 0.08 * Math.sin(time * 29 + sp.x * 2.1 + sp.y);
          srMul *= fk; sgMul *= fk; sbMul *= fk;
        }
        if (sp.tint) { srMul *= sp.tint[0]; sgMul *= sp.tint[1]; sbMul *= sp.tint[2]; }
        var maxS = srMul; if (sgMul > maxS) maxS = sgMul; if (sbMul > maxS) maxS = sbMul;
        if (maxS > 1.6) { var sc2 = 1.6 / maxS; srMul *= sc2; sgMul *= sc2; sbMul *= sc2; }
        var sff = sl < 1 ? 1 - sl : 0;
        if (sp.fog !== false && sp.glow !== undefined && sp.glow > 1) sff *= 0.5;
        var sfr = fogR * sff, sfg = fogG * sff, sfb = fogB * sff;

        var invWs = sw / wPix, invHs = sh / hPix;
        var cx0 = x0 < 0 ? 0 : x0, cx1 = x1 > W ? W : x1;
        for (var sxp = cx0; sxp < cx1; sxp++) {
          if (tY2 >= z[sxp]) continue;
          var txfS = (sxp - x0 + 0.5) * invWs - 0.5;
          var txS0, txS1, wxs = 0;
          var xi = Math.floor(txfS);
          txS0 = xi < 0 ? 0 : (xi >= sw ? sw - 1 : xi);
          txS1 = (xi + 1) < 0 ? 0 : (xi + 1 >= sw ? sw - 1 : xi + 1);
          wxs = ((txfS - xi) * 256) | 0;
          for (var syp = sy0; syp < sy1; syp++) {
            var di = syp * W + sxp;
            if (meshZ[di] * tY2 > 1) continue;
            var tyfS = (syp - top + 0.5) * invHs - 0.5;
            var yi = Math.floor(tyfS);
            var tyS0 = yi < 0 ? 0 : (yi >= sh ? sh - 1 : yi);
            var tyS1 = (yi + 1) < 0 ? 0 : (yi + 1 >= sh ? sh - 1 : yi + 1);
            var wys = ((tyfS - yi) * 256) | 0;
            var o0 = tyS0 * sw, o1 = tyS1 * sw;
            var p00 = sd[o0 + txS0], p10 = sd[o0 + txS1], p01 = sd[o1 + txS0], p11 = sd[o1 + txS1];
            var a00 = p00 >>> 24, a10 = p10 >>> 24, a01 = p01 >>> 24, a11 = p11 >>> 24;
            var aSum;
            if ((a00 & a10 & a01 & a11) === 255 || !bil) {
              /* 全不透明：快速路径 */
              aSum = bil ? ((a00 * (256 - wxs) * (256 - wys) + a10 * wxs * (256 - wys) + a01 * (256 - wxs) * wys + a11 * wxs * wys) >> 16) : a00;
              if (aSum === 0) continue;
              var rA, gA, bA;
              if (bil) {
                var W00 = (256 - wxs) * (256 - wys), W10 = wxs * (256 - wys), W01 = (256 - wxs) * wys, W11 = wxs * wys;
                rA = ((p00 & 255) * W00 + (p10 & 255) * W10 + (p01 & 255) * W01 + (p11 & 255) * W11) >> 16;
                gA = (((p00 >> 8) & 255) * W00 + ((p10 >> 8) & 255) * W10 + ((p01 >> 8) & 255) * W01 + ((p11 >> 8) & 255) * W11) >> 16;
                bA = (((p00 >> 16) & 255) * W00 + ((p10 >> 16) & 255) * W10 + ((p01 >> 16) & 255) * W01 + ((p11 >> 16) & 255) * W11) >> 16;
              } else { rA = p00 & 255; gA = (p00 >> 8) & 255; bA = (p00 >> 16) & 255; }
              var r6 = (rA * srMul + sfr) | 0; if (r6 > 255) r6 = 255;
              var g6 = (gA * sgMul + sfg) | 0; if (g6 > 255) g6 = 255;
              var b6 = (bA * sbMul + sfb) | 0; if (b6 > 255) b6 = 255;
              if (aSum < 255) {
                var ex2 = buf[di], ia2 = aSum / 255, ib2 = 1 - ia2;
                r6 = (r6 * ia2 + (ex2 & 255) * ib2) | 0; g6 = (g6 * ia2 + ((ex2 >> 8) & 255) * ib2) | 0; b6 = (b6 * ia2 + ((ex2 >> 16) & 255) * ib2) | 0;
              }
              buf[di] = (0xff000000 | (b6 << 16) | (g6 << 8) | r6) >>> 0;
            } else {
              if ((a00 | a10 | a01 | a11) === 0) continue;
              var W00b = (256 - wxs) * (256 - wys), W10b = wxs * (256 - wys), W01b = (256 - wxs) * wys, W11b = wxs * wys;
              aSum = (a00 * W00b + a10 * W10b + a01 * W01b + a11 * W11b) >> 16;
              if (aSum < 2) continue;
              var inv = 1 / (aSum * 65536);
              var rS = ((p00 & 255) * a00 * W00b + (p10 & 255) * a10 * W10b + (p01 & 255) * a01 * W01b + (p11 & 255) * a11 * W11b) * inv;
              var gS = (((p00 >> 8) & 255) * a00 * W00b + ((p10 >> 8) & 255) * a10 * W10b + ((p01 >> 8) & 255) * a01 * W01b + ((p11 >> 8) & 255) * a11 * W11b) * inv;
              var bS = (((p00 >> 16) & 255) * a00 * W00b + ((p10 >> 16) & 255) * a10 * W10b + ((p01 >> 16) & 255) * a01 * W01b + ((p11 >> 16) & 255) * a11 * W11b) * inv;
              var r7 = (rS * srMul + sfr) | 0; if (r7 > 255) r7 = 255;
              var g7 = (gS * sgMul + sfg) | 0; if (g7 > 255) g7 = 255;
              var b7 = (bS * sbMul + sfb) | 0; if (b7 > 255) b7 = 255;
              if (aSum < 255) {
                var ex3 = buf[di], ia3 = aSum / 255, ib3 = 1 - ia3;
                r7 = (r7 * ia3 + (ex3 & 255) * ib3) | 0; g7 = (g7 * ia3 + ((ex3 >> 8) & 255) * ib3) | 0; b7 = (b7 * ia3 + ((ex3 >> 16) & 255) * ib3) | 0;
              }
              buf[di] = (0xff000000 | (b7 << 16) | (g7 << 8) | r7) >>> 0;
            }
          }
        }
      }
    }

    this.ctx.putImageData(this.img, 0, 0);
  };

  /* ---------------- 三维网格：软件三角形光栅化 + Z 缓冲 + 逐像素光照 ---------------- */
  var NEAR = 0.08;
  /* 三维网格光栅化：逐顶点着色（环境光 / 枪口闪光 / 天光 / 点光源漫反射+高光 / 菲涅尔轮廓光 / 距离雾），
     逐像素仅做透视校正插值 + Z 测试 + 写入，保证高分辨率下仍然流畅 */
  Renderer.prototype.drawMeshes = function (v, halfH, px, py, dirX, dirY, planeX, planeY, ambient, flash, time, lX, lY, lZ, lR, lG, lB, lK, nL, fogR, fogG, fogB) {
    var W = this.w, H = this.h, buf = this.buf, z = this.z, mz = this.meshZ;
    mz.fill(0);
    var invDet = 1 / (planeX * dirY - dirX * planeY);
    var eyeH = v.eyeH === undefined ? 0.5 : v.eyeH;
    var halfW = W * 0.5;
    var meshes = v.meshes;
    var tx = new Float32Array(8), ty = new Float32Array(8), tw = new Float32Array(8);
    var lit9 = new Float32Array(9);
    var glowV = 1, tintR = 1, tintG = 1, tintB = 1, addR = 0, addG = 0, addB = 0;

    function shadeTo(pv, o, spec, shine, emis, rim) {
      var wx = pv[3], wy = pv[4], wz = pv[5];
      var nx = pv[6], ny = pv[7], nz = pv[8];
      var cr = pv[9] * glowV, cg = pv[10] * glowV, cb = pv[11] * glowV;
      var rxl = wx - px, ryl = wy - py, rzl = wz - eyeH;
      var dist2 = rxl * rxl + ryl * ryl + rzl * rzl;
      var sl = ambient * 0.40 / (1 + dist2 * K_DARK * 2.6) + flash * 1.25 / (1 + dist2 * K_FLASH);
      /* 主光：来自上前方的方向光（塑造体积感与明暗对比） */
      var kdl = nx * -0.42 + ny * -0.28 + nz * 0.863;
      if (kdl > 0) sl += kdl * 0.62 * ambient;
      sl += 0.08 * (0.45 + 0.55 * nz);
      var lr = cr * sl, lg = cg * sl, lb = cb * sl;
      if (emis > 0) { lr += cr * emis; lg += cg * emis; lb += cb * emis; }
      var vx = -rxl, vy = -ryl, vz = eyeH - wz;
      var vl = 1 / Math.sqrt(vx * vx + vy * vy + vz * vz);
      var attSum = 0;
      for (var j = 0; j < nL; j++) {
        var dx = lX[j] - wx, dy = lY[j] - wy, dz = lZ[j] - wz;
        var d2 = dx * dx + dy * dy + dz * dz;
        var att = 1 / (1 + d2 * lK[j]);
        if (att < 0.004) continue;
        var il = 1 / Math.sqrt(d2);
        var ndl = (nx * dx + ny * dy + nz * dz) * il;
        if (ndl > 0) {
          attSum += att * ndl;
          var kd = ndl * att * 0.9;
          lr += cr * kd * lR[j]; lg += cg * kd * lG[j]; lb += cb * kd * lB[j];
          if (spec > 0) {
            var hx = dx * il + vx * vl, hy = dy * il + vy * vl, hz = dz * il + vz * vl;
            var hl = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz);
            var ndh = (nx * hx + ny * hy + nz * hz) * hl;
            if (ndh > 0) {
              var sp = Math.pow(ndh, shine) * spec * att * 0.6;
              lr += sp * (lR[j] * 0.7 + 96); lg += sp * (lG[j] * 0.7 + 92); lb += sp * (lB[j] * 0.7 + 100);
            }
          }
        }
      }
      if (rim > 0) {
        var ndv = (nx * vx + ny * vy + nz * vz) * vl; if (ndv < 0) ndv = 0;
        var fr = 1 - ndv; fr = fr * fr * fr * rim * (0.48 * ambient + attSum * 1.1);
        lr += fr * 62; lg += fr * 86; lb += fr * 128;
      }
      var fg = 1 - 1 / (1 + dist2 * 0.032);
      if (fg > 0.004) { var f2 = fg * 0.85; lr += (fogR - lr) * f2; lg += (fogG - lg) * f2; lb += (fogB - lb) * f2; }
      lit9[o] = (lr + addR) * tintR; lit9[o + 1] = (lg + addG) * tintG; lit9[o + 2] = (lb + addB) * tintB;
    }

    function rasterTri(v0, v1, v2, spec, shine, emis, rim) {
      var w0 = 1 / v0[1], w1 = 1 / v1[1], w2 = 1 / v2[1];
      var x0 = halfW + v0[0] * w0 * halfW, y0 = halfH + v0[2] * w0 * H;
      var x1 = halfW + v1[0] * w1 * halfW, y1 = halfH + v1[2] * w1 * H;
      var x2 = halfW + v2[0] * w2 * halfW, y2 = halfH + v2[2] * w2 * H;
      var area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area > -0.02 && area < 0.02) return;
      var minX = Math.floor(Math.min(x0, x1, x2)); if (minX < 0) minX = 0;
      var maxX = Math.ceil(Math.max(x0, x1, x2)); if (maxX > W) maxX = W;
      var minY = Math.floor(Math.min(y0, y1, y2)); if (minY < 0) minY = 0;
      var maxY = Math.ceil(Math.max(y0, y1, y2)); if (maxY > H) maxY = H;
      if (minX >= maxX || minY >= maxY) return;

      shadeTo(v0, 0, spec, shine, emis, rim);
      shadeTo(v1, 3, spec, shine, emis, rim);
      shadeTo(v2, 6, spec, shine, emis, rim);
      var c0r = lit9[0], c0g = lit9[1], c0b = lit9[2];
      var c1r = lit9[3], c1g = lit9[4], c1b = lit9[5];
      var c2r = lit9[6], c2g = lit9[7], c2b = lit9[8];

      var invA = 1 / area;
      var a0 = (y1 - y2) * invA, b0 = (x2 - x1) * invA;
      var a1 = (y2 - y0) * invA, b1 = (x0 - x2) * invA;
      var sx0 = minX + 0.5, sy0 = minY + 0.5;
      var l0row = ((y1 - y2) * (sx0 - x2) + (x2 - x1) * (sy0 - y2)) * invA;
      var l1row = ((y2 - y0) * (sx0 - x2) + (x0 - x2) * (sy0 - y2)) * invA;

      for (var y = minY; y < maxY; y++) {
        var l0 = l0row, l1 = l1row;
        var di = y * W + minX;
        for (var x = minX; x < maxX; x++, di++) {
          var l2 = 1 - l0 - l1;
          if (l0 >= 0 && l1 >= 0 && l2 >= 0) {
            var p0 = l0 * w0, p1 = l1 * w1, p2 = l2 * w2;
            var w = p0 + p1 + p2;
            if (w > mz[di] && w * z[x] > 1) {
              var iw = 1 / w;
              var r8 = ((p0 * c0r + p1 * c1r + p2 * c2r) * iw) | 0; if (r8 > 255) r8 = 255; else if (r8 < 0) r8 = 0;
              var g8 = ((p0 * c0g + p1 * c1g + p2 * c2g) * iw) | 0; if (g8 > 255) g8 = 255; else if (g8 < 0) g8 = 0;
              var b8 = ((p0 * c0b + p1 * c1b + p2 * c2b) * iw) | 0; if (b8 > 255) b8 = 255; else if (b8 < 0) b8 = 0;
              buf[di] = (0xff000000 | (b8 << 16) | (g8 << 8) | r8) >>> 0;
              mz[di] = w;
            }
          }
          l0 += a0; l1 += a1;
        }
        l0row += b0; l1row += b1;
      }
    }

    for (var mi = 0; mi < meshes.length; mi++) {
      var ms = meshes[mi], md = ms.model;
      if (!md || !md.nt) continue;
      var scale = ms.scale === undefined ? 1 : ms.scale;
      var yaw = ms.yaw || 0, pitch = ms.pitch || 0;
      var cyw = Math.cos(yaw), syw = Math.sin(yaw), cpt = Math.cos(pitch), spt = Math.sin(pitch);
      var doPitch = pitch !== 0;
      var bx = ms.x, by = ms.y, bz = ms.z || 0;
      var nv = md.nv, mp = md.p, mn = md.n, mc = md.c, idx = md.i;
      var sb = md._sb;
      if (!sb) {
        sb = md._sb = {
          cx: new Float32Array(nv), cd: new Float32Array(nv), cz: new Float32Array(nv),
          wx: new Float32Array(nv), wy: new Float32Array(nv), wz: new Float32Array(nv),
          nx: new Float32Array(nv), ny: new Float32Array(nv), nz: new Float32Array(nv)
        };
      }
      var sCX = sb.cx, sCD = sb.cd, sCZ = sb.cz, sWX = sb.wx, sWY = sb.wy, sWZ = sb.wz, sNX = sb.nx, sNY = sb.ny, sNZ = sb.nz;
      var anyNear = false, allFar = true, i, i3;
      for (i = 0; i < nv; i++) {
        i3 = i * 3;
        var lx = mp[i3], ly = mp[i3 + 1], lz = mp[i3 + 2];
        var y1 = ly, z1 = lz;
        if (doPitch) { y1 = ly * cpt - lz * spt; z1 = ly * spt + lz * cpt; }
        var wxx = bx + (lx * cyw - y1 * syw) * scale, wyy = by + (lx * syw + y1 * cyw) * scale, wzz = bz + z1 * scale;
        sWX[i] = wxx; sWY[i] = wyy; sWZ[i] = wzz;
        var relX = wxx - px, relY = wyy - py;
        var dp = invDet * (-planeY * relX + planeX * relY);
        var cxm = invDet * (dirY * relX - dirX * relY);
        sCX[i] = cxm; sCD[i] = dp; sCZ[i] = eyeH - wzz;
        if (dp >= NEAR) allFar = false; else anyNear = true;
        var nlx = mn[i3], nly = mn[i3 + 1], nlz = mn[i3 + 2], ny1 = nly, nz1 = nlz;
        if (doPitch) { ny1 = nly * cpt - nlz * spt; nz1 = nly * spt + nlz * cpt; }
        sNX[i] = nlx * cyw - ny1 * syw; sNY[i] = nlx * syw + ny1 * cyw; sNZ[i] = nz1;
      }
      if (allFar) continue;

      glowV = ms.glow === undefined ? 1 : ms.glow;
      var tint = ms.tint;
      tintR = tint ? tint[0] : 1; tintG = tint ? tint[1] : 1; tintB = tint ? tint[2] : 1;
      addR = ms.addR || 0; addG = ms.addG || 0; addB = ms.addB || 0;
      var nT = md.nt, tS = md.ms, tH = md.mh, tE = md.me, tRr = md.mr, tT = md.mt, t, k;

      for (t = 0; t < nT; t++) {
        var ia = idx[t * 3], ib = idx[t * 3 + 1], ic = idx[t * 3 + 2];
        var da = sCD[ia], db = sCD[ib], dc = sCD[ic];
        if (da < NEAR && db < NEAR && dc < NEAR) continue;
        var twos = tT[t];
        var e1x = sWX[ib] - sWX[ia], e1y = sWY[ib] - sWY[ia], e1z = sWZ[ib] - sWZ[ia];
        var e2x = sWX[ic] - sWX[ia], e2y = sWY[ic] - sWY[ia], e2z = sWZ[ic] - sWZ[ia];
        var gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
        var vx0 = px - sWX[ia], vy0 = py - sWY[ia], vz0 = eyeH - sWZ[ia];
        var facing = gx * vx0 + gy * vy0 + gz * vz0;
        if (facing <= 0 && !twos) continue;
        var flip = facing < 0 ? -1 : 1;

        /* 近平面裁剪（相机空间线性插值） */
        var poly = null, cnt = 0;
        if (da >= NEAR && db >= NEAR && dc >= NEAR) {
          poly = [
            [sCX[ia], da, sCZ[ia], sWX[ia], sWY[ia], sWZ[ia], sNX[ia] * flip, sNY[ia] * flip, sNZ[ia] * flip, mc[ia * 3], mc[ia * 3 + 1], mc[ia * 3 + 2]],
            [sCX[ib], db, sCZ[ib], sWX[ib], sWY[ib], sWZ[ib], sNX[ib] * flip, sNY[ib] * flip, sNZ[ib] * flip, mc[ib * 3], mc[ib * 3 + 1], mc[ib * 3 + 2]],
            [sCX[ic], dc, sCZ[ic], sWX[ic], sWY[ic], sWZ[ic], sNX[ic] * flip, sNY[ic] * flip, sNZ[ic] * flip, mc[ic * 3], mc[ic * 3 + 1], mc[ic * 3 + 2]]
          ];
        } else {
          var raw = [ia, ib, ic, ia];
          var src = [];
          for (k = 0; k < 3; k++) {
            var vi = raw[k];
            src.push([sCX[vi], sCD[vi], sCZ[vi], sWX[vi], sWY[vi], sWZ[vi], sNX[vi] * flip, sNY[vi] * flip, sNZ[vi] * flip, mc[vi * 3], mc[vi * 3 + 1], mc[vi * 3 + 2]]);
          }
          src.push(src[0]);
          var out = [];
          for (k = 0; k < 3; k++) {
            var A = src[k], B = src[k + 1];
            var aIn = A[1] >= NEAR, bIn = B[1] >= NEAR;
            if (aIn) out.push(A);
            if (aIn !== bIn) {
              var tt = (NEAR - A[1]) / (B[1] - A[1]);
              var Q = new Array(12);
              for (var q = 0; q < 12; q++) Q[q] = A[q] + (B[q] - A[q]) * tt;
              Q[1] = NEAR;
              out.push(Q);
            }
          }
          if (out.length < 3) continue;
          poly = out;
        }
        cnt = poly.length;
        for (k = 0; k < cnt; k++) {
          var pv = poly[k], iw = 1 / pv[1];
          tx[k] = halfW + pv[0] * iw * halfW; ty[k] = halfH + pv[2] * iw * H; tw[k] = iw;
        }
        var spec = tS[t], shine = tH[t], emis = tE[t], rim = tRr[t];
        for (k = 1; k < cnt - 1; k++) rasterTri(poly[0], poly[k], poly[k + 1], spec, shine, emis, rim);
      }
    }
  };

  RB.Renderer = Renderer;
})();
