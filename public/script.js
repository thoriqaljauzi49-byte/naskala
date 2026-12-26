// ===== Elemen DOM =====
const uploadForm = document.getElementById("uploadForm");
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const fileLabel = document.getElementById("fileLabel");
const startPageInput = document.getElementById("startPage");
const endPageInput = document.getElementById("endPage");
const notesInput = document.getElementById("notesInput");
const initialPrompt = document.getElementById("initialPrompt");
const analyzeBtn = document.getElementById("analyzeBtn");
const uploadStatus = document.getElementById("uploadStatus");
const activeFilePill = document.getElementById("activeFilePill");

const quotaCountEl = document.getElementById("quotaCount");
const sessionBadge = document.getElementById("sessionBadge");
const resetBtn = document.getElementById("resetBtn");

const tabChat = document.getElementById("tabChat");
const tabCards = document.getElementById("tabCards");
const cardTabBadge = document.getElementById("cardTabBadge");
const panelChat = document.getElementById("panelChat");
const panelCards = document.getElementById("panelCards");

const chatMessages = document.getElementById("chatMessages");
const quickActions = document.getElementById("quickActions");
const chatForm = document.getElementById("chatForm");
const questionInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");

const fcCountSelect = document.getElementById("fcCount");
const fcTopicInput = document.getElementById("fcTopic");
const genCardsBtn = document.getElementById("genCardsBtn");
const fcStatus = document.getElementById("fcStatus");
const fcToolbar = document.getElementById("fcToolbar");
const shuffleBtn = document.getElementById("shuffleBtn");
const filterBtn = document.getElementById("filterBtn");
const resetProgressBtn = document.getElementById("resetProgressBtn");
const openManualBtn = document.getElementById("openManualBtn");
const emptyManualBtn = document.getElementById("emptyManualBtn");
const fcProgressWrap = document.getElementById("fcProgressWrap");
const fcProgressText = document.getElementById("fcProgressText");
const fcMasteredText = document.getElementById("fcMasteredText");
const fcProgressFill = document.getElementById("fcProgressFill");

