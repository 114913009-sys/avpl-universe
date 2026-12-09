(function () {
  'use strict';

  const touchLayout = matchMedia('(any-pointer: coarse), (max-width: 760px)');
  const directions = [
    ['up', '↑', '向前', '向上看'],
    ['left', '←', '向左移動', '向左看'],
    ['right', '→', '向右移動', '向右看'],
    ['down', '↓', '向後', '向下看'],
  ];

  function makePad(label, labelIndex, canUse, onInput) {
    const pad = document.createElement('div');
    pad.className = 'avpl-pad';
    pad.setAttribute('role', 'group');
    pad.setAttribute('aria-label', label);
    pad.innerHTML = `<span class="avpl-pad-label" aria-hidden="true">${label}</span>` +
      directions.map(([direction, arrow, ...names]) =>
        `<button type="button" data-direction="${direction}" aria-label="${names[labelIndex]}">${arrow}</button>`
      ).join('');

    let pointer = null;
    let direction = '';
    let pulseUntil = 0;
    let sampled = false;

    function select(next) {
      if (next === direction) return;
      direction = next;
      sampled = false;
      pad.dataset.active = next;
      if (next) onInput();
    }

    function aim(event) {
      const rect = pad.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      if (Math.max(Math.abs(x), Math.abs(y)) < rect.width / 6) select('');
      else if (Math.abs(x) > Math.abs(y)) select(x < 0 ? 'left' : 'right');
      else select(y < 0 ? 'up' : 'down');
    }

    function clear() {
      const id = pointer;
      pointer = null;
      pulseUntil = 0;
      select('');
      if (id !== null && pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    }

    pad.addEventListener('pointerdown', event => {
      if (!canUse() || pointer !== null || event.button !== 0) return;
      event.preventDefault();
      pulseUntil = 0;
      pointer = event.pointerId;
      pad.setPointerCapture(pointer);
      aim(event);
    });
    pad.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer) return;
      if (canUse()) aim(event);
      else clear();
    });
    function pulse(next) {
      select(next);
      pulseUntil = performance.now() + 160;
    }

    pad.addEventListener('pointerup', event => {
      if (event.pointerId !== pointer) return;
      const tap = !sampled && canUse() ? direction : '';
      clear();
      if (tap) pulse(tap);
    });
    for (const name of ['pointercancel', 'lostpointercapture']) {
      pad.addEventListener(name, event => {
        if (event.pointerId === pointer) clear();
      });
    }
    pad.addEventListener('click', event => {
      const button = event.target.closest('[data-direction]');
      if (!button || event.detail !== 0 || pointer !== null || !canUse()) return;
      pulse(button.dataset.direction);
    });
    pad.addEventListener('contextmenu', event => event.preventDefault());

    return {
      element: pad,
      clear,
      read(now) {
        if (pulseUntil && now >= pulseUntil && sampled) clear();
        sampled = Boolean(direction);
        return direction;
      },
    };
  }

  window.createAvplTouchControls = function ({canvas, canExplore, cancelAuto, rotate, noteInput}) {
    const controls = document.createElement('div');
    controls.id = 'avplTouchControls';
    controls.hidden = true;
    controls.setAttribute('data-bt-skip', '');
    const canUse = () => touchLayout.matches && canExplore() && !document.hidden;
    const movePad = makePad('移動', 0, canUse, cancelAuto);
    const lookPad = makePad('視角', 1, canUse, cancelAuto);
    controls.append(movePad.element, lookPad.element);
    canvas.after(controls);

    let drag = null;
    function clearDrag() {
      const id = drag?.id;
      drag = null;
      if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    function clear() {
      movePad.clear();
      lookPad.clear();
      clearDrag();
    }

    canvas.addEventListener('pointerdown', event => {
      if (!canUse() || drag || event.pointerType === 'mouse' || event.button !== 0) return;
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
      canvas.setPointerCapture(drag.id);
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id) return;
      if (!canUse()) { clearDrag(); return; }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!dx && !dy) return;
      cancelAuto();
      noteInput();
      rotate(dx, dy);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(name, event => {
        if (event.pointerId === drag?.id) clearDrag();
      });
    }

    function applyLayout() {
      document.documentElement.classList.toggle('avpl-touch', touchLayout.matches);
      clear();
    }
    touchLayout.addEventListener('change', applyLayout);
    addEventListener('blur', clear);
    addEventListener('pagehide', clear);
    addEventListener('resize', clear);
    document.addEventListener('visibilitychange', clear);
    applyLayout();

    return {
      get enabled() { return touchLayout.matches; },
      get blocked() { return touchLayout.matches && !canExplore(); },
      move: '',
      look: '',
      update() {
        const available = canUse();
        if (controls.hidden === available) controls.hidden = !available;
        if (!available) clear();
        const now = performance.now();
        this.move = movePad.read(now);
        this.look = lookPad.read(now);
        if (this.move || this.look) noteInput();
      },
    };
  };
})();
