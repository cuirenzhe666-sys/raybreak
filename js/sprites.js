/* Raybreak · 写实风精灵绘制（Canvas 2D 手绘：暗色金属、布料褶皱、轮廓光、发光眼、颗粒质感） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});

  var T;
  function H() { T = RB.Textures; return T; }

  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  /* 金属高光条：在给定路径上叠加柔和亮带 */
  function specStreak(ctx, x0, y0, x1, y1, w, color, alpha) {
    ctx.save();
    ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.restore();
  }
  /* 环境光遮蔽：在形状底部压暗 */
  function ao(ctx, x, y, w, h, alpha) {
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + alpha + ')');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  }

  /* =============================== 亡灵骑士 192x288 =============================== */
  function paintKnight(ctx, W, Hh, frame) {
    var T2 = H();
    var L = T2.L, Rg = T2.Rg, glowSpot = T2.glowSpot;
    ctx.save();
    if (frame) ctx.translate(0, -3);

    // 背后的战旗/披风（暗红黑，轻微模糊）
    ctx.save();
    ctx.filter = 'blur(1.2px)';
    ctx.fillStyle = L(ctx, 34, 70, 160, 280, [[0, '#3b1418'], [0.45, '#220c10'], [1, '#0e0507']]);
    ctx.beginPath();
    ctx.moveTo(58, 82);
    ctx.bezierCurveTo(22, 120, 16, 200, 26, 284);
    ctx.lineTo(52, 262); ctx.lineTo(70, 286); ctx.lineTo(86, 258); ctx.lineTo(100, 284);
    ctx.lineTo(118, 256); ctx.lineTo(136, 280); ctx.lineTo(146, 262);
    ctx.bezierCurveTo(158, 190, 150, 120, 134, 82);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // 腿甲（胫甲 + 铁靴）
    function leg(cx, tilt, front) {
      ctx.save();
      ctx.translate(cx, 0); ctx.rotate(tilt);
      // 大腿甲
      ctx.fillStyle = L(ctx, -20, 178, 22, 240, [[0, '#0b0d12'], [0.32, '#3e4658'], [0.55, '#232838'], [1, '#0a0c11']]);
      ctx.beginPath(); ctx.moveTo(-15, 176); ctx.lineTo(16, 176); ctx.lineTo(13, 226); ctx.lineTo(-12, 226); ctx.closePath(); ctx.fill();
      // 护膝（圆顶）
      ctx.fillStyle = Rg(ctx, -5, 224, 2, 0, 232, 22, [[0, '#93a0ba'], [0.4, '#4a5368'], [0.85, '#1a1e2a'], [1, '#0b0d13']]);
      ctx.beginPath(); ctx.ellipse(0, 232, 15, 13, 0, 0, 6.2832); ctx.fill();
      specStreak(ctx, -9, 226, -2, 222, 3, 'rgba(215,228,255,0.75)', 0.8);
      // 胫甲
      ctx.fillStyle = L(ctx, -14, 240, 14, 282, [[0, '#0b0d12'], [0.35, '#4a5468'], [0.55, '#262c3b'], [1, '#090b10']]);
      ctx.beginPath(); ctx.moveTo(-12, 243); ctx.lineTo(12, 243); ctx.lineTo(10, 274); ctx.lineTo(-10, 274); ctx.closePath(); ctx.fill();
      specStreak(ctx, -6, 248, -6, 268, 3, 'rgba(200,215,245,0.5)', 0.6);
      // 铁靴
      ctx.fillStyle = L(ctx, -16, 272, 18, 286, [[0, '#2b3140'], [0.5, '#14171f'], [1, '#07080c']]);
      ctx.beginPath(); ctx.moveTo(-12, 272); ctx.lineTo(12, 272); ctx.lineTo(19, 284); ctx.lineTo(-15, 284); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    leg(76, -0.05, true);
    leg(116, 0.05, false);

    // 战裙（破布条）
    ctx.fillStyle = L(ctx, 60, 170, 132, 232, [[0, '#2a0f13'], [0.5, '#521d20'], [1, '#1c090c']]);
    ctx.beginPath();
    ctx.moveTo(74, 172); ctx.lineTo(120, 172); ctx.lineTo(126, 228); ctx.lineTo(112, 208); ctx.lineTo(104, 236);
    ctx.lineTo(94, 206); ctx.lineTo(84, 232); ctx.lineTo(76, 206); ctx.lineTo(66, 226); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(96, 176); ctx.lineTo(94, 206); ctx.stroke();

    // 胸甲
    ctx.fillStyle = L(ctx, 58, 96, 138, 190, [[0, '#0d1017'], [0.22, '#5a6479'], [0.42, '#8e9ab3'], [0.58, '#3a4152'], [0.82, '#191d28'], [1, '#0a0c11']]);
    ctx.beginPath();
    ctx.moveTo(60, 112); ctx.quadraticCurveTo(96, 92, 132, 112);
    ctx.bezierCurveTo(138, 140, 134, 164, 124, 180);
    ctx.quadraticCurveTo(96, 196, 68, 180);
    ctx.bezierCurveTo(58, 164, 54, 140, 60, 112);
    ctx.closePath(); ctx.fill();
    // 胸甲中脊高光
    specStreak(ctx, 86, 108, 82, 128, 4, 'rgba(220,232,255,0.55)', 0.7);
    ctx.strokeStyle = 'rgba(8,10,14,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(96, 106); ctx.quadraticCurveTo(98, 140, 96, 176); ctx.stroke();
    // 胸口纹章：暗金十字
    ctx.save();
    ctx.translate(97, 138);
    ctx.fillStyle = L(ctx, -12, -16, 12, 16, [[0, '#f0d48a'], [0.5, '#a67c32'], [1, '#4d3413']]);
    ctx.beginPath(); ctx.moveTo(-4, -18); ctx.lineTo(4, -18); ctx.lineTo(3, -4); ctx.lineTo(15, -5); ctx.lineTo(15, 4); ctx.lineTo(3, 3); ctx.lineTo(4, 20); ctx.lineTo(-4, 20); ctx.lineTo(-3, 3); ctx.lineTo(-15, 4); ctx.lineTo(-15, -5); ctx.lineTo(-3, -4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
    // 腰甲
    ctx.fillStyle = L(ctx, 64, 178, 130, 198, [[0, '#3a4152'], [0.4, '#12151d'], [1, '#06070a']]);
    rrect(ctx, 64, 178, 66, 12, 4); ctx.fill();
    ctx.fillStyle = L(ctx, 88, 176, 106, 194, [[0, '#ffe7a0'], [0.5, '#c9963c'], [1, '#6c4a1c']]);
    rrect(ctx, 90, 179, 13, 10, 3); ctx.fill();

    // 肩甲（多层）
    function pauldron(cx, cy, dir) {
      // 外层
      ctx.fillStyle = L(ctx, cx - 30 * dir, cy - 22, cx + 30 * dir, cy + 26, [[0, '#0c0e14'], [0.28, '#6a768e'], [0.5, '#a6b3cc'], [0.68, '#485064'], [0.9, '#161a24'], [1, '#090b10']]);
      ctx.beginPath();
      ctx.moveTo(cx - 30 * dir, cy + 16);
      ctx.quadraticCurveTo(cx - 36 * dir, cy - 18, cx - 2 * dir, cy - 28);
      ctx.quadraticCurveTo(cx + 34 * dir, cy - 20, cx + 28 * dir, cy + 16);
      ctx.quadraticCurveTo(cx + 2 * dir, cy + 30, cx - 30 * dir, cy + 16);
      ctx.closePath(); ctx.fill();
      // 高光弧
      ctx.strokeStyle = 'rgba(225,238,255,0.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 22 * dir, cy - 6); ctx.quadraticCurveTo(cx - 8 * dir, cy - 24, cx + 10 * dir, cy - 20); ctx.stroke();
      // 内层甲片
      ctx.fillStyle = L(ctx, cx - 24 * dir, cy + 8, cx + 24 * dir, cy + 26, [[0, '#39404f'], [0.5, '#13161e'], [1, '#06080b']]);
      ctx.beginPath(); ctx.moveTo(cx - 25 * dir, cy + 15); ctx.quadraticCurveTo(cx, cy + 34, cx + 24 * dir, cy + 14); ctx.quadraticCurveTo(cx, cy + 22, cx - 25 * dir, cy + 15); ctx.closePath(); ctx.fill();
      // 金边铆钉
      ctx.fillStyle = 'rgba(214,170,80,0.9)'; ctx.beginPath(); ctx.arc(cx - 4 * dir, cy + 9, 2.6, 0, 6.2832); ctx.fill();
    }
    pauldron(50, 118, -1);
    pauldron(144, 118, 1);

    // 左臂（画面右侧）：垂下的臂甲
    ctx.fillStyle = L(ctx, 134, 124, 160, 196, [[0, '#0b0d12'], [0.35, '#4d576c'], [0.6, '#262c3b'], [1, '#090b10']]);
    ctx.beginPath(); ctx.moveTo(138, 128); ctx.lineTo(156, 132); ctx.lineTo(162, 174); ctx.lineTo(148, 182); ctx.closePath(); ctx.fill();
    ctx.fillStyle = Rg(ctx, 150, 184, 1, 154, 190, 15, [[0, '#8e9ab3'], [0.45, '#3a4152'], [1, '#0b0d13']]);
    ctx.beginPath(); ctx.ellipse(154, 190, 12, 13, 0.25, 0, 6.2832); ctx.fill();
    specStreak(ctx, 148, 184, 155, 181, 2.5, 'rgba(220,232,255,0.6)', 0.7);

    // 右臂（画面左侧）持剑，举在身前
    ctx.save();
    ctx.translate(50, 136); ctx.rotate(-0.34);
    // 上臂
    ctx.fillStyle = L(ctx, -14, -10, 14, 44, [[0, '#0b0d12'], [0.35, '#4d576c'], [0.6, '#262c3b'], [1, '#090b10']]);
    ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(12, -6); ctx.lineTo(10, 42); ctx.lineTo(-10, 40); ctx.closePath(); ctx.fill();
    // 前臂甲
    ctx.fillStyle = L(ctx, -13, 36, 13, 84, [[0, '#0b0d12'], [0.35, '#566178'], [0.55, '#2b3140'], [1, '#090b10']]);
    ctx.beginPath(); ctx.moveTo(-11, 38); ctx.lineTo(11, 40); ctx.lineTo(9, 82); ctx.lineTo(-8, 80); ctx.closePath(); ctx.fill();
    // 手甲
    ctx.fillStyle = Rg(ctx, -3, 84, 1, 0, 92, 14, [[0, '#93a0ba'], [0.45, '#3a4152'], [1, '#0b0d13']]);
    ctx.beginPath(); ctx.ellipse(0, 90, 11, 12, 0.1, 0, 6.2832); ctx.fill();
    ctx.restore();

    // 长剑（剑尖朝上，握于右手）
    ctx.save();
    ctx.translate(30, 206); ctx.rotate(-0.2);
    // 剑刃
    ctx.fillStyle = L(ctx, -8, 0, 8, 0, [[0, '#2e3648'], [0.32, '#7c8aa6'], [0.5, '#eef3ff'], [0.62, '#b9c6e0'], [1, '#333c50']]);
    ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(6, 6); ctx.lineTo(5, -128); ctx.lineTo(0, -150); ctx.lineTo(-5, -128); ctx.closePath(); ctx.fill();
    // 血槽
    ctx.strokeStyle = 'rgba(20,26,40,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -112); ctx.stroke();
    // 刃口高光
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(4.2, 2); ctx.lineTo(4, -126); ctx.lineTo(0.5, -146); ctx.stroke();
    // 护手
    ctx.fillStyle = L(ctx, -24, 0, 24, 10, [[0, '#3a2c14'], [0.35, '#f0d48a'], [0.6, '#a67c32'], [1, '#3a2c14']]);
    rrect(ctx, -24, 2, 48, 10, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,245,210,0.6)'; ctx.fillRect(-18, 4, 36, 1.6);
    // 握柄
    ctx.fillStyle = L(ctx, -4, 0, 4, 0, [[0, '#170f0a'], [0.5, '#4a3120'], [1, '#120b07']]);
    rrect(ctx, -4, 12, 8, 30, 2); ctx.fill();
    for (var i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-4, 16 + i * 5.4, 8, 1.4); }
    // 配重球
    ctx.fillStyle = Rg(ctx, -2, 44, 0, 0, 47, 8, [[0, '#ffe9a8'], [0.5, '#b88a3c'], [1, '#3a2a12']]);
    ctx.beginPath(); ctx.arc(0, 47, 7, 0, 6.2832); ctx.fill();
    ctx.restore();

    // 头盔（封闭式全盔，眼部一条缝）
    // 颈部护甲
    ctx.fillStyle = L(ctx, 74, 86, 118, 106, [[0, '#2b3140'], [0.5, '#0f1218'], [1, '#06070a']]);
    ctx.beginPath(); ctx.moveTo(76, 92); ctx.quadraticCurveTo(96, 102, 116, 92); ctx.lineTo(120, 108); ctx.quadraticCurveTo(96, 116, 72, 108); ctx.closePath(); ctx.fill();
    // 头盔主体
    ctx.fillStyle = L(ctx, 70, 36, 124, 96, [[0, '#0b0d13'], [0.2, '#5d6880'], [0.38, '#a8b5ce'], [0.55, '#4a5266'], [0.8, '#1b1f2b'], [1, '#0a0c11']]);
    ctx.beginPath();
    ctx.moveTo(73, 90); ctx.quadraticCurveTo(66, 52, 84, 36); ctx.quadraticCurveTo(96, 29, 108, 36);
    ctx.quadraticCurveTo(126, 52, 119, 90); ctx.quadraticCurveTo(96, 100, 73, 90); ctx.closePath(); ctx.fill();
    // 头盔顶部高光
    ctx.strokeStyle = 'rgba(225,238,255,0.75)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(82, 52); ctx.quadraticCurveTo(84, 38, 95, 34); ctx.stroke();
    // 中脊
    ctx.strokeStyle = 'rgba(8,10,15,0.6)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(96, 32); ctx.lineTo(96, 74); ctx.stroke();
    ctx.strokeStyle = 'rgba(210,224,250,0.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(98, 34); ctx.lineTo(98, 72); ctx.stroke();
    // 眼缝（黑暗 + 橙红辉光）
    ctx.fillStyle = '#04050a';
    rrect(ctx, 78, 62, 36, 9, 4); ctx.fill();
    glowSpot(ctx, 86, 66.5, 13, 'rgba(255,150,70,0.95)', 'rgba(255,90,30,0.3)');
    glowSpot(ctx, 106, 66.5, 13, 'rgba(255,150,70,0.95)', 'rgba(255,90,30,0.3)');
    ctx.fillStyle = 'rgba(255,236,205,0.95)';
    ctx.beginPath(); ctx.ellipse(86, 66.5, 3.6, 2.4, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(106, 66.5, 3.6, 2.4, 0, 0, 6.2832); ctx.fill();
    // 面甲呼吸孔
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (var k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(84 + k * 8, 81, 1.7, 0, 6.2832); ctx.fill(); }
    // 面甲下缘阴影
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rrect(ctx, 80, 84, 32, 5, 2.5); ctx.fill();

    // 颗粒质感
    ctx.restore();
    ctx.save();
    if (frame) ctx.translate(0, -3);
    T2.grainOverlay(ctx, 28, 30, 136, 256, 9001 + frame, 0.16);
    ctx.restore();
  }

  /* =============================== 秘法术士（死灵法师） 192x288 =============================== */
  function paintMage(ctx, W, Hh, frame) {
    var T2 = H();
    var L = T2.L, Rg = T2.Rg, glowSpot = T2.glowSpot;
    ctx.save();
    if (frame) ctx.translate(0, -4);

    // 背后的暗紫光晕
    glowSpot(ctx, 96, 96, 110, 'rgba(110,60,200,0.32)', 'rgba(60,20,120,0.14)');

    // 长袍下摆（破损、拖地）
    ctx.fillStyle = L(ctx, 30, 130, 164, 286, [[0, '#07060d'], [0.28, '#1e1b3a'], [0.5, '#39356a'], [0.72, '#1c1836'], [1, '#07060d']]);
    ctx.beginPath();
    ctx.moveTo(62, 108);
    ctx.bezierCurveTo(40, 170, 32, 228, 34, 284);
    ctx.lineTo(54, 264); ctx.lineTo(68, 287); ctx.lineTo(84, 262); ctx.lineTo(98, 287);
    ctx.lineTo(114, 262); ctx.lineTo(130, 287); ctx.lineTo(146, 262); ctx.lineTo(160, 284);
    ctx.bezierCurveTo(162, 226, 152, 168, 132, 108);
    ctx.closePath(); ctx.fill();
    // 袍子褶皱
    ctx.lineCap = 'round';
    [[78, 150, 66, 262], [96, 148, 96, 268], [114, 150, 128, 264], [64, 150, 48, 250], [128, 150, 146, 252]].forEach(function (f, i) {
      ctx.strokeStyle = i % 2 ? 'rgba(150,140,230,0.22)' : 'rgba(0,0,0,0.45)';
      ctx.lineWidth = i % 2 ? 3 : 5;
      ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.quadraticCurveTo((f[0] + f[2]) / 2 + (i % 2 ? 4 : -4), (f[1] + f[3]) / 2, f[2], f[3]); ctx.stroke();
    });
    // 红色滚边
    ctx.strokeStyle = 'rgba(130,38,48,0.85)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(96, 150); ctx.lineTo(96, 260); ctx.stroke();
    ctx.strokeStyle = 'rgba(210,80,90,0.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(94.5, 152); ctx.lineTo(94.5, 258); ctx.stroke();

    // 上半身袍子
    ctx.fillStyle = L(ctx, 56, 84, 136, 160, [[0, '#08070f'], [0.25, '#2a2750'], [0.48, '#4a4684'], [0.68, '#242146'], [1, '#09080f']]);
    ctx.beginPath();
    ctx.moveTo(62, 104); ctx.quadraticCurveTo(96, 82, 130, 104);
    ctx.bezierCurveTo(138, 128, 136, 146, 130, 158);
    ctx.quadraticCurveTo(96, 170, 62, 158);
    ctx.bezierCurveTo(56, 146, 54, 128, 62, 104);
    ctx.closePath(); ctx.fill();

    // 斜挎皮带 + 腰带扣
    ctx.strokeStyle = L(ctx, 60, 100, 130, 160, [[0, '#4a2e18'], [0.5, '#8a5a30'], [1, '#2a180c']]); ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(66, 108); ctx.lineTo(128, 156); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,170,0.25)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(67, 105); ctx.lineTo(129, 153); ctx.stroke();
    // 腰带 + 金属扣
    ctx.fillStyle = '#1c140e'; rrect(ctx, 62, 150, 68, 10, 4); ctx.fill();
    ctx.fillStyle = L(ctx, 88, 148, 104, 162, [[0, '#f2d78f'], [0.5, '#a67c32'], [1, '#4d3413']]);
    rrect(ctx, 89, 148, 14, 14, 4); ctx.fill();
    ctx.fillStyle = 'rgba(30,20,10,0.8)'; rrect(ctx, 93.5, 152, 5, 6, 2); ctx.fill();
    // 腰间挂着的小药瓶
    ctx.fillStyle = L(ctx, 68, 158, 80, 180, [[0, '#8a1a22'], [0.5, '#d83a44'], [1, '#4a0c14']]);
    rrect(ctx, 68, 160, 11, 18, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(70, 163, 2, 8);
    ctx.fillStyle = '#5a4a34'; ctx.fillRect(70.5, 156, 6, 5);

    // 兜帽 + 披肩
    ctx.fillStyle = L(ctx, 38, 64, 154, 122, [[0, '#07060d'], [0.3, '#2a2750'], [0.52, '#494580'], [0.72, '#211e40'], [1, '#08070f']]);
    ctx.beginPath();
    ctx.moveTo(46, 112); ctx.quadraticCurveTo(58, 74, 96, 26); ctx.quadraticCurveTo(134, 74, 146, 112);
    ctx.quadraticCurveTo(120, 126, 96, 128); ctx.quadraticCurveTo(72, 126, 46, 112); ctx.closePath(); ctx.fill();
    // 兜帽边缘高光
    ctx.strokeStyle = 'rgba(170,160,255,0.4)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(60, 90); ctx.quadraticCurveTo(68, 52, 95, 30); ctx.stroke();
    // 兜帽尖
    ctx.fillStyle = '#211e40';
    ctx.beginPath(); ctx.moveTo(92, 32); ctx.quadraticCurveTo(70, 20, 56, 24); ctx.quadraticCurveTo(78, 34, 90, 46); ctx.closePath(); ctx.fill();
    // 兜帽内的黑暗
    ctx.fillStyle = Rg(ctx, 96, 78, 6, 96, 78, 38, [[0, '#020208'], [0.72, '#05040e'], [1, 'rgba(10,8,26,0.0)']]);
    ctx.beginPath(); ctx.ellipse(96, 80, 27, 30, 0, 0, 6.2832); ctx.fill();
    // 发光眼
    glowSpot(ctx, 86, 80, 14, 'rgba(255,120,70,1)', 'rgba(255,60,30,0.35)');
    glowSpot(ctx, 106, 80, 14, 'rgba(255,120,70,1)', 'rgba(255,60,30,0.35)');
    ctx.fillStyle = '#ffe9d2';
    ctx.beginPath(); ctx.ellipse(86, 80, 4.4, 2.4, 0.28, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(106, 80, 4.4, 2.4, -0.28, 0, 6.2832); ctx.fill();
    // 兜帽内隐约的鼻梁/颧骨阴影
    ctx.strokeStyle = 'rgba(90,80,130,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(96, 84); ctx.lineTo(96, 96); ctx.stroke();

    // 法杖（画面左侧）：弯曲木杖 + 顶部宝珠
    ctx.save();
    ctx.translate(36, 96); ctx.rotate(-0.06);
    ctx.strokeStyle = L(ctx, -4, 0, 6, 0, [[0, '#120b07'], [0.45, '#5a3a22'], [0.7, '#8a5c38'], [1, '#1c120c']]);
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 190); ctx.bezierCurveTo(4, 130, -2, 60, 2, 8); ctx.stroke();
    // 杖头弯钩
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(2, 12); ctx.bezierCurveTo(4, -18, 34, -22, 34, 4); ctx.bezierCurveTo(34, 18, 22, 22, 18, 12); ctx.stroke();
    // 木纹高光
    ctx.strokeStyle = 'rgba(220,170,120,0.3)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(2.5, 180); ctx.bezierCurveTo(5, 130, 0, 70, 3, 16); ctx.stroke();
    // 宝珠
    glowSpot(ctx, 21, 16, 46, 'rgba(140,120,255,0.85)', 'rgba(80,50,220,0.3)');
    ctx.fillStyle = Rg(ctx, 18, 12, 2, 21, 16, 16, [[0, '#ffffff'], [0.3, '#d6ccff'], [0.62, '#8a6cff'], [0.86, '#3a22a8'], [1, '#150a4a']]);
    ctx.beginPath(); ctx.arc(21, 16, 13, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(16.5, 10.5, 4, 2.4, -0.6, 0, 6.2832); ctx.fill();
    ctx.restore();

    // 左手（握杖，画面左侧）
    ctx.fillStyle = L(ctx, 38, 136, 58, 158, [[0, '#d9c8ad'], [0.5, '#a89274'], [1, '#5a4a38']]);
    rrect(ctx, 36, 138, 18, 14, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(40,28,18,0.6)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(42, 140); ctx.lineTo(42, 151); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(48, 140); ctx.lineTo(48, 151); ctx.stroke();

    // 右手（画面右侧）：抬起，指尖燃烧着暗火
    ctx.fillStyle = L(ctx, 120, 112, 166, 148, [[0, '#09080f'], [0.4, '#35315f'], [0.7, '#1a1734'], [1, '#08070f']]);
    ctx.beginPath(); ctx.moveTo(128, 112); ctx.quadraticCurveTo(160, 118, 170, 142); ctx.quadraticCurveTo(152, 154, 128, 142); ctx.closePath(); ctx.fill();
    ctx.fillStyle = L(ctx, 156, 132, 184, 156, [[0, '#e0cfb4'], [0.5, '#a89274'], [1, '#5a4a38']]);
    ctx.beginPath(); ctx.ellipse(170, 146, 13, 9, 0.5, 0, 6.2832); ctx.fill();
    // 指尖暗火
    glowSpot(ctx, 186, 140, 30, 'rgba(255,110,60,0.9)', 'rgba(220,50,40,0.3)');
    ctx.fillStyle = Rg(ctx, 184, 136, 1, 186, 140, 10, [[0, '#fff4d0'], [0.4, '#ffb04a'], [0.8, '#e0402a'], [1, 'rgba(120,20,20,0)']]);
    ctx.beginPath(); ctx.arc(186, 140, 10, 0, 6.2832); ctx.fill();
    ctx.restore();

    ctx.save();
    if (frame) ctx.translate(0, -4);
    T2.grainOverlay(ctx, 30, 24, 140, 262, 7001 + frame, 0.14);
    ctx.restore();
  }

  /* =============================== 深渊领主（Boss） 256x352 =============================== */
  function paintBoss(ctx, W, Hh) {
    var T2 = H();
    var L = T2.L, Rg = T2.Rg, glowSpot = T2.glowSpot;
    ctx.save();
    // 背后地狱火光
    glowSpot(ctx, 128, 150, 170, 'rgba(255,90,30,0.42)', 'rgba(130,20,10,0.18)');

    // 蝠翼状暗影披风
    ctx.save();
    ctx.filter = 'blur(1.5px)';
    ctx.fillStyle = L(ctx, 10, 80, 246, 330, [[0, '#1c0808'], [0.5, '#3a0f0c'], [1, '#0c0304']]);
    ctx.beginPath();
    ctx.moveTo(70, 110);
    ctx.bezierCurveTo(10, 130, -6, 220, 22, 300);
    ctx.lineTo(52, 262); ctx.lineTo(70, 306); ctx.lineTo(92, 268); ctx.lineTo(128, 310);
    ctx.lineTo(164, 268); ctx.lineTo(186, 306); ctx.lineTo(204, 262); ctx.lineTo(234, 300);
    ctx.bezierCurveTo(262, 220, 246, 130, 186, 110);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // 腿（重型甲 + 蹄）
    function leg(cx, tilt) {
      ctx.save(); ctx.translate(cx, 0); ctx.rotate(tilt);
      ctx.fillStyle = L(ctx, -30, 232, 30, 340, [[0, '#0a0507'], [0.25, '#5a1512'], [0.42, '#a32a1e'], [0.6, '#4a100e'], [0.85, '#1c0607'], [1, '#060304']]);
      ctx.beginPath(); ctx.moveTo(-24, 228); ctx.lineTo(26, 228); ctx.lineTo(22, 296); ctx.lineTo(-18, 296); ctx.closePath(); ctx.fill();
      // 膝甲尖刺
      ctx.fillStyle = L(ctx, -22, 286, 22, 318, [[0, '#f0c896'], [0.45, '#b07a4a'], [1, '#3a2212']]);
      ctx.beginPath(); ctx.moveTo(-18, 300); ctx.lineTo(4, 280); ctx.lineTo(22, 300); ctx.lineTo(6, 314); ctx.lineTo(-10, 312); ctx.closePath(); ctx.fill();
      // 小腿甲
      ctx.fillStyle = L(ctx, -24, 300, 24, 340, [[0, '#0a0507'], [0.3, '#6a1a14'], [0.5, '#3a0d0b'], [1, '#080304']]);
      ctx.beginPath(); ctx.moveTo(-18, 306); ctx.lineTo(18, 304); ctx.lineTo(16, 334); ctx.lineTo(-16, 334); ctx.closePath(); ctx.fill();
      // 蹄
      ctx.fillStyle = '#140c0c';
      ctx.beginPath(); ctx.moveTo(-20, 332); ctx.lineTo(20, 332); ctx.lineTo(28, 348); ctx.lineTo(6, 352); ctx.lineTo(0, 344); ctx.lineTo(-6, 352); ctx.lineTo(-26, 348); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    leg(98, -0.05);
    leg(160, 0.05);

    // 腰甲 / 战裙
    ctx.fillStyle = L(ctx, 84, 218, 174, 268, [[0, '#120608'], [0.3, '#4a100e'], [0.55, '#7c1f18'], [0.8, '#2a0a0a'], [1, '#0a0304']]);
    ctx.beginPath(); ctx.moveTo(88, 222); ctx.lineTo(170, 222); ctx.lineTo(178, 276); ctx.lineTo(158, 252); ctx.lineTo(146, 284); ctx.lineTo(130, 252); ctx.lineTo(118, 282); ctx.lineTo(106, 252); ctx.lineTo(92, 280); ctx.lineTo(82, 250); ctx.closePath(); ctx.fill();
    // 裙甲中央龙头扣
    ctx.fillStyle = L(ctx, 118, 222, 142, 248, [[0, '#ffe2a8'], [0.5, '#c9963c'], [1, '#5c3c14']]);
    ctx.beginPath(); ctx.moveTo(130, 220); ctx.lineTo(142, 232); ctx.lineTo(130, 248); ctx.lineTo(118, 232); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(60,20,10,0.85)'; ctx.beginPath(); ctx.arc(130, 233, 4, 0, 6.2832); ctx.fill();

    // 躯干（暗红鳞甲）
    ctx.fillStyle = L(ctx, 76, 128, 186, 232, [[0, '#0c0507'], [0.22, '#5c1512'], [0.42, '#b33424'], [0.56, '#6a1a15'], [0.8, '#2a0a0a'], [1, '#090304']]);
    ctx.beginPath();
    ctx.moveTo(80, 140); ctx.quadraticCurveTo(128, 112, 176, 140);
    ctx.bezierCurveTo(186, 176, 180, 206, 168, 228);
    ctx.quadraticCurveTo(130, 246, 90, 228);
    ctx.bezierCurveTo(76, 206, 70, 176, 80, 140);
    ctx.closePath(); ctx.fill();
    // 腹甲横纹
    ctx.strokeStyle = 'rgba(8,3,4,0.6)'; ctx.lineWidth = 3;
    for (var i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(98 + i * 3, 186 + i * 13); ctx.quadraticCurveTo(130, 196 + i * 13, 162 - i * 3, 186 + i * 13); ctx.stroke();
    }
    // 胸口熔岩裂纹（自发光）
    glowSpot(ctx, 130, 160, 44, 'rgba(255,150,50,0.55)', 'rgba(255,70,20,0.18)');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,120,30,0.9)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(130, 124); ctx.lineTo(120, 146); ctx.lineTo(131, 160); ctx.lineTo(116, 178); ctx.lineTo(126, 192); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(131, 148); ctx.lineTo(148, 157); ctx.lineTo(156, 172); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(120, 146); ctx.lineTo(104, 153); ctx.lineTo(94, 166); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,170,0.95)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(130, 124); ctx.lineTo(120, 146); ctx.lineTo(131, 160); ctx.lineTo(116, 178); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(131, 148); ctx.lineTo(148, 157); ctx.stroke();
    // 胸甲肋骨状分片
    ctx.strokeStyle = 'rgba(255,170,120,0.18)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(112, 132); ctx.quadraticCurveTo(130, 122, 150, 132); ctx.stroke();

    // 巨型肩甲（带骨刺）
    function shoulder(cx, cy, dir) {
      ctx.fillStyle = L(ctx, cx - 46 * dir, cy - 30, cx + 46 * dir, cy + 40, [[0, '#0c0507'], [0.25, '#6a1a14'], [0.48, '#b8372a'], [0.68, '#4c100e'], [0.9, '#160506'], [1, '#070203']]);
      ctx.beginPath();
      ctx.moveTo(cx - 48 * dir, cy + 26);
      ctx.quadraticCurveTo(cx - 56 * dir, cy - 24, cx + 2 * dir, cy - 36);
      ctx.quadraticCurveTo(cx + 54 * dir, cy - 22, cx + 44 * dir, cy + 28);
      ctx.quadraticCurveTo(cx, cy + 44, cx - 48 * dir, cy + 26);
      ctx.closePath(); ctx.fill();
      // 甲片高光
      ctx.strokeStyle = 'rgba(255,180,140,0.5)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(cx - 32 * dir, cy - 8); ctx.quadraticCurveTo(cx - 14 * dir, cy - 32, cx + 14 * dir, cy - 26); ctx.stroke();
      // 骨刺
      function spike(bx, by, tx, ty, bw) {
        ctx.fillStyle = L(ctx, bx - bw, by, bx + bw, by - 20, [[0, '#5a4030'], [0.45, '#e8cba0'], [0.7, '#fff0d6'], [1, '#8a6448']]);
        ctx.beginPath(); ctx.moveTo(bx - bw, by); ctx.quadraticCurveTo(bx - bw * 0.4, (by + ty) / 2, tx, ty); ctx.quadraticCurveTo(bx + bw * 0.6, (by + ty) / 2 + 4, bx + bw, by); ctx.closePath(); ctx.fill();
      }
      spike(cx - 16 * dir, cy - 26, cx - 6 * dir, cy - 70, 12 * dir);
      spike(cx - 44 * dir, cy - 2, cx - 66 * dir, cy - 34, 10 * dir);
      spike(cx + 16 * dir, cy - 28, cx + 34 * dir, cy - 56, 8 * dir);
      // 金色铆钉
      ctx.fillStyle = 'rgba(255,206,110,0.9)'; ctx.beginPath(); ctx.arc(cx - 2 * dir, cy + 10, 4, 0, 6.2832); ctx.fill();
    }
    shoulder(62, 142, -1);
    shoulder(194, 142, 1);

    // 手臂：画面左侧抬起（利爪张开），右侧握巨刃
    // 左臂
    ctx.fillStyle = L(ctx, 16, 150, 64, 250, [[0, '#0c0507'], [0.3, '#7c1f18'], [0.52, '#3f0e0c'], [1, '#090304']]);
    ctx.beginPath(); ctx.moveTo(42, 150); ctx.lineTo(72, 162); ctx.lineTo(60, 236); ctx.lineTo(26, 226); ctx.closePath(); ctx.fill();
    ctx.fillStyle = L(ctx, 10, 222, 60, 250, [[0, '#2a0d0b'], [0.4, '#8a2419'], [0.7, '#3a0e0c'], [1, '#0a0304']]);
    ctx.beginPath(); ctx.moveTo(24, 226); ctx.lineTo(58, 236); ctx.lineTo(64, 258); ctx.lineTo(30, 264); ctx.lineTo(14, 250); ctx.closePath(); ctx.fill();
    // 爪
    function claws(x, y, dir, len) {
      for (var c = -1; c <= 1; c++) {
        ctx.fillStyle = L(ctx, x, y, x + c * 14, y + len, [[0, '#3a2820'], [0.5, '#e2c8a4'], [1, '#6a4a36']]);
        ctx.beginPath(); ctx.moveTo(x + c * 13 - 5 + dir * 6, y);
        ctx.quadraticCurveTo(x + c * 17 + dir * 10, y + len * 0.55, x + c * 15 + dir * 4, y + len);
        ctx.quadraticCurveTo(x + c * 15 + dir * 2, y + len * 0.5, x + c * 13 + 5 + dir * 6, y);
        ctx.closePath(); ctx.fill();
      }
    }
    claws(40, 260, -1, 34);
    // 右臂（握巨刃）
    ctx.fillStyle = L(ctx, 196, 150, 244, 250, [[0, '#0c0507'], [0.3, '#7c1f18'], [0.52, '#3f0e0c'], [1, '#090304']]);
    ctx.beginPath(); ctx.moveTo(216, 150); ctx.lineTo(188, 162); ctx.lineTo(200, 236); ctx.lineTo(232, 226); ctx.closePath(); ctx.fill();
    ctx.fillStyle = L(ctx, 190, 222, 244, 262, [[0, '#2a0d0b'], [0.4, '#8a2419'], [0.7, '#3a0e0c'], [1, '#0a0304']]);
    ctx.beginPath(); ctx.moveTo(232, 226); ctx.lineTo(198, 236); ctx.lineTo(194, 262); ctx.lineTo(230, 266); ctx.lineTo(244, 248); ctx.closePath(); ctx.fill();
    // 巨刃（斜向右上）
    ctx.save();
    ctx.translate(226, 244); ctx.rotate(0.5);
    ctx.fillStyle = L(ctx, -12, 0, 12, 0, [[0, '#241c22'], [0.3, '#6a5a6e'], [0.5, '#d9cfe2'], [0.62, '#7c6a84'], [1, '#1c141a']]);
    ctx.beginPath(); ctx.moveTo(-11, 6); ctx.lineTo(11, 6); ctx.quadraticCurveTo(20, -70, 6, -150); ctx.lineTo(-14, -128); ctx.quadraticCurveTo(-18, -56, -11, 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,60,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, -6); ctx.lineTo(-4, -96); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,230,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(8, 2); ctx.quadraticCurveTo(15, -66, 5, -140); ctx.stroke();
    ctx.fillStyle = L(ctx, -22, 4, 22, 16, [[0, '#1c1418'], [0.5, '#8a7a90'], [1, '#140e12']]);
    rrect(ctx, -24, 4, 48, 12, 4); ctx.fill();
    ctx.restore();
    // 握刃的爪
    ctx.fillStyle = 'rgba(226,200,164,0.9)';
    [[204, 244], [212, 252], [222, 256]].forEach(function (p) { ctx.beginPath(); ctx.ellipse(p[0], p[1], 6, 4, 0.6, 0, 6.2832); ctx.fill(); });

    // 头部：带巨角的恶魔头
    // 颈部
    ctx.fillStyle = L(ctx, 108, 104, 152, 132, [[0, '#3a0d0b'], [0.5, '#170506'], [1, '#080304']]);
    ctx.fillRect(112, 106, 36, 26);
    // 头骨
    ctx.fillStyle = L(ctx, 96, 58, 166, 122, [[0, '#0c0507'], [0.25, '#7a1e17'], [0.48, '#c43a2a'], [0.66, '#6a1a15'], [0.88, '#220809'], [1, '#080304']]);
    ctx.beginPath();
    ctx.moveTo(100, 112); ctx.quadraticCurveTo(90, 72, 116, 54); ctx.quadraticCurveTo(130, 46, 144, 54);
    ctx.quadraticCurveTo(170, 72, 160, 112); ctx.quadraticCurveTo(130, 126, 100, 112); ctx.closePath(); ctx.fill();
    // 眉骨高光
    ctx.strokeStyle = 'rgba(255,190,150,0.45)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(106, 82); ctx.quadraticCurveTo(114, 70, 128, 68); ctx.stroke();
    // 巨角
    function horn(sx, sy, dir) {
      ctx.fillStyle = L(ctx, sx, sy - 20, sx + 60 * dir, sy - 70, [[0, '#3a2618'], [0.35, '#a8825a'], [0.65, '#f0d8b4'], [1, '#fff4e2']]);
      ctx.beginPath();
      ctx.moveTo(sx - 4 * dir, sy + 12);
      ctx.bezierCurveTo(sx + 4 * dir, sy - 18, sx + 44 * dir, sy - 34, sx + 74 * dir, sy - 78);
      ctx.bezierCurveTo(sx + 64 * dir, sy - 36, sx + 42 * dir, sy - 6, sx + 26 * dir, sy + 26);
      ctx.closePath(); ctx.fill();
      // 角纹
      ctx.strokeStyle = 'rgba(50,30,16,0.5)'; ctx.lineWidth = 1.8;
      for (var i = 1; i <= 4; i++) {
        var t = i / 5;
        ctx.beginPath(); ctx.moveTo(sx + (10 + 56 * t) * dir, sy - 4 - 70 * t * t - 10 * t); ctx.lineTo(sx + (4 + 66 * t) * dir, sy - 8 - 78 * t * t - 8 * t); ctx.stroke();
      }
    }
    horn(106, 68, -1);
    horn(154, 68, 1);
    // 眼窝 + 发光眼
    ctx.fillStyle = 'rgba(6,2,3,0.85)';
    ctx.beginPath(); ctx.ellipse(115, 84, 11, 6, 0.25, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(145, 84, 11, 6, -0.25, 0, 6.2832); ctx.fill();
    glowSpot(ctx, 115, 84, 16, 'rgba(255,220,90,0.95)', 'rgba(255,140,30,0.3)');
    glowSpot(ctx, 145, 84, 16, 'rgba(255,220,90,0.95)', 'rgba(255,140,30,0.3)');
    ctx.fillStyle = '#fff6cc';
    ctx.beginPath(); ctx.ellipse(115, 84, 5, 2.8, 0.3, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(145, 84, 5, 2.8, -0.3, 0, 6.2832); ctx.fill();
    // 鼻
    ctx.fillStyle = 'rgba(10,3,4,0.7)';
    ctx.beginPath(); ctx.moveTo(128, 90); ctx.lineTo(132, 100); ctx.lineTo(124, 100); ctx.closePath(); ctx.fill();
    // 嘴 + 獠牙
    ctx.fillStyle = 'rgba(8,2,3,0.9)';
    ctx.beginPath(); ctx.moveTo(110, 104); ctx.quadraticCurveTo(130, 114, 150, 104); ctx.quadraticCurveTo(130, 108, 110, 104); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f0e2c4';
    [[117, 105, 1], [124, 108, 1], [136, 108, -1], [143, 105, -1]].forEach(function (t) {
      ctx.beginPath(); ctx.moveTo(t[0] - 3.4, t[1]); ctx.lineTo(t[0], t[1] + 9); ctx.lineTo(t[0] + 3.4, t[1]); ctx.closePath(); ctx.fill();
    });
    // 下颚
    ctx.fillStyle = L(ctx, 108, 110, 152, 126, [[0, '#5a1512'], [0.5, '#2a0a0a'], [1, '#0a0304']]);
    ctx.beginPath(); ctx.moveTo(110, 114); ctx.quadraticCurveTo(130, 128, 150, 114); ctx.quadraticCurveTo(130, 122, 110, 114); ctx.closePath(); ctx.fill();
    // 头顶锯齿冠
    ctx.fillStyle = L(ctx, 110, 40, 150, 60, [[0, '#3a2618'], [0.5, '#c9a67a'], [1, '#f4e2c4']]);
    [[112, 56, 108, 38, 5], [121, 51, 120, 30, 5], [130, 49, 131, 26, 5.5], [139, 51, 142, 30, 5], [148, 56, 153, 40, 5]].forEach(function (s) {
      ctx.beginPath(); ctx.moveTo(s[0] - s[4], s[1]); ctx.lineTo(s[2], s[3]); ctx.lineTo(s[0] + s[4], s[1]); ctx.closePath(); ctx.fill();
    });

    ctx.restore();
    T2.grainOverlay(ctx, 14, 24, 228, 324, 6001, 0.15);
  }

  /* =============================== 写实道具 128x128 =============================== */
  function paintHealth(ctx, W, Hh) {
    var L = H().L, Rg = H().Rg, glowSpot = H().glowSpot;
    glowSpot(ctx, 64, 70, 60, 'rgba(255,70,70,0.30)', 'rgba(255,50,50,0.08)');
    // 玻璃瓶身（圆底烧瓶）
    function flaskPath() {
      ctx.beginPath();
      ctx.moveTo(52, 30); ctx.lineTo(76, 30); ctx.lineTo(77, 48);
      ctx.bezierCurveTo(104, 56, 106, 84, 96, 100);
      ctx.bezierCurveTo(88, 112, 40, 112, 32, 100);
      ctx.bezierCurveTo(22, 84, 24, 56, 51, 48);
      ctx.closePath();
    }
    // 瓶内药水
    ctx.save(); flaskPath(); ctx.clip();
    ctx.fillStyle = L(ctx, 0, 56, 0, 112, [[0, '#c9282c'], [0.35, '#8f1418'], [0.75, '#5a0a10'], [1, '#2c0508']]);
    ctx.fillRect(20, 58, 88, 60);
    ctx.fillStyle = 'rgba(255,120,110,0.5)';
    ctx.beginPath(); ctx.ellipse(64, 59, 30, 5, 0, 0, 6.2832); ctx.fill();
    // 液体内部透光
    ctx.fillStyle = Rg(ctx, 84, 84, 2, 84, 84, 34, [[0, 'rgba(255,130,90,0.55)'], [1, 'rgba(255,130,90,0)']]);
    ctx.fillRect(20, 50, 88, 70);
    ctx.restore();
    // 玻璃外壁与反光
    flaskPath();
    ctx.strokeStyle = 'rgba(215,232,245,0.75)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.save(); flaskPath(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(39, 66); ctx.quadraticCurveTo(31, 84, 40, 98); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(90, 62); ctx.quadraticCurveTo(97, 78, 92, 94); ctx.stroke();
    ctx.restore();
    // 瓶颈
    ctx.fillStyle = L(ctx, 52, 0, 76, 0, [[0, 'rgba(180,205,220,0.35)'], [0.45, 'rgba(240,250,255,0.55)'], [1, 'rgba(150,175,195,0.3)']]);
    ctx.fillRect(52, 25, 24, 24);
    ctx.strokeStyle = 'rgba(220,235,245,0.8)'; ctx.lineWidth = 2;
    ctx.strokeRect(52, 25, 24, 24);
    // 木塞
    ctx.fillStyle = L(ctx, 50, 8, 78, 28, [[0, '#c9975c'], [0.5, '#8a5a30'], [1, '#4a2c14']]);
    rrect(ctx, 51, 8, 26, 18, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,225,190,0.35)'; ctx.fillRect(54, 11, 20, 2.5);
    // 标签（米色羊皮纸 + 红十字）
    ctx.save();
    ctx.translate(64, 76); ctx.rotate(-0.06);
    ctx.fillStyle = L(ctx, -26, -12, 26, 12, [[0, '#e8d9b6'], [0.5, '#cbb58a'], [1, '#8f7a54']]);
    rrect(ctx, -26, -13, 52, 28, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(80,60,30,0.6)'; ctx.lineWidth = 1.4; rrect(ctx, -23, -10, 46, 22, 2); ctx.stroke();
    ctx.fillStyle = '#b02026';
    ctx.fillRect(-4, -8, 8, 18); ctx.fillRect(-11, -3, 22, 8);
    ctx.restore();
    // 瓶底阴影
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(64, 112, 34, 6, 0, 0, 6.2832); ctx.fill();
  }

  function paintAmmo(ctx, W, Hh) {
    var L = H().L, Rg = H().Rg, glowSpot = H().glowSpot;
    glowSpot(ctx, 64, 74, 58, 'rgba(255,190,80,0.22)', 'rgba(255,170,60,0.06)');
    // 弹药箱（军绿金属）
    ctx.fillStyle = L(ctx, 18, 52, 110, 112, [[0, '#68744c'], [0.35, '#4c5836'], [0.7, '#2c3520'], [1, '#161b10']]);
    rrect(ctx, 16, 56, 96, 54, 6); ctx.fill();
    ctx.fillStyle = L(ctx, 18, 40, 110, 60, [[0, '#7c8a5c'], [0.5, '#55623c'], [1, '#2a331e']]);
    rrect(ctx, 16, 44, 96, 18, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(230,240,200,0.25)'; ctx.lineWidth = 1.6; rrect(ctx, 19, 47, 90, 12, 3); ctx.stroke();
    // 锁扣
    ctx.fillStyle = L(ctx, 54, 52, 74, 70, [[0, '#ffe9a8'], [0.5, '#b88a3c'], [1, '#5a3c14']]);
    rrect(ctx, 56, 52, 16, 16, 3); ctx.fill();
    ctx.fillStyle = 'rgba(30,20,8,0.7)'; ctx.beginPath(); ctx.arc(64, 60, 3, 0, 6.2832); ctx.fill();
    // 侧面标字
    ctx.fillStyle = 'rgba(255,244,214,0.82)'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('7.62', 64, 92);
    ctx.font = '9px Georgia, serif'; ctx.fillStyle = 'rgba(255,244,214,0.55)';
    ctx.fillText('· AMMO ·', 64, 103);
    // 几发立着的子弹（箱顶后方）
    [[30, 22], [46, 14], [62, 20], [78, 12], [94, 20]].forEach(function (b, i) {
      var x = b[0], top = b[1] + 14;
      ctx.fillStyle = L(ctx, x, 0, x + 11, 0, [[0, '#7a561e'], [0.4, '#f4d488'], [0.62, '#fff0c0'], [1, '#8a6428']]);
      rrect(ctx, x, top, 11, 22, 2); ctx.fill();
      ctx.fillStyle = L(ctx, x, 0, x + 11, 0, [[0, '#8a6428'], [0.42, '#ffd98a'], [0.62, '#fff3cf'], [1, '#a07a36']]);
      ctx.beginPath(); ctx.moveTo(x, top + 1); ctx.quadraticCurveTo(x + 5.5, top - 15, x + 11, top + 1); ctx.closePath(); ctx.fill();
    });
    // 底部阴影
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(64, 112, 48, 6, 0, 0, 6.2832); ctx.fill();
  }

  function paintShotgunPickup(ctx, W, Hh) {
    var L = H().L, glowSpot = H().glowSpot;
    glowSpot(ctx, 64, 60, 56, 'rgba(120,170,255,0.22)', 'rgba(90,140,255,0.06)');
    ctx.save();
    ctx.translate(62, 62); ctx.rotate(-0.46);
    // 枪托（胡桃木）
    ctx.fillStyle = L(ctx, -10, 26, 14, 72, [[0, '#8a5a30'], [0.4, '#5a3418'], [0.75, '#3a2010'], [1, '#1c0f08']]);
    ctx.beginPath(); ctx.moveTo(-9, 24); ctx.lineTo(11, 24); ctx.quadraticCurveTo(22, 44, 26, 70); ctx.lineTo(-4, 70); ctx.quadraticCurveTo(-12, 50, -9, 24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,160,0.28)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-4, 30); ctx.quadraticCurveTo(-2, 48, 4, 64); ctx.stroke();
    // 机匣
    ctx.fillStyle = L(ctx, -12, 0, 12, 0, [[0, '#1c2028'], [0.35, '#6d7788'], [0.55, '#aeb9cc'], [0.75, '#3a4150'], [1, '#10131a']]);
    rrect(ctx, -11, 6, 22, 22, 4); ctx.fill();
    // 枪管
    ctx.fillStyle = L(ctx, -12, -52, 8, -52, [[0, '#1a1e26'], [0.3, '#707b90'], [0.5, '#c9d4e8'], [0.72, '#4a5262'], [1, '#0e1117']]);
    rrect(ctx, -11, -54, 16, 62, 3); ctx.fill();
    ctx.fillStyle = 'rgba(6,8,12,0.75)'; rrect(ctx, -5, -52, 4, 56, 2); ctx.fill();
    // 枪口
    ctx.fillStyle = '#0a0c10'; ctx.beginPath(); ctx.ellipse(-3, -53, 8, 2.6, 0, 0, 6.2832); ctx.fill();
    // 护木（木）
    ctx.fillStyle = L(ctx, -16, -14, 14, -14, [[0, '#3a2210'], [0.35, '#9a6636'], [0.55, '#6a4220'], [1, '#2a180c']]);
    rrect(ctx, -15, -16, 24, 32, 5); ctx.fill();
    for (var i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(20,10,4,0.45)'; ctx.fillRect(-13, -11 + i * 7, 20, 1.6); }
    // 扳机护圈
    ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 32, 8, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.restore();
  }

  function paintKey(ctx, W, Hh) {
    var L = H().L, Rg = H().Rg, glowSpot = H().glowSpot;
    glowSpot(ctx, 64, 62, 56, 'rgba(255,210,100,0.35)', 'rgba(255,180,60,0.08)');
    ctx.save();
    ctx.translate(60, 66); ctx.rotate(0.5);
    // 钥匙柄（花纹环）
    ctx.fillStyle = L(ctx, -22, -40, 22, -6, [[0, '#4a3212'], [0.3, '#c9963c'], [0.55, '#ffe9a8'], [0.75, '#b8862a'], [1, '#3a2610']]);
    ctx.beginPath(); ctx.arc(0, -34, 20, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(20,12,6,0.92)';
    // 三叶草形镂空
    [[0, -46, 5.5], [-8, -32, 5.5], [8, -32, 5.5]].forEach(function (h) { ctx.beginPath(); ctx.arc(h[0], h[1], h[2], 0, 6.2832); ctx.fill(); });
    ctx.fillStyle = 'rgba(255,245,200,0.65)';
    ctx.beginPath(); ctx.ellipse(-8, -44, 6, 3, -0.7, 0, 6.2832); ctx.fill();
    // 环柄圈
    ctx.fillStyle = L(ctx, -24, -16, 24, -2, [[0, '#8a6428'], [0.5, '#d9a743'], [1, '#3a2610']]);
    rrect(ctx, -18, -18, 36, 11, 5); ctx.fill();
    // 杆
    ctx.fillStyle = L(ctx, -4, -8, 4, -8, [[0, '#3a2610'], [0.35, '#e0b04a'], [0.55, '#ffe9a8'], [0.75, '#a87c2c'], [1, '#3a2610']]);
    rrect(ctx, -4, -8, 8, 78, 3); ctx.fill();
    // 齿
    rrect(ctx, 2, 44, 18, 9, 2); ctx.fill();
    rrect(ctx, 2, 58, 13, 9, 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,245,200,0.55)'; ctx.fillRect(-1, 0, 2, 62);
    ctx.restore();
  }

  function paintTorch(ctx, W, Hh) {
    var L = H().L, glowSpot = H().glowSpot;
    // 铁制火盆支架
    ctx.fillStyle = L(ctx, 24, 0, 48, 0, [[0, '#14131a'], [0.4, '#6a6878'], [0.55, '#9a98a8'], [0.75, '#3a3844'], [1, '#0e0d12']]);
    ctx.beginPath(); ctx.moveTo(33, 214); ctx.lineTo(63, 214); ctx.lineTo(56, 146); ctx.lineTo(40, 146); ctx.closePath(); ctx.fill();
    ctx.fillStyle = L(ctx, 14, 136, 82, 152, [[0, '#14131a'], [0.3, '#6a6878'], [0.5, '#b0aec0'], [0.72, '#3a3844'], [1, '#0e0d12']]);
    ctx.beginPath(); ctx.ellipse(48, 146, 30, 12, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = L(ctx, 20, 226, 76, 238, [[0, '#2a2833'], [0.5, '#7a7888'], [1, '#121117']]);
    ctx.beginPath(); ctx.ellipse(48, 232, 26, 9, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#0c0b10'; ctx.beginPath(); ctx.ellipse(48, 142, 23, 7, 0, 0, 6.2832); ctx.fill();
    // 火焰（多层径向渐变）
    glowSpot(ctx, 48, 104, 86, 'rgba(255,170,70,0.55)', 'rgba(255,100,30,0.18)');
    ctx.fillStyle = L(ctx, 0, 34, 0, 140, [[0, 'rgba(255,236,150,0.95)'], [0.3, 'rgba(255,170,60,0.95)'], [0.65, 'rgba(230,90,30,0.9)'], [1, 'rgba(120,30,10,0.85)']]);
    ctx.beginPath();
    ctx.moveTo(48, 30);
    ctx.bezierCurveTo(60, 56, 76, 74, 72, 104); ctx.bezierCurveTo(70, 126, 60, 140, 48, 140);
    ctx.bezierCurveTo(36, 140, 26, 126, 24, 104); ctx.bezierCurveTo(20, 74, 38, 58, 48, 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = L(ctx, 0, 70, 0, 140, [[0, 'rgba(255,250,220,0.95)'], [0.5, 'rgba(255,220,120,0.9)'], [1, 'rgba(255,150,50,0.35)']]);
    ctx.beginPath();
    ctx.moveTo(48, 66); ctx.bezierCurveTo(56, 84, 62, 100, 58, 120); ctx.bezierCurveTo(56, 134, 42, 136, 38, 122); ctx.bezierCurveTo(34, 102, 42, 86, 48, 66); ctx.closePath(); ctx.fill();
  }

  function paintOrb(cA, cB, core) {
    return function (ctx, W, Hh) {
      var Rg = H().Rg, glowSpot = H().glowSpot;
      glowSpot(ctx, 64, 64, 62, cA, cB);
      ctx.fillStyle = Rg(ctx, 58, 58, 2, 64, 64, 36, [[0, '#ffffff'], [0.3, core], [0.7, cA], [1, 'rgba(0,0,0,0)']]);
      ctx.beginPath(); ctx.arc(64, 64, 34, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(64, 64, 44, 14, -0.5, 0, 6.2832); ctx.stroke();
    };
  }

  function build() {
    var T2 = H();
    return {
      knight: [T2.texFrom(192, 288, function (c, w, h) { paintKnight(c, w, h, 0); }), T2.texFrom(192, 288, function (c, w, h) { paintKnight(c, w, h, 1); })],
      mage: [T2.texFrom(192, 288, function (c, w, h) { paintMage(c, w, h, 0); }), T2.texFrom(192, 288, function (c, w, h) { paintMage(c, w, h, 1); })],
      boss: [T2.texFrom(256, 352, paintBoss)],
      health: T2.texFrom(128, 128, paintHealth),
      ammo: T2.texFrom(128, 128, paintAmmo),
      shotgun: T2.texFrom(128, 128, paintShotgunPickup),
      key: T2.texFrom(128, 128, paintKey),
      torch: T2.texFrom(96, 240, paintTorch),
      fireball: T2.texFrom(128, 128, paintOrb('rgba(255,150,40,0.95)', 'rgba(255,70,10,0.25)', '#ffe9a8')),
      bolt: T2.texFrom(128, 128, paintOrb('rgba(120,190,255,0.95)', 'rgba(60,90,255,0.25)', '#f0f6ff')),
      spark: T2.texFrom(128, 128, function (ctx, W, Hh) {
        var Rg = H().Rg, glowSpot = H().glowSpot;
        glowSpot(ctx, 64, 64, 62, 'rgba(255,220,140,0.95)', 'rgba(255,140,30,0.25)');
        ctx.fillStyle = Rg(ctx, 64, 64, 0, 64, 64, 28, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,240,190,0.85)'], [1, 'rgba(255,200,90,0)']]);
        ctx.beginPath(); ctx.arc(64, 64, 28, 0, 6.2832); ctx.fill();
        /* 余烬火星：中心亮核 + 四道短细星芒（长度收短、半透明），不再是大号十字星 */
        var gl = ctx.createLinearGradient(0, 28, 0, 100);
        gl.addColorStop(0, 'rgba(255,236,190,0.75)'); gl.addColorStop(0.5, 'rgba(255,190,90,0.9)'); gl.addColorStop(1, 'rgba(255,120,40,0.55)');
        ctx.strokeStyle = gl; ctx.lineCap = 'round';
        for (var i = 0; i < 4; i++) {
          var a = i * Math.PI / 2 + 0.35, L1 = (i % 2 ? 20 : 26);
          ctx.lineWidth = (i % 2 ? 2.6 : 3.2);
          ctx.beginPath(); ctx.moveTo(64 - Math.cos(a) * L1, 64 - Math.sin(a) * L1); ctx.lineTo(64 + Math.cos(a) * L1, 64 + Math.sin(a) * L1); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,250,235,0.95)'; ctx.beginPath(); ctx.arc(64, 64, 7.5, 0, 6.2832); ctx.fill();
      })
    };
  }

  RB.Sprites = { build: build };
})();
