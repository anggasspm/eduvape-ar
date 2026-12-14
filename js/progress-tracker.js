/**
 * progress-tracker.js (F12)
 * Pencatatan progres belajar lokal & sepenuhnya anonim (tanpa data pribadi).
 * Menyimpan: materi yang telah dibuka, interaksi perbandingan Sehat/Terdampak,
 * jawaban & skor kuis singkat (F13), serta perkiraan durasi sesi.
 */

(function (global) {
  const KEY = "eduvape_anonymous_progress_v1";

  function defaultState() {
    return {
      startedAt: Date.now(),
      visitedIds: [],
      comparedIds: [],
      videoOpenedIds: [],
      quizAnswers: {}, // { [materiId]: { chosen: number, correct: boolean } }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed || {});
    } catch (_) {
      return defaultState();
    }
  }

  function saveState(st) {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch (_) {
      // Abaikan jika penyimpanan dibatasi browser
    }
  }

  function recordVisit(materiId) {
    if (!materiId) return;
    const st = loadState();
    if (!st.visitedIds.includes(materiId)) {
      st.visitedIds.push(materiId);
      saveState(st);
    }
  }

  function recordCompare(materiId) {
    if (!materiId) return;
    const st = loadState();
    if (!st.comparedIds.includes(materiId)) {
      st.comparedIds.push(materiId);
      saveState(st);
    }
  }

  function recordVideoOpen(materiId) {
    if (!materiId) return;
    const st = loadState();
    if (!st.videoOpenedIds.includes(materiId)) {
      st.videoOpenedIds.push(materiId);
      saveState(st);
    }
  }

  function recordQuizAnswer(materiId, chosenIndex, isCorrect) {
    if (!materiId) return;
    const st = loadState();
    st.quizAnswers[materiId] = {
      chosen: chosenIndex,
      correct: Boolean(isCorrect),
      answeredAt: Date.now(),
    };
    saveState(st);
  }

  function getSummary(materiList) {
    const st = loadState();
    const totalMateri = Array.isArray(materiList) ? materiList.length : 0;
    const validIds = new Set((materiList || []).map((m) => m.id));
    const visitedCount = st.visitedIds.filter((id) => validIds.has(id)).length;

    const quizTopics = (materiList || []).filter((m) => m.kuis && Array.isArray(m.kuis.pilihan));
    let quizAnswered = 0;
    let quizCorrect = 0;
    for (const m of quizTopics) {
      const ans = st.quizAnswers[m.id];
      if (ans) {
        quizAnswered += 1;
        if (ans.correct) quizCorrect += 1;
      }
    }

    const elapsedSec = Math.max(1, Math.round((Date.now() - (st.startedAt || Date.now())) / 1000));
    const minutes = Math.floor(elapsedSec / 60);
    const seconds = elapsedSec % 60;

    return {
      totalMateri,
      visitedCount,
      visitedIds: st.visitedIds,
      comparedCount: st.comparedIds.filter((id) => validIds.has(id)).length,
      videoOpenedCount: st.videoOpenedIds.filter((id) => validIds.has(id)).length,
      quizTotal: quizTopics.length,
      quizAnswered,
      quizCorrect,
      quizAnswers: st.quizAnswers,
      elapsedLabel: minutes > 0 ? `${minutes} mnt ${seconds} dtk` : `${seconds} dtk`,
    };
  }

  function resetProgress() {
    try {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem("eduvape_materi_index");
      sessionStorage.removeItem("eduvape_compare_state");
    } catch (_) {
      // Abaikan
    }
  }

  global.EduVapeProgress = {
    loadState,
    recordVisit,
    recordCompare,
    recordVideoOpen,
    recordQuizAnswer,
    getSummary,
    resetProgress,
  };
})(window);
