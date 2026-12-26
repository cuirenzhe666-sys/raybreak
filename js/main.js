/* Raybreak · 启动、界面切换、设置、主循环 */
(function () {
  'use strict';
  var RB = window.RB;
  var $ = function (id) { return document.getElementById(id); };

  /* 画质档：内部分辨率 = 画布像素 × scale（上限 MAX_PIXELS 像素总量），不再固定低分辨率 */
  var QUALITY = {
    low: { scale: 0.5, bilinear: true, label: '低' },
    mid: { scale: 0.75, bilinear: true, label: '中' },
    high: { scale: 1, bilinear: true, label: '高' }
  };
  var MAX_PIXELS = 2400000;
  var SENS_MIN = 0.15, SENS_MAX = 1.5, SENS_DEF = 0.55;
  var DEF_SETTINGS = { quality: 'high', sens: SENS_DEF, volume: 0.7, _v: 3 };
  var rawSettings = null;
  try { rawSettings = JSON.parse(localStorage.getItem('raybreak.settings') || 'null'); } catch (e) { rawSettings = null; }
  var settings = load('raybreak.settings', DEF_SETTINGS);
  if (!QUALITY[settings.quality]) settings.quality = 'high';
  var oldVer = rawSettings && typeof rawSettings === 'object' ? rawSettings._v : 3;
  if (oldVer !== 2 && oldVer !== 3 && settings.quality === 'mid') settings.quality = 'high';  /* 旧版“中(640×360)”自动升级到高清档 */
  if (oldVer !== 3) {
    /* 第二版：默认灵敏度减半并把上限收窄；旧设置里的 sens 同步折半，避免老玩家仍觉得太快 */
    if (rawSettings && typeof rawSettings === 'object' && rawSettings.sens !== undefined) {
      settings.sens = clampNum(rawSettings.sens, 0.3, 2.5, 1) * 0.5;
    }
    settings._v = 3;
  }
  settings.sens = clampNum(settings.sens, SENS_MIN, SENS_MAX, SENS_DEF);
  settings.volume = clampNum(settings.volume, 0, 1, 0.7);

  var best = load('raybreak.best', null);

  function load(key, def) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return JSON.parse(JSON.stringify(def));
      var o = JSON.parse(raw);
      if (def && typeof def === 'object') { var r = JSON.parse(JSON.stringify(def)); for (var k in o) r[k] = o[k]; return r; }
      return o;
    } catch (e) { return JSON.parse(JSON.stringify(def)); }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { } }
  function clampNum(v, a, b, def) { v = Number(v); if (!isFinite(v)) return def; return v < a ? a : (v > b ? b : v); }
  function fmtTime(sec) { sec = Math.max(0, Math.floor(sec)); var m = Math.floor(sec / 60), s = sec % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }

  var canvas, ctx, renderer, tex, game, input, audio;
  var curScreen = 'scr-loading';
  var last = 0, started = false;
  var settingsReturn = 'scr-title';

  function showScreen(id) {
    curScreen = id;
    var list = document.querySelectorAll('.screen');
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) list[i].classList.add('show'); else list[i].classList.remove('show');
    }
    var touchEl = $('touch');
    if (touchEl) touchEl.classList.toggle('on', !!(id === null && input && input.isTouch));
    if (id === null) { /* 全部隐藏 */ }
  }

  function targetSize() {
    var stage = $('stage');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var dw = Math.max(320, Math.round((stage.clientWidth || 1280) * dpr));
    var dh = Math.max(180, Math.round((stage.clientHeight || 720) * dpr));
    var q = QUALITY[settings.quality] || QUALITY.high;
    var w = Math.max(320, Math.round(dw * q.scale / 2) * 2), h = Math.max(180, Math.round(dh * q.scale / 2) * 2);
    if (w * h > MAX_PIXELS) { var k = Math.sqrt(MAX_PIXELS / (w * h)); w = Math.round(w * k / 2) * 2; h = Math.round(h * k / 2) * 2; }
    return { w: w, h: h, bilinear: q.bilinear };
  }
  function makeRenderer() {
    var t = targetSize();
    return new RB.Renderer(t.w, t.h, { bilinear: t.bilinear });
  }

  var resizeTimer = 0;
  function resize() {
    if (!canvas) return;
    var stage = $('stage');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(320, Math.round(stage.clientWidth * dpr)), h = Math.max(180, Math.round(stage.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (renderer && game) {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        if (!renderer || !game) return;
        var t = targetSize();
        if (Math.abs(t.w - renderer.w) > 8 || Math.abs(t.h - renderer.h) > 8) { renderer = makeRenderer(); game.renderer = renderer; }
      }, 180);
    }
  }

  function blur() {
    if (!canvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (renderer.w === canvas.width && renderer.h === canvas.height) ctx.drawImage(renderer.canvas, 0, 0);
    else ctx.drawImage(renderer.canvas, 0, 0, canvas.width, canvas.height);
  }

  /* ---------------- 流程控制 ---------------- */
  function startRun() {
    if (audio) { audio.init(); audio.resume(); audio.setVolume(settings.volume); audio.startDrone(); }
    hideAll();
    game.newGame();
    input.requestLock();
  }
  function hideAll() { curScreen = null; var l = document.querySelectorAll('.screen'); for (var i = 0; i < l.length; i++) l[i].classList.remove('show'); var tc = $('touch'); if (tc) tc.classList.toggle('on', !!(input && input.isTouch)); }

  function goTitle() {
    hideAll();
    input.exitLock();
    game.state = 'title';
    if (audio) audio.stopDrone();
    refreshBest();
    showScreen('scr-title');
  }

  function onStateChange(state) {
    if (state === 'playing') { hideAll(); return; }
    if (state === 'paused') {
      input.exitLock();
      $('pause-sub').textContent = game.lvl.name + ' · 已用时 ' + fmtTime(game.run.time);
      showScreen('scr-pause');
    } else if (state === 'dead') {
      input.exitLock();
      if (audio) audio.stopDrone();
      $('dead-sub').textContent = game.lvl.name + ' · 被 ' + (game.run.kills ? '地牢守卫' : '黑暗') + ' 击倒';
      fillStats($('dead-stats'), [
        ['到达关卡', game.lvl.name, 1], ['存活时间', fmtTime(game.run.time), 0],
        ['本局击杀', String(game.run.kills), 0], ['本局得分', String(game.run.score), 1],
        ['剩余生命', '0', 0], ['本次射击', String(game.run.shots), 0]
      ]);
      showScreen('scr-dead');
    } else if (state === 'levelclear') {
      input.exitLock();
      $('clear-title').textContent = game.lvl.name + ' — 完成';
      var acc = game.run.levelShots ? Math.round(game.run.levelHits / game.run.levelShots * 100) : 0;
      fillStats($('clear-stats'), [
        ['本层用时', fmtTime(game.run.levelTime), 0], ['本层击杀', game.run.levelKills + ' / ' + game.totalEnemies, 0],
        ['命中率', acc + '%', 0], ['当前得分', String(game.run.score), 1],
        ['当前生命', Math.ceil(game.player.hp) + ' / ' + game.player.maxHp, 0], ['累计时间', fmtTime(game.run.time), 0]
      ]);
      showScreen('scr-clear');
    } else if (state === 'victory') {
      input.exitLock();
      var acc2 = game.run.shots ? Math.round(game.run.hits / game.run.shots * 100) : 0;
      fillStats($('victory-stats'), [
        ['通关用时', fmtTime(game.run.time), 0], ['击杀总数', String(game.run.kills), 0],
        ['命中率', acc2 + '%', 0], ['死亡次数', String(game.run.deaths), 0],
        ['总得分', String(game.run.score), 1], ['难度评价', game.run.score >= 4400 ? '深渊征服者' : (game.run.score >= 3600 ? '回廊老兵' : '幸存者'), 0]
      ]);
      var isBest = false;
      if (!best || game.run.score > best.score) { best = { score: game.run.score, time: Math.round(game.run.time), date: Date.now() }; save('raybreak.best', best); isBest = true; }
      $('victory-best').textContent = isBest ? '★ 新纪录！最高分 ' + best.score : '历史最高分 ' + best.score + ' · ' + fmtTime(best.time);
      showScreen('scr-victory');
    }
  }
  function fillStats(el, rows) {
    var h = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      h += '<div class="stat' + (r[2] ? ' hl' : '') + '"><span class="k">' + esc(r[0]) + '</span><span class="v">' + esc(r[1]) + '</span></div>';
    }
    el.innerHTML = h;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function refreshBest() {
    var el = $('title-best');
    if (!el) return;
    el.textContent = best ? ('历史最佳：' + best.score + ' 分 · 用时 ' + fmtTime(best.time)) : '';
  }

  /* ---------------- 设置界面 ---------------- */
  function syncSettings() {
    $('set-quality').value = settings.quality;
    $('set-sens').value = settings.sens; $('out-sens').textContent = Number(settings.sens).toFixed(2);
    $('set-vol').value = settings.volume; $('out-vol').textContent = Math.round(settings.volume * 100) + '%';
  }
  function applySettings() {
    save('raybreak.settings', settings);
    if (input) input.sens = settings.sens;
    if (audio) audio.setVolume(settings.volume);
  }

  /* ---------------- 主循环 ---------------- */
  function frame(now) {
    requestAnimationFrame(frame);
    if (!game) return;
    var dt = (now - last) / 1000; last = now;
    if (!(dt > 0) || dt > 0.1) dt = 0.016;

    if (game.state === 'playing') {
      var inp = input.peek();
      game.update(dt, inp);
      input.endFrame();
      try { game.render(); blur(); RB.Hud.draw(ctx, canvas.width, canvas.height, game, { mapHeld: inp.mapHeld }); }
      catch (err) { console.error(err); }
    } else if (game.state === 'title') {
      game.time += dt;
      try { game.renderTitle(); blur(); } catch (err) { console.error(err); }
    } else if (game.state === 'paused' || game.state === 'levelclear') {
      /* 冻结画面，DOM 覆盖层负责显示 */
    }
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    canvas = $('game'); ctx = canvas.getContext('2d', { alpha: false });
    audio = RB.audio;
    resize();
    window.addEventListener('resize', resize);
    showScreen('scr-loading');

    setTimeout(function () {
      try {
        tex = RB.Textures.build();
      } catch (err) {
        console.error(err);
        $('scr-loading').querySelector('.loading-text').textContent = '材质生成失败：' + err.message;
        return;
      }
      renderer = makeRenderer();
      game = new RB.Game(tex, renderer, audio);
      game.best = best;
      game.onStateChange = onStateChange;
      RB.game = game;

      input = new RB.Input(canvas, {
        onCanvasClick: function () { if (game.state === 'playing' && !input.locked && !input.isTouch) input.requestLock(); },
        onLockChange: function (locked) {
          if (locked) { input.hadLock = true; if (audio) audio.resume(); }
          else if (game.state === 'playing' && !input.isTouch && input.hadLock) { input.hadLock = false; game.pause(); }
        },
        onPauseKey: function () {
          if (game.state === 'playing') game.pause();
          else if (game.state === 'paused') resumeGame();
        },
        onWheel: function (dir) {
          if (game.state !== 'playing') return;
          var p = game.player;
          if (p.weapon === 'pistol' && p.hasShotgun && dir > 0) input.switchTo = 'shotgun';
          else if (p.weapon === 'shotgun' && dir < 0) input.switchTo = 'pistol';
        }
      });
      input.sens = settings.sens;
      RB.input = input;
      RB.app = { game: game, input: input, settings: settings, getRenderer: function () { return renderer; }, startRun: startRun };

      /* 按钮绑定 */
      $('btn-start').addEventListener('click', function () { if (audio) audio.uiClick(); startRun(); });
      $('btn-help').addEventListener('click', function () { settingsReturn = 'scr-title'; showScreen('scr-help'); });
      $('btn-help-back').addEventListener('click', function () { showScreen(settingsReturn); });
      $('btn-settings').addEventListener('click', function () { settingsReturn = 'scr-title'; syncSettings(); showScreen('scr-settings'); });
      $('btn-settings-back').addEventListener('click', function () {
        settingsReturn = (game.state === 'paused') ? 'scr-pause' : 'scr-title';
        showScreen(settingsReturn);
      });
      $('btn-pause-settings').addEventListener('click', function () { settingsReturn = 'scr-pause'; syncSettings(); showScreen('scr-settings'); });
      $('btn-resume').addEventListener('click', resumeGame);
      $('btn-restart-level').addEventListener('click', function () { hideAll(); game.retry(); input.requestLock(); });
      $('btn-quit').addEventListener('click', goTitle);
      $('btn-retry').addEventListener('click', function () { hideAll(); game.retry(); input.requestLock(); });
      $('btn-dead-quit').addEventListener('click', goTitle);
      $('btn-next').addEventListener('click', function () { hideAll(); game.nextLevel(); input.requestLock(); });
      $('btn-clear-quit').addEventListener('click', goTitle);
      $('btn-again').addEventListener('click', function () { startRun(); });
      $('btn-victory-quit').addEventListener('click', goTitle);

      $('set-quality').addEventListener('change', function (e) {
        settings.quality = e.target.value;
        renderer = makeRenderer(); game.renderer = renderer;
        applySettings();
      });
      $('set-sens').addEventListener('input', function (e) { settings.sens = clampNum(e.target.value, SENS_MIN, SENS_MAX, SENS_DEF); $('out-sens').textContent = Number(settings.sens).toFixed(2); applySettings(); });
      $('set-vol').addEventListener('input', function (e) { settings.volume = clampNum(e.target.value, 0, 1, 0.7); $('out-vol').textContent = Math.round(settings.volume * 100) + '%'; applySettings(); });

      /* 触摸控制 */
      setupTouch();

      /* 切到后台自动暂停 */
      document.addEventListener('visibilitychange', function () { if (document.hidden && game.state === 'playing') game.pause(); });
      window.addEventListener('blur', function () { if (game.state === 'playing' && !input.isTouch) game.pause(); });

      refreshBest();
      showScreen('scr-title');
      last = performance.now();
      requestAnimationFrame(frame);
      started = true;
    }, 30);
  }

  function resumeGame() {
    if (game.state !== 'paused') return;
    if (audio) { audio.resume(); audio.startDrone(); }
    hideAll();
    game.resume();
    input.requestLock();
  }

  function setupTouch() {
    var stick = $('stick'), knob = $('knob');
    if (!stick) return;
    var active = -1;
    function setKnob(dx, dy) { knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }
    stick.addEventListener('pointerdown', function (e) {
      e.preventDefault(); active = e.pointerId; try { stick.setPointerCapture(active); } catch (err) { }
      move(e);
    });
    function move(e) {
      var r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var dx = e.clientX - cx, dy = e.clientY - cy, max = r.width * 0.32, d = Math.sqrt(dx * dx + dy * dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      setKnob(dx, dy);
      input.setStick(dx / max, dy / max);
    }
    stick.addEventListener('pointermove', function (e) { if (e.pointerId === active) { e.preventDefault(); move(e); } });
    function up(e) { if (e.pointerId === active) { active = -1; setKnob(0, 0); input.setStick(0, 0); } }
    stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);

    var fire = $('btnFire');
    fire.addEventListener('pointerdown', function (e) { e.preventDefault(); input.touchFire(true); });
    fire.addEventListener('pointerup', function (e) { e.preventDefault(); input.touchFire(false); });
    fire.addEventListener('pointercancel', function () { input.touchFire(false); });
    $('btnE').addEventListener('pointerdown', function (e) { e.preventDefault(); input.touchInteract(); });
    $('btnSw').addEventListener('pointerdown', function (e) { e.preventDefault(); input.touchSwitch(); });

    /* 移动端：开始按钮不请求鼠标锁定，进入后显示触摸 UI */
    canvas.addEventListener('pointerdown', function () {
      if (game.state === 'playing' && input.isTouch) { var tc = $('touch'); if (tc) tc.classList.add('on'); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