const fcEmpty = document.getElementById("fcEmpty");
const fcDone = document.getElementById("fcDone");
const fcDoneShowAllBtn = document.getElementById("fcDoneShowAllBtn");
const fcDoneResetBtn = document.getElementById("fcDoneResetBtn");
const fcStage = document.getElementById("fcStage");
const fcCard = document.getElementById("fcCard");
function createFlipCardPhysics(cardEl) {
  if (!cardEl) return null;

  const sceneEl = cardEl.closest(".fc-scene");
  const frontEl = cardEl.querySelector(".fc-front");
  const backEl = cardEl.querySelector(".fc-back");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Buat lapisan bayangan dinamis & kilau secara otomatis
  let shadowEl = sceneEl?.querySelector(".fc-dynamic-shadow");
  if (sceneEl && !shadowEl) {
    shadowEl = document.createElement("span");
    shadowEl.className = "fc-dynamic-shadow";
    shadowEl.setAttribute("aria-hidden", "true");
    sceneEl.prepend(shadowEl);
  }

  const addGlare = (face) => {
    if (!face) return null;
    let el = face.querySelector(".fc-glare");
    if (!el) {
      el = document.createElement("span");
      el.className = "fc-glare";
      el.setAttribute("aria-hidden", "true");
      face.appendChild(el);
    }
    return el;
  };
  const frontGlareEl = addGlare(frontEl);
  const backGlareEl = addGlare(backEl);

  if (reduceMotion) {
    cardEl.setAttribute("data-fade", "front");
  }

  // Konstanta fisika mengikuti React Bits FlipCard
  const PERSPECTIVE = 1100;
  const FLIP_K = 170, FLIP_D = 20, FLIP_M = 1;
  const TILT_K = 240, TILT_D = 24, TILT_M = 0.6;
  const LIFT_K = 320, LIFT_D = 26, LIFT_M = 1;
  const TILT_MAX = 9;
  const HOVER_SCALE = 1.022;
  const FLING = 0.16;
  const HISTORY_MS = 90;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const snap = (deg) => Math.round(deg / 180) * 180;
  const isBack = (deg) => Math.abs(Math.round(deg / 180)) % 2 === 1;

  // State spring
  const mk = (x) => ({ x, v: 0, target: x });
  const turn = mk(0);
  const tiltX = mk(0);
  const tiltY = mk(0);
  const lift = mk(1);
  const sheen = mk(0);
  const gx = mk(50);
  const gy = mk(50);

  let rafId = null;
  let lastTime = 0;
  let grip = null;
  let shown = false;

  const syncFaces = (backShown) => {
    shown = backShown;
    cardEl.classList.toggle("is-flipped", backShown);
    cardEl.setAttribute("aria-pressed", String(backShown));
    if (frontEl) {  
      frontEl.setAttribute("aria-hidden", String(backShown));
      frontEl.inert = backShown;
    }
    if (backEl) {
      backEl.setAttribute("aria-hidden", String(!backShown));
      backEl.inert = !backShown;
    }
  };

  const applyFrame = () => {
    if (reduceMotion) return;

    const sumY = turn.x + tiltY.x;
    cardEl.style.transform =
      `perspective(${PERSPECTIVE}px) scale(${lift.x.toFixed(4)}) rotateX(${tiltX.x.toFixed(2)}deg) rotateY(${sumY.toFixed(2)}deg)`;

    const facing = Math.abs(Math.cos((turn.x * Math.PI) / 180));
    if (shadowEl) {
      const spread = 0.08 + 0.92 * facing;
      const shade = 0.1 + 0.9 * facing * facing;
      shadowEl.style.transform = `scaleX(${spread.toFixed(4)})`;
      shadowEl.style.opacity = shade.toFixed(4);
    }

    if (frontGlareEl) {
      frontGlareEl.style.setProperty("--fc-gx", `${gx.x.toFixed(2)}%`);
      frontGlareEl.style.setProperty("--fc-gy", `${gy.x.toFixed(2)}%`);
      frontGlareEl.style.opacity = sheen.x.toFixed(3);
    }
    if (backGlareEl) {
      backGlareEl.style.setProperty("--fc-gx", `${(100 - gx.x).toFixed(2)}%`);
      backGlareEl.style.setProperty("--fc-gy", `${gy.x.toFixed(2)}%`);
      backGlareEl.style.opacity = sheen.x.toFixed(3);
    }
  };

  const step = (s, k, d, m, dt, eps = 0.04) => {
    const SUBSTEPS = 2;
    const h = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      const a = (-k * (s.x - s.target) - d * s.v) / m;
      s.v += a * h;
      s.x += s.v * h;
    }
    if (Math.abs(s.x - s.target) < eps && Math.abs(s.v) < eps) {
      s.x = s.target;
      s.v = 0;
      return false;
    }
    return true;
  };

  const tick = (now) => {
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.032) : 0.016;
    lastTime = now;

    let active = false;
    if (!grip?.moved) {
      active = step(turn, FLIP_K, FLIP_D, FLIP_M, dt, 0.06) || active;
    }
    active = step(tiltX, TILT_K, TILT_D, TILT_M, dt, 0.02) || active;
    active = step(tiltY, TILT_K, TILT_D, TILT_M, dt, 0.02) || active;
    active = step(lift, LIFT_K, LIFT_D, LIFT_M, dt, 0.001) || active;
    active = step(sheen, LIFT_K, LIFT_D, LIFT_M, dt, 0.005) || active;
    active = step(gx, TILT_K, TILT_D, TILT_M, dt, 0.08) || active;
    active = step(gy, TILT_K, TILT_D, TILT_M, dt, 0.08) || active;

    applyFrame();

    if (active || grip?.moved) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
      lastTime = 0;
    }
  };

  const wake = () => {
    if (reduceMotion || rafId) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  };

  const rest = () => {
    tiltX.target = 0;
    tiltY.target = 0;
    sheen.target = 0;
    lift.target = 1;
    wake();
  };

  const settle = (to, velocity = 0, instant = false) => {
    turn.target = to;
    turn.v = velocity;
    if (instant || reduceMotion) {
      turn.x = to;
      turn.v = 0;
      applyFrame();
    } else {
      wake();
    }
    syncFaces(isBack(to));
  };

  const flip = (instant = false) => {
    const base = turn.target;
    settle(isBack(base) ? base - 180 : base + 180, 0, instant);
  };

  const reset = (instant = true) => {
    grip = null;
    cardEl.removeAttribute("data-dragging");
    settle(0, 0, instant);
  };

  // Pointer Events (Klik, Drag & Flick, Tilt & Glare)
  const shouldIgnoreTarget = (e) => {
    if (e.target.closest("button, a, input, textarea, select, .fc-hint-box")) {
      return true;
    }
    const bodyEl = e.target.closest(".fc-body");
    if (bodyEl && bodyEl.scrollHeight > bodyEl.clientHeight) {
      const br = bodyEl.getBoundingClientRect();
      if (e.clientX >= br.right - 14) return true; // jangan ganggu drag scrollbar
    }
    return false;
  };

  cardEl.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || grip || shouldIgnoreTarget(e)) return;
    try {
      cardEl.setPointerCapture(e.pointerId);
    } catch {}
    grip = {
      id: e.pointerId,
      x: e.clientX,
      base: turn.x,
      moved: false,
      slop: e.pointerType === "touch" ? 8 : 4,
      hist: [],
    };
    if (!reduceMotion) {
      lift.target = 0.985;
      wake();
    }
  });

  cardEl.addEventListener("pointermove", (e) => {
    if (grip && grip.id === e.pointerId) {
      const dx = e.clientX - grip.x;
      if (!grip.moved) {
        if (Math.abs(dx) < grip.slop || reduceMotion) return;
        grip.moved = true;
        cardEl.setAttribute("data-dragging", "");
        lift.target = HOVER_SCALE;
        tiltX.target = 0;
        tiltY.target = 0;
        sheen.target = 0;
      }
      const rect = cardEl.getBoundingClientRect();
      const span = Math.max(1, rect.width);
      const deg = grip.base + (dx / span) * 180;
      turn.x = deg;
      turn.target = deg;

      const now = performance.now();
      grip.hist.push({ t: now, v: deg });
      while (grip.hist.length > 2 && now - grip.hist[0].t > HISTORY_MS) {
        grip.hist.shift();
      }
      wake();
      return;
    }

    if (reduceMotion || e.pointerType === "touch") return;
    const rect = cardEl.getBoundingClientRect();
    const px = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const py = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    tiltX.target = (0.5 - py) * 2 * TILT_MAX;
    tiltY.target = (px - 0.5) * 2 * TILT_MAX;
    gx.target = px * 100;
    gy.target = py * 100;
    sheen.target = 1;
    wake();
  });

  const release = (e, cancelled) => {
    if (!grip || grip.id !== e.pointerId) return;
    const g = grip;
    grip = null;
    try {
      if (cardEl.hasPointerCapture(e.pointerId)) {
        cardEl.releasePointerCapture(e.pointerId);
      }
    } catch {}
    cardEl.removeAttribute("data-dragging");

    if (e.pointerType === "touch" || !cardEl.matches(":hover")) rest();
    else if (!reduceMotion) {
      lift.target = HOVER_SCALE;
      wake();
    }

    if (!g.moved) {
      if (!cancelled) flip(false);
      else settle(turn.target, 0, false);
      return;
    }

    const here = turn.x;
    let velocity = 0;
    const a = g.hist[0];
    const b = g.hist[g.hist.length - 1];
    if (!cancelled && a && b && b.t > a.t && performance.now() - b.t < 60) {
      velocity = ((b.v - a.v) / (b.t - a.t)) * 1000;
    }
    const to = cancelled
      ? snap(g.base)
      : clamp(snap(here + velocity * FLING), snap(here) - 180, snap(here) + 180);
    settle(to, velocity, false);
  };

  cardEl.addEventListener("pointerup", (e) => release(e, false));
  cardEl.addEventListener("pointercancel", (e) => release(e, true));
  cardEl.addEventListener("lostpointercapture", (e) => release(e, true));

  cardEl.addEventListener("pointerenter", (e) => {
    if (!reduceMotion && e.pointerType !== "touch") {
      lift.target = HOVER_SCALE;
      wake();
    }
  });

  cardEl.addEventListener("pointerleave", () => {
    if (!grip) rest();
  });

  cardEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button, a")) return;
    e.preventDefault();
    e.stopPropagation(); // cegah tabrakan dengan shortcut Space global
    if (!e.repeat) flip(false);
  });

  syncFaces(false);
  applyFrame();
  return { flip, reset };
}

