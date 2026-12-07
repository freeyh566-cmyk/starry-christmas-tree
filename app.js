(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const setIcon = (button, name) => button.querySelector('use').setAttribute('href', '#' + name);
  const setLabel = (button, text) => { button.querySelector('span').textContent = text; };
  const scene = byId('scene');
  const greeting = byId('greeting');
  const treeCanvas = byId('tree');
  const tree = window.createChristmasTree(treeCanvas);
  const music = window.createHolidayMusic();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const effects = window.createChristmasEffects(byId('magic'), tree);

  function replayGreeting() {
    if (!greeting.getAnimations) return;
    for (const animation of greeting.getAnimations({ subtree: true })) {
      animation.cancel();
      animation.play();
    }
  }
  function syncGreetingVisibility() {
    scene.classList.toggle('page-hidden', document.hidden);
  }
  document.addEventListener('visibilitychange', syncGreetingVisibility);
  syncGreetingVisibility();

  function paintStars() {
    const sky = byId('sky');
    const width = sky.clientWidth;
    const height = sky.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    sky.width = Math.round(width * dpr);
    sky.height = Math.round(height * dpr);
    const ctx = sky.getContext('2d');
    ctx.scale(dpr, dpr);
    let seed = 1225;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, width, height);
    const hazeRadius = Math.max(width, height);
    const plum = ctx.createRadialGradient(width * .65, height * .61, 0, width * .65, height * .61, hazeRadius * .58);
    plum.addColorStop(0, '#150910');
    plum.addColorStop(.62, '#09050e');
    plum.addColorStop(1, '#0b071100');
    ctx.fillStyle = plum;
    ctx.fillRect(0, 0, width, height);
    const blue = ctx.createRadialGradient(width * .29, height * .95, 0, width * .29, height * .95, hazeRadius * .41);
    blue.addColorStop(0, '#10142c90');
    blue.addColorStop(1, '#0b071100');
    ctx.fillStyle = blue;
    ctx.fillRect(0, 0, width, height);

    const count = Math.min(750, Math.round(width * height / 1290));
    for (let i = 0; i < count; i++) {
      const x = random() * width, y = random() * height;
      const bright = random();
      const tint = random();
      const size = .22 + bright * bright * .63;
      const color = tint < .45 ? '142,177,233' : tint < .68 ? '224,153,208' : '244,238,248';
      ctx.fillStyle = 'rgba(' + color + ',' + (.12 + bright * .53) + ')';
      ctx.beginPath();
      ctx.arc(x, y, size, 0, 2 * Math.PI);
      ctx.fill();
      if (bright > .981) {
        const wide = tint > .45;
        const radius = wide ? 8 : 4.5;
        const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
        halo.addColorStop(0, '#ffffffed');
        halo.addColorStop(.22, wide ? '#fff2fcbe' : '#b8dbff97');
        halo.addColorStop(.48, wide ? '#b5b4ff32' : '#98b8ff32');
        halo.addColorStop(1, '#9b91ff00');
        ctx.fillStyle = halo;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }
  }
  paintStars();
  if (window.ResizeObserver) new ResizeObserver(paintStars).observe(byId('sky'));
  else window.addEventListener('resize', paintStars);

  let scattered = false;
  const scatterButton = byId('scatter');
  function setScattered(value, point) {
    if (scattered !== value) effects.burst(point?.x, point?.y);
    scattered = value;
    tree.setScattered(value);
    scatterButton.setAttribute('aria-pressed', value);
    setLabel(scatterButton, value ? '聚起星光' : '散开星光');
    treeCanvas.setAttribute('aria-pressed', value);
    treeCanvas.setAttribute('aria-label', value ? '聚起星光，重现圣诞树' : '散开圣诞树的星光');
  }
  const toggleTree = event => {
    const bounds = treeCanvas.getBoundingClientRect();
    const point = event?.currentTarget === treeCanvas && event.detail > 0
      ? { x: event.clientX - bounds.left, y: event.clientY - bounds.top } : undefined;
    setScattered(!scattered, point);
  };
  scatterButton.addEventListener('click', toggleTree);
  byId('replay').addEventListener('click', () => {
    setScattered(false);
    tree.replayGather();
    replayGreeting();
  });
  let drag = null;
  let ignoreClick = false;
  treeCanvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, start: event.clientX, last: event.clientX };
    ignoreClick = false;
    treeCanvas.setPointerCapture(event.pointerId);
  });
  treeCanvas.addEventListener('pointermove', event => {
    effects.trail(event.clientX, event.clientY);
    if (!drag || drag.id !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.start) > 5) ignoreClick = true;
    if (ignoreClick) {
      tree.rotateBy((event.clientX - drag.last) * .009);
      drag.last = event.clientX;
    }
  });
  treeCanvas.addEventListener('lostpointercapture', () => { drag = null; });
  treeCanvas.addEventListener('click', event => { if (!ignoreClick) toggleTree(event); });
  treeCanvas.addEventListener('keydown', event => {
    if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      toggleTree();
    }
  });

  const swatches = document.querySelectorAll('.swatch[data-theme]');
  for (const swatch of swatches) {
    swatch.addEventListener('click', () => {
      scene.dataset.theme = swatch.dataset.theme;
      tree.setTheme(swatch.dataset.theme);
      effects.setTheme(swatch.dataset.theme);
      for (const item of swatches) item.setAttribute('aria-pressed', item === swatch);
      byId('theme-name').textContent = swatch.getAttribute('aria-label');
    });
  }
  function bindSwitch(id, update) {
    const control = byId(id);
    const apply = value => {
      update(value);
      control.setAttribute('aria-checked', value);
    };
    apply(!reducedMotion);
    control.addEventListener('click', () => apply(control.getAttribute('aria-checked') !== 'true'));
  }
  function setEffects(value) {
    scene.classList.toggle('effects-paused', !value);
    effects.setEnabled(value);
    tree.setEffects(value);
    byId('effects').setAttribute('aria-checked', value);
  }
  bindSwitch('effects', setEffects);
  byId('wish').addEventListener('click', () => {
    setEffects(true);
    effects.wish();
  });
  bindSwitch('snow', tree.setSnow);
  bindSwitch('rotate', tree.setRotating);

  const settings = byId('settings-panel');
  const settingsButton = byId('settings-button');
  function showSettings(open) {
    settings.hidden = !open;
    settingsButton.setAttribute('aria-expanded', open);
  }
  settingsButton.addEventListener('click', () => showSettings(settings.hidden));
  document.addEventListener('pointerdown', event => {
    if (!settings.hidden && !settings.contains(event.target) && !settingsButton.contains(event.target)) showSettings(false);
  });
  const restoreButton = byId('restore-ui');
  function setHidden(hidden) {
    showSettings(false);
    scene.classList.toggle('ui-hidden', hidden);
    restoreButton.hidden = !hidden;
    if (hidden) restoreButton.focus({preventScroll: true});
    else settingsButton.focus({preventScroll: true});
  }
  byId('hide-ui').addEventListener('click', () => setHidden(true));
  restoreButton.addEventListener('click', () => setHidden(false));
  document.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === 'h' && !event.repeat) setHidden(restoreButton.hidden);
    if (event.key === 'Escape' && !settings.hidden) {
      showSettings(false);
      settingsButton.focus();
    }
  });

  let noticeTimer;
  function notify(message) {
    const notice = byId('notice');
    clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.classList.add('visible');
    noticeTimer = setTimeout(() => notice.classList.remove('visible'), 3200);
  }
  const photoInput = byId('photo-input');
  const photos = window.createTreePhotos({canvas: treeCanvas, layer: byId('photos'), input: photoInput, tree, onStatus: notify});
  byId('add-photos').addEventListener('click', () => photoInput.click());

  const musicButton = byId('music');
  let musicWanted = false;
  function showMusicState(playing) {
    musicButton.setAttribute('aria-pressed', playing);
    setLabel(musicButton, playing ? '音乐开' : '音乐关');
    setIcon(musicButton, playing ? 'volume-2' : 'volume-x');
    musicButton.title = playing ? '暂停铃儿响叮当' : '播放铃儿响叮当';
    musicButton.setAttribute('aria-label', musicButton.title);
  }
  musicButton.addEventListener('click', async () => {
    const next = !musicWanted;
    musicWanted = next;
    showMusicState(next);
    try { await music.setPlaying(next); }
    catch {
      if (musicWanted !== next) return;
      musicWanted = false;
      showMusicState(false);
      notify('浏览器未能播放音乐，请再点一次试试。');
    }
  });

  const fullButton = byId('fullscreen');
  const root = document.documentElement;
  const fullElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  if (!(root.requestFullscreen || root.webkitRequestFullscreen)) fullButton.parentElement.classList.add('no-fullscreen');
  fullButton.addEventListener('click', async () => {
    try {
      if (fullElement()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    } catch { notify('当前浏览器窗口无法进入全屏。'); }
  });
  function syncFullscreen() {
    const full = Boolean(fullElement());
    fullButton.title = full ? '退出全屏' : '进入全屏';
    fullButton.setAttribute('aria-label', fullButton.title);
    setIcon(fullButton, full ? 'minimize' : 'maximize');
  }
  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('webkitfullscreenchange', syncFullscreen);

  const dialog = byId('gesture-dialog');
  const gestureButton = byId('gestures');
  const cameraButton = byId('camera-start');
  const statusText = byId('camera-status');
  let cameraState = 'stopped';
  let controller;
  function setCameraState(state, message) {
    cameraState = state;
    const active = state === 'active';
    gestureButton.setAttribute('aria-pressed', active);
    setLabel(gestureButton, active ? '手势已开启' : '手势互动');
    setLabel(cameraButton, active ? '关闭摄像头' : state === 'loading' ? '正在开启…' : state === 'error' ? '重试' : '开启摄像头');
    cameraButton.disabled = state === 'loading';
    statusText.textContent = message || ({loading: '正在准备手势识别…', active: '已开启手势识别。', stopped: ''})[state] || '';
    if (active && dialog.open) {
      dialog.close();
      notify('手势已开启，试试张开手掌。');
    }
    if (state === 'error' && !dialog.open) notify(statusText.textContent);
  }
  gestureButton.addEventListener('click', () => dialog.showModal());
  byId('dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (cameraState === 'loading') controller?.stop();
  });
  cameraButton.addEventListener('click', async () => {
    if (cameraState === 'active') {
      controller.stop();
      dialog.close();
      return;
    }
    try {
      controller ??= window.createGestureController({
        onGesture(gesture) {
          if (gesture === 'point') {
            if (photos.hasPhotos()) photos.focusNext();
            else notify('先添加一张照片，就能用食指放大它。');
          } else if (gesture === 'open' || gesture === 'closed') {
            photos.hideFocus();
            setScattered(gesture === 'open');
          }
        },
        onStatus: setCameraState,
      });
      await controller.start();
    } catch { setCameraState('error', '手势识别未能启动，请重试。'); }
  });
  window.addEventListener('pagehide', () => controller?.stop());
})();
