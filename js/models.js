/* Raybreak · 程序化三维模型（无贴图，纯三角形网格 + 逐像素光照）
   模型空间：x 向右、y 向前、z 向上；材质 [高光强度, 光泽度, 自发光, 轮廓光, 双面?] */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});
  var TAU = Math.PI * 2;

  /* ---------------- 材质 ---------------- */
  var M_METAL = [1.0, 44, 0, 0.55];
  var M_STEEL = [1.3, 72, 0, 0.62];
  var M_DARK = [0.8, 34, 0, 0.45];
  var M_BLACK = [0.45, 20, 0, 0.25];
  var M_GOLD = [1.35, 50, 0.1, 0.72];
  var M_BRASS = [1.2, 42, 0.05, 0.55];
  var M_CLOTH = [0.05, 5, 0, 0.42];
  var M_LEATHER = [0.28, 14, 0, 0.32];
  var M_WOOD = [0.32, 18, 0, 0.3];
  var M_GLASS = [1.5, 110, 0.03, 0.95];
  var M_LIQUID = [1.15, 80, 0.62, 0.5];
  var M_GLOW = [0.3, 16, 1.0, 0.1];
  var M_BONE = [0.35, 20, 0, 0.45];
  var M_SKIN = [0.3, 16, 0, 0.4];
  var M_TWOSIDE = [0.08, 6, 0, 0.4, 1];

  /* ---------------- 构造器 ---------------- */
  function B() {
    this.p = []; this.n = []; this.c = []; this.i = [];
    this.ms = []; this.mh = []; this.me = []; this.mr = []; this.mt = [];
  }
  B.prototype.vert = function (x, y, z, nx, ny, nz, col) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]);
    return this.p.length / 3 - 1;
  };
  B.prototype.faceRaw = function (a, b, c, mat) {
    this.i.push(a, b, c);
    this.ms.push(mat[0]); this.mh.push(mat[1]); this.me.push(mat[2]); this.mr.push(mat[3]);
    this.mt.push(mat[4] ? 1 : 0);
  };
  /* 自动根据法线修正绕序，保证正面朝外 */
  B.prototype.face = function (a, b, c, mat) {
    if (mat[4]) { this.faceRaw(a, b, c, mat); return; }
    var p = this.p, n = this.n, a3 = a * 3, b3 = b * 3, c3 = c * 3;
    var ux = p[b3] - p[a3], uy = p[b3 + 1] - p[a3 + 1], uz = p[b3 + 2] - p[a3 + 2];
    var vx = p[c3] - p[a3], vy = p[c3 + 1] - p[a3 + 1], vz = p[c3 + 2] - p[a3 + 2];
    var gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    var sx = n[a3] + n[b3] + n[c3], sy = n[a3 + 1] + n[b3 + 1] + n[c3 + 1], sz = n[a3 + 2] + n[b3 + 2] + n[c3 + 2];
    if (gx * sx + gy * sy + gz * sz < 0) this.faceRaw(a, c, b, mat); else this.faceRaw(a, b, c, mat);
  };
  function mul(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function norm3(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z) || 1; return [x / l, y / l, z / l]; }

  /* 四边形（四顶点颜色可不同，法线由三顶点和修正） */
  B.prototype.quad = function (p0, p1, p2, p3, c0, c1, c2, c3, mat) {
    var ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    var vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    var n = norm3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    var a = this.vert(p0[0], p0[1], p0[2], n[0], n[1], n[2], c0);
    var b = this.vert(p1[0], p1[1], p1[2], n[0], n[1], n[2], c1);
    var c = this.vert(p2[0], p2[1], p2[2], n[0], n[1], n[2], c2);
    var d = this.vert(p3[0], p3[1], p3[2], n[0], n[1], n[2], c3);
    this.face(a, b, c, mat); this.face(a, c, d, mat);
  };

  /* 盒体：col 可为单色或 {all, top, bottom, px, nx, py, ny}（每面可再带明暗） */
  function addBox(b, x0, x1, y0, y1, z0, z1, col, mat, opt) {
    opt = opt || {};
    var g = (typeof col[0] === 'number') ? { all: col } : col;
    var all = g.all || [128, 128, 128];
    var cT = g.top || all, cB = g.bottom || all, cpx = g.px || all, cnx = g.nx || all, cpy = g.py || all, cny = g.ny || all;
    var gb = opt.grad === undefined ? 0.82 : opt.grad;   // 底部压暗（环境光遮蔽近似）
    function face(pts, c, down) {
      var cc = pts.map(function (p) { return mul(c, 0.86 + 0.14 * ((p[2] - z0) / ((z1 - z0) || 1))); });
      b.quad(pts[0], pts[1], pts[2], pts[3], cc[0], cc[1], cc[2], cc[3], mat);
    }
    face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], cpx);
    face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], cnx);
    face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], cpy);
    face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], cny);
    b.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cT, cT, cT, cT, mat);
    var cBd = mul(cB, gb);
    b.quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], cBd, cBd, cBd, cBd, mat);
  }

  /* 旋转体：zs/rs 从下到上；colFn(r, z, t, seg) */
  function addLathe(b, cx, cy, zs, rs, seg, colFn, mat, opt) {
    opt = opt || {};
    var n = zs.length, i, j, k;
    var nr = [], nz = [];
    for (i = 0; i < n; i++) {
      var i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      var dr = rs[i1] - rs[i0], dz = zs[i1] - zs[i0];
      var l = Math.sqrt(dr * dr + dz * dz) || 1;
      nr.push(dz / l); nz.push(-dr / l);
    }
    var phase = opt.phase || 0;
    var base = b.p.length / 3;
    for (i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) : 0;
      for (j = 0; j < seg; j++) {
        var a = phase + j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
        var r = rs[i];
        b.vert(cx + r * ca, cy + r * sa, zs[i], nr[i] * ca, nr[i] * sa, nz[i], colFn(r, zs[i], t, j));
      }
    }
    for (i = 0; i < n - 1; i++) {
      for (j = 0; j < seg; j++) {
        var j1 = (j + 1) % seg;
        var a0 = base + i * seg + j, a1 = base + i * seg + j1, a2 = base + (i + 1) * seg + j1, a3 = base + (i + 1) * seg + j;
        if (rs[i] > 1e-5 || rs[i + 1] > 1e-5) { b.face(a0, a1, a2, mat); b.face(a0, a2, a3, mat); }
      }
    }
  }

  /* 椭球 */
  function addSphere(b, cx, cy, cz, rx, ry, rz, seg, rings, colFn, mat) {
    var base = b.p.length / 3, i, j;
    for (i = 0; i <= rings; i++) {
      var lat = -Math.PI / 2 + i / rings * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (j = 0; j < seg; j++) {
        var a = j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
        var n = norm3(cl * ca / rx, cl * sa / ry, sl / rz);
        b.vert(cx + rx * cl * ca, cy + ry * cl * sa, cz + rz * sl, n[0], n[1], n[2], colFn(i / rings, a, sl));
      }
    }
    for (i = 0; i < rings; i++) for (j = 0; j < seg; j++) {
      var j1 = (j + 1) % seg;
      var a0 = base + i * seg + j, a1 = base + i * seg + j1, a2 = base + (i + 1) * seg + j1, a3 = base + (i + 1) * seg + j;
      b.face(a0, a1, a2, mat); b.face(a0, a2, a3, mat);
    }
  }

  /* 任意方向圆柱/圆台 */
  function addTube(b, p0, p1, r0, r1, seg, colFn, mat, caps, capCol) {
    var dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    var L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= L; dy /= L; dz /= L;
    var ref = Math.abs(dz) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    var u = norm3(dy * ref[2] - dz * ref[1], dz * ref[0] - dx * ref[2], dx * ref[1] - dy * ref[0]);
    var v = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]];
    var base = b.p.length / 3, j, i;
    for (i = 0; i < 2; i++) {
      var P = i ? p1 : p0, r = i ? r1 : r0;
      for (j = 0; j < seg; j++) {
        var a = j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
        var nx = u[0] * ca + v[0] * sa, ny = u[1] * ca + v[1] * sa, nz = u[2] * ca + v[2] * sa;
        b.vert(P[0] + nx * r, P[1] + ny * r, P[2] + nz * r, nx, ny, nz, colFn(i, j));
      }
    }
    for (j = 0; j < seg; j++) {
      var j1 = (j + 1) % seg;
      var a0 = base + j, a1 = base + j1, a2 = base + seg + j1, a3 = base + seg + j;
      b.face(a0, a1, a2, mat); b.face(a0, a2, a3, mat);
    }
    if (caps) {
      for (i = 0; i < 2; i++) {
        var Pc = i ? p1 : p0, r = i ? r1 : r0, sg = i ? 1 : -1;
        var nX = dx * sg, nY = dy * sg, nZ = dz * sg;
        var cCol = capCol || colFn(i, 0);
        var ci = b.vert(Pc[0], Pc[1], Pc[2], nX, nY, nZ, cCol);
        var ring = [];
        for (j = 0; j < seg; j++) {
          var a2 = j / seg * TAU, ca2 = Math.cos(a2), sa2 = Math.sin(a2);
          var nx2 = u[0] * ca2 + v[0] * sa2, ny2 = u[1] * ca2 + v[1] * sa2, nz2 = u[2] * ca2 + v[2] * sa2;
          ring.push(b.vert(Pc[0] + nx2 * r, Pc[1] + ny2 * r, Pc[2] + nz2 * r, nX, nY, nZ, cCol));
        }
        for (j = 0; j < seg; j++) b.face(ci, ring[j], ring[(j + 1) % seg], mat);
      }
    }
  }

  /* 圆环：plane = 'xy' | 'xz' | 'yz' */
  function addTorus(b, cx, cy, cz, R, r, segR, segr, colFn, mat, plane) {
    plane = plane || 'xy';
    var base = b.p.length / 3, i, j;
    function pos(eR, eA, a, bb) {
      var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(bb), sb = Math.sin(bb);
      var rr2 = R + r * cb;
      var x, y, z, nx, ny, nz;
      if (plane === 'xy') { x = ca * rr2; y = sa * rr2; z = r * sb; nx = ca * cb; ny = sa * cb; nz = sb; }
      else if (plane === 'xz') { x = ca * rr2; z = -sa * rr2; y = r * sb; nx = ca * cb; nz = -sa * cb; ny = sb; }
      else { z = ca * rr2; y = sa * rr2; x = r * sb; nz = ca * cb; ny = sa * cb; nx = sb; }
      return [x + cx, y + cy, z + cz, nx, ny, nz];
    }
    for (i = 0; i < segR; i++) {
      var a = i / segR * TAU;
      for (j = 0; j < segr; j++) {
        var bb = j / segr * TAU, q = pos(null, null, a, bb);
        b.vert(q[0], q[1], q[2], q[3], q[4], q[5], colFn(i / segR, j / segr));
      }
    }
    for (i = 0; i < segR; i++) for (j = 0; j < segr; j++) {
      var i1 = (i + 1) % segR, j1 = (j + 1) % segr;
      var a0 = base + i * segr + j, a1 = base + i1 * segr + j, a2 = base + i1 * segr + j1, a3 = base + i * segr + j1;
      b.face(a0, a1, a2, mat); b.face(a0, a2, a3, mat);
    }
  }

  /* 八点六面体（上下四边形一一对应），颜色由下到上渐变 */
  function addHexa(b, bot, top, cBot, cTop, mat, cSide) {
    var i;
    for (i = 0; i < 4; i++) {
      var k = (i + 1) % 4;
      b.quad(bot[i], bot[k], top[k], top[i], cBot, cBot, cTop, cTop, mat);
    }
    b.quad(bot[3], bot[2], bot[1], bot[0], mul(cBot, 0.85), mul(cBot, 0.85), mul(cBot, 0.85), mul(cBot, 0.85), mat);
    b.quad(top[0], top[1], top[2], top[3], cTop, cTop, cTop, cTop, mat);
  }

  /* 曲面薄片（带厚度感的两面材质），pts 为一行顶点，沿 -z 扫过；用于披风 */
  function addCloth(b, cols, rows, posFn, colFn, mat) {
    var base = b.p.length / 3, i, j;
    for (j = 0; j <= rows; j++) for (i = 0; i <= cols; i++) {
      var p = posFn(i / cols, j / rows);
      var e = 0.001;
      var pu = posFn(Math.min(1, i / cols + e), j / rows), pv = posFn(i / cols, Math.min(1, j / rows + e));
      var pu0 = posFn(Math.max(0, i / cols - e), j / rows), pv0 = posFn(i / cols, Math.max(0, j / rows - e));
      var tx = pu[0] - pu0[0], ty = pu[1] - pu0[1], tz = pu[2] - pu0[2];
      var sx = pv[0] - pv0[0], sy = pv[1] - pv0[1], sz = pv[2] - pv0[2];
      var n = norm3(ty * sz - tz * sy, tz * sx - tx * sz, tx * sy - ty * sx);
      // 统一让法线朝向 -y（背面朝向镜头）或 +y
      if (n[1] > 0) n = [-n[0], -n[1], -n[2]];
      b.vert(p[0], p[1], p[2], n[0], n[1], n[2], colFn(i / cols, j / rows, p));
    }
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var a0 = base + j * (cols + 1) + i, a1 = a0 + 1, a2 = a0 + cols + 2, a3 = a0 + cols + 1;
      b.face(a0, a1, a2, mat); b.face(a0, a2, a3, mat);
    }
  }

  function finish(b) {
    return {
      p: new Float32Array(b.p), n: new Float32Array(b.n), c: new Float32Array(b.c),
      i: new Uint16Array(b.i), ms: new Float32Array(b.ms), mh: new Float32Array(b.mh),
      me: new Float32Array(b.me), mr: new Float32Array(b.mr), mt: new Uint8Array(b.mt),
      nv: b.p.length / 3, nt: b.i.length / 3
    };
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ======================================================================
     道具模型
     ====================================================================== */

  /* 治疗药水：红色发光药液 + 玻璃瓶颈 + 金环 + 软木塞 */
  function buildPotion() {
    var b = new B();
    addLathe(b, 0, 0, [0, 0.005, 0.02, 0.045, 0.07, 0.092], [0.002, 0.050, 0.066, 0.075, 0.071, 0.053], 14,
      function (r, z, t) {
        var k = Math.sin(Math.min(1, t * 1.15) * Math.PI);
        return [205 + 50 * k, 44 + 78 * t + 30 * k, 34 + 36 * t + 18 * k];
      }, M_LIQUID);
    addLathe(b, 0, 0, [0.092, 0.0935], [0.052, 0.001], 14, function () { return [255, 170, 108]; }, [0.9, 40, 0.85, 0.3]);
    addLathe(b, 0, 0, [0.093, 0.109, 0.122, 0.135, 0.150, 0.164, 0.174], [0.053, 0.043, 0.029, 0.0245, 0.0245, 0.033, 0.033], 14,
      function (r, z, t) { return [lerp(150, 196, t), lerp(178, 214, t), lerp(198, 232, t)]; }, M_GLASS);
    addTorus(b, 0, 0, 0.174, 0.032, 0.007, 14, 6, function () { return [178, 204, 228]; }, [1.3, 90, 0, 0.85], 'xy');
    addTorus(b, 0, 0, 0.137, 0.027, 0.0065, 12, 5, function () { return [215, 168, 76]; }, M_GOLD, 'xy');
    addLathe(b, 0, 0, [0.174, 0.20, 0.212], [0.022, 0.027, 0.021], 10,
      function (r, z, t) { return [lerp(112, 176, t), lerp(78, 124, t), lerp(44, 72, t)]; }, M_WOOD);
    // 正面铭牌（让旋转可见）
    addBox(b, -0.024, 0.024, 0.070, 0.084, 0.026, 0.072, { all: [212, 200, 176], py: [250, 238, 214] }, [0.25, 12, 0.32, 0.4]);
    addBox(b, -0.011, 0.011, 0.083, 0.088, 0.036, 0.062, { all: [190, 48, 40], py: [235, 70, 56] }, [0.2, 10, 0.7, 0.2]);
    return finish(b);
  }

  /* 弹药箱：木箱 + 铁箍 + 五发黄铜子弹 */
  function buildAmmo() {
    var b = new B();
    var wood = [132, 88, 48], woodD = [84, 54, 30], woodL = [162, 112, 64];
    addBox(b, -0.088, 0.088, -0.062, 0.062, 0, 0.085, { all: wood, top: woodL, bottom: woodD }, M_WOOD);
    // 木板缝
    for (var s = -1; s <= 1; s += 2) {
      addBox(b, -0.090, 0.090, s * 0.021 - 0.003, s * 0.021 + 0.003, 0.004, 0.082, { all: [52, 32, 18] }, M_WOOD);
    }
    // 铁箍
    [-0.054, 0.054].forEach(function (sx) {
      addBox(b, sx - 0.012, sx + 0.012, -0.066, 0.066, 0.085, 0.093, { all: [78, 84, 98], top: [124, 134, 152] }, M_METAL);
      addBox(b, sx - 0.012, sx + 0.012, -0.066, -0.063, 0.0, 0.093, { all: [62, 68, 82] }, M_METAL);
      addBox(b, sx - 0.012, sx + 0.012, 0.063, 0.066, 0.0, 0.093, { all: [62, 68, 82] }, M_METAL);
    });
    // 角钉
    var riv = [188, 196, 214];
    [[-0.054, -0.0665], [0.054, -0.0665], [-0.054, 0.0665], [0.054, 0.0665]].forEach(function (q) {
      addBox(b, q[0] - 0.006, q[0] + 0.006, q[1] - 0.002, q[1] + 0.002, 0.034, 0.046, { all: riv }, M_STEEL);
    });
    // 子弹
    var brass = [222, 170, 76], brassD = [164, 116, 46], tipC = [196, 98, 58];
    var bullets = [[-0.031, -0.026], [0.0, -0.03], [0.031, -0.026], [-0.016, 0.022], [0.017, 0.022]];
    bullets.forEach(function (q) {
      var x = q[0], y = q[1], z0 = 0.093;
      addLathe(b, x, y, [z0, z0 + 0.008, z0 + 0.044, z0 + 0.046], [0.0125, 0.0135, 0.0125, 0.0115], 9,
        function (r, z, t) { return t < 0.15 ? brassD : [lerp(150, 245, 0.5 + 0.5 * t), lerp(108, 190, 0.5 + 0.5 * t), lerp(44, 96, 0.5 + 0.5 * t)]; }, M_BRASS);
      addLathe(b, x, y, [z0 + 0.046, z0 + 0.054, z0 + 0.066, z0 + 0.07], [0.0115, 0.0105, 0.0045, 0.0005], 9,
        function (r, z, t) { return [lerp(225, 150, t), lerp(120, 56, t), lerp(70, 34, t)]; }, [1.2, 46, 0, 0.5]);
    });
    return finish(b);
  }

  /* 双管霰弹枪（横放，枪口朝 +y） */
  function buildShotgunPickup() {
    var b = new B();
    var steelHi = [172, 184, 204], steelLo = [52, 58, 72];
    function barrelCol(i, j) { var k = 0.5 + 0.5 * Math.cos(j / 10 * TAU); return [lerp(40, 208, k * k), lerp(46, 220, k * k), lerp(62, 240, k * k)]; }
    // 双枪管
    addTube(b, [-0.021, -0.10, 0.148], [-0.021, 0.31, 0.148], 0.0185, 0.0175, 10, barrelCol, M_STEEL, true, [10, 11, 15]);
    addTube(b, [0.021, -0.10, 0.148], [0.021, 0.31, 0.148], 0.0185, 0.0175, 10, barrelCol, M_STEEL, true, [10, 11, 15]);
    // 枪管间的肋条
    addBox(b, -0.004, 0.004, -0.08, 0.305, 0.158, 0.172, { all: [96, 104, 122], top: [156, 168, 190] }, M_METAL);
    // 准星
    addBox(b, -0.004, 0.004, 0.292, 0.30, 0.172, 0.186, { all: [232, 190, 96] }, M_BRASS);
    // 机匣
    addBox(b, -0.046, 0.046, -0.20, -0.08, 0.104, 0.186, { all: [96, 104, 122], top: [176, 188, 210], bottom: [40, 44, 56] }, M_METAL);
    addBox(b, -0.03, 0.03, -0.18, -0.095, 0.187, 0.191, { all: [214, 168, 78] }, M_GOLD);
    // 扳机护圈（细环）与扳机
    addTorus(b, 0, -0.115, 0.082, 0.026, 0.006, 10, 5, function () { return [120, 130, 150]; }, M_METAL, 'yz');
    addBox(b, -0.004, 0.004, -0.125, -0.113, 0.08, 0.112, { all: [190, 160, 90] }, M_BRASS);
    // 木质护木
    addHexa(b, [[-0.048, -0.02, 0.092], [0.048, -0.02, 0.092], [0.044, 0.13, 0.096], [-0.044, 0.13, 0.096]],
      [[-0.046, -0.02, 0.144], [0.046, -0.02, 0.144], [0.04, 0.13, 0.138], [-0.04, 0.13, 0.138]],
      [92, 52, 24], [156, 98, 52], M_WOOD);
    for (var g = 0; g < 4; g++) addBox(b, -0.047, 0.047, 0.016 + g * 0.027, 0.022 + g * 0.027, 0.09, 0.146, { all: [56, 30, 14] }, M_WOOD);
    // 枪托（后下方倾斜）
    addHexa(b, [[-0.036, -0.20, 0.102], [0.036, -0.20, 0.102], [0.05, -0.445, 0.03], [-0.05, -0.445, 0.03]],
      [[-0.036, -0.20, 0.176], [0.036, -0.20, 0.176], [0.05, -0.44, 0.132], [-0.05, -0.44, 0.132]],
      [86, 48, 22], [152, 94, 48], M_WOOD);
    // 枪托底板
    addBox(b, -0.052, 0.052, -0.452, -0.443, 0.024, 0.138, { all: [44, 44, 52], top: [92, 96, 110] }, M_DARK);
    // 机匣雕花（金色小饰条）
    addBox(b, -0.02, 0.02, -0.166, -0.108, 0.19, 0.192, { all: [236, 190, 96] }, M_GOLD);
    return finish(b);
  }

  /* 黄铜钥匙（竖立，圆环在上） */
  function buildKey() {
    var b = new B();
    var gold = [222, 172, 72], goldL = [255, 214, 118], goldD = [150, 108, 40];
    function gc(a, j) { var k = 0.5 + 0.5 * Math.sin(j * TAU); return mix(goldD, goldL, Math.min(1, k * 1.1)); }
    addTorus(b, 0, 0.088, 0, 0.046, 0.013, 16, 7, gc, M_GOLD, 'xy');
    // 环内小装饰
    addBox(b, -0.012, 0.012, 0.064, 0.112, -0.007, 0.007, { all: gold, py: goldL }, M_GOLD);
    addBox(b, -0.03, 0.03, 0.082, 0.094, -0.007, 0.007, { all: gold, py: goldL }, M_GOLD);
    // 颈环
    addTorus(b, 0, 0.036, 0, 0.012, 0.012, 10, 6, function () { return gold; }, M_GOLD, 'xy');
    // 钥匙杆
    addTube(b, [0, 0.03, 0], [0, -0.13, 0], 0.0115, 0.0125, 8, function (i) { return i ? goldL : gold; }, M_GOLD, true, gold);
    addSphere(b, 0, -0.136, 0, 0.014, 0.014, 0.014, 8, 5, function () { return goldL; }, M_GOLD);
    // 齿
    addBox(b, 0, 0.044, -0.118, -0.098, -0.0065, 0.0065, { all: gold, top: goldL }, M_GOLD);
    addBox(b, 0, 0.03, -0.082, -0.064, -0.0065, 0.0065, { all: gold, top: goldL }, M_GOLD);
    addBox(b, 0.03, 0.044, -0.098, -0.064, -0.0065, 0.0065, { all: gold, top: goldL }, M_GOLD);
    return finish(b);
  }

  /* 圣银连弩（横放，弩臂向 ±x 展开，弩箭与发光银尖朝 +y） */
  function buildRepeaterPickup() {
    var b = new B();
    var wood = [104, 62, 30], woodD = [62, 34, 16], woodL = [158, 100, 52];
    var silver = [198, 208, 226], silverHi = [240, 246, 255], silverD = [96, 106, 128];
    var gold = [222, 172, 72], goldL = [255, 214, 118];
    var glowMat = [1.1, 60, 0.85, 0.55];
    function steelCol(i, j) { var k = 0.5 + 0.5 * Math.cos(j / 8 * TAU); return [lerp(86, 232, k), lerp(96, 240, k), lerp(118, 252, k)]; }
    /* 弩身主梁（木）与银导轨、金饰箍 */
    addBox(b, -0.03, 0.03, -0.26, 0.24, 0.118, 0.162, { all: wood, top: woodL, bottom: woodD, py: woodL }, M_WOOD);
    addBox(b, -0.014, 0.014, -0.20, 0.235, 0.162, 0.172, { all: silverD, top: silver }, M_STEEL);
    addBox(b, -0.034, 0.034, -0.04, 0.008, 0.112, 0.168, { all: gold, top: goldL }, M_GOLD);
    addBox(b, -0.034, 0.034, -0.155, -0.12, 0.112, 0.168, { all: gold, top: goldL }, M_GOLD);
    /* 抵肩木托（后下方倾斜） */
    addHexa(b, [[-0.03, -0.26, 0.118], [0.03, -0.26, 0.118], [0.044, -0.46, 0.06], [-0.044, -0.46, 0.06]],
      [[-0.03, -0.26, 0.165], [0.03, -0.26, 0.165], [0.044, -0.455, 0.148], [-0.044, -0.455, 0.148]],
      [86, 48, 22], [152, 94, 48], M_WOOD);
    addBox(b, -0.047, 0.047, -0.468, -0.458, 0.054, 0.154, { all: [50, 50, 60], top: [98, 102, 116] }, M_DARK);
    /* 弩臂：两侧各三段，向 ±x 张开并在末端后掠（反曲） */
    for (var s = -1; s <= 1; s += 2) {
      addTube(b, [0, 0.19, 0.146], [s * 0.17, 0.176, 0.146], 0.022, 0.018, 8, steelCol, M_STEEL, true, silver);
      addTube(b, [s * 0.17, 0.176, 0.146], [s * 0.30, 0.105, 0.146], 0.018, 0.012, 8, steelCol, M_STEEL, true, silver);
      addTube(b, [s * 0.30, 0.105, 0.146], [s * 0.315, 0.055, 0.146], 0.012, 0.008, 8, steelCol, M_STEEL, true, silver);
      addSphere(b, s * 0.316, 0.05, 0.146, 0.015, 0.015, 0.015, 8, 5, function () { return goldL; }, M_GOLD);
      /* 弩弦：两端拉到弩机卡槽 */
      addTube(b, [s * 0.314, 0.056, 0.146], [0, -0.075, 0.174], 0.0045, 0.0045, 5, function () { return [226, 232, 246]; }, [0.5, 30, 0.15, 0.3], false);
    }
    addBox(b, -0.04, 0.04, 0.168, 0.212, 0.12, 0.172, { all: silverD, top: silverHi }, M_STEEL);
    /* 已上弦的弩箭：银杆 + 发光银尖 + 尾羽 */
    addTube(b, [0, -0.075, 0.178], [0, 0.30, 0.178], 0.0075, 0.0075, 6, function (i) { return i ? silverHi : silver; }, M_STEEL, true, silver);
    addTube(b, [0, 0.29, 0.178], [0, 0.316, 0.178], 0.013, 0.018, 8, function () { return [226, 244, 255]; }, glowMat, true, [226, 244, 255]);
    addTube(b, [0, 0.316, 0.178], [0, 0.385, 0.178], 0.018, 0.0015, 8, function () { return [198, 228, 255]; }, glowMat, false);
    addBox(b, -0.022, 0.022, -0.07, -0.022, 0.182, 0.186, { all: [212, 226, 246], top: [244, 250, 255] }, [0.4, 24, 0.2, 0.4]);
    addBox(b, -0.022, 0.022, -0.07, -0.022, 0.17, 0.174, { all: [196, 212, 236] }, [0.4, 24, 0.2, 0.4]);
    /* 顶部箭匣：木盒 + 金箍 + 露出的箭尾 */
    addBox(b, -0.042, 0.042, -0.035, 0.125, 0.19, 0.25, { all: [70, 44, 24], top: [140, 88, 46], bottom: [40, 24, 12] }, M_WOOD);
    addBox(b, -0.045, 0.045, -0.004, 0.01, 0.186, 0.254, { all: gold, top: goldL }, M_GOLD);
    addBox(b, -0.045, 0.045, 0.108, 0.122, 0.186, 0.254, { all: gold, top: goldL }, M_GOLD);
    for (var q = -1; q <= 1; q++) addTube(b, [q * 0.022, 0.05, 0.25], [q * 0.022, 0.082, 0.30], 0.006, 0.006, 5, function (i) { return i ? [224, 242, 255] : silver; }, M_STEEL, true, silverHi);
    /* 扳机护圈与扳机 */
    addTorus(b, 0, -0.085, 0.086, 0.026, 0.006, 10, 5, function () { return [126, 136, 158]; }, M_METAL, 'yz');
    addBox(b, -0.004, 0.004, -0.1, -0.086, 0.098, 0.12, { all: [200, 168, 92] }, M_BRASS);
    return finish(b);
  }

  /* 雷戟法杖（竖立，杖头三爪托起蓝色雷晶，侧附戟刃，杖身金螺旋） */
  function buildStaffPickup() {
    var b = new B();
    var gold = [222, 172, 72], goldL = [255, 214, 118], goldD = [140, 100, 38];
    var silver = [190, 200, 220], silverHi = [238, 244, 255];
    var woodD = [54, 34, 20], wood = [98, 62, 34];
    var crystalMat = [1.3, 85, 0.8, 0.7];
    function goldCol(i, j) { var k = 0.5 + 0.5 * Math.cos(j / 8 * TAU); return [lerp(140, 250, k), lerp(100, 206, k), lerp(40, 104, k)]; }
    /* 杖身（深色硬木） */
    addLathe(b, 0, 0, [0.045, 0.08, 0.30, 0.58, 0.70], [0.026, 0.024, 0.023, 0.024, 0.028], 12,
      function (r, z, t) { return [lerp(70, 112, t), lerp(42, 70, t), lerp(22, 38, t)]; }, M_WOOD);
    /* 底部金锥 */
    addLathe(b, 0, 0, [0.0, 0.014, 0.036, 0.058, 0.07], [0.002, 0.018, 0.028, 0.03, 0.027], 12,
      function (r, z, t) { return [lerp(170, 250, t), lerp(124, 206, t), lerp(52, 108, t)]; }, M_GOLD);
    /* 金螺旋：绕杖身 3 圈 */
    var steps = 48, turns = 3.0, zA = 0.09, zB = 0.68, prev = null;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps, a = t * turns * TAU + 0.6, sz = zA + (zB - zA) * t;
      var rad = 0.0245 + 0.002 * Math.sin(t * 9.0);
      var pt = [Math.cos(a) * rad, Math.sin(a) * rad, sz];
      if (prev) addTube(b, prev, pt, 0.0062, 0.0062, 5, function (k, j) { return goldCol(k, j); }, M_GOLD, false);
      prev = pt;
    }
    /* 握把皮革 + 上下金环 */
    addLathe(b, 0, 0, [0.31, 0.32, 0.42, 0.43], [0.027, 0.031, 0.031, 0.027], 12,
      function (r, z, t) { var k = 0.5 + 0.5 * Math.sin(t * 28); return [lerp(58, 104, k), lerp(34, 62, k), lerp(20, 36, k)]; }, M_LEATHER);
    addTorus(b, 0, 0, 0.312, 0.03, 0.0075, 14, 6, function () { return gold; }, M_GOLD, 'xy');
    addTorus(b, 0, 0, 0.428, 0.03, 0.0075, 14, 6, function () { return gold; }, M_GOLD, 'xy');
    /* 戟刃（+x 侧银色月牙刃） */
    addHexa(b, [[0.026, -0.006, 0.575], [0.118, -0.002, 0.535], [0.118, 0.002, 0.535], [0.026, 0.006, 0.575]],
      [[0.026, -0.006, 0.665], [0.104, -0.002, 0.635], [0.104, 0.002, 0.635], [0.026, 0.006, 0.665]],
      [120, 132, 154], [236, 242, 255], M_STEEL, [200, 210, 230]);
    addBox(b, 0.036, 0.058, -0.011, 0.011, 0.568, 0.672, { all: gold, top: goldL }, M_GOLD);
    /* 杖首金托座 */
    addLathe(b, 0, 0, [0.685, 0.705, 0.728, 0.75, 0.768, 0.785], [0.03, 0.048, 0.06, 0.056, 0.042, 0.03], 14,
      function (r, z, t) { var k = 0.5 + 0.5 * Math.sin(t * 9.0); return [lerp(186, 252, k), lerp(138, 208, k), lerp(58, 108, k)]; }, M_GOLD);
    addTorus(b, 0, 0, 0.722, 0.062, 0.009, 16, 6, function () { return [246, 204, 110]; }, M_GOLD, 'xy');
    /* 三爪：从托座外缘向上内收握住雷晶 */
    for (var c = 0; c < 3; c++) {
      var ca = Math.PI / 2 + c * TAU / 3, c1 = Math.cos(ca), s1 = Math.sin(ca);
      addTube(b, [c1 * 0.046, s1 * 0.046, 0.775], [c1 * 0.082, s1 * 0.082, 0.845], 0.017, 0.012, 6, goldCol, M_GOLD, true, gold);
      addTube(b, [c1 * 0.082, s1 * 0.082, 0.845], [c1 * 0.044, s1 * 0.044, 0.93], 0.012, 0.004, 6, function (i, j) { return [lerp(170, 240, 0.5 + 0.5 * Math.cos(j)), lerp(140, 220, 0.5 + 0.5 * Math.cos(j)), lerp(80, 160, 0.5 + 0.5 * Math.cos(j))]; }, M_STEEL, true, silverHi);
    }
    /* 雷晶：六棱发光蓝水晶 */
    addLathe(b, 0, 0, [0.79, 0.84, 0.885, 0.93], [0.012, 0.044, 0.036, 0.004], 6,
      function (r, z, t) { return [lerp(120, 218, t), lerp(178, 240, t), 255]; }, crystalMat, { phase: 0.35 });
    addSphere(b, 0, 0, 0.86, 0.05, 0.05, 0.075, 8, 6, function (v) { var k = 0.45 + 0.55 * v; return [90 * k + 30, 150 * k + 30, 235 * k + 20]; }, [1.2, 70, 0.95, 0.5]);
    return finish(b);
  }

  /* 龙息榴弹铳（横放，粗短炮管 + 外扩炮口 + 金箍 + 木护木 + 龙头饰） */
  function buildMortarPickup() {
    var b = new B();
    var wood = [110, 62, 28], woodD = [60, 32, 14], woodL = [166, 104, 52];
    var iron = [86, 92, 106], ironHi = [182, 192, 214], ironD = [38, 40, 50];
    var gold = [222, 172, 72], goldL = [255, 214, 118];
    var ember = [1.2, 46, 0.9, 0.5];
    function ironCol(i, j) { var k = 0.5 + 0.5 * Math.cos(j / 10 * TAU); return [lerp(46, 196, k * k), lerp(50, 206, k * k), lerp(64, 226, k * k)]; }
    function goldCol(i, j) { var k = 0.5 + 0.5 * Math.cos(j / 9 * TAU); return [lerp(150, 250, k), lerp(108, 204, k), lerp(44, 104, k)]; }
    /* 粗短炮管（-.18 → .30），带加厚外扩炮口 */
    addTube(b, [0, -0.18, 0.152], [0, 0.24, 0.152], 0.056, 0.05, 12, ironCol, M_METAL, true, [10, 10, 14]);
    /* 炮口端面暗孔（旋转 90° 放倒：单独做一圈内凹环） */
    addTube(b, [0, 0.24, 0.152], [0, 0.305, 0.152], 0.06, 0.076, 12, ironCol, M_STEEL, true, [20, 14, 12]);
    addTube(b, [0, 0.305, 0.152], [0, 0.322, 0.152], 0.078, 0.072, 12, goldCol, M_GOLD, true, gold);
    addTube(b, [0, 0.322, 0.152], [0, 0.29, 0.152], 0.05, 0.03, 12, function () { return [22, 14, 10]; }, [0.1, 8, 0, 0.1], true, [8, 6, 5]);
    /* 金箍 x2 与雕纹环 */
    addTorus(b, 0, 0.02, 0.152, 0.058, 0.011, 14, 6, goldCol, M_GOLD, 'xz');
    addTorus(b, 0, 0.16, 0.152, 0.056, 0.011, 14, 6, goldCol, M_GOLD, 'xz');
    addTorus(b, 0, -0.09, 0.152, 0.06, 0.012, 14, 6, goldCol, M_GOLD, 'xz');
    /* 木护木（炮管下方） */
    addHexa(b, [[-0.052, -0.1, 0.07], [0.052, -0.1, 0.07], [0.046, 0.15, 0.074], [-0.046, 0.15, 0.074]],
      [[-0.05, -0.1, 0.112], [0.05, -0.1, 0.112], [0.044, 0.15, 0.112], [-0.044, 0.15, 0.112]],
      [88, 50, 24], [160, 100, 52], M_WOOD);
    for (var g = 0; g < 4; g++) addTorus(b, 0, -0.05 + g * 0.052, 0.093, 0.058, 0.008, 12, 5, goldCol, M_GOLD, 'xz');
    /* 机匣 / 后膛块 */
    addBox(b, -0.062, 0.062, -0.26, -0.155, 0.094, 0.214, { all: iron, top: ironHi, bottom: ironD, py: [140, 150, 172] }, M_METAL);
    addBox(b, -0.03, 0.03, -0.248, -0.18, 0.215, 0.222, { all: gold, top: goldL }, M_GOLD);
    /* 木托（后下方倾斜） */
    addHexa(b, [[-0.042, -0.26, 0.1], [0.042, -0.26, 0.1], [0.058, -0.48, 0.03], [-0.058, -0.48, 0.03]],
      [[-0.042, -0.26, 0.196], [0.042, -0.26, 0.196], [0.056, -0.475, 0.148], [-0.056, -0.475, 0.148]],
      [82, 44, 20], [154, 96, 50], M_WOOD);
    addBox(b, -0.06, 0.06, -0.49, -0.478, 0.024, 0.156, { all: [46, 46, 56], top: [104, 110, 126] }, M_DARK);
    /* 扳机护圈 + 扳机 */
    addTorus(b, 0, -0.17, 0.07, 0.03, 0.007, 10, 5, function () { return [130, 140, 162]; }, M_METAL, 'yz');
    addBox(b, -0.005, 0.005, -0.19, -0.17, 0.076, 0.1, { all: [200, 168, 92] }, M_BRASS);
    /* 龙息火晶：炮口后上方嵌一颗发光橙红晶石（龙眼） */
    addSphere(b, 0, 0.265, 0.208, 0.022, 0.03, 0.02, 8, 6, function (v) { return [255, lerp(120, 210, v), lerp(50, 110, v)]; }, ember);
    addSphere(b, 0, 0.245, 0.128, 0.018, 0.026, 0.018, 8, 6, function (v) { return [255, lerp(110, 200, v), lerp(40, 100, v)]; }, ember);
    return finish(b);
  }

  /* ======================================================================
     人物模型（高精度）：亡灵骑士 / 秘法术士 / 深渊领主
     模型空间：x 右、y 前、z 上；按关节拆分，游戏侧做程序化姿态
     ====================================================================== */
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  /* 弧形甲片（外鼓、带厚度、自动封边）；aMid：0 = +x，π/2 = 正前方（+y） */
  function arcPlate(b, aMid, half, zTop, zBot, rTop, rBot, th, cTop, cBot, mat, bulge, seg) {
    var N = seg || 3, i;
    var oT = [], oB = [], iT = [], iB = [];
    for (i = 0; i <= N; i++) {
      var k = i / N, a = aMid + (k * 2 - 1) * half, ca = Math.cos(a), sa = Math.sin(a);
      var bl = 1 + (bulge || 0) * Math.sin(k * Math.PI);
      oT.push([ca * rTop * bl, sa * rTop * bl, zTop]); oB.push([ca * rBot * bl, sa * rBot * bl, zBot]);
      iT.push([ca * (rTop - th), sa * (rTop - th), zTop]); iB.push([ca * (rBot - th), sa * (rBot - th), zBot]);
    }
    for (i = 0; i < N; i++) {
      var ct0 = mix(cBot, cTop, i / N), ct1 = mix(cBot, cTop, (i + 1) / N);
      b.quad(oB[i], oB[i + 1], oT[i + 1], oT[i], cBot, cBot, ct1, ct0, mat);
      var cd0 = mul(ct0, 0.5), cd1 = mul(ct1, 0.5);
      b.quad(iB[i + 1], iB[i], iT[i], iT[i + 1], cd1, cd0, cd0, cd1, mat);
    }
    b.quad(iB[0], oB[0], oT[0], iT[0], cBot, cBot, cTop, cTop, mat);
    b.quad(oB[N], iB[N], iT[N], oT[N], cBot, cBot, cTop, cTop, mat);
    b.quad(oB[1], oB[0], iB[0], iB[1], cBot, cBot, cBot, cBot, mat);
    b.quad(oB[N], oB[N - 1], iB[N - 1], iB[N], cBot, cBot, cBot, cBot, mat);
    b.quad(oT[0], oT[1], iT[1], iT[0], cTop, cTop, cTop, cTop, mat);
    b.quad(oT[N - 1], oT[N], iT[N], iT[N - 1], cTop, cTop, cTop, cTop, mat);
  }

  /* 菱形浮雕片（贴在 +y 朝向的表面）：hw 半宽、hh 半高、y0 背面、y1 正面 */
  function addGem(b, cx, cz, hw, hh, y0, y1, col, colH, mat) {
    var bot = [[cx, y0, cz - hh], [cx + hw, y0, cz], [cx, y0, cz + hh], [cx - hw, y0, cz]];
    var top = [[cx, y1, cz - hh], [cx + hw, y1, cz], [cx, y1, cz + hh], [cx - hw, y1, cz]];
    addHexa(b, bot, top, mul(col, 0.55), colH || col, mat);
  }

  /* 铆钉环：在 (0,0,z) 的半径 R 圆周上均布 n 个半球 */
  function rivetRing(b, cx, cy, cz, R, n, r, col, mat, a0, span) {
    for (var i = 0; i < n; i++) {
      var a = (a0 || 0) + (span === undefined ? i / n * TAU : a0 * 0 + (i / (n - 1) - 0.5) * span);
      addSphere(b, cx + Math.cos(a) * R, cy + Math.sin(a) * R, cz, r, r, r, 6, 4, function () { return col; }, mat);
    }
  }

  /* 带径向褶皱的旋转体（布料褶皱：几何起伏 + 逐顶点明暗）；zs 从下到上，rs 为每环基础半径
     colFn(r, z, t, j, a)：r 为含褶皱的半径，a 为方位角 */
  function pleatLathe(b, cx, cy, zs, rs, seg, amp, folds, phase, twist, colFn, mat) {
    var nz = zs.length, n = nz - 1, j, k;
    var z0 = zs[0], z1 = zs[nz - 1], span = z1 - z0;
    function baseR(z) {
      var f = (z - z0) / span * n; if (f < 0) f = 0; else if (f > n) f = n;
      var i0 = Math.floor(f); if (i0 > n - 1) i0 = n - 1;
      var u = f - i0; return rs[i0] + (rs[i0 + 1] - rs[i0]) * u;
    }
    function pos(jf, t) {
      var z = z0 + span * t, a = jf / seg * TAU;
      var fold = Math.sin(a * folds + t * twist + phase);
      var r = baseR(z) * (1 + amp * (0.35 + 0.65 * fold));
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, r, a];
    }
    var grid = [];
    for (k = 0; k < nz; k++) {
      var t = k / n, row = [];
      var t1 = t + 0.02 > 1 ? 1 : t + 0.02, t2 = t - 0.02 < 0 ? 0 : t - 0.02;
      for (j = 0; j < seg; j++) {
        var p = pos(j, t);
        var pj1 = pos(j + 0.5, t), pj0 = pos(j - 0.5, t);
        var pa = pos(j, t1), pb = pos(j, t2);
        var ux = pj1[0] - pj0[0], uy = pj1[1] - pj0[1], uz = pj1[2] - pj0[2];
        var vx = pa[0] - pb[0], vy = pa[1] - pb[1], vz = pa[2] - pb[2];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz2 = ux * vy - uy * vx;
        var nl = Math.sqrt(nx * nx + ny * ny + nz2 * nz2) || 1; nx /= nl; ny /= nl; nz2 /= nl;
        if (nx * Math.cos(p[4]) + ny * Math.sin(p[4]) < 0) { nx = -nx; ny = -ny; nz2 = -nz2; }
        row.push(b.vert(p[0], p[1], p[2], nx, ny, nz2, colFn(p[3], p[2], t, j, p[4])));
      }
      grid.push(row);
    }
    for (k = 0; k < nz - 1; k++) {
      for (j = 0; j < seg; j++) {
        var j1 = (j + 1) % seg;
        var A = grid[k][j], B = grid[k][j1], C = grid[k + 1][j1], D = grid[k + 1][j];
        b.face(A, B, C, mat); b.face(A, C, D, mat);
      }
    }
  }

  /* ======================================================================
     亡灵骑士（分层板甲 / 面甲头盔 / 羽饰 / 符文巨剑 / 圆盾）
     ====================================================================== */
  function buildKnight() {
    /* 暗色钢 + 暖金 + 深红布料：压暗钢材以贴合地牢冷暖对比，让金色饰边更醒目 */
    var ST = [110, 120, 144], STL = [188, 200, 226], STH = [234, 242, 254], STD = [58, 66, 86], DKM = [40, 46, 62], DKM2 = [24, 28, 40];
    var CLOTH = [128, 28, 32], CLOTHL = [184, 48, 44], CLOTHD = [52, 12, 16];
    var GOLD = [208, 162, 74], GOLDL = [255, 230, 152], GOLDD = [116, 84, 38];
    var EYE = [255, 142, 58], LEATH = [70, 44, 28], MAIL = [54, 60, 80];
    var parts = {}, sx, i, j;

    /* --- 躯干 + 头盔 + 肩甲 + 披风 --- */
    (function () {
      var b = new B();
      // 披风（背后曲面，带垂坠褶与破损下摆）
      addCloth(b, 14, 10, function (u, v) {
        var x = (u - 0.5) * (0.40 + 0.30 * v) + Math.sin(v * 2.6 + u * 7.0) * 0.022 * v;
        var y = -0.095 - 0.07 * Math.sin(v * 2.2 + 0.3) - 0.05 * v + Math.cos(u * 12.6) * 0.020 * v + Math.sin(v * 8.0) * 0.018 * v;
        var z = 0.815 - v * (0.67 + 0.035 * Math.cos(u * 11.0));
        if (v > 0.9) z -= Math.abs(Math.sin(u * 21.0)) * 0.5 * (v - 0.9);
        return [x, y, z];
      }, function (u, v) {
        var fold = 0.5 + 0.5 * Math.sin(u * 15.7 + v * 2.0);
        var c = mix(CLOTHD, CLOTH, 0.22 + 0.7 * fold * (1 - 0.15 * v));
        if (v < 0.10) c = mul(c, 0.72);
        if (v > 0.92) c = mix(c, CLOTHD, 0.5);
        return c;
      }, M_TWOSIDE);
      // 腰胯（暗钢）
      addLathe(b, 0, 0, [0.34, 0.375, 0.42, 0.46, 0.50], [0.112, 0.138, 0.152, 0.158, 0.148], 18,
        function (r, z, t, j) { var sa = Math.sin(j / 18 * TAU); return mul(mix(DKM2, DKM, 0.3 + 0.5 * t), 0.72 + 0.28 * Math.max(0, sa)); }, M_DARK);
      // 裙甲：前方 7 片 + 后方 5 片（逐片外鼓、下缘收窄）
      for (i = 0; i < 7; i++) {
        var aa = Math.PI / 2 + (i - 3) * 0.45;
        var cTop = mix(STD, ST, 0.46 + 0.30 * Math.cos((i - 3) * 0.45));
        var cBot = mix(STD, ST, 0.16 + 0.16 * Math.cos((i - 3) * 0.45));
        var zb = 0.312 - Math.abs(i - 3) * 0.004;
        arcPlate(b, aa, 0.205, 0.458, zb, 0.163, 0.212, 0.026, cTop, cBot, M_STEEL, 0.07, 3);
        /* 每片裙甲：下缘金边细片 + 顶部中央铆钉 */
        arcPlate(b, aa, 0.212, zb + 0.026, zb - 0.008, 0.202, 0.222, 0.010, GOLD, GOLDD, M_GOLD, 0.07, 3);
        var ra = 0.170 * (1 + 0.07 * 0.35);
        addSphere(b, Math.cos(aa) * ra, Math.sin(aa) * ra, 0.438, 0.009, 0.009, 0.009, 8, 5, function () { return GOLDL; }, M_GOLD);
      }
      for (i = 0; i < 5; i++) {
        var ab = -Math.PI / 2 + (i - 2) * 0.58;
        arcPlate(b, ab, 0.27, 0.452, 0.31, 0.158, 0.202, 0.024, STD, mul(STD, 0.62), M_METAL, 0.05, 2);
      }
      // 腰带 + 金扣 + 红宝石
      addLathe(b, 0, 0, [0.452, 0.462, 0.494, 0.504], [0.166, 0.173, 0.173, 0.165], 18,
        function (r, z, t) { return mix(LEATH, [110, 74, 44], t); }, M_LEATHER);
      addBox(b, -0.046, 0.046, 0.164, 0.19, 0.452, 0.506, { all: GOLD, top: GOLDL, py: GOLDL, bottom: GOLDD }, M_GOLD);
      addGem(b, 0, 0.479, 0.016, 0.026, 0.186, 0.2, [235, 72, 40], [255, 170, 96], M_GLOW);
      /* 腰带：金扣两侧的铆钉与侧边小金牌 */
      for (i = 0; i < 8; i++) {
        var ba = Math.PI / 2 + (i < 4 ? 1 : -1) * (0.34 + (i % 4) * 0.22);
        addSphere(b, Math.cos(ba) * 0.176, Math.sin(ba) * 0.176, 0.479, 0.0085, 0.0085, 0.0085, 8, 5, function () { return GOLDL; }, M_GOLD);
      }
      [-1, 1].forEach(function (s) {
        addGem(b, s * 0.088, 0.479, 0.018, 0.027, 0.166, 0.180, GOLDD, GOLD, M_GOLD);
        addGem(b, s * 0.132, 0.479, 0.010, 0.015, 0.142, 0.153, GOLDD, GOLDL, M_GOLD);
      });
      // 腹部锁子甲
      addLathe(b, 0, 0, [0.50, 0.522, 0.544, 0.565], [0.145, 0.137, 0.141, 0.149], 18,
        function (r, z, t, j) {
          var k = (j % 2 ? 0.82 : 1.0) * (0.82 + 0.18 * Math.sin(z * 260));
          return mul(mix(DKM2, MAIL, k), 0.75 + 0.25 * Math.max(0, Math.sin(j / 18 * TAU)));
        }, M_METAL);
      // 胸甲（下窄上宽、前胸外鼓）
      addLathe(b, 0, 0, [0.548, 0.585, 0.625, 0.67, 0.715, 0.752, 0.778, 0.796], [0.140, 0.158, 0.174, 0.188, 0.196, 0.182, 0.148, 0.108], 20,
        function (r, z, t, j) {
          var a = j / 20 * TAU, sa = Math.sin(a), ca = Math.cos(a);
          var front = Math.max(0, sa * 0.92 + 0.16);
          var pec = Math.max(0, 1 - Math.abs(Math.abs(ca) - 0.42) * 2.4) * front;
          var sh = 0.26 + 0.38 * front + 0.20 * Math.max(0, 1 - Math.abs(ca - 0.16) * 1.5) + 0.20 * t;
          var base = mix(STD, ST, clamp01(sh));
          base = mix(base, STL, clamp01((pec * 0.55 + Math.max(0, sa - 0.6) * 0.5) * (0.35 + 0.65 * t)));
          if (sa < -0.35) base = mul(base, 0.70);
          return base;
        }, M_STEEL);
      // 胸甲中脊（上段：延伸进护颈）+ 两侧胸甲护板 + 金边 + 铆钉 + 腹甲叠片
      addTube(b, [0, 0.196, 0.768], [0, 0.186, 0.640], 0.012, 0.010, 8, function (ii) { return ii ? STL : [152, 164, 188]; }, M_STEEL, false);
      [-1, 1].forEach(function (s) {
        var aMid = Math.PI / 2 + s * 0.47;
        /* 大块胸肌甲板：外鼓起、上亮下暗 */
        arcPlate(b, aMid, 0.40, 0.756, 0.662, 0.180, 0.204, 0.018, mix(ST, STL, 0.34), mix(STD, ST, 0.55), M_STEEL, 0.055, 6);
        /* 上缘金边、下缘金边 */
        arcPlate(b, aMid, 0.41, 0.764, 0.752, 0.176, 0.186, 0.009, GOLDL, GOLD, M_GOLD, 0.055, 6);
        arcPlate(b, aMid, 0.42, 0.672, 0.654, 0.204, 0.211, 0.010, GOLD, GOLDD, M_GOLD, 0.055, 6);
        /* 甲板上的金铆钉（两枚） */
        var rA = [aMid - 0.20, aMid + 0.15], rZ = [0.736, 0.712], rk;
        for (rk = 0; rk < 2; rk++) {
          var ka = (rA[rk] - (aMid - 0.40)) / 0.80, bl = 1 + 0.055 * Math.sin(ka * Math.PI);
          var brr = (0.180 + (0.204 - 0.180) * (0.756 - rZ[rk]) / 0.094 + 0.006) * bl;
          addSphere(b, Math.cos(rA[rk]) * brr, Math.sin(rA[rk]) * brr, rZ[rk], 0.0085, 0.0085, 0.0085, 8, 5, function () { return GOLDL; }, M_GOLD);
        }
      });
      /* 腹甲叠片（三层横向甲叶，逐层内收，压住锁子甲） */
      arcPlate(b, Math.PI / 2, 1.02, 0.656, 0.614, 0.189, 0.184, 0.012, ST, STD, M_STEEL, 0.05, 8);
      arcPlate(b, Math.PI / 2, 1.02, 0.620, 0.578, 0.183, 0.176, 0.012, mix(STD, ST, 0.60), DKM, M_STEEL, 0.05, 8);
      arcPlate(b, Math.PI / 2, 1.02, 0.584, 0.546, 0.172, 0.160, 0.012, DKM, DKM2, M_STEEL, 0.04, 8);
      arcPlate(b, Math.PI / 2, 0.96, 0.622, 0.611, 0.189, 0.188, 0.006, GOLD, GOLDD, M_GOLD, 0.05, 8);
      arcPlate(b, Math.PI / 2, 0.96, 0.586, 0.577, 0.174, 0.173, 0.005, mix(GOLDD, GOLD, 0.6), GOLDD, M_GOLD, 0.04, 8);
      [-0.78, -0.36, 0.36, 0.78].forEach(function (off) {
        var la = Math.PI / 2 + off, kl = (off + 1.02) / 2.04, bll = 1 + 0.05 * Math.sin(kl * Math.PI);
        addSphere(b, Math.cos(la) * 0.193 * bll, Math.sin(la) * 0.193 * bll, 0.634, 0.008, 0.008, 0.008, 8, 5, function () { return GOLDL; }, M_GOLD);
      });
      // 胸口纹章：暗钢底板 + 菱形宝石 + 细竖脊 + 短翼（贴胸、低凸起）
      addGem(b, 0, 0.676, 0.042, 0.066, 0.176, 0.186, [44, 50, 66], [86, 96, 120], M_STEEL);
      addGem(b, 0, 0.676, 0.026, 0.046, 0.184, 0.196, [206, 88, 34], [255, 168, 86], M_GLOW);
      addBox(b, -0.006, 0.006, 0.176, 0.184, 0.604, 0.634, { all: [222, 102, 42], py: [255, 180, 100] }, M_GLOW);
      addBox(b, -0.038, 0.038, 0.174, 0.182, 0.676, 0.684, { all: [218, 98, 40], py: [255, 174, 96] }, M_GLOW);
      addBox(b, -0.038, -0.029, 0.17, 0.179, 0.662, 0.676, { all: [160, 72, 32] }, M_GLOW);
      addBox(b, 0.029, 0.038, 0.17, 0.179, 0.662, 0.676, { all: [160, 72, 32] }, M_GLOW);
      // 护颈（三层叠甲）
      addLathe(b, 0, 0.004, [0.782, 0.80, 0.822, 0.842, 0.852], [0.112, 0.104, 0.096, 0.09, 0.086], 18,
        function (r, z, t, j) { var sa = Math.sin(j / 18 * TAU); return mul(mix(DKM, ST, 0.3 + 0.35 * t), 0.78 + 0.22 * Math.max(0, sa)); }, M_STEEL);
      addTorus(b, 0, 0.004, 0.795, 0.111, 0.010, 18, 4, function (a) { return (Math.sin(a * TAU) > 0.4) ? GOLDL : GOLD; }, M_GOLD, 'xy');
      addTorus(b, 0, 0.004, 0.827, 0.095, 0.008, 18, 4, function () { return STL; }, M_STEEL, 'xy');
      addTorus(b, 0, 0.004, 0.846, 0.088, 0.007, 18, 4, function (a) { return (Math.sin(a * TAU) > 0.2) ? GOLD : GOLDD; }, M_GOLD, 'xy');
      /* 皮革肩带（从护颈斜跨到胸甲上缘）+ 金色带扣 */
      [-1, 1].forEach(function (s) {
        addTube(b, [s * 0.150, 0.010, 0.802], [s * 0.060, 0.158, 0.770], 0.017, 0.015, 8, function (ii) { return ii ? [104, 70, 42] : LEATH; }, M_LEATHER, true, [50, 32, 20]);
        addTube(b, [s * 0.060, 0.158, 0.770], [s * 0.062, 0.184, 0.748], 0.015, 0.014, 8, function (ii) { return ii ? [110, 74, 44] : [92, 62, 38]; }, M_LEATHER, true, [50, 32, 20]);
        addSphere(b, s * 0.061, 0.186, 0.760, 0.016, 0.012, 0.019, 10, 6, function (tt) { return mix(GOLDD, GOLDL, 0.3 + 0.5 * tt); }, M_GOLD);
        addSphere(b, s * 0.061, 0.190, 0.760, 0.008, 0.008, 0.008, 8, 5, function () { return [226, 70, 38]; }, M_GLOW);
      });

      // 肩甲：三层叠甲（棱纹大穹顶 + 外扩中层甲叶 + 侧翼 + 上层小穹顶）+ 金边/铆钉/脊冠 + 主副钢刺 + 熔岩徽记
      [-1, 1].forEach(function (s) {
        var px = s * 0.226;
        /* 底层大穹顶：放射棱纹 + 上亮下暗 */
        addSphere(b, px, 0.0, 0.756, 0.108, 0.124, 0.086, 20, 10, function (t, a, sl) {
          var flute = 0.5 + 0.5 * Math.sin(a * 10 + 0.4);
          var up = clamp01(sl * 0.62 + 0.5);
          var c = mix(STD, ST, 0.26 + 0.48 * up);
          c = mix(c, STL, clamp01((flute - 0.45) * 1.5) * (0.16 + 0.42 * up));
          if (sl < -0.20) c = mul(c, 0.74);
          return c;
        }, M_STEEL);
        /* 穹顶下缘：金环 + 一排金铆钉（外侧到前侧） */
        addTorus(b, px, 0.0, 0.723, 0.101, 0.012, 22, 6, function (a, bb) {
          return mix(GOLDD, GOLDL, clamp01(0.35 + 0.45 * Math.sin(bb * TAU)) * (0.72 + 0.28 * Math.max(0, Math.cos(a))));
        }, M_GOLD, 'xy');
        for (i = 0; i < 10; i++) {
          var ra2 = -1.0 + i * 0.40, rr2 = 0.106;
          addSphere(b, px + Math.cos(ra2) * rr2, Math.sin(ra2) * rr2, 0.731, 0.0075, 0.0075, 0.0075, 6, 4, function () { return GOLDL; }, M_GOLD);
        }
        /* 中层甲叶：外扩下压，带棱纹，赤道处金边细环 */
        addSphere(b, px + s * 0.020, 0.0, 0.700, 0.110, 0.128, 0.060, 18, 8, function (t, a, sl) {
          var flute = 0.5 + 0.5 * Math.sin(a * 9 + 1.1);
          var up = clamp01(sl * 0.5 + 0.5);
          return mul(mix(STD, ST, 0.20 + 0.42 * up + 0.14 * flute * up), 0.82 + 0.18 * up);
        }, M_STEEL);
        addTorus(b, px + s * 0.020, 0.0, 0.692, 0.109, 0.0085, 20, 5, function (a, bb) {
          return mix(GOLDD, GOLD, clamp01(0.40 + 0.42 * Math.sin(bb * TAU)));
        }, M_GOLD, 'xy');
        /* 侧翼小穹顶（只在外侧，用来加宽轮廓） */
        addSphere(b, px + s * 0.086, 0.0, 0.722, 0.042, 0.094, 0.058, 14, 7, function (t, a, sl) {
          var up = clamp01(sl * 0.55 + 0.5);
          return mul(mix(STD, ST, 0.22 + 0.44 * up), 0.80 + 0.20 * up);
        }, M_STEEL);
        addTorus(b, px + s * 0.090, 0.0, 0.720, 0.088, 0.007, 18, 4, function (a, bb) { return Math.sin(a) > 0.15 ? GOLDL : GOLDD; }, M_GOLD, 'yz');
        /* 上层小穹顶：更亮，金边 + 棱纹 */
        addSphere(b, px + s * 0.004, 0.0, 0.812, 0.062, 0.082, 0.048, 16, 8, function (t, a, sl) {
          var flute = 0.5 + 0.5 * Math.sin(a * 8 + 0.9);
          var up = clamp01(sl * 0.55 + 0.5);
          var c = mix(ST, STL, 0.20 + 0.52 * up);
          c = mix(c, STH, clamp01((flute - 0.5) * 1.6) * 0.25 * up);
          if (sl < -0.25) c = mul(c, 0.78);
          return c;
        }, M_STEEL);
        addTorus(b, px + s * 0.004, 0.0, 0.797, 0.063, 0.008, 18, 5, function (a, bb) { return mix(GOLDD, GOLDL, clamp01(0.35 + 0.45 * Math.sin(bb * TAU))); }, M_GOLD, 'xy');
        /* 上层小穹顶的脊冠：钢片 + 金色前缘 */
        addHexa(b,
          [[px - 0.010, -0.072, 0.838], [px + 0.010, -0.072, 0.838], [px + 0.010, 0.080, 0.836], [px - 0.010, 0.080, 0.836]],
          [[px - 0.005, -0.036, 0.918], [px + 0.005, -0.036, 0.918], [px + 0.005, 0.050, 0.904], [px - 0.005, 0.050, 0.904]],
          STD, STH, M_STEEL);
        addHexa(b,
          [[px - 0.005, 0.076, 0.838], [px + 0.005, 0.076, 0.838], [px + 0.005, 0.092, 0.832], [px - 0.005, 0.092, 0.832]],
          [[px - 0.003, 0.048, 0.904], [px + 0.003, 0.048, 0.904], [px + 0.003, 0.062, 0.897], [px - 0.003, 0.062, 0.897]],
          GOLD, GOLDL, M_GOLD);
        /* 主刺（带金座）*/
        addLathe(b, px, -0.012, [0.852, 0.872, 0.896, 0.920, 0.946], [0.030, 0.026, 0.020, 0.011, 0.002], 10,
          function (r, z, t) { return mix(ST, STH, 0.15 + 0.8 * t); }, M_STEEL);
        addTorus(b, px, -0.012, 0.858, 0.031, 0.008, 14, 5, function (a, bb) { return mix(GOLDD, GOLDL, clamp01(0.35 + 0.45 * Math.sin(bb * TAU))); }, M_GOLD, 'xy');
        /* 副刺（后外侧，略矮）*/
        addLathe(b, px + s * 0.052, -0.048, [0.782, 0.806, 0.832, 0.854], [0.022, 0.019, 0.012, 0.002], 8,
          function (r, z, t) { return mix(STD, STL, 0.25 + 0.7 * t); }, M_STEEL);
        addTorus(b, px + s * 0.052, -0.048, 0.790, 0.023, 0.006, 12, 4, function () { return GOLD; }, M_GOLD, 'xy');
        /* 肩甲正面熔岩徽记（金托菱形 + 发光宝石）*/
        addGem(b, px, 0.768, 0.026, 0.036, 0.112, 0.125, GOLDD, GOLD, M_GOLD);
        addGem(b, px, 0.768, 0.014, 0.021, 0.121, 0.136, [190, 72, 34], [255, 182, 100], M_GLOW);
        /* 肩甲侧翼金片（外缘金饰） */
        addHexa(b, [[px + s * 0.110, -0.03, 0.79], [px + s * 0.130, 0.02, 0.775], [px + s * 0.124, 0.03, 0.745], [px + s * 0.106, -0.02, 0.75]],
          [[px + s * 0.120, -0.025, 0.845], [px + s * 0.146, 0.022, 0.822], [px + s * 0.138, 0.03, 0.79], [px + s * 0.116, -0.02, 0.80]],
          mix(GOLDD, GOLD, 0.6), GOLDL, M_GOLD);
      });

      // 头盔（巴斯奈特盔）：颅顶 + 眉脊 + 面甲 + 护颊 + 颌甲 + 观察缝 + 发光眼 + 顶冠 + 羽饰
      var hc = 0.006;
      addLathe(b, 0, hc, [0.842, 0.856, 0.878, 0.906, 0.936, 0.964, 0.988, 1.006, 1.018], [0.094, 0.106, 0.116, 0.121, 0.121, 0.113, 0.096, 0.066, 0.024], 20,
        function (r, z, t, j) {
          var a = j / 20 * TAU, sa = Math.sin(a), ca = Math.cos(a);
          var k = 0.60 + 0.40 * clamp01(sa * 0.8 + 0.3) + 0.10 * t;
          var c = mul(mix(STD, STL, clamp01(0.20 + 0.55 * t * (0.5 + 0.5 * sa))), k);
          // 头盔中脊高光
          if (Math.abs(ca) < 0.14 && sa > 0) c = mix(c, STH, 0.45);
          return c;
        }, M_STEEL);
      // 眉脊（横跨额头的弧形护条）
      for (i = -3; i <= 3; i++) {
        var bx = i * 0.03, byy = hc + Math.sqrt(Math.max(0.001, 0.125 * 0.125 - bx * bx));
        addBox(b, bx - 0.017, bx + 0.017, byy - 0.012, byy + 0.022 - Math.abs(i) * 0.002, 0.914 - Math.abs(i) * 0.001, 0.936 - Math.abs(i) * 0.002, { all: STL, top: STH, py: STL, bottom: STD }, M_STEEL);
      }
      // 面甲（前突的护面，带尖喙）
      addHexa(b,
        [[-0.066, hc + 0.074, 0.868], [0.066, hc + 0.074, 0.868], [0.070, hc + 0.058, 0.846], [-0.070, hc + 0.058, 0.846]],
        [[-0.052, hc + 0.132, 0.882], [0.052, hc + 0.132, 0.882], [0.060, hc + 0.098, 0.908], [-0.060, hc + 0.098, 0.908]],
        [86, 94, 116], [150, 160, 184], M_STEEL);
      // 面甲尖喙（中脊）
      addHexa(b, [[-0.010, hc + 0.126, 0.876], [0.010, hc + 0.126, 0.876], [0.010, hc + 0.104, 0.842], [-0.010, hc + 0.104, 0.842]],
        [[-0.006, hc + 0.162, 0.862], [0.006, hc + 0.162, 0.862], [0.008, hc + 0.124, 0.842], [-0.008, hc + 0.124, 0.842]],
        [130, 140, 164], STH, M_STEEL);
      // 观察缝 + 发光眼
      addBox(b, -0.058, 0.058, hc + 0.104, hc + 0.124, 0.895, 0.907, { all: [8, 8, 12] }, M_BLACK);
      [-1, 1].forEach(function (s) {
        addSphere(b, s * 0.028, hc + 0.116, 0.901, 0.014, 0.010, 0.007, 10, 5, function () { return EYE; }, M_GLOW);
        addSphere(b, s * 0.028, hc + 0.109, 0.901, 0.019, 0.012, 0.011, 10, 5, function () { return [120, 52, 20]; }, M_GLOW);
      });
      // 护颊（两侧向下包住下颌）
      [-1, 1].forEach(function (s) {
        addHexa(b, [[s * 0.096, hc + 0.02, 0.842], [s * 0.058, hc + 0.082, 0.842], [s * 0.050, hc + 0.072, 0.862], [s * 0.088, hc + 0.016, 0.862]],
          [[s * 0.088, hc + 0.012, 0.905], [s * 0.05, hc + 0.09, 0.9], [s * 0.046, hc + 0.082, 0.918], [s * 0.082, hc + 0.014, 0.918]],
          [84, 92, 112], [168, 178, 202], M_STEEL);
      });
      // 颌甲（面甲下方到护颈的过渡）
      addHexa(b, [[-0.06, hc + 0.084, 0.846], [0.06, hc + 0.084, 0.846], [0.08, hc + 0.02, 0.836], [-0.08, hc + 0.02, 0.836]],
        [[-0.068, hc + 0.066, 0.868], [0.068, hc + 0.066, 0.868], [0.092, hc + 0.03, 0.862], [-0.092, hc + 0.03, 0.862]],
        [64, 72, 92], [96, 104, 126], M_METAL);
      /* 面甲呼吸缝（每侧三条黑色窄缝）+ 护颊金铆钉 + 侧铆钉 + 眉心金饰钉与红宝石 */
      [-1, 1].forEach(function (s) {
        for (i = 0; i < 3; i++) {
          var vx2 = s * (0.026 + i * 0.016);
          addBox(b, vx2 - 0.0036, vx2 + 0.0036, hc + 0.058, hc + 0.080, 0.851, 0.862, { all: [8, 8, 12], top: [20, 20, 28] }, M_BLACK);
        }
        addSphere(b, s * 0.091, hc + 0.050, 0.887, 0.0075, 0.0075, 0.0075, 8, 5, function () { return GOLDL; }, M_GOLD);
        addSphere(b, s * 0.083, hc + 0.070, 0.874, 0.0065, 0.0065, 0.0065, 8, 5, function () { return GOLDL; }, M_GOLD);
        addSphere(b, s * 0.078, hc + 0.066, 0.905, 0.0075, 0.0075, 0.0075, 8, 5, function () { return STH; }, M_STEEL);
        addSphere(b, s * 0.070, hc + 0.076, 0.922, 0.007, 0.007, 0.007, 8, 5, function () { return GOLDL; }, M_GOLD);
      });
      addGem(b, 0, 0.925, 0.016, 0.022, 0.121, 0.137, GOLDD, GOLDL, M_GOLD);
      addSphere(b, 0, 0.135, 0.925, 0.008, 0.006, 0.009, 8, 5, function () { return [232, 74, 40]; }, M_GLOW);
      /* 后颈立领甲（护住后脑下方）+ 金边 */
      arcPlate(b, -Math.PI / 2, 0.78, 0.858, 0.806, 0.122, 0.142, 0.014, mix(STD, ST, 0.55), DKM, M_STEEL, 0.04, 6);
      arcPlate(b, -Math.PI / 2, 0.80, 0.865, 0.853, 0.118, 0.126, 0.009, GOLDL, GOLD, M_GOLD, 0.04, 6);
      addTorus(b, 0, 0.004, 0.860, 0.088, 0.0065, 18, 4, function (a) { return Math.sin(a * TAU) > -0.2 ? GOLD : GOLDD; }, M_GOLD, 'xy');

      // 头盔顶冠（金座 + 红色羽饰脊，前后 6 段）
      addLathe(b, 0, hc, [1.012, 1.02, 1.034], [0.036, 0.030, 0.016], 12, function () { return GOLD; }, M_GOLD);
      for (i = 0; i < 6; i++) {
        var fy = -0.095 + i * 0.032, fh = 0.034 + Math.sin((i + 0.6) / 6.6 * Math.PI) * 0.04;
        var fz = 1.022 - Math.abs(fy - 0.0) * 0.16;
        addHexa(b,
          [[-0.008, fy + 0.004, fz], [0.008, fy + 0.004, fz], [0.008, fy + 0.03, fz - 0.004], [-0.008, fy + 0.03, fz - 0.004]],
          [[-0.005, fy + 0.008, fz + fh * 0.5], [0.005, fy + 0.008, fz + fh * 0.5], [0.005, fy + 0.026, fz + fh * 0.42], [-0.005, fy + 0.026, fz + fh * 0.42]],
          CLOTHD, mix(CLOTH, CLOTHL, 0.3 + 0.12 * i), M_CLOTH);
      }
      // 头盔两侧金翼饰
      [-1, 1].forEach(function (s) {
        addHexa(b, [[s * 0.112, -0.03, 0.892], [s * 0.118, 0.022, 0.886], [s * 0.104, 0.03, 0.916], [s * 0.10, -0.03, 0.93]],
          [[s * 0.132, -0.022, 0.94], [s * 0.14, 0.024, 0.93], [s * 0.122, 0.03, 0.968], [s * 0.116, -0.03, 0.985]],
          mix(GOLDD, GOLD, 0.55), GOLDL, M_GOLD);
        addSphere(b, s * 0.108, 0.006, 0.91, 0.012, 0.012, 0.012, 8, 5, function () { return [230, 70, 40]; }, M_GLOW);
      });
      parts.body = finish(b);
    })();

    /* --- 腿（枢轴在髋部：大腿 + 膝甲 + 胫甲 + 铁靴） --- */
    function makeLeg() {
      var b = new B();
      // 大腿甲
      addLathe(b, 0, 0, [0.035, 0.0, -0.06, -0.12, -0.175, -0.215], [0.062, 0.072, 0.080, 0.078, 0.072, 0.066], 16,
        function (r, z, t, j) { var sa = Math.sin(j / 16 * TAU); return mul(mix(DKM, [128, 138, 162], 0.22 + 0.42 * t + 0.22 * Math.max(0, sa)), 0.74 + 0.26 * Math.max(0, sa)); }, M_METAL);
      // 大腿外侧护片
      arcPlate(b, 0.2, 0.5, 0.0, -0.16, 0.082, 0.075, 0.014, mix(STD, ST, 0.7), mix(STD, ST, 0.4), M_STEEL, 0.05, 2);
      // 护膝（带中脊 + 金钉）
      addSphere(b, 0, 0.014, -0.232, 0.072, 0.080, 0.076, 16, 8, function (t, a, sl) {
        return mix(STD, STH, clamp01(0.08 + 0.62 * Math.max(0, sl * 0.6 + 0.42)));
      }, M_STEEL);
      addTube(b, [0, 0.092, -0.262], [0, 0.088, -0.2], 0.010, 0.008, 8, function (ii) { return ii ? STH : STL; }, M_STEEL, false);
      addSphere(b, 0, 0.094, -0.232, 0.013, 0.010, 0.013, 8, 5, function () { return GOLDL; }, M_GOLD);
      // 胫甲
      addLathe(b, 0, 0, [-0.258, -0.275, -0.31, -0.355, -0.40, -0.44, -0.462], [0.068, 0.072, 0.074, 0.069, 0.062, 0.058, 0.060], 16,
        function (r, z, t, j) { var sa = Math.sin(j / 16 * TAU); return mul(mix(DKM2, ST, 0.22 + 0.38 * t + 0.28 * Math.max(0, sa)), 0.72 + 0.28 * Math.max(0, sa)); }, M_METAL);
      addTube(b, [0, 0.072, -0.268], [0, 0.06, -0.452], 0.012, 0.011, 8, function (ii) { return ii ? [150, 160, 184] : STH; }, M_STEEL, false);
      addTorus(b, 0, 0, -0.27, 0.070, 0.008, 16, 4, function () { return GOLD; }, M_GOLD, 'xy');
      addTorus(b, 0, 0, -0.448, 0.060, 0.008, 16, 4, function () { return GOLD; }, M_GOLD, 'xy');
      // 铁靴（靴筒 + 甲片 + 圆头 + 金扣）
      addLathe(b, 0, 0.004, [-0.478, -0.468, -0.452], [0.064, 0.068, 0.064], 14, function (r, z, t) { return mix(DKM2, DKM, 0.4 + 0.4 * t); }, M_DARK);
      addHexa(b, [[-0.058, -0.072, -0.476], [0.058, -0.072, -0.476], [0.064, 0.09, -0.476], [-0.064, 0.09, -0.476]],
        [[-0.058, -0.07, -0.432], [0.058, -0.07, -0.432], [0.054, 0.072, -0.424], [-0.054, 0.072, -0.424]],
        [26, 28, 38], [78, 86, 106], M_METAL);
      addSphere(b, 0, 0.096, -0.448, 0.058, 0.058, 0.036, 14, 7, function (t, a, sl) {
        return mix(DKM, STL, clamp01(0.15 + 0.6 * Math.max(0, sl * 0.6 + 0.4)));
      }, M_STEEL);
      addBox(b, -0.05, 0.05, 0.056, 0.084, -0.476, -0.436, { all: [96, 104, 126], top: [176, 186, 210], px: STD, nx: STD }, M_STEEL);
      addBox(b, -0.016, 0.016, 0.098, 0.112, -0.43, -0.412, { all: GOLD, top: GOLDL }, M_GOLD);
      return finish(b);
    }
    parts.leg = makeLeg();

    /* --- 持剑臂（枢轴在右肩；上臂甲 + 肘甲 + 护腕 + 铁手套 + 符文巨剑） --- */
    (function () {
      var b = new B();
      // 肩关节球
      addSphere(b, 0, 0, 0.0, 0.060, 0.064, 0.062, 14, 7, function (t, a, sl) { return mix(DKM, ST, 0.3 + 0.5 * clamp01(sl * 0.5 + 0.5)); }, M_METAL);
      // 上臂甲
      addLathe(b, 0, 0, [0.02, -0.03, -0.09, -0.15, -0.205, -0.245], [0.056, 0.064, 0.060, 0.055, 0.052, 0.054], 14,
        function (r, z, t, j) { var sa = Math.sin(j / 14 * TAU); return mul(mix(DKM, ST, 0.25 + 0.32 * t + 0.2 * Math.max(0, sa)), 0.74 + 0.26 * Math.max(0, sa)); }, M_METAL);
      // 肘甲（带肘刺）
      addSphere(b, 0, 0.004, -0.262, 0.064, 0.068, 0.064, 14, 7, function (t, a, sl) { return mix(DKM, STH, clamp01(0.1 + 0.6 * Math.max(0, sl * 0.5 + 0.45))); }, M_STEEL);
      addLathe(b, 0, -0.056, [-0.262, -0.3, -0.325], [0.03, 0.016, 0.002], 8, function (r, z, t) { return mix(STD, STL, t); }, M_STEEL);
      // 前臂（护腕，略向前）
      addTube(b, [0, 0.004, -0.268], [0, 0.07, -0.418], 0.058, 0.050, 14, function (ii, j) {
        var ca = Math.cos(j / 14 * TAU); var k = 0.72 + 0.28 * Math.max(0, 0.5 + 0.5 * ca);
        return mul(mix(DKM, [146, 156, 180], ii ? 0.78 : 0.42), k);
      }, M_METAL);
      addTorus(b, 0, 0.062, -0.408, 0.052, 0.009, 14, 4, function () { return GOLD; }, M_GOLD, 'xy');
      // 铁手套（拳 + 指节甲 + 拇指）
      addSphere(b, 0, 0.086, -0.452, 0.050, 0.062, 0.058, 14, 8, function (t, a, sl) { return mix(DKM, STL, clamp01(0.15 + 0.58 * Math.max(0, sl * 0.5 + 0.42))); }, M_STEEL);
      for (i = 0; i < 4; i++) {
        var kx = -0.036 + i * 0.024;
        addSphere(b, kx, 0.132, -0.466, 0.014, 0.02, 0.016, 8, 5, function () { return [168, 178, 202]; }, M_STEEL);
      }
      addSphere(b, -0.048, 0.112, -0.44, 0.018, 0.03, 0.022, 8, 5, function () { return ST; }, M_STEEL);

      // ---- 巨剑：剑柄 + 配重球 + 十字护手 + 倒角刃（6 段）+ 血槽 + 发光符文 ----
      var hx = 0, hy = 0.094, hz = -0.452, dY = 0.50, dZ = 0.866;  // 剑轴方向（前上 60°）
      function along(s, offY) { return [hx, hy + dY * s - dZ * (offY || 0), hz + dZ * s + dY * (offY || 0)]; }
      // 握柄（皮革缠绕：交替色环）
      addTube(b, along(-0.085), along(0.085), 0.017, 0.016, 10, function (ii, j) { return (Math.floor(j / 10 * 6) % 2) ? [64, 42, 26] : LEATH; }, M_LEATHER, true, [46, 34, 26]);
      // 配重球（金）
      addSphere(b, along(-0.108)[0], along(-0.108)[1], along(-0.108)[2], 0.03, 0.03, 0.03, 12, 7, function (t, a, sl) { return mix(GOLDD, GOLDL, clamp01(0.3 + 0.6 * (sl * 0.5 + 0.5))); }, M_GOLD);
      // 十字护手（横杆 + 两端金球 + 中心宝石）
      var gc = along(0.1);
      addTube(b, [gc[0] - 0.1, gc[1] - dZ * 0.012, gc[2] + dY * 0.012], [gc[0] + 0.1, gc[1] - dZ * 0.012, gc[2] + dY * 0.012], 0.014, 0.014, 10, function (ii, j) { return ii ? STL : GOLD; }, M_GOLD, true, GOLD);
      addSphere(b, gc[0] + 0.104, gc[1] - dZ * 0.012, gc[2] + dY * 0.012, 0.024, 0.024, 0.024, 10, 6, function () { return GOLDL; }, M_GOLD);
      addSphere(b, gc[0] - 0.104, gc[1] - dZ * 0.012, gc[2] + dY * 0.012, 0.024, 0.024, 0.024, 10, 6, function () { return GOLDL; }, M_GOLD);
      addSphere(b, gc[0], gc[1] + 0.012, gc[2] + 0.006, 0.018, 0.016, 0.018, 10, 6, function () { return [255, 140, 56]; }, M_GLOW);
      // 剑身：六段菱形截面（宽→窄→尖），正面/背面/两侧刃口分面着色，倒角高光
      var segs = [
        [0.118, 0.050, 0.0145],
        [0.24, 0.048, 0.0140],
        [0.38, 0.044, 0.0125],
        [0.52, 0.039, 0.0105],
        [0.64, 0.031, 0.0080],
        [0.72, 0.019, 0.0055],
        [0.775, 0.002, 0.0018]
      ];
      function thAt(sv) {
        for (var q = 0; q < segs.length - 1; q++) {
          if (sv <= segs[q + 1][0]) { var u = (sv - segs[q][0]) / (segs[q + 1][0] - segs[q][0]); return segs[q][2] + (segs[q + 1][2] - segs[q][2]) * clamp01(u); }
        }
        return 0.002;
      }
      function ringPts(sv, hw, th) {
        var cy = hy + dY * sv, cz = hz + dZ * sv;
        return {
          fl: [-hw, cy + dZ * th, cz - dY * th], fr: [hw, cy + dZ * th, cz - dY * th],
          bl: [-hw, cy - dZ * th, cz + dY * th], br: [hw, cy - dZ * th, cz + dY * th]
        };
      }
      for (i = 0; i < segs.length - 1; i++) {
        var s0 = segs[i], s1 = segs[i + 1];
        var k0 = i / (segs.length - 1), k1 = (i + 1) / (segs.length - 1);
        var r0 = ringPts(s0[0], s0[1], s0[2]), r1 = ringPts(s1[0], s1[1], s1[2]);
        var f0 = mix([88, 98, 122], [170, 182, 210], k0), f1 = mix([88, 98, 122], [170, 182, 210], k1);
        var e0 = mix([152, 164, 192], [244, 248, 255], k0), e1 = mix([152, 164, 192], [244, 248, 255], k1);
        var d0 = mix([42, 50, 70], [102, 112, 138], k0), d1 = mix([42, 50, 70], [102, 112, 138], k1);
        // 面向镜头的剑面（中调钢色，向剑尖渐亮）
        b.quad(r0.fr, r0.fl, r1.fl, r1.fr, f0, f0, f1, f1, M_STEEL);
        // 背面（暗）
        b.quad(r0.bl, r0.br, r1.br, r1.bl, d0, d0, d1, d1, M_METAL);
        // 右侧刃口 / 左侧刃口（窄倒角，最亮）
        b.quad(r0.br, r0.fr, r1.fr, r1.br, e0, e0, e1, e1, M_STEEL);
        b.quad(r0.fl, r0.bl, r1.bl, r1.fl, e0, mul(e0, 0.84), mul(e1, 0.84), e1, M_STEEL);
      }
      // 血槽（贴在剑面上的深色细槽）+ 三枚菱形发光符文
      function onFace(sv, x, extra) {
        var t = thAt(sv) + 0.0016 + (extra || 0);
        return [x, hy + dY * sv + dZ * t, hz + dZ * sv - dY * t];
      }
      var gs = [0.15, 0.24, 0.38, 0.52, 0.60];
      for (i = 0; i < gs.length - 1; i++) {
        var g0 = gs[i], g1 = gs[i + 1];
        b.quad(onFace(g0, 0.0062), onFace(g0, -0.0062), onFace(g1, -0.0062), onFace(g1, 0.0062), [26, 32, 46], [26, 32, 46], [44, 52, 70], [44, 52, 70], M_METAL);
      }
      var runeC = [0.205, 0.315, 0.425];
      for (i = 0; i < runeC.length; i++) {
        (function (rc) {
          var hw = 0.0105, hl = 0.040;
          var bot = [onFace(rc - hl, 0, 0.0006), onFace(rc, hw, 0.0006), onFace(rc + hl, 0, 0.0006), onFace(rc, -hw, 0.0006)];
          var top = [onFace(rc - hl * 0.42, 0, 0.0042), onFace(rc, hw * 0.36, 0.0042), onFace(rc + hl * 0.42, 0, 0.0042), onFace(rc, -hw * 0.36, 0.0042)];
          addHexa(b, bot, top, [176, 68, 26], [255, 172, 88], M_GLOW);
        })(runeC[i]);
      }
      parts.armSword = finish(b);
    })();

    /* --- 持盾臂（枢轴在左肩；圆盾朝前，盾面为穹顶 + 十字纹章 + 金凸 + 宝石） --- */
    (function () {
      var b = new B();
      addSphere(b, 0, 0, 0.0, 0.060, 0.064, 0.062, 14, 7, function (t, a, sl) { return mix(DKM, ST, 0.3 + 0.5 * clamp01(sl * 0.5 + 0.5)); }, M_METAL);
      addLathe(b, 0, 0, [0.02, -0.03, -0.09, -0.15, -0.205, -0.245], [0.056, 0.064, 0.060, 0.055, 0.052, 0.054], 14,
        function (r, z, t, j) { var sa = Math.sin(j / 14 * TAU); return mul(mix(DKM, ST, 0.25 + 0.32 * t + 0.2 * Math.max(0, sa)), 0.74 + 0.26 * Math.max(0, sa)); }, M_METAL);
      addSphere(b, 0, 0.004, -0.262, 0.064, 0.068, 0.064, 14, 7, function (t, a, sl) { return mix(DKM, STH, clamp01(0.1 + 0.6 * Math.max(0, sl * 0.5 + 0.45))); }, M_STEEL);
      addTube(b, [0, 0.004, -0.268], [0, 0.085, -0.352], 0.058, 0.052, 14, function (ii, j) {
        var ca = Math.cos(j / 14 * TAU); return mul(mix(DKM, [146, 156, 180], ii ? 0.78 : 0.42), 0.72 + 0.28 * Math.max(0, 0.5 + 0.5 * ca));
      }, M_METAL);
      addSphere(b, 0, 0.1, -0.372, 0.052, 0.062, 0.058, 14, 8, function (t, a, sl) { return mix(DKM, STL, clamp01(0.15 + 0.58 * Math.max(0, sl * 0.5 + 0.42))); }, M_STEEL);

      // 圆盾几何：中心 (0, sy, sz)，穹顶朝 +y
      var sy = 0.148, sz = -0.378, R = 0.172, seg = 24;
      var rings = [0.0, 0.022, 0.048, 0.076, 0.104, 0.130, 0.152, R];
      function domeY(r) { var k = r / R; return sy + 0.062 * Math.pow(Math.max(0, 1 - k * k), 0.62) - 0.007 * k; }
      function plateCol(x, z) {
        // 十字纹章（金） + 外圈钢面 + 高光
        var ax = Math.abs(x), az = Math.abs(z - sz);
        var inCross = (ax < 0.026 && az < 0.125) || (az < 0.024 && ax < 0.108);
        var rr = Math.sqrt(x * x + az * az);
        if (rr < 0.05) return [196, 164, 96];
        if (rr > 0.148) return [100, 110, 134];
        var q1 = (x > 0) !== (z - sz > 0);
        var c1 = q1 ? [84, 94, 120] : [58, 66, 88];
        return mix(c1, [150, 160, 186], clamp01(0.5 - rr * 2.4) * 0.5);
      }
      function makeRing(r) {
        var arr = [], yy = domeY(r);
        for (var k = 0; k < seg; k++) {
          var a = k / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
          var x = ca * r, z = sz + sa * r;
          // 法线：穹顶倾斜近似
          var slope = r > 0.001 ? (domeY(Math.max(0, r - 0.004)) - domeY(Math.min(R, r + 0.004))) / 0.008 : 0;
          var nl = Math.sqrt(1 + slope * slope);
          arr.push(b.vert(x, yy, z, ca * slope / nl * 0.85, 1 / nl, sa * slope / nl * 0.85, plateCol(x, z)));
        }
        return arr;
      }
      var cIdx = b.vert(0, domeY(0), sz, 0, 1, 0, [238, 206, 126]);
      var rg = rings.slice(1).map(makeRing);
      for (j = 0; j < seg; j++) {
        var j1 = (j + 1) % seg;
        b.face(cIdx, rg[0][j], rg[0][j1], M_STEEL);
        for (var ri = 0; ri < rg.length - 1; ri++) {
          b.face(rg[ri][j], rg[ri][j1], rg[ri + 1][j1], ri < 2 ? M_STEEL : M_METAL);
          b.face(rg[ri][j], rg[ri + 1][j1], rg[ri + 1][j], ri < 2 ? M_STEEL : M_METAL);
        }
      }
      /* 金色十字纹章：贴穹顶的浮雕网格（几何体，边缘清晰） */
      function domePatch(x0, x1, z0, z1, nx, nz, colFn, lift, mat) {
        var gv = [], ix, iz;
        for (iz = 0; iz <= nz; iz++) {
          for (ix = 0; ix <= nx; ix++) {
            var qx = x0 + (x1 - x0) * ix / nx, qz = z0 + (z1 - z0) * iz / nz;
            var dr = Math.sqrt(qx * qx + (qz - sz) * (qz - sz));
            var yy = domeY(dr) + lift;
            var slp = (domeY(Math.max(0, dr - 0.004)) - domeY(Math.min(R, dr + 0.004))) / 0.008 * 0.92;
            var nxr = dr > 0.001 ? qx / dr : 0, nzr = dr > 0.001 ? (qz - sz) / dr : 0;
            var nlr = Math.sqrt(1 + slp * slp);
            gv.push(b.vert(qx, yy, qz, nxr * slp / nlr, 1 / nlr, nzr * slp / nlr, colFn(qx, qz)));
          }
        }
        for (iz = 0; iz < nz; iz++) {
          for (ix = 0; ix < nx; ix++) {
            var i00 = iz * (nx + 1) + ix, i10 = i00 + 1, i01 = i00 + nx + 1, i11 = i01 + 1;
            b.face(gv[i00], gv[i10], gv[i11], mat);
            b.face(gv[i00], gv[i11], gv[i01], mat);
          }
        }
      }
      // 竖条（沿 z，略带中脊高光）
      domePatch(-0.025, 0.025, sz - 0.128, sz - 0.026, 4, 10, function (x, z) {
        return mix([164, 124, 58], [248, 214, 134], clamp01(1 - Math.abs(x) / 0.025) * 0.85);
      }, 0.0075, M_GOLD);
      domePatch(-0.025, 0.025, sz + 0.026, sz + 0.128, 4, 10, function (x, z) {
        return mix([164, 124, 58], [248, 214, 134], clamp01(1 - Math.abs(x) / 0.025) * 0.85);
      }, 0.0075, M_GOLD);
      // 横条（沿 x）
      domePatch(-0.108, -0.027, sz - 0.023, sz + 0.023, 10, 4, function (x, z) {
        return mix([150, 112, 52], [240, 206, 126], clamp01(1 - Math.abs(z - sz) / 0.023) * 0.85);
      }, 0.0075, M_GOLD);
      domePatch(0.027, 0.108, sz - 0.023, sz + 0.023, 10, 4, function (x, z) {
        return mix([150, 112, 52], [240, 206, 126], clamp01(1 - Math.abs(z - sz) / 0.023) * 0.85);
      }, 0.0075, M_GOLD);

      // 盾背（内凹圆盘，暗色）
      var bk = b.vert(0, sy - 0.014, sz, 0, -1, 0, [30, 34, 46]);
      var bkR = [];
      for (j = 0; j < seg; j++) { var a2 = j / seg * TAU; bkR.push(b.vert(Math.cos(a2) * R, sy - 0.014, sz + Math.sin(a2) * R, 0, -1, 0, [30, 34, 46])); }
      for (j = 0; j < seg; j++) b.face(bk, bkR[j], bkR[(j + 1) % seg], M_DARK);
      // 盾缘金环 + 内圈钢环 + 铆钉
      addTorus(b, 0, sy - 0.004, sz, R + 0.002, 0.014, 24, 6, function (a, bb) { return mix(GOLDD, GOLDL, clamp01(0.35 + 0.45 * Math.sin(bb * TAU) + 0.2 * Math.sin(a * TAU * 6))); }, M_GOLD, 'xz');
      addTorus(b, 0, sy + 0.006, sz, 0.148, 0.006, 24, 4, function () { return [176, 186, 210]; }, M_STEEL, 'xz');
      for (j = 0; j < 12; j++) {
        var a3 = (j + 0.5) / 12 * TAU;
        addSphere(b, Math.cos(a3) * 0.160, domeY(0.160) + 0.004, sz + Math.sin(a3) * 0.160, 0.0085, 0.007, 0.0085, 7, 4, function () { return [232, 236, 248]; }, M_STEEL);
      }
      // 盾心金凸 + 宝石
      addSphere(b, 0, domeY(0.028) + 0.006, sz, 0.036, 0.024, 0.036, 14, 7, function (t, a, sl) { return mix(GOLDD, GOLDL, clamp01(0.25 + 0.65 * (sl * 0.5 + 0.5))); }, M_GOLD);
      addSphere(b, 0, domeY(0.028) + 0.024, sz, 0.02, 0.014, 0.02, 10, 6, function () { return [255, 150, 62]; }, M_GLOW);
      addTorus(b, 0, domeY(0.028) + 0.02, sz, 0.03, 0.006, 14, 4, function () { return GOLD; }, M_GOLD, 'xz');
      parts.armShield = finish(b);
    })();

    return parts;
  }

  /* ======================================================================
     秘法术士（高精度）：几何褶皱长袍 / 金边披肩 / 兜帽虚空 / 骨爪持杖 / 悬浮法球
     ====================================================================== */
  function buildMage() {
    var ROBE = [78, 50, 144], ROBEL = [122, 86, 196], ROBED = [30, 18, 62], ROBE2 = [56, 36, 106];
    var TRIM = [198, 156, 80], TRIML = [250, 220, 140], TRIMD = [100, 74, 36];
    var BONE = [186, 176, 168], BONED = [96, 88, 90], BONEL = [226, 220, 212];
    var GLOWC = [150, 104, 255], GLOWL = [222, 200, 255], GLOWD = [64, 34, 150];
    var WOOD = [88, 56, 34], WOODL = [146, 98, 58], WOODD = [36, 22, 14];
    var VOID = [8, 6, 16];
    var parts = {}, i, j;

    /* --- 躯干：褶袍 + 前襟法带 + 绳腰带 + 披肩 + 坠饰 + 兜帽 --- */
    (function () {
      var b = new B();
      /* 长袍下摆（钟形，7 道几何深褶，下缘金边） */
      pleatLathe(b, 0, 0, [0.03, 0.07, 0.125, 0.19, 0.265, 0.34, 0.41, 0.47, 0.52, 0.565, 0.605], [0.262, 0.250, 0.232, 0.212, 0.192, 0.174, 0.160, 0.150, 0.150, 0.156, 0.162], 24, 0.056, 7, 0.5, 1.8,
        function (r, z, t, jj, a) {
          var fold = 0.5 + 0.5 * Math.sin(a * 7 + t * 1.8 + 0.5);
          var base = mix(ROBED, ROBEL, 0.18 + 0.62 * fold * (0.40 + 0.60 * t));
          if (t < 0.035) base = mix(base, TRIMD, 0.80);
          else if (t < 0.075) base = mix(base, TRIM, 0.62);
          if (t > 0.93) base = mul(base, 0.82);
          return base;
        }, M_CLOTH);
      /* 前襟法带（深紫底 + 两侧金边 + 四枚金扣） */
      arcPlate(b, Math.PI / 2, 0.185, 0.60, 0.045, 0.176, 0.272, 0.010, ROBE2, mul(ROBE2, 0.55), M_CLOTH, 0.05, 5);
      arcPlate(b, Math.PI / 2 - 0.20, 0.026, 0.60, 0.045, 0.180, 0.276, 0.012, TRIM, TRIMD, M_BRASS, 0.04, 2);
      arcPlate(b, Math.PI / 2 + 0.20, 0.026, 0.60, 0.045, 0.180, 0.276, 0.012, TRIM, TRIMD, M_BRASS, 0.04, 2);
      for (i = 0; i < 4; i++) {
        var bz = 0.50 - i * 0.115, byy = 0.158 + i * 0.016;
        addSphere(b, 0, byy, bz, 0.015, 0.012, 0.017, 8, 5, function (t2) { return mix(TRIM, TRIML, 0.3 + 0.5 * t2); }, M_GOLD);
      }
      /* 绳腰带（双股绳 + 前结 + 垂穗） */
      addTorus(b, 0, 0, 0.452, 0.157, 0.013, 22, 5, function (a, bb) { return mix([96, 70, 38], [212, 170, 96], 0.45 + 0.5 * Math.sin(bb * TAU)); }, M_BRASS, 'xy');
      addTorus(b, 0, 0, 0.474, 0.158, 0.012, 22, 5, function (a, bb) { return mix([86, 62, 34], [196, 156, 88], 0.45 + 0.5 * Math.sin(bb * TAU + 1.4)); }, M_BRASS, 'xy');
      addSphere(b, 0, 0.164, 0.463, 0.030, 0.026, 0.030, 10, 6, function (t2) { return mix(TRIMD, TRIML, 0.3 + 0.5 * t2); }, M_GOLD);
      addTube(b, [0.012, 0.17, 0.45], [0.028, 0.182, 0.335], 0.011, 0.009, 7, function (ii, jj) { return (jj % 2) ? TRIM : TRIMD; }, M_BRASS, true, TRIMD);
      addTube(b, [-0.012, 0.17, 0.45], [-0.032, 0.184, 0.355], 0.011, 0.009, 7, function (ii, jj) { return (jj % 2) ? TRIM : TRIMD; }, M_BRASS, true, TRIMD);
      addLathe(b, 0.029, 0.182, [0.29, 0.30, 0.31, 0.325, 0.338], [0.008, 0.017, 0.019, 0.015, 0.006], 8, function (r, z, t2) { return mix(TRIMD, TRIM, 0.3 + 0.6 * t2); }, M_BRASS);
      addLathe(b, -0.033, 0.184, [0.31, 0.32, 0.33, 0.342, 0.354], [0.008, 0.016, 0.018, 0.014, 0.006], 8, function (r, z, t2) { return mix(TRIMD, TRIM, 0.3 + 0.6 * t2); }, M_BRASS);

      /* 披肩（短斗篷：9 道褶，下缘金边，盖住双肩） */
      pleatLathe(b, 0, 0, [0.60, 0.632, 0.668, 0.704, 0.738, 0.768, 0.790, 0.802], [0.276, 0.268, 0.252, 0.226, 0.190, 0.148, 0.112, 0.092], 24, 0.050, 9, 0.9, 1.1,
        function (r, z, t, jj, a) {
          var fold = 0.5 + 0.5 * Math.sin(a * 9 + t * 1.1 + 0.9);
          var base = mix(ROBED, ROBEL, 0.16 + 0.58 * fold * (0.35 + 0.55 * (1 - t)));
          if (t < 0.05) base = mix(base, TRIM, 0.72);
          else if (t < 0.09) base = mix(base, TRIMD, 0.45);
          if (t > 0.85) base = mix(base, ROBE2, 0.35);
          return base;
        }, M_CLOTH);
      /* 披肩前扣（金色胸针 + 紫宝石） */
      addSphere(b, 0, 0.232, 0.665, 0.034, 0.022, 0.036, 12, 6, function (t2, a2, sl) { return mix(TRIMD, TRIML, clamp01(0.25 + 0.6 * (sl * 0.5 + 0.5))); }, M_GOLD);
      addGem(b, 0, 0.665, 0.017, 0.024, 0.246, 0.262, GLOWC, GLOWL, M_GLOW);
      addTorus(b, 0, 0.238, 0.665, 0.036, 0.007, 16, 4, function (a, bb) { return mix(TRIM, TRIML, 0.4 + 0.5 * Math.sin(bb * TAU)); }, M_GOLD, 'xz');

      /* 胸前符文坠饰（双链 + 金托 + 发光宝石） */
      [-1, 1].forEach(function (sx) {
        addTube(b, [sx * 0.07, 0.176, 0.60], [0, 0.186, 0.548], 0.008, 0.008, 6, function (ii, jj) { return (jj % 2) ? TRIM : TRIML; }, M_BRASS, false);
      });
      addGem(b, 0, 0.535, 0.034, 0.052, 0.166, 0.186, TRIM, TRIML, M_GOLD);
      addGem(b, 0, 0.535, 0.018, 0.032, 0.180, 0.198, GLOWC, GLOWL, M_GLOW);
      addTorus(b, 0, 0.176, 0.556, 0.026, 0.007, 14, 4, function () { return TRIM; }, M_GOLD, 'xy');

      /* ---- 兜帽：外壳（带开口）+ 虚空内衬 + 双眼 + 金边帽口 + 三段弯曲尖顶 ---- */
      var hx = 0, hy = -0.025, hz = 0.886, hrx = 0.132, hry = 0.154, hrz = 0.162;
      addSphere(b, hx, hy, hz, hrx, hry, hrz, 22, 13, function (t2, a2, sl) {
        var front = Math.sin(a2), side = Math.cos(a2);
        var inWin = front > 0.70 && sl < 0.50 && sl > -0.80;
        if (inWin) {
          var edge = Math.min(1, (front - 0.70) / 0.22) * Math.min(1, (0.50 - sl) / 0.22 + 0.25) * Math.min(1, (sl + 0.80) / 0.22 + 0.25);
          return mix([30, 18, 58], VOID, clamp01(edge * 1.15));
        }
        var fold = 0.5 + 0.5 * Math.sin(a2 * 6 + sl * 5 + 0.7);
        var c = mix(ROBED, ROBEL, 0.16 + 0.50 * fold * (0.42 + 0.36 * (sl * 0.5 + 0.5)));
        // 靠近开口的一圈织出金边
        var nearRim = front > 0.42 && front <= 0.70 && sl < 0.62 && sl > -0.88;
        if (nearRim) c = mix(c, TRIM, 0.50 + 0.25 * clamp01((front - 0.42) / 0.22));
        if (sl > 0.62) c = mix(c, ROBE2, 0.45 * clamp01((sl - 0.62) / 0.3));
        if (sl < -0.86) c = mul(c, 0.70);
        return c;
      }, M_CLOTH);
      /* 虚空内衬 */
      addSphere(b, 0, 0.036, 0.878, 0.090, 0.096, 0.104, 14, 8, function (t2, a2, sl) {
        return mix([18, 11, 38], [4, 3, 9], clamp01(sl * 0.5 + 0.55));
      }, M_BLACK);
      /* 双眼（双层：外层暗紫晕 + 内核亮紫） */
      [-1, 1].forEach(function (sx) {
        addSphere(b, sx * 0.037, 0.114, 0.884 - 0.004 * sx * sx, 0.024, 0.020, 0.014, 10, 6, function () { return [96, 56, 200]; }, M_GLOW);
        addSphere(b, sx * 0.037, 0.124, 0.886, 0.015, 0.012, 0.0085, 10, 6, function () { return GLOWL; }, M_GLOW);
        addSphere(b, sx * 0.037, 0.131, 0.887, 0.007, 0.005, 0.004, 8, 5, function () { return [246, 240, 255]; }, M_GLOW);
      });
      /* 帽口滚边：沿开口椭圆的贴面金边（18 段首尾相接的细管） */
      var rn = 20, rp = [];
      for (i = 0; i < rn; i++) {
        var th = i / rn * TAU, ex = Math.cos(th) * 0.094, ez = Math.sin(th) * 0.098;
        var qx = ex / hrx, qz = ez / hrz, rad2 = qx * qx + qz * qz; if (rad2 > 0.97) rad2 = 0.97;
        var ey = hry * Math.sqrt(1 - rad2) + 0.004;
        rp.push([hx + ex, hy + ey, hz - 0.012 + ez]);
      }
      for (i = 0; i < rn; i++) {
        var pa = rp[i], pb = rp[(i + 1) % rn];
        addTube(b, pa, pb, 0.015, 0.015, 6, function (ii, jj) { return (ii ? TRIML : TRIM); }, M_BRASS, false);
      }
      /* 兜帽尖顶：向后弯曲的三段 */
      addTube(b, [0, -0.055, 1.000], [0, -0.115, 1.062], 0.088, 0.066, 14, function (ii, jj) { var ca = Math.cos(jj / 14 * TAU); return mix(ROBED, ROBEL, 0.25 + 0.32 * ii + 0.18 * Math.max(0, ca)); }, M_CLOTH, false);
      addTube(b, [0, -0.115, 1.062], [0, -0.192, 1.088], 0.066, 0.042, 14, function (ii, jj) { var ca = Math.cos(jj / 14 * TAU); return mix(ROBE2, ROBEL, 0.25 + 0.35 * ii + 0.16 * Math.max(0, ca)); }, M_CLOTH, false);
      addTube(b, [0, -0.192, 1.088], [0, -0.268, 1.072], 0.042, 0.022, 12, function (ii, jj) { return mix(ROBE2, ROBED, 0.3 + 0.4 * ii); }, M_CLOTH, false);
      addTube(b, [0, -0.268, 1.072], [0, -0.322, 1.028], 0.022, 0.004, 10, function (ii, jj) { return mix(ROBE2, TRIM, 0.25 + 0.35 * ii); }, M_CLOTH, true, TRIMD);
      parts.body = finish(b);
    })();

    /* --- 持杖臂（右肩枢轴）：褶袖 + 金袖箍 + 宽袖口 + 骨手 + 木杖 + 金爪托 + 法球 --- */
    (function () {
      var b = new B();
      addSphere(b, 0, 0, 0, 0.064, 0.068, 0.064, 14, 8, function (t2, a2, sl) { return mix(ROBED, ROBE2, clamp01(0.3 + 0.4 * sl + 0.12 * Math.sin(a2 * 4))); }, M_CLOTH);
      pleatLathe(b, 0, 0, [-0.25, -0.215, -0.165, -0.11, -0.055, -0.005, 0.03], [0.094, 0.090, 0.084, 0.078, 0.072, 0.064, 0.058], 14, 0.070, 5, 0.3, 2.6,
        function (r, z, t2, jj, a) { var fold = 0.5 + 0.5 * Math.sin(a * 5 + t2 * 2.6 + 0.3); return mix(ROBED, ROBEL, 0.22 + 0.5 * fold * (0.4 + 0.4 * t2)); }, M_CLOTH);
      addTorus(b, 0, 0, -0.248, 0.094, 0.010, 16, 5, function (a, bb) { return mix(TRIMD, TRIML, clamp01(0.35 + 0.5 * Math.sin(bb * TAU))); }, M_GOLD, 'xy');
      addSphere(b, 0, 0.002, -0.272, 0.070, 0.074, 0.070, 14, 7, function (t2, a2, sl) { return mix(ROBED, ROBE2, clamp01(0.3 + 0.4 * sl)); }, M_CLOTH);
      /* 前臂（钟形宽袖口，朝前下） */
      addTube(b, [0, 0.0, -0.268], [0.006, 0.105, -0.400], 0.074, 0.100, 14, function (ii, jj) {
        var ca = Math.cos(jj / 14 * TAU * 2 + ii * 2.2);
        return mix(ROBED, ROBEL, 0.20 + 0.30 * ii + 0.26 * (0.5 + 0.5 * ca) + 0.10 * Math.max(0, Math.cos(jj / 14 * TAU)));
      }, M_CLOTH, false);
      addTube(b, [0.006, 0.100, -0.395], [0.007, 0.112, -0.410], 0.101, 0.104, 14, function (ii, jj) { return ii ? mix(TRIM, TRIML, 0.5) : mix(TRIMD, TRIM, 0.6); }, M_GOLD, false);
      /* 袖口内衬（暗） */
      addTube(b, [0.006, 0.108, -0.408], [0.005, 0.075, -0.378], 0.094, 0.050, 12, function () { return [16, 10, 30]; }, M_BLACK, false);
      /* 骨手：掌 + 四指环握杖身 + 拇指 */
      addSphere(b, 0.012, 0.152, -0.452, 0.036, 0.046, 0.050, 12, 7, function (t2, a2, sl) { return mix(BONED, BONE, clamp01(0.3 + 0.5 * sl + 0.15 * Math.sin(a2 * 3))); }, M_BONE);
      for (i = 0; i < 4; i++) {
        var fz = -0.482 + i * 0.020, fx0 = -0.026 + i * 0.002;
        addTube(b, [fx0, 0.162, fz], [0.012, 0.202, fz + 0.002], 0.0115, 0.0105, 7, function (ii) { return mix(BONED, BONEL, ii ? 0.72 : 0.35); }, M_BONE, true, BONED);
        addTube(b, [0.012, 0.202, fz + 0.002], [0.048, 0.168, fz + 0.003], 0.0105, 0.009, 7, function (ii) { return mix(BONED, BONE, ii ? 0.5 : 0.72); }, M_BONE, true, BONED);
      }
      addTube(b, [-0.020, 0.140, -0.440], [-0.030, 0.188, -0.462], 0.0125, 0.010, 7, function (ii) { return mix(BONED, BONEL, ii ? 0.75 : 0.4); }, M_BONE, true, BONED);
      /* 法杖（竖直，底端 z=-0.72，上端 z=0.34）：三段渐细带节疤 + 四道金箍 */
      var SX = 0.012, SY = 0.160;
      addTube(b, [SX, SY, -0.72], [SX, SY, -0.30], 0.023, 0.025, 10, function (ii, jj) { var ca = Math.cos(jj / 10 * TAU + 0.5); return mix(WOODD, WOODL, 0.25 + 0.55 * Math.max(0, ca) + 0.12 * ii); }, M_WOOD, true, [40, 26, 16]);
      addTube(b, [SX, SY, -0.30], [SX, SY, 0.06], 0.025, 0.022, 10, function (ii, jj) { var ca = Math.cos(jj / 10 * TAU + 1.1); return mix(WOODD, WOODL, 0.25 + 0.55 * Math.max(0, ca) + 0.10 * ii); }, M_WOOD, false);
      addTube(b, [SX, SY, 0.06], [SX, SY, 0.345], 0.022, 0.026, 10, function (ii, jj) { var ca = Math.cos(jj / 10 * TAU + 2.2); return mix(WOODD, WOODL, 0.25 + 0.55 * Math.max(0, ca) + 0.10 * ii); }, M_WOOD, false);
      [-0.585, -0.235, 0.025, 0.205].forEach(function (gz) {
        addTorus(b, SX, SY, gz, 0.028, 0.010, 14, 5, function (a, bb) { return mix(TRIMD, TRIML, clamp01(0.35 + 0.5 * Math.sin(bb * TAU))); }, M_GOLD, 'xy');
      });
      addTorus(b, SX, SY, -0.688, 0.026, 0.012, 12, 5, function () { return [140, 104, 52]; }, M_BRASS, 'xy');
      /* 杖头金托（四瓣爪座） */
      addLathe(b, SX, SY, [0.335, 0.360, 0.385, 0.405, 0.418], [0.026, 0.038, 0.048, 0.055, 0.050], 16,
        function (r, z, t2, jj) { var pet = 0.5 + 0.5 * Math.cos(jj / 16 * TAU * 4); return mix(TRIMD, TRIML, clamp01(0.18 + 0.42 * t2 + 0.38 * pet)); }, M_GOLD);
      /* 四爪：沿球面向上收拢扣住法球 */
      for (i = 0; i < 4; i++) {
        var ca2 = Math.cos(i * Math.PI / 2 + Math.PI / 4), sa2 = Math.sin(i * Math.PI / 2 + Math.PI / 4);
        var p0 = [SX + ca2 * 0.046, SY + sa2 * 0.046, 0.408], p1 = [SX + ca2 * 0.080, SY + sa2 * 0.080, 0.470];
        var p2 = [SX + ca2 * 0.074, SY + sa2 * 0.074, 0.530], p3 = [SX + ca2 * 0.040, SY + sa2 * 0.040, 0.586];
        addTube(b, p0, p1, 0.015, 0.013, 7, function (ii) { return mix(TRIM, TRIML, ii ? 0.7 : 0.3); }, M_GOLD, false);
        addTube(b, p1, p2, 0.013, 0.011, 7, function (ii) { return mix(TRIM, TRIML, ii ? 0.9 : 0.65); }, M_GOLD, false);
        addTube(b, p2, p3, 0.011, 0.006, 7, function (ii) { return mix(TRIM, TRIML, ii ? 0.85 : 0.85); }, M_GOLD, true, TRIMD);
      }
      /* 法球（紫白渐变 + 高光 + 内核 + 两道轨道环） */
      var OX = SX, OY = SY, OZ = 0.548;
      addSphere(b, OX, OY, OZ, 0.074, 0.074, 0.074, 18, 11, function (t2, a2, sl) {
        var front = Math.max(0, Math.sin(a2) * 0.8 + 0.2);
        var c = mix(GLOWD, GLOWC, clamp01(0.30 + 0.55 * (sl * 0.5 + 0.5)));
        c = mix(c, GLOWL, clamp01((sl - 0.25) * 1.6) * 0.55 * front);
        var hl = Math.max(0, sl - 0.45) * Math.max(0, Math.sin(a2) - 0.1) * 2.2;
        return mix(c, [244, 236, 255], clamp01(hl));
      }, [1.25, 64, 0.95, 0.72]);
      addSphere(b, OX, OY, OZ, 0.034, 0.034, 0.034, 10, 6, function () { return [238, 224, 255]; }, M_GLOW);
      addTorus(b, OX, OY, OZ, 0.100, 0.0080, 20, 5, function (a, bb) { return mix([150, 108, 255], [236, 220, 255], clamp01(0.4 + 0.5 * Math.sin(bb * TAU))); }, [1.0, 45, 0.75, 0.55], 'xy');
      addTorus(b, OX, OY, OZ, 0.100, 0.0070, 20, 5, function (a, bb) { return mix([130, 92, 235], [222, 204, 255], clamp01(0.4 + 0.5 * Math.sin(bb * TAU + 1.2))); }, [0.9, 40, 0.7, 0.5], 'yz');
      parts.armStaff = finish(b);
    })();

    /* --- 左臂（垂在身侧）：褶袖 + 金袖箍 + 钟形袖口 + 骨手 --- */
    (function () {
      var b = new B();
      addSphere(b, 0, 0, 0, 0.062, 0.066, 0.062, 14, 8, function (t2, a2, sl) { return mix(ROBED, ROBE2, clamp01(0.3 + 0.4 * sl + 0.12 * Math.sin(a2 * 4 + 1))); }, M_CLOTH);
      pleatLathe(b, 0, 0, [-0.255, -0.22, -0.17, -0.115, -0.055, -0.005, 0.03], [0.090, 0.086, 0.080, 0.074, 0.068, 0.062, 0.056], 14, 0.068, 5, 1.4, 2.6,
        function (r, z, t2, jj, a) { var fold = 0.5 + 0.5 * Math.sin(a * 5 + t2 * 2.6 + 1.4); return mix(ROBED, ROBEL, 0.22 + 0.5 * fold * (0.4 + 0.4 * t2)); }, M_CLOTH);
      addTorus(b, 0, 0, -0.253, 0.090, 0.010, 16, 5, function (a, bb) { return mix(TRIMD, TRIML, clamp01(0.35 + 0.5 * Math.sin(bb * TAU))); }, M_GOLD, 'xy');
      addSphere(b, 0, 0.002, -0.277, 0.066, 0.070, 0.066, 14, 7, function (t2, a2, sl) { return mix(ROBED, ROBE2, clamp01(0.3 + 0.4 * sl)); }, M_CLOTH);
      addTube(b, [0, 0.0, -0.272], [0.004, 0.050, -0.398], 0.068, 0.098, 14, function (ii, jj) {
        var ca = Math.cos(jj / 14 * TAU * 2 + ii * 2.4);
        return mix(ROBED, ROBEL, 0.20 + 0.30 * ii + 0.26 * (0.5 + 0.5 * ca) + 0.10 * Math.max(0, Math.cos(jj / 14 * TAU)));
      }, M_CLOTH, false);
      addTube(b, [0.004, 0.046, -0.394], [0.004, 0.055, -0.410], 0.099, 0.102, 14, function (ii) { return ii ? mix(TRIM, TRIML, 0.5) : mix(TRIMD, TRIM, 0.6); }, M_GOLD, false);
      addTube(b, [0.004, 0.052, -0.408], [0.005, 0.030, -0.382], 0.092, 0.046, 12, function () { return [16, 10, 30]; }, M_BLACK, false);
      /* 垂下的骨手（掌 + 四指 + 拇指） */
      addSphere(b, 0.004, 0.068, -0.428, 0.030, 0.034, 0.046, 12, 7, function (t2, a2, sl) { return mix(BONED, BONE, clamp01(0.3 + 0.5 * sl + 0.15 * Math.sin(a2 * 3 + 1))); }, M_BONE);
      for (i = 0; i < 4; i++) {
        var fxx = -0.020 + i * 0.0135, fl = 0.050 - Math.abs(i - 1.4) * 0.006;
        addTube(b, [0.004 + fxx, 0.074, -0.452], [0.004 + fxx * 1.15, 0.090, -0.452 - fl], 0.0085, 0.0065, 6, function (ii) { return mix(BONED, BONEL, ii ? 0.70 : 0.42); }, M_BONE, true, BONEL);
        addTube(b, [0.004 + fxx * 1.15, 0.090, -0.452 - fl], [0.004 + fxx * 1.05, 0.082, -0.474 - fl], 0.0065, 0.0045, 6, function (ii) { return mix(BONE, BONED, ii ? 0.45 : 0.3); }, M_BONE, true, BONED);
      }
      addTube(b, [0.040, 0.062, -0.436], [0.050, 0.090, -0.462], 0.010, 0.007, 6, function (ii) { return mix(BONED, BONEL, ii ? 0.7 : 0.4); }, M_BONE, true, BONED);
      parts.armIdle = finish(b);
    })();

    /* --- 腿/鞋（枢轴在 z=0.34，鞋底落在局部 z=-0.34）：尖头皮鞋 + 金扣 + 袍内暗靴筒 --- */
    (function () {
      var b = new B();
      // 鞋身
      addHexa(b, [[-0.050, -0.062, -0.340], [0.050, -0.062, -0.340], [0.054, 0.082, -0.340], [-0.054, 0.082, -0.340]],
        [[-0.046, -0.056, -0.296], [0.046, -0.056, -0.296], [0.040, 0.046, -0.278], [-0.040, 0.046, -0.278]],
        [22, 16, 24], [78, 54, 42], M_LEATHER);
      // 鞋底
      addBox(b, -0.052, 0.052, -0.064, 0.086, -0.346, -0.336, { all: [20, 14, 18], top: [44, 34, 34] }, M_DARK, { grad: 0.7 });
      // 尖头
      addSphere(b, 0, 0.088, -0.322, 0.040, 0.056, 0.030, 12, 7, function (t2, a2, sl) { return mix([40, 28, 30], [112, 80, 60], clamp01(0.25 + 0.5 * sl + 0.15 * Math.sin(a2 * 2))); }, M_LEATHER);
      // 鞋面饰带 + 金扣
      addTorus(b, 0, 0.024, -0.292, 0.047, 0.009, 14, 4, function () { return [58, 40, 34]; }, M_LEATHER, 'xy');
      addBox(b, -0.017, 0.017, 0.058, 0.072, -0.296, -0.272, { all: TRIM, top: TRIML, py: TRIML }, M_GOLD);
      addGem(b, 0, -0.284, 0.008, 0.011, 0.070, 0.078, GLOWC, GLOWL, M_GLOW);
      // 靴筒（藏进袍内）
      addLathe(b, 0, 0, [-0.30, -0.265, -0.22, -0.17], [0.060, 0.056, 0.056, 0.060], 12,
        function (r, z, t2, jj) { var ca = Math.cos(jj / 12 * TAU); return mul(mix(ROBED, ROBE2, 0.25 + 0.25 * t2), 0.78 + 0.22 * Math.max(0, ca)); }, M_CLOTH);
      parts.leg = finish(b);
    })();

    return parts;
  }

    /* ======================================================================
     深渊领主（高精度）：熔岩恶魔 + 厚重暗铁重甲 + 巨剑 + 利爪
     ====================================================================== */
  function buildBoss() {
      /* 深渊领主（高精度）：熔岩恶魔 + 厚重暗铁重甲。
         局部坐标：+x 右、+y 前、+z 上；body 脚底 z=0；armSword/armClaw 原点为肩枢轴。 */
      var parts = {};
      var SKIN = [146, 44, 34], SKINL = [212, 88, 56], SKINM = [176, 62, 42], SKIND = [72, 20, 20];
      var ARMOR = [42, 36, 46], ARMORL = [118, 106, 124], ARMORD = [22, 18, 26];
      var TRIM = [204, 158, 76], TRIML = [252, 218, 136], TRIMD = [96, 70, 34];
      var HORN = [208, 190, 156], HORND = [104, 86, 62], HORNL = [246, 236, 210];
      var LAVA = [255, 124, 40], LAVAL = [255, 202, 114], LAVAD = [150, 42, 18];
      var EYEC = [255, 196, 84], EYEL = [255, 246, 204];
      var BLADE = [78, 48, 42], BLADEL = [156, 108, 88], BLADED = [34, 22, 24];
      var CLOTH = [118, 26, 30], CLOTHL = [176, 46, 44], CLOTHD = [48, 12, 16];
      var LEATH = [62, 38, 28], LEATHL = [112, 72, 46], LEATHD = [30, 18, 16];
      var TOOTH = [224, 208, 172], TOOTHL = [252, 244, 222], TOOTHD = [120, 100, 74];
      var M_LAVA = [0.55, 24, 1.15, 0.28];        // 主熔岩（眼睛 / 裂隙 / 宝石）
      var M_EMBER = [0.40, 16, 0.95, 0.18];       // 余烬 / 深处火光
      var M_EYE = [0.65, 30, 1.20, 0.40];
      var M_BLADE = [1.28, 62, 0, 0.66];          // 巨剑主体钢面
      var M_EDGE = [1.42, 84, 0, 0.78];           // 剑刃倒角
      var M_GOLDR = [1.35, 48, 0.12, 0.74];
      var M_CLOTHR = [0.06, 6, 0, 0.44];
      var i, j, k, s, q;

      function rivet(b, x, y, z, r, col, mat) {
        addSphere(b, x, y, z, r, r, r, 6, 4, function () { return col; }, mat || M_STEEL);
      }

      /* 分节骨刺 / 犄角：pts 为弯曲线，radii 等长，末段自动封尖并收细 */
      function spike(b, pts, radii, seg, cD, cM, cL, mat, bead) {
        var n = pts.length - 1, q, rr;
        for (q = 0; q < n; q++) {
          (function (q) {
            var r0 = radii[q], r1 = radii[q + 1];
            addTube(b, pts[q], pts[q + 1], r0, r1, seg, function (ii, jj) {
              var t = (q + ii) / n;
              var c = t < 0.55 ? mix(cD, cM, t / 0.55) : mix(cM, cL, (t - 0.55) / 0.45);
              var kk = (ii ? 0.98 : 0.80) * (0.80 + 0.20 * Math.max(0, Math.cos(jj / seg * TAU + 0.6)));
              return mul(c, kk);
            }, mat, q === n - 1, cL);
          })(q);
        }
        if (bead) {
          for (q = 1; q < n; q++) {
            rr = radii[q] * 1.08;
            (function (q, rr) {
              addSphere(b, pts[q][0], pts[q][1], pts[q][2], rr, rr, rr, seg, 5, function (t, a, sl) {
                var tt = q / n;
                var c = tt < 0.55 ? mix(cD, cM, tt / 0.55) : mix(cM, cL, (tt - 0.55) / 0.45);
                return mul(c, 0.76 + 0.24 * Math.max(0, sl * 0.5 + 0.5));
              }, mat);
            })(q, rr);
          }
        }
      }

      /* 在椭球面某纬度上排一圈铆钉（a0=PI/2 为正前） */
      function domeRivets(b, cx, cy, cz, rx, ry, rz, lat, a0, span, n, rr, col, mat) {
        var cl = Math.cos(lat), sl = Math.sin(lat), q, a;
        for (q = 0; q < n; q++) {
          a = a0 + (n === 1 ? 0 : (q / (n - 1) - 0.5) * span);
          addSphere(b, cx + rx * cl * Math.cos(a), cy + ry * cl * Math.sin(a), cz + rz * sl, rr, rr, rr, 6, 4, function () { return col; }, mat || M_STEEL);
        }
      }

      /* 镜像安全的六面体：flip=true 时同时反转 bot/top 环序，保持法线朝外 */
      function hexaM(b, bot, top, cBot, cTop, mat, flip) {
        if (flip) addHexa(b, bot.slice().reverse(), top.slice().reverse(), cBot, cTop, mat);
        else addHexa(b, bot, top, cBot, cTop, mat);
      }

      /* 单根尖牙（根粗尖细） */
      function fang(b, p0, p1, r0, c0, c1) {
        addTube(b, p0, p1, r0, r0 * 0.14, 7, function (ii, jj) {
          var kk = 0.80 + 0.20 * Math.max(0, Math.cos(jj / 7 * TAU + 0.5));
          return mul(mix(c0, c1, ii ? 0.86 : 0.22), kk);
        }, M_BONE, true, c1);
      }

      /* ==================================================================
         BODY ①：双腿、蹄靴、盆骨、腰带、多层战裙、正中战袍
         ================================================================== */
      (function () {
        var b = new B();
        var q, k, a;

        /* ---------- 腿 / 胫甲 / 膝甲 / 铁蹄（左右对称） ---------- */
        for (s = -1; s <= 1; s += 2) {
          var cx = s * 0.205, hx = cx + s * 0.020, fx, tcx, t, m;
          // 大腿肌肉（大部分隐于战裙下，正面与侧面可见）
          addLathe(b, cx, 0.018, [0.375, 0.405, 0.46, 0.525, 0.59, 0.655, 0.71], [0.108, 0.118, 0.136, 0.150, 0.154, 0.142, 0.122], 18,
            function (r, z, tt, jj) {
              var aa = jj / 18 * TAU, sa = Math.sin(aa), ca = Math.cos(aa);
              var c = mix(SKIND, SKINM, 0.24 + 0.42 * tt + 0.16 * Math.max(0, sa));
              c = mix(c, SKINL, clamp01(0.08 * tt + 0.20 * Math.max(0, sa) + 0.10 * Math.max(0, ca * s)));
              return mul(c, 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
            }, M_SKIN);
          // 股四头肌鼓起（前侧）
          addSphere(b, cx, 0.104, 0.525, 0.108, 0.072, 0.128, 14, 8, function (tt, aa, sl) {
            var c = mix(SKIND, SKINM, clamp01(0.32 + 0.42 * (sl * 0.5 + 0.5) + 0.10 * Math.sin(aa)));
            return mix(c, SKINL, clamp01(0.18 + 0.34 * sl));
          }, M_SKIN);
          // 大腿外侧两条肌腱棱
          addTube(b, [cx + s * 0.118, 0.055, 0.43], [cx + s * 0.128, 0.085, 0.62], 0.020, 0.026, 7,
            function (ii, jj) { return mul(mix(SKIND, SKINL, 0.35 + 0.35 * ii), 0.82 + 0.18 * Math.max(0, Math.cos(jj / 7 * TAU))); }, M_SKIN, false);

          // 膝部皮肤（关节球）
          addSphere(b, cx, 0.030, 0.385, 0.105, 0.105, 0.100, 14, 8, function (tt, aa, sl) {
            return mul(mix(SKIND, SKIN, clamp01(0.28 + 0.42 * (sl * 0.5 + 0.5))), 0.80 + 0.20 * Math.max(0, Math.sin(aa)));
          }, M_SKIN);

          // 胫甲（暗铁护腿：6 道纵向棱 + 上亮下暗 + 外侧更暗）
          addLathe(b, cx, 0.012, [0.125, 0.148, 0.185, 0.225, 0.268, 0.310, 0.345, 0.368, 0.392],
            [0.106, 0.116, 0.124, 0.128, 0.125, 0.119, 0.115, 0.111, 0.102], 20,
            function (r, z, tt, jj) {
              var aa = jj / 20 * TAU, sa = Math.sin(aa), ca = Math.cos(aa);
              var rib = 0.5 + 0.5 * Math.cos(aa * 6 + 0.3);
              var kk = 0.50 + 0.30 * tt + 0.20 * rib + 0.18 * Math.max(0, sa);
              var c = mix(ARMORD, ARMORL, clamp01(kk));
              c = mix(c, [168, 156, 176], clamp01((0.10 + 0.28 * tt) * Math.max(0, sa) * (0.35 + 0.65 * rib)));
              return mul(c, 0.76 + 0.24 * Math.max(0, 0.45 + 0.55 * sa));
            }, M_METAL);
          // 胫甲正面脊线（分段甲片棱，根深尖亮）
          addTube(b, [cx, 0.118, 0.158], [cx, 0.134, 0.245], 0.021, 0.030, 8, function (ii, jj) {
            return mul(mix(ARMOR, ARMORL, 0.30 + 0.45 * ii), 0.82 + 0.18 * Math.max(0, Math.cos(jj / 8 * TAU + 0.4)));
          }, M_STEEL, true, ARMORL);
          addTube(b, [cx, 0.134, 0.245], [cx, 0.138, 0.330], 0.030, 0.027, 8, function (ii, jj) {
            return mul(mix(ARMORL, [174, 160, 182], 0.25 + 0.50 * ii), 0.82 + 0.18 * Math.max(0, Math.cos(jj / 8 * TAU + 0.4)));
          }, M_STEEL, false);
          addTube(b, [cx, 0.138, 0.330], [cx, 0.128, 0.392], 0.027, 0.008, 8, function (ii, jj) {
            return mul(mix([160, 146, 170], [224, 212, 232], 0.25 + 0.55 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU)));
          }, M_STEEL, true, [206, 194, 216]);
          // 胫甲上下金环 + 前铆钉
          addTorus(b, cx, 0.012, 0.154, 0.117, 0.016, 18, 5, function (aa, bb) {
            return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.48 * Math.sin(bb * TAU) + 0.16 * Math.sin(aa * TAU * 5))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.4)));
          }, M_GOLD, 'xy');
          addTorus(b, cx, 0.012, 0.356, 0.114, 0.014, 18, 5, function (aa, bb) {
            return mul(mix(TRIMD, TRIML, clamp01(0.34 + 0.46 * Math.sin(bb * TAU) + 0.16 * Math.sin(aa * TAU * 5 + 1))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.4)));
          }, M_GOLD, 'xy');
          rivetRing(b, cx, 0.012, 0.205, 0.126, 5, 0.011, [232, 224, 238], M_STEEL, Math.PI / 2, 1.65);
          rivetRing(b, cx, 0.012, 0.315, 0.124, 5, 0.011, [232, 224, 238], M_STEEL, Math.PI / 2, 1.65);
          // 胫甲外侧翼片（双层暗铁护翼，金钉固定）
          for (k = 0; k < 2; k++) {
            var zt = k ? 0.328 : 0.272, zb = k ? 0.205 : 0.176, xa = cx + s * 0.098, xb = cx + s * 0.150;
            addHexa(b,
              [[xa, -0.028, zb], [xb, -0.020, zb + 0.022], [xb, 0.020, zb + 0.048], [xa, 0.030, zb + 0.018]],
              [[xa, -0.030, zt], [xb, -0.018, zt - 0.020], [xb, 0.024, zt + 0.006], [xa, 0.034, zt - 0.026]],
              k ? ARMOR : ARMORD, k ? ARMORL : ARMOR, M_STEEL);
            rivet(b, xb - s * 0.018, 0.008, (zt + zb) * 0.5 + 0.006, 0.010, TRIML, M_GOLD);
          }

          // 护膝球甲（正面外鼓，顶亮底暗，金环箍边 + 熔岩核心宝石）
          var kx = cx, ky = 0.092, kz = 0.392;
          addSphere(b, kx, ky, kz, 0.122, 0.102, 0.112, 18, 10, function (tt, aa, sl) {
            var sa = Math.sin(aa), ca = Math.cos(aa), up = clamp01(sl * 0.5 + 0.5);
            var c = mix(ARMORD, ARMOR, 0.25 + 0.45 * up);
            c = mix(c, ARMORL, clamp01(0.10 + 0.62 * up + 0.18 * Math.max(0, sa) + 0.08 * Math.sin(aa * 8)));
            c = mix(c, [182, 170, 192], clamp01(0.16 + 0.50 * up) * Math.max(0, ca * s) * Math.max(0, sa));
            return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_STEEL);
          addTorus(b, kx, ky + 0.055, kz, 0.093, 0.015, 20, 5, function (aa, bb) {
            return mul(mix(TRIMD, TRIML, clamp01(0.30 + 0.50 * Math.sin(bb * TAU) + 0.16 * Math.sin(aa * TAU * 4))), 0.82 + 0.18 * Math.max(0, Math.cos(aa * TAU - 0.3)));
          }, M_GOLD, 'xz');
          addGem(b, kx, kz + 0.006, 0.052, 0.064, 0.168, 0.188, TRIMD, TRIM, M_GOLD);
          addGem(b, kx, kz + 0.006, 0.036, 0.048, 0.190, 0.211, LAVAD, LAVAL, M_LAVA);
          // 膝甲侧翼（左右小翅）与顶部骨刺
          for (k = -1; k <= 1; k += 2) {
            addHexa(b,
              [[kx + k * 0.092, 0.060, kz - 0.048], [kx + k * 0.124, 0.050, kz - 0.020], [kx + k * 0.122, 0.070, kz + 0.030], [kx + k * 0.090, 0.090, kz + 0.018]],
              [[kx + k * 0.100, 0.055, kz - 0.012], [kx + k * 0.158, 0.035, kz + 0.012], [kx + k * 0.154, 0.058, kz + 0.078], [kx + k * 0.098, 0.080, kz + 0.060]],
              ARMOR, ARMORL, M_STEEL);
            rivet(b, kx + k * 0.101, 0.088, kz + 0.020, 0.011, TRIML, M_GOLD);
          }
          spike(b, [[kx, 0.168, 0.478], [kx, 0.200, 0.522], [kx, 0.214, 0.568], [kx, 0.206, 0.604]], [0.032, 0.027, 0.017, 0.002], 8, HORND, HORN, HORNL, M_BONE, true);

          // 踝环（金 + 暗铁）
          addTorus(b, hx, 0.008, 0.146, 0.112, 0.021, 18, 6, function (aa, bb) {
            return mul(mix(ARMORD, ARMORL, clamp01(0.25 + 0.50 * Math.sin(bb * TAU))), 0.80 + 0.20 * Math.max(0, Math.sin(aa * TAU)));
          }, M_METAL, 'xy');
          addTorus(b, hx, 0.008, 0.170, 0.116, 0.012, 18, 5, function (aa, bb) {
            return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.48 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
          }, M_GOLD, 'xy');

          // 蹄腕（暗铁短筒）
          addLathe(b, hx, 0.002, [0.04, 0.065, 0.095, 0.125, 0.150], [0.104, 0.116, 0.121, 0.118, 0.108], 16,
            function (r, z, tt, jj) {
              var aa = jj / 16 * TAU, sa = Math.sin(aa);
              return mul(mix(ARMORD, ARMOR, 0.20 + 0.42 * tt + 0.20 * Math.max(0, sa)), 0.78 + 0.22 * Math.max(0, 0.4 + 0.6 * sa));
            }, M_METAL);

          // 分趾铁蹄：两瓣后蹄 + 前伸尖蹄 + 蹄钉 + 爪尖包铁
          for (k = -1; k <= 1; k += 2) {
            tcx = hx + s * k * 0.058;
            addHexa(b,
              [[tcx - 0.060, -0.098, 0.0], [tcx + 0.060, -0.098, 0.0], [tcx + 0.046, 0.104, 0.0], [tcx - 0.046, 0.104, 0.0]],
              [[tcx - 0.052, -0.086, 0.126], [tcx + 0.052, -0.086, 0.126], [tcx + 0.036, 0.074, 0.118], [tcx - 0.036, 0.074, 0.118]],
              [26, 22, 30], k > 0 ? ARMORL : [136, 124, 142], M_METAL);
            addHexa(b,
              [[tcx - 0.038, 0.076, 0.0], [tcx + 0.038, 0.076, 0.0], [tcx + 0.010, 0.228, 0.0], [tcx - 0.010, 0.228, 0.0]],
              [[tcx - 0.036, 0.072, 0.114], [tcx + 0.036, 0.072, 0.114], [tcx + 0.010, 0.168, 0.050], [tcx - 0.010, 0.168, 0.050]],
              [30, 26, 34], k > 0 ? [150, 138, 158] : ARMORL, M_STEEL);
            // 蹄钉（后蹄面两枚、尖蹄面一枚）
            rivet(b, tcx, -0.028, 0.125, 0.014, [204, 196, 216], M_STEEL);
            rivet(b, tcx, 0.030, 0.120, 0.013, [204, 196, 216], M_STEEL);
            rivet(b, tcx, 0.104, 0.100, 0.012, TRIML, M_GOLD);
            // 内缝暗边（两瓣分趾之间的阴影）
            addBox(b, hx - 0.006, hx + 0.006, -0.075, 0.085, 0.012, 0.088, { all: [12, 10, 16] }, M_BLACK);
            // 尖端包铁爪壳
            addTube(b, [tcx, 0.142, 0.068], [tcx, 0.232, 0.010], 0.022, 0.007, 8, function (ii, jj) {
              return mul(mix(ARMOR, [176, 164, 186], 0.28 + 0.50 * ii), 0.82 + 0.18 * Math.max(0, Math.cos(jj / 8 * TAU + 0.3)));
            }, M_STEEL, true, [208, 198, 218]);
          }
        }

        /* ---------- 盆骨 / 胯甲 ---------- */
        addLathe(b, 0, 0.004, [0.60, 0.64, 0.69, 0.74, 0.785, 0.83], [0.195, 0.232, 0.255, 0.265, 0.262, 0.248], 22,
          function (r, z, tt, jj) {
            var aa = jj / 22 * TAU, sa = Math.sin(aa);
            return mul(mix(ARMORD, ARMOR, 0.18 + 0.44 * tt + 0.20 * Math.max(0, sa)), 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_METAL);
        arcPlate(b, Math.PI / 2, 0.46, 0.792, 0.612, 0.268, 0.224, 0.036, ARMOR, ARMORD, M_METAL, 0.085, 5);
        arcPlate(b, -Math.PI / 2, 0.55, 0.792, 0.600, 0.266, 0.222, 0.034, mix(ARMOR, ARMORD, 0.35), ARMORD, M_METAL, 0.05, 4);

        /* ---------- 多层战裙：后层长片（8 片）+ 前层短片（6 片）+ 尖角 + 金边 + 铆钉 ---------- */
        // 后层长片：从两侧一直包到正后，中央让出尾脊位置
        var backA = [-2.66, -2.29, -1.93, -1.57, -1.21, -0.85, -0.48];
        for (k = 0; k < backA.length; k++) {
          var ab = backA[k] + 0.0, centered = Math.abs(ab + Math.PI / 2);
          var lenB = 0.284 - 0.018 * centered;
          var cT = mix(ARMOR, ARMORL, 0.34 - 0.10 * centered + 0.10 * Math.cos(ab + Math.PI / 2));
          var cB = mix(ARMORD, ARMOR, 0.62 + 0.10 * Math.cos(ab + Math.PI / 2));
          arcPlate(b, ab, 0.205, 0.790, 0.790 - lenB, 0.252, 0.292, 0.030, cT, cB, M_METAL, 0.055, 4);
          // 下缘金边细片
          arcPlate(b, ab, 0.198, 0.790 - lenB + 0.020, 0.790 - lenB - 0.008, 0.288, 0.298, 0.036, TRIM, TRIMD, M_GOLDR, 0.055, 4);
          // 尖角垂片（菱形收尖，最底一件暗铁，金边在上）
          arcPlate(b, ab, 0.108, 0.790 - lenB - 0.004, 0.790 - lenB - 0.050, 0.296, 0.286, 0.036, mix(ARMOR, ARMORL, 0.55), ARMORD, M_METAL, 0.03, 3);
          // 两条纵向金饰线 + 顶部/下部铆钉
          for (q = -1; q <= 1; q += 2) {
            var aa1 = ab + q * 0.105;
            addTube(b, [Math.cos(aa1) * 0.270, Math.sin(aa1) * 0.270, 0.762], [Math.cos(aa1) * 0.300, Math.sin(aa1) * 0.300, 0.790 - lenB + 0.028], 0.010, 0.009, 6,
              function (ii, jj) { return mul(mix(TRIMD, TRIML, 0.30 + 0.50 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 6 * TAU + 0.3))); }, M_GOLDR, true, TRIM);
          }
          // 铆钉 3 枚（顶、中、底）
          for (q = 0; q < 3; q++) {
            var rz = 0.755 - q * (lenB * 0.345);
            var rr = 0.277 + 0.010 * q + 0.003 * Math.sin(q);
            rivet(b, Math.cos(ab) * rr, Math.sin(ab) * rr, rz, 0.0125, q === 2 ? TRIML : [224, 214, 232], q === 2 ? M_GOLD : M_STEEL);
          }
        }
        // 前层短片：正前两侧对称 6 片（中央留给战袍）
        var frontA = [0.60, 0.92, 1.25, Math.PI - 1.25, Math.PI - 0.92, Math.PI - 0.60];
        for (k = 0; k < frontA.length; k++) {
          var af = frontA[k], off = Math.abs(Math.cos(af));
          var lenF = 0.190 + 0.030 * off;
          var cTF = mix(ARMOR, ARMORL, 0.42 + 0.10 * off);
          var cBF = mix(ARMOR, ARMORD, 0.35 + 0.20 * off);
          arcPlate(b, af, 0.180, 0.786, 0.786 - lenF, 0.268, 0.306, 0.030, cTF, cBF, M_STEEL, 0.065, 4);
          // 金边下缘
          arcPlate(b, af, 0.174, 0.786 - lenF + 0.019, 0.786 - lenF - 0.007, 0.302, 0.312, 0.036, TRIM, TRIMD, M_GOLDR, 0.065, 4);
          // 底部尖角
          arcPlate(b, af, 0.095, 0.786 - lenF - 0.004, 0.786 - lenF - 0.044, 0.310, 0.300, 0.036, mix(ARMOR, ARMORL, 0.6), ARMORD, M_METAL, 0.035, 3);
          // 金色中脊
          addTube(b, [Math.cos(af) * 0.287, Math.sin(af) * 0.287, 0.760], [Math.cos(af) * 0.327, Math.sin(af) * 0.327, 0.786 - lenF + 0.030], 0.011, 0.009, 6,
            function (ii, jj) { return mul(mix(TRIMD, TRIML, 0.32 + 0.48 * ii), 0.86 + 0.14 * Math.max(0, Math.cos(jj / 6 * TAU + 0.3))); }, M_GOLDR, true, TRIM);
          // 铆钉上二下一
          var r1 = 0.292, r2 = 0.302, r3 = 0.315;
          rivet(b, Math.cos(af - 0.085) * r1, Math.sin(af - 0.085) * r1, 0.752, 0.012, [232, 224, 240], M_STEEL);
          rivet(b, Math.cos(af + 0.085) * r1, Math.sin(af + 0.085) * r1, 0.752, 0.012, [232, 224, 240], M_STEEL);
          rivet(b, Math.cos(af) * r3, Math.sin(af) * r3, 0.786 - lenF + 0.032, 0.013, TRIML, M_GOLD);
        }

        /* ---------- 宽腰带：皮革 + 上下金边 + 中圈金饰 + 铆钉环 + 中央大金扣（熔岩宝石） ---------- */
        addLathe(b, 0, 0.0, [0.776, 0.786, 0.800, 0.832, 0.866, 0.878, 0.886], [0.252, 0.268, 0.280, 0.283, 0.280, 0.271, 0.254], 24,
          function (r, z, tt, jj) {
            var aa = jj / 24 * TAU, sa = Math.sin(aa);
            var stitch = (jj % 3 === 0) ? 1.14 : 1.0;
            return mul(mix(LEATHD, LEATHL, 0.22 + 0.38 * tt + 0.18 * Math.max(0, sa)) * stitch, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_LEATHER);
        addTorus(b, 0, 0, 0.788, 0.270, 0.017, 24, 6, function (aa, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.16 * Math.sin(aa * TAU * 6))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0, 0.874, 0.276, 0.016, 24, 6, function (aa, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.34 + 0.44 * Math.sin(bb * TAU) + 0.16 * Math.sin(aa * TAU * 6 + 1))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0, 0.831, 0.284, 0.013, 24, 5, function (aa, bb) {
          return mul(mix(ARMORD, ARMORL, clamp01(0.30 + 0.46 * Math.sin(bb * TAU))), 0.82 + 0.18 * Math.max(0, Math.cos(aa * TAU - 0.4)));
        }, M_METAL, 'xy');
        rivetRing(b, 0, 0, 0.850, 0.287, 16, 0.011, TRIML, M_GOLDR);
        rivetRing(b, 0, 0, 0.812, 0.286, 16, 0.010, [226, 218, 238], M_STEEL);
        // 腰带两侧竖向金饰条
        for (k = 0; k < 8; k++) {
          var ga = k / 8 * TAU + 0.18;
          addTube(b, [Math.cos(ga) * 0.283, Math.sin(ga) * 0.283, 0.787], [Math.cos(ga) * 0.284, Math.sin(ga) * 0.284, 0.875], 0.010, 0.010, 5,
            function (ii, jj) { return mul(mix(TRIMD, TRIML, 0.36 + 0.42 * ii), 0.86 + 0.14 * Math.cos(jj / 5 * TAU)); }, M_GOLDR, true, TRIM);
        }
        // 中央大金扣：方底金板 + 菱形金座 + 内嵌熔岩宝石 + 四角铆钉
        addBox(b, -0.074, 0.074, 0.270, 0.302, 0.780, 0.886, { all: TRIMD, top: TRIML, bottom: TRIMD, py: TRIM, px: TRIMD, nx: TRIMD }, M_GOLDR);
        addGem(b, 0, 0.833, 0.062, 0.060, 0.298, 0.326, TRIM, TRIML, M_GOLDR);
        addGem(b, 0, 0.833, 0.042, 0.048, 0.322, 0.350, LAVAD, LAVAL, M_LAVA);
        addTorus(b, 0, 0.326, 0.833, 0.027, 0.007, 14, 4, function () { return TRIML; }, M_GOLDR, 'xz');
        for (q = -1; q <= 1; q += 2) {
          rivet(b, q * 0.058, 0.301, 0.798, 0.010, TRIML, M_GOLDR);
          rivet(b, q * 0.058, 0.301, 0.868, 0.010, TRIML, M_GOLDR);
        }
        // 金扣两侧小翼
        for (q = -1; q <= 1; q += 2) {
          addHexa(b, [[q * 0.066, 0.274, 0.810], [q * 0.124, 0.258, 0.822], [q * 0.120, 0.264, 0.850], [q * 0.066, 0.280, 0.852]],
            [[q * 0.066, 0.280, 0.814], [q * 0.112, 0.270, 0.826], [q * 0.108, 0.274, 0.846], [q * 0.066, 0.286, 0.848]], TRIMD, TRIML, M_GOLDR);
          rivet(b, q * 0.094, 0.272, 0.835, 0.008, TRIML, M_GOLDR);
        }

        /* ---------- 正中垂坠战袍（深红布 + 立体褶皱 + 金边 + 底部菱形熔岩徽记） ---------- */
        var TN = 6, TR = 14;
        function tdPos(u, v) {
          var z = lerp(0.800, 0.232, v);
          var hw = 0.100 + 0.028 * Math.sin(v * 2.5) + 0.010 * v;
          var x = (u - 0.5) * 2 * hw;
          var fold = Math.sin(u * Math.PI * 3 + v * 1.15) * 0.015 * (0.25 + 0.75 * v) + Math.sin(v * 8.0 + u * 5.0) * 0.007 * v;
          var y = 0.306 + 0.036 * Math.sin(v * 2.75) + fold;
          return [x, y, z];
        }
        function tdCol(u, v) {
          var fold = 0.5 + 0.5 * Math.sin(u * Math.PI * 3 + v * 1.15 + 0.4);
          var c = mix(CLOTHD, CLOTH, 0.30 + 0.62 * fold * (0.42 + 0.58 * v));
          c = mix(c, CLOTHL, clamp01(0.16 * fold + 0.26 * Math.sin(v * Math.PI)) * (1 - 0.35 * Math.abs(u - 0.5) * 2));
          if (v > 0.74 && v < 0.80) c = mix(c, [190, 144, 70], 0.45);
          if (v > 0.93) c = mul(c, 0.72);
          return c;
        }
        for (i = 0; i < TN; i++) {
          for (j = 0; j < TR; j++) {
            var u0 = i / TN, u1 = (i + 1) / TN, v0 = j / TR, v1 = (j + 1) / TR;
            var p00 = tdPos(u0, v0), p10 = tdPos(u1, v0), p11 = tdPos(u1, v1), p01 = tdPos(u0, v1);
            b.quad(p00, p10, p11, p01, tdCol(u0, v0), tdCol(u1, v0), tdCol(u1, v1), tdCol(u0, v1), M_CLOTHR);
          }
        }
        // 战袍两侧金边织带（沿褶皱游走）
        for (q = -1; q <= 1; q += 2) {
          var eu = q < 0 ? 0.035 : 0.965, prevP = tdPos(eu, 0);
          for (j = 1; j <= 10; j++) {
            var ep = tdPos(eu, j / 10), off = [q * 0.008, 0.009, 0];
            addTube(b, [prevP[0] + off[0], prevP[1] + off[1], prevP[2]], [ep[0] + off[0], ep[1] + off[1], ep[2]], 0.0115, 0.0115, 6,
              function (ii, jj) { return mul(mix(TRIMD, TRIML, clamp01(0.34 + 0.42 * (j % 3) / 3 + 0.14 * Math.cos(jj / 6 * TAU))), 0.86 + 0.14 * Math.max(0, Math.cos(jj / 6 * TAU + 0.3))); }, M_GOLDR, j === 1 || j === 10, TRIM);
            prevP = ep;
          }
        }
        // 战袍底缘金边（宽横条 + 细金线 + 中央向下尖角）
        for (i = 0; i < TN; i++) {
          var bu0 = i / TN, bu1 = (i + 1) / TN, bv0 = 0.948, bv1 = 0.985;
          var q00 = tdPos(bu0, bv0), q10 = tdPos(bu1, bv0), q11 = tdPos(bu1, bv1), q01 = tdPos(bu0, bv1);
          var cy0 = mix(TRIMD, TRIM, 0.45 + 0.20 * Math.sin(i * 1.7)), cy1 = mix(TRIMD, TRIM, 0.62 + 0.15 * Math.sin(i * 1.3));
          b.quad([q00[0], q00[1] + 0.016, q00[2]], [q10[0], q10[1] + 0.016, q10[2]], [q11[0], q11[1] + 0.016, q11[2]], [q01[0], q01[1] + 0.016, q01[2]], cy0, cy0, cy1, cy1, M_GOLDR);
        }
        // 底部尖角布片
        var tipL = tdPos(0.20, 0.985), tipR = tdPos(0.80, 0.985), tipC = tdPos(0.5, 1.045);
        b.quad(tipL, tipR, [tipC[0], tipC[1] + 0.004, tipC[2]], [tipC[0], tipC[1] + 0.004, tipC[2] + 0.006], CLOTH, CLOTH, CLOTHD, CLOTHD, M_CLOTHR);
        b.quad([tipL[0], tipL[1] - 0.008, tipL[2] + 0.006], [tipR[0], tipR[1] - 0.008, tipR[2] + 0.006], [tipR[0], tipR[1] - 0.020, tipR[2] + 0.004], [tipL[0], tipL[1] - 0.020, tipL[2] + 0.004], CLOTHD, CLOTHD, CLOTHD, CLOTHD, M_BLACK);
        // 底部菱形金座 + 熔岩徽记 + 金环
        var embY = tdPos(0.5, 0.80)[1] + 0.010, embZ = lerp(0.800, 0.232, 0.80);
        addGem(b, 0, embZ, 0.050, 0.070, embY, embY + 0.022, TRIMD, TRIML, M_GOLDR);
        addGem(b, 0, embZ, 0.032, 0.048, embY + 0.019, embY + 0.042, LAVAD, LAVAL, M_LAVA);
        addTorus(b, 0, embY + 0.026, embZ, 0.020, 0.006, 12, 4, function () { return TRIML; }, M_GOLDR, 'xz');
        // 徽记上方 V 形金线
        for (q = -1; q <= 1; q += 2) {
          var va = tdPos(0.5, 0.62), vb = tdPos(0.5 + q * 0.24, 0.70), vc = tdPos(0.5, 0.74);
          addTube(b, [vb[0], vb[1] + 0.010, vb[2]], [vc[0], vc[1] + 0.011, vc[2]], 0.008, 0.008, 5, function () { return TRIM; }, M_GOLDR, false);
          addTube(b, [va[0] + q * 0.03, va[1] + 0.012, va[2]], [vb[0], vb[1] + 0.010, vb[2]], 0.008, 0.008, 5, function () { return TRIM; }, M_GOLDR, false);
        }
        // 战袍顶端两枚金扣（压在腰带下沿）
        for (q = -1; q <= 1; q += 2) {
          addSphere(b, q * 0.094, 0.318, 0.782, 0.024, 0.018, 0.024, 10, 6, function (tt, aa, sl) { return mix(TRIMD, TRIML, clamp01(0.32 + 0.5 * (sl * 0.5 + 0.5))); }, M_GOLDR);
          addGem(b, q * 0.094, 0.782, 0.012, 0.016, 0.330, 0.340, LAVAD, LAVAL, M_LAVA);
        }

        /* ---------- 躯干核心（倒三角熔岩魔躯） ---------- */
        var torZ = [0.835, 0.875, 0.925, 0.985, 1.045, 1.105, 1.16, 1.21, 1.255, 1.295, 1.325];
        var torR = [0.222, 0.230, 0.243, 0.268, 0.295, 0.316, 0.326, 0.318, 0.292, 0.245, 0.180];
        addLathe(b, 0, 0.0, torZ, torR, 24,
          function (r, z, tt, jj) {
            var aa = jj / 24 * TAU, sa = Math.sin(aa);
            var front = Math.max(0, sa);
            var c = mix(SKIND, SKINM, clamp01(0.20 + 0.42 * tt + 0.20 * front));
            c = mix(c, SKINL, clamp01(0.07 + 0.18 * front * front) * (0.35 + 0.65 * tt));
            return mul(c, 0.76 + 0.24 * Math.max(0, 0.40 + 0.60 * sa));
          }, M_SKIN);

        /* ---------- 腹肌分段（三排成对，纵向/横向起伏，两侧腹斜肌） ---------- */
        var abZ = [0.902, 0.966, 1.030], abX = [0.058, 0.063, 0.068], abY = [0.238, 0.276, 0.315], abRX = [0.060, 0.063, 0.066], abRY = [0.038, 0.041, 0.044], abRZ = [0.049, 0.052, 0.054];
        for (k = 0; k < 3; k++) {
          for (q = -1; q <= 1; q += 2) {
            (function (k, q) {
              addSphere(b, q * abX[k], abY[k], abZ[k], abRX[k], abRY[k], abRZ[k], 14, 8, function (tt, aa, sl) {
                var sa = Math.sin(aa), ca = Math.cos(aa);
                var c = mix(SKIND, SKINM, clamp01(0.30 + 0.40 * (sl * 0.5 + 0.5) + 0.10 * sa));
                c = mix(c, SKINL, clamp01(0.06 + 0.42 * (sl * 0.5 + 0.55) + 0.10 * sa) * 0.72);
                // 外侧与下缘压暗，形成腹肌沟
                return mul(c, 0.80 + 0.20 * Math.max(0, 0.40 + 0.60 * sa) * (0.86 + 0.14 * clamp01(0.45 + q * ca * 0.45)));
              }, M_SKIN);
            })(k, q);
          }
        }
        // 腹斜肌（两侧各两块）+ 前锯肌小块
        for (q = -1; q <= 1; q += 2) {
          addSphere(b, q * 0.224, 0.100, 0.940, 0.070, 0.094, 0.080, 12, 7, function (tt, aa, sl) {
            var c = mix(SKIND, SKINM, clamp01(0.25 + 0.35 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(aa)));
            return mix(c, SKINL, clamp01(0.10 + 0.20 * sl) * Math.max(0, Math.sin(aa)));
          }, M_SKIN);
          addSphere(b, q * 0.220, 0.075, 1.005, 0.060, 0.088, 0.066, 12, 7, function (tt, aa, sl) {
            var c = mix(SKIND, SKINM, clamp01(0.28 + 0.36 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(aa)));
            return mix(c, SKINL, clamp01(0.10 + 0.22 * sl) * Math.max(0, Math.sin(aa)));
          }, M_SKIN);
          addSphere(b, q * 0.252, 0.095, 1.065, 0.050, 0.072, 0.060, 10, 6, function (tt, aa, sl) {
            return mix(SKIND, SKINM, clamp01(0.30 + 0.36 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(aa)));
          }, M_SKIN);
        }
        // 腹白线（中央暗沟细棱）+ 腹肌下的收腰带
        addTube(b, [0, 0.238, 0.875], [0, 0.292, 0.965], 0.009, 0.009, 6, function (ii, jj) { return mul(mix([42, 12, 14], SKIND, 0.35 + 0.35 * ii), 0.85 + 0.15 * Math.cos(jj / 6 * TAU)); }, M_SKIN, false);
        addTube(b, [0, 0.292, 0.965], [0, 0.344, 1.055], 0.009, 0.010, 6, function (ii, jj) { return mul(mix(SKIND, [56, 16, 18], 0.35 + 0.35 * ii), 0.85 + 0.15 * Math.cos(jj / 6 * TAU)); }, M_SKIN, false);

        // 腹部锯齿熔岩裂纹（细管沿体表游走，左右分叉，末端渐暗）
        var crackL = [[0.014, 0.352, 1.064], [0.040, 0.356, 1.050], [0.022, 0.350, 1.027], [0.068, 0.346, 1.012], [0.047, 0.324, 0.988], [0.094, 0.308, 0.974], [0.061, 0.290, 0.948], [0.092, 0.270, 0.925], [0.058, 0.252, 0.904], [0.074, 0.232, 0.880]];
        var crackB1 = [[0.068, 0.346, 1.012], [0.102, 0.328, 1.022], [0.092, 0.306, 1.002]];
        var crackB2 = [[0.061, 0.290, 0.948], [0.096, 0.272, 0.949], [0.122, 0.252, 0.930]];
        var crackB3 = [[0.058, 0.252, 0.904], [0.036, 0.246, 0.890], [0.044, 0.236, 0.872]];
        function crackPath(pts, r0, r1, bright) {
          var n = pts.length - 1;
          for (var qq = 0; qq < n; qq++) {
            (function (qq) {
              var ra = lerp(r0, r1, qq / n), rb = lerp(r0, r1, (qq + 1) / n);
              addTube(b, pts[qq], pts[qq + 1], ra, rb, 5, function (ii, jj) {
                var tt = (qq + ii) / n;
                var cc = tt < 0.45 ? mix(LAVA, LAVAL, tt / 0.45) : mix(LAVAL, LAVA, (tt - 0.45) / 0.55);
                return mul(cc, (0.86 + 0.14 * Math.cos(jj / 5 * TAU)) * (bright || 1));
              }, M_LAVA, qq === n - 1, LAVAD);
            })(qq);
          }
        }
        crackPath(crackL, 0.0105, 0.0045, 1.0);
        crackPath(crackL.map(function (p) { return [-p[0], p[1], p[2]]; }), 0.0105, 0.0045, 1.0);
        crackPath(crackB1, 0.007, 0.0035, 1.0);
        crackPath(crackB1.map(function (p) { return [-p[0], p[1], p[2]]; }), 0.007, 0.0035, 1.0);
        crackPath(crackB2, 0.0065, 0.0032, 0.95);
        crackPath(crackB2.map(function (p) { return [-p[0], p[1], p[2]]; }), 0.0065, 0.0032, 0.95);
        crackPath(crackB3, 0.006, 0.003, 0.9);
        crackPath(crackB3.map(function (p) { return [-p[0], p[1], p[2]]; }), 0.006, 0.003, 0.9);

        /* ---------- 胸甲：两侧大块暗铁穹顶胸板 + 金环镶边 + 顶部金脊 + 铆钉 + 胸骨熔岩沟 ---------- */
        // 胸骨底沟（暗色衬底，让熔岩裂纹更有深度）
        addTube(b, [0, 0.300, 1.235], [0.004, 0.334, 1.16], 0.027, 0.030, 8, function (ii, jj) { return mul(mix([26, 10, 12], [58, 20, 20], 0.3 + 0.3 * ii), 0.84 + 0.16 * Math.cos(jj / 8 * TAU)); }, M_SKIN, false);
        addTube(b, [0.004, 0.334, 1.16], [0, 0.344, 1.055], 0.030, 0.025, 8, function (ii, jj) { return mul(mix([58, 20, 20], [30, 12, 14], 0.25 + 0.35 * ii), 0.84 + 0.16 * Math.cos(jj / 8 * TAU)); }, M_SKIN, false);
        for (q = -1; q <= 1; q += 2) {
          (function (q) {
            var pcx = q * 0.166, pcy = 0.284, pcz = 1.118, prx = 0.153, pry = 0.113, prz = 0.140;
            addSphere(b, pcx, pcy, pcz, prx, pry, prz, 22, 11, function (tt, aa, sl) {
              var sa = Math.sin(aa), ca = Math.cos(aa), up = clamp01(sl * 0.5 + 0.5);
              var c = mix(ARMORD, ARMOR, 0.28 + 0.44 * up);
              var glint = clamp01(0.10 + 0.62 * up + 0.22 * Math.max(0, sl + q * ca * 0.18) + 0.10 * Math.max(0, sa - 0.55));
              c = mix(c, ARMORL, glint);
              c = mix(c, [184, 170, 194], clamp01(0.20 + 0.52 * up) * Math.max(0, sa - 0.15) * Math.max(0, 0.35 + 0.65 * Math.max(0, q * ca)));
              if (sl < -0.42) c = mix(c, ARMORD, clamp01((-sl - 0.42) * 2.0));
              return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
            }, M_STEEL);
            // 胸板正面金环（贴在穹顶表面，形成环形浮雕）
            addTorus(b, pcx, pcy + 0.090, pcz - 0.004, 0.104, 0.0125, 22, 5, function (aa, bb) {
              return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(aa * TAU * 6))), 0.84 + 0.16 * Math.max(0, Math.sin(aa * TAU * 0.5 + 0.6)));
            }, M_GOLDR, 'xz');
            addTorus(b, pcx, pcy + 0.100, pcz - 0.004, 0.086, 0.0075, 20, 4, function (aa, bb) {
              return mul(mix(ARMOR, ARMORL, clamp01(0.34 + 0.36 * Math.sin(bb * TAU))), 0.86 + 0.14 * Math.cos(aa * TAU));
            }, M_METAL, 'xz');
            // 顶部金脊（沿穹顶上缘的弧形镶边）
            var gp = [], gaList = [2.25, 1.95, 1.62, 1.28, 0.94, 0.62];
            for (k = 0; k < gaList.length; k++) {
              var glat = 0.72, gcl = Math.cos(glat), gsl = Math.sin(glat);
              gp.push([pcx + prx * 1.025 * gcl * Math.cos(gaList[k]), pcy + pry * 1.025 * gcl * Math.sin(gaList[k]), pcz + prz * 1.025 * gsl]);
            }
            for (k = 0; k < gp.length - 1; k++) {
              (function (k) {
                addTube(b, gp[k], gp[k + 1], 0.015 - k * 0.0012, 0.014 - k * 0.0012, 7, function (ii, jj) {
                  return mul(mix(TRIMD, TRIML, clamp01(0.36 + 0.16 * k + 0.34 * ii + 0.12 * Math.sin(jj / 7 * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 7 * TAU + 0.4)));
                }, M_GOLDR, k === 0 || k === gp.length - 2, TRIM);
              })(k);
            }
            // 铆钉：外上缘 3 枚 + 内上缘 2 枚 + 下缘 2 枚
            domeRivets(b, pcx, pcy, pcz, prx * 1.02, pry * 1.02, prz * 1.02, 0.50, 0.82, 0.44, 1, 0.013, [232, 224, 240], M_STEEL);
            for (k = 0; k < 3; k++) {
              var rlon = 0.82 + k * 0.20, rlat = 0.18 - k * 0.08;
              var rcl = Math.cos(rlat), rsl = Math.sin(rlat);
              rivet(b, pcx + prx * 1.02 * rcl * Math.cos(rlon), pcy + pry * 1.02 * rcl * Math.sin(rlon), pcz + prz * 1.02 * rsl, 0.013, k === 1 ? TRIML : [232, 224, 240], k === 1 ? M_GOLDR : M_STEEL);
            }
            for (k = 0; k < 2; k++) {
              var slon = 1.96 - k * 0.17, slat = 0.12 - k * 0.10;
              var scl = Math.cos(slat), ssl = Math.sin(slat);
              rivet(b, pcx + prx * 1.02 * scl * Math.cos(slon), pcy + pry * 1.02 * scl * Math.sin(slon), pcz + prz * 1.02 * ssl, 0.0125, [236, 228, 244], M_STEEL);
            }
            for (k = 0; k < 2; k++) {
              var llon = 1.00 + k * 0.34, llat = -0.62;
              var lcl = Math.cos(llat), lsl = Math.sin(llat);
              rivet(b, pcx + prx * 1.02 * lcl * Math.cos(llon), pcy + pry * 1.02 * lcl * Math.sin(llon), pcz + prz * 1.02 * lsl, 0.012, [220, 212, 232], M_STEEL);
            }
          })(q);
        }
        // 胸骨沟熔岩裂纹（沿沟锯齿轮回，上下连接腹裂）
        crackPath([[0.000, 0.302, 1.238], [0.018, 0.324, 1.215], [-0.014, 0.336, 1.182], [0.016, 0.344, 1.148], [-0.012, 0.348, 1.114], [0.010, 0.350, 1.084], [0.000, 0.352, 1.060]], 0.013, 0.010, 1.0);
        crackPath([[0.016, 0.344, 1.148], [0.050, 0.320, 1.168], [0.034, 0.332, 1.190], [0.070, 0.304, 1.205]], 0.0075, 0.0035, 1.0);
        crackPath([[-0.012, 0.348, 1.114], [-0.052, 0.328, 1.128], [-0.034, 0.338, 1.102], [-0.070, 0.312, 1.090]], 0.0075, 0.0035, 1.0);
        // 锁骨下方两枚胸甲吊钉（金座 + 熔岩小钉）
        for (q = -1; q <= 1; q += 2) {
          addSphere(b, q * 0.062, 0.342, 1.238, 0.022, 0.016, 0.022, 8, 5, function () { return TRIM; }, M_GOLDR);
          addSphere(b, q * 0.062, 0.356, 1.238, 0.011, 0.008, 0.011, 8, 5, function () { return LAVAL; }, M_LAVA);
        }

        /* ---------- 护颈：金色护颈环 + 暗铁叠甲 + 脖子 ---------- */
        addLathe(b, 0, 0.012, [1.275, 1.300, 1.325, 1.345, 1.365, 1.385, 1.400], [0.128, 0.134, 0.142, 0.148, 0.146, 0.138, 0.122], 18,
          function (r, z, tt, jj) {
            var aa = jj / 18 * TAU, sa = Math.sin(aa);
            var c = mix(SKIND, SKIN, 0.24 + 0.36 * tt + 0.20 * Math.max(0, sa));
            c = mix(c, SKINM, clamp01(0.10 + 0.26 * tt) * Math.max(0, sa));
            return mul(c, 0.76 + 0.24 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_SKIN);
        // 护颈甲（后高前低的叠片，用三圈弧形甲片绕到两侧）
        arcPlate(b, Math.PI / 2, 1.10, 1.318, 1.268, 0.178, 0.208, 0.026, ARMOR, ARMORD, M_METAL, 0.055, 6);
        arcPlate(b, Math.PI / 2, 0.66, 1.342, 1.300, 0.158, 0.182, 0.023, ARMORL, ARMOR, M_STEEL, 0.05, 4);
        addTorus(b, 0, 0.010, 1.268, 0.198, 0.022, 24, 6, function (aa, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(aa * TAU * 6))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.3)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0.010, 1.304, 0.166, 0.014, 22, 5, function (aa, bb) {
          return mul(mix(TRIMD, TRIM, clamp01(0.36 + 0.40 * Math.sin(bb * TAU))), 0.86 + 0.14 * Math.max(0, Math.cos(aa * TAU + 0.3)));
        }, M_GOLDR, 'xy');
        rivetRing(b, 0, 0.010, 1.286, 0.196, 9, 0.011, TRIML, M_GOLDR, Math.PI / 2, 1.8);
        // 喉部三道暗铁喉甲
        for (k = 0; k < 3; k++) {
          arcPlate(b, Math.PI / 2, 0.42 - k * 0.04, 1.392 - k * 0.030, 1.362 - k * 0.030, 0.128 + k * 0.008, 0.142 + k * 0.008, 0.020, k === 0 ? ARMORL : ARMOR, k === 0 ? ARMOR : ARMORD, M_STEEL, 0.06, 3);
        }

        /* ---------- 巨型肩甲：三层穹顶（放射棱纹）+ 金环 + 铆钉 + 肋骨状尖刺座 + 三根分节骨刺 ---------- */
        var pZ = [1.155, 1.175, 1.205, 1.245, 1.290, 1.335, 1.372, 1.395];
        var pR = [0.208, 0.236, 0.248, 0.244, 0.226, 0.190, 0.135, 0.060];
        var uZ = [1.300, 1.322, 1.350, 1.388, 1.425, 1.458, 1.482, 1.495];
        var uR = [0.118, 0.158, 0.168, 0.160, 0.140, 0.112, 0.074, 0.030];
        var cZ = [1.452, 1.470, 1.492, 1.512, 1.528, 1.538];
        var cR = [0.070, 0.088, 0.086, 0.072, 0.046, 0.012];
        for (s = -1; s <= 1; s += 2) {
          (function (s) {
            var px = s * 0.50, py = -0.006;
            // 底层大穹顶：8 道放射棱纹由颜色明暗与几何凸棱共同表现
            addLathe(b, px, py, pZ, pR, 26,
              function (r, z, tt, jj) {
                var aa = jj / 26 * TAU, sa = Math.sin(aa), ca = Math.cos(aa);
                var rib = 0.5 + 0.5 * Math.cos(aa * 8 + 0.35);
                var up = clamp01((tt - 0.10) / 0.90);
                var c = mix(ARMORD, ARMOR, clamp01(0.22 + 0.36 * up + 0.20 * rib * (1 - 0.35 * up)));
                c = mix(c, ARMORL, clamp01(0.08 + 0.50 * up + 0.22 * rib * (0.40 + 0.60 * up) + 0.12 * Math.max(0, sa)));
                c = mix(c, [180, 166, 190], clamp01(0.24 * up * Math.max(0, ca * s)) * (0.40 + 0.60 * rib));
                if (tt < 0.13) c = mix(c, ARMORD, 0.45);
                return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
              }, M_STEEL);
            // 大穹顶放射凸棱（正面至外侧 5 道）
            for (k = 0; k < 5; k++) {
              var ra = Math.PI / 2 + (k - 2) * 0.42;
              var prev = [px + pR[1] * 1.018 * Math.cos(ra), py + pR[1] * 1.018 * Math.sin(ra), pZ[1]];
              for (q = 2; q <= 6; q++) {
                var np = [px + pR[q] * 1.020 * Math.cos(ra), py + pR[q] * 1.020 * Math.sin(ra), pZ[q]];
                addTube(b, prev, np, 0.0125 - (q - 2) * 0.0010, 0.0115 - (q - 2) * 0.0010, 6, function (ii, jj) {
                  var ca2 = Math.cos(jj / 6 * TAU + 0.4);
                  return mul(mix(ARMOR, [172, 158, 184], 0.34 + 0.34 * (q - 2) / 5 + 0.24 * ii), 0.82 + 0.18 * Math.max(0, ca2));
                }, M_STEEL, false);
                prev = np;
              }
            }
            // 底缘金环 + 暗铁凸箍 + 大铆钉环
            addTorus(b, px, py, 1.172, 0.232, 0.022, 26, 6, function (aa, bb) {
              return mul(mix(TRIMD, TRIML, clamp01(0.30 + 0.48 * Math.sin(bb * TAU) + 0.16 * Math.sin(aa * TAU * 7))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
            }, M_GOLDR, 'xy');
            addTorus(b, px, py, 1.200, 0.249, 0.012, 26, 5, function (aa, bb) {
              return mul(mix(ARMOR, ARMORL, clamp01(0.28 + 0.42 * Math.sin(bb * TAU))), 0.82 + 0.18 * Math.max(0, Math.cos(aa * TAU)));
            }, M_METAL, 'xy');
            rivetRing(b, px, py, 1.222, 0.245, 9, 0.013, [232, 224, 242], M_STEEL, Math.PI / 2, 2.35);
            rivetRing(b, px, py, 1.336, 0.190, 7, 0.011, TRIML, M_GOLDR, Math.PI / 2, 1.9);

            // 第二层小穹顶甲叶（外移 + 金边）
            var ux = px + s * 0.036, uy = py - 0.010;
            addLathe(b, ux, uy, uZ, uR, 22,
              function (r, z, tt, jj) {
                var aa = jj / 22 * TAU, sa = Math.sin(aa), ca = Math.cos(aa);
                var rib = 0.5 + 0.5 * Math.cos(aa * 7 + 0.8);
                var up = clamp01(tt);
                var c = mix(ARMORD, ARMOR, clamp01(0.25 + 0.38 * up + 0.18 * rib));
                c = mix(c, ARMORL, clamp01(0.10 + 0.58 * up + 0.20 * rib * (0.5 + 0.5 * up) + 0.10 * Math.max(0, sa)));
                c = mix(c, [186, 174, 198], clamp01(0.26 * up * Math.max(0, ca * s + 0.2)) * (0.45 + 0.55 * rib));
                return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
              }, M_STEEL);
            addTorus(b, ux, uy, 1.326, 0.160, 0.016, 22, 5, function (aa, bb) {
              return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(aa * TAU * 6))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
            }, M_GOLDR, 'xy');
            rivetRing(b, ux, uy, 1.345, 0.163, 7, 0.011, [236, 228, 244], M_STEEL, Math.PI / 2, 1.8);

            // 第三层小穹顶冠片（外后移 + 金边）
            var cx2 = px + s * 0.052, cy2 = py - 0.022;
            addLathe(b, cx2, cy2, cZ, cR, 18,
              function (r, z, tt, jj) {
                var aa = jj / 18 * TAU, sa = Math.sin(aa), ca = Math.cos(aa), up = clamp01(tt);
                var rib = 0.5 + 0.5 * Math.cos(aa * 6 + 0.2);
                var c = mix(ARMORD, ARMOR, 0.25 + 0.36 * up + 0.14 * rib);
                c = mix(c, ARMORL, clamp01(0.15 + 0.56 * up + 0.18 * rib) + 0.08 * Math.max(0, sa));
                c = mix(c, [196, 184, 208], clamp01(0.30 * up * Math.max(0, ca * s)) * (0.5 + 0.5 * rib));
                return mul(c, 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
              }, M_STEEL);
            addTorus(b, cx2, cy2, 1.462, 0.085, 0.012, 18, 5, function (aa, bb) {
              return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
            }, M_GOLDR, 'xy');
            rivetRing(b, cx2, cy2, 1.478, 0.085, 5, 0.010, TRIML, M_GOLDR, Math.PI / 2, 1.6);

            // 外侧金色翼片（三层护翼，让肩部轮廓更锐利）
            addHexa(b,
              [[px + s * 0.142, -0.070, 1.276], [px + s * 0.192, -0.060, 1.258], [px + s * 0.238, -0.012, 1.292], [px + s * 0.168, 0.014, 1.326]],
              [[px + s * 0.146, -0.062, 1.326], [px + s * 0.202, -0.048, 1.318], [px + s * 0.258, -0.006, 1.374], [px + s * 0.164, 0.020, 1.388]],
              TRIMD, TRIML, M_GOLDR);
            addHexa(b,
              [[px + s * 0.130, -0.082, 1.352], [px + s * 0.176, -0.072, 1.340], [px + s * 0.214, -0.032, 1.382], [px + s * 0.150, -0.008, 1.408]],
              [[px + s * 0.132, -0.072, 1.392], [px + s * 0.184, -0.060, 1.392], [px + s * 0.226, -0.022, 1.448], [px + s * 0.150, 0.004, 1.454]],
              TRIMD, TRIM, M_GOLDR);
            rivet(b, ux + s * 0.150, -0.030, 1.378, 0.013, TRIML, M_GOLDR);

            // 主骨刺（向上外后弯，根深尖亮，分节带节环）
            var mpx = px + s * 0.052, mpy = py - 0.020;
            var mpts = [[mpx, mpy, 1.398], [px + s * 0.110, -0.034, 1.505], [px + s * 0.195, -0.058, 1.632], [px + s * 0.236, -0.080, 1.778], [px + s * 0.222, -0.104, 1.920]];
            // 尖刺座：暗铁球座 + 金环 + 5 根肋骨状护爪
            addSphere(b, mpx, mpy, 1.432, 0.084, 0.086, 0.066, 12, 7, function (tt, aa, sl) {
              return mul(mix(ARMORD, ARMORL, clamp01(0.22 + 0.50 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(aa))), 0.82 + 0.18 * Math.max(0, Math.sin(aa)));
            }, M_STEEL);
            addTorus(b, mpx, mpy, 1.438, 0.074, 0.016, 18, 5, function (aa, bb) {
              return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(aa * TAU * 5))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
            }, M_GOLDR, 'xy');
            for (q = 0; q < 5; q++) {
              var rba = q / 5 * TAU + 0.35, rcb = Math.cos(rba), rsb = Math.sin(rba);
              var rb0 = [mpx + rcb * 0.098, mpy + rsb * 0.098, 1.404];
              var rb1 = [mpx + s * 0.022 + rcb * 0.078, mpy + rsb * 0.078, 1.462];
              var rb2 = [mpx + s * 0.055 + rcb * 0.042, mpy + rsb * 0.042, 1.516];
              addTube(b, rb0, rb1, 0.015, 0.013, 6, function (ii, jj) { return mul(mix(ARMOR, [172, 160, 186], 0.30 + 0.36 * ii), 0.82 + 0.18 * Math.max(0, Math.cos(jj / 6 * TAU + 0.4))); }, M_STEEL, true, ARMORL);
              addTube(b, rb1, rb2, 0.013, 0.008, 6, function (ii, jj) { return mul(mix([164, 150, 176], [232, 222, 242], 0.20 + 0.50 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 6 * TAU + 0.4))); }, M_STEEL, true, [220, 210, 232]);
            }
            spike(b, mpts, [0.060, 0.055, 0.043, 0.028, 0.003], 12, HORND, HORN, HORNL, M_BONE, true);

            // 前侧骨刺（较短，向前上）
            var fpx = px + s * 0.038, fpy = 0.040;
            var fpts = [[fpx, fpy, 1.386], [px + s * 0.082, 0.074, 1.492], [px + s * 0.122, 0.088, 1.596], [px + s * 0.134, 0.078, 1.694]];
            addSphere(b, fpx, fpy, 1.395, 0.060, 0.060, 0.046, 10, 6, function (tt, aa, sl) { return mul(mix(ARMORD, ARMORL, clamp01(0.24 + 0.48 * (sl * 0.5 + 0.5))), 0.82 + 0.18 * Math.max(0, Math.sin(aa))); }, M_STEEL);
            addTorus(b, fpx, fpy, 1.400, 0.054, 0.013, 14, 5, function () { return mix(TRIMD, TRIML, 0.62); }, M_GOLDR, 'xy');
            spike(b, fpts, [0.046, 0.038, 0.024, 0.003], 10, HORND, HORN, HORNL, M_BONE, true);

            // 后侧骨刺（较短，向后上）
            var bpx = px + s * 0.028, bpy = -0.094;
            var bpts = [[bpx, bpy, 1.378], [px + s * 0.072, -0.150, 1.466], [px + s * 0.112, -0.204, 1.566], [px + s * 0.120, -0.236, 1.660]];
            addSphere(b, bpx, bpy, 1.390, 0.058, 0.060, 0.046, 10, 6, function (tt, aa, sl) { return mul(mix(ARMORD, ARMORL, clamp01(0.24 + 0.46 * (sl * 0.5 + 0.5))), 0.82 + 0.18 * Math.max(0, Math.sin(aa))); }, M_STEEL);
            addTorus(b, bpx, bpy, 1.396, 0.052, 0.013, 14, 5, function () { return mix(TRIMD, TRIML, 0.58); }, M_GOLDR, 'xy');
            spike(b, bpts, [0.044, 0.036, 0.023, 0.003], 10, HORND, HORN, HORNL, M_BONE, true);

            // 肩甲内侧连接护片（暗铁，遮挡躯干与肩甲缝）
            addSphere(b, s * 0.372, -0.005, 1.218, 0.105, 0.130, 0.078, 14, 8, function (tt, aa, sl) {
              return mul(mix(ARMORD, ARMORL, clamp01(0.24 + 0.48 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(aa))), 0.82 + 0.18 * Math.max(0, Math.sin(aa)));
            }, M_STEEL);
          })(s);
        }

        /* ---------- 背部：外壳背甲片 + 肩胛甲 + 下缘金边 + 脊椎 5 根后翘骨刺 ---------- */
        arcPlate(b, -Math.PI / 2, 1.08, 1.278, 0.876, 0.294, 0.226, 0.046, mix(ARMOR, ARMORL, 0.48), mix(ARMORD, ARMOR, 0.55), M_METAL, 0.095, 8);
        arcPlate(b, -Math.PI / 2, 1.04, 0.912, 0.876, 0.240, 0.248, 0.054, TRIM, TRIMD, M_GOLDR, 0.095, 8);
        for (s = -1; s <= 1; s += 2) {
          addSphere(b, s * 0.156, -0.252, 1.140, 0.118, 0.078, 0.114, 16, 9, function (tt, aa, sl) {
            var sa = Math.sin(aa), ca = Math.cos(aa), up = clamp01(sl * 0.5 + 0.5);
            var c = mix(ARMORD, ARMOR, 0.25 + 0.42 * up + 0.12 * Math.sin(aa * 3));
            return mix(c, ARMORL, clamp01(0.08 + 0.50 * up + 0.16 * Math.max(0, -sa)));
          }, M_STEEL);
          addTorus(b, s * 0.156, -0.305, 1.140, 0.086, 0.011, 18, 5, function (aa, bb) {
            return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.44 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU)));
          }, M_GOLDR, 'xz');
        }
        var backRivA = [-Math.PI / 2 - 0.72, -Math.PI / 2 + 0.72, -Math.PI / 2 - 0.36, -Math.PI / 2 + 0.36];
        for (k = 0; k < backRivA.length; k++) {
          var bra = backRivA[k];
          rivet(b, Math.cos(bra) * 0.318, Math.sin(bra) * 0.318, 1.232, 0.014, [232, 224, 242], M_STEEL);
          rivet(b, Math.cos(bra) * 0.312, Math.sin(bra) * 0.312, 0.965, 0.013, TRIML, M_GOLDR);
        }
        // 脊柱中轴护板（暗铁 + 熔岩小钉，骨刺之间露出）
        for (k = 0; k < 4; k++) {
          var svz = 1.238 - k * 0.085;
          addGem(b, 0, svz, 0.040, 0.046, -0.305 - 0.006 * Math.sin(k), -0.265, ARMORD, ARMORL, M_STEEL);
          addSphere(b, 0, -0.333 - 0.004 * Math.sin(k), svz, 0.016, 0.014, 0.018, 8, 5, function (tt, aa, sl) { return mix(LAVA, LAVAL, clamp01(0.35 + 0.4 * (sl * 0.5 + 0.5))); }, M_LAVA);
        }
        var spZ = [1.262, 1.174, 1.086, 0.998, 0.920], spR = [0.048, 0.052, 0.050, 0.044, 0.034];
        for (k = 0; k < spZ.length; k++) {
          (function (k) {
            var z0 = spZ[k], rr = spR[k], yb = -0.300 - 0.024 * Math.sin(k * 0.9 + 0.4);
            var pts = [[0, yb, z0], [0, yb - 0.064, z0 + 0.044], [0, yb - 0.124, z0 + 0.106], [0, yb - 0.158, z0 + 0.180]];
            // 骨刺基座（暗铁环座）
            addSphere(b, 0, yb - 0.004, z0, rr * 1.45, rr * 0.90, rr * 1.20, 10, 6, function (tt, aa, sl) {
              return mul(mix(ARMORD, ARMORL, clamp01(0.25 + 0.42 * (sl * 0.5 + 0.5))), 0.82 + 0.18 * Math.max(0, Math.sin(aa)));
            }, M_STEEL);
            addTorus(b, 0, yb - 0.032, z0, rr * 1.08, 0.011, 12, 4, function (aa, bb) { return mul(mix(TRIMD, TRIML, clamp01(0.34 + 0.42 * Math.sin(bb * TAU))), 0.86 + 0.14 * Math.max(0, Math.cos(aa * TAU))); }, M_GOLDR, 'xz');
            spike(b, pts, [rr, rr * 0.82, rr * 0.54, 0.003], 10, HORND, HORN, HORNL, M_BONE, true);
          })(k);
        }

        /* ---------- 头部：恶魔颅骨 + V 形重眉骨 + 三层发光眼 + 鼻吻/鼻孔 + 上下颚/牙列/下獠牙 + 下颌骨刺 ---------- */
        var HX = 0, HY = 0.072, HZ = 1.535;
        addSphere(b, HX, HY, HZ, 0.176, 0.188, 0.168, 24, 13,
          function (tt, aa, sl) {
            var sa = Math.sin(aa), ca = Math.cos(aa), up = clamp01(sl * 0.5 + 0.5);
            var c = mix(SKIND, SKINM, clamp01(0.20 + 0.40 * up + 0.18 * sa));
            c = mix(c, SKINL, clamp01(0.05 + 0.22 * up) * Math.max(0, sa - 0.10) * 0.95);
            // 眼窝带阴影
            if (sa > 0.30 && sl > -0.24 && sl < 0.34) {
              var edge = clamp01((sa - 0.30) * 2.4) * clamp01((0.34 - sl) * 7.0) * clamp01((sl + 0.24) * 6.0);
              c = mix(c, [42, 11, 13], 0.65 * edge);
            }
            // 颧骨下方凹影
            if (sa > 0.25 && sl < -0.12 && sl > -0.58) {
              var edge2 = clamp01((sa - 0.25) * 1.8) * clamp01((sl + 0.58) * 4.5) * clamp01((-0.12 - sl) * 5.6) * clamp01(1 - Math.abs(ca) * 0.72);
              c = mix(c, SKIND, 0.52 * edge2);
            }
            if (sl < -0.45) c = mix(c, SKIND, 0.50);
            return mul(c, 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_SKIN);

        // 眉心/鼻梁上段隆起
        addTube(b, [0, 0.222, 1.628], [0, 0.262, 1.590], 0.036, 0.031, 9, function (ii, jj) {
          return mul(mix(SKINM, SKINL, 0.25 + 0.45 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 9 * TAU + 0.3)));
        }, M_SKIN, false);
        addTube(b, [0, 0.262, 1.590], [0, 0.312, 1.520], 0.031, 0.038, 9, function (ii, jj) {
          return mul(mix(SKIN, SKINL, 0.30 + 0.42 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 9 * TAU + 0.3)));
        }, M_SKIN, false);

        // 沉重 V 形眉骨（内低外高，压在眼睛上方）
        for (s = -1; s <= 1; s += 2) {
          (function (s) {
            var browB = [[s * 0.020, 0.294, 1.580], [s * 0.018, 0.225, 1.590], [s * 0.158, 0.122, 1.616], [s * 0.152, 0.198, 1.610]];
            var browT = [[s * 0.018, 0.266, 1.614], [s * 0.016, 0.216, 1.618], [s * 0.163, 0.114, 1.658], [s * 0.148, 0.184, 1.649]];
            hexaM(b, browB, browT, SKINM, SKINL, M_SKIN, s < 0);
            // 眉骨内下缘的深色阴影条（让眉眼更凶）
            addTube(b, [s * 0.026, 0.286, 1.578], [s * 0.140, 0.204, 1.606], 0.014, 0.014, 6, function (ii, jj) {
              return mul(mix([48, 12, 14], SKINM, 0.30 + 0.25 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 6 * TAU)));
            }, M_SKIN, false);

            // 眼窝暗腔（外圈）
            addSphere(b, s * 0.081, 0.229, 1.557, 0.058, 0.036, 0.037, 14, 7, function (tt, aa, sl) {
              return mul(mix([20, 6, 9], [58, 18, 18], clamp01(0.20 + 0.45 * (sl * 0.5 + 0.5))), 0.86 + 0.14 * Math.max(0, Math.sin(aa)));
            }, M_BLACK);
            // 三层发光眼：外晕暗橙 → 内核亮橙 → 黄白高光
            addSphere(b, s * 0.083, 0.251, 1.557, 0.039, 0.022, 0.022, 12, 7, function () { return [194, 72, 26]; }, M_LAVA);
            addSphere(b, s * 0.085, 0.262, 1.558, 0.027, 0.016, 0.0145, 12, 6, function (tt, aa, sl) { return mix(EYEC, [255, 140, 48], clamp01(0.45 - 0.35 * (sl * 0.5 + 0.5))); }, M_EYE);
            addSphere(b, s * 0.088, 0.272, 1.560, 0.0125, 0.009, 0.0072, 10, 5, function () { return EYEL; }, M_EYE);

            // 颧骨（外上方隆起）+ 颧骨下凹影
            addSphere(b, s * 0.131, 0.182, 1.506, 0.055, 0.082, 0.045, 14, 7, function (tt, aa, sl) {
              var sa = Math.sin(aa), up = clamp01(sl * 0.5 + 0.5);
              var c = mix(SKIND, SKINM, 0.25 + 0.40 * up + 0.12 * sa);
              return mix(c, SKINL, clamp01(0.10 + 0.32 * up + 0.12 * sa));
            }, M_SKIN);
            addTube(b, [s * 0.070, 0.262, 1.511], [s * 0.156, 0.176, 1.545], 0.021, 0.015, 8, function (ii, jj) {
              return mul(mix(SKINM, SKINL, 0.28 + 0.44 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.4)));
            }, M_SKIN, false);
            addSphere(b, s * 0.120, 0.222, 1.470, 0.041, 0.023, 0.031, 10, 6, function (tt, aa, sl) {
              return mul(mix([46, 12, 14], SKIND, 0.35 + 0.35 * (sl * 0.5 + 0.5)), 0.86 + 0.14 * Math.max(0, Math.sin(aa)));
            }, M_SKIN);
          })(s);
        }

        // 鼻吻：鼻头球 + 鼻孔 + 上唇
        addSphere(b, 0, 0.318, 1.494, 0.064, 0.054, 0.046, 16, 9, function (tt, aa, sl) {
          var sa = Math.sin(aa), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIN, SKINM, 0.30 + 0.38 * up + 0.18 * sa);
          return mix(c, SKINL, clamp01(0.14 + 0.34 * up) * Math.max(0, sa));
        }, M_SKIN);
        for (s = -1; s <= 1; s += 2) {
          addSphere(b, s * 0.032, 0.354, 1.480, 0.0185, 0.016, 0.0125, 10, 6, function () { return [20, 6, 8]; }, M_BLACK);
          addTube(b, [s * 0.050, 0.344, 1.500], [s * 0.026, 0.361, 1.496], 0.010, 0.008, 6, function (ii, jj) { return mul(mix(SKIN, SKINL, 0.3 + 0.3 * ii), 0.86 + 0.14 * Math.cos(jj / 6 * TAU)); }, M_SKIN, true, SKINL);
        }
        // 上唇/上颚（熔岩火光从中透出）
        addSphere(b, 0, 0.282, 1.458, 0.108, 0.086, 0.038, 18, 8, function (tt, aa, sl) {
          var sa = Math.sin(aa), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, 0.26 + 0.42 * up + 0.16 * sa);
          c = mix(c, SKINL, clamp01(0.08 + 0.34 * up) * Math.max(0, sa));
          if (sl < -0.35) c = mix(c, [44, 12, 14], 0.45);
          return mul(c, 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN);

        // 口腔暗腔 + 口内熔岩火光（微张嘴）
        addSphere(b, 0, 0.320, 1.414, 0.086, 0.043, 0.025, 16, 8, function (tt, aa, sl) {
          return mix([12, 3, 6], [40, 10, 12], clamp01(0.22 + 0.35 * Math.max(0, sl + 0.4)));
        }, M_BLACK);
        addSphere(b, 0, 0.341, 1.415, 0.058, 0.020, 0.0115, 14, 7, function (tt, aa, sl) {
          return mix([255, 96, 28], [255, 186, 92], clamp01(0.30 + 0.45 * (sl * 0.5 + 0.5)));
        }, M_GLOW);
        for (s = -1; s <= 1; s += 2) {
          addSphere(b, s * 0.030, 0.354, 1.416, 0.017, 0.010, 0.008, 8, 5, function () { return [255, 196, 110]; }, M_GLOW);
        }

        // 下颚 + 下颌角块
        addSphere(b, 0, 0.262, 1.356, 0.103, 0.096, 0.050, 20, 10, function (tt, aa, sl) {
          var sa = Math.sin(aa), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, clamp01(0.22 + 0.38 * up + 0.16 * sa));
          c = mix(c, SKINL, clamp01(0.06 + 0.28 * up) * Math.max(0, sa));
          if (sl < -0.30) c = mix(c, [40, 10, 13], 0.48);
          return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN);
        for (s = -1; s <= 1; s += 2) {
          addSphere(b, s * 0.098, 0.200, 1.384, 0.041, 0.061, 0.053, 12, 7, function (tt, aa, sl) {
            var up = clamp01(sl * 0.5 + 0.5);
            return mul(mix(SKIND, SKINM, 0.26 + 0.42 * up + 0.12 * Math.sin(aa)), 0.82 + 0.18 * Math.max(0, Math.sin(aa)));
          }, M_SKIN);
        }

        // 上排牙齿（7 枚，中短外长）
        var ux = [-0.072, -0.048, -0.024, 0, 0.024, 0.048, 0.072];
        for (k = 0; k < ux.length; k++) {
          var uxx = ux[k], uy = 0.375 - 5.2 * uxx * uxx, uz = 1.432, ul = Math.abs(uxx) > 0.065 ? 0.042 : 0.027, ur = Math.abs(uxx) > 0.065 ? 0.0155 : 0.011;
          fang(b, [uxx, uy, uz], [uxx * 1.04, uy - 0.004, uz - ul], ur, TOOTHD, TOOTHL);
        }
        // 下排牙齿（6 枚，向上）
        var lx = [-0.058, -0.035, -0.012, 0.012, 0.035, 0.058];
        for (k = 0; k < lx.length; k++) {
          var lxx = lx[k], ly = 0.372 - 5.5 * lxx * lxx, lz = 1.396, ll = Math.abs(lxx) > 0.05 ? 0.032 : 0.028, lr = Math.abs(lxx) > 0.05 ? 0.013 : 0.0105;
          fang(b, [lxx, ly, lz], [lxx * 1.03, ly + 0.002, lz + ll], lr, TOOTHD, TOOTH);
        }
        // 两侧粗大下獠牙（外翻上弯）
        for (s = -1; s <= 1; s += 2) {
          addSphere(b, s * 0.086, 0.322, 1.386, 0.033, 0.034, 0.030, 9, 6, function (tt, aa, sl) { return mul(mix(SKIND, SKINM, clamp01(0.30 + 0.40 * (sl * 0.5 + 0.5))), 0.86 + 0.14 * Math.max(0, Math.sin(aa))); }, M_SKIN);
          addTorus(b, s * 0.087, 0.326, 1.389, 0.028, 0.008, 12, 4, function () { return TRIM; }, M_GOLDR, 'xy');
          spike(b, [[s * 0.088, 0.326, 1.392], [s * 0.108, 0.350, 1.418], [s * 0.119, 0.362, 1.456], [s * 0.112, 0.356, 1.494], [s * 0.098, 0.344, 1.514]], [0.026, 0.024, 0.020, 0.013, 0.002], 9, TOOTHD, TOOTH, TOOTHL, M_BONE, false);
        }
        // 下颌角骨刺（每侧两根）
        for (s = -1; s <= 1; s += 2) {
          spike(b, [[s * 0.102, 0.190, 1.382], [s * 0.146, 0.158, 1.366], [s * 0.186, 0.122, 1.338], [s * 0.208, 0.100, 1.298]], [0.030, 0.026, 0.017, 0.002], 8, HORND, HORN, HORNL, M_BONE, true);
          spike(b, [[s * 0.098, 0.168, 1.368], [s * 0.138, 0.120, 1.356], [s * 0.168, 0.078, 1.330], [s * 0.180, 0.050, 1.294]], [0.025, 0.021, 0.014, 0.002], 8, HORND, HORN, HORNL, M_BONE, false);
        }
        // 颏部小骨刺
        spike(b, [[0, 0.310, 1.346], [0, 0.330, 1.318], [0, 0.334, 1.288]], [0.022, 0.015, 0.002], 8, HORND, HORN, HORNL, M_BONE, false);

        /* ---------- 额冠：暗铁头环 + 上下金边 + 中央金座熔岩宝石 ---------- */
        addTorus(b, 0, 0.072, 1.642, 0.147, 0.025, 26, 6, function (aa, bb) {
          var sa = Math.sin(aa * TAU), ca = Math.cos(aa * TAU);
          var c = mix(ARMORD, ARMOR, clamp01(0.26 + 0.42 * Math.sin(bb * TAU) + 0.18 * Math.max(0, sa)));
          c = mix(c, ARMORL, clamp01(0.10 + 0.38 * Math.sin(bb * TAU)) * Math.max(0, sa));
          return mul(c, 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_STEEL, 'xy');
        addTorus(b, 0, 0.072, 1.622, 0.153, 0.010, 26, 5, function (aa, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0.072, 1.668, 0.131, 0.010, 24, 5, function (aa, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        // 额冠正面铆钉（两侧各 3 枚）
        for (s = -1; s <= 1; s += 2) {
          for (k = 0; k < 3; k++) {
            var ca1 = Math.PI / 2 + s * (0.26 + k * 0.19);
            addSphere(b, Math.cos(ca1) * 0.150, 0.072 + Math.sin(ca1) * 0.150, 1.642, 0.0125, 0.0125, 0.0125, 7, 5, function () { return k === 1 ? TRIML : [234, 226, 244]; }, k === 1 ? M_GOLDR : M_STEEL);
          }
        }
        // 额冠中央：金环 + 金座 + 熔岩宝石
        addTorus(b, 0, 0.214, 1.664, 0.052, 0.013, 18, 5, function (aa, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.12 * Math.sin(aa * TAU * 4))), 0.86 + 0.14 * Math.max(0, Math.cos(aa * TAU + 0.2)));
        }, M_GOLDR, 'xz');
        addGem(b, 0, 1.664, 0.045, 0.058, 0.192, 0.226, TRIMD, TRIML, M_GOLDR);
        addGem(b, 0, 1.664, 0.030, 0.042, 0.222, 0.252, LAVAD, LAVAL, M_LAVA);
        // 额冠两侧小尖角座（金边暗铁）
        for (s = -1; s <= 1; s += 2) {
          addSphere(b, s * 0.128, 0.034, 1.660, 0.078, 0.076, 0.064, 12, 7, function (tt, aa, sl) {
            var up = clamp01(sl * 0.5 + 0.5);
            return mul(mix(ARMORD, ARMORL, clamp01(0.24 + 0.44 * up + 0.14 * Math.max(0, sl + 0.3))), 0.82 + 0.18 * Math.max(0, Math.sin(aa)));
          }, M_STEEL);
          addTorus(b, s * 0.134, 0.036, 1.674, 0.066, 0.016, 16, 5, function (aa, bb) {
            return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(aa * TAU * 5))), 0.84 + 0.16 * Math.max(0, Math.cos(aa * TAU + 0.2)));
          }, M_GOLDR, 'xy');
        }

        /* ---------- 一对巨大弯曲犄角：6 段渐细 + 节环 + 外展后上再内收 ---------- */
        for (s = -1; s <= 1; s += 2) {
          var hpts = [[s * 0.108, 0.050, 1.642], [s * 0.188, 0.016, 1.678], [s * 0.286, -0.030, 1.746], [s * 0.356, -0.070, 1.844], [s * 0.376, -0.096, 1.948], [s * 0.340, -0.094, 2.020], [s * 0.280, -0.076, 2.054]];
          spike(b, hpts, [0.070, 0.064, 0.055, 0.044, 0.032, 0.018, 0.003], 12, HORND, HORN, HORNL, M_BONE, true);
          // 角根第二道暗环 + 金环上的刻纹铆钉
          addTorus(b, s * 0.140, 0.036, 1.688, 0.070, 0.010, 16, 4, function (aa, bb) {
            return mul(mix(HORND, HORN, clamp01(0.30 + 0.36 * Math.sin(bb * TAU))), 0.86 + 0.14 * Math.max(0, Math.cos(aa * TAU)));
          }, M_BONE, 'xy');
          for (k = 0; k < 4; k++) {
            var ha = k / 4 * TAU + 0.5;
            addSphere(b, s * 0.134 + Math.cos(ha) * 0.067, 0.036 + Math.sin(ha) * 0.067, 1.674, 0.0105, 0.0105, 0.0105, 6, 4, function () { return TRIML; }, M_GOLDR);
          }
        }
        parts.body = finish(b);
      })();

      /* ==================================================================
         ARM_SWORD（右臂 + 巨剑）：原点为右肩枢轴，静止时自然下垂；poseEnemy 绕 X 轴抬臂挥砍
         ================================================================== */
      (function () {
        var b = new B();
        var q, k, aa;
        /* ---------- 肩球 + 上臂肌肉（肱二头肌 / 肱三头肌鼓起） ---------- */
        addSphere(b, 0, 0, -0.008, 0.138, 0.146, 0.132, 18, 10, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, 0.25 + 0.38 * up + 0.18 * sa);
          return mix(c, SKINL, clamp01(0.10 + 0.28 * up) * Math.max(0, sa));
        }, M_SKIN);
        addLathe(b, 0, 0.010, [-0.365, -0.330, -0.275, -0.215, -0.155, -0.095, -0.040, 0.010],
          [0.098, 0.110, 0.124, 0.132, 0.134, 0.130, 0.128, 0.112], 18,
          function (r, z, tt, jj) {
            var a2 = jj / 18 * TAU, sa = Math.sin(a2), ca = Math.cos(a2);
            var c = mix(SKIND, SKINM, clamp01(0.24 + 0.40 * tt + 0.18 * Math.max(0, sa)));
            c = mix(c, SKINL, clamp01(0.08 + 0.16 * tt) * Math.max(0, sa) * (0.45 + 0.55 * Math.max(0, ca)));
            return mul(c, 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_SKIN);
        // 肱二头肌（前侧鼓起）
        addSphere(b, 0, 0.064, -0.190, 0.100, 0.096, 0.146, 16, 9, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, clamp01(0.25 + 0.36 * up + 0.20 * sa));
          return mix(c, SKINL, clamp01(0.10 + 0.42 * up) * Math.max(0, sa) * 0.9);
        }, M_SKIN);
        // 肱三头肌（后侧）
        addSphere(b, 0, -0.056, -0.172, 0.090, 0.082, 0.142, 14, 8, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          return mul(mix(SKIND, SKINM, clamp01(0.22 + 0.34 * up - 0.10 * sa)), 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN);
        // 肩外侧暗铁小护片（连接肩甲下缘）
        addSphere(b, 0.078, 0.0, -0.052, 0.076, 0.112, 0.096, 12, 7, function (tt, a2, sl) {
          var sa = Math.sin(a2), ca = Math.cos(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(ARMORD, ARMOR, 0.26 + 0.40 * up);
          return mul(mix(c, ARMORL, clamp01(0.08 + 0.46 * up + 0.14 * Math.max(0, ca))), 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_STEEL);
        // 双层金臂环（内衬皮革 + 两道金箍 + 铆钉）
        addLathe(b, 0, 0.010, [-0.126, -0.114, -0.062, -0.046], [0.127, 0.137, 0.139, 0.126], 20,
          function (r, z, tt, jj) { var a2 = jj / 20 * TAU, sa = Math.sin(a2); return mul(mix(LEATHD, LEATHL, 0.24 + 0.38 * tt + 0.20 * Math.max(0, sa)), 0.82 + 0.18 * Math.max(0, 0.45 + 0.55 * sa)); }, M_LEATHER);
        addTorus(b, 0, 0.010, -0.108, 0.136, 0.015, 22, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(a2 * TAU * 6))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0.010, -0.068, 0.141, 0.021, 22, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.30 + 0.48 * Math.sin(bb * TAU) + 0.14 * Math.sin(a2 * TAU * 6 + 0.8))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        // 臂环正面三枚刻纹金钉（x=0.02? 正面 -y 朝向镜头？身体前方是 +y，此处面向 +y 的弧段 a≈PI/2）
        for (k = -1; k <= 1; k++) {
          var baa = Math.PI / 2 + k * 0.34;
          addSphere(b, Math.cos(baa) * 0.143, 0.010 + Math.sin(baa) * 0.143, -0.068, 0.013, 0.013, 0.013, 7, 5, function () { return TRIML; }, M_GOLDR);
        }

        /* ---------- 肘甲 + 肘后骨刺 ---------- */
        addSphere(b, 0, 0.018, -0.372, 0.124, 0.128, 0.118, 18, 10, function (tt, a2, sl) {
          var sa = Math.sin(a2), ca = Math.cos(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(ARMORD, ARMOR, 0.25 + 0.42 * up);
          c = mix(c, ARMORL, clamp01(0.10 + 0.58 * up + 0.18 * Math.max(0, sa) + 0.12 * Math.max(0, ca)));
          c = mix(c, [182, 170, 194], clamp01(0.22 + 0.50 * up) * Math.max(0, sa) * Math.max(0, ca) * 0.75);
          return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_STEEL);
        // 肘甲金箍（环面略倾斜感：前后两道环）
        addTorus(b, 0, 0.040, -0.430, 0.096, 0.014, 18, 5, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.44 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU)));
        }, M_GOLDR, 'xy');
        for (k = -1; k <= 1; k += 2) {
          rivet(b, k * 0.092, 0.066, -0.340, 0.013, TRIML, M_GOLDR);
        }
        rivet(b, 0, 0.145, -0.382, 0.015, [236, 228, 244], M_STEEL);
        // 肘后骨刺（向后上翘，分节）
        spike(b, [[0, -0.070, -0.365], [0, -0.124, -0.386], [0, -0.176, -0.420], [0, -0.206, -0.468]], [0.044, 0.038, 0.024, 0.003], 10, HORND, HORN, HORNL, M_BONE, true);

        /* ---------- 前臂 + 暗铁护腕 + 金腕环 + 铆钉 ---------- */
        addTube(b, [0, 0.036, -0.384], [0, 0.104, -0.592], 0.108, 0.092, 16, function (ii, jj) {
          var a2 = jj / 16 * TAU, sa = Math.sin(a2), ca = Math.cos(a2);
          var c = mix(SKIND, SKINM, 0.25 + 0.36 * ii + 0.16 * Math.max(0, sa));
          c = mix(c, SKINL, clamp01(0.08 + 0.14 * ii) * Math.max(0, ca));
          return mul(c, 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN, false);
        addTube(b, [0, 0.052, -0.448], [0, 0.102, -0.592], 0.118, 0.104, 20, function (ii, jj) {
          var a2 = jj / 20 * TAU, gl = 0.5 + 0.5 * Math.cos(a2 + 0.75);
          var c = mix(ARMORD, ARMOR, clamp01(0.24 + 0.38 * ii + 0.18 * gl));
          c = mix(c, ARMORL, clamp01(0.08 + 0.46 * ii + 0.26 * gl));
          c = mix(c, [184, 172, 196], clamp01(0.10 + 0.30 * ii) * gl * gl);
          return mul(c, 0.82 + 0.18 * gl);
        }, M_STEEL, true, ARMORD);
        // 护腕正面中脊（三层棱片，根深尖亮）
        addTube(b, [0, 0.166, -0.462], [0, 0.190, -0.520], 0.020, 0.024, 8, function (ii, jj) { return mul(mix(ARMOR, ARMORL, 0.30 + 0.42 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.3))); }, M_STEEL, true, ARMORL);
        addTube(b, [0, 0.190, -0.520], [0, 202 / 1000, -0.572], 0.024, 0.013, 8, function (ii, jj) { return mul(mix(ARMORL, [196, 184, 208], 0.25 + 0.50 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.3))); }, M_STEEL, true, [206, 194, 218]);
        for (k = -1; k <= 1; k += 2) {
          rivet(b, k * 0.060, 0.166, -0.495, 0.011, [234, 226, 244], M_STEEL);
          rivet(b, k * 0.052, 0.184, -0.548, 0.010, TRIML, M_GOLDR);
        }
        // 上下金腕环
        addTorus(b, 0, 0.052, -0.450, 0.119, 0.016, 20, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.12 * Math.sin(a2 * TAU * 5))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0.102, -0.578, 0.105, 0.018, 20, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.30 + 0.48 * Math.sin(bb * TAU) + 0.12 * Math.sin(a2 * TAU * 5 + 0.9))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        rivetRing(b, 0, 0.102, -0.588, 0.107, 5, 0.010, TRIML, M_GOLDR, Math.PI / 2, 1.6);

        /* ---------- 握剑巨拳：掌骨球 + 指节球 + 手指段 + 拇指 ---------- */
        addSphere(b, 0, 0.122, -0.646, 0.104, 0.118, 0.104, 18, 10, function (tt, a2, sl) {
          var sa = Math.sin(a2), ca = Math.cos(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, clamp01(0.26 + 0.40 * up + 0.18 * sa));
          c = mix(c, SKINL, clamp01(0.08 + 0.34 * up) * Math.max(0, sa));
          return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN);
        var kxs = [-0.068, -0.023, 0.023, 0.068];
        for (k = 0; k < 4; k++) {
          (function (k) {
            var kx = kxs[k], ky = 0.204 - Math.abs(k - 1.5) * 0.008, kz = -0.628 + Math.abs(k - 1.5) * 0.006;
            addSphere(b, kx, ky, kz, 0.031, 0.036, 0.034, 10, 6, function (tt, a2, sl) {
              var c = mix(SKIN, SKINM, clamp01(0.30 + 0.35 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(a2)));
              return mix(c, SKINL, clamp01(0.16 + 0.42 * (sl * 0.5 + 0.5)));
            }, M_SKIN);
            // 手指段（从指节向下包住剑柄）
            addTube(b, [kx, ky - 0.010, kz - 0.020], [kx * 1.04, ky - 0.062, kz - 0.094], 0.028, 0.024, 8, function (ii, jj) {
              var gl = 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.4));
              return mul(mix(SKINM, SKINL, 0.20 + 0.38 * ii), gl);
            }, M_SKIN, true, SKIND);
          })(k);
        }
        addSphere(b, -0.098, 0.148, -0.632, 0.034, 0.058, 0.048, 10, 6, function (tt, a2, sl) {
          var up = clamp01(sl * 0.5 + 0.5);
          return mix(SKIN, SKINL, clamp01(0.24 + 0.38 * up + 0.12 * Math.sin(a2)));
        }, M_SKIN);

        /* ================= 巨剑：长握柄（皮缠 + 双金箍 + 熔岩配重球）+ 立体护手 + 分面宽刃 ================= */
        var hx = -0.020, hy = 0.136, hz = -0.632, dY = 0.5, dZ = 0.8660254;
        // 沿剑轴 s 与面法向 u 的取点（u>0 为朝向镜头的前剑面）
        function bp(ss, xx, uu) { return [hx + xx, hy + dY * ss + dZ * uu, hz + dZ * ss - dY * uu]; }
        // 握柄：7 段皮缠（明暗交替、每段自带环向高光）
        for (k = 0; k < 7; k++) {
          var s0 = -0.146 + k * 0.0365, s1 = s0 + 0.0365;
          (function (k, s0, s1) {
            addTube(b, bp(s0, 0, 0), bp(s1, 0, 0), 0.0255, 0.0255, 12, function (ii, jj) {
              var gl = 0.5 + 0.5 * Math.cos(jj / 12 * TAU + 0.65 + k * 0.85);
              var c = mix(LEATHD, LEATHL, clamp01(0.22 + 0.30 * (k % 2) + 0.26 * gl + 0.14 * ii));
              return mul(c, 0.82 + 0.18 * gl);
            }, M_LEATHER, false);
          })(k, s0, s1);
        }
        // 双金箍（握柄上下口，粗金环 + 暗铁垫圈）
        var gsList = [-0.150, 0.094];
        for (k = 0; k < 2; k++) {
          (function (k) {
            var gs = gsList[k];
            addTube(b, bp(gs - 0.014, 0, 0), bp(gs + 0.014, 0, 0), 0.033, 0.033, 14, function (ii, jj) {
              var gl = 0.5 + 0.5 * Math.cos(jj / 14 * TAU + 0.7);
              return mul(mix(TRIMD, TRIML, clamp01(0.24 + 0.42 * ii + 0.30 * gl)), 0.84 + 0.16 * gl);
            }, M_GOLDR, true, TRIML);
            addTube(b, bp(gs - 0.022, 0, 0), bp(gs - 0.012, 0, 0), 0.030, 0.034, 12, function () { return ARMOR; }, M_METAL, true, ARMORD);
          })(k);
        }
        // 配重球：金球 + 四枚金棱钉 + 尾端熔岩核心 + 金环
        var pm = bp(-0.182, 0, 0);
        addSphere(b, pm[0], pm[1], pm[2], 0.047, 0.047, 0.047, 14, 8, function (tt, a2, sl) {
          var gl = 0.5 + 0.5 * Math.cos(a2 * 2 + sl * 2);
          return mul(mix(TRIMD, TRIML, clamp01(0.26 + 0.44 * (sl * 0.5 + 0.5) + 0.20 * gl)), 0.84 + 0.16 * gl);
        }, M_GOLDR);
        var pe = bp(-0.224, 0, 0);
        addSphere(b, pe[0], pe[1], pe[2], 0.026, 0.026, 0.026, 12, 7, function (tt, a2, sl) {
          return mix(LAVA, LAVAL, clamp01(0.30 + 0.45 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(a2)));
        }, M_LAVA);
        for (k = 0; k < 4; k++) {
          var pa2 = k / 4 * TAU + 0.4;
          var pdn = Math.cos(pa2), pdn2 = Math.sin(pa2);
          addTube(b, [pm[0] + pdn * 0.020, pm[1] + dZ * pdn2 * 0.020, pm[2] - dY * pdn2 * 0.020],
            [pm[0] + pdn * 0.046, pm[1] + dZ * pdn2 * 0.046, pm[2] - dY * pdn2 * 0.046], 0.010, 0.016, 6, function () { return TRIML; }, M_GOLDR, true, TRIM);
        }
        // 握柄下端金环（配重球与握柄连接）
        addTube(b, bp(-0.166, 0, 0), bp(-0.154, 0, 0), 0.035, 0.035, 14, function (ii, jj) { var gl = 0.5 + 0.5 * Math.cos(jj / 14 * TAU + 0.4); return mul(mix(TRIMD, TRIML, 0.28 + 0.34 * ii + 0.26 * gl), 0.86 + 0.14 * gl); }, M_GOLDR, true, TRIM);

        /* ---------- 立体护手：中央钢块 + 横挡 + 两端外张金角 + 下垂尖刺 + 中央熔岩宝石 ---------- */
        var gs = 0.120;
        // 横挡中心段（暗钢，正面高光）
        addTube(b, bp(gs, -0.074, 0), bp(gs, 0.074, 0), 0.030, 0.030, 12, function (ii, jj) {
          var gl = 0.5 + 0.5 * Math.cos(jj / 12 * TAU + 0.55);
          return mul(mix(ARMORD, ARMORL, clamp01(0.28 + 0.30 * ii + 0.30 * gl)), 0.82 + 0.18 * gl);
        }, M_STEEL, true, ARMOR);
        // 横挡两翼金段 + 接缝金珠
        for (k = -1; k <= 1; k += 2) {
          addSphere(b, bp(gs, k * 0.078, 0)[0], bp(gs, k * 0.078, 0)[1], bp(gs, k * 0.078, 0)[2], 0.036, 0.036, 0.036, 10, 6, function (tt, a2, sl) { return mix(TRIMD, TRIML, clamp01(0.28 + 0.45 * (sl * 0.5 + 0.5) + 0.10 * Math.sin(a2))); }, M_GOLDR);
          addTube(b, bp(gs, k * 0.086, 0), bp(gs, k * 0.172, 0), 0.026, 0.024, 10, function (ii, jj) {
            var gl = 0.5 + 0.5 * Math.cos(jj / 10 * TAU + 0.65);
            return mul(mix(TRIMD, TRIML, clamp01(0.28 + 0.34 * ii + 0.28 * gl)), 0.84 + 0.16 * gl);
          }, M_GOLDR, false);
          // 两端外张金角（向剑尖方向外翻再内收）
          spike(b, [bp(gs + 0.010, k * 0.166, 0), bp(gs + 0.042, k * 0.196, 0.004), bp(gs + 0.084, k * 0.226, 0.006), bp(gs + 0.128, k * 0.230, 0.004), bp(gs + 0.160, k * 0.208, 0.002)], [0.028, 0.027, 0.021, 0.013, 0.002], 9, TRIMD, TRIM, TRIML, M_GOLDR, false);
          // 护手下垂尖刺（向握柄方向外下弯）
          spike(b, [bp(gs - 0.004, k * 0.052, -0.006), bp(gs - 0.042, k * 0.084, -0.012), bp(gs - 0.078, k * 0.104, -0.012), bp(gs - 0.112, k * 0.098, -0.008)], [0.029, 0.024, 0.014, 0.002], 8, TRIMD, TRIM, TRIML, M_GOLDR, false);
        }
        // 护手中央熔岩宝石（金座 + 金环 + 熔岩心，贴前剑面 u>0 朝镜头）
        var g0 = bp(gs + 0.004, 0, 0.022);
        addGem(b, hx, g0[2], 0.050, 0.056, g0[1] - 0.012, g0[1] + 0.010, TRIMD, TRIML, M_GOLDR);
        addGem(b, hx, g0[2], 0.034, 0.042, g0[1] + 0.006, g0[1] + 0.030, LAVAD, LAVAL, M_LAVA);
        addTorus(b, hx, g0[1] + 0.016, g0[2], 0.036, 0.009, 16, 5, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.34 + 0.44 * Math.sin(bb * TAU))), 0.86 + 0.14 * Math.cos(a2 * TAU));
        }, M_GOLDR, 'xz');
        // 剑根接口（暗铁套箍 + 金边 + 两侧小尖翼）
        var rB = [bp(0.136, -0.086, -0.030), bp(0.136, 0.086, -0.030), bp(0.136, 0.086, 0.030), bp(0.136, -0.086, 0.030)];
        var rT = [bp(0.190, -0.104, -0.034), bp(0.190, 0.104, -0.034), bp(0.190, 0.104, 0.034), bp(0.190, -0.104, 0.034)];
        addHexa(b, rB, rT, ARMORD, ARMORL, M_STEEL);
        // 金边条（前后各一道）
        for (k = -1; k <= 1; k += 2) {
          addTube(b, bp(0.142, -0.092, k * 0.034), bp(0.142, 0.092, k * 0.034), 0.012, 0.012, 6, function (ii, jj) { return mul(mix(TRIMD, TRIML, 0.34 + 0.36 * ii), 0.86 + 0.14 * Math.cos(jj / 6 * TAU)); }, M_GOLDR, true, TRIM);
        }
        // 剑根两侧的小金翼
        for (k = -1; k <= 1; k += 2) {
          spike(b, [bp(0.160, k * 0.082, 0.0), bp(0.190, k * 0.130, 0.0), bp(0.214, k * 0.148, 0.0)], [0.022, 0.017, 0.002], 7, TRIMD, TRIM, TRIML, M_GOLDR, false);
        }

        /* ---------- 宽厚分面剑身：中脊 + 倒角刃口 + 渐亮 + 收束成尖 ---------- */
        var BS = [0.182, 0.240, 0.340, 0.470, 0.610, 0.750, 0.870, 0.955, 1.020];
        var BW = [0.104, 0.116, 0.118, 0.114, 0.104, 0.088, 0.064, 0.034, 0.002];
        var BT = [0.024, 0.028, 0.027, 0.025, 0.022, 0.018, 0.013, 0.007, 0.002];
        function ringPts(ss, w, t) {
          return [[-w, 0], [-w * 0.76, -t], [w * 0.76, -t], [w, 0], [w * 0.76, t], [-w * 0.76, t]];
        }
        for (k = 0; k < BS.length - 1; k++) {
          (function (k) {
            var s0 = BS[k], s1 = BS[k + 1], w0 = BW[k], w1 = BW[k + 1], t0 = BT[k], t1 = BT[k + 1];
            var R0 = ringPts(s0, w0, t0), R1 = ringPts(s1, w1, t1);
            var tt0 = k / (BS.length - 1), tt1 = (k + 1) / (BS.length - 1);
            var face0 = mix(BLADED, mix(BLADE, BLADEL, 0.30), clamp01(0.16 + tt0 * 0.85));
            var face1 = mix(BLADED, mix(BLADE, BLADEL, 0.30), clamp01(0.16 + tt1 * 0.85));
            var edge0 = mix(BLADEL, [230, 204, 180], clamp01(0.18 + tt0 * 0.70));
            var edge1 = mix(BLADEL, [230, 204, 180], clamp01(0.18 + tt1 * 0.70));
            var sh0 = mix(face0, BLADEL, 0.50), sh1 = mix(face1, BLADEL, 0.50);
            var backF0 = mul(face0, 0.66), backF1 = mul(face1, 0.66);
            var backE0 = mul(edge0, 0.74), backE1 = mul(edge1, 0.74);
            for (var kk = 0; kk < 6; kk++) {
              var ia = kk, ib = (kk + 1) % 6;
              var A = bp(s0, R0[ia][0], R0[ia][1]), B = bp(s0, R0[ib][0], R0[ib][1]);
              var C = bp(s1, R1[ib][0], R1[ib][1]), D = bp(s1, R1[ia][0], R1[ia][1]);
              var cA, cB, cC, cD, mat;
              if (kk === 0) { cA = backE0; cB = backF0; cC = backF1; cD = backE1; mat = M_BLADE; }
              else if (kk === 1) { cA = backF0; cB = backF0; cC = backF1; cD = backF1; mat = M_BLADE; }
              else if (kk === 2) { cA = backF0; cB = backE0; cC = backE1; cD = backF1; mat = M_BLADE; }
              else if (kk === 3) { cA = edge0; cB = edge0; cC = edge1; cD = edge1; mat = M_EDGE; }
              else if (kk === 4) { cA = sh0; cB = sh0; cC = sh1; cD = sh1; mat = M_BLADE; }
              else { cA = sh0; cB = face0; cC = face1; cD = sh1; mat = M_BLADE; }
              b.quad(A, B, C, D, cA, cB, cC, cD, mat);
            }
          })(k);
        }
        // 剑尖封口小三角（最后一段的尖端环半径 0.002，已几乎封闭）
        // 中央剑脊（前后两面）：亮钢细棱，随剑身渐细并在剑尖前收束
        addTube(b, bp(0.190, 0, 0.034), bp(0.500, 0, 0.032), 0.013, 0.011, 8, function (ii, jj) {
          var gl = 0.5 + 0.5 * Math.cos(jj / 8 * TAU + 0.3);
          return mul(mix(BLADEL, [240, 220, 196], clamp01(0.25 + 0.38 * ii + 0.28 * gl)), 0.84 + 0.16 * gl);
        }, M_EDGE, true, [224, 202, 178]);
        addTube(b, bp(0.500, 0, 0.032), bp(0.880, 0, 0.020), 0.011, 0.007, 8, function (ii, jj) {
          var gl = 0.5 + 0.5 * Math.cos(jj / 8 * TAU + 0.3);
          return mul(mix(BLADEL, [246, 226, 202], clamp01(0.34 + 0.42 * ii + 0.24 * gl)), 0.84 + 0.16 * gl);
        }, M_EDGE, true, [232, 212, 186]);
        addTube(b, bp(0.190, 0, -0.032), bp(0.520, 0, -0.030), 0.012, 0.010, 8, function (ii, jj) {
          var gl = 0.5 + 0.5 * Math.cos(jj / 8 * TAU + 0.3);
          return mul(mix(BLADE, BLADEL, clamp01(0.26 + 0.38 * ii + 0.26 * gl)), 0.82 + 0.18 * gl);
        }, M_BLADE, true, [126, 94, 82]);
        addTube(b, bp(0.520, 0, -0.030), bp(0.880, 0, -0.018), 0.010, 0.006, 8, function (ii, jj) {
          var gl = 0.5 + 0.5 * Math.cos(jj / 8 * TAU + 0.3);
          return mul(mix(BLADEL, [214, 174, 148], clamp01(0.26 + 0.38 * ii + 0.26 * gl)), 0.82 + 0.18 * gl);
        }, M_BLADE, true, [170, 130, 108]);

        // 剑身凹槽 + 分段熔岩发光条（前后两面各 4 段，带暗槽底衬与亮芯）
        var LSeg = [[0.215, 0.350], [0.386, 0.525], [0.560, 0.690], [0.724, 0.845]];
        function bladeTh(ss) {
          for (var qq = 0; qq < BS.length - 1; qq++) if (ss <= BS[qq + 1]) return lerp(BT[qq], BT[qq + 1], clamp01((ss - BS[qq]) / (BS[qq + 1] - BS[qq])));
          return 0.002;
        }
        for (k = -1; k <= 1; k += 2) {
          // 暗色凹槽衬底（整条贯通的暗槽，略高于剑面）
          var cu = k * 0.004;
          addTube(b, bp(0.198, 0, k * 0.031), bp(0.860, 0, k * 0.022), 0.022, 0.013, 6, function (ii, jj) {
            return mul(mix([20, 14, 18], [54, 34, 32], 0.25 + 0.25 * ii), 0.82 + 0.18 * Math.cos(jj / 6 * TAU));
          }, M_BLACK, true, [22, 14, 18]);
          for (q = 0; q < LSeg.length; q++) {
            (function (q) {
              var sa = LSeg[q][0], sb = LSeg[q][1];
              function pf(ss, xx, extra) { var wLocal = 0; for (var qq = 0; qq < BS.length - 1; qq++) if (ss >= BS[qq] && ss <= BS[qq + 1]) { wLocal = lerp(BW[qq], BW[qq + 1], (ss - BS[qq]) / (BS[qq + 1] - BS[qq])); } return bp(ss, xx, k * (bladeTh(ss) + 0.023 + extra)); }
              // 发光芯（菱形截面：上下微收，中间厚）
              var a0 = pf(sa, 0, 0.000), b0 = pf(sb, 0, 0.000);
              var r0 = 0.0150 - 0.0008 * q, r1 = 0.0130 - 0.0008 * q;
              addTube(b, a0, b0, r0, r1, 8, function (ii, jj) {
                var gl = 0.5 + 0.5 * Math.cos(jj / 8 * TAU + 0.4 - k * 0.4);
                var cc = mix(LAVA, LAVAL, clamp01(0.24 + 0.34 * ii + 0.34 * gl));
                return mul(cc, 0.88 + 0.12 * gl);
              }, M_LAVA, true, q % 2 ? LAVAL : LAVA);
              // 端头小熔岩珠（让分段节点像嵌在剑身里的火眼）
              addSphere(b, a0[0], a0[1], a0[2], r0 * 1.22, r0 * 1.22, r0 * 1.22, 8, 5, function (tt, a2, sl) { return mix(LAVA, LAVAL, clamp01(0.32 + 0.40 * (sl * 0.5 + 0.5))); }, M_LAVA);
              addSphere(b, b0[0], b0[1], b0[2], r1 * 1.22, r1 * 1.22, r1 * 1.22, 8, 5, function (tt, a2, sl) { return mix(LAVA, LAVAL, clamp01(0.32 + 0.40 * (sl * 0.5 + 0.5))); }, M_LAVA);
              // 槽内两侧暗铁镶条
              for (var e = -1; e <= 1; e += 2) {
                var xoff = e * (r0 + 0.011);
                addTube(b, pf(sa - 0.008, xoff, -0.003), pf(sb + 0.008, xoff * 0.92, -0.003), 0.0075, 0.0075, 5, function (ii, jj) { return mul(mix(ARMORD, ARMORL, 0.28 + 0.34 * ii), 0.84 + 0.16 * Math.cos(jj / 5 * TAU)); }, M_STEEL, true, ARMOR);
              }
            })(q);
          }
        }
        // 剑根附近金饰 / 符文宝石 3 枚：剑根正中文饰 + 凹槽两侧两枚（金座 + 熔岩芯）
        // 剑根正中大符文武饰（压在凹槽起点上方）
        var cRoot = bp(0.188, 0, 0.032);
        addGem(b, hx, cRoot[2], 0.034, 0.048, cRoot[1] - 0.010, cRoot[1] + 0.016, TRIMD, TRIML, M_GOLDR);
        addGem(b, hx, cRoot[2], 0.021, 0.033, cRoot[1] + 0.012, cRoot[1] + 0.034, LAVAD, LAVAL, M_LAVA);
        for (q = -1; q <= 1; q += 2) {
          var rSide = 0.252 + (q > 0 ? 0.036 : 0), cSide = bp(rSide, q * 0.064, 0.034);
          addGem(b, hx + q * 0.064, cSide[2], 0.026, 0.036, cSide[1] - 0.008, cSide[1] + 0.016, TRIMD, TRIML, M_GOLDR);
          addGem(b, hx + q * 0.064, cSide[2], 0.015, 0.024, cSide[1] + 0.012, cSide[1] + 0.032, LAVAD, LAVAL, M_LAVA);
          // 背面两枚小一号的暗金符文钉
          var cBk = bp(rSide + 0.050, q * 0.058, -0.034);
          addGem(b, hx + q * 0.058, cBk[2], 0.022, 0.030, cBk[1] - 0.034, cBk[1] - 0.010, TRIMD, TRIM, M_GOLDR);
          addGem(b, hx + q * 0.058, cBk[2], 0.013, 0.019, cBk[1] - 0.010, cBk[1] + 0.008, LAVAD, LAVA, M_LAVA);
        }
        // 刃口两侧倒角金丝线（增加刃口层次，不抢熔岩光）
        for (k = -1; k <= 1; k += 2) {
          for (q = 0; q < 2; q += 1) {
            var e0s = BS[q + 1], e1s = BS[q + 2], ew0 = BW[q + 1] * 0.80, ew1 = BW[q + 2] * 0.80;
            addTube(b, bp(e0s, k * ew0, 0.002), bp(e1s, k * ew1, 0.002), 0.0068 - q * 0.0012, 0.0060 - q * 0.0012, 5, function (ii, jj) {
              return mul(mix(BLADEL, [238, 212, 186], 0.30 + 0.36 * ii), 0.86 + 0.14 * Math.max(0, Math.cos(jj / 5 * TAU)));
            }, M_EDGE, false);
          }
        }
        parts.armSword = finish(b);
      })();

      /* ==================================================================
         ARM_CLAW（左臂 + 巨爪）：原点为左肩枢轴；比右臂更重甲，三指 + 拇指 + 黑钩利爪
         ================================================================== */
      (function () {
        var b = new B();
        var q, k, aa;
        var CLAWD = [18, 12, 16], CLAWM = [64, 42, 40], CLAWL = [182, 146, 120];
        /* ---------- 肩球 + 上臂肌肉 + 外侧暗铁护肩片 ---------- */
        addSphere(b, 0, 0, -0.008, 0.140, 0.148, 0.134, 18, 10, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, 0.25 + 0.38 * up + 0.18 * sa);
          return mix(c, SKINL, clamp01(0.10 + 0.28 * up) * Math.max(0, sa));
        }, M_SKIN);
        addLathe(b, 0, 0.010, [-0.365, -0.330, -0.275, -0.215, -0.155, -0.095, -0.040, 0.010],
          [0.100, 0.112, 0.127, 0.136, 0.138, 0.134, 0.132, 0.114], 18,
          function (r, z, tt, jj) {
            var a2 = jj / 18 * TAU, sa = Math.sin(a2), ca = Math.cos(a2);
            var c = mix(SKIND, SKINM, clamp01(0.24 + 0.40 * tt + 0.18 * Math.max(0, sa)));
            c = mix(c, SKINL, clamp01(0.08 + 0.16 * tt) * Math.max(0, sa) * (0.45 + 0.55 * Math.max(0, ca)));
            return mul(c, 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
          }, M_SKIN);
        // 肱二头肌 / 肱三头肌
        addSphere(b, 0, 0.068, -0.192, 0.104, 0.098, 0.150, 16, 9, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, clamp01(0.25 + 0.36 * up + 0.20 * sa));
          return mix(c, SKINL, clamp01(0.10 + 0.42 * up) * Math.max(0, sa) * 0.9);
        }, M_SKIN);
        addSphere(b, 0, -0.060, -0.174, 0.093, 0.084, 0.145, 14, 8, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          return mul(mix(SKIND, SKINM, clamp01(0.22 + 0.34 * up - 0.10 * sa)), 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN);
        // 左肩外侧重甲护片（层叠 2 片 + 金脊 + 铆钉）
        addSphere(b, -0.078, 0.0, -0.060, 0.088, 0.126, 0.108, 14, 8, function (tt, a2, sl) {
          var sa = Math.sin(a2), ca = Math.cos(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(ARMORD, ARMOR, 0.24 + 0.40 * up);
          c = mix(c, ARMORL, clamp01(0.08 + 0.50 * up + 0.18 * Math.max(0, -ca)));
          return mul(c, 0.82 + 0.18 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_STEEL);
        addTorus(b, -0.078, 0.0, -0.132, 0.080, 0.012, 18, 5, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.44 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU)));
        }, M_GOLDR, 'xy');
        for (k = 0; k < 3; k++) {
          var sa2 = 0.22 + k * 0.62;
          addSphere(b, -0.078 + Math.cos(sa2) * 0.072, Math.sin(sa2) * 0.126, -0.052, 0.0135, 0.0135, 0.0135, 7, 5, function () { return k === 1 ? TRIML : [232, 224, 242]; }, k === 1 ? M_GOLDR : M_STEEL);
        }
        // 双层金臂环（比右臂更宽 + 外缘四枚骨钉）
        addLathe(b, 0, 0.010, [-0.132, -0.120, -0.060, -0.044], [0.131, 0.141, 0.143, 0.130], 20,
          function (r, z, tt, jj) { var a2 = jj / 20 * TAU, sa = Math.sin(a2); return mul(mix(LEATHD, LEATHL, 0.24 + 0.38 * tt + 0.20 * Math.max(0, sa)), 0.82 + 0.18 * Math.max(0, 0.45 + 0.55 * sa)); }, M_LEATHER);
        addTorus(b, 0, 0.010, -0.112, 0.140, 0.017, 22, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.14 * Math.sin(a2 * TAU * 6))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0.010, -0.070, 0.146, 0.022, 22, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.30 + 0.48 * Math.sin(bb * TAU) + 0.14 * Math.sin(a2 * TAU * 6 + 0.8))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        for (k = 0; k < 4; k++) {
          var wa2 = -Math.PI * 0.62 + k * 0.38;
          var wdir = [Math.cos(wa2), Math.sin(wa2), 0];
          spike(b, [[wdir[0] * 0.138, 0.010 + wdir[1] * 0.138, -0.070], [wdir[0] * 0.172, 0.010 + wdir[1] * 0.172, -0.066], [wdir[0] * 0.198, 0.010 + wdir[1] * 0.198, -0.052]], [0.017, 0.012, 0.002], 7, HORND, HORN, HORNL, M_BONE, false);
        }

        /* ---------- 肘甲（加厚 + 金环 + 肘后大骨刺） ---------- */
        addSphere(b, 0, 0.018, -0.372, 0.128, 0.134, 0.122, 18, 10, function (tt, a2, sl) {
          var sa = Math.sin(a2), ca = Math.cos(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(ARMORD, ARMOR, 0.25 + 0.42 * up);
          c = mix(c, ARMORL, clamp01(0.10 + 0.58 * up + 0.18 * Math.max(0, sa) + 0.12 * Math.max(0, ca)));
          c = mix(c, [182, 170, 194], clamp01(0.22 + 0.50 * up) * Math.max(0, sa) * Math.max(0, ca) * 0.75);
          return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_STEEL);
        addTorus(b, 0, 0.040, -0.432, 0.100, 0.016, 18, 5, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.44 * Math.sin(bb * TAU))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU)));
        }, M_GOLDR, 'xy');
        for (k = -1; k <= 1; k += 2) {
          rivet(b, k * 0.095, 0.066, -0.338, 0.014, TRIML, M_GOLDR);
          rivet(b, k * 0.075, 0.124, -0.398, 0.012, [236, 228, 244], M_STEEL);
        }
        rivet(b, 0, 0.150, -0.376, 0.016, [240, 232, 248], M_STEEL);
        // 肘后大骨刺 + 外侧小骨刺
        spike(b, [[0, -0.072, -0.362], [0, -0.128, -0.384], [0, -0.184, -0.420], [0, -0.216, -0.474]], [0.048, 0.041, 0.026, 0.003], 10, HORND, HORN, HORNL, M_BONE, true);
        spike(b, [[-0.100, -0.028, -0.360], [-0.140, -0.042, -0.366], [-0.174, -0.050, -0.386], [-0.196, -0.050, -0.418]], [0.030, 0.025, 0.015, 0.002], 8, HORND, HORN, HORNL, M_BONE, false);

        /* ---------- 重甲前臂：暗铁重护腕 + 三道金箍 + 前/外棱脊 + 铆钉 ---------- */
        addTube(b, [0, 0.036, -0.384], [0, 0.104, -0.604], 0.115, 0.104, 16, function (ii, jj) {
          var a2 = jj / 16 * TAU, sa = Math.sin(a2), ca = Math.cos(a2);
          var c = mix(SKIND, SKINM, 0.25 + 0.36 * ii + 0.16 * Math.max(0, sa));
          c = mix(c, SKINL, clamp01(0.08 + 0.14 * ii) * Math.max(0, ca));
          return mul(c, 0.78 + 0.22 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN, false);
        addTube(b, [0, 0.044, -0.432], [0, 0.098, -0.602], 0.132, 0.118, 22, function (ii, jj) {
          var a2 = jj / 22 * TAU, gl = 0.5 + 0.5 * Math.cos(a2 + 0.70);
          var rib = 0.5 + 0.5 * Math.cos(a2 * 6 + 0.2);
          var c = mix(ARMORD, ARMOR, clamp01(0.24 + 0.38 * ii + 0.16 * gl + 0.10 * rib));
          c = mix(c, ARMORL, clamp01(0.08 + 0.46 * ii + 0.24 * gl + 0.10 * rib * ii));
          c = mix(c, [184, 172, 196], clamp01(0.10 + 0.30 * ii) * gl * gl);
          return mul(c, 0.80 + 0.20 * gl);
        }, M_STEEL, true, ARMORD);
        // 前臂正面主棱（两段，根深尖亮）
        addTube(b, [0, 0.170, -0.446], [0, 0.200, -0.514], 0.022, 0.027, 8, function (ii, jj) { return mul(mix(ARMOR, ARMORL, 0.30 + 0.44 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.3))); }, M_STEEL, true, ARMORL);
        addTube(b, [0, 0.200, -0.514], [0, 0.216, -0.590], 0.027, 0.014, 8, function (ii, jj) { return mul(mix(ARMORL, [200, 188, 212], 0.25 + 0.50 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.3))); }, M_STEEL, true, [210, 198, 222]);
        // 前臂外侧副棱（左臂外侧为 -x）
        addTube(b, [-0.118, 0.086, -0.462], [-0.110, 0.112, -0.566], 0.019, 0.013, 8, function (ii, jj) { return mul(mix(ARMOR, [178, 166, 192], 0.28 + 0.44 * ii), 0.84 + 0.16 * Math.max(0, Math.cos(jj / 8 * TAU + 0.2))); }, M_STEEL, true, [188, 176, 202]);
        // 外侧两枚向后的小骨刺（重甲上的攻击性细节）
        spike(b, [[-0.108, 0.010, -0.470], [-0.150, -0.010, -0.478], [-0.184, -0.022, -0.496], [-0.204, -0.026, -0.528]], [0.026, 0.022, 0.013, 0.002], 8, HORND, HORN, HORNL, M_BONE, false);
        spike(b, [[-0.105, 0.012, -0.530], [-0.142, -0.006, -0.538], [-0.172, -0.018, -0.556], [-0.188, -0.022, -0.584]], [0.022, 0.019, 0.011, 0.002], 8, HORND, HORN, HORNL, M_BONE, false);
        // 三道金箍：肘下、腕中、腕口
        addTorus(b, 0, 0.045, -0.444, 0.131, 0.019, 22, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.32 + 0.46 * Math.sin(bb * TAU) + 0.13 * Math.sin(a2 * TAU * 5))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        addTorus(b, 0, 0.071, -0.516, 0.128, 0.015, 22, 5, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.14 + 0.44 * Math.sin(bb * TAU) + 0.12 * Math.sin(a2 * TAU * 5))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_STEEL, 'xy');
        addTorus(b, 0, 0.097, -0.592, 0.121, 0.022, 22, 6, function (a2, bb) {
          return mul(mix(TRIMD, TRIML, clamp01(0.30 + 0.48 * Math.sin(bb * TAU) + 0.12 * Math.sin(a2 * TAU * 5 + 0.9))), 0.84 + 0.16 * Math.max(0, Math.cos(a2 * TAU + 0.2)));
        }, M_GOLDR, 'xy');
        rivetRing(b, 0, 0.045, -0.446, 0.134, 6, 0.011, [236, 228, 244], M_STEEL, Math.PI / 2, 2.2);
        rivetRing(b, 0, 0.097, -0.600, 0.125, 6, 0.012, TRIML, M_GOLDR, Math.PI / 2, 2.2);

        /* ---------- 巨掌 + 指节球 ---------- */
        addSphere(b, 0, 0.112, -0.660, 0.112, 0.122, 0.100, 18, 10, function (tt, a2, sl) {
          var sa = Math.sin(a2), ca = Math.cos(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(SKIND, SKINM, clamp01(0.26 + 0.40 * up + 0.18 * sa));
          c = mix(c, SKINL, clamp01(0.08 + 0.34 * up) * Math.max(0, sa));
          return mul(c, 0.80 + 0.20 * Math.max(0, 0.42 + 0.58 * sa));
        }, M_SKIN);
        // 掌背暗铁甲片（手背朝 +y 前侧）/ 金边
        addSphere(b, 0, 0.176, -0.660, 0.086, 0.040, 0.066, 12, 7, function (tt, a2, sl) {
          var sa = Math.sin(a2), up = clamp01(sl * 0.5 + 0.5);
          var c = mix(ARMORD, ARMOR, 0.28 + 0.40 * up);
          return mul(mix(c, ARMORL, clamp01(0.10 + 0.50 * up + 0.14 * sa)), 0.84 + 0.16 * Math.max(0, sa));
        }, M_STEEL);
        var pkx = [-0.076, -0.026, 0.026, 0.076];
        for (k = 0; k < 4; k++) {
          addSphere(b, pkx[k], 0.204 - Math.abs(k - 1.5) * 0.006, -0.674 + Math.abs(k - 1.5) * 0.007, 0.035, 0.041, 0.038, 10, 6, function (tt, a2, sl) {
            var c = mix(SKIN, SKINM, clamp01(0.30 + 0.35 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(a2)));
            return mix(c, SKINL, clamp01(0.16 + 0.42 * (sl * 0.5 + 0.5)));
          }, M_SKIN);
        }
        // 拇指球
        addSphere(b, 0.086, 0.126, -0.674, 0.052, 0.058, 0.054, 12, 7, function (tt, a2, sl) {
          var up = clamp01(sl * 0.5 + 0.5);
          return mix(SKIN, SKINL, clamp01(0.24 + 0.38 * up + 0.12 * Math.sin(a2)));
        }, M_SKIN);

        /* ---------- 指骨与黑钩利爪 ---------- */
        function phalanx(pa, pb, r0, r1, warm) {
          addTube(b, pa, pb, r0, r1, 9, function (ii, jj) {
            var gl = 0.5 + 0.5 * Math.cos(jj / 9 * TAU + 0.55);
            var c = mix(SKIND, SKINM, clamp01(0.28 + 0.32 * ii + 0.20 * gl + (warm || 0)));
            c = mix(c, SKINL, clamp01(0.10 + 0.20 * ii + 0.16 * gl));
            return mul(c, 0.82 + 0.18 * gl);
          }, M_SKIN, true, SKIND);
        }
        function finger(p0, p1, p2, p3, cl1, tip, r0, r1, r2, r3, warm) {
          phalanx(p0, p1, r0, r1, warm);
          phalanx(p1, p2, r1, r2, warm + 0.04);
          phalanx(p2, p3, r2, r3 * 1.02, warm + 0.06);
          // 第一指节（皮肉鼓起）
          addSphere(b, p1[0], p1[1], p1[2], r1 * 1.13, r1 * 1.13, r1 * 1.13, 10, 6, function (tt, a2, sl) {
            var c = mix(SKIN, SKINM, clamp01(0.32 + 0.34 * (sl * 0.5 + 0.5) + 0.12 * Math.sin(a2)));
            return mix(c, SKINL, clamp01(0.14 + 0.34 * (sl * 0.5 + 0.5)));
          }, M_SKIN);
          // 第二指节金环（球形箍）
          addSphere(b, p2[0], p2[1], p2[2], r2 * 1.16, r2 * 1.16, r2 * 1.16, 12, 6, function (tt, a2, sl) {
            var gl = 0.5 + 0.5 * Math.cos(a2 * 2 + sl * 3);
            return mul(mix(TRIMD, TRIML, clamp01(0.28 + 0.42 * (sl * 0.5 + 0.5) + 0.22 * gl)), 0.84 + 0.16 * gl);
          }, M_GOLDR);
          // 爪根金箍球
          addSphere(b, p3[0], p3[1], p3[2], r3 * 1.20, r3 * 1.20, r3 * 1.20, 12, 6, function (tt, a2, sl) {
            var gl = 0.5 + 0.5 * Math.cos(a2 * 2 + sl * 3 + 0.7);
            var c = mix(ARMORD, ARMORL, clamp01(0.26 + 0.44 * (sl * 0.5 + 0.5) + 0.18 * gl));
            return mul(mix(c, TRIM, clamp01(0.20 * gl + 0.16)), 0.84 + 0.16 * gl);
          }, M_STEEL);
          // 指节小骨刺（指根向上的小骨刺，每指 1 枚）
          spike(b, [[p1[0], p1[1] + r1 * 0.80, p1[2] + 0.012], [p1[0] * 1.03, p1[1] + r1 * 1.45, p1[2] - 0.010], [p1[0] * 1.04, p1[1] + r1 * 1.78, p1[2] - 0.044]], [r1 * 0.36, r1 * 0.24, 0.002], 7, HORND, HORN, HORNL, M_BONE, false);
          // 黑色弯钩利爪（两段收尖，根深尖亮）
          spike(b, [p3, cl1, tip], [r3 * 0.94, r3 * 0.55, 0.002], 10, CLAWD, CLAWM, CLAWL, M_BONE, false);
          // 爪背血槽棱（亮色细棱，增加钩爪的刀锋感）
          addTube(b, [p3[0], p3[1] + r3 * 0.35, p3[2] - r3 * 0.10], [cl1[0], cl1[1] + r3 * 0.36, cl1[2]], 0.008, 0.006, 6, function (ii, jj) {
            return mul(mix([96, 70, 62], [212, 176, 146], 0.20 + 0.50 * ii), 0.86 + 0.14 * Math.max(0, Math.cos(jj / 6 * TAU + 0.4)));
          }, M_BONE, true, [206, 170, 142]);
        }
        // 三根粗指（内、中、外）+ 拇指
        finger([0.060, 0.172, -0.690], [0.070, 0.224, -0.764], [0.074, 0.244, -0.844], [0.068, 0.236, -0.904], [0.060, 0.214, -0.968], [0.032, 0.140, -1.010], 0.044, 0.040, 0.035, 0.030, 0.02);
        finger([0.000, 0.176, -0.692], [0.003, 0.235, -0.770], [0.000, 0.262, -0.855], [0.000, 0.254, -0.916], [-0.004, 0.238, -0.984], [-0.012, 0.165, -1.034], 0.046, 0.042, 0.037, 0.032, 0.05);
        finger([-0.066, 0.172, -0.688], [-0.082, 0.224, -0.760], [-0.094, 0.240, -0.840], [-0.090, 0.228, -0.900], [-0.104, 0.204, -0.962], [-0.140, 0.125, -1.008], 0.044, 0.040, 0.035, 0.030, 0.02);
        finger([0.080, 0.122, -0.668], [0.124, 0.162, -0.724], [0.150, 0.184, -0.790], [0.156, 0.170, -0.840], [0.174, 0.145, -0.892], [0.215, 0.070, -0.928], 0.048, 0.043, 0.037, 0.031, 0.03);
        parts.armClaw = finish(b);
      })();

      return parts;
    }

  /* 法球 / 火球小模型（可选：给投射物增加 3D 感） */
  function buildOrb() {
    var b = new B();
    addSphere(b, 0, 0, 0, 0.16, 0.16, 0.16, 12, 8, function (t, a, sl) {
      return mix([255, 120, 30], [255, 236, 180], 0.35 + 0.5 * Math.max(0, sl * 0.6 + 0.4) + 0.15 * Math.sin(a * 4 + t * 9));
    }, [0.6, 20, 1.15, 0.3]);
    return finish(b);
  }

  RB.Models = {
    build: function () {
      return {
        potion: buildPotion(), ammo: buildAmmo(), shotgun: buildShotgunPickup(), key: buildKey(),
    repeater: buildRepeaterPickup(), staff: buildStaffPickup(), mortar: buildMortarPickup(),
        knight: buildKnight(), mage: buildMage(), boss: buildBoss(), orb: buildOrb()
      };
    },
    yawTo: function (fx, fy) { return Math.atan2(-fx, fy); },
    /* 绕局部 X 轴旋转（给关节/位移用） */
    rotX: function (x, y, z, a) { var c = Math.cos(a), s = Math.sin(a); return [x, y * c - z * s, y * s + z * c]; },
    /* 模型局部偏移 → 以 (ox,oy) 为原点、朝向角 ya 的世界偏移 */
    local: function (ox, oy, dx, dy, dz) { var c = Math.cos(oy), s = Math.sin(oy); return [ox + dx * c - dy * s, oy + dx * s + dy * c, dz]; }
  };
})();