const flipCardEngine = createFlipCardPhysics(fcCard);
const fcTagFront = document.getElementById("fcTagFront");
const fcTagBack = document.getElementById("fcTagBack");
const fcCardCounter = document.getElementById("fcCardCounter");
const fcFrontText = document.getElementById("fcFrontText");
const fcBackText = document.getElementById("fcBackText");
const fcHintBtn = document.getElementById("fcHintBtn");
const fcHintBox = document.getElementById("fcHintBox");
const fcDeleteBtn = document.getElementById("fcDeleteBtn");
const fcPrevBtn = document.getElementById("fcPrevBtn");
const fcNextBtn = document.getElementById("fcNextBtn");
const fcReviewBtn = document.getElementById("fcReviewBtn");
const fcKnownBtn = document.getElementById("fcKnownBtn");
const fcGridSection = document.getElementById("fcGridSection");
const fcGrid = document.getElementById("fcGrid");

const manualModal = document.getElementById("manualModal");
const closeManualBtn = document.getElementById("closeManualBtn");
const cancelManualBtn = document.getElementById("cancelManualBtn");
const manualForm = document.getElementById("manualForm");
const mTag = document.getElementById("mTag");
const mFront = document.getElementById("mFront");
const mHint = document.getElementById("mHint");
const mBack = document.getElementById("mBack");

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const STATE_KEY = "asistenKuliah_state_v2";
const QUOTA_KEY = "asistenKuliah_quota_v1";

