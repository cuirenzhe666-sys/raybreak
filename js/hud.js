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

  /* 枪口焰 */
  function muzzleFlash(ctx, m, amt, big, seed) {
    if (!m || amt < 0.04) return;
    ctx.save();
    ctx.translate(m.x, m.y); ctx.rotate(m.rot);
    ctx.globalCompositeOperation = 'lighter';
    var s = (big ? 1.55 : 1.0) * (0.75 + 0.25 * amt);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 170 * s);
    g.addColorStop(0, 'rgba(255,250,235,' + (0.95 * amt) + ')');
    g.addColorStop(0.2, 'rgba(255,220,140,' + (0.8 * amt) + ')');
    g.addColorStop(0.5, 'rgba(255,140,50,' + (0.36 * amt) + ')');
    g.addColorStop(1, 'rgba(255,80,10,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 170 * s, 0, TAU); ctx.fill();
    // 星芒
    var n = big ? 7 : 5;
    ctx.fillStyle = 'rgba(255,232,170,' + (0.85 * amt) + ')';
    for (var i = 0; i < n; i++) {
      var a = (i / n) * TAU + seed * 1.7, len = (i % 2 ? 0.55 : 1) * (big ? 124 : 88) * s * (0.7 + 0.3 * amt);
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, -7 * s); ctx.quadraticCurveTo(len * 0.5, -4 * s, len, 0); ctx.quadraticCurveTo(len * 0.5, 4 * s, 0, 7 * s); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 核心白热
    ctx.fillStyle = 'rgba(255,255,245,' + (0.9 * amt) + ')';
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
        ctx.fillStyle = it.kind === 'health' ? 'rgba(255,110,110,0.95)' : it.kind === 'key' ? 'rgba(255,215,110,0.95)' : it.kind === 'shotgun' ? 'rgba(150,200,255,0.95)' : 'rgba(230,220,180,0.9)';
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
    else muzzle = drawPistol(ctx, p, LW, LH);
    if (muzzle && p.flash > 0.04 && (p.pendingWeapon === null)) muzzleFlash(ctx, muzzle, p.flash, wk === 'shotgun', Math.floor(game.time * 47) % 7);

    /* ---------- 2. 屏幕边缘光影（枪口暖光 + 常驻暗角） ---------- */
    if (p.flash > 0.03) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var fg = ctx.createRadialGradient(LW * 0.55, LH * 1.02, 40, LW * 0.55, LH * 1.02, LH * 0.95);
      fg.addColorStop(0, 'rgba(255,190,110,' + (0.34 * p.flash) + ')'); fg.addColorStop(0.5, 'rgba(255,140,60,' + (0.12 * p.flash) + ')'); fg.addColorStop(1, 'rgba(255,100,30,0)');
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

    /* ---------- 8. 右下：武器面板 ---------- */
    var wx = LW - hw - 26, wy = LH - hh - 24;
    var wkCur = WEAPONS()[p.weapon];
    var isShot = p.weapon === 'shotgun';
    glass(ctx, wx, wy, hw, hh, 20, isShot ? '255,180,110' : '110,200,255');
    var ammoNow = isShot ? p.shells : p.pistolAmmo, ammoMax = isShot ? p.maxShells : p.maxPistol;
    // 弹药大数字
    ctx.save();
    ctx.shadowColor = ammoNow <= 3 ? 'rgba(255,80,60,0.9)' : (isShot ? 'rgba(255,170,90,0.55)' : 'rgba(110,200,255,0.55)'); ctx.shadowBlur = 16;
    text(ctx, (ammoNow < 10 ? '0' : '') + ammoNow, wx + 22, wy + 62, 36, ammoNow <= 3 ? '#ff9c8c' : '#f8fbff', 800, 'left');
    ctx.restore();
    text(ctx, '/ ' + ammoMax, wx + 82, wy + 62, 14, 'rgba(190,200,225,0.75)', 600, 'left');
    /* 武器名单独占顶部一行，与下方大数字留出间距 */
    text(ctx, wkCur.name, wx + 24, wy + 23, 13, isShot ? '#ffcf9a' : '#a9dcff', 700, 'left');
    // 武器切换标签
    var chips = [{ k: '1', n: '手枪', on: !isShot, own: true }, { k: '2', n: '霰弹', on: isShot, own: p.hasShotgun }];
    for (var ci = 0; ci < 2; ci++) {
      var ch = chips[ci], chx = wx + 168 + ci * 74, chy = wy + 24, cw = 68, chh = 25;
      ctx.save();
      rr(ctx, chx, chy, cw, chh, 13);
      if (ch.on) {
        ctx.shadowColor = isShot ? 'rgba(255,170,90,0.7)' : 'rgba(110,200,255,0.7)'; ctx.shadowBlur = 12;
        var cg = ctx.createLinearGradient(chx, chy, chx, chy + chh);
        if (isShot) { cg.addColorStop(0, 'rgba(255,196,120,0.95)'); cg.addColorStop(1, 'rgba(196,110,40,0.95)'); }
        else { cg.addColorStop(0, 'rgba(140,215,255,0.95)'); cg.addColorStop(1, 'rgba(50,120,210,0.95)'); }
        ctx.fillStyle = cg; ctx.fill();
        ctx.shadowBlur = 0;
        text(ctx, ch.k + ' ' + ch.n, chx + cw / 2, chy + 18, 12.5, '#0a1220', 800, 'center', false);
      } else {
        ctx.fillStyle = ch.own ? 'rgba(60,70,95,0.6)' : 'rgba(30,34,46,0.55)'; ctx.fill();
        ctx.strokeStyle = ch.own ? 'rgba(170,190,230,0.45)' : 'rgba(120,130,160,0.25)'; ctx.lineWidth = 1; ctx.stroke();
        text(ctx, ch.k + ' ' + ch.n, chx + cw / 2, chy + 18, 12.5, ch.own ? 'rgba(214,224,245,0.9)' : 'rgba(150,160,185,0.45)', 600, 'center', false);
      }
      ctx.restore();
    }
    // 弹药条
    var abx = wx + 150, abw = 146, aby = wy + 68, abh = 7;
    rr(ctx, abx, aby, abw, abh, abh / 2); ctx.fillStyle = 'rgba(10,14,22,0.9)'; ctx.fill();
    ctx.save(); rr(ctx, abx, aby, abw, abh, abh / 2); ctx.clip();
    var ag2 = ctx.createLinearGradient(abx, aby, abx, aby + abh);
    if (isShot) { ag2.addColorStop(0, '#ffd28a'); ag2.addColorStop(1, '#c06a1c'); } else { ag2.addColorStop(0, '#9fe0ff'); ag2.addColorStop(1, '#2b78d0'); }
    ctx.fillStyle = ag2; ctx.fillRect(abx, aby, abw * clamp(ammoNow / ammoMax, 0, 1), abh);
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(abx, aby + 1.2, abw * clamp(ammoNow / ammoMax, 0, 1), 2);
    ctx.restore();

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
