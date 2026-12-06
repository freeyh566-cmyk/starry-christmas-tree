(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const colors = { rose: ['255,162,211', '191,191,255'], ice: ['157,221,255', '201,233,255'], gold: ['255,211,135', '255,239,197'] };

  window.createChristmasEffects = function (canvas, tree) {
    const ctx = canvas.getContext('2d');
    let width = 1, height = 1, time = 0, previous = null, frame = 0;
    let enabled = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let palette = colors.rose, nextMeteor = 2.2, lastTrail = 0, disposed = false;
    const motes = [], meteors = [], rings = [];
    const orbitSegments = 112;
    const orbitPoints = Array.from({ length: orbitSegments + 1 }, () => ({ x: 0, y: 0, depth: 0, perspective: 1 }));
    const stars = Array.from({ length: 32 }, (_, i) => ({
      x: ((i * .618034 + .13) % 1), y: ((i * .414214 + .07) % 1),
      phase: i * 2.4, size: 1.1 + (i % 4) * .55,
    }));
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const brush = sprite.getContext('2d');
    function colorSprite() {
      brush.clearRect(0, 0, 64, 64);
      const glow = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(.07, '#fff9fd');
      glow.addColorStop(.22, `rgba(${palette[0]},.7)`);
      glow.addColorStop(.52, `rgba(${palette[0]},.13)`);
      glow.addColorStop(1, `rgba(${palette[0]},0)`);
      brush.fillStyle = glow;
      brush.fillRect(0, 0, 64, 64);
    }
    function glow(x, y, radius, alpha) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    }
    function sparkle(x, y, size, alpha) {
      glow(x, y, size * 3.2, alpha * .7);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff4ff';
      ctx.beginPath();
      ctx.moveTo(x, y - size * 2.2);
      ctx.quadraticCurveTo(x + size * .22, y - size * .22, x + size * 1.6, y);
      ctx.quadraticCurveTo(x + size * .22, y + size * .22, x, y + size * 2.2);
      ctx.quadraticCurveTo(x - size * .22, y + size * .22, x - size * 1.6, y);
      ctx.quadraticCurveTo(x - size * .22, y - size * .22, x, y - size * 2.2);
      ctx.fill();
    }
    function anchor(y = .1) {
      const pose = tree.getPose();
      const scale = height / pose.viewHeight;
      const perspective = 6.47 / (6.47 - y * .14684);
      return { x: width * (.5 + pose.offset * (1 - pose.scatter)), y: height / 2 - y * .98916 * scale * perspective, scale, scatter: pose.scatter };
    }
    function drawOrbit() {
      const pose = tree.getPose();
      // Hide the attached light as the tree becomes a cloud of free particles.
      const visible = (1 - pose.scatter) ** 3;
      if (visible < .008) return;
      const scale = height / pose.viewHeight;
      const centerX = width * (.5 + pose.offset * (1 - pose.scatter));
      const size = Math.max(.7, Math.min(1.35, scale / 245));
      for (let i = 0; i <= orbitSegments; i++) {
        // Sampling earlier positions makes a continuous, tapering comet trail.
        const moment = time - (1 - i / orbitSegments) * 4.2;
        const u = .54 + .37 * Math.sin(moment * .28 - .85);
        // Keep the entire light path outside the widest branches, with an air gap.
        const radius = (.015 + .73 * u ** 1.22) * 1.42 + .20;
        const azimuth = moment * 1.65 - pose.angle;
        const x = Math.cos(azimuth) * radius;
        const z = Math.sin(azimuth) * radius;
        const y = 1.015 - 2.02 * u;
        const perspective = 6.47 / (6.47 - y * .14684 - z * .98916);
        const point = orbitPoints[i];
        point.x = centerX + x * scale * perspective;
        point.y = height / 2 - (y * .98916 - z * .14684) * scale * perspective;
        // The back half stays faint so the beam visibly passes behind the tree.
        point.depth = .06 + .94 / (1 + Math.exp(-z / radius * 7));
        point.perspective = perspective;
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const layers = [
        { width: 19, alpha: .065, color: `rgb(${palette[0]})` },
        { width: 9, alpha: .16, color: `rgb(${palette[0]})` },
        { width: 3.8, alpha: .67, color: `rgb(${palette[1]})` },
        { width: 1.35, alpha: .98, color: '#fffaf1' },
      ];
      for (const layer of layers) {
        ctx.strokeStyle = layer.color;
        for (let i = 1; i <= orbitSegments; i++) {
          const point = orbitPoints[i], previousPoint = orbitPoints[i - 1];
          const progress = i / orbitSegments;
          const taper = progress ** .85;
          ctx.globalAlpha = layer.alpha * taper * point.depth * visible;
          ctx.lineWidth = layer.width * size * (.22 + .78 * taper) * point.perspective;
          ctx.beginPath();
          ctx.moveTo(previousPoint.x, previousPoint.y);
          ctx.lineTo(point.x, point.y);
          ctx.stroke();
        }
      }
      // A few sparks drift just off the ribbon, with one distinct leading light.
      for (let i = 9; i < orbitSegments; i += 8) {
        const point = orbitPoints[i];
        const age = 1 - i / orbitSegments;
        const drift = Math.sin(i * 2.4 + time * 2.1) * age * 7 * size;
        glow(point.x + drift, point.y + Math.cos(i) * age * 8 * size,
          3.5 * size, .58 * (1 - age) * point.depth * visible);
      }
      const head = orbitPoints[orbitSegments];
      const intensity = head.depth * visible;
      glow(head.x, head.y, 30 * size * head.perspective, intensity * .95);
      glow(head.x, head.y, 12 * size * head.perspective, intensity);
      sparkle(head.x, head.y, 3.3 * size * head.perspective, intensity);
    }
    function addMeteor(delay = 0) {
      if (meteors.length >= 5) return;
      const distance = Math.min(width * .73, 650);
      meteors.push({ x: width * (.40 + Math.random() * .57), y: height * (.06 + Math.random() * .20),
        dx: -distance, dy: distance * .54, age: -delay, life: 1.8 + Math.random() * .6 });
    }
    function addMote(x, y, vx, vy, life, size) {
      if (motes.length >= 300) motes.shift();
      motes.push({ x, y, vx, vy, life, age: 0, size, star: Math.random() > .72 });
    }
    function burst(x, y, strength = 1) {
      if (!enabled || disposed) return;
      const center = anchor();
      x = Number.isFinite(x) ? x : center.x;
      y = Number.isFinite(y) ? y : center.y;
      for (let i = 0; i < 78 * strength; i++) {
        const angle = Math.random() * TAU;
        const speed = (36 + Math.random() * 160) * Math.min(1, width / 600);
        addMote(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 1.0 + Math.random() * 1.5, 1.1 + Math.random() * 1.8);
      }
      if (rings.length >= 6) rings.shift();
      rings.push({ x, y, age: 0, life: 1.8, radius: Math.min(width * .45, 230) });
      schedule();
    }
    function trail(clientX, clientY) {
      if (!enabled || disposed || time - lastTrail < .035) return;
      lastTrail = time;
      const bounds = canvas.getBoundingClientRect();
      for (let i = 0; i < 3; i++) {
        addMote(clientX - bounds.left, clientY - bounds.top, (Math.random() - .5) * 24, -12 - Math.random() * 18, .4 + Math.random() * .55, .7 + Math.random());
      }
    }
    function wish() {
      if (!enabled || disposed) return;
      const point = anchor(1.102);
      burst(point.x, point.y, 1.5);
      addMeteor(); addMeteor(.42); addMeteor(.84);
      nextMeteor = time + 7;
      schedule();
    }
    function drawMeteors(dt) {
      for (let i = meteors.length - 1; i >= 0; i--) {
        const meteor = meteors[i];
        meteor.age += dt;
        if (meteor.age >= meteor.life) { meteors.splice(i, 1); continue; }
        if (meteor.age < 0) continue;
        const progress = meteor.age / meteor.life;
        const x = meteor.x + meteor.dx * progress, y = meteor.y + meteor.dy * progress;
        const alpha = Math.sin(Math.PI * progress) * .9;
        const tailX = x - meteor.dx * .29, tailY = y - meteor.dy * .29;
        const streak = ctx.createLinearGradient(tailX, tailY, x, y);
        streak.addColorStop(0, `rgba(${palette[1]},0)`);
        streak.addColorStop(.7, `rgba(${palette[1]},.32)`);
        streak.addColorStop(1, '#fff4ff');
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = streak;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x, y); ctx.stroke();
        glow(x, y, 17, alpha);
        sparkle(x, y, 2.6, alpha);
      }
    }
    function draw(stamp) {
      frame = 0;
      if (!enabled || disposed || document.hidden) { previous = null; return; }
      const dt = previous === null ? 0 : Math.min(.05, (stamp - previous) / 1000);
      previous = stamp;
      time += dt;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      if (time >= nextMeteor) { addMeteor(); nextMeteor = time + 4.5 + Math.random() * 3; }
      for (const star of stars) {
        const alpha = Math.pow((Math.sin(time * .85 + star.phase) + 1) / 2, 7) * .58;
        if (alpha > .025) sparkle(star.x * width, star.y * height, star.size, alpha);
      }
      const heart = anchor(1.102);
      glow(heart.x, heart.y, Math.max(20, heart.scale * .23), (.16 + .08 * Math.sin(time * 2.1)) * (1 - heart.scatter));
      drawOrbit();
      drawMeteors(dt);
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.age += dt;
        if (ring.age >= ring.life) { rings.splice(i, 1); continue; }
        const t = ring.age / ring.life;
        const radius = 10 + (1 - (1 - t) ** 3) * ring.radius;
        ctx.globalAlpha = (1 - t) ** 2 * .48;
        ctx.strokeStyle = `rgb(${palette[0]})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(ring.x, ring.y, radius, 0, TAU); ctx.stroke();
        ctx.globalAlpha *= .45;
        ctx.beginPath(); ctx.arc(ring.x, ring.y, radius * .78, 0, TAU); ctx.stroke();
      }
      for (let i = motes.length - 1; i >= 0; i--) {
        const mote = motes[i];
        mote.age += dt;
        if (mote.age >= mote.life) { motes.splice(i, 1); continue; }
        const fade = (1 - mote.age / mote.life) ** 1.7;
        mote.vx *= Math.exp(-dt * .7);
        mote.vy = mote.vy * Math.exp(-dt * .7) + dt * 13;
        mote.x += mote.vx * dt; mote.y += mote.vy * dt;
        if (mote.star) sparkle(mote.x, mote.y, mote.size, fade);
        else glow(mote.x, mote.y, mote.size * 3.3, fade * .85);
      }
      ctx.globalAlpha = 1;
      schedule();
    }
    function schedule() {
      if (enabled && !disposed && !frame && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function resize() {
      const bounds = canvas.getBoundingClientRect();
      width = Math.max(1, bounds.width); height = Math.max(1, bounds.height);
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      motes.length = rings.length = meteors.length = 0;
    }
    function visibility() {
      previous = null;
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
      else schedule();
    }
    const observer = window.ResizeObserver ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    resize(); colorSprite(); schedule();
    return {
      burst, trail, wish,
      setTheme(key) { if (colors[key]) { palette = colors[key]; colorSprite(); } },
      setEnabled(value) {
        enabled = Boolean(value); previous = null;
        if (enabled) { nextMeteor = time + 1; schedule(); }
        else {
          cancelAnimationFrame(frame); frame = 0;
          motes.length = rings.length = meteors.length = 0;
          ctx.clearRect(0, 0, width, height);
        }
      },
      destroy() {
        disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', visibility);
      }
    };
  };
})();
