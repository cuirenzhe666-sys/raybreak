/* Raybreak · HUD 与第一人称武器绘制（全部矢量 + 渐变光影，无图片资源） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});
  var FONT = '"Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  var TAU = Math.PI * 2;

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 玻璃拟态面板：外阴影 + 深色渐变 + 顶部高光 + 底部内阴影 + 边框渐变 */
  function glass(ctx, x, y, w, h, r, accent, opt) {
    opt = opt || {};
    ctx.save();
    // 外阴影
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    rr(ctx, x, y, w, h, r);
    var bg = ctx.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, 'rgba(34,38,52,' + (opt.alpha || 0.72) + ')');
    bg.addColorStop(0.5, 'rgba(18,20,30,' + (opt.alpha || 0.72) + ')');
    bg.addColorStop(1, 'rgba(10,11,18,' + (opt.alpha || 0.72) + ')');
    ctx.fillStyle = bg; ctx.fill();
    ctx.restore();

    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.clip();
    // 顶部高光带
    var hl = ctx.createLinearGradient(x, y, x, y + h * 0.45);
    hl.addColorStop(0, 'rgba(255,255,255,0.13)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl; ctx.fillRect(x, y, w, h * 0.45);
    // 底部反射微光
    var bl = ctx.createLinearGradient(x, y + h * 0.7, x, y + h);
    bl.addColorStop(0, 'rgba(0,0,0,0)');
    bl.addColorStop(1, accent ? 'rgba(' + accent + ',0.10)' : 'rgba(120,150,255,0.06)');
    ctx.fillStyle = bl; ctx.fillRect(x, y + h * 0.7, w, h * 0.3);
    // 左缘内阴影
    var il = ctx.createLinearGradient(x, y, x + 18, y);
    il.addColorStop(0, 'rgba(0,0,0,0.28)'); il.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = il; ctx.fillRect(x, y, 18, h);
    ctx.restore();

    // 边框渐变
    ctx.save();
    var bd = ctx.createLinearGradient(x, y, x, y + h);
    bd.addColorStop(0, accent ? 'rgba(' + accent + ',0.55)' : 'rgba(180,195,235,0.42)');
    bd.addColorStop(0.35, 'rgba(255,255,255,0.10)');
    bd.addColorStop(1, 'rgba(0,0,0,0.35)');
    rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5);
    ctx.strokeStyle = bd; ctx.lineWidth = 1.2; ctx.stroke();
    // 顶部第一道高光线
    var tl = ctx.createLinearGradient(x, y, x + w, y);
    tl.addColorStop(0, 'rgba(255,255,255,0)'); tl.addColorStop(0.3, 'rgba(255,255,255,0.5)'); tl.addColorStop(0.7, 'rgba(255,255,255,0.22)'); tl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = tl; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + r, y + 1); ctx.lineTo(x + w - r, y + 1); ctx.stroke();
    ctx.restore();
  }

  function text(ctx, str, x, y, size, color, weight, align, shadow) {
    ctx.font = (weight || 600) + ' ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    if (shadow !== false) { ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2; }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }

  /* ============ 新武器调色板与公共小工具 ============ */
  var WCOL = {
    pistol:   { accent: '110,200,255', edge: [255, 190, 110], edge2: [255, 140, 60],  bar0: '#9fe0ff', bar1: '#2b78d0', name: '#a9dcff', glow: 'rgba(110,200,255,0.55)', chip0: 'rgba(140,215,255,0.95)', chip1: 'rgba(50,120,210,0.95)',  chipGlow: 'rgba(110,200,255,0.7)' },
    shotgun:  { accent: '255,180,110', edge: [255, 190, 110], edge2: [255, 140, 60],  bar0: '#ffd28a', bar1: '#c06a1c', name: '#ffcf9a', glow: 'rgba(255,170,90,0.55)',  chip0: 'rgba(255,196,120,0.95)', chip1: 'rgba(196,110,40,0.95)',  chipGlow: 'rgba(255,170,90,0.7)' },
    repeater: { accent: '175,205,255', edge: [200, 222, 255], edge2: [110, 150, 255], bar0: '#e6f2ff', bar1: '#7c9fe0', name: '#d6e6ff', glow: 'rgba(180,212,255,0.6)',  chip0: 'rgba(206,228,255,0.97)', chip1: 'rgba(96,126,206,0.97)',  chipGlow: 'rgba(170,205,255,0.78)' },
    staff:    { accent: '120,170,255', edge: [120, 175, 255], edge2: [70, 100, 255],  bar0: '#bfe3ff', bar1: '#4a6dff', name: '#bfe0ff', glow: 'rgba(110,170,255,0.6)',  chip0: 'rgba(150,200,255,0.97)', chip1: 'rgba(60,80,230,0.97)',   chipGlow: 'rgba(110,160,255,0.8)' },
    mortar:   { accent: '255,150,90', edge: [255, 150, 80], edge2: [220, 70, 20],   bar0: '#ffd28a', bar1: '#c0451c', name: '#ffc79a', glow: 'rgba(255,140,70,0.6)',  chip0: 'rgba(255,176,100,0.97)', chip1: 'rgba(170,60,20,0.97)',  chipGlow: 'rgba(255,140,70,0.78)' }
  };
  var FLASH_PAL = {
    warm:   { core: [255, 250, 235], mid: [255, 220, 140], outer: [255, 140, 50], edge: [255, 80, 10],  star: [255, 232, 170], hot: [255, 255, 245] },
    cold:   { core: [240, 248, 255], mid: [175, 215, 255], outer: [90, 140, 255], edge: [40, 80, 220],  star: [200, 230, 255], hot: [250, 253, 255] },
    arc:    { core: [235, 248, 255], mid: [140, 210, 255], outer: [70, 120, 255], edge: [30, 60, 220],  star: [170, 225, 255], hot: [250, 253, 255], arc: true },
    dragon: { core: [255, 240, 220], mid: [255, 180, 90],  outer: [255, 90, 30],  edge: [200, 40, 10],  star: [255, 200, 120], hot: [255, 246, 230] }
  };
  function flashPalFor(wk) { return wk === 'repeater' ? FLASH_PAL.cold : (wk === 'staff' ? FLASH_PAL.arc : (wk === 'mortar' ? FLASH_PAL.dragon : FLASH_PAL.warm)); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function rotLocal(tx, ty, rot, sc, lx, ly) {
    var c = Math.cos(rot), s = Math.sin(rot);
    return { x: tx + (lx * c - ly * s) * sc, y: ty + (lx * s + ly * c) * sc };
  }
  /* 皮革手套握持：原点在握点中心；3/4 指从左侧绕到正面，拇指在左，袖口拖向右下 */
  function gripHand(ctx, hx, hy, rot, sc, nF) {
    nF = nF || 3;
    var half = (nF - 1) * 24;
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(rot || 0); ctx.scale(sc || 1, sc || 1);
    /* 袖口 */
    var sg = ctx.createLinearGradient(-40, 70, 120, 250);
    sg.addColorStop(0, '#0e1118'); sg.addColorStop(0.42, '#2c3242'); sg.addColorStop(0.72, '#171b24'); sg.addColorStop(1, '#07080c');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-28, half + 62); ctx.lineTo(100, half + 50); ctx.lineTo(148, half + 280); ctx.lineTo(-92, half + 280); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(206,168,92,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-26, half + 66); ctx.lineTo(98, half + 54); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3;
    for (var sf = 0; sf < 3; sf++) { ctx.beginPath(); ctx.moveTo(-12 + sf * 34, half + 84); ctx.quadraticCurveTo(2 + sf * 38, half + 150, -8 + sf * 44, half + 264); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,190,130,0.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-4, half + 88); ctx.quadraticCurveTo(10, half + 150, 2, half + 254); ctx.stroke();
    /* 手掌（右侧包住握把） */
    var pg = ctx.createLinearGradient(-40, 0, 76, 0);
    pg.addColorStop(0, '#0d0c0c'); pg.addColorStop(0.3, '#3c332a'); pg.addColorStop(0.56, '#26201a'); pg.addColorStop(1, '#0a0908');
    ctx.fillStyle = pg; rr(ctx, -34, -half - 26, 118, half * 2 + 110, 30); ctx.fill();
    /* 指缝阴影 */
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4;
    for (var fs = 0; fs < nF - 1; fs++) { var fy = -half + 24 + fs * 48; ctx.beginPath(); ctx.moveTo(-30, fy + 28); ctx.lineTo(70, fy + 30); ctx.stroke(); }
    /* 手指 */
    for (var f = 0; f < nF; f++) {
      var y0 = -half + f * 48 - 22;
      var fg = ctx.createLinearGradient(0, y0, 0, y0 + 42);
      fg.addColorStop(0, '#4c4136'); fg.addColorStop(0.45, '#2c261f'); fg.addColorStop(1, '#0e0c0a');
      ctx.fillStyle = fg; rr(ctx, -44, y0, 116, 42, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.58)'; ctx.lineWidth = 2.2; rr(ctx, -44, y0, 116, 42, 20); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,170,0.24)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-30, y0 + 10); ctx.quadraticCurveTo(6, y0 + 3, 34, y0 + 9); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-8, y0 + 30); ctx.quadraticCurveTo(6, y0 + 27, 20, y0 + 30); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(34, y0 + 29); ctx.quadraticCurveTo(48, y0 + 26, 60, y0 + 30); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,170,0.15)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-6, y0 + 34); ctx.quadraticCurveTo(6, y0 + 31, 16, y0 + 34); ctx.stroke();
      /* 指节护甲片 + 铆钉 */
      var kg = ctx.createLinearGradient(-40, y0 + 4, -14, y0 + 34);
      kg.addColorStop(0, '#71798c'); kg.addColorStop(0.45, '#3a3f4d'); kg.addColorStop(1, '#161920');
      ctx.fillStyle = kg; rr(ctx, -40, y0 + 7, 28, 28, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.6; rr(ctx, -40, y0 + 7, 28, 28, 9); ctx.stroke();
      ctx.fillStyle = 'rgba(255,224,164,0.85)'; ctx.beginPath(); ctx.arc(-26, y0 + 21, 2.6, 0, TAU); ctx.fill();
    }
    /* 拇指（左侧沿握把向下） */
    var tg = ctx.createLinearGradient(-64, 0, -18, 0);
    tg.addColorStop(0, '#0e0c0a'); tg.addColorStop(0.5, '#4c4136'); tg.addColorStop(0.85, '#2c261f'); tg.addColorStop(1, '#14110e');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(-42, -half - 8); ctx.quadraticCurveTo(-70, half * 0.35, -58, half + 22); ctx.quadraticCurveTo(-50, half + 46, -30, half + 44); ctx.quadraticCurveTo(-36, half * 0.2, -22, -half + 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,150,0.26)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-52, -half + 30); ctx.quadraticCurveTo(-60, half * 0.3, -48, half + 14); ctx.stroke();
    ctx.restore();
  }

  /* =============================== 第一人称武器 =============================== */
  function drawPistol(ctx, p, LW, LH) {
    var bobX = Math.sin(p.bob) * 13 * p.bobAmt, bobY = Math.abs(Math.cos(p.bob)) * 9 * p.bobAmt;
    var sw = p.switchT > 0 ? Math.sin((1 - p.switchT / 0.28) * Math.PI) * 150 : 0;
    var drop = p.pendingWeapon ? sw : (p.switchT > 0 ? 0 : 0);
    if (p.weapon !== 'pistol' && !p.pendingWeapon) return null;
    if (p.weapon !== 'pistol' && p.pendingWeapon !== 'pistol') return null;
    var tx = LW * 0.60 + bobX + p.recoil * 8, ty = LH * 0.705 + bobY + p.recoil * 34 + (p.pendingWeapon === 'pistol' ? (p.switchT / 0.28) * 190 : (p.pendingWeapon ? -sw * 0.6 : sw));
    var rot = -0.17 + p.recoil * 0.055;

    ctx.save();
    ctx.translate(tx, ty); ctx.rotate(rot); ctx.scale(1.22, 1.22);
    // 枪身投影（提升与场景的层次感）
    ctx.save(); ctx.translate(20, 62); ctx.scale(0.46, 1); var shg = ctx.createRadialGradient(0, 0, 8, 0, 0, 132);
    shg.addColorStop(0, 'rgba(0,0,0,0.38)'); shg.addColorStop(0.65, 'rgba(0,0,0,0.2)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shg; ctx.beginPath(); ctx.arc(0, 0, 132, 0, TAU); ctx.fill(); ctx.restore();

    /* --- 握把（后下方） --- */
    ctx.save();
    ctx.translate(14, 150); ctx.rotate(-0.2);
    // 手套主体
    var hg = ctx.createLinearGradient(-30, 0, 78, 0);
    hg.addColorStop(0, '#0d0c0c'); hg.addColorStop(0.3, '#3a3229'); hg.addColorStop(0.55, '#241f1a'); hg.addColorStop(1, '#0a0908');
    ctx.fillStyle = hg;
    rr(ctx, -26, 20, 104, 190, 26); ctx.fill();
    // 握把侧板（防滑纹）
    var gp = ctx.createLinearGradient(-10, 0, 46, 0);
    gp.addColorStop(0, '#15161a'); gp.addColorStop(0.35, '#3d4048'); gp.addColorStop(0.6, '#1c1e24'); gp.addColorStop(1, '#0b0c10');
    ctx.fillStyle = gp; rr(ctx, -8, 34, 58, 156, 14); ctx.fill();
    ctx.save(); rr(ctx, -8, 34, 58, 156, 14); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    for (var gy = 44; gy < 190; gy += 9) for (var gx = -4 + ((gy / 9 | 0) % 2) * 5; gx < 50; gx += 10) { ctx.beginPath(); ctx.arc(gx, gy, 2.1, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(210,220,255,0.07)';
    for (var gy2 = 46; gy2 < 190; gy2 += 9) for (var gx2 = -2 + ((gy2 / 9 | 0) % 2) * 5; gx2 < 50; gx2 += 10) { ctx.beginPath(); ctx.arc(gx2, gy2 - 1.2, 1, 0, TAU); ctx.fill(); }
    ctx.restore();
    // 手指（三根，从左向右包住握把）
    for (var f = 0; f < 3; f++) {
      var fy = 46 + f * 44;
      var fg = ctx.createLinearGradient(0, fy, 0, fy + 40);
      fg.addColorStop(0, '#4a4036'); fg.addColorStop(0.45, '#2b251f'); fg.addColorStop(1, '#0e0c0a');
      ctx.fillStyle = fg;
      rr(ctx, -34, fy, 104, 40, 19); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2; rr(ctx, -34, fy, 104, 40, 19); ctx.stroke();
      // 指节高光
      ctx.strokeStyle = 'rgba(255,214,170,0.22)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-22, fy + 9); ctx.quadraticCurveTo(4, fy + 3, 26, fy + 8); ctx.stroke();
      // 指节褶皱
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-6, fy + 29); ctx.quadraticCurveTo(4, fy + 26, 14, fy + 29); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(26, fy + 28); ctx.quadraticCurveTo(38, fy + 25, 48, fy + 29); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,170,0.14)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-4, fy + 32); ctx.quadraticCurveTo(4, fy + 29, 12, fy + 32); ctx.stroke();
      // 指缝阴影
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-28, fy + 39); ctx.lineTo(62, fy + 39); ctx.stroke();
    }
    // 拇指（左侧，沿握把）
    var tg = ctx.createLinearGradient(-46, 0, -6, 0);
    tg.addColorStop(0, '#0e0c0a'); tg.addColorStop(0.5, '#4a4036'); tg.addColorStop(0.85, '#2b251f'); tg.addColorStop(1, '#14110e');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(-30, 36); ctx.quadraticCurveTo(-56, 72, -46, 128); ctx.quadraticCurveTo(-40, 150, -22, 150); ctx.quadraticCurveTo(-28, 96, -14, 44); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,150,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-38, 66); ctx.quadraticCurveTo(-44, 96, -38, 124); ctx.stroke();
    // 袖口布料
    var sg = ctx.createLinearGradient(-40, 190, 90, 280);
    sg.addColorStop(0, '#101319'); sg.addColorStop(0.45, '#2a2f3c'); sg.addColorStop(0.7, '#171a22'); sg.addColorStop(1, '#08090d');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-34, 188); ctx.lineTo(86, 176); ctx.lineTo(120, 300); ctx.lineTo(-70, 300); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3;
    for (var sfold = 0; sfold < 3; sfold++) { ctx.beginPath(); ctx.moveTo(-16 + sfold * 34, 198); ctx.quadraticCurveTo(-4 + sfold * 36, 236, -18 + sfold * 40, 292); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,190,130,0.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, 200); ctx.quadraticCurveTo(0, 238, -12, 288); ctx.stroke();
    ctx.restore();

    /* --- 套筒座/后部（近端，带金饰、铆钉与击锤） --- */
    var fr = ctx.createLinearGradient(-46, 0, 46, 0);
    fr.addColorStop(0, '#05060a'); fr.addColorStop(0.22, '#232836'); fr.addColorStop(0.46, '#4b5469'); fr.addColorStop(0.62, '#262b3a'); fr.addColorStop(0.86, '#10121a'); fr.addColorStop(1, '#040508');
    ctx.fillStyle = fr; rr(ctx, -44, 108, 88, 70, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 2.4; rr(ctx, -44, 108, 88, 70, 11); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,210,245,0.22)'; ctx.lineWidth = 1.6; rr(ctx, -41, 111, 82, 64, 9); ctx.stroke();
    var gb = ctx.createLinearGradient(-42, 0, 42, 0);
    gb.addColorStop(0, '#3f2c10'); gb.addColorStop(0.28, '#ffd98e'); gb.addColorStop(0.5, '#b27c30'); gb.addColorStop(0.72, '#f4c574'); gb.addColorStop(1, '#33220b');
    ctx.fillStyle = gb; rr(ctx, -40, 164, 80, 6.5, 3.2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, -40, 170, 80, 2, 1); ctx.fill();
    ctx.fillStyle = gb; ctx.beginPath(); ctx.moveTo(0, 114); ctx.lineTo(9, 128); ctx.lineTo(0, 145); ctx.lineTo(-9, 128); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.9)'; ctx.beginPath(); ctx.arc(0, 128, 2.5, 0, TAU); ctx.fill();
    for (var rv = 0; rv < 2; rv++) {
      var rx2 = rv ? 30 : -30;
      var rg2 = ctx.createRadialGradient(rx2 - 1, 121, 0.5, rx2, 122, 4.5);
      rg2.addColorStop(0, '#f4f8ff'); rg2.addColorStop(0.5, '#6d7890'); rg2.addColorStop(1, '#1a1e29');
      ctx.fillStyle = rg2; ctx.beginPath(); ctx.arc(rx2, 122, 4, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(rx2, 122, 4, 0, TAU); ctx.stroke();
    }
    // 击锤（后部中央，带金色销钉）
    var hm = ctx.createLinearGradient(-12, 0, 12, 0);
    hm.addColorStop(0, '#0b0d13'); hm.addColorStop(0.45, '#8c97ad'); hm.addColorStop(1, '#14171f');
    ctx.fillStyle = hm; rr(ctx, -11, 174, 22, 20, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2; rr(ctx, -11, 174, 22, 20, 6); ctx.stroke();
    ctx.fillStyle = gb; ctx.beginPath(); ctx.arc(0, 184, 3.2, 0, TAU); ctx.fill();

    /* --- 枪口（远端）：外环 + 内膛 + 前准星 --- */
    var mr = ctx.createLinearGradient(-32, 0, 32, 0);
    mr.addColorStop(0, '#080a10'); mr.addColorStop(0.22, '#3d4660'); mr.addColorStop(0.42, '#c9d5ee'); mr.addColorStop(0.56, '#5f6a85'); mr.addColorStop(0.82, '#1a1e2a'); mr.addColorStop(1, '#06070b');
    ctx.fillStyle = mr; ctx.beginPath(); ctx.ellipse(0, -4, 32, 12, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -4, 32, 12, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#020304'; ctx.beginPath(); ctx.ellipse(0, -4, 20, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,215,255,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, -3, 15, 4.2, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    // 枪口下缘金环 + 两侧泄气孔
    ctx.strokeStyle = gb; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(0, -4, 30, 10.5, 0, 0.22, Math.PI - 0.22); ctx.stroke();
    ctx.fillStyle = 'rgba(4,5,8,0.9)';
    ctx.beginPath(); ctx.ellipse(-13, -12, 2.6, 1.6, 0.25, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(13, -12, 2.6, 1.6, -0.25, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,160,0.5)';
    ctx.beginPath(); ctx.ellipse(-13, -13.4, 1.6, 0.7, 0.25, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(13, -13.4, 1.6, 0.7, -0.25, 0, TAU); ctx.fill();
    // 前准星片 + 氚光点
    ctx.fillStyle = '#0b0d13'; rr(ctx, -5.5, -34, 11, 26, 3); ctx.fill();
    ctx.fillStyle = 'rgba(165,185,222,0.6)'; ctx.fillRect(-4.5, -31, 2, 20);
    ctx.save(); ctx.shadowColor = 'rgba(110,225,255,0.95)'; ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(170,240,255,0.98)'; ctx.beginPath(); ctx.arc(0, -27, 2.6, 0, TAU); ctx.fill();
    ctx.restore();

    /* --- 套筒（上主体：远端到近端的透视梯形） --- */
    var sl = ctx.createLinearGradient(-42, 0, 42, 0);
    sl.addColorStop(0, '#05060a'); sl.addColorStop(0.14, '#262c3a'); sl.addColorStop(0.28, '#6f7b93'); sl.addColorStop(0.38, '#a9b8d6'); sl.addColorStop(0.46, '#55607a'); sl.addColorStop(0.62, '#2a3040'); sl.addColorStop(0.84, '#141822'); sl.addColorStop(1, '#050609');
    ctx.fillStyle = sl; ctx.beginPath(); ctx.moveTo(-31, 4); ctx.lineTo(31, 4); ctx.lineTo(42, 112); ctx.lineTo(-42, 112); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.moveTo(-31, 4); ctx.lineTo(31, 4); ctx.lineTo(42, 112); ctx.lineTo(-42, 112); ctx.closePath(); ctx.clip();
    // 刃面高光带
    var topG = ctx.createLinearGradient(-14, 0, 22, 0);
    topG.addColorStop(0, 'rgba(255,255,255,0)'); topG.addColorStop(0.4, 'rgba(215,230,255,0.34)'); topG.addColorStop(0.6, 'rgba(215,230,255,0.16)'); topG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = topG; ctx.beginPath(); ctx.moveTo(-13, 4); ctx.lineTo(17, 4); ctx.lineTo(25, 112); ctx.lineTo(-27, 112); ctx.closePath(); ctx.fill();
    // 右缘暖色轮廓光
    var rimG = ctx.createLinearGradient(18, 0, 42, 0);
    rimG.addColorStop(0, 'rgba(255,170,90,0)'); rimG.addColorStop(1, 'rgba(255,176,100,0.22)');
    ctx.fillStyle = rimG; ctx.fillRect(18, 0, 26, 116);
    // 远端压暗营造纵深
    var endG = ctx.createLinearGradient(0, 2, 0, 40);
    endG.addColorStop(0, 'rgba(0,0,0,0.6)'); endG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = endG; ctx.fillRect(-42, 2, 84, 42);
    // 侧面分模线 / 雕花边线
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-27, 34); ctx.quadraticCurveTo(0, 26, 27, 34); ctx.stroke();
    ctx.strokeStyle = 'rgba(205,220,250,0.2)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-27, 36); ctx.quadraticCurveTo(0, 28, 27, 36); ctx.stroke();
    // 铆钉
    for (var rv2 = 0; rv2 < 2; rv2++) {
      var sx3 = rv2 ? 25 : -25, sy3 = 98;
      var rg3 = ctx.createRadialGradient(sx3 - 1, sy3 - 1, 0.4, sx3, sy3, 4.2);
      rg3.addColorStop(0, '#eef4ff'); rg3.addColorStop(0.5, '#66728c'); rg3.addColorStop(1, '#151924');
      ctx.fillStyle = rg3; ctx.beginPath(); ctx.arc(sx3, sy3, 3.6, 0, TAU); ctx.fill();
    }
    // 后部防滑纹（竖斜槽）
    ctx.lineCap = 'round';
    for (var s = 0; s < 8; s++) {
      var sx = -31 + s * 8.6, sy = 78 - s * 0.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(sx, sy + 8); ctx.lineTo(sx - 3, sy + 30); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,215,245,0.2)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(sx + 1.8, sy + 8.5); ctx.lineTo(sx - 1.2, sy + 29); ctx.stroke();
    }
    // 抛壳窗（内显黄铜弹壳微光）
    var ej = ctx.createLinearGradient(0, 42, 0, 86);
    ej.addColorStop(0, '#05060a'); ej.addColorStop(0.55, '#10141d'); ej.addColorStop(1, '#05060a');
    ctx.fillStyle = ej; rr(ctx, 8, 42, 24, 44, 6); ctx.fill();
    var brs = ctx.createLinearGradient(10, 0, 30, 0);
    brs.addColorStop(0, '#3a2708'); brs.addColorStop(0.5, '#e8b760'); brs.addColorStop(1, '#5a3d12');
    ctx.fillStyle = brs; rr(ctx, 15, 46, 10, 34, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(200,215,245,0.45)'; ctx.lineWidth = 1.5; rr(ctx, 8, 42, 24, 44, 6); ctx.stroke();
    // 能量导槽（贯穿套筒的金边蓝芯）
    var pulse = 0.75 + 0.25 * Math.sin((window.RB && RB.game ? RB.game.time : 0) * 3.2);
    ctx.fillStyle = 'rgba(8,10,16,0.9)'; rr(ctx, -31, 14, 13, 62, 5); ctx.fill();
    ctx.fillStyle = gb; rr(ctx, -31, 14, 13, 2.2, 1); ctx.fill(); rr(ctx, -31, 73.8, 13, 2.2, 1); ctx.fill();
    ctx.save();
    ctx.shadowColor = 'rgba(90,200,255,' + (0.95 * pulse) + ')'; ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(130,225,255,' + (0.85 * pulse + 0.12) + ')';
    rr(ctx, -27.5, 17, 6, 56, 3); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(235,252,255,0.9)';
    rr(ctx, -26.4, 20, 2.2, 46, 1.1); ctx.fill();
    // 符文刻痕（发光的刻线）
    ctx.save(); ctx.shadowColor = 'rgba(90,200,255,0.9)'; ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(175,238,255,' + (0.72 * pulse) + ')'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var rn = 0; rn < 4; rn++) { ctx.beginPath(); ctx.moveTo(-20, 19 + rn * 13); ctx.lineTo(-12, 24 + rn * 13); ctx.lineTo(-19, 28 + rn * 13); ctx.stroke(); }
    ctx.restore();
    // 右侧金色卷纹 + 镜面高光条
    ctx.strokeStyle = 'rgba(244,206,138,0.6)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(11, 95); ctx.bezierCurveTo(20, 88, 24, 102, 15, 106); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 90); ctx.bezierCurveTo(24, 84, 30, 96, 22, 99); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(17, 28); ctx.quadraticCurveTo(24, 34, 22, 42); ctx.stroke();
    var gl = ctx.createLinearGradient(0, 8, 0, 64);
    gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(0.4, 'rgba(255,255,255,0.4)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.moveTo(2, 8); ctx.lineTo(7, 8); ctx.lineTo(10, 64); ctx.lineTo(4, 64); ctx.closePath(); ctx.fill();
    // 套筒左侧冷色轮廓光
    ctx.strokeStyle = 'rgba(150,205,255,0.42)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-30.5, 6); ctx.lineTo(-41, 111); ctx.stroke();
    ctx.restore();
    // 套筒与座之间阴影线
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-42, 113); ctx.lineTo(42, 113); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,210,245,0.22)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-38, 116.5); ctx.lineTo(38, 116.5); ctx.stroke();
    ctx.restore();

    /* 枪口位置（用于闪光） */
    return { x: tx + Math.sin(rot) * 27, y: ty - Math.cos(rot) * 27, rot: rot };
  }

  function drawShotgun(ctx, p, LW, LH) {
    if (p.weapon !== 'shotgun' && p.pendingWeapon !== 'shotgun') return null;
    var bobX = Math.sin(p.bob) * 15 * p.bobAmt, bobY = Math.abs(Math.cos(p.bob)) * 10 * p.bobAmt;
    var sw = p.pendingWeapon === 'shotgun' ? (p.switchT / 0.28) * 220 : (p.switchT > 0 ? Math.sin((1 - p.switchT / 0.28) * Math.PI) * 170 : 0);
    var tx = LW * 0.47 + bobX - p.recoil * 6, ty = LH * 0.60 + bobY + p.recoil * 52 + sw;
    var rot = -0.085 + p.recoil * 0.07;
    var pump = p.cooldown > 0 ? Math.max(0, Math.sin(clamp((0.92 - p.cooldown) / 0.6, 0, 1) * Math.PI)) : 0; // 泵动后拉
    var pumpY = pump * 34;

    ctx.save();
    ctx.translate(tx, ty); ctx.rotate(rot); ctx.scale(1.2, 1.2);
    // 枪身投影
    ctx.save(); ctx.translate(14, 112); ctx.scale(0.52, 1); var shg2 = ctx.createRadialGradient(0, 0, 8, 0, 0, 150);
    shg2.addColorStop(0, 'rgba(0,0,0,0.36)'); shg2.addColorStop(0.65, 'rgba(0,0,0,0.2)'); shg2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shg2; ctx.beginPath(); ctx.arc(0, 0, 150, 0, TAU); ctx.fill(); ctx.restore();

    /* --- 枪托（木，右下方延伸出画面） --- */
    var st = ctx.createLinearGradient(-34, 0, 78, 0);
    st.addColorStop(0, '#1c0f08'); st.addColorStop(0.25, '#6a3f1e'); st.addColorStop(0.45, '#a06430'); st.addColorStop(0.62, '#5e3618'); st.addColorStop(0.85, '#2e180c'); st.addColorStop(1, '#120805');
    ctx.fillStyle = st; ctx.beginPath(); ctx.moveTo(-38, 300); ctx.lineTo(52, 300); ctx.quadraticCurveTo(96, 420, 118, 640); ctx.lineTo(-24, 640); ctx.quadraticCurveTo(-44, 470, -38, 300); ctx.closePath(); ctx.fill();
    // 木纹
    ctx.save(); ctx.beginPath(); ctx.moveTo(-38, 300); ctx.lineTo(52, 300); ctx.quadraticCurveTo(96, 420, 118, 640); ctx.lineTo(-24, 640); ctx.quadraticCurveTo(-44, 470, -38, 300); ctx.closePath(); ctx.clip();
    ctx.strokeStyle = 'rgba(20,8,4,0.42)'; ctx.lineWidth = 2.2;
    for (var w = 0; w < 6; w++) { ctx.beginPath(); ctx.moveTo(-30 + w * 13, 300); ctx.bezierCurveTo(-22 + w * 15, 420, 6 + w * 13, 520, 10 + w * 17, 640); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,196,130,0.20)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-6, 310); ctx.bezierCurveTo(4, 420, 26, 520, 40, 640); ctx.stroke();
    ctx.restore();

    /* --- 机匣（钢，带金线描边、卷草雕纹与微光徽记） --- */
    var rc = ctx.createLinearGradient(-56, 0, 56, 0);
    rc.addColorStop(0, '#06070a'); rc.addColorStop(0.18, '#252a36'); rc.addColorStop(0.36, '#7a849b'); rc.addColorStop(0.5, '#3c4252'); rc.addColorStop(0.76, '#1b1f29'); rc.addColorStop(1, '#06070a');
    ctx.fillStyle = rc; rr(ctx, -56, 220, 112, 118, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 2.4; rr(ctx, -56, 220, 112, 118, 14); ctx.stroke();
    ctx.strokeStyle = 'rgba(215,228,255,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-42, 234); ctx.lineTo(36, 234); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-42, 246, 84, 2);
    var rgold = ctx.createLinearGradient(-44, 0, 44, 0);
    rgold.addColorStop(0, '#3f2c10'); rgold.addColorStop(0.3, '#ffe0a0'); rgold.addColorStop(0.55, '#b07a2e'); rgold.addColorStop(0.8, '#f2c270'); rgold.addColorStop(1, '#33220b');
    ctx.fillStyle = rgold; rr(ctx, -40, 320, 80, 5, 2.5); ctx.fill();
    // 卷草雕纹
    ctx.strokeStyle = 'rgba(210,176,112,0.62)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-38, 270); ctx.bezierCurveTo(-24, 252, -8, 272, 4, 266); ctx.bezierCurveTo(16, 260, 24, 246, 38, 264); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-38, 298); ctx.bezierCurveTo(-24, 280, -8, 300, 4, 294); ctx.bezierCurveTo(16, 288, 24, 274, 38, 292); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-30, 281); ctx.quadraticCurveTo(-20, 287, -12, 281); ctx.quadraticCurveTo(-4, 275, 4, 282); ctx.quadraticCurveTo(14, 289, 24, 279); ctx.stroke();
    // 机匣徽记（菱形金托，中心微光）
    ctx.save(); ctx.shadowColor = 'rgba(100,215,255,0.8)'; ctx.shadowBlur = 10;
    ctx.fillStyle = rgold; ctx.beginPath(); ctx.moveTo(0, 256); ctx.lineTo(9, 268); ctx.lineTo(0, 280); ctx.lineTo(-9, 268); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(150,232,255,0.92)'; ctx.beginPath(); ctx.arc(0, 268, 3, 0, TAU); ctx.fill();
    ctx.restore();
    for (var rv3 = 0; rv3 < 2; rv3++) {
      var rx3 = rv3 ? 44 : -44, ry3 = 252;
      var rgg = ctx.createRadialGradient(rx3 - 1, ry3 - 1, 0.4, rx3, ry3, 4.6);
      rgg.addColorStop(0, '#f2f7ff'); rgg.addColorStop(0.5, '#6a7690'); rgg.addColorStop(1, '#141823');
      ctx.fillStyle = rgg; ctx.beginPath(); ctx.arc(rx3, ry3, 3.8, 0, TAU); ctx.fill();
    }

    /* --- 双枪管 --- */
    function barrel(x0, x1, y0, x2, x3, y1) {
      var g = ctx.createLinearGradient(x0, 0, x2, 0);
      g.addColorStop(0, '#06070a'); g.addColorStop(0.16, '#1f242f'); g.addColorStop(0.32, '#6d778c'); g.addColorStop(0.43, '#c4d0e8'); g.addColorStop(0.5, '#7f8aa3'); g.addColorStop(0.6, '#3a4152'); g.addColorStop(0.8, '#171a22'); g.addColorStop(1, '#040507');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x2, y1); ctx.lineTo(x3, y1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x3, y1); ctx.stroke();
    }
    barrel(-40, -2, -4, -6, -48, 232);
    barrel(2, 40, -4, 48, 6, 232);
    // 枪口附近的描金刻环（两道）
    for (var gr0 = 0; gr0 < 2; gr0++) {
      var gy0 = 20 + gr0 * 17, gw0 = 40 + gr0 * 1.4;
      var gg0 = ctx.createLinearGradient(-gw0, 0, gw0, 0);
      gg0.addColorStop(0, '#3a280c'); gg0.addColorStop(0.28, '#ffe2a2'); gg0.addColorStop(0.52, '#a9762c'); gg0.addColorStop(0.78, '#f6cb7c'); gg0.addColorStop(1, '#33220a');
      ctx.fillStyle = gg0; ctx.fillRect(-gw0, gy0, gw0 * 2, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-gw0, gy0 + 5, gw0 * 2, 1.6);
      ctx.fillStyle = 'rgba(255,246,220,0.5)'; ctx.fillRect(-gw0 + 6, gy0 + 1, gw0 - 12, 1.2);
    }
    // 管身高光细线
    ctx.strokeStyle = 'rgba(238,246,255,0.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-28, 20); ctx.lineTo(-34, 226); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(15, 226); ctx.stroke();
    // 右管冷色轮廓光
    ctx.strokeStyle = 'rgba(150,200,255,0.34)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(39, 2); ctx.lineTo(46, 228); ctx.stroke();
    // 两管中缝（加深）
    ctx.fillStyle = '#040508'; ctx.fillRect(-3, -6, 6, 240);
    ctx.fillStyle = 'rgba(150,170,210,0.3)'; ctx.fillRect(-1, 16, 1.4, 204);
    // 枪管束环（中段铁箍 + 金铆钉）
    for (var bd = 0; bd < 2; bd++) {
      var by = 92 + bd * 78, bw = 46 + bd * 4;
      var bg = ctx.createLinearGradient(-bw, 0, bw, 0);
      bg.addColorStop(0, '#0a0c11'); bg.addColorStop(0.25, '#3a4152'); bg.addColorStop(0.42, '#aebbd6'); bg.addColorStop(0.55, '#4b5369'); bg.addColorStop(0.82, '#1a1e29'); bg.addColorStop(1, '#07080c');
      ctx.fillStyle = bg; rr(ctx, -bw, by, bw * 2, 13, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1.6; rr(ctx, -bw, by, bw * 2, 13, 4); ctx.stroke();
      ctx.fillStyle = 'rgba(240,246,255,0.35)'; rr(ctx, -bw + 10, by + 2, bw * 0.5, 2, 1); ctx.fill();
      ctx.fillStyle = '#ffd98e'; ctx.beginPath(); ctx.arc(-bw + 5, by + 6.5, 2.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(bw - 5, by + 6.5, 2.6, 0, TAU); ctx.fill();
    }
    // 顶部瞄准肋 + 黄铜准星珠
    var ribg = ctx.createLinearGradient(-5, 0, 5, 0);
    ribg.addColorStop(0, '#0a0c11'); ribg.addColorStop(0.45, '#8a96ae'); ribg.addColorStop(1, '#151924');
    ctx.fillStyle = ribg; ctx.beginPath(); ctx.moveTo(-4.5, -4); ctx.lineTo(4.5, -4); ctx.lineTo(6, 150); ctx.lineTo(-6, 150); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.shadowColor = 'rgba(255,190,90,0.9)'; ctx.shadowBlur = 8;
    ctx.fillStyle = '#ffe2a0'; ctx.beginPath(); ctx.arc(0, -8, 3.4, 0, TAU); ctx.fill(); ctx.restore();
    // 枪口端环（两管：金属渐变外环 + 内膛 + 冷色反光）
    for (var mz = 0; mz < 2; mz++) {
      var mx = mz === 0 ? -21 : 21;
      var mg2 = ctx.createLinearGradient(mx - 20, 0, mx + 20, 0);
      mg2.addColorStop(0, '#07080c'); mg2.addColorStop(0.25, '#4a546c'); mg2.addColorStop(0.45, '#d6e2f6'); mg2.addColorStop(0.62, '#5a6580'); mg2.addColorStop(0.85, '#1c2130'); mg2.addColorStop(1, '#07080c');
      ctx.fillStyle = mg2; ctx.beginPath(); ctx.ellipse(mx, -5, 20, 7.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(mx, -5, 20, 7.5, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#020203'; ctx.beginPath(); ctx.ellipse(mx, -5, 13.5, 4.8, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(150,215,255,0.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(mx, -4.2, 10, 2.8, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }

    /* --- 护木（木，随泵动后移） --- */
    ctx.save(); ctx.translate(0, pumpY);
    var fg = ctx.createLinearGradient(-62, 0, 62, 0);
    fg.addColorStop(0, '#1c0f08'); fg.addColorStop(0.22, '#7a4a22'); fg.addColorStop(0.42, '#b8763a'); fg.addColorStop(0.58, '#6e4120'); fg.addColorStop(0.84, '#331b0d'); fg.addColorStop(1, '#120805');
    ctx.fillStyle = fg; rr(ctx, -60, 148, 120, 92, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2.2; rr(ctx, -60, 148, 120, 92, 18); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,205,150,0.28)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-46, 160); ctx.quadraticCurveTo(0, 154, 42, 160); ctx.stroke();
    // 防滑凹槽
    ctx.fillStyle = 'rgba(15,7,3,0.55)';
    for (var gr = 0; gr < 7; gr++) { rr(ctx, -44 + gr * 13.5, 170, 5, 58, 2.5); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,200,140,0.14)';
    for (var gr2 = 0; gr2 < 7; gr2++) { rr(ctx, -41 + gr2 * 13.5, 171, 1.6, 56, 0.8); ctx.fill(); }
    // 护木前端的黄铜箍
    var bc2 = ctx.createLinearGradient(-60, 0, 60, 0);
    bc2.addColorStop(0, '#3a280c'); bc2.addColorStop(0.26, '#ffe2a2'); bc2.addColorStop(0.5, '#b07c30'); bc2.addColorStop(0.74, '#f6cb7c'); bc2.addColorStop(1, '#33220a');
    ctx.fillStyle = bc2; rr(ctx, -60, 148, 120, 10, 5); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(-58, 158, 116, 2.2);
    ctx.fillStyle = 'rgba(255,250,232,0.55)'; rr(ctx, -46, 150, 54, 2, 1); ctx.fill();
    ctx.restore();

    /* --- 左手（握住护木，随泵动） --- */
    ctx.save(); ctx.translate(-8, pumpY);
    // 手背
    var hg = ctx.createLinearGradient(-96, 150, -30, 250);
    hg.addColorStop(0, '#0e0c0b'); hg.addColorStop(0.4, '#463c31'); hg.addColorStop(0.65, '#2a241e'); hg.addColorStop(1, '#0c0a09');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(-104, 176); ctx.quadraticCurveTo(-92, 146, -56, 148); ctx.lineTo(-30, 172); ctx.lineTo(-22, 250); ctx.quadraticCurveTo(-64, 262, -98, 238); ctx.closePath(); ctx.fill();
    // 四指扣在护木上
    for (var f = 0; f < 4; f++) {
      var fy = 156 + f * 22;
      var ff = ctx.createLinearGradient(0, fy, 0, fy + 20);
      ff.addColorStop(0, '#4b4035'); ff.addColorStop(0.5, '#2b251f'); ff.addColorStop(1, '#0d0b09');
      ctx.fillStyle = ff; rr(ctx, -58, fy, 86, 20, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.8; rr(ctx, -58, fy, 86, 20, 10); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,212,168,0.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-44, fy + 5); ctx.quadraticCurveTo(-10, fy + 2, 12, fy + 5); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-24, fy + 14); ctx.quadraticCurveTo(-8, fy + 12, 6, fy + 14); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,212,168,0.14)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-22, fy + 16.5); ctx.quadraticCurveTo(-8, fy + 14.5, 4, fy + 16.5); ctx.stroke();
    }
    // 拇指
    var tg2 = ctx.createLinearGradient(-40, 160, 0, 230);
    tg2.addColorStop(0, '#4a3f34'); tg2.addColorStop(0.6, '#2a241e'); tg2.addColorStop(1, '#0e0c0a');
    ctx.fillStyle = tg2; ctx.beginPath(); ctx.moveTo(-36, 150); ctx.quadraticCurveTo(-8, 152, 4, 186); ctx.quadraticCurveTo(4, 214, -14, 218); ctx.quadraticCurveTo(-26, 190, -40, 168); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,150,0.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-28, 160); ctx.quadraticCurveTo(-8, 168, -2, 190); ctx.stroke();
    // 袖口
    var sg = ctx.createLinearGradient(-130, 200, -40, 320);
    sg.addColorStop(0, '#0c0f15'); sg.addColorStop(0.45, '#2b3140'); sg.addColorStop(0.75, '#14171f'); sg.addColorStop(1, '#07080c');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-108, 190); ctx.quadraticCurveTo(-140, 250, -150, 380); ctx.lineTo(-30, 380); ctx.quadraticCurveTo(-36, 290, -46, 244); ctx.quadraticCurveTo(-84, 250, -100, 214); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-96, 232); ctx.quadraticCurveTo(-108, 290, -112, 360); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,185,125,0.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-84, 240); ctx.quadraticCurveTo(-94, 296, -96, 360); ctx.stroke();
    ctx.restore();

    /* --- 右手机匣后握持 --- */
    ctx.save();
    var rh = ctx.createLinearGradient(26, 300, 90, 420);
    rh.addColorStop(0, '#463c31'); rh.addColorStop(0.5, '#241f1a'); rh.addColorStop(1, '#0b0a09');
    ctx.fillStyle = rh; ctx.beginPath(); ctx.moveTo(44, 322); ctx.quadraticCurveTo(96, 316, 112, 372); ctx.quadraticCurveTo(114, 440, 96, 520); ctx.lineTo(26, 520); ctx.quadraticCurveTo(40, 430, 36, 360); ctx.closePath(); ctx.fill();
    for (var r = 0; r < 3; r++) {
      var ry = 338 + r * 36;
      ctx.fillStyle = 'rgba(74,64,54,0.9)'; rr(ctx, 28, ry, 84, 30, 15); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2; rr(ctx, 28, ry, 84, 30, 15); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,165,0.22)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(38, ry + 8); ctx.quadraticCurveTo(66, ry + 4, 92, ry + 9); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    return { x: tx + Math.sin(rot) * 10, y: ty - Math.cos(rot) * 10, rot: rot };
  }

  /* 圣银连弩：木身银轨 + 反曲银臂 + 上弦银箭（发光箭尖）+ 侧置箭匣 */
  function drawRepeater(ctx, p, LW, LH) {
    if (p.weapon !== 'repeater' && p.pendingWeapon !== 'repeater') return null;
    var bobX = Math.sin(p.bob) * 11 * p.bobAmt, bobY = Math.abs(Math.cos(p.bob)) * 8 * p.bobAmt;
    var sw = p.pendingWeapon === 'repeater' ? (p.switchT / 0.28) * 220 : (p.switchT > 0 ? Math.sin((1 - p.switchT / 0.28) * Math.PI) * 150 : 0);
    var tx = LW * 0.54 + bobX + p.recoil * 5, ty = LH * 0.69 + bobY + p.recoil * 26 + sw;
    var rot = -0.055 + p.recoil * 0.03;
    var sc = 1.16;
    var t = (window.RB && RB.game ? RB.game.time : 0);
    var pulse = 0.72 + 0.28 * Math.sin(t * 5.2);
    var kick = clamp(p.recoil, 0, 1);
    ctx.save();
    ctx.translate(tx, ty); ctx.rotate(rot); ctx.scale(sc, sc);
    /* 投影 */
    ctx.save(); ctx.translate(16, 104); ctx.scale(0.5, 1); var shg = ctx.createRadialGradient(0, 0, 8, 0, 0, 170);
    shg.addColorStop(0, 'rgba(0,0,0,0.36)'); shg.addColorStop(0.65, 'rgba(0,0,0,0.19)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shg; ctx.beginPath(); ctx.arc(0, 0, 170, 0, TAU); ctx.fill(); ctx.restore();
    var gg = ctx.createLinearGradient(-40, 0, 40, 0);
    gg.addColorStop(0, '#3f2c10'); gg.addColorStop(0.28, '#ffe0a0'); gg.addColorStop(0.52, '#b07a2e'); gg.addColorStop(0.78, '#f2c270'); gg.addColorStop(1, '#33220b');

    /* --- 木身主梁（由远及近加宽） --- */
    var wg = ctx.createLinearGradient(-48, 0, 48, 0);
    wg.addColorStop(0, '#1c0e07'); wg.addColorStop(0.24, '#6b3f1d'); wg.addColorStop(0.44, '#a86a32'); wg.addColorStop(0.6, '#6a3d1c'); wg.addColorStop(0.84, '#2e180b'); wg.addColorStop(1, '#120804');
    ctx.beginPath(); ctx.moveTo(-11, -176); ctx.lineTo(11, -176); ctx.lineTo(34, -10); ctx.lineTo(40, 70); ctx.lineTo(48, 300); ctx.lineTo(-48, 300); ctx.lineTo(-40, 70); ctx.lineTo(-34, -10); ctx.closePath();
    ctx.fillStyle = wg; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(22,9,4,0.42)'; ctx.lineWidth = 2.2;
    for (var w = 0; w < 6; w++) { ctx.beginPath(); ctx.moveTo(-26 + w * 10, 300); ctx.quadraticCurveTo(-20 + w * 9, 80, -8 + w * 3.4, -170); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,196,130,0.2)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(22, 292); ctx.quadraticCurveTo(18, 80, 5, -168); ctx.stroke();
    /* 银导轨（中槽） */
    var rg = ctx.createLinearGradient(-10, 0, 10, 0);
    rg.addColorStop(0, '#0b0e16'); rg.addColorStop(0.3, '#5a6478'); rg.addColorStop(0.48, '#e6eefc'); rg.addColorStop(0.62, '#7f8ba3'); rg.addColorStop(1, '#141822');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(-6, -176); ctx.lineTo(6, -176); ctx.lineTo(10, 60); ctx.lineTo(-10, 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(6,8,14,0.85)'; ctx.fillRect(-2.2, -172, 4.4, 226);
    /* 金饰箍 + 菱形徽记（镶蓝晶） */
    ctx.fillStyle = gg; ctx.fillRect(-42, 58, 84, 9); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-42, 67, 84, 2.2);
    ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(0, 88); ctx.lineTo(12, 108); ctx.lineTo(0, 130); ctx.lineTo(-12, 108); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.shadowColor = 'rgba(110,200,255,0.9)'; ctx.shadowBlur = 9;
    ctx.fillStyle = 'rgba(170,235,255,0.92)'; ctx.beginPath(); ctx.arc(0, 108, 3.6, 0, TAU); ctx.fill(); ctx.restore();
    /* 后段防滑缠皮 */
    var lg = ctx.createLinearGradient(-42, 0, 42, 0);
    lg.addColorStop(0, '#150e0a'); lg.addColorStop(0.4, '#4a3524'); lg.addColorStop(0.62, '#2a1c12'); lg.addColorStop(1, '#0c0806');
    ctx.fillStyle = lg; rr(ctx, -40, 150, 80, 96, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    for (var lw = 0; lw < 6; lw++) { ctx.beginPath(); ctx.moveTo(-38, 162 + lw * 15); ctx.lineTo(38, 156 + lw * 15); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,200,140,0.18)'; ctx.lineWidth = 1.6;
    for (var lw2 = 0; lw2 < 6; lw2++) { ctx.beginPath(); ctx.moveTo(-38, 164 + lw2 * 15); ctx.lineTo(38, 158 + lw2 * 15); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.68)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-11, -176); ctx.lineTo(-34, -10); ctx.lineTo(-40, 70); ctx.lineTo(-48, 300); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, -176); ctx.lineTo(34, -10); ctx.lineTo(40, 70); ctx.lineTo(48, 300); ctx.stroke();

    /* --- 反曲弩臂（银钢，左右对称；末端后掠并镶金球） --- */
    for (var s = -1; s <= 1; s += 2) {
      var ag = ctx.createLinearGradient(0, -150, s * 236, -30);
      ag.addColorStop(0, '#1a1e29'); ag.addColorStop(0.22, '#58647e'); ag.addColorStop(0.42, '#e2ecfc'); ag.addColorStop(0.56, '#93a0bc'); ag.addColorStop(0.8, '#3b4359'); ag.addColorStop(1, '#12151f');
      ctx.beginPath();
      ctx.moveTo(s * 6, -148);
      ctx.quadraticCurveTo(s * 118, -152, s * 204, -94);
      ctx.quadraticCurveTo(s * 236, -74, s * 240, -28);
      ctx.quadraticCurveTo(s * 216, -64, s * 192, -78);
      ctx.quadraticCurveTo(s * 108, -124, s * 8, -116);
      ctx.closePath();
      ctx.fillStyle = ag; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(244,250,255,0.72)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s * 22, -137); ctx.quadraticCurveTo(s * 118, -137, s * 196, -86); ctx.stroke();
      ctx.strokeStyle = 'rgba(30,40,64,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(s * 60, -124); ctx.quadraticCurveTo(s * 92, -116, s * 104, -100); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 140, -104); ctx.quadraticCurveTo(s * 164, -96, s * 176, -78); ctx.stroke();
      var tb = ctx.createRadialGradient(s * 236 - 2, -34, 1, s * 236, -30, 10);
      tb.addColorStop(0, '#fff3cf'); tb.addColorStop(0.5, '#f0b654'); tb.addColorStop(1, '#6b4512');
      ctx.save(); ctx.shadowColor = 'rgba(255,196,100,0.8)'; ctx.shadowBlur = 10;
      ctx.fillStyle = tb; ctx.beginPath(); ctx.arc(s * 236, -30, 8, 0, TAU); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(s * 236, -30, 8, 0, TAU); ctx.stroke();
    }

    /* --- 弩弦（V 形拉满到弩机卡槽） --- */
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(s2 * 234, -26); ctx.lineTo(0, 34); ctx.stroke();
      var strG = ctx.createLinearGradient(s2 * 234, -26, 0, 34);
      strG.addColorStop(0, '#f4f8ff'); strG.addColorStop(0.5, '#aebbd6'); strG.addColorStop(1, '#e8effc');
      ctx.strokeStyle = strG; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s2 * 234, -26); ctx.lineTo(0, 34); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30,34,48,0.85)'; ctx.lineWidth = 2;
    for (var sw2 = 0; sw2 < 3; sw2++) { ctx.beginPath(); ctx.moveTo(-5 + sw2 * 5, 33 - sw2 * 2); ctx.lineTo(-1 + sw2 * 5, 28 - sw2 * 2); ctx.stroke(); }

    /* --- 已上弦的银箭（射击后随后座向前弹出） --- */
    ctx.save(); ctx.translate(0, kick * 18);
    var boltG = ctx.createLinearGradient(-6, 0, 6, 0);
    boltG.addColorStop(0, '#58627a'); boltG.addColorStop(0.4, '#f2f7ff'); boltG.addColorStop(0.65, '#a9b6d0'); boltG.addColorStop(1, '#394158');
    ctx.fillStyle = boltG; ctx.fillRect(-4, -196, 8, 226);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4; ctx.strokeRect(-4, -196, 8, 226);
    for (var fl = -1; fl <= 1; fl += 2) {
      ctx.beginPath(); ctx.moveTo(fl * 4, 2); ctx.lineTo(fl * 22, 20); ctx.lineTo(fl * 20, 34); ctx.lineTo(fl * 4, 26); ctx.closePath();
      var flg = ctx.createLinearGradient(0, 0, fl * 22, 30);
      flg.addColorStop(0, '#eef4ff'); flg.addColorStop(0.55, '#9fb3d8'); flg.addColorStop(1, '#4c5f8c');
      ctx.fillStyle = flg; ctx.fill();
      ctx.strokeStyle = 'rgba(10,14,24,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    var tipY = -234;
    ctx.save();
    ctx.shadowColor = 'rgba(130,200,255,' + (0.95 * pulse) + ')'; ctx.shadowBlur = 22;
    var tipG = ctx.createLinearGradient(0, -200, 0, tipY);
    tipG.addColorStop(0, '#ffffff'); tipG.addColorStop(0.45, '#cfe6ff'); tipG.addColorStop(1, '#7fb4ff');
    ctx.fillStyle = tipG;
    ctx.beginPath(); ctx.moveTo(0, tipY); ctx.lineTo(15, -198); ctx.lineTo(8, -190); ctx.lineTo(-8, -190); ctx.lineTo(-15, -198); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var tg3 = ctx.createRadialGradient(0, -206, 2, 0, -206, 42);
    tg3.addColorStop(0, 'rgba(200,232,255,' + (0.65 * pulse) + ')'); tg3.addColorStop(0.45, 'rgba(110,170,255,' + (0.3 * pulse) + ')'); tg3.addColorStop(1, 'rgba(60,100,255,0)');
    ctx.fillStyle = tg3; ctx.beginPath(); ctx.arc(0, -206, 42, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, tipY + 6); ctx.lineTo(0, -196); ctx.stroke();
    ctx.restore();

    /* --- 弩臂中央银箍 --- */
    var hb = ctx.createLinearGradient(-38, 0, 38, 0);
    hb.addColorStop(0, '#0a0d14'); hb.addColorStop(0.26, '#4f5a72'); hb.addColorStop(0.46, '#e0e9fa'); hb.addColorStop(0.62, '#6c7890'); hb.addColorStop(0.86, '#20252f'); hb.addColorStop(1, '#07090d');
    ctx.fillStyle = hb; rr(ctx, -38, -154, 76, 44, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 2.2; rr(ctx, -38, -154, 76, 44, 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,235,255,0.4)'; ctx.lineWidth = 1.6; rr(ctx, -34, -150, 68, 36, 9); ctx.stroke();
    ctx.fillStyle = gg; rr(ctx, -22, -146, 44, 5, 2.5); ctx.fill();
    for (var rv = -1; rv <= 1; rv += 2) {
      var rgg = ctx.createRadialGradient(rv * 26 - 1, -131, 0.4, rv * 26, -130, 5);
      rgg.addColorStop(0, '#f4f8ff'); rgg.addColorStop(0.5, '#6d7890'); rgg.addColorStop(1, '#1a1e29');
      ctx.fillStyle = rgg; ctx.beginPath(); ctx.arc(rv * 26, -130, 4, 0, TAU); ctx.fill();
    }

    /* --- 侧置箭匣（右上：木匣 + 金箍 + 露出的发光箭尾） --- */
    ctx.save(); ctx.translate(54, -92); ctx.rotate(0.035);
    var bx = ctx.createLinearGradient(-32, 0, 32, 0);
    bx.addColorStop(0, '#1d1009'); bx.addColorStop(0.32, '#6e4220'); bx.addColorStop(0.52, '#a2652f'); bx.addColorStop(0.8, '#3a1f0e'); bx.addColorStop(1, '#150a05');
    ctx.fillStyle = bx; rr(ctx, -28, -52, 56, 112, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2.4; rr(ctx, -28, -52, 56, 112, 10); ctx.stroke();
    // 三支备用箭尾（朝上露出）
    for (var bq = -1; bq <= 1; bq++) {
      ctx.fillStyle = '#8c99b4'; rr(ctx, bq * 15 - 3.5, -76, 7, 30, 3); ctx.fill();
      ctx.fillStyle = '#eef4ff'; rr(ctx, bq * 15 - 1.5, -76, 2.4, 28, 1.2); ctx.fill();
      ctx.save(); ctx.shadowColor = 'rgba(120,190,255,0.95)'; ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(214,238,255,0.96)'; ctx.beginPath(); ctx.arc(bq * 15, -82, 5.2, 0, TAU); ctx.fill(); ctx.restore();
    }
    // 匣口金沿 + 金带
    ctx.fillStyle = gg; rr(ctx, -30, -54, 60, 9, 4); ctx.fill();
    ctx.fillStyle = gg; rr(ctx, -30, 42, 60, 9, 4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-30, -45, 60, 2); ctx.fillRect(-30, 51, 60, 2);
    // 皮革带 + 金扣
    ctx.fillStyle = 'rgba(34,22,14,0.9)'; rr(ctx, -30, -8, 60, 20, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,150,0.22)'; ctx.lineWidth = 1.4;
    for (var st = 0; st < 9; st++) { ctx.beginPath(); ctx.moveTo(-26 + st * 6.5, -6); ctx.lineTo(-26 + st * 6.5, 10); ctx.stroke(); }
    ctx.fillStyle = gg; rr(ctx, -8, -12, 16, 28, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,214,0.8)'; ctx.beginPath(); ctx.arc(0, 2, 3, 0, TAU); ctx.fill();
    ctx.restore();

    /* --- 弩机（金饰银座 + 蓝光蓄能槽） --- */
    var mk = ctx.createLinearGradient(-46, 0, 46, 0);
    mk.addColorStop(0, '#06070a'); mk.addColorStop(0.2, '#252a36'); mk.addColorStop(0.38, '#7a849b'); mk.addColorStop(0.52, '#3c4252'); mk.addColorStop(0.78, '#1b1f29'); mk.addColorStop(1, '#06070a');
    ctx.fillStyle = mk; rr(ctx, -44, 36, 88, 62, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 2.4; rr(ctx, -44, 36, 88, 62, 13); ctx.stroke();
    ctx.strokeStyle = 'rgba(215,228,255,0.4)'; ctx.lineWidth = 1.6; rr(ctx, -40, 40, 80, 54, 10); ctx.stroke();
    ctx.fillStyle = gg; rr(ctx, -30, 92, 60, 5.5, 2.5); ctx.fill();
    // 蓄能槽（发蓝光，射击时更亮）
    ctx.fillStyle = 'rgba(8,10,16,0.92)'; rr(ctx, -31, 50, 62, 10, 5); ctx.fill();
    ctx.save(); ctx.shadowColor = 'rgba(110,200,255,' + (0.95 * (0.5 + 0.5 * pulse + kick * 0.5)) + ')'; ctx.shadowBlur = 14;
    var eg = ctx.createLinearGradient(-30, 0, 30, 0);
    eg.addColorStop(0, 'rgba(90,160,255,' + (0.55 * pulse + 0.15) + ')'); eg.addColorStop(0.5, 'rgba(190,238,255,' + (0.9 * pulse + 0.08) + ')'); eg.addColorStop(1, 'rgba(90,160,255,' + (0.55 * pulse + 0.15) + ')');
    ctx.fillStyle = eg; rr(ctx, -27, 52.2, 54, 5.6, 2.8); ctx.fill(); ctx.restore();
    // 金菱徽 + 铆钉
    ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(0, 62); ctx.lineTo(8, 73); ctx.lineTo(0, 84); ctx.lineTo(-8, 73); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.9)'; ctx.beginPath(); ctx.arc(0, 73, 2.2, 0, TAU); ctx.fill();
    for (var rv2 = -1; rv2 <= 1; rv2 += 2) {
      var rgg2 = ctx.createRadialGradient(rv2 * 36 - 1, 47, 0.4, rv2 * 36, 48, 4.6);
      rgg2.addColorStop(0, '#f2f7ff'); rgg2.addColorStop(0.5, '#6a7690'); rgg2.addColorStop(1, '#141823');
      ctx.fillStyle = rgg2; ctx.beginPath(); ctx.arc(rv2 * 36, 48, 3.8, 0, TAU); ctx.fill();
    }
    // 扳机（下方露出的弧形）
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 98); ctx.quadraticCurveTo(-2, 118, 12, 124); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 98); ctx.quadraticCurveTo(-2, 118, 12, 124); ctx.stroke();

    ctx.restore();

    /* --- 右手握持木托后段 --- */
    gripHand(ctx, tx + 18 * sc, ty + 168 * sc, rot + 0.06, sc * 1.04, 3);

    var mz = rotLocal(tx, ty, rot, sc, 0, -228);
    return { x: mz.x, y: mz.y, rot: rot };
  }

  /* 雷戟法杖：深木杖身 + 金螺旋 + 戟刃 + 三爪托起的脉动蓝雷晶 */
  function drawStaff(ctx, p, LW, LH) {
    if (p.weapon !== 'staff' && p.pendingWeapon !== 'staff') return null;
    var bobX = Math.sin(p.bob) * 9 * p.bobAmt, bobY = Math.abs(Math.cos(p.bob)) * 7 * p.bobAmt;
    var sw = p.pendingWeapon === 'staff' ? (p.switchT / 0.28) * 230 : (p.switchT > 0 ? Math.sin((1 - p.switchT / 0.28) * Math.PI) * 170 : 0);
    var tx = LW * 0.70 + bobX - p.recoil * 8, ty = LH * 0.93 + bobY + p.recoil * 22 + sw;
    var rot = -0.34 + p.recoil * 0.045;
    var sc = 1.16;
    var t = (window.RB && RB.game ? RB.game.time : 0);
    var pulse = 0.7 + 0.3 * Math.sin(t * 4.2);
    var kick = clamp(p.recoil, 0, 1);
    ctx.save();
    ctx.translate(tx, ty); ctx.rotate(rot); ctx.scale(sc, sc);
    /* 投影 */
    ctx.save(); ctx.translate(24, 130); ctx.scale(0.5, 1); var shg = ctx.createRadialGradient(0, 0, 10, 0, 0, 190);
    shg.addColorStop(0, 'rgba(0,0,0,0.34)'); shg.addColorStop(0.65, 'rgba(0,0,0,0.18)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shg; ctx.beginPath(); ctx.arc(0, 0, 190, 0, TAU); ctx.fill(); ctx.restore();
    var gg = ctx.createLinearGradient(-34, 0, 34, 0);
    gg.addColorStop(0, '#3a280c'); gg.addColorStop(0.26, '#ffe2a0'); gg.addColorStop(0.5, '#b07c30'); gg.addColorStop(0.76, '#f6cb7c'); gg.addColorStop(1, '#33220a');
    var sg = ctx.createLinearGradient(-16, 0, 16, 0);
    sg.addColorStop(0, '#0b0e16'); sg.addColorStop(0.3, '#4f5a72'); sg.addColorStop(0.5, '#e6eefc'); sg.addColorStop(0.68, '#7f8ba3'); sg.addColorStop(1, '#121620');

    /* --- 杖身（深色硬木，由下至上收窄） --- */
    var shaftPath = function () { ctx.beginPath(); ctx.moveTo(-12, 280); ctx.lineTo(12, 280); ctx.lineTo(7.5, -288); ctx.lineTo(-7.5, -288); ctx.closePath(); };
    var wg = ctx.createLinearGradient(-14, 0, 14, 0);
    wg.addColorStop(0, '#140c07'); wg.addColorStop(0.26, '#5c3a20'); wg.addColorStop(0.46, '#8e5c34'); wg.addColorStop(0.62, '#4e3019'); wg.addColorStop(0.86, '#22130a'); wg.addColorStop(1, '#0c0704');
    shaftPath(); ctx.fillStyle = wg; ctx.fill();
    ctx.save(); shaftPath(); ctx.clip();
    // 木纹
    ctx.strokeStyle = 'rgba(16,8,4,0.45)'; ctx.lineWidth = 1.8;
    for (var w = 0; w < 4; w++) { ctx.beginPath(); ctx.moveTo(-9 + w * 6, 280); ctx.quadraticCurveTo(-6 + w * 4.6, 0, -4 + w * 2.8, -288); ctx.stroke(); }
    // 金螺旋（斜向缠绕的金带）
    for (var sp = 0; sp < 13; sp++) {
      var sy = 250 - sp * 44;
      ctx.strokeStyle = 'rgba(20,12,4,0.6)'; ctx.lineWidth = 7.5; ctx.beginPath(); ctx.moveTo(-15, sy + 3); ctx.quadraticCurveTo(0, sy - 16, 15, sy - 37); ctx.stroke();
      var spg = ctx.createLinearGradient(-14, sy, 14, sy - 34);
      spg.addColorStop(0, '#7a5418'); spg.addColorStop(0.35, '#ffe2a0'); spg.addColorStop(0.62, '#c08a34'); spg.addColorStop(1, '#8a5f1e');
      ctx.strokeStyle = spg; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-15, sy); ctx.quadraticCurveTo(0, sy - 19, 15, sy - 40); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,230,0.5)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-12, sy - 2); ctx.quadraticCurveTo(0, sy - 19, 11, sy - 35); ctx.stroke();
    }
    // 右侧冷色轮廓光（雷晶映照）
    ctx.strokeStyle = 'rgba(130,190,255,' + (0.24 + 0.16 * pulse) + ')'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(6, -280); ctx.lineTo(10, 280); ctx.stroke();
    // 握把皮革缠带
    var hl2 = ctx.createLinearGradient(-13, 0, 13, 0);
    hl2.addColorStop(0, '#120c08'); hl2.addColorStop(0.34, '#4c3522'); hl2.addColorStop(0.56, '#312114'); hl2.addColorStop(1, '#0b0705');
    ctx.fillStyle = hl2; ctx.fillRect(-14, 26, 28, 152);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    for (var wr = 0; wr < 9; wr++) { ctx.beginPath(); ctx.moveTo(-14, 36 + wr * 16); ctx.lineTo(14, 28 + wr * 16); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-14, 28 + wr * 16); ctx.lineTo(14, 36 + wr * 16); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,206,150,0.22)'; ctx.lineWidth = 1.4;
    for (var wr2 = 0; wr2 < 9; wr2++) { ctx.beginPath(); ctx.moveTo(-12, 31 + wr2 * 16); ctx.lineTo(12, 24 + wr2 * 16); ctx.stroke(); }
    ctx.restore();
    // 握把上下金环
    for (var fr = 0; fr < 2; fr++) {
      var fy = fr ? 12 : 170;
      ctx.fillStyle = gg; rr(ctx, -14, fy, 28, 13, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.6; rr(ctx, -14, fy, 28, 13, 6); ctx.stroke();
      ctx.fillStyle = 'rgba(255,248,224,0.55)'; rr(ctx, -10, fy + 2, 14, 2.2, 1.1); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-12, 280); ctx.lineTo(-7.5, -288); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 280); ctx.lineTo(7.5, -288); ctx.stroke();

    /* --- 杖首托座（金） --- */
    ctx.beginPath(); ctx.moveTo(-8, -284); ctx.lineTo(-24, -302); ctx.lineTo(-31, -326); ctx.lineTo(31, -326); ctx.lineTo(24, -302); ctx.lineTo(8, -284); ctx.closePath();
    ctx.fillStyle = gg; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,232,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-22, -321); ctx.lineTo(22, -321); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-31, -329, 62, 3.4);

    /* --- 后爪（在雷晶后面） --- */
    ctx.beginPath(); ctx.moveTo(-9, -326); ctx.quadraticCurveTo(-14, -368, 0, -446); ctx.quadraticCurveTo(14, -368, 9, -326); ctx.closePath();
    var bcg = ctx.createLinearGradient(-14, 0, 14, 0);
    bcg.addColorStop(0, '#3a2a12'); bcg.addColorStop(0.45, '#e8b862'); bcg.addColorStop(0.7, '#8f6624'); bcg.addColorStop(1, '#33230c');
    ctx.fillStyle = bcg; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();

    /* --- 戟刃（左侧月牙银刃 + 金背） --- */
    ctx.beginPath();
    ctx.moveTo(-18, -322);
    ctx.quadraticCurveTo(-70, -334, -118, -382);
    ctx.quadraticCurveTo(-104, -344, -104, -300);
    ctx.quadraticCurveTo(-76, -290, -24, -300);
    ctx.closePath();
    var blg = ctx.createLinearGradient(-110, -370, -30, -305);
    blg.addColorStop(0, '#eef4ff'); blg.addColorStop(0.3, '#a9b8d6'); blg.addColorStop(0.55, '#5d6a86'); blg.addColorStop(0.8, '#c8d4ec'); blg.addColorStop(1, '#4a546c');
    ctx.fillStyle = blg; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-106, -374); ctx.quadraticCurveTo(-66, -334, -22, -322); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,40,64,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-96, -340); ctx.quadraticCurveTo(-70, -322, -34, -310); ctx.stroke();
    // 刃面雷纹刻痕
    ctx.save(); ctx.shadowColor = 'rgba(110,180,255,' + (0.7 + 0.3 * pulse) + ')'; ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(170,225,255,' + (0.55 + 0.35 * pulse) + ')'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-88, -340); ctx.lineTo(-76, -332); ctx.lineTo(-80, -322); ctx.lineTo(-66, -314); ctx.lineTo(-60, -304); ctx.stroke();
    ctx.restore();
    // 戟刃金背
    ctx.beginPath(); ctx.moveTo(-18, -324); ctx.lineTo(-40, -326); ctx.lineTo(-36, -300); ctx.lineTo(-22, -298); ctx.closePath();
    ctx.fillStyle = gg; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
    // 右侧小配重刃
    ctx.beginPath(); ctx.moveTo(18, -322); ctx.quadraticCurveTo(44, -330, 62, -360); ctx.quadraticCurveTo(54, -334, 48, -304); ctx.quadraticCurveTo(34, -298, 22, -300); ctx.closePath();
    var rbg = ctx.createLinearGradient(20, -350, 50, -300);
    rbg.addColorStop(0, '#ffe2a0'); rbg.addColorStop(0.5, '#b07c30'); rbg.addColorStop(1, '#4a3210');
    ctx.fillStyle = rbg; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 2; ctx.stroke();

    /* --- 雷晶：菱形发光蓝水晶 + 光晕 + 电弧 --- */
    var crX = 0, crY = -380;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var halo = 0.5 + 0.28 * pulse + kick * 0.5;
    var hg2 = ctx.createRadialGradient(crX, crY, 4, crX, crY, 96 + kick * 30);
    hg2.addColorStop(0, 'rgba(190,232,255,' + (0.62 * halo) + ')'); hg2.addColorStop(0.35, 'rgba(90,150,255,' + (0.36 * halo) + ')'); hg2.addColorStop(1, 'rgba(40,70,255,0)');
    ctx.fillStyle = hg2; ctx.beginPath(); ctx.arc(crX, crY, 96 + kick * 30, 0, TAU); ctx.fill();
    ctx.restore();
    var dia = function (sx, sy) { ctx.beginPath(); ctx.moveTo(crX, crY - 50 * sy); ctx.lineTo(crX + 31 * sx, crY - 8 * sy); ctx.lineTo(crX + 22 * sx, crY + 18 * sy); ctx.lineTo(crX, crY + 42 * sy); ctx.lineTo(crX - 22 * sx, crY + 18 * sy); ctx.lineTo(crX - 31 * sx, crY - 8 * sy); ctx.closePath(); };
    ctx.save();
    ctx.shadowColor = 'rgba(90,170,255,' + (0.95 * (0.55 + 0.45 * pulse + kick * 0.4)) + ')'; ctx.shadowBlur = 28;
    var cg = ctx.createRadialGradient(crX - 8, crY - 16, 2, crX, crY, 52);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.22, '#d6ecff'); cg.addColorStop(0.5, '#7db6ff'); cg.addColorStop(0.8, '#3a66e0'); cg.addColorStop(1, '#16267a');
    dia(1, 1); ctx.fillStyle = cg; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(220,240,255,0.85)'; ctx.lineWidth = 2; dia(1, 1); ctx.stroke();
    // 切面棱线
    ctx.save(); dia(1, 1); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(crX, crY - 50); ctx.lineTo(crX - 8, crY - 6); ctx.lineTo(crX, crY + 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(crX - 8, crY - 6); ctx.lineTo(crX + 31, crY - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(crX - 8, crY - 6); ctx.lineTo(crX - 31, crY - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(crX - 8, crY - 6); ctx.lineTo(crX + 22, crY + 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(crX - 8, crY - 6); ctx.lineTo(crX - 22, crY + 18); ctx.stroke();
    ctx.fillStyle = 'rgba(20,40,140,0.35)'; ctx.beginPath(); ctx.moveTo(crX - 8, crY - 6); ctx.lineTo(crX + 22, crY + 18); ctx.lineTo(crX, crY + 42); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 高光条
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(crX - 15, crY - 26); ctx.lineTo(crX - 5, crY - 38); ctx.lineTo(crX - 9, crY - 14); ctx.lineTo(crX - 19, crY - 6); ctx.closePath(); ctx.fill();
    // 电弧（锯齿折线）
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var arcA = 0.38 + 0.3 * pulse + kick * 0.55;
    ctx.strokeStyle = 'rgba(190,232,255,' + arcA + ')'; ctx.shadowColor = 'rgba(110,180,255,1)'; ctx.shadowBlur = 12; ctx.lineWidth = 2.2; ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
    for (var ar = 0; ar < 3; ar++) {
      var aa = t * 1.9 + ar * 2.1, r0 = 40, r1 = 66 + 16 * Math.sin(t * 7 + ar);
      ctx.beginPath();
      for (var aq = 0; aq <= 4; aq++) {
        var ar2 = r0 + (r1 - r0) * aq / 4, an = aa + (aq % 2 ? 0.22 : -0.16) * (ar % 2 ? 1 : -1);
        var ax = crX + Math.cos(an) * ar2, ay = crY + Math.sin(an) * ar2 * 0.9;
        if (aq === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
      }
      ctx.stroke();
    }
    ctx.restore();
    // 环绕光点
    for (var dp = 0; dp < 5; dp++) {
      var da = t * 1.4 + dp * 1.26, dr = 50 + 12 * Math.sin(t * 2.6 + dp * 1.7);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(200,236,255,' + (0.55 + 0.35 * Math.sin(t * 5 + dp)) + ')';
      ctx.shadowColor = 'rgba(110,180,255,0.95)'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(crX + Math.cos(da) * dr, crY + Math.sin(da) * dr * 1.15, 3.2, 0, TAU); ctx.fill(); ctx.restore();
    }

    /* --- 前爪（左右各一，金钢渐变，环抱雷晶） --- */
    for (var cw = -1; cw <= 1; cw += 2) {
      ctx.beginPath();
      ctx.moveTo(cw * 26, -320);
      ctx.quadraticCurveTo(cw * 50, -356, cw * 34, -398);
      ctx.quadraticCurveTo(cw * 28, -424, cw * 10, -438);
      ctx.quadraticCurveTo(cw * 30, -410, cw * 22, -384);
      ctx.quadraticCurveTo(cw * 30, -350, cw * 14, -322);
      ctx.closePath();
      var cwg = ctx.createLinearGradient(cw * 46, -420, cw * 12, -318);
      cwg.addColorStop(0, '#fff0c8'); cwg.addColorStop(0.3, '#f0bf66'); cwg.addColorStop(0.62, '#96682a'); cwg.addColorStop(1, '#3e2a0e');
      ctx.fillStyle = cwg; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.68)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,236,0.65)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cw * 42, -360); ctx.quadraticCurveTo(cw * 36, -396, cw * 16, -428); ctx.stroke();
      // 爪尖冷光
      ctx.save(); ctx.shadowColor = 'rgba(120,190,255,0.95)'; ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(214,238,255,' + (0.75 + 0.25 * pulse) + ')'; ctx.beginPath(); ctx.arc(cw * 10.5, -437, 4.2, 0, TAU); ctx.fill(); ctx.restore();
    }

    ctx.restore();

    /* --- 右手握杖（杖身中段，手指绕住杖身） --- */
    var hgS = rotLocal(tx, ty, rot, sc, 0, -72);
    gripHand(ctx, hgS.x, hgS.y, rot + 0.05, sc * 0.94, 3);

    var mz = rotLocal(tx, ty, rot, sc, crX, crY);
    return { x: mz.x, y: mz.y, rot: rot };
  }

  /* 龙息榴弹铳：粗短炮管 + 金箍 + 外扩炮口（内蕴橙红余烬）+ 龙角 + 木托 + 金纹机匣 */
  function drawMortar(ctx, p, LW, LH) {
    if (p.weapon !== 'mortar' && p.pendingWeapon !== 'mortar') return null;
    var bobX = Math.sin(p.bob) * 12 * p.bobAmt, bobY = Math.abs(Math.cos(p.bob)) * 9 * p.bobAmt;
    var sw = p.pendingWeapon === 'mortar' ? (p.switchT / 0.28) * 230 : (p.switchT > 0 ? Math.sin((1 - p.switchT / 0.28) * Math.PI) * 170 : 0);
    var tx = LW * 0.555 + bobX - p.recoil * 6, ty = LH * 0.715 + bobY + p.recoil * 34 + sw;
    var rot = -0.13 + p.recoil * 0.075;
    var sc = 1.2;
    var t = (window.RB && RB.game ? RB.game.time : 0);
    var pulse = 0.68 + 0.32 * Math.sin(t * 4.6);
    var kick = clamp(p.recoil, 0, 1);
    var loaded = (p.grenades || 0) > 0;
    var ember = loaded ? (0.58 + 0.42 * pulse) : 0.14;
    ctx.save();
    ctx.translate(tx, ty); ctx.rotate(rot); ctx.scale(sc, sc);
    /* 投影 */
    ctx.save(); ctx.translate(18, 120); ctx.scale(0.52, 1); var shg = ctx.createRadialGradient(0, 0, 10, 0, 0, 180);
    shg.addColorStop(0, 'rgba(0,0,0,0.38)'); shg.addColorStop(0.65, 'rgba(0,0,0,0.2)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shg; ctx.beginPath(); ctx.arc(0, 0, 180, 0, TAU); ctx.fill(); ctx.restore();

    var gg = ctx.createLinearGradient(-40, 0, 40, 0);
    gg.addColorStop(0, '#3a280c'); gg.addColorStop(0.24, '#ffe2a0'); gg.addColorStop(0.5, '#b07c30'); gg.addColorStop(0.78, '#f6cb7c'); gg.addColorStop(1, '#33220a');
    var wood = ctx.createLinearGradient(-58, 0, 62, 0);
    wood.addColorStop(0, '#170c06'); wood.addColorStop(0.22, '#5e3618'); wood.addColorStop(0.44, '#9a5e2c'); wood.addColorStop(0.62, '#6a3d1c'); wood.addColorStop(0.86, '#2b160a'); wood.addColorStop(1, '#100703');

    /* --- 木托（向右下延伸出画面） --- */
    ctx.beginPath(); ctx.moveTo(-36, 30); ctx.lineTo(36, 30); ctx.quadraticCurveTo(62, 110, 74, 210); ctx.lineTo(86, 350); ctx.lineTo(-36, 350); ctx.quadraticCurveTo(-50, 200, -44, 96); ctx.closePath();
    ctx.fillStyle = wood; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(18,8,3,0.42)'; ctx.lineWidth = 2.2;
    for (var w = 0; w < 6; w++) { ctx.beginPath(); ctx.moveTo(-36 + w * 23, 350); ctx.quadraticCurveTo(-28 + w * 21, 180, -22 + w * 12, 32); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,190,120,0.2)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(56, 344); ctx.quadraticCurveTo(40, 190, 24, 36); ctx.stroke();
    var sd = ctx.createLinearGradient(0, 150, 0, 350); sd.addColorStop(0, 'rgba(0,0,0,0)'); sd.addColorStop(1, 'rgba(0,0,0,0.52)');
    ctx.fillStyle = sd; ctx.fillRect(-60, 150, 160, 200);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 2.6; ctx.stroke();
    // 托底金饰片
    ctx.fillStyle = gg; rr(ctx, -34, 76, 70, 10, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.6; rr(ctx, -34, 76, 70, 10, 5); ctx.stroke();

    /* --- 炮管（粗短，从机匣探出） --- */
    ctx.beginPath(); ctx.moveTo(-31, -70); ctx.lineTo(31, -70); ctx.lineTo(35, 10); ctx.lineTo(36, 70); ctx.lineTo(-36, 70); ctx.lineTo(-35, 10); ctx.closePath();
    var ig = ctx.createLinearGradient(-38, 0, 38, 0);
    ig.addColorStop(0, '#07090d'); ig.addColorStop(0.16, '#2b313e'); ig.addColorStop(0.36, '#78849d'); ig.addColorStop(0.5, '#b3bfd8'); ig.addColorStop(0.6, '#5d6880'); ig.addColorStop(0.84, '#1f232d'); ig.addColorStop(1, '#06070a');
    ctx.fillStyle = ig; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillRect(-14, -74, 6, 150);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(-23, -74, 3, 150);
    ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(1, -74, 5, 150);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(19, -74, 4, 150);
    // 炮口方向映下的橙红热光
    var hg = ctx.createLinearGradient(0, -70, 0, 20);
    hg.addColorStop(0, 'rgba(255,120,40,' + (0.42 * ember + 0.22 * kick) + ')'); hg.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = hg; ctx.fillRect(-38, -74, 76, 96);
    // 下段暗部
    var bd = ctx.createLinearGradient(0, 10, 0, 70); bd.addColorStop(0, 'rgba(0,0,0,0)'); bd.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = bd; ctx.fillRect(-38, 10, 76, 62);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.78)'; ctx.lineWidth = 2.4; ctx.stroke();

    /* --- 金箍 x3 --- */
    for (var bi2 = 0; bi2 < 3; bi2++) {
      var by2 = bi2 === 0 ? 26 : (bi2 === 1 ? -18 : -52);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
      ctx.fillStyle = gg; rr(ctx, -39, by2, 78, 12, 5); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.8; rr(ctx, -39, by2, 78, 12, 5); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,232,0.64)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-33, by2 + 3.2); ctx.lineTo(33, by2 + 3.2); ctx.stroke();
      ctx.fillStyle = 'rgba(42,24,6,0.5)'; ctx.fillRect(-37, by2 + 9.4, 74, 1.6);
    }

    /* --- 木护木（炮管两侧露出的木质侧板） --- */
    for (var ws = -1; ws <= 1; ws += 2) {
      ctx.save(); ctx.scale(ws, 1);
      ctx.beginPath(); ctx.moveTo(26, -36); ctx.quadraticCurveTo(50, -30, 48, -4); ctx.quadraticCurveTo(52, 22, 40, 34); ctx.lineTo(28, 30); ctx.closePath();
      var pg = ctx.createLinearGradient(28, 0, 52, 0);
      pg.addColorStop(0, '#24120a'); pg.addColorStop(0.5, '#8e5528'); pg.addColorStop(0.78, '#c07c3e'); pg.addColorStop(1, '#4a2710');
      ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,196,130,0.28)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(40, -28); ctx.quadraticCurveTo(46, 0, 40, 28); ctx.stroke();
      ctx.restore();
    }

    /* --- 外扩炮口（上端喇叭口 + 金环 + 内壁余烬与球弹） --- */
    ctx.beginPath(); ctx.moveTo(-35, -58); ctx.lineTo(35, -58); ctx.lineTo(52, -92); ctx.lineTo(-52, -92); ctx.closePath();
    var mg = ctx.createLinearGradient(-52, 0, 52, 0);
    mg.addColorStop(0, '#080a10'); mg.addColorStop(0.14, '#3a4152'); mg.addColorStop(0.34, '#8b97b2'); mg.addColorStop(0.5, '#c3cee6'); mg.addColorStop(0.66, '#707c96'); mg.addColorStop(0.86, '#272c38'); mg.addColorStop(1, '#06070a');
    ctx.fillStyle = mg; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-42, -88); ctx.lineTo(42, -88); ctx.stroke();
    // 炮口金沿
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 3;
    ctx.fillStyle = gg; rr(ctx, -55, -100, 110, 13, 6); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.66)'; ctx.lineWidth = 2; rr(ctx, -55, -100, 110, 13, 6); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,232,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-47, -96.4); ctx.lineTo(47, -96.4); ctx.stroke();
    ctx.fillStyle = 'rgba(42,24,6,0.55)'; ctx.fillRect(-52, -90, 104, 1.8);
    // 炮口内孔（透视椭圆）：暗红内壁 + 余烬环
    ctx.save(); ctx.shadowColor = 'rgba(255,110,40,' + (0.9 * ember) + ')'; ctx.shadowBlur = 18 + 14 * ember;
    var bore = ctx.createRadialGradient(0, -106, 2, 0, -106, 36);
    bore.addColorStop(0, 'rgba(255,206,120,' + (0.55 + 0.45 * ember) + ')'); bore.addColorStop(0.4, 'rgba(255,110,36,' + (0.5 + 0.4 * ember) + ')'); bore.addColorStop(0.78, 'rgba(70,20,8,0.95)'); bore.addColorStop(1, 'rgba(8,4,3,0.98)');
    ctx.fillStyle = bore; ctx.beginPath(); ctx.ellipse(0, -106, 43, 11, 0, 0, TAU); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -106, 43, 11, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,180,100,' + (0.3 + 0.4 * ember) + ')'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(0, -106, 34, 7.4, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    // 内孔中露出的龙息弹头
    if (loaded) {
      ctx.save(); ctx.shadowColor = 'rgba(255,130,50,0.95)'; ctx.shadowBlur = 14;
      var pg2 = ctx.createRadialGradient(-4, -111, 1, 0, -108, 15);
      pg2.addColorStop(0, '#fff0c8'); pg2.addColorStop(0.35, '#ffb050'); pg2.addColorStop(0.75, '#d04a14'); pg2.addColorStop(1, '#5a1606');
      ctx.fillStyle = pg2; ctx.beginPath(); ctx.ellipse(0, -108, 14, 7, 0, 0, TAU); ctx.fill(); ctx.restore();
    }

    /* --- 龙角（炮口两侧外卷的金角） --- */
    for (var hs = -1; hs <= 1; hs += 2) {
      ctx.save(); ctx.scale(hs, 1);
      ctx.beginPath(); ctx.moveTo(42, -84); ctx.quadraticCurveTo(76, -92, 82, -128); ctx.quadraticCurveTo(70, -102, 48, -96); ctx.closePath();
      var hg2 = ctx.createLinearGradient(42, -90, 82, -128);
      hg2.addColorStop(0, '#fff0c8'); hg2.addColorStop(0.4, '#f0bf66'); hg2.addColorStop(0.8, '#96682a'); hg2.addColorStop(1, '#3e2a0e');
      ctx.fillStyle = hg2; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.68)'; ctx.lineWidth = 2.2; ctx.stroke();
      // 角根的分叉小刺
      ctx.beginPath(); ctx.moveTo(46, -90); ctx.quadraticCurveTo(70, -84, 72, -60); ctx.quadraticCurveTo(62, -80, 44, -84); ctx.closePath();
      ctx.fillStyle = hg2; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    // 龙眼火晶（炮口金沿两侧）
    for (var es = -1; es <= 1; es += 2) {
      ctx.save(); ctx.shadowColor = 'rgba(255,120,40,' + (0.95 * ember) + ')'; ctx.shadowBlur = 14;
      var eg2 = ctx.createRadialGradient(es * 32 - 2, -104, 1, es * 32, -102, 8);
      eg2.addColorStop(0, '#fff2cc'); eg2.addColorStop(0.4, '#ffb24e'); eg2.addColorStop(0.82, '#d24c14'); eg2.addColorStop(1, '#5a1606');
      ctx.fillStyle = eg2; ctx.beginPath(); ctx.arc(es * 32, -102, 7, 0, TAU); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(es * 32, -102, 7, 0, TAU); ctx.stroke();
    }

    /* --- 机匣 / 后膛块（金纹 + 龙息徽记） --- */
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
    ctx.fillStyle = ig; rr(ctx, -52, 48, 104, 66, 15); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 2.6; rr(ctx, -52, 48, 104, 66, 15); ctx.stroke();
    ctx.strokeStyle = 'rgba(222,234,255,0.42)'; ctx.lineWidth = 1.8; rr(ctx, -47, 53, 94, 56, 11); ctx.stroke();
    // 金饰线
    ctx.fillStyle = gg; rr(ctx, -40, 58, 80, 6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-40, 64, 80, 1.8);
    // 龙息徽记：金菱形 + 橙红火晶 + 两侧龙翼纹
    ctx.beginPath(); ctx.moveTo(0, 68); ctx.lineTo(17, 86); ctx.lineTo(0, 108); ctx.lineTo(-17, 86); ctx.closePath();
    ctx.fillStyle = gg; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.save(); ctx.shadowColor = 'rgba(255,120,40,' + (0.95 * ember) + ')'; ctx.shadowBlur = 12;
    var dg = ctx.createRadialGradient(-2, 82, 1, 0, 86, 11);
    dg.addColorStop(0, '#fff4d2'); dg.addColorStop(0.4, '#ffb452'); dg.addColorStop(0.82, '#d24c14'); dg.addColorStop(1, '#5a1606');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(0, 75); ctx.lineTo(8, 86); ctx.lineTo(0, 98); ctx.lineTo(-8, 86); ctx.closePath(); ctx.fill(); ctx.restore();
    for (var ws2 = -1; ws2 <= 1; ws2 += 2) {
      ctx.strokeStyle = 'rgba(190,204,232,0.62)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ws2 * 26, 80); ctx.quadraticCurveTo(ws2 * 38, 86, ws2 * 40, 100); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ws2 * 26, 92); ctx.quadraticCurveTo(ws2 * 33, 95, ws2 * 33, 105); ctx.stroke();
    }
    // 铆钉
    for (var rv = -1; rv <= 1; rv += 2) {
      var rgg = ctx.createRadialGradient(rv * 34 - 1, 108, 0.4, rv * 34, 109, 5);
      rgg.addColorStop(0, '#f2f7ff'); rgg.addColorStop(0.5, '#6a7690'); rgg.addColorStop(1, '#141823');
      ctx.fillStyle = rgg; ctx.beginPath(); ctx.arc(rv * 34, 109, 4.2, 0, TAU); ctx.fill();
    }
    // 扳机护圈 + 扳机
    ctx.strokeStyle = '#b89452'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, 114); ctx.quadraticCurveTo(-12, 140, 10, 146); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-4, 114); ctx.quadraticCurveTo(-12, 140, 10, 146); ctx.stroke();
    // 待机时炮口微微溢出火星（开火时更亮）
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var mk = 0; mk < 4; mk++) {
      var ma = t * (1.1 + mk * 0.23) + mk * 1.7, mr = 16 + 16 * ((t * 0.6 + mk * 0.37) % 1);
      ctx.fillStyle = 'rgba(255,' + (150 + mk * 14) + ',80,' + (0.5 * ember * (1 - ((t * 0.6 + mk * 0.37) % 1))) + ')';
      ctx.beginPath(); ctx.arc(Math.cos(ma * 1.3) * mr * 1.5, -110 - mr * 0.4, 2.4, 0, TAU); ctx.fill();
    }
    ctx.restore();

    ctx.restore();

    /* --- 右手握持握把（机匣下方） --- */
    var hw = rotLocal(tx, ty, rot, sc, 6, 148);
    gripHand(ctx, hw.x, hw.y, rot + 0.08, sc * 1.06, 3);

    var mz = rotLocal(tx, ty, rot, sc, 0, -104);
    return { x: mz.x, y: mz.y, rot: rot };
  }

  /* 枪口焰（按武器调色板着色：手枪/霰弹暖橙、连弩冷银蓝、法杖雷弧、榴弹铳龙息） */
  function muzzleFlash(ctx, m, amt, big, seed, pal, wk) {
    if (!m || amt < 0.04) return;
    pal = pal || FLASH_PAL.warm;
    ctx.save();
    ctx.translate(m.x, m.y); ctx.rotate(m.rot);
    ctx.globalCompositeOperation = 'lighter';
    var s = (big ? 1.55 : 1.0) * (0.75 + 0.25 * amt);
    if (wk === 'mortar') s *= 1.2; else if (wk === 'staff') s *= 0.96; else if (wk === 'repeater') s *= 0.78;
    var R = 170 * s;
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, rgba(pal.core, 0.95 * amt));
    g.addColorStop(0.2, rgba(pal.mid, 0.8 * amt));
    g.addColorStop(0.5, rgba(pal.outer, 0.36 * amt));
    g.addColorStop(1, rgba(pal.edge, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    // 星芒
    var n = big ? 7 : 5;
    ctx.fillStyle = rgba(pal.star, 0.85 * amt);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * TAU + seed * 1.7, len = (i % 2 ? 0.55 : 1) * (big ? 124 : 88) * s * (0.7 + 0.3 * amt);
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, -7 * s); ctx.quadraticCurveTo(len * 0.5, -4 * s, len, 0); ctx.quadraticCurveTo(len * 0.5, 4 * s, 0, 7 * s); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 雷弧（法杖）：多道锯齿状蓝白电弧向外迸射
    if (pal.arc) {
      ctx.strokeStyle = rgba(pal.core, 0.9 * amt); ctx.lineWidth = 2.4 * Math.max(0.85, s);
      ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
      ctx.shadowColor = rgba(pal.mid, 0.95); ctx.shadowBlur = 14;
      var arcs = big ? 5 : 4;
      for (var q = 0; q < arcs; q++) {
        var ba = (q / arcs) * TAU + seed * 0.9 + 0.3;
        var bl = (118 + 72 * ((q * 37 + seed * 13) % 5) / 5) * s * (0.7 + 0.3 * amt);
        ctx.beginPath(); ctx.moveTo(Math.cos(ba) * 8, Math.sin(ba) * 8);
        for (var st2 = 1; st2 <= 4; st2++) {
          var rr3 = bl * st2 / 4, ja = (st2 % 2 ? 0.22 : -0.2) * ((q + st2) % 2 ? 1 : -1);
          ctx.lineTo(Math.cos(ba + ja) * rr3, Math.sin(ba + ja) * rr3);
        }
        ctx.stroke();
      }
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    }
    // 核心白热
    ctx.fillStyle = rgba(pal.hot, 0.9 * amt);
    ctx.beginPath(); ctx.ellipse(0, 0, 20 * s, 11 * s, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* =============================== 小地图 =============================== */
  function drawMap(ctx, lvl, p, x, y, cs, alpha, showAll, t, game) {
    var cells = lvl.cells, rows = lvl.h;
    ctx.save();
    ctx.translate(x, y);
    var W = 24 * cs, H = rows * cs;
    rr(ctx, -8, -8, W + 16, H + 16, 12); ctx.clip();
    ctx.fillStyle = 'rgba(8,10,16,' + (0.55 * alpha) + ')'; ctx.fillRect(-10, -10, W + 20, H + 20);
    var px = p.x, py = p.y;
    for (var cy = 0; cy < rows; cy++) for (var cx = 0; cx < 24; cx++) {
      var c = cells[cy * 24 + cx];
      var dx = cx + 0.5 - px, dy = cy + 0.5 - py, d = Math.sqrt(dx * dx + dy * dy);
      var vis = showAll ? 1 : clamp(1.25 - d / 9, 0.05, 1);
      if (c === 0) { ctx.fillStyle = 'rgba(30,36,52,' + (0.42 * vis * alpha) + ')'; ctx.fillRect(cx * cs, cy * cs, cs, cs); continue; }
      var col;
      if (c === 5) col = 'rgba(214,150,84,';
      else if (c === 6) col = 'rgba(240,196,90,';
      else if (c === 7) { var pl = 0.65 + 0.35 * Math.sin(t * 4.5); col = 'rgba(110,210,255,'; vis *= pl; }
      else if (c === 4) col = 'rgba(170,185,215,';
      else col = 'rgba(120,136,170,';
      ctx.fillStyle = col + (0.78 * vis * alpha) + ')';
      ctx.fillRect(cx * cs + 0.6, cy * cs + 0.6, cs - 1.2, cs - 1.2);
    }
    // 火把
    for (var ti = 0; ti < lvl.torches.length; ti++) {
      var tt = lvl.torches[ti];
      ctx.fillStyle = 'rgba(255,170,70,' + (0.85 * alpha) + ')';
      ctx.beginPath(); ctx.arc(tt.x * cs, tt.y * cs, cs * 0.16, 0, TAU); ctx.fill();
    }
    // 敌人
    for (var ei = 0; ei < lvl.enemies.length; ei++) {
      var e = lvl.enemies[ei];
      if (e.dead || !e.alerted || e === undefined) continue;
      var ex = e.x * cs, ey = e.y * cs;
      var pul = 0.6 + 0.4 * Math.sin(t * 6 + ei);
      ctx.fillStyle = e.def.boss ? 'rgba(255,90,60,' + alpha + ')' : 'rgba(255,86,86,' + (0.9 * alpha) + ')';
      ctx.shadowColor = 'rgba(255,60,40,0.9)'; ctx.shadowBlur = 8 * pul;
      ctx.beginPath(); ctx.arc(ex, ey, cs * (e.def.boss ? 0.42 : 0.28), 0, TAU); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    }
    if (showAll) {
      // 拾取物
      for (var pi = 0; pi < lvl.pickups.length; pi++) {
        var it = lvl.pickups[pi]; if (!it.alive) continue;
        ctx.fillStyle = it.kind === 'health' ? 'rgba(255,110,110,0.95)' : it.kind === 'key' ? 'rgba(255,215,110,0.95)' : it.kind === 'shotgun' ? 'rgba(150,200,255,0.95)' : it.kind === 'repeater' ? 'rgba(220,236,255,0.97)' : it.kind === 'staff' ? 'rgba(110,150,255,0.97)' : it.kind === 'mortar' ? 'rgba(255,150,70,0.97)' : it.kind === 'ammo' ? 'rgba(190,200,150,0.9)' : 'rgba(230,220,180,0.9)';
        ctx.beginPath(); ctx.arc(it.x * cs, it.y * cs, cs * 0.2, 0, TAU); ctx.fill();
      }
    }
    // 玩家箭头
    ctx.save();
    ctx.translate(px * cs, py * cs); ctx.rotate(p.yaw + Math.PI / 2);
    ctx.shadowColor = 'rgba(120,220,255,0.95)'; ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(235,248,255,' + alpha + ')';
    ctx.beginPath(); ctx.moveTo(0, -cs * 0.62); ctx.lineTo(cs * 0.42, cs * 0.5); ctx.lineTo(0, cs * 0.24); ctx.lineTo(-cs * 0.42, cs * 0.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  /* =============================== HUD 总入口 =============================== */
  function draw(ctx, W, H, game, view) {
    view = view || {};
    var k = H / 720;
    var LW = W / k, LH = 720;
    var p = game.player, t = game.time;
    ctx.save();
    ctx.scale(k, k);

    /* ---------- 1. 第一人称武器 ---------- */
    var muzzle = null;
    var wk = (p.pendingWeapon && p.switchT < 0.14) ? p.pendingWeapon : p.weapon;
    if (wk === 'shotgun') muzzle = drawShotgun(ctx, p, LW, LH);
    else if (wk === 'repeater') muzzle = drawRepeater(ctx, p, LW, LH);
    else if (wk === 'staff') muzzle = drawStaff(ctx, p, LW, LH);
    else if (wk === 'mortar') muzzle = drawMortar(ctx, p, LW, LH);
    else muzzle = drawPistol(ctx, p, LW, LH);
    var wcol = WCOL[wk] || WCOL.pistol;
    if (muzzle && p.flash > 0.04 && (p.pendingWeapon === null)) muzzleFlash(ctx, muzzle, p.flash, wk === 'shotgun' || wk === 'mortar' || wk === 'staff', Math.floor(game.time * 47) % 7, flashPalFor(wk), wk);

    /* ---------- 2. 屏幕边缘光影（枪口暖光 + 常驻暗角） ---------- */
    if (p.flash > 0.03) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var fg = ctx.createRadialGradient(LW * 0.55, LH * 1.02, 40, LW * 0.55, LH * 1.02, LH * 0.95);
      fg.addColorStop(0, 'rgba(' + wcol.edge.join(',') + ',' + (0.34 * p.flash) + ')'); fg.addColorStop(0.5, 'rgba(' + wcol.edge2.join(',') + ',' + (0.12 * p.flash) + ')'); fg.addColorStop(1, 'rgba(' + wcol.edge2.join(',') + ',0)');
      ctx.fillStyle = fg; ctx.fillRect(0, 0, LW, LH);
      ctx.restore();
    }
    // 常驻暗角
    var vg = ctx.createRadialGradient(LW / 2, LH / 2, LH * 0.42, LW / 2, LH / 2, LH * 1.02);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.7, 'rgba(4,4,10,0.26)'); vg.addColorStop(1, 'rgba(2,2,6,0.62)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, LW, LH);

    /* ---------- 3. 受伤 / 低血量 / 治疗 反馈 ---------- */
    var hurt = p.hurtFlash, low = p.hp / p.maxHp;
    var lowPulse = low < 0.35 ? (0.35 - low) / 0.35 * (0.55 + 0.45 * Math.sin(t * 5.2)) : 0;
    var redA = Math.min(0.75, hurt * 0.55 + lowPulse * 0.5);
    if (redA > 0.01) {
      var rg = ctx.createRadialGradient(LW / 2, LH / 2, LH * 0.28, LW / 2, LH / 2, LH * 0.95);
      rg.addColorStop(0, 'rgba(160,10,10,0)'); rg.addColorStop(0.62, 'rgba(170,14,14,' + (redA * 0.5) + ')'); rg.addColorStop(1, 'rgba(120,0,0,' + redA + ')');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, LW, LH);
    }
    // 受击方向弧
    if (hurt > 0.03) {
      ctx.save(); ctx.translate(LW / 2, LH / 2); ctx.rotate(p.hurtDir + Math.PI / 2);
      var ag = ctx.createRadialGradient(0, 0, 150, 0, 0, 250);
      ag.addColorStop(0, 'rgba(255,50,40,0)'); ag.addColorStop(0.55, 'rgba(255,60,40,' + (0.75 * Math.min(1, hurt)) + ')'); ag.addColorStop(1, 'rgba(255,40,20,0)');
      ctx.fillStyle = ag; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 260, -Math.PI / 2 - 0.34, -Math.PI / 2 + 0.34); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 治疗绿光
    if (p.healFlash > 0.02) {
      var hg2 = ctx.createRadialGradient(LW / 2, LH / 2, LH * 0.36, LW / 2, LH / 2, LH);
      hg2.addColorStop(0, 'rgba(60,220,140,0)'); hg2.addColorStop(1, 'rgba(60,220,140,' + (0.32 * p.healFlash) + ')');
      ctx.fillStyle = hg2; ctx.fillRect(0, 0, LW, LH);
    }

    /* ---------- 4. 准星 ---------- */
    var cx = LW / 2, cy = LH / 2;
    var gap = 7 + p.recoil * 9 + p.bobAmt * 2.2, len = 9;
    var hitRecent = game.hitT !== undefined && (t - game.hitT) < 0.14;
    ctx.save();
    ctx.lineCap = 'round';
    if (hitRecent) { ctx.strokeStyle = 'rgba(255,110,90,0.95)'; ctx.shadowColor = 'rgba(255,80,60,0.9)'; ctx.shadowBlur = 8; }
    else { ctx.strokeStyle = 'rgba(235,244,255,0.9)'; ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 4; }
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - gap - len, cy); ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + len, cy);
    ctx.moveTo(cx, cy - gap - len); ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + len);
    ctx.stroke();
    ctx.shadowBlur = 6; ctx.fillStyle = hitRecent ? 'rgba(255,150,130,0.95)' : 'rgba(235,244,255,0.9)';
    ctx.beginPath(); ctx.arc(cx, cy, 1.7, 0, TAU); ctx.fill();
    if (hitRecent) {
      var ha = 1 - (t - game.hitT) / 0.14;
      ctx.strokeStyle = 'rgba(255,230,210,' + ha + ')'; ctx.lineWidth = 2.6; ctx.shadowColor = 'rgba(255,90,60,0.9)'; ctx.shadowBlur = 10;
      var a0 = gap + 3, a1 = gap + 13 + (1 - ha) * 5;
      ctx.beginPath();
      for (var q = 0; q < 4; q++) { var sgnX = q < 2 ? -1 : 1, sgnY = q % 2 ? -1 : 1; ctx.moveTo(cx + sgnX * a0, cy + sgnY * a0); ctx.lineTo(cx + sgnX * a1, cy + sgnY * a1); }
      ctx.stroke();
    }
    ctx.restore();

    /* ---------- 5. 顶部：关卡 / 计时 / 击杀 ---------- */
    var mins = Math.floor(game.run.time / 60), secs = Math.floor(game.run.time % 60);
    var timeStr = (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
    var pw = 430, ph = 46, pxx = cx - pw / 2, pyy = 16;
    glass(ctx, pxx, pyy, pw, ph, 23, '120,170,255');
    text(ctx, game.lvl.name, pxx + 24, pyy + 30, 17, '#f2f5ff', 700, 'left');
    // 分隔点
    ctx.fillStyle = 'rgba(160,180,220,0.5)'; ctx.beginPath(); ctx.arc(pxx + 160, pyy + 24, 2.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(pxx + 300, pyy + 24, 2.2, 0, TAU); ctx.fill();
    text(ctx, timeStr, pxx + 176, pyy + 30, 17, '#bcd0ff', 600, 'left');
    text(ctx, '击杀 ' + game.run.levelKills + '/' + game.totalEnemies, pxx + 316, pyy + 30, 16, '#ffcf9a', 600, 'left');
    // 主面板的顶部暖色点光
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var tg3 = ctx.createRadialGradient(pxx + pw / 2, pyy, 4, pxx + pw / 2, pyy, pw * 0.55);
    tg3.addColorStop(0, 'rgba(110,160,255,0.20)'); tg3.addColorStop(1, 'rgba(110,160,255,0)');
    ctx.fillStyle = tg3; ctx.fillRect(pxx, pyy - 10, pw, 30);
    ctx.restore();

    /* Boss 血条 */
    var boss = null;
    for (var bi = 0; bi < game.lvl.enemies.length; bi++) { var be = game.lvl.enemies[bi]; if (be.def.boss && !be.dead && be.alerted) { boss = be; break; } }
    var bossVisible = boss && game.levelIdx === RB.Levels.length - 1;
    if (bossVisible) {
      var bw = 520, bh = 20, bx = cx - bw / 2, by = pyy + ph + 30;
      glass(ctx, bx - 14, by - 24, bw + 28, bh + 44, 14, '255,90,60', { alpha: 0.62 });
      text(ctx, '深渊领主', bx, by - 5, 15, '#ffb9a0', 700, 'left');
      text(ctx, Math.ceil(boss.hp) + ' / ' + boss.maxHp, bx + bw, by - 5, 13, 'rgba(255,200,185,0.8)', 600, 'right');
      rr(ctx, bx, by + 4, bw, bh, bh / 2);
      var bgb = ctx.createLinearGradient(bx, by + 4, bx, by + 4 + bh);
      bgb.addColorStop(0, 'rgba(30,10,12,0.9)'); bgb.addColorStop(1, 'rgba(10,4,6,0.95)');
      ctx.fillStyle = bgb; ctx.fill();
      var ratio = clamp(boss.hp / boss.maxHp, 0, 1);
      ctx.save(); rr(ctx, bx, by + 4, bw, bh, bh / 2); ctx.clip();
      var fgr = ctx.createLinearGradient(bx, by + 4, bx, by + 4 + bh);
      fgr.addColorStop(0, '#ff8a5a'); fgr.addColorStop(0.45, '#e5372a'); fgr.addColorStop(1, '#8c1410');
      ctx.shadowColor = 'rgba(255,70,40,0.9)'; ctx.shadowBlur = 14;
      ctx.fillStyle = fgr; ctx.fillRect(bx, by + 4, bw * ratio, bh);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(bx, by + 6, bw * ratio, 3.5);
      ctx.restore();
      rr(ctx, bx + 0.5, by + 4.5, bw - 1, bh - 1, bh / 2); ctx.strokeStyle = 'rgba(255,160,130,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    }

    /* ---------- 6. 右上：小地图 ---------- */
    var ms = 6.4, mw = 24 * ms + 16, mh = game.lvl.h * ms + 16;
    var mmx = LW - mw - 24, mmy = 20;
    // 地图区玻璃背景
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
    rr(ctx, mmx, mmy, mw, mh, 14);
    var mb = ctx.createLinearGradient(mmx, mmy, mmx, mmy + mh);
    mb.addColorStop(0, 'rgba(28,32,46,0.72)'); mb.addColorStop(1, 'rgba(10,12,20,0.78)');
    ctx.fillStyle = mb; ctx.fill(); ctx.restore();
    drawMap(ctx, game.lvl, p, mmx + 8, mmy + 8, ms, 1, false, t, game);
    rr(ctx, mmx + 0.5, mmy + 0.5, mw - 1, mh - 1, 14); ctx.strokeStyle = 'rgba(150,175,230,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
    // 高光
    ctx.save(); rr(ctx, mmx, mmy, mw, mh, 14); ctx.clip();
    var mh2 = ctx.createLinearGradient(mmx, mmy, mmx + mw * 0.7, mmy + 40);
    mh2.addColorStop(0, 'rgba(255,255,255,0.10)'); mh2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mh2; ctx.fillRect(mmx, mmy, mw, mh); ctx.restore();

    /* ---------- 7. 左下：生命面板 ---------- */
    var hx = 26, hw = 318, hh = 88, hy = LH - hh - 24;
    var lowRatio = clamp(p.hp / p.maxHp, 0, 1);
    glass(ctx, hx, hy, hw, hh, 20, lowRatio < 0.35 ? '255,80,70' : '255,170,120');
    // 心形十字图标
    var ix = hx + 42, iy = hy + hh / 2;
    ctx.save();
    ctx.shadowColor = lowRatio < 0.35 ? 'rgba(255,70,60,0.9)' : 'rgba(255,120,110,0.75)'; ctx.shadowBlur = 14;
    var ig = ctx.createLinearGradient(ix - 18, iy - 18, ix + 18, iy + 18);
    ig.addColorStop(0, lowRatio < 0.35 ? '#ff7a6a' : '#ff8f86'); ig.addColorStop(0.5, lowRatio < 0.35 ? '#d92c26' : '#e0453c'); ig.addColorStop(1, '#7c1512');
    ctx.fillStyle = ig; rr(ctx, ix - 19, iy - 19, 38, 38, 11); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(ix - 4, iy - 11, 8, 22); ctx.fillRect(ix - 11, iy - 4, 22, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, ix - 17, iy - 17, 34, 12, 7); ctx.fill();
    ctx.restore();
    // 数值
    var hpStr = String(Math.ceil(p.hp));
    text(ctx, hpStr, hx + 72, hy + 52, 36, lowRatio < 0.35 ? '#ff9a8e' : '#f6f8ff', 800, 'left');
    text(ctx, '/ ' + p.maxHp, hx + 72 + hpStr.length * 21 + 5, hy + 52, 14, 'rgba(190,200,225,0.75)', 600, 'left');
    text(ctx, '生命', hx + 74, hy + 24, 12, 'rgba(255,180,170,0.7)', 600, 'left');
    // 生命条（位于数值下方，避免与数字重叠）
    var bx2 = hx + 72, bw2 = hx + hw - 18 - bx2, by2 = hy + 62, bh2 = 10;
    rr(ctx, bx2, by2, bw2, bh2, bh2 / 2);
    var tb = ctx.createLinearGradient(bx2, by2, bx2, by2 + bh2); tb.addColorStop(0, 'rgba(40,14,16,0.95)'); tb.addColorStop(1, 'rgba(12,6,8,0.95)');
    ctx.fillStyle = tb; ctx.fill();
    ctx.save(); rr(ctx, bx2, by2, bw2, bh2, bh2 / 2); ctx.clip();
    var fg2 = ctx.createLinearGradient(bx2, by2, bx2, by2 + bh2);
    if (lowRatio < 0.35) { fg2.addColorStop(0, '#ff8a78'); fg2.addColorStop(0.5, '#e3322a'); fg2.addColorStop(1, '#8c110e'); }
    else if (lowRatio < 0.6) { fg2.addColorStop(0, '#ffd27a'); fg2.addColorStop(0.5, '#f09a2a'); fg2.addColorStop(1, '#a35a10'); }
    else { fg2.addColorStop(0, '#9df5b0'); fg2.addColorStop(0.5, '#34c56b'); fg2.addColorStop(1, '#147a3c'); }
    ctx.shadowColor = lowRatio < 0.6 ? 'rgba(255,90,60,0.85)' : 'rgba(60,220,120,0.8)'; ctx.shadowBlur = 12;
    ctx.fillStyle = fg2; ctx.fillRect(bx2, by2, bw2 * lowRatio, bh2);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fillRect(bx2, by2 + 2, bw2 * lowRatio, 3.2);
    // 刻度
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (var tk = 1; tk < 4; tk++) ctx.fillRect(bx2 + bw2 * tk / 4 - 0.8, by2, 1.6, bh2);
    ctx.restore();
    rr(ctx, bx2 + 0.5, by2 + 0.5, bw2 - 1, bh2 - 1, bh2 / 2); ctx.strokeStyle = 'rgba(255,190,180,0.4)'; ctx.lineWidth = 1; ctx.stroke();

    /* ---------- 8. 右下：武器面板（五格武器 + 弹药） ---------- */
    var pw3 = 398, wx = LW - pw3 - 26, wy = LH - hh - 24;
    var wmap = WEAPONS();
    var curKey = p.weapon || 'pistol';
    var wkCur = wmap[curKey] || wmap.pistol || { name: '', ammoKey: 'pistolAmmo', maxKey: 'maxPistol', chip: '' };
    var wc = WCOL[curKey] || WCOL.pistol;
    glass(ctx, wx, wy, pw3, hh, 20, wc.accent);
    var ammoNow = p[wkCur.ammoKey] || 0, ammoMax = p[wkCur.maxKey] || 0;
    var lowAmmo = ammoNow <= Math.max(1, Math.ceil(ammoMax * 0.12));
    // 武器名（顶部左侧，与右侧武器格留出间隔）
    ctx.save();
    ctx.shadowColor = wc.chipGlow; ctx.shadowBlur = 8;
    text(ctx, wkCur.name, wx + 24, wy + 23, 13.5, wc.name, 700, 'left');
    ctx.restore();
    // 五格武器切换标签（1 手枪 … 5 榴弹）
    var order = RB.WEAPON_ORDER || ['pistol', 'shotgun', 'repeater', 'staff', 'mortar'];
    var chipW = 52, chipH = 24, chipGap = 4, chipX0 = wx + pw3 - 16 - (order.length * chipW + (order.length - 1) * chipGap), chipY = wy + 9;
    for (var ci = 0; ci < order.length; ci++) {
      var ck = order[ci], cd = wmap[ck] || {}, chx = chipX0 + ci * (chipW + chipGap);
      var on = ck === curKey;
      var own = RB.ownsWeapon ? RB.ownsWeapon(p, ck) : true;
      var ccol = WCOL[ck] || WCOL.pistol;
      var label = (cd.slot || (ci + 1)) + ' ' + (cd.chip || '');
      ctx.save();
      rr(ctx, chx, chipY, chipW, chipH, 8);
      if (on) {
        ctx.shadowColor = ccol.chipGlow; ctx.shadowBlur = 11;
        var cg = ctx.createLinearGradient(chx, chipY, chx, chipY + chipH);
        cg.addColorStop(0, ccol.chip0); cg.addColorStop(1, ccol.chip1);
        ctx.fillStyle = cg; ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; rr(ctx, chx + 0.5, chipY + 0.5, chipW - 1, chipH - 1, 8); ctx.stroke();
        text(ctx, label, chx + chipW / 2, chipY + 16.5, 11.5, '#0a1220', 800, 'center', false);
      } else {
        ctx.fillStyle = own ? 'rgba(58,68,94,0.62)' : 'rgba(26,30,42,0.5)'; ctx.fill();
        ctx.strokeStyle = own ? 'rgba(170,190,230,0.42)' : 'rgba(120,130,160,0.22)'; ctx.lineWidth = 1; ctx.stroke();
        text(ctx, label, chx + chipW / 2, chipY + 16.5, 11.5, own ? 'rgba(214,224,245,0.9)' : 'rgba(146,156,182,0.42)', 600, 'center', false);
      }
      ctx.restore();
    }
    // 弹药大数字
    var ammoStr = (ammoNow < 10 ? '0' : '') + ammoNow;
    ctx.save();
    ctx.shadowColor = lowAmmo ? 'rgba(255,80,60,0.9)' : wc.chipGlow; ctx.shadowBlur = 16;
    text(ctx, ammoStr, wx + 22, wy + 65, 36, lowAmmo ? '#ff9c8c' : '#f8fbff', 800, 'left');
    ctx.restore();
    text(ctx, '/ ' + ammoMax, wx + 22 + ammoStr.length * 20 + 6, wy + 65, 14, 'rgba(190,200,225,0.75)', 600, 'left');
    // 弹药名称（右侧对齐，与小字 / 上限 同行）
    text(ctx, wkCur.ammoName || '', wx + pw3 - 16, wy + 62, 12, 'rgba(200,212,238,0.62)', 600, 'right');
    // 弹药条
    var abx = wx + 150, abw = pw3 - 150 - 16, aby = wy + 69, abh = 7;
    rr(ctx, abx, aby, abw, abh, abh / 2); ctx.fillStyle = 'rgba(10,14,22,0.9)'; ctx.fill();
    var aratio = clamp(ammoNow / Math.max(1, ammoMax), 0, 1);
    ctx.save(); rr(ctx, abx, aby, abw, abh, abh / 2); ctx.clip();
    var ag2 = ctx.createLinearGradient(abx, aby, abx, aby + abh);
    ag2.addColorStop(0, wc.bar0); ag2.addColorStop(1, wc.bar1);
    ctx.shadowColor = lowAmmo ? 'rgba(255,80,50,0.85)' : wc.glow; ctx.shadowBlur = 9;
    ctx.fillStyle = ag2; ctx.fillRect(abx, aby, abw * aratio, abh);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillRect(abx, aby + 1.2, abw * aratio, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    for (var tk2 = 1; tk2 < 4; tk2++) ctx.fillRect(abx + abw * tk2 / 4 - 0.8, aby, 1.6, abh);
    ctx.restore();
    rr(ctx, abx + 0.5, aby + 0.5, abw - 1, abh - 1, abh / 2); ctx.strokeStyle = 'rgba(210,224,250,0.34)'; ctx.lineWidth = 1; ctx.stroke();

    /* ---------- 9. 消息（左中下） ---------- */
    var mlist = game.msg;
    var my2 = hy - 22;
    for (var mi = mlist.length - 1; mi >= 0 && mi >= mlist.length - 4; mi--) {
      var m = mlist[mi], age = t - m.t;
      if (age > 4.2) continue;
      var a = age < 0.18 ? age / 0.18 : (age > 3.3 ? clamp((4.2 - age) / 0.9, 0, 1) : 1);
      var slide = age < 0.2 ? (1 - age / 0.2) * -26 : 0;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '600 15px ' + FONT;
      var tw = ctx.measureText(m.text).width + 46;
      var mx2 = 30 + slide, mw2 = tw, mh3 = 34;
      rr(ctx, mx2, my2 - 23, mw2, mh3, 10);
      var mbg = ctx.createLinearGradient(mx2, my2 - 23, mx2, my2 + 11);
      var col = m.kind === 'good' ? '70,200,130' : (m.kind === 'warn' ? '255,160,70' : '130,180,255');
      mbg.addColorStop(0, 'rgba(22,26,38,0.82)'); mbg.addColorStop(1, 'rgba(10,12,20,0.82)');
      ctx.fillStyle = mbg; ctx.fill();
      ctx.strokeStyle = 'rgba(' + col + ',0.5)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(' + col + ',0.95)'; rr(ctx, mx2 + 8, my2 - 15, 4, 18, 2); ctx.fill();
      text(ctx, m.text, mx2 + 22, my2 + 0, 15, '#eef2fb', 600, 'left', false);
      ctx.restore();
      my2 -= 40;
    }

    /* ---------- 10. 交互提示（底部中央） ---------- */
    if (game.prompt) {
      var pr = game.prompt, canDo = !(pr.indexOf('锁住') >= 0 || pr.indexOf('封印') >= 0);
      ctx.save();
      ctx.font = '700 17px ' + FONT;
      var pw2 = ctx.measureText(pr).width + 96;
      var px2 = cx - pw2 / 2, py2 = LH - 150 + Math.sin(t * 3) * 2;
      glass(ctx, px2, py2, pw2, 46, 23, canDo ? '120,220,255' : '255,140,90');
      // 按键帽
      var kx = px2 + 14, ky = py2 + 8, ks = 30;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      var kg = ctx.createLinearGradient(kx, ky, kx, ky + ks);
      kg.addColorStop(0, '#f4f7ff'); kg.addColorStop(0.55, '#c8d2e8'); kg.addColorStop(1, '#8e9ab5');
      ctx.fillStyle = kg; rr(ctx, kx, ky, ks, ks, 8); ctx.fill();
      ctx.restore();
      rr(ctx, kx, ky, ks, ks, 8); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
      text(ctx, 'E', kx + ks / 2, ky + 22, 18, '#18202e', 800, 'center', false);
      text(ctx, pr, kx + ks + 14, py2 + 29, 17, canDo ? '#f0f6ff' : '#ffd0b8', 700, 'left');
      ctx.restore();
    }

    /* ---------- 11. Tab 大地图 ---------- */
    if (view.mapHeld) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,6,12,0.6)'; ctx.fillRect(0, 0, LW, LH);
      var cs = 22, mw3 = 24 * cs + 48, mh3b = game.lvl.h * cs + 112;
      var mx3 = cx - mw3 / 2, my3 = LH / 2 - mh3b / 2;
      glass(ctx, mx3, my3, mw3, mh3b, 22, '120,170,255', { alpha: 0.86 });
      text(ctx, game.lvl.name + ' — 地图', mx3 + 28, my3 + 42, 22, '#f2f6ff', 800, 'left');
      text(ctx, '金色 = 锁门 / 钥匙   琥珀 = 木门   蓝色 = 传送门   红点 = 已警觉的敌人   松开 Tab 关闭', mx3 + 28, my3 + 66, 13, 'rgba(190,205,235,0.8)', 500, 'left');
      drawMap(ctx, game.lvl, p, mx3 + 24, my3 + 84, cs, 1, true, t, game);
      ctx.restore();
    }

    ctx.restore();
  }

  function WEAPONS() { return RB.WEAPON || {}; }

  RB.Hud = { draw: draw, glass: glass };
})();
