/**
 * ui-components.js
 * Kontroler UI bersama untuk ar.html dan viewer.html:
 * - Tab panel bawah: Materi | Kuis (F13) | Video & Sumber (F6, F9)
 * - Toggle perbandingan organ Sehat vs Terdampak (F5)
 * - Navigasi Sebelumnya/Berikutnya + indikator 01/05 + pips interaktif (F3)
 * - Modal Video YouTube ramah iOS (tap-to-play) + fallback ringkasan & pencarian (F6)
 * - Modal Ringkasan Belajar anonim (F12)
 */

(function (global) {
  const { escapeHtml, getActiveModelSpec } = global.EduVapeConfig;
  const Progress = global.EduVapeProgress;

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function createMateriUIController(options) {
    const {
      appConfig = {},
      materiList,
      initialIndex = 0,
      initialCompare = "sehat",
      onMateriChange,
      onCompareChange,
    } = options;

    let currentIndex = initialIndex;
    let compareState = initialCompare;
    let activeTab = "materi"; // "materi" | "kuis" | "sumber"

    // Elemen DOM panel bawah
    const sheetEl = document.getElementById("materiSheet");
    let isCollapsed = sheetEl ? sheetEl.classList.contains("collapsed") : false;

    const btnToggleSheet = document.getElementById("btnToggleSheet");
    const progressFillEl = document.getElementById("progressFill");
    const stepNumEl = document.getElementById("materiStepNum");
    const kategoriEl = document.getElementById("materiKategori");
    const judulEl = document.getElementById("materiJudul");
    const compareBarEl = document.getElementById("compareBar");
    const btnSehat = document.getElementById("btnCompareSehat");
    const btnTerdampak = document.getElementById("btnCompareTerdampak");
    const modelCaptionEl = document.getElementById("modelCaption");

    // Tab buttons & panes
    const tabBtns = Array.from(document.querySelectorAll("[data-sheet-tab]"));
    const tabPaneMateri = document.getElementById("tabPaneMateri");
    const tabPaneKuis = document.getElementById("tabPaneKuis");
    const tabPaneSumber = document.getElementById("tabPaneSumber");
    const quizTabDot = document.getElementById("quizTabDot");

    // Konten tab Materi
    const ringkasanEl = document.getElementById("materiRingkasan");
    const poinListEl = document.getElementById("materiPoin");
    const reviewNoteEl = document.getElementById("materiReviewNote");

    // Konten tab Kuis (F13)
    const quizContainerEl = document.getElementById("quizContainer");

    // Konten tab Video & Sumber (F6, F9)
    const videoCardTitleEl = document.getElementById("videoCardTitle");
    const videoCardMetaEl = document.getElementById("videoCardMeta");
    const btnOpenVideo = document.getElementById("btnOpenVideo");
    const sourceListInlineEl = document.getElementById("sourceListInline");
    const assetCreditInlineEl = document.getElementById("assetCreditInline");

    // Navigasi bawah (F3)
    const btnPrev = document.getElementById("btnPrevMateri");
    const btnNext = document.getElementById("btnNextMateri");
    const indicatorEl = document.getElementById("navIndicator");
    const navPipsEl = document.getElementById("navPips");

    // Modal Video YouTube (F6)
    const videoModal = document.getElementById("videoModal");
    const videoModalTitle = document.getElementById("videoModalTitle");
    const videoFrameWrap = document.getElementById("videoFrameWrap");
    const videoFallbackEl = document.getElementById("videoFallback");
    const btnCloseVideo = document.getElementById("btnCloseVideo");

    // Modal Ringkasan Belajar (F12)
    const summaryModal = document.getElementById("summaryModal");
    const summaryStatsEl = document.getElementById("summaryStats");
    const summaryBodyEl = document.getElementById("summaryBody");
    const btnCloseSummary = document.getElementById("btnCloseSummary");
    const btnResetProgress = document.getElementById("btnResetProgress");
    const btnCopySummary = document.getElementById("btnCopySummary");

    function getCurrentMateri() {
      return materiList[currentIndex];
    }

    function setActiveTab(tabName) {
      activeTab = tabName;
      tabBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-sheet-tab") === tabName);
      });
      if (tabPaneMateri) tabPaneMateri.classList.toggle("hidden", tabName !== "materi");
      if (tabPaneKuis) tabPaneKuis.classList.toggle("hidden", tabName !== "kuis");
      if (tabPaneSumber) tabPaneSumber.classList.toggle("hidden", tabName !== "sumber");
    }

    function renderQuiz(materi) {
      if (!quizContainerEl) return;
      const kuis = materi.kuis;
      const saved = Progress ? Progress.loadState().quizAnswers[materi.id] : null;

      if (quizTabDot) {
        quizTabDot.classList.toggle("hidden", !saved);
      }

      if (!kuis || !Array.isArray(kuis.pilihan)) {
        quizContainerEl.innerHTML = `<p class="summary-text" style="color:var(--ink-muted);">Belum ada pertanyaan cek pemahaman untuk materi ini.</p>`;
        return;
      }

      const letters = ["A", "B", "C", "D"];
      const optionsHtml = kuis.pilihan
        .map((opt, idx) => {
          let cls = "quiz-option";
          if (saved) {
            if (idx === kuis.jawabanBenar) cls += " correct";
            else if (idx === saved.chosen && !saved.correct) cls += " wrong";
          }
          return `
            <button type="button" class="${cls}" data-quiz-choice="${idx}">
              <span class="quiz-letter">${letters[idx] || idx + 1}</span>
              <span>${escapeHtml(opt)}</span>
            </button>
          `;
        })
        .join("");

      const feedbackHtml = saved
        ? `
          <div class="quiz-feedback ${saved.correct ? "ok" : "err"}">
            <strong>${saved.correct ? "Jawaban tepat." : "Belum tepat."}</strong>
            ${escapeHtml(kuis.penjelasan || "")}
          </div>
        `
        : `<p style="margin:0;font-size:0.78rem;color:var(--ink-muted);">Pilih satu jawaban untuk memeriksa pemahaman Anda.</p>`;

      quizContainerEl.innerHTML = `
        <p class="quiz-question">${escapeHtml(kuis.pertanyaan)}</p>
        <div class="quiz-options">${optionsHtml}</div>
        ${feedbackHtml}
      `;

      quizContainerEl.querySelectorAll("[data-quiz-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const chosen = parseInt(btn.getAttribute("data-quiz-choice"), 10);
          const isCorrect = chosen === kuis.jawabanBenar;
          if (Progress) {
            Progress.recordQuizAnswer(materi.id, chosen, isCorrect);
          }
          renderQuiz(materi);
          renderNavPips();
        });
      });
    }

    function renderNavPips() {
      if (!navPipsEl) return;
      const visited = Progress ? new Set(Progress.loadState().visitedIds) : new Set();
      navPipsEl.innerHTML = materiList
        .map((m, idx) => {
          let cls = "nav-pip";
          if (idx === currentIndex) cls += " active";
          else if (visited.has(m.id)) cls += " visited";
          return `<button type="button" class="${cls}" data-jump-idx="${idx}" aria-label="Buka materi ${idx + 1}: ${escapeHtml(m.judul)}"></button>`;
        })
        .join("");

      navPipsEl.querySelectorAll("[data-jump-idx]").forEach((pip) => {
        pip.addEventListener("click", () => {
          const targetIdx = parseInt(pip.getAttribute("data-jump-idx"), 10);
          setIndex(targetIdx);
        });
      });
    }

    function render() {
      const m = getCurrentMateri();
      const total = materiList.length;
      const spec = getActiveModelSpec(m, compareState);

      if (Progress) {
        Progress.recordVisit(m.id);
      }

      if (progressFillEl) {
        progressFillEl.style.width = `${((currentIndex + 1) / total) * 100}%`;
      }
      if (stepNumEl) {
        stepNumEl.textContent = `${pad2(currentIndex + 1)} / ${pad2(total)}`;
      }
      if (kategoriEl) {
        kategoriEl.textContent = m.kategori || "Materi";
      }
      if (judulEl) {
        judulEl.textContent = m.judul;
      }

      // Toggle Sehat vs Terdampak (F5)
      if (compareBarEl) {
        if (spec.isComparison) {
          compareBarEl.classList.remove("hidden");
          btnSehat.className = `compare-btn ${spec.state === "sehat" ? "active-sehat" : ""}`;
          btnTerdampak.className = `compare-btn ${spec.state === "terdampak" ? "active-terdampak" : ""}`;
        } else {
          compareBarEl.classList.add("hidden");
        }
      }

      if (modelCaptionEl) {
        modelCaptionEl.innerHTML = `<strong>${escapeHtml(spec.label)}:</strong> ${escapeHtml(spec.deskripsi)}`;
      }

      // Tab Materi
      if (ringkasanEl) ringkasanEl.textContent = m.ringkasan || "";
      if (poinListEl) {
        const points = Array.isArray(m.poinPenting) ? m.poinPenting : [];
        poinListEl.innerHTML = points.map((p) => `<li>${escapeHtml(p)}</li>`).join("");
      }
      if (reviewNoteEl) {
        if (m.catatanPeninjauan) {
          reviewNoteEl.classList.remove("hidden");
          reviewNoteEl.textContent = m.catatanPeninjauan;
        } else {
          reviewNoteEl.classList.add("hidden");
        }
      }

      // Tab Kuis (F13)
      renderQuiz(m);

      // Tab Video & Sumber (F6, F9)
      if (videoCardTitleEl) {
        videoCardTitleEl.textContent = m.video?.judul || "Video Edukasi Terkait";
      }
      if (videoCardMetaEl) {
        const hasYt = !!(m.video?.youtubeId || "").trim();
        const durasi = m.video?.durasi ? `${m.video.durasi} · ` : "";
        videoCardMetaEl.textContent = hasYt
          ? `${durasi}Siap diputar di panel overlay`
          : `${durasi}Ringkasan & rujukan video edukasi`;
      }
      if (sourceListInlineEl) {
        const list = Array.isArray(m.sumber) ? m.sumber : [];
        sourceListInlineEl.innerHTML = list
          .map(
            (s) => `
            <li class="source-item">
              <strong>${escapeHtml(s.lembaga)} (${escapeHtml(s.tahun || "-")})</strong>
              <div>${escapeHtml(s.judul)}</div>
              ${s.url ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.url)}</a>` : ""}
            </li>
          `
          )
          .join("");
      }
      if (assetCreditInlineEl) {
        assetCreditInlineEl.textContent = m.kreditAset || "Model 3D ilustratif internal.";
      }

      // Navigasi bawah
      if (btnPrev) btnPrev.disabled = currentIndex === 0;
      if (btnNext) {
        btnNext.disabled = false;
        btnNext.textContent = currentIndex === total - 1 ? "Ringkasan" : "Berikutnya";
      }
      if (indicatorEl) {
        indicatorEl.textContent = `${pad2(currentIndex + 1)} / ${pad2(total)}`;
      }
      renderNavPips();
    }

    function setIndex(newIndex) {
      if (newIndex < 0 || newIndex >= materiList.length) return;
      currentIndex = newIndex;
      global.EduVapeConfig.saveIndex(currentIndex);
      setActiveTab("materi");
      render();
      if (typeof onMateriChange === "function") {
        onMateriChange(getCurrentMateri(), currentIndex, compareState);
      }
    }

    function setCompare(newState) {
      if (compareState === newState) return;
      compareState = newState;
      global.EduVapeConfig.saveCompareState(compareState);
      if (Progress) {
        Progress.recordCompare(getCurrentMateri().id);
      }
      render();
      if (typeof onCompareChange === "function") {
        onCompareChange(getCurrentMateri(), currentIndex, compareState);
      }
    }

    function openVideoModal() {
      const m = getCurrentMateri();
      const v = m.video;
      if (!v || !videoModal) return;

      if (Progress) Progress.recordVideoOpen(m.id);

      videoModalTitle.textContent = v.judul || "Video Edukasi";
      const ytId = (v.youtubeId || "").trim();

      if (ytId) {
        videoFrameWrap.innerHTML = `
          <div class="video-placeholder">
            <strong>${escapeHtml(v.judul || "Video Edukasi")}</strong>
            <p>Ketuk tombol di bawah untuk memuat pemutar YouTube (memenuhi kebijakan interaksi pemutaran di Android &amp; iOS).</p>
            <button type="button" class="btn btn-primary btn-sm" id="btnStartYoutube">Putar Video</button>
          </div>
        `;
        const startBtn = videoFrameWrap.querySelector("#btnStartYoutube");
        startBtn.addEventListener("click", () => {
          const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?rel=0&playsinline=1&autoplay=1`;
          videoFrameWrap.innerHTML = `
            <iframe
              src="${embedUrl}"
              title="${escapeHtml(v.judul || "Video Edukasi")}"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen>
            </iframe>
          `;
        });
      } else {
        const ytSearchBtn = v.pencarianYoutube
          ? `<a href="${escapeHtml(v.pencarianYoutube)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Cari Video Terkait di YouTube</a>`
          : "";
        videoFrameWrap.innerHTML = `
          <div class="video-placeholder">
            <strong>Slot Embed YouTube Siap Diisi Peneliti</strong>
            <p>Isi <code>video.youtubeId</code> di <code>data/materi.json</code> setelah video disetujui pembimbing. Sementara itu, gunakan ringkasan atau tautan rujukan di bawah.</p>
            ${ytSearchBtn}
          </div>
        `;
      }

      const fallbackLink = v.tautanCadangan
        ? `<p style="margin-top:8px;"><a href="${escapeHtml(v.tautanCadangan)}" target="_blank" rel="noopener noreferrer">Buka referensi resmi terkait &rarr;</a></p>`
        : "";

      videoFallbackEl.innerHTML = `
        <div class="banner banner-info" style="margin-bottom:0;">
          <h4>Ringkasan Materi Video (Cadangan)</h4>
          <p>${escapeHtml(v.ringkasanCadangan || m.ringkasan)}</p>
          ${fallbackLink}
        </div>
      `;

      videoModal.classList.remove("hidden");
    }

    function closeVideoModal() {
      if (!videoModal) return;
      videoModal.classList.add("hidden");
      if (videoFrameWrap) videoFrameWrap.innerHTML = "";
    }

    function openSummaryModal() {
      if (!summaryModal || !Progress) return;
      const sum = Progress.getSummary(materiList);

      summaryStatsEl.innerHTML = `
        <div class="stat-box">
          <span class="stat-value">${sum.visitedCount}/${sum.totalMateri}</span>
          <span class="stat-label">Materi Dibaca</span>
        </div>
        <div class="stat-box">
          <span class="stat-value">${sum.quizCorrect}/${sum.quizTotal}</span>
          <span class="stat-label">Kuis Benar</span>
        </div>
        <div class="stat-box">
          <span class="stat-value">${escapeHtml(sum.elapsedLabel)}</span>
          <span class="stat-label">Durasi Sesi</span>
        </div>
      `;

      const checklistHtml = materiList
        .map((m, i) => {
          const isVisited = sum.visitedIds.includes(m.id);
          const q = sum.quizAnswers[m.id];
          const qText = q ? (q.correct ? "Kuis benar" : "Kuis dicoba") : "Kuis belum dijawab";
          return `
            <li class="source-item" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div>
                <strong>${pad2(i + 1)}. ${escapeHtml(m.judul)}</strong>
                <span style="font-size:0.78rem;color:var(--ink-muted);">${isVisited ? "Sudah dibuka" : "Belum dibuka"} · ${qText}</span>
              </div>
              <span class="tag ${isVisited ? "tag-pine" : ""}">${isVisited ? "Selesai" : "Tertunda"}</span>
            </li>
          `;
        })
        .join("");

      const kues = appConfig.kuesioner;
      const kuesHtml =
        kues && kues.aktif && kues.url
          ? `
            <div class="banner banner-info" style="margin-top:12px;">
              <h4>${escapeHtml(kues.judul || "Kuesioner Penelitian")}</h4>
              <p>${escapeHtml(kues.deskripsi || "Lanjutkan pengisian kuesioner pasca-intervensi.")}</p>
              <a href="${escapeHtml(kues.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Buka Kuesioner</a>
            </div>
          `
          : "";

      summaryBodyEl.innerHTML = `
        <ul class="source-list">${checklistHtml}</ul>
        ${kuesHtml}
        <p style="font-size:0.78rem;color:var(--ink-muted);margin:10px 0 0;">
          Catatan privasi: Ringkasan ini tersimpan lokal di perangkat Anda dan bersifat anonim (tidak mengumpulkan nama atau data pribadi).
        </p>
      `;

      summaryModal.classList.remove("hidden");
    }

    function closeSummaryModal() {
      if (summaryModal) summaryModal.classList.add("hidden");
    }

    // Pasang Event Listeners
    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (isCollapsed && sheetEl) {
          isCollapsed = false;
          sheetEl.classList.remove("collapsed");
          if (btnToggleSheet) btnToggleSheet.textContent = "Lipat Panel";
        }
        setActiveTab(btn.getAttribute("data-sheet-tab"));
      });
    });

    if (btnPrev) btnPrev.addEventListener("click", () => setIndex(currentIndex - 1));
    if (btnNext) {
      btnNext.addEventListener("click", () => {
        if (currentIndex === materiList.length - 1) {
          openSummaryModal();
        } else {
          setIndex(currentIndex + 1);
        }
      });
    }

    if (btnSehat) btnSehat.addEventListener("click", () => setCompare("sehat"));
    if (btnTerdampak) btnTerdampak.addEventListener("click", () => setCompare("terdampak"));
    if (btnOpenVideo) btnOpenVideo.addEventListener("click", openVideoModal);
    if (btnCloseVideo) btnCloseVideo.addEventListener("click", closeVideoModal);
    if (btnCloseSummary) btnCloseSummary.addEventListener("click", closeSummaryModal);

    if (btnResetProgress && Progress) {
      btnResetProgress.addEventListener("click", () => {
        Progress.resetProgress();
        closeSummaryModal();
        setIndex(0);
      });
    }

    if (btnCopySummary && Progress) {
      btnCopySummary.addEventListener("click", async () => {
        const sum = Progress.getSummary(materiList);
        const text = `Ringkasan Sesi EduVape AR | Materi: ${sum.visitedCount}/${sum.totalMateri} | Kuis Benar: ${sum.quizCorrect}/${sum.quizTotal} | Perbandingan Organ: ${sum.comparedCount} | Durasi: ${sum.elapsedLabel}`;
        try {
          await navigator.clipboard.writeText(text);
          btnCopySummary.textContent = "Ringkasan Tersalin";
          setTimeout(() => (btnCopySummary.textContent = "Salin Ringkasan"), 2000);
        } catch (_) {
          prompt("Salin ringkasan sesi:", text);
        }
      });
    }

    if (videoModal) {
      videoModal.addEventListener("click", (e) => {
        if (e.target === videoModal) closeVideoModal();
      });
    }
    if (summaryModal) {
      summaryModal.addEventListener("click", (e) => {
        if (e.target === summaryModal) closeSummaryModal();
      });
    }

    if (btnToggleSheet && sheetEl) {
      btnToggleSheet.textContent = isCollapsed ? "Buka Panel" : "Lipat Panel";
      btnToggleSheet.addEventListener("click", () => {
        isCollapsed = !isCollapsed;
        sheetEl.classList.toggle("collapsed", isCollapsed);
        btnToggleSheet.textContent = isCollapsed ? "Buka Panel" : "Lipat Panel";
      });
    }

    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" && currentIndex < materiList.length - 1) setIndex(currentIndex + 1);
      if (e.key === "ArrowLeft" && currentIndex > 0) setIndex(currentIndex - 1);
      if (e.key === "Escape") {
        closeVideoModal();
        closeSummaryModal();
      }
    });

    setActiveTab("materi");
    render();

    return {
      getCurrentMateri,
      getCurrentIndex: () => currentIndex,
      getCompareState: () => compareState,
      setIndex,
      setCompare,
      openSummaryModal,
      render,
    };
  }

  global.EduVapeUI = {
    createMateriUIController,
  };
})(window);