// ===== State Aplikasi =====
let state = {
  interactionId: null,
  sourceLabel: "",
  pageRange: "",
  messages: [], // { role, text }
  cards: [], // { id, tag, front, hint, back, status }
  visiblePos: 0,
  filterUnmastered: false,
  activeTab: "chat",
};

// ===== Penyimpanan Lokal & Penghitung Kuota =====
function todayKey() {
  return new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD lokal
}

function loadQuota() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUOTA_KEY) || "{}");
    if (raw.date === todayKey() && typeof raw.count === "number") {
      return raw.count;
    }
  } catch (_) {}
  return 0;
}

function bumpQuota() {
  const next = loadQuota() + 1;
  try {
    localStorage.setItem(QUOTA_KEY, JSON.stringify({ date: todayKey(), count: next }));
  } catch (_) {}
  quotaCountEl.textContent = String(next);
}

function saveState() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (_) {}
}

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (raw && typeof raw === "object") {
      state = {
        ...state,
        ...raw,
        messages: Array.isArray(raw.messages) ? raw.messages : [],
        cards: Array.isArray(raw.cards) ? raw.cards : [],
      };
    }
  } catch (_) {}
}

// ===== Render Markdown Aman + KaTeX =====
function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&" + "amp;")
    .replace(/</g, "&" + "lt;")
    .replace(/>/g, "&" + "gt;")
    .replace(/"/g, "&" + "quot;");
}

function renderSafeMarkdown(rawText) {
  const mathBlocks = [];
  const saveMath = (match) => {
    const index = mathBlocks.push(match) - 1;
    return `%%MATHBLOCK${index}%%`;
  };

  const protectedText = String(rawText || "")
    .replace(/\$\$[\s\S]+?\$\$/g, saveMath)
    .replace(/\\\[[\s\S]+?\\\]/g, saveMath)
    .replace(/\\\([\s\S]+?\\\)/g, saveMath)
    .replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, saveMath);

  let html = escapeHtml(protectedText);
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\*)\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, "<em>$1</em>");
  html = html.replace(/^#{1,3}\s+(.+)$/gm, "<strong>$1</strong>");

  const lines = html.split("\n");
  let result = "";
  let inList = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^-{3,}$/.test(trimmed)) {
      if (inList) {
        result += "</ul>";
        inList = false;
      }
      result += "<hr>";
      continue;
    }

    const bulletMatch = line.match(/^\s*[-*]\s+(.+)/);
    if (bulletMatch) {
      if (!inList) {
        result += "<ul>";
        inList = true;
      }
      result += `<li>${bulletMatch[1]}</li>`;
    } else {
      if (inList) {
        result += "</ul>";
        inList = false;
      }
      result += trimmed ? `${line}<br>` : "<br>";
    }
  }
  if (inList) result += "</ul>";

  return result.replace(/%%MATHBLOCK(\d+)%%/g, (_, idx) =>
    escapeHtml(mathBlocks[Number(idx)])
  );
}

function renderRichText(element, rawText) {
  element.innerHTML = renderSafeMarkdown(rawText);
  if (typeof window.renderMathInElement === "function") {
    window.renderMathInElement(element, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true },
      ],
      throwOnError: false,
    });
  }
}

// ===== Status & Helper =====
function setStatus(el, message, isError = false) {
  el.textContent = message;
  el.classList.toggle("error", isError);
}

function updateActiveFileUI() {
  const active = Boolean(state.interactionId);
  questionInput.disabled = !active;
  sendBtn.disabled = !active;
  quickActions.hidden = !active;
  resetBtn.hidden = !active && state.cards.length === 0;
  genCardsBtn.disabled = !active;
  sessionBadge.textContent = active ? "Materi Aktif" : "Belum ada materi";
  sessionBadge.classList.toggle("active", active);
  questionInput.placeholder = active
    ? "Tanyakan sesuatu tentang materi ini..."
    : "Unggah materi dulu untuk mulai bertanya...";

  if (state.sourceLabel) {
    const info = state.pageRange
      ? `Aktif: ${state.sourceLabel} (${state.pageRange})`
      : `Aktif: ${state.sourceLabel}`;
    activeFilePill.textContent = info;
    activeFilePill.hidden = false;
  } else {
    activeFilePill.hidden = true;
  }
}

