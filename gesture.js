(() => {
  "use strict";

  const bundleUrl = new URL("vendor/gesture/runtime.js", document.currentScript.src).href;
  let assetsPromise;
  let modelQueue = Promise.resolve();

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error("Unable to read gesture assets"));
      };
      document.head.append(script);
    });
  }

  async function decompress(base64) {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function loadAssets() {
    if (!window.ChristmasGestureData) await loadScript(bundleUrl);
    const { loader, wasm, model } = window.ChristmasGestureData;
    const [wasmBytes, modelBytes] = await Promise.all([decompress(wasm), decompress(model)]);
    // Blob URLs let the WASM runtime load on both localhost and a double-clicked HTML file.
    const fileset = {
      wasmLoaderPath: URL.createObjectURL(new Blob([loader], { type: "text/javascript" })),
      wasmBinaryPath: URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" }))
    };
    delete window.ChristmasGestureData;
    return { fileset, modelBytes };
  }

  async function createRecognizer(isCurrent) {
    assetsPromise ??= loadAssets().catch(error => {
      assetsPromise = null;
      throw error;
    });
    const { fileset, modelBytes } = await assetsPromise;
    // MediaPipe uses a single global module factory while creating a recognizer.
    const pending = modelQueue.then(() => isCurrent() && window.ChristmasGestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: modelBytes, delegate: "CPU" },
      runningMode: "VIDEO",
      numHands: 1
    }));
    modelQueue = pending.then(() => {}, () => {});
    return pending;
  }

  function errorMessage(error, stage) {
    if (stage === "camera") {
      if (error.name === "NotAllowedError" || error.name === "SecurityError") return "请在浏览器中允许访问摄像头，再开启手势。";
      if (error.name === "NotFoundError") return "没有找到摄像头，可以点击圣诞树互动。";
      if (error.name === "NotReadableError") return "摄像头正被占用，请关闭其他使用摄像头的应用。";
      return "摄像头无法启动，可以点击圣诞树互动。";
    }
    return "手势模型无法运行，请使用新版浏览器或点击圣诞树互动。";
  }

  window.createGestureController = ({ onGesture = () => {}, onStatus = () => {} } = {}) => {
    let current = null;

    function release(run) {
      cancelAnimationFrame(run.frame);
      for (const track of run.stream?.getTracks() || []) {
        track.onended = null;
        track.stop();
      }
      if (run.video) {
        run.video.pause();
        run.video.srcObject = null;
        run.video.remove();
      }
      run.recognizer?.close();
    }

    function fail(run, message) {
      if (current !== run) return;
      current = null;
      release(run);
      onStatus("error", message);
    }

    function recognize(run, time) {
      if (current !== run) return;
      const video = run.video;
      if (video.readyState >= 2 && video.currentTime !== run.videoTime && time - run.lastRead >= 90) {
        run.lastRead = time;
        run.videoTime = video.currentTime;
        let result;
        try {
          result = run.recognizer.recognizeForVideo(video, time);
        } catch (error) {
          fail(run, errorMessage(error, "model"));
          return;
        }
        const category = result.gestures[0]?.[0];
        const gesture = category?.score >= 0.58
          ? ({ Open_Palm: "open", Closed_Fist: "closed", Pointing_Up: "point" })[category.categoryName]
          : null;
        if (gesture !== run.candidate) {
          run.candidate = gesture;
          run.since = time;
        }
        if (gesture && gesture !== run.lastGesture && time - run.since >= 140) {
          run.lastGesture = gesture;
          onGesture(gesture);
        } else if (!gesture && time - run.since > 500) {
          run.lastGesture = null;
        }
      }
      if (current === run) run.frame = requestAnimationFrame(time => recognize(run, time));
    }

    async function initialize(run) {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(run, "请在支持摄像头的浏览器中，用 HTTPS 或本机地址打开页面。");
        return false;
      }
      let stage = "camera";
      onStatus("loading", "正在开启摄像头…");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }
        });
        if (current !== run) {
          stream.getTracks().forEach(track => track.stop());
          return false;
        }
        run.stream = stream;
        for (const track of stream.getVideoTracks()) {
          track.onended = () => fail(run, "摄像头连接已断开，请重新开启手势。");
        }
        const video = document.createElement("video");
        run.video = video;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute("aria-hidden", "true");
        video.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
        video.srcObject = stream;
        document.body.append(video);
        await video.play();
        if (current !== run) return false;
        stage = "model";
        onStatus("loading", "正在载入手势识别…");
        const recognizer = await createRecognizer(() => current === run);
        if (current !== run) {
          if (recognizer) recognizer.close();
          return false;
        }
        run.recognizer = recognizer;
        onStatus("active", "张掌散开，握拳聚拢，竖起食指查看照片");
        run.frame = requestAnimationFrame(time => recognize(run, time));
        return true;
      } catch (error) {
        fail(run, errorMessage(error, stage));
        return false;
      }
    }

    function stop() {
      if (!current) return;
      const run = current;
      current = null;
      release(run);
      onStatus("stopped");
    }

    window.addEventListener("pagehide", stop);
    return {
      start() {
        if (current) return current.ready;
        const run = { frame: 0, lastRead: -Infinity, videoTime: -1, since: 0 };
        current = run;
        run.ready = initialize(run);
        return run.ready;
      },
      stop
    };
  };
})();
