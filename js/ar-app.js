/**
 * ar-app.js
 * Pengendali WebAR (MindAR + A-Frame):
 * - F1, F2: 1 target gambar menampilkan seluruh materi berurutan
 * - F5: Toggle Sehat vs Terdampak secara real-time
 * - F7: Posisi materi & mode perbandingan tersimpan saat target terlepas
 * - Zero-setup auto-compile: jika assets/targets/target.mind belum ada di server,
 *   otomatis menawarkan kompilasi target-ar.png langsung di browser ke Blob URL!
 * - Kontrol skala (+ / -) dan jeda/putar rotasi model 3D di HUD AR
 */

(async function initARApp() {
  const {
    loadMateriConfig,
    getSavedIndex,
    getCompareState,
    detectInAppBrowser,
    checkSecureCameraContext,
    getActiveModelSpec,
    escapeHtml,
  } = window.EduVapeConfig;
  const { createMateriUIController } = window.EduVapeUI;

  const sceneMount = document.getElementById("arSceneMount");
  const overlayEl = document.getElementById("arOverlay");
  const overlayBox = document.getElementById("arOverlayBox");
  const statusDot = document.getElementById("arStatusDot");
  const statusText = document.getElementById("arStatusText");
  const trackingHint = document.getElementById("arTrackingHint");

  const btnZoomIn = document.getElementById("btnArScaleUp");
  const btnZoomOut = document.getElementById("btnArScaleDown");
  const btnToggleSpin = document.getElementById("btnArToggleSpin");

  const SPIN_ANIMATION = "property: rotation; from: 0 0 0; to: 0 360 0; loop: true; dur: 14000; easing: linear";

  let uiController = null;
  let arModelEntity = null;
  let arSpinEntity = null;
  let isTargetVisible = false;
  let hasFoundTargetOnce = false;
  let scaleMultiplier = 1.0;
  let isSpinning = true;

  function showOverlayMessage({ title, htmlBody, actionsHtml = "", showSpinner = false }) {
    overlayEl.classList.remove("hidden");
    overlayBox.innerHTML = `
      ${showSpinner ? '<div class="spinner"></div>' : ""}
      <h2>${escapeHtml(title)}</h2>
      <div style="font-size:0.88rem;color:#c2cbc7;margin-bottom:14px;">${htmlBody}</div>
      <div class="btn-group">${actionsHtml}</div>
    `;
  }

  function hideOverlay() {
    overlayEl.classList.add("hidden");
  }

  function parseScale(scaleStr, mult) {
    const parts = String(scaleStr || "0.55 0.55 0.55")
      .trim()
      .split(/\s+/)
      .map((n) => parseFloat(n) || 0.55);
    return parts.map((n) => (n * mult).toFixed(3)).join(" ");
  }

  function updateTrackingStatus(found) {
    isTargetVisible = found;
    const currentIdx = uiController ? uiController.getCurrentIndex() + 1 : 1;
    const currentMateri = uiController ? uiController.getCurrentMateri() : null;

    if (found) {
      hasFoundTargetOnce = true;
      statusDot.className = "status-dot found";
      statusText.textContent = "Target Terdeteksi";
      if (currentMateri) {
        const spec = getActiveModelSpec(currentMateri, uiController.getCompareState());
        trackingHint.textContent = spec.label;
      }
    } else {
      statusDot.className = "status-dot lost";
      statusText.textContent = "Mencari Target";
      if (hasFoundTargetOnce) {
        trackingHint.textContent = `Target terlepas — Materi ${String(currentIdx).padStart(2, "0")} tetap tersimpan. Arahkan kamera kembali ke kartu.`;
      } else {
        trackingHint.textContent = "Arahkan kamera ke gambar target AR di tempat cukup terang.";
      }
    }
  }

  function applyModelToAR(materi, compareState) {
    if (!arModelEntity || !materi) return;
    const spec = getActiveModelSpec(materi, compareState);
    if (!spec.file) return;

    arModelEntity.removeAttribute("gltf-model");
    arModelEntity.setAttribute("gltf-model", `url(./${spec.file})`);
    arModelEntity.setAttribute("scale", parseScale(spec.skalaAR, scaleMultiplier));
    arModelEntity.setAttribute("position", spec.posisiAR);
    arModelEntity.setAttribute("rotation", spec.rotasiAR);

    if (isTargetVisible) {
      trackingHint.textContent = spec.label;
    }
  }

  function updateScale(delta) {
    scaleMultiplier = Math.max(0.55, Math.min(1.85, scaleMultiplier + delta));
    if (uiController && arModelEntity) {
      const spec = getActiveModelSpec(uiController.getCurrentMateri(), uiController.getCompareState());
      arModelEntity.setAttribute("scale", parseScale(spec.skalaAR, scaleMultiplier));
    }
  }

  function toggleSpin() {
    isSpinning = !isSpinning;
    if (arSpinEntity) {
      if (isSpinning) {
        arSpinEntity.setAttribute("animation", SPIN_ANIMATION);
      } else {
        arSpinEntity.removeAttribute("animation");
      }
    }
    if (btnToggleSpin) {
      btnToggleSpin.setAttribute("aria-pressed", String(isSpinning));
      btnToggleSpin.title = isSpinning ? "Jeda rotasi model" : "Putar model otomatis";
      btnToggleSpin.style.opacity = isSpinning ? "1" : "0.6";
    }
  }

  if (btnZoomIn) btnZoomIn.addEventListener("click", () => updateScale(0.15));
  if (btnZoomOut) btnZoomOut.addEventListener("click", () => updateScale(-0.15));
  if (btnToggleSpin) btnToggleSpin.addEventListener("click", toggleSpin);

  async function fileExists(path) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetch(path, {
        method: "HEAD",
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      });
      return res.ok;
    } catch (_) {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Gagal memuat gambar target: ${src}`));
      img.src = src;
    });
  }

  async function ensureMindArCompilerLoaded() {
    if (window.MINDAR && window.MINDAR.IMAGE && window.MINDAR.IMAGE.Compiler) {
      return window.MINDAR.IMAGE.Compiler;
    }
    try {
      const mod = await import("https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js");
      const Compiler = mod?.Compiler || window.MINDAR?.IMAGE?.Compiler;
      if (!Compiler) {
        throw new Error("Kompilator MindAR tidak tersedia di browser ini.");
      }
      window.MINDAR = window.MINDAR || {};
      window.MINDAR.IMAGE = window.MINDAR.IMAGE || {};
      window.MINDAR.IMAGE.Compiler = Compiler;
      return Compiler;
    } catch (err) {
      throw new Error(`Gagal memuat kompilator MindAR dari CDN (${err?.message || "periksa koneksi internet"}).`);
    }
  }

  async function compileTargetInBrowser(previewImagePath) {
    showOverlayMessage({
      title: "Menyiapkan Target AR",
      htmlBody: `
        <p>Mengompilasi gambar target kartu secara otomatis di perangkat Anda...</p>
        <div class="overlay-progress-bar"><div class="overlay-progress-fill" id="compileFill"></div></div>
        <p class="mono" id="compilePct" style="font-size:0.78rem;margin:0;">Memuat kompilator...</p>
      `,
      showSpinner: true,
    });

    await ensureMindArCompilerLoaded();

    const img = await loadImageEl(previewImagePath);
    const compiler = new window.MINDAR.IMAGE.Compiler();
    await compiler.compileImageTargets([img], (progress) => {
      const fill = document.getElementById("compileFill");
      const pct = document.getElementById("compilePct");
      const val = Math.min(100, Math.round(progress));
      if (fill) fill.style.width = `${val}%`;
      if (pct) pct.textContent = `${val}%`;
    });

    const buffer = await compiler.exportData();
    const blob = new Blob([buffer], { type: "application/octet-stream" });
    return URL.createObjectURL(blob);
  }

  function mountMindARScene(targetMindSrc, initialMateri, initialCompare) {
    showOverlayMessage({
      title: "Mengaktifkan Kamera AR",
      htmlBody: "Izinkan akses kamera saat browser meminta persetujuan. Kamera hanya memproses target secara lokal dan tidak merekam.",
      showSpinner: true,
    });

    const spec = getActiveModelSpec(initialMateri, initialCompare);

    sceneMount.innerHTML = `
      <a-scene
        id="eduVapeScene"
        mindar-image="imageTargetSrc: ${escapeHtml(targetMindSrc)}; autoStart: true; uiLoading: no; uiError: no; uiScanning: no; filterMinCF: 0.0005; filterBeta: 0.01;"
        color-space="sRGB"
        renderer="colorManagement: true, physicallyCorrectLights: true, antialias: true"
        vr-mode-ui="enabled: false"
        device-orientation-permission-ui="enabled: false"
      >
        <a-light type="ambient" intensity="1.25" color="#ffffff"></a-light>
        <a-light type="directional" intensity="1.15" position="1 2 2" color="#ffffff"></a-light>
        <a-light type="directional" intensity="0.5" position="-1 1 -1" color="#e5f0ec"></a-light>

        <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>

        <a-entity id="arTargetAnchor" mindar-image-target="targetIndex: 0">
          <a-ring
            color="#34a87a"
            radius-inner="0.39"
            radius-outer="0.415"
            position="0 0 0.01"
            material="opacity: 0.55; transparent: true"
          ></a-ring>

          <a-entity
            id="arModelSpin"
            position="0 0 0.25"
            rotation="0 0 0"
            animation="${SPIN_ANIMATION}"
          >
            <a-entity
              id="arModelEntity"
              gltf-model="url(./${escapeHtml(spec.file)})"
              scale="${escapeHtml(parseScale(spec.skalaAR, scaleMultiplier))}"
              position="${escapeHtml(spec.posisiAR)}"
              rotation="${escapeHtml(spec.rotasiAR)}"
            ></a-entity>
          </a-entity>
        </a-entity>
      </a-scene>
    `;

    const sceneEl = document.getElementById("eduVapeScene");
    const targetAnchor = document.getElementById("arTargetAnchor");
    arModelEntity = document.getElementById("arModelEntity");
    arSpinEntity = document.getElementById("arModelSpin");

    let arInitSettled = false;
    const arInitTimer = setTimeout(() => {
      if (arInitSettled) return;
      arInitSettled = true;
      showOverlayMessage({
        title: "Kamera AR Terlalu Lama Merespons",
        htmlBody: `
          <p>Inisialisasi kamera atau target AR melebihi batas waktu. Pastikan izin kamera sudah diberikan dan koneksi stabil.</p>
          <p>Anda dapat mencoba lagi atau menggunakan <strong>Mode 3D Tanpa Kamera</strong>.</p>
        `,
        actionsHtml: `
          <button type="button" class="btn btn-primary" onclick="window.location.reload()">Coba Lagi</button>
          <a href="./viewer.html" class="btn btn-ghost-dark">Buka Mode 3D Tanpa Kamera</a>
          <a href="./bantuan.html" class="btn btn-ghost-dark">Panduan Izin Kamera</a>
        `,
      });
    }, 20000);

    sceneEl.addEventListener("arReady", () => {
      arInitSettled = true;
      clearTimeout(arInitTimer);
      hideOverlay();
      updateTrackingStatus(false);
    });

    sceneEl.addEventListener("arError", (ev) => {
      arInitSettled = true;
      clearTimeout(arInitTimer);
      console.error("MindAR error:", ev);
      showOverlayMessage({
        title: "Kamera AR Tidak Dapat Diakses",
        htmlBody: `
          <p>Izin kamera ditolak, kamera sedang dipakai aplikasi lain, atau browser tidak mendukung WebAR.</p>
          <p>Seluruh materi dan model 3D tetap dapat dipelajari lewat <strong>Mode 3D Tanpa Kamera</strong>.</p>
        `,
        actionsHtml: `
          <a href="./viewer.html" class="btn btn-primary">Buka Mode 3D Tanpa Kamera</a>
          <a href="./bantuan.html" class="btn btn-ghost-dark">Panduan Izin Kamera</a>
          <button type="button" class="btn btn-ghost-dark" onclick="window.location.reload()">Coba Lagi</button>
        `,
      });
    });

    targetAnchor.addEventListener("targetFound", () => updateTrackingStatus(true));
    targetAnchor.addEventListener("targetLost", () => updateTrackingStatus(false));
  }

  // 1. Muat materi.json
  let config;
  try {
    config = await loadMateriConfig();
  } catch (err) {
    showOverlayMessage({
      title: "Gagal Memuat Data Materi",
      htmlBody: `<p>${escapeHtml(err.message)}</p>`,
      actionsHtml: `
        <button type="button" class="btn btn-primary" onclick="window.location.reload()">Coba Lagi</button>
        <a href="./viewer.html" class="btn btn-ghost-dark">Buka Mode 3D Tanpa Kamera</a>
        <a href="./index.html" class="btn btn-ghost-dark">Kembali ke Beranda</a>
      `,
    });
    return;
  }

  // 2. Inisialisasi UI Panel Bawah
  const startIndex = getSavedIndex(config.materi.length);
  const startCompare = getCompareState();

  uiController = createMateriUIController({
    appConfig: config.app,
    materiList: config.materi,
    initialIndex: startIndex,
    initialCompare: startCompare,
    onMateriChange: (materi, _idx, compare) => applyModelToAR(materi, compare),
    onCompareChange: (materi, _idx, compare) => applyModelToAR(materi, compare),
  });

  // 3. Cek In-App Browser & HTTPS
  const inApp = detectInAppBrowser();
  const camCheck = checkSecureCameraContext();

  if (inApp.isInApp) {
    showOverlayMessage({
      title: `Terbuka di ${inApp.appName}`,
      htmlBody: `
        <p>Browser bawaan <strong>${escapeHtml(inApp.appName)}</strong> sering memblokir kamera WebAR. Ketuk menu <strong>⋮</strong> di kanan atas lalu pilih <strong>Buka di Chrome / Safari</strong>.</p>
      `,
      actionsHtml: `
        <a href="./viewer.html" class="btn btn-primary">Buka Mode 3D Tanpa Kamera</a>
        <a href="./bantuan.html" class="btn btn-ghost-dark">Panduan Buka di Browser</a>
      `,
    });
    return;
  }

  if (!camCheck.canUseCamera) {
    showOverlayMessage({
      title: "Kamera Membutuhkan HTTPS",
      htmlBody: `
        <p>Browser hanya mengizinkan akses kamera AR melalui koneksi aman (<strong>HTTPS</strong> atau <code>localhost</code>).</p>
      `,
      actionsHtml: `
        <a href="./viewer.html" class="btn btn-primary">Buka Mode 3D Tanpa Kamera</a>
        <a href="./bantuan.html" class="btn btn-ghost-dark">Lihat Panduan</a>
      `,
    });
    return;
  }

  // 4. Cek target.mind; jika belum tersedia, tawarkan auto-compile langsung di browser!
  const targetCfg = config.app?.targetAR || {};
  const primaryMindPath = `./${targetCfg.mindFile || "assets/targets/target.mind"}`;
  const previewImagePath = `./${targetCfg.previewImage || "assets/targets/target-ar.png"}`;
  const hasPrimaryTarget = await fileExists(primaryMindPath);

  if (hasPrimaryTarget) {
    mountMindARScene(primaryMindPath, uiController.getCurrentMateri(), uiController.getCompareState());
    return;
  }

  // Auto-compile target-ar.png langsung jika MindAR Compiler tersedia
  try {
    const compiledBlobUrl = await compileTargetInBrowser(previewImagePath);
    mountMindARScene(compiledBlobUrl, uiController.getCurrentMateri(), uiController.getCompareState());
  } catch (err) {
    console.warn("Auto-compile fallback:", err);
    showOverlayMessage({
      title: "Berkas Target AR Belum Tersedia",
      htmlBody: `
        <p>${escapeHtml(err.message)}</p>
        <p>Anda dapat mengompilasi <code>target.mind</code> di halaman Kartu Target atau langsung belajar lewat Mode 3D Tanpa Kamera.</p>
      `,
      actionsHtml: `
        <a href="./viewer.html" class="btn btn-primary">Buka Mode 3D Tanpa Kamera</a>
        <a href="./kartu-target.html" class="btn btn-ghost-dark">Buka Halaman Kartu Target</a>
      `,
    });
  }
})();