// ===== Tab Navigation =====
function switchTab(tab) {
  state.activeTab = tab;
  const isChat = tab === "chat";
  tabChat.classList.toggle("active", isChat);
  tabChat.setAttribute("aria-selected", String(isChat));
  tabCards.classList.toggle("active", !isChat);
  tabCards.setAttribute("aria-selected", String(!isChat));
  panelChat.hidden = !isChat;
  panelCards.hidden = isChat;
  if (!isChat) renderFlashcards();
  saveState();
}

tabChat.addEventListener("click", () => switchTab("chat"));
tabCards.addEventListener("click", () => switchTab("cards"));

// ===== Drag & Drop File =====
function handleFileSelected(file) {
  if (!file) {
    fileLabel.textContent = "Tarik file ke sini atau klik untuk memilih";
    dropzone.classList.remove("has-file");
    return;
  }
  if (file.size > MAX_FILE_SIZE) {
    setStatus(uploadStatus, "File terlalu besar! Maksimal 4 MB.", true);
    fileInput.value = "";
    dropzone.classList.remove("has-file");
    return;
  }
  fileLabel.textContent = `${file.name} (${(file.size / 1024).toFixed(0)} KB)`;
  dropzone.classList.add("has-file");
  setStatus(uploadStatus, "");
}

fileInput.addEventListener("change", () => handleFileSelected(fileInput.files[0]));

["dragenter", "dragover"].forEach((evtName) => {
  dropzone.addEventListener(evtName, (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((evtName) => {
  dropzone.addEventListener(evtName, (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
  });
});

dropzone.addEventListener("drop", (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const dt = new DataTransfer();
  dt.items.add(file);
  fileInput.files = dt.files;
  handleFileSelected(file);
});

// ===== Chat =====
function addMessage(text, role, persist = true) {
  const empty = chatMessages.querySelector(".empty-state");
  if (empty) empty.remove();

  const div = document.createElement("div");
  div.className = `msg ${role}`;
  if (role === "ai") {
    renderRichText(div, text);
  } else {
    div.textContent = text;
  }
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  if (persist && (role === "ai" || role === "user")) {
    state.messages.push({ role, text });
    saveState();
  }
  return div;
}

function renderAllMessages() {
  chatMessages.innerHTML = "";
  if (!state.messages.length) {
    chatMessages.innerHTML =
      '<div class="empty-state"><div class="empty-icon" aria-hidden="true">📝</div><p><strong>Belum ada diskusi</strong></p><p>Unggah PDF atau tempel catatan di sebelah kiri, lalu ringkasan dan ruang tanya jawab muncul di sini.</p></div>';
    return;
  }
  for (const m of state.messages) {
    addMessage(m.text, m.role, false);
  }
}

uploadForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = fileInput.files[0];
  const notes = notesInput.value.trim();

  if (!file && !notes) {
    setStatus(uploadStatus, "Pilih file PDF/TXT atau tempel catatan terlebih dahulu.", true);
    return;
  }

  const formData = new FormData();
  if (file) formData.append("file", file);
  formData.append("notes", notes);
  formData.append("prompt", initialPrompt.value.trim());
  formData.append("start_page", startPageInput.value.trim());
  formData.append("end_page", endPageInput.value.trim());

  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "Menganalisis materi...";
  setStatus(uploadStatus, "Sedang membaca materi dengan Gemini...");

  switchTab("chat");
  chatMessages.innerHTML = "";
  const loadingBubble = addMessage("Membaca catatanmu...", "ai", false);

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      loadingBubble.remove();
      addMessage(data.error || "Terjadi kesalahan saat menganalisis materi.", "error", false);
      setStatus(uploadStatus, data.error || "Gagal menganalisis.", true);
      return;
    }

    bumpQuota();
    state.interactionId = data.interaction_id;
    state.sourceLabel = data.source_label || (file ? file.name : "Catatan Teks");
    state.pageRange = data.page_range || "";
    state.messages = [{ role: "ai", text: data.reply }];

    renderRichText(loadingBubble, data.reply);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    updateActiveFileUI();
    setStatus(uploadStatus, "Selesai! Tanya di chat atau buka tab Flashcard 3D.");
    saveState();
    questionInput.focus();
  } catch (err) {
    loadingBubble.remove();
    addMessage("Tidak dapat terhubung ke server Flask.", "error", false);
    setStatus(uploadStatus, "Koneksi terputus.", true);
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Analisis Materi";
  }
});

