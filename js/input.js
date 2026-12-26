/* Raybreak · 输入（键盘 / 鼠标指针锁定 / 触摸） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});

  function Input(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks || {};
    this.keys = Object.create(null);
    this.mouseDX = 0; this.mouseDY = 0;
    this.fireHeld = false; this.firePressed = false;
    this.interactPressed = false;
    this.switchTo = null;
    this.sens = 1;
    this.locked = false;
    this.mapHeld = false;
    this.touchMoveX = 0; this.touchMoveY = 0;
    this.touchLookId = -1; this.touchLastX = 0; this.touchLastY = 0;
    this.isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this._bind();
  }

  Input.prototype._bind = function () {
    var self = this;
    var canvas = this.canvas;
    window.addEventListener('keydown', function (e) {
      var c = e.code;
      if (c === 'Tab' || c === 'Space' || c.indexOf('Arrow') === 0 || c === 'PageUp' || c === 'PageDown') e.preventDefault();
      if (e.repeat) { self.keys[c] = true; return; }
      self.keys[c] = true;
      if (c === 'KeyE') self.interactPressed = true;
      else if (c === 'Digit1') self.switchTo = 'pistol';
      else if (c === 'Digit2') self.switchTo = 'shotgun';
      else if (c === 'Digit3') self.switchTo = 'repeater';
      else if (c === 'Digit4') self.switchTo = 'staff';
      else if (c === 'Digit5') self.switchTo = 'mortar';
      else if (c === 'Tab') self.mapHeld = true;
      else if (c === 'KeyP') { if (self.hooks.onPauseKey) self.hooks.onPauseKey(); }
      else if (c === 'Escape') { if (self.hooks.onPauseKey) self.hooks.onPauseKey(); }
    });
    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
      if (e.code === 'Tab') self.mapHeld = false;
    });
    window.addEventListener('blur', function () { self.keys = Object.create(null); self.fireHeld = false; self.mapHeld = false; });

    /* 鼠标 */
    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      if (self.hooks.onCanvasClick) self.hooks.onCanvasClick();
      if (self.locked) { self.fireHeld = true; self.firePressed = true; }
    });
    window.addEventListener('mouseup', function (e) { if (e.button === 0) self.fireHeld = false; });
    document.addEventListener('mousemove', function (e) {
      if (!self.locked) return;
      var mx = e.movementX || 0, my = e.movementY || 0;
      if (Math.abs(mx) > 400 || Math.abs(my) > 400) return; // 过滤偶发跳变
      self.mouseDX += mx; self.mouseDY += my;
    });
    document.addEventListener('pointerlockchange', function () {
      self.locked = document.pointerLockElement === canvas;
      if (!self.locked) { self.fireHeld = false; }
      if (self.hooks.onLockChange) self.hooks.onLockChange(self.locked);
    });
    document.addEventListener('pointerlockerror', function () { if (self.hooks.onLockChange) self.hooks.onLockChange(false); });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (self.hooks.onWheel) self.hooks.onWheel(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* 触摸视角（在画布角落区域外拖动） */
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      if (self.touchLookId === -1) {
        // 左半屏下半部留给摇杆，由摇杆 DOM 自行处理；其余区域拖动看视角
        if (e.clientX - canvas.getBoundingClientRect().left < canvas.clientWidth * 0.42 && e.clientY - canvas.getBoundingClientRect().top > canvas.clientHeight * 0.45) return;
        self.touchLookId = e.pointerId; self.touchLastX = e.clientX; self.touchLastY = e.clientY;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'touch' || e.pointerId !== self.touchLookId) return;
      var dx = e.clientX - self.touchLastX; self.touchLastX = e.clientX;
      var dy = e.clientY - self.touchLastY; self.touchLastY = e.clientY;
      self.mouseDX += dx * 2.4; self.mouseDY += dy * 2.4;
    });
    var endLook = function (e) { if (e.pointerId === self.touchLookId) self.touchLookId = -1; };
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);
  };

  Input.prototype.requestLock = function () {
    if (this.locked || this.isTouch) return;
    try {
      var r = this.canvas.requestPointerLock();
      if (r && r.catch) r.catch(function () { });
    } catch (e) { }
  };
  Input.prototype.exitLock = function () { if (document.pointerLockElement === this.canvas) { try { document.exitPointerLock(); } catch (e) { } } };

  /* 触摸按钮接口 */
  Input.prototype.touchFire = function (down) { this.fireHeld = down; if (down) this.firePressed = true; };
  Input.prototype.touchInteract = function () { this.interactPressed = true; };
  Input.prototype.touchSwitch = function () { if (this.hooks.onWheel) this.hooks.onWheel(1); };
  Input.prototype.setStick = function (x, y) { this.touchMoveX = x; this.touchMoveY = y; };

  /* 每帧取一次输入快照 */
  Input.prototype.peek = function () {
    var k = this.keys;
    var fwd = !!(k.KeyW || k.ArrowUp), back = !!(k.KeyS || k.ArrowDown);
    var left = !!(k.KeyA), right = !!(k.KeyD);
    var turnKey = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0);
    // 触摸：摇杆 y 负为前进
    if (Math.abs(this.touchMoveY) > 0.15) { fwd = fwd || this.touchMoveY < 0; back = back || this.touchMoveY > 0; }
    if (Math.abs(this.touchMoveX) > 0.15) { right = right || this.touchMoveX > 0; left = left || this.touchMoveX < 0; }
    return {
      fwd: fwd, back: back, left: left, right: right,
      turnX: this.mouseDX, turnY: this.mouseDY,
      turnKey: turnKey, turnKeyY: (k.PageDown ? 1 : 0) - (k.PageUp ? 1 : 0),
      fireHeld: this.fireHeld, firePressed: this.firePressed,
      interactPressed: this.interactPressed,
      switchTo: this.switchTo, mapHeld: this.mapHeld,
      sprint: !!(k.ShiftLeft || k.ShiftRight) || Math.abs(this.touchMoveY) > 0.92,
      sens: this.sens
    };
  };
  Input.prototype.endFrame = function () {
    this.mouseDX = 0; this.mouseDY = 0;
    this.firePressed = false; this.interactPressed = false; this.switchTo = null;
  };

  RB.Input = Input;
})();
