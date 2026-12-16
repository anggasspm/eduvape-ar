/**
 * config-loader.js
 * - Memuat data materi dari data/materi.json (F10)
 * - Menyimpan posisi materi & mode perbandingan di sessionStorage (F7)
 * - Mendeteksi in-app browser & dukungan HTTPS/kamera (F8)
 */

(function (global) {
  const STORAGE_KEY_INDEX = "eduvape_materi_index";
  const STORAGE_KEY_COMPARE = "eduvape_compare_state";

  async function loadMateriConfig(url = "./data/materi.json") {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;

    let res;
    try {
      res = await fetch(url, {
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      });
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error("Waktu tunggu habis saat memuat data materi. Periksa koneksi atau status port forwarding.");
      }
      throw new Error("Gagal terhubung ke server untuk memuat data materi. Jika memakai VS Code Ports, pastikan Port Visibility diatur ke Public atau coba muat ulang.");
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (!res.ok) {
      throw new Error(`Gagal memuat berkas materi (${res.status}). Pastikan dijalankan melalui server HTTP/HTTPS.`);
    }

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      throw new Error("Server mengembalikan halaman HTML alih-alih JSON materi. Jika memakai VS Code Ports, pastikan Port Visibility sudah Public.");
    }

    const data = await res.json();
    if (!data || !Array.isArray(data.materi) || data.materi.length === 0) {
      throw new Error("Format data/materi.json tidak valid atau daftar materi kosong.");
    }
    return data;
  }

  function getSavedIndex(total) {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = parseInt(params.get("materi"), 10);
    if (!Number.isNaN(fromQuery) && fromQuery >= 1 && fromQuery <= total) {
      return fromQuery - 1;
    }
    try {
      const saved = parseInt(sessionStorage.getItem(STORAGE_KEY_INDEX), 10);
      if (!Number.isNaN(saved) && saved >= 0 && saved < total) {
        return saved;
      }
    } catch (_) {
      // Abaikan jika storage dibatasi
    }
    return 0;
  }

  function saveIndex(index) {
    try {
      sessionStorage.setItem(STORAGE_KEY_INDEX, String(index));
    } catch (_) {
      // Abaikan
    }
  }

  function getCompareState() {
    try {
      const val = sessionStorage.getItem(STORAGE_KEY_COMPARE);
      return val === "terdampak" ? "terdampak" : "sehat";
    } catch (_) {
      return "sehat";
    }
  }

  function saveCompareState(state) {
    try {
      sessionStorage.setItem(STORAGE_KEY_COMPARE, state);
    } catch (_) {
      // Abaikan
    }
  }

  function detectInAppBrowser() {
    const ua = navigator.userAgent || "";
    const patterns = [
      { name: "WhatsApp", regex: /WhatsApp/i },
      { name: "Instagram", regex: /Instagram/i },
      { name: "Facebook", regex: /FBAN|FBAV|FB_IAB/i },
      { name: "LINE", regex: /Line\//i },
      { name: "TikTok", regex: /TikTok|BytedanceWebview|musical_ly/i },
      { name: "Browser bawaan aplikasi", regex: /; wv\)/i },
    ];
    for (const item of patterns) {
      if (item.regex.test(ua)) {
        return { isInApp: true, appName: item.name };
      }
    }
    return { isInApp: false, appName: "" };
  }

  function checkSecureCameraContext() {
    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    const isHttps = window.location.protocol === "https:";
    const hasMediaDevices = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    return {
      isSecure: isHttps || isLocalhost,
      hasMediaDevices,
      canUseCamera: (isHttps || isLocalhost) && hasMediaDevices,
    };
  }

  function renderInAppBanner(containerEl) {
    if (!containerEl) return;
    const info = detectInAppBrowser();
    if (!info.isInApp) {
      containerEl.classList.add("hidden");
      return;
    }
    containerEl.classList.remove("hidden");
    containerEl.innerHTML = `
      <h4>Terbuka dari ${escapeHtml(info.appName)}</h4>
      <p>Browser bawaan aplikasi chat/sosial media sering memblokir akses kamera AR. Agar AR lancar, ketuk menu <strong>⋮</strong> atau <strong>Bagikan</strong> lalu pilih <strong>Buka di Chrome / Safari</strong>.</p>
      <div class="btn-row">
        <button type="button" class="btn btn-secondary btn-sm" id="btnCopyUrlBanner">Salin Link Halaman</button>
        <a href="./viewer.html" class="btn btn-primary btn-sm">Buka Mode Tanpa Kamera</a>
      </div>
    `;
    const btn = containerEl.querySelector("#btnCopyUrlBanner");
    if (btn) {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          btn.textContent = "Link tersalin!";
        } catch (_) {
          prompt("Salin link ini lalu tempel di Chrome/Safari:", window.location.href);
        }
      });
    }
  }

  function getActiveModelSpec(materi, compareState) {
    const model = materi.model || {};
    if (model.modePerbandingan && model.sehat && model.terdampak) {
      const active = compareState === "terdampak" ? model.terdampak : model.sehat;
      return {
        isComparison: true,
        state: compareState === "terdampak" ? "terdampak" : "sehat",
        file: active.file,
        label: active.label,
        deskripsi: active.deskripsi,
        skalaAR: model.skalaAR || "0.55 0.55 0.55",
        posisiAR: model.posisiAR || "0 0.05 0",
        rotasiAR: model.rotasiAR || "0 0 0",
      };
    }
    const utama = model.utama || {};
    return {
      isComparison: false,
      state: "utama",
      file: utama.file || "",
      label: utama.label || materi.labelAR || materi.judul,
      deskripsi: utama.deskripsi || "",
      skalaAR: model.skalaAR || "0.55 0.55 0.55",
      posisiAR: model.posisiAR || "0 0.05 0",
      rotasiAR: model.rotasiAR || "0 0 0",
    };
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  global.EduVapeConfig = {
    loadMateriConfig,
    getSavedIndex,
    saveIndex,
    getCompareState,
    saveCompareState,
    detectInAppBrowser,
    checkSecureCameraContext,
    renderInAppBanner,
    getActiveModelSpec,
    escapeHtml,
  };
})(window);