// ===== Tanya Jawab Lanjutan =====
async function sendQuestion(questionText) {
  const cleanText = questionText.trim();
  if (!state.interactionId || !cleanText) return;

  addMessage(cleanText, "user", true);
  questionInput.value = "";
  questionInput.disabled = true;
  sendBtn.disabled = true;
  const thinkingBubble = addMessage("Menyusun jawaban...", "ai", false);

  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: cleanText,
        previous_interaction_id: state.interactionId,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      thinkingBubble.remove();
      addMessage(data.error || "Gagal menjawab pertanyaan.", "error", false);
      return;
    }

    bumpQuota();
    state.interactionId = data.interaction_id;
    state.messages.push({ role: "ai", text: data.reply });
    renderRichText(thinkingBubble, data.reply);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    saveState();
  } catch (err) {
    thinkingBubble.remove();
    addMessage("Koneksi ke server gagal.", "error", false);
  } finally {
    questionInput.disabled = !state.interactionId;
    sendBtn.disabled = !state.interactionId;
    questionInput.focus();
  }
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendQuestion(questionInput.value);
});

quickActions.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  sendQuestion(chip.dataset.q);
});

// ===== Flashcard Interaktif 3D (0 Token saat Latihan) =====
function getVisibleCards() {
  if (state.filterUnmastered) {
    return state.cards.filter((c) => c.status !== "known");
  }
  return state.cards;
}

function updateCardBadge() {
  cardTabBadge.textContent = String(state.cards.length);
}

function flipCard() {
  if (fcStage.hidden) return;
  flipCardEngine?.flip();
}

function renderMiniGrid(activeCardId) {
  fcGrid.innerHTML = "";
  state.cards.forEach((c, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fc-mini";
    if (c.id === activeCardId) btn.classList.add("active");

    const top = document.createElement("div");
    top.className = "fc-mini-top";

    const label = document.createElement("span");
    label.textContent = `#${idx + 1} • ${c.tag || "Konsep"}`;

    const dot = document.createElement("span");
    dot.className = `status-dot ${c.status || "new"}`;

    top.appendChild(label);
    top.appendChild(dot);

    const text = document.createElement("div");
    text.className = "fc-mini-text";
    renderRichText(text, c.front);

    btn.appendChild(top);
    btn.appendChild(text);

    btn.addEventListener("click", () => {
      if (state.filterUnmastered && c.status === "known") {
        state.filterUnmastered = false;
      }
      const nextVisible = getVisibleCards();
      const targetPos = nextVisible.findIndex((item) => item.id === c.id);
      state.visiblePos = targetPos >= 0 ? targetPos : 0;
      saveState();
      renderFlashcards();
    });

    fcGrid.appendChild(btn);
  });
}

function renderFlashcards() {
  updateCardBadge();
  fcCard.classList.remove("is-flipped");if (typeof flipCardEngine !== "undefined" && flipCardEngine) {
  flipCardEngine.reset(true);
  } else {
  fcCard.classList.remove("is-flipped");
  }

  fcHintBox.hidden = true;
  fcHintBtn.textContent = "💡 Lihat Petunjuk";

  const total = state.cards.length;
  const mastered = state.cards.filter((c) => c.status === "known").length;
  const needReview = state.cards.filter((c) => c.status === "review").length;
  const reviewCountEl = document.getElementById("reviewCount");
  const knownCountEl = document.getElementById("knownCount");
  const visible = getVisibleCards();

  if (reviewCountEl) reviewCountEl.textContent = needReview;
  if (knownCountEl) knownCountEl.textContent = mastered;

  if (total === 0) {
    fcToolbar.hidden = true;
    fcProgressWrap.hidden = true;
    fcStage.hidden = true;
    fcDone.hidden = true;
    fcGridSection.hidden = true;
    fcEmpty.hidden = false;
    return;
  }

  fcEmpty.hidden = true;
  fcToolbar.hidden = false;
  fcProgressWrap.hidden = false;
  fcGridSection.hidden = false;

  filterBtn.classList.toggle("active", state.filterUnmastered);
  filterBtn.textContent = state.filterUnmastered
    ? "Menampilkan Belum Paham"
    : "Belum Paham Saja";

  fcMasteredText.textContent = `${mastered} / ${total} paham`;
  fcProgressFill.style.width = `${Math.round((mastered / total) * 100)}%`;

  if (visible.length === 0) {
    fcStage.hidden = true;
    fcDone.hidden = false;
    fcProgressText.textContent = `Semua ${total} kartu sudah dikuasai!`;
    renderMiniGrid(null);
    return;
  }

  fcDone.hidden = true;
  fcStage.hidden = false;

  if (state.visiblePos < 0) state.visiblePos = 0;
  if (state.visiblePos >= visible.length) state.visiblePos = visible.length - 1;

  const current = visible[state.visiblePos];
  fcProgressText.textContent = `Kartu ${state.visiblePos + 1} dari ${visible.length}`;
  fcTagFront.textContent = current.tag || "Konsep";
  fcTagBack.textContent = current.tag || "Konsep";
  fcCardCounter.textContent = `${state.visiblePos + 1} / ${visible.length}`;

  renderRichText(fcFrontText, current.front);
  renderRichText(fcBackText, current.back);

  if (current.hint && current.hint.trim()) {
    fcHintBtn.hidden = false;
    renderRichText(fcHintBox, current.hint);
  } else {
    fcHintBtn.hidden = true;
    fcHintBox.innerHTML = "";
  }

  fcPrevBtn.disabled = state.visiblePos === 0;
  fcNextBtn.disabled = state.visiblePos === visible.length - 1;

  renderMiniGrid(current.id);
}

