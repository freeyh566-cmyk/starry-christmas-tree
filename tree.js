(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const palettes = {
    gold: ["#945522", "#ffc464", "#fff2ba"],
    ice: ["#426b91", "#96d4ff", "#edffff"],
    rose: ["#ab3269", "#ff9acb", "#fff9fd"]
  };
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));

  function makeParticles() {
    let seed = 120725;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const jitter = () => random() + random() - 1;
    const position = [], target = [], appearance = [], phase = [];
    function add(x, y, z, size, tone, power, kind) {
      position.push(x, y, z);
      appearance.push(size, tone, power, kind);
      phase.push(random() * TAU);
      const a = random() * TAU;
      const dx = Math.cos(a), dy = Math.sin(a);
      const edge = Math.max(Math.abs(dx), Math.abs(dy));
      const distance = 0.25 + random() * 0.92;
      target.push(dx * distance / edge, dy * distance / edge, jitter() * 2.3);
    }
    const coneRadius = u => 0.015 + .73 * u ** 1.22;
    // Soft, irregular surfaces leave space between the points even inside the cone.
    for (let i = 0; i < 25300; i++) {
      const u = random() ** .68;
      const a = random() * TAU;
      const shelf = 1 + .12 * Math.cos(TAU * (u * 6.25 + .11 * Math.sin(a)));
      const surface = coneRadius(u) * shelf;
      const r = surface * (.56 + .49 * random() ** .40) + jitter() * (.018 + .028 * u);
      const bright = random();
      add(Math.cos(a) * r, 1.015 - 2.02 * u + jitter() * .036, Math.sin(a) * r,
        .40 + .84 * bright ** 2, .28 + .67 * random() ** 1.65, .26 + .76 * bright ** 1.8, 0);
    }
    // A pearl-white helix with a diffuse fringe, following the 3D surface of the tree.
    for (let i = 0; i < 14500; i++) {
      const u = random() ** .70;
      const a = u * TAU * 6.25 + .95;
      const fringe = random() > .82;
      const r = coneRadius(u) * 1.06 + jitter() * (fringe ? .095 : .014 + .025 * u);
      const y = 1.024 - 1.99 * u + (.012 + .038 * u) * Math.sin(a + .2);
      add(Math.cos(a) * r, y + jitter() * (fringe ? .075 : .010 + .039 * u), Math.sin(a) * r,
        .40 + .80 * random() ** 1.4, fringe ? .42 + .50 * random() : .84 + .16 * random(),
        fringe ? .29 + .46 * random() : .59 + .54 * random(), 2);
    }
    // The topper is made of the same particles, with a soft pulse at its center.
    for (let i = 0; i < 1050; i++) {
      const a = random() * TAU;
      const r = Math.sqrt(random()) * .0044;
      const x = 16 * Math.sin(a) ** 3 * r + jitter() * .007;
      const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * r;
      add(x, 1.102 + y, jitter() * .026, .44 + random() * .67, .54 + .45 * random(), .48 + .62 * random(), 1);
    }
    for (let i = 0; i < 6400; i++) {
      const a = random() * TAU;
      const r = .53 + random() ** 1.55 * 1.13;
      const band = Math.sin(a * 2 + r * 14) * .025;
      const color = random() > .44 && r > .83 ? 5 : 3;
      add(Math.cos(a) * r, -1.05 + band + jitter() * .055, Math.sin(a) * r,
        .40 + 1.05 * random() ** 3, .32 + .55 * random(), (.55 + .59 * random()) * clamp(1.3 - r * .45, .22, .9), color);
    }
    for (let i = 0; i < 240; i++) {
      add(jitter() * 2.75, (random() - .5) * 3.2, jitter() * 1.5, .44 + 2.5 * random() ** 8,
        .65 + .35 * random(), .24 + .48 * random(), 4);
    }
    return { position, target, appearance, phase };
  }

  const vertexShader = `
    attribute vec3 target;
    attribute vec4 appearance;
    attribute float phase;
    uniform float time, scatter, angle, dots, snow, extentX, extentY, offset, effects;
    varying float tone, power, kind;
    void main() {
      kind = appearance.w;
      float flight = clamp(scatter * (1.0 + 0.30 * sin(phase)) - 0.30 * sin(phase), 0.0, 1.0);
      vec3 pos = position;
      float effect = effects * (1.0 - scatter);
      float heartbeat = .5 + .5 * sin(time * 1.65);
      if (kind == 1.0) {
        // Keep the heart facing the viewer while the branches revolve below it.
        pos.xy = (pos.xy - vec2(0.0, 1.102)) * (1.0 + .12 * effect * heartbeat) + vec2(0.0, 1.102);
      }
      if (kind < 3.5 || kind > 4.5) {
        float s = kind < 2.5 ? mix(scatter, flight, sin(3.14159 * scatter)) : scatter * 0.38;
        if (kind != 1.0) pos.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * pos.xz;
        vec3 remote = target * vec3(extentX, extentY, 1.18);
        vec3 arc = vec3(-target.y * .70, target.x * .77, sin(phase) * .64);
        pos = mix(pos, remote, s) + arc * sin(3.14159 * s) * (.64 + .27 * sin(phase));
        pos.y += s * .040 * sin(time * .65 + phase);
      } else {
        pos.x += .045 * sin(time * .31 + phase);
        pos.y = mod(pos.y - time * (.019 + .011 * sin(phase)) + 1.6, 3.2) - 1.6;
      }
      float twinkle = .80 + .20 * sin(time * (1.2 + .70 * sin(phase)) + phase);
      float depth = kind < 2.5 ? clamp(.87 + pos.z * .38, .48, 1.19) : 1.0;
      float sweepHeight = -1.35 + mod(time * .38, 2.90);
      float sweepDistance = (position.y - sweepHeight) / .16;
      float sweep = exp(-sweepDistance * sweepDistance);
      float shimmer = kind == 2.0 ? sweep * 1.35 : kind == 0.0 ? sweep * .72 : 0.0;
      if (kind == 1.0) shimmer = .65 * heartbeat;
      if (kind == 3.0 || kind == 5.0) {
        float radius = length(position.xz);
        float ringDistance = (radius - .97) / .16;
        float ring = exp(-ringDistance * ringDistance);
        float orbit = pow(.5 + .5 * cos(atan(pos.z, pos.x) - time * .52), 5.0);
        shimmer = ring * (.25 + 1.8 * orbit);
      }
      power = appearance.z * depth * twinkle * (kind == 4.0 ? snow : 1.0) * (1.0 + effect * shimmer);
      tone = min(1.0, appearance.y + effect * shimmer * .12);
      vec4 eye = modelViewMatrix * vec4(pos, 1.0);
      gl_PointSize = clamp(appearance.x * dots * 3.25 * (1.0 + .18 * effect * shimmer) * (6.47 / -eye.z), 1.0, 22.0);
      gl_Position = projectionMatrix * eye;
      gl_Position.x += offset * gl_Position.w * (kind == 4.0 ? .4 : 1.0 - scatter);
    }`;
  const fragmentShader = `
    uniform vec3 shadow, glow, pearl;
    varying float tone, power, kind;
    void main() {
      vec2 p = (gl_PointCoord - .5) * 2.0;
      float r = dot(p, p);
      if (r > 1.0) discard;
      vec3 color = tone < .56 ? mix(shadow, glow, tone / .56) : mix(glow, pearl, (tone - .56) / .44);
      if (kind > 4.5) color = mix(vec3(.27, .35, .71), vec3(.62, .78, 1.0), tone);
      if (kind == 4.0) color = mix(vec3(.46, .56, .82), vec3(.84, .92, 1.0), tone);
      float intensity = power * (.78 * exp(-r * 5.3) + .22 * exp(-r * 2.1));
      gl_FragColor = vec4(color * intensity, intensity);
    }`;

  function webGLView(canvas, data) {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(24, 1, 0.1, 24);
    camera.position.set(0, 0.95, 6.4);
    camera.lookAt(0, 0, 0);
    const geometry = new T.BufferGeometry();
    for (const [key, values] of Object.entries(data)) {
      const size = key === "phase" ? 1 : key === "appearance" ? 4 : 3;
      geometry.setAttribute(key, new T.Float32BufferAttribute(values, size));
    }
    const uniforms = {};
    for (const name of ["time", "angle", "scatter", "dots", "snow", "extentX", "extentY", "offset", "effects"]) uniforms[name] = { value: 0 };
    for (const name of ["shadow", "glow", "pearl"]) uniforms[name] = { value: new T.Vector3() };
    const material = new T.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, depthWrite: false, transparent: true,
      blending: T.AdditiveBlending, premultipliedAlpha: true
    });
    const points = new T.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);
    return {
      resize(width, height, viewHeight, dpr, offset) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        uniforms.extentX.value = viewHeight * width / height * .515;
        uniforms.extentY.value = viewHeight * .53;
        uniforms.offset.value = offset * 2;
        camera.aspect = width / height;
        camera.fov = 2 * Math.atan(viewHeight / (2 * camera.position.length())) * 180 / Math.PI;
        camera.updateProjectionMatrix();
        uniforms.dots.value = dpr * clamp(height / viewHeight / 248, .62, 2.25);
      },
      theme(colors) {
        ["shadow", "glow", "pearl"].forEach((name, i) => uniforms[name].value.fromArray(rgb(colors[i]).map(v => v / 255)));
      },
      draw(time, angle, scatter, snow, effects) {
        uniforms.time.value = time;
        uniforms.angle.value = angle;
        uniforms.scatter.value = scatter;
        uniforms.snow.value = snow;
        uniforms.effects.value = effects;
        renderer.render(scene, camera);
      },
      destroy() {
        geometry.dispose();
        material.dispose();
        renderer.dispose();
      }
    };
  }

  function flatView(canvas, data) {
    const ctx = canvas.getContext("2d");
    const { position, target, appearance, phase } = data;
    const selected = [];
    for (let i = 0; i < phase.length; i++) {
      const kind = appearance[4 * i + 3];
      if (kind === 4 || i % (kind === 0 ? 4 : 2) === 0) selected.push(i);
    }
    let width, height, scale, pixelScale, offsetPixels, shades;
    return {
      resize(w, h, viewHeight, dpr, offset) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        width = w;
        height = h;
        scale = h / viewHeight;
        offsetPixels = offset * w;
        pixelScale = clamp(scale / 248, .62, 2.25);
      },
      theme(colors) {
        const [low, mid, high] = colors.map(rgb);
        shades = Array.from({ length: 16 }, (_, i) => {
          const t = i / 15, f = t < .56 ? t / .56 : (t - .56) / .44;
          const [from, to] = t < .56 ? [low, mid] : [mid, high];
          return `rgb(${from.map((v, k) => Math.round(v + (to[k] - v) * f)).join(",")})`;
        });
      },
      draw(time, angle, scatter, snow, effects) {
        ctx.clearRect(0, 0, width, height);
        ctx.globalCompositeOperation = "lighter";
        const cosine = Math.cos(angle), sine = Math.sin(angle);
        const effect = effects * (1 - scatter);
        const heartbeat = .5 + .5 * Math.sin(time * 1.65);
        const sweepHeight = -1.35 + (time * .38) % 2.90;
        for (const i of selected) {
          const k = i * 3, m = i * 4, kind = appearance[m + 3];
          if (kind === 4 && !snow) continue;
          let x = position[k], y = position[k + 1], z = position[k + 2];
          const screenShift = offsetPixels * (kind === 4 ? .4 : 1 - scatter);
          if (kind === 1) {
            const pulse = 1 + .12 * effect * heartbeat;
            x *= pulse;
            y = (y - 1.102) * pulse + 1.102;
          }
          if (kind !== 4) {
            const rotatedX = kind === 1 ? x : x * cosine + z * sine;
            if (kind !== 1) z = z * cosine - x * sine;
            const progress = kind < 3 ? scatter : scatter * .38;
            const arc = .55 * Math.sin(Math.PI * progress);
            x = rotatedX * (1 - progress) + progress * target[k] * width / (scale * 2) - arc * target[k + 1];
            y = y * (1 - progress) + progress * target[k + 1] * height / (scale * 2) + arc * target[k];
            z = z * (1 - progress) + progress * target[k + 2];
          } else {
            x += .045 * Math.sin(time * .31 + phase[i]);
            y = ((y - time * (.019 + .011 * Math.sin(phase[i])) + 1.6) % 3.2 + 3.2) % 3.2 - 1.6;
          }
          const perspective = 6.47 / (6.47 - y * .147 - z * .989);
          const px = width / 2 + x * scale * perspective + screenShift;
          const py = height / 2 - (y * .989 - z * .147) * scale * perspective;
          const sweep = Math.exp(-(((position[k + 1] - sweepHeight) / .16) ** 2));
          let shimmer = kind === 2 ? sweep * 1.35 : kind === 0 ? sweep * .72 : 0;
          if (kind === 1) shimmer = .65 * heartbeat;
          if (kind === 3 || kind === 5) {
            const ring = Math.exp(-(((Math.hypot(position[k], position[k + 2]) - .97) / .16) ** 2));
            const orbit = (.5 + .5 * Math.cos(Math.atan2(z, x) - time * .52)) ** 5;
            shimmer = ring * (.25 + 1.8 * orbit);
          }
          const size = clamp(appearance[m] * pixelScale * perspective * 1.52 * (1 + .18 * effect * shimmer), .60, 6);
          ctx.globalAlpha = clamp(appearance[m + 2] * (.9 + z * .34) * (.80 + .20 * Math.sin(time + phase[i])) * (1 + effect * shimmer), .04, 1);
          ctx.fillStyle = kind >= 4 ? "#98b8f2" : shades[Math.round(Math.min(1, appearance[m + 1] + effect * shimmer * .12) * 15)];
          ctx.fillRect(px - size / 2, py - size / 2, size, size);
        }
        ctx.globalAlpha = 1;
      },
      destroy() {}
    };
  }

  window.createChristmasTree = function (canvas) {
    const data = makeParticles();
    let view;
    if (window.THREE) {
      try { view = webGLView(canvas, data); } catch (error) { console.info("Using Canvas 2D for the particle scene.", error.message); }
    }
    if (!view) view = flatView(canvas, data);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rotating = !reduced, effects = !reduced, snow = true, scatter = reduced ? 0 : 1, time = 0, angle = 0.22;
    let transition = null, viewHeight = 2.5, offset = 0;
    let previous = null, frame = 0, disposed = false;
    function moveTo(target, duration, delay = 0) {
      transition = { from: scatter, to: target, start: performance.now() + delay, duration };
    }
    function replayGather() {
      scatter = 1;
      moveTo(0, reduced ? 480 : 3700, reduced ? 0 : 280);
      view.draw(time, angle, scatter, Number(snow), Number(effects));
    }
    function resize() {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      offset = (parseFloat(getComputedStyle(canvas).getPropertyValue("--tree-offset")) || 0) / 100;
      viewHeight = Math.max(offset ? 2.96 : 3.25, 2.68 * height / width);
      view.resize(width, height, viewHeight, Math.min(2, window.devicePixelRatio || 1), offset);
      view.draw(time, angle, scatter, Number(snow), Number(effects));
    }
    function tick(stamp) {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      if (document.hidden) { previous = null; return; }
      // Render on the display's cadence; a 55fps gate halves a 60Hz display to 30fps.
      if (reduced && previous !== null && stamp - previous < 1000 / 25) return;
      const dt = previous === null ? 0 : Math.min(0.06, (stamp - previous) / 1000);
      previous = stamp;
      time += dt;
      if (rotating) angle += dt * 0.108;
      if (transition) {
        const progress = clamp((stamp - transition.start) / transition.duration, 0, 1);
        const eased = progress * progress * (3 - 2 * progress);
        scatter = transition.from + (transition.to - transition.from) * eased;
        if (progress === 1) transition = null;
      }
      view.draw(time, angle, scatter, Number(snow), Number(effects));
    }
    view.theme(palettes.rose);
    const observer = window.ResizeObserver ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(canvas);
    window.addEventListener("resize", resize);
    resize();
    if (!reduced) replayGather();
    frame = requestAnimationFrame(tick);
    return {
      setScattered(value) { moveTo(value ? 1 : 0, reduced ? 360 : value ? 1600 : 3300); },
      replayGather,
      rotateBy(delta) { if (Number.isFinite(delta)) angle += delta; },
      getPose() { return {angle, scatter, viewHeight, offset}; },
      setTheme(key) { if (palettes[key]) view.theme(palettes[key]); },
      setSnow(value) { snow = Boolean(value); },
      setRotating(value) { rotating = Boolean(value); },
      setEffects(value) { effects = Boolean(value); },
      destroy() {
        disposed = true; cancelAnimationFrame(frame);
        if (observer) observer.disconnect();
        window.removeEventListener("resize", resize);
        view.destroy();
      }
    };
  };
})();
