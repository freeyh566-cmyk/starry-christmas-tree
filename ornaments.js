(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const colors = {
    gold: [0xf8be54, 0xb41d35, 0x116844, 0xe4c78b, 0x922239],
    ice: [0xd9eaff, 0x5295c2, 0x237185, 0xd0e8ec, 0x577ebb],
    rose: [0xf1b893, 0xb94471, 0xac6784, 0xf2ced2, 0xa23f52],
  };

  // A studio reflection map gives the baubles bright softbox reflections at every angle.
  function studioReflection(T, renderer) {
    const width = 256, height = 128;
    const lamps = [[.18,.33,.08,.19,7], [.68,.38,.13,.09,5], [.84,.30,.02,.25,4], [.42,.53,.16,.025,2]];
    const pixels = new Float32Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let light = .065 + .20 * (1 - y / height);
        for (const [cx, cy, w, h, intensity] of lamps) {
          const dx = Math.abs(x / width - cx);
          const d = Math.max(Math.min(dx, 1 - dx) / w, Math.abs(y / height - cy) / h);
          light += intensity * Math.max(0, Math.min(1, (1 - d) * 7));
        }
        const k = ((height - y - 1) * width + x) * 4;
        pixels[k] = light; pixels[k+1] = light * .97; pixels[k+2] = light * .90; pixels[k+3] = 1;
      }
    }
    const texture = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.FloatType);
    texture.mapping = T.EquirectangularReflectionMapping;
    texture.needsUpdate = true;
    const generator = new T.PMREMGenerator(renderer);
    const target = generator.fromEquirectangular(texture);
    generator.dispose();
    texture.dispose();
    return target;
  }

  window.createTreeOrnaments = function(T, scene, renderer) {
    const reflection = studioReflection(T, renderer);
    scene.environment = reflection.texture;
    scene.add(new T.HemisphereLight(0xffedd6, 0xa99c8f, 1.15));
    for (const [x, y, z, strength] of [[-3,5,4,2.5],[4,1,2,1.6],[0,3,-4,1.45]]) {
      const lamp = new T.DirectionalLight(0xfff2d8, strength);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }
    let seed = 25122026;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pieces = [];
    const slots = [0,0,0];
    // Stagger each ring so the far side is populated and the silhouette remains open.
    for (let tier = 0; tier < 28; tier++) {
      const u = (tier + .5) / 28;
      const radius = .018 + .75 * u ** .85;
      const n = Math.max(5, Math.round(radius * tau / .084));
      const offset = tier * 1.618;
      for (let j = 0; j < n; j++) {
        const a = (j + rand() * .34) / n * tau + offset;
        const r = radius * (.84 + rand() * .18);
        const roll = rand();
        const shape = roll < .51 ? 0 : roll < .79 ? 1 : 2;
        const kind = rand();
        const color = kind < .33 ? 0 : kind < .55 ? 1 : kind < .84 ? 2 : kind < .93 ? 3 : 4;
        const size = (.024 + rand() * .016) * (.75 + .38 * Math.sqrt(u));
        const beta = tau * rand();
        const spread = .34 + rand() * .91;
        const dx = Math.cos(beta), dy = Math.sin(beta);
        const edge = Math.max(Math.abs(dx), Math.abs(dy));
        pieces.push({
          shape, slot: slots[shape]++, color, size,
          x: Math.cos(a) * r, z: Math.sin(a) * r,
          y: 1.008 - u * 1.96 + .018 * Math.sin(2*a) + (rand()-.5)*.039,
          sx: spread * dx / edge, sy: spread * dy / edge, sz: (rand() * 2 - 1) * 2.5,
          phase: rand()*tau, rx: rand()*tau, ry: rand()*tau, rz: rand()*tau,
        });
      }
    }
    const geo = [new T.SphereGeometry(1,16,11), new T.BoxGeometry(1.63,1.63,1.63), new T.IcosahedronGeometry(1,0)];
    const meshes = geo.map((g, i) => {
      const material = new T.MeshStandardMaterial({metalness: i === 0 ? .83 : .71, roughness: i === 0 ? .16 : .26, envMapIntensity: .94});
      const mesh = new T.InstancedMesh(g, material, slots[i]);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    // Two perpendicular metallic ribbons wrap the gift boxes in their local coordinates.
    const ribbonMaterial = new T.MeshStandardMaterial({color:0xdab575,metalness:.81,roughness:.25});
    const ribbons = [
      new T.InstancedMesh(new T.BoxGeometry(.24,1.66,1.66),ribbonMaterial,slots[1]),
      new T.InstancedMesh(new T.BoxGeometry(1.66,1.66,.24),ribbonMaterial,slots[1]),
    ];
    for (const ribbon of ribbons) {
      ribbon.frustumCulled = false;
      ribbon.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(ribbon);
    }
    const dummy = new T.Object3D();
    const color = new T.Color();
    return {
      theme(key) {
        const tones = colors[key];
        for (const p of pieces) meshes[p.shape].setColorAt(p.slot,color.setHex(tones[p.color]));
        for (const mesh of meshes) mesh.instanceColor.needsUpdate = true;
      },
      draw(angle, scatter, extentX, extentY, time) {
        const c = Math.cos(angle), sn = Math.sin(angle);
        for (const p of pieces) {
          const s = scatter <= 0 || scatter >= 1 ? scatter : scatter ** (.88 + .18*Math.sin(p.phase));
          const bend = Math.sin(Math.PI*s);
          const x = p.x*c + p.z*sn, z = p.z*c - p.x*sn;
          dummy.position.set(
            x + (p.sx*extentX-x)*s - p.sy*.32*bend,
            p.y + (p.sy*extentY-p.y)*s + p.sx*.35*bend + .035*s*Math.sin(p.phase + time*.55),
            z + (p.sz-z)*s + .45*Math.sin(p.phase)*bend
          );
          dummy.rotation.set(p.rx+s*1.7, p.ry+angle+s*2.7, p.rz+s*p.phase);
          dummy.scale.setScalar(p.size);
          dummy.updateMatrix();
          meshes[p.shape].setMatrixAt(p.slot,dummy.matrix);
          if (p.shape === 1) for (const ribbon of ribbons) ribbon.setMatrixAt(p.slot,dummy.matrix);
        }
        for (const mesh of [...meshes,...ribbons]) mesh.instanceMatrix.needsUpdate = true;
      },
      destroy() {
        for (const mesh of [...meshes,...ribbons]) {mesh.dispose();mesh.geometry.dispose();}
        for (const mesh of meshes) mesh.material.dispose();
        ribbonMaterial.dispose();
        reflection.dispose();
      },
    };
  };
})();