function markCurrentCard(status) {
  const visible = getVisibleCards();
  const current = visible[state.visiblePos];
  if (!current) return;

  current.status = status;
  if (state.filterUnmastered && status === "known") {
    // Tetap di index yang sama agar langsung menampilkan kartu berikutnya
  } else if (state.visiblePos < visible.length - 1) {
    state.visiblePos += 1;
  }
  saveState();
  renderFlashcards();
}

fcHintBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const show = fcHintBox.hidden;
  fcHintBox.hidden = !show;
  fcHintBtn.textContent = show ? "🙈 Sembunyikan Petunjuk" : "💡 Lihat Petunjuk";
});

fcDeleteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const visible = getVisibleCards();
  const current = visible[state.visiblePos];
  if (!current) return;
  state.cards = state.cards.filter((c) => c.id !== current.id);
  saveState();
  updateActiveFileUI();
  renderFlashcards();
});

fcPrevBtn.addEventListener("click", () => {
  if (state.visiblePos > 0) {
    state.visiblePos -= 1;
    saveState();
    renderFlashcards();
  }
});

fcNextBtn.addEventListener("click", () => {
  const visible = getVisibleCards();
  if (state.visiblePos < visible.length - 1) {
    state.visiblePos += 1;
    saveState();
    renderFlashcards();
  }
});

fcReviewBtn.addEventListener("click", () => markCurrentCard("review"));
fcKnownBtn.addEventListener("click", () => markCurrentCard("known"));

// Acak urutan kartu (Fisher-Yates)
shuffleBtn.addEventListener("click", () => {
  for (let i = state.cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.cards[i], state.cards[j]] = [state.cards[j], state.cards[i]];
  }
  state.visiblePos = 0;
  saveState();
  renderFlashcards();
});

filterBtn.addEventListener("click", () => {
  state.filterUnmastered = !state.filterUnmastered;
  state.visiblePos = 0;
  saveState();
  renderFlashcards();
});

function resetCardProgress() {
  state.cards.forEach((c) => {
    c.status = "new";
  });
  state.filterUnmastered = false;
  state.visiblePos = 0;
  saveState();
  renderFlashcards();
}

resetProgressBtn.addEventListener("click", resetCardProgress);
fcDoneResetBtn.addEventListener("click", resetCardProgress);

fcDoneShowAllBtn.addEventListener("click", () => {
  state.filterUnmastered = false;
  state.visiblePos = 0;
  saveState();
  renderFlashcards();
});

// Generate Flashcard dengan AI (1x panggil API untuk 1 dek)
genCardsBtn.addEventListener("click", async () => {
  if (!state.interactionId) {
    setStatus(fcStatus, "Unggah dan analisis materi terlebih dahulu.", true);
    return;
  }

  genCardsBtn.disabled = true;
  genCardsBtn.textContent = "Menyusun kartu...";
  setStatus(fcStatus, "Membuat dek flashcard (hanya 1 request API)...");

  try {
    const res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        previous_interaction_id: state.interactionId,
        count: Number(fcCountSelect.value),
        topic: fcTopicInput.value.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      setStatus(fcStatus, data.error || "Gagal membuat flashcard.", true);
      return;
    }

    bumpQuota();
    const newCards = Array.isArray(data.cards) ? data.cards : [];
    const startIdx = state.cards.length;
    state.cards = state.cards.concat(newCards);
    state.filterUnmastered = false;
    state.visiblePos = startIdx;
    fcTopicInput.value = "";

    setStatus(
      fcStatus,
      `Berhasil menambahkan ${newCards.length} kartu! Klik kartu untuk membalik (0 token).`
    );
    updateActiveFileUI();
    saveState();
    renderFlashcards();
  } catch (err) {
    setStatus(fcStatus, "Tidak dapat terhubung ke server Flask.", true);
  } finally {
    genCardsBtn.disabled = !state.interactionId;
    genCardsBtn.textContent = "Buat dengan AI";
  }
});

