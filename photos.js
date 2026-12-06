(() => {
  "use strict";

  const limit = 16;
  function makeBlob(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Image conversion failed"));
    }, "image/webp", 0.88));
  }

  async function readPhoto(file) {
    const src = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const preview = await makeBlob(canvas);
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      canvas.width = canvas.height = 144;
      ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
        side, side, 0, 0, canvas.width, canvas.height);
      const thumbnail = await makeBlob(canvas);
      return {
        name: file.name.replace(/\.[^.]+$/, "") || file.name,
        src: URL.createObjectURL(preview),
        thumb: URL.createObjectURL(thumbnail)
      };
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  function releasePhoto(photo) {
    URL.revokeObjectURL(photo.src);
    URL.revokeObjectURL(photo.thumb);
  }

  function createPreview() {
    const dialog = document.createElement("dialog");
    dialog.id = "photo-dialog";
    dialog.className = "photo-dialog";
    dialog.setAttribute("aria-label", "照片预览");
    dialog.innerHTML = `
      <figure class="photo-preview">
        <img class="photo-image" alt="">
        <figcaption class="photo-caption"><span class="photo-name"></span><span class="photo-count"></span></figcaption>
      </figure>
      <button type="button" class="photo-close icon-button" aria-label="关闭照片" title="关闭照片" autofocus>
        <svg class="icon" aria-hidden="true"><use href="#close"/></svg>
      </button>
      <button type="button" class="photo-prev icon-button" aria-label="上一张" title="上一张">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
      </button>
      <button type="button" class="photo-next icon-button" aria-label="下一张" title="下一张">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
      </button>`;
    document.body.append(dialog);
    return dialog;
  }

  window.createTreePhotos = ({ canvas, layer, input, tree, onFocus = () => {}, onStatus = () => {} }) => {
    const photos = [];
    const dialog = createPreview();
    const image = dialog.querySelector(".photo-image");
    const prev = dialog.querySelector(".photo-prev");
    const next = dialog.querySelector(".photo-next");
    const name = dialog.querySelector(".photo-name");
    const count = dialog.querySelector(".photo-count");
    let index = -1;
    let disposed = false;
    let imports = Promise.resolve();
    let frame = 0;
    let width = 0, height = 0;

    function show(i) {
      if (!photos.length) return false;
      index = (i + photos.length) % photos.length;
      const photo = photos[index];
      image.src = photo.src;
      image.alt = photo.name;
      name.textContent = photo.name;
      count.textContent = (index + 1) + " / " + photos.length;
      prev.hidden = next.hidden = photos.length < 2;
      if (!dialog.open) {
        dialog.showModal();
        onFocus(true);
      }
      return true;
    }

    const focusNext = () => show(index + 1);
    function hideFocus() {
      if (dialog.open) dialog.close();
    }
    prev.addEventListener("click", () => show(index - 1));
    next.addEventListener("click", focusNext);
    dialog.querySelector(".photo-close").addEventListener("click", hideFocus);
    dialog.addEventListener("close", () => onFocus(false));
    dialog.addEventListener("click", event => {
      if (event.target === dialog) hideFocus();
    });
    dialog.addEventListener("keydown", event => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        show(index + (event.key === "ArrowRight" ? 1 : -1));
      }
    });

    function render() {
      if (disposed || !photos.length) return;
      const pose = tree.getPose();
      const scale = height / pose.viewHeight;
      const cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
      const scatter = pose.scatter;
      for (const p of photos) {
        const x = p.x + scatter * (p.outX - p.x);
        const z = p.z + scatter * (p.outZ - p.z);
        const y = p.y + scatter * (p.outY - p.y);
        const depth = z * cos - x * sin;
        const perspective = 6.47 / (6.47 - y * 0.14684 - depth * 0.98916);
        const left = width * (.5 + pose.offset * (1 - scatter)) + (x * cos + z * sin) * scale * perspective;
        const top = height / 2 - (y * 0.98916 - depth * 0.14684) * scale * perspective;
        const size = (0.83 + 0.15 * depth + 0.18 * scatter) * perspective;
        p.button.style.transform = "translate(" + left.toFixed(1) + "px," + top.toFixed(1) +
          "px) translate(-50%,-50%) rotate(" + p.tilt + "deg) scale(" + size.toFixed(3) + ")";
        p.button.style.opacity = String(Math.min(1, Math.max(0.42, 0.8 + depth * 0.45 + scatter * 0.15)));
        p.button.style.zIndex = String(Math.round(200 + depth * 70));
      }
      frame = requestAnimationFrame(render);
    }
    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
    }
    const observer = window.ResizeObserver ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    window.addEventListener("resize", resize);
    resize();

    function attach(photo) {
      const i = photos.length;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tree-photo";
      button.setAttribute("aria-label", "查看照片 " + photo.name);
      button.setAttribute("aria-haspopup", "dialog");
      const thumb = new Image();
      thumb.alt = "";
      thumb.src = photo.thumb;
      button.append(thumb);
      button.addEventListener("click", () => show(i));
      // Distribute ornaments along the boughs, with stable slots as more files arrive.
      const u = 0.24 + ((0.47 + i * 0.618034) % 1) * 0.69;
      const angle = 1.02 + i * 2.399963;
      const r = 0.04 + Math.pow(u, 0.86) * 0.77;
      const outAngle = angle + 0.19;
      const outRadius = 0.65 + ((i * 0.31 + 0.2) % 1) * 0.43;
      photos.push({ ...photo, button,
        x: r * Math.cos(angle), y: 1.008 - 1.94 * u, z: r * Math.sin(angle),
        outX: outRadius * Math.cos(outAngle), outY: 0.93 - 2 * u, outZ: outRadius * Math.sin(outAngle),
        tilt: Math.round(5 * Math.sin(i * 1.9 + 0.65))
      });
      layer.append(button);
      if (!frame) render();
    }

    async function add(files) {
      let added = 0, invalid = 0, overflow = 0;
      for (const file of files) {
        if (disposed) return;
        if (photos.length === limit) { overflow++; continue; }
        let photo;
        try { photo = await readPhoto(file); }
        catch { invalid++; continue; }
        if (disposed) { releasePhoto(photo); return; }
        attach(photo);
        added++;
      }
      const messages = [];
      if (added) messages.push("已挂上 " + added + " 张照片");
      if (invalid) messages.push(invalid + " 张无法读取");
      if (overflow) messages.push("最多可挂 " + limit + " 张，另有 " + overflow + " 张未添加");
      if (!disposed && messages.length) onStatus(messages.join("，") + "。");
    }

    function selectFiles() {
      const files = Array.from(input.files);
      input.value = "";
      imports = imports.then(() => add(files));
    }
    input.addEventListener("change", selectFiles);

    return {
      focusNext, hideFocus,
      hasPhotos: () => photos.length > 0,
      destroy() {
        disposed = true;
        cancelAnimationFrame(frame);
        observer?.disconnect();
        window.removeEventListener("resize", resize);
        input.removeEventListener("change", selectFiles);
        hideFocus();
        dialog.remove();
        for (const photo of photos) { photo.button.remove(); releasePhoto(photo); }
        photos.length = 0;
      }
    };
  };
})();