// ===== Modal Tambah Kartu Manual (0 token) =====
function openManualModal() {
  manualModal.hidden = false;
  mFront.focus();
}

function closeManualModal() {
  manualModal.hidden = true;
  manualForm.reset();
}

openManualBtn.addEventListener("click", openManualModal);
emptyManualBtn.addEventListener("click", openManualModal);
closeManualBtn.addEventListener("click", closeManualModal);
cancelManualBtn.addEventListener("click", closeManualModal);

manualModal.addEventListener("click", (e) => {
  if (e.target === manualModal) closeManualModal();
});

manualForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const front = mFront.value.trim();
  const back = mBack.value.trim();
  if (!front || !back) return;

  state.cards.push({
    id: `manual-${Date.now()}`,
    tag: mTag.value.trim() || "Manual",
    front,
    hint: mHint.value.trim(),
    back,
    status: "new",
  });
  state.filterUnmastered = false;
  state.visiblePos = state.cards.length - 1;
  closeManualModal();
  updateActiveFileUI();
  saveState();
  renderFlashcards();
  setStatus(fcStatus, "Kartu manual berhasil ditambahkan (0 token).");
});

// ===== Pintasan Keyboard =====
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !manualModal.hidden) {
    closeManualModal();
    return;
  }

  if (state.activeTab !== "cards" || !manualModal.hidden || fcStage.hidden) {
    return;
  }

  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return;
  }

  if (e.code === "Space" || (e.key === "Enter" && document.activeElement === fcCard)) {
    e.preventDefault();
    flipCard();
  } else if (e.key === "ArrowLeft") {
    fcPrevBtn.click();
  } else if (e.key === "ArrowRight") {
    fcNextBtn.click();
  } else if (e.key === "1") {
    markCurrentCard("review");
  } else if (e.key === "2") {
    markCurrentCard("known");
  }
});

// ===== Reset Sesi (Materi Baru) =====
resetBtn.addEventListener("click", () => {
  if (!confirm("Hapus sesi materi, riwayat chat, dan semua flashcard saat ini?")) {
    return;
  }
  state = {
    interactionId: null,
    sourceLabel: "",
    pageRange: "",
    messages: [],
    cards: [],
    visiblePos: 0,
    filterUnmastered: false,
    activeTab: "chat",
  };
  uploadForm.reset();
  fileLabel.textContent = "Tarik file ke sini atau klik untuk memilih";
  dropzone.classList.remove("has-file");
  setStatus(uploadStatus, "");
  setStatus(fcStatus, "");
  saveState();
  renderAllMessages();
  renderFlashcards();
  updateActiveFileUI();
  switchTab("chat");
});

// ===== Inisialisasi Saat Halaman Dibuka =====
loadState();
quotaCountEl.textContent = String(loadQuota());
updateActiveFileUI();
renderAllMessages();
renderFlashcards();
switchTab(state.activeTab === "cards" ? "cards" : "chat");

/* =========================================================
   Naskala Theme Switcher (Light / Dark + localStorage)
   ========================================================= */
(() => {
  const THEME_KEY = "naskala_theme_v1";
  const toggleBtn = document.getElementById("themeToggleBtn");
  const iconEl = document.getElementById("themeIcon");
  const labelEl = document.getElementById("themeLabel");

  const getPreferredTheme = () => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  };

  const applyTheme = (theme, persist = true) => {
    const normalized = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", normalized);

    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", String(normalized === "dark"));
    }
    if (iconEl) iconEl.textContent = normalized === "dark" ? "☀️" : "🌙";
    if (labelEl) labelEl.textContent = normalized === "dark" ? "Terang" : "Gelap";

    if (persist) {
      localStorage.setItem(THEME_KEY, normalized);
    }
  };

  applyTheme(getPreferredTheme(), false);

  toggleBtn?.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current === "dark" ? "light" : "dark", true);
  });
})();
