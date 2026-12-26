// ============================================================
// AutoGoogle Name Agent - Tự động tra cứu KHÔNG CẦN API KEY
// ============================================================

const STORAGE_KEY_API = "autogoogle_serper_api_key";

const dom = {
  dropZone: document.getElementById("dropZone"),
  fileInput: document.getElementById("fileInput"),
  browseFileBtn: document.getElementById("browseFileBtn"),
  namesTextarea: document.getElementById("namesTextarea"),
  nameCountBadge: document.getElementById("nameCountBadge"),
  loadSampleBtn: document.getElementById("loadSampleBtn"),
  dedupeBtn: document.getElementById("dedupeBtn"),
  clearNamesBtn: document.getElementById("clearNamesBtn"),

  agentModeSelect: document.getElementById("agentModeSelect"),
  freeModeNote: document.getElementById("freeModeNote"),
  apiConfigBox: document.getElementById("apiConfigBox"),
  resultCountGroup: document.getElementById("resultCountGroup"),
  apiKeyInput: document.getElementById("apiKeyInput"),
  toggleKeyBtn: document.getElementById("toggleKeyBtn"),
  saveKeyCheckbox: document.getElementById("saveKeyCheckbox"),

  extraKeywordInput: document.getElementById("extraKeywordInput"),
  regionSelect: document.getElementById("regionSelect"),
  delayInput: document.getElementById("delayInput"),
  numResultsSelect: document.getElementById("numResultsSelect"),
  exactMatchCheckbox: document.getElementById("exactMatchCheckbox"),

  startBtn: document.getElementById("startBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  stopBtn: document.getElementById("stopBtn"),

  agentStatusBadge: document.getElementById("agentStatusBadge"),
  statTotal: document.getElementById("statTotal"),
  statDone: document.getElementById("statDone"),
  statError: document.getElementById("statError"),
  statRemaining: document.getElementById("statRemaining"),
  progressBarFill: document.getElementById("progressBarFill"),

  quickNavBar: document.getElementById("quickNavBar"),
  openNextGoogleBtn: document.getElementById("openNextGoogleBtn"),
  nextGoogleIdx: document.getElementById("nextGoogleIdx"),
  openBatchGoogleBtn: document.getElementById("openBatchGoogleBtn"),

  agentLog: document.getElementById("agentLog"),
  clearLogBtn: document.getElementById("clearLogBtn"),

  resultsBody: document.getElementById("resultsBody"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  exportJsonBtn: document.getElementById("exportJsonBtn"),
  clearResultsBtn: document.getElementById("clearResultsBtn"),
};

const agentState = {
  isRunning: false,
  isPaused: false,
  isStopped: false,
  records: [],
  nextGoogleCursor: 0,
};

// ---------------- KHỞI TẠO ----------------
function init() {
  const savedKey = localStorage.getItem(STORAGE_KEY_API);
  if (savedKey) {
    dom.apiKeyInput.value = savedKey;
  }
  updateNameCount();
  toggleModeUI();
  bindEvents();
}

function bindEvents() {
  dom.browseFileBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    dom.fileInput.click();
  });
  dom.dropZone.addEventListener("click", () => dom.fileInput.click());
  dom.fileInput.addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
      handleFileUpload(e.target.files[0]);
      e.target.value = "";
    }
  });

  dom.dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dom.dropZone.classList.add("drag-over");
  });
  dom.dropZone.addEventListener("dragleave", () => {
    dom.dropZone.classList.remove("drag-over");
  });
  dom.dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dom.dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  });

  dom.namesTextarea.addEventListener("input", updateNameCount);
  dom.loadSampleBtn.addEventListener("click", loadSampleNames);
  dom.dedupeBtn.addEventListener("click", deduplicateNames);
  dom.clearNamesBtn.addEventListener("click", () => {
    dom.namesTextarea.value = "";
    updateNameCount();
  });

  dom.agentModeSelect.addEventListener("change", toggleModeUI);
  dom.toggleKeyBtn.addEventListener("click", () => {
    const isPass = dom.apiKeyInput.type === "password";
    dom.apiKeyInput.type = isPass ? "text" : "password";
    dom.toggleKeyBtn.textContent = isPass ? "Ẩn" : "Hiện";
  });
  dom.saveKeyCheckbox.addEventListener("change", persistApiKey);
  dom.apiKeyInput.addEventListener("change", persistApiKey);

  dom.startBtn.addEventListener("click", startAgent);
  dom.pauseBtn.addEventListener("click", togglePauseAgent);
  dom.stopBtn.addEventListener("click", stopAgent);

  dom.openNextGoogleBtn.addEventListener("click", openNextGoogleTab);
  dom.openBatchGoogleBtn.addEventListener("click", openAllGoogleTabsNow);

  dom.clearLogBtn.addEventListener("click", () => {
    dom.agentLog.innerHTML = "";
  });
  dom.clearResultsBtn.addEventListener("click", clearResults);
  dom.exportCsvBtn.addEventListener("click", exportToCsv);
  dom.exportJsonBtn.addEventListener("click", exportToJson);
}

// ---------------- XỬ LÝ FILE & DANH SÁCH TÊN ----------------
function handleFileUpload(file) {
  const validExt = /\.(txt|csv)$/i.test(file.name);
  if (!validExt) {
    addLog(`File "${file.name}" không hợp lệ. Vui lòng chọn file .txt hoặc .csv.`, "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = (event) => {
    const content = event.target.result || "";
    const parsedNames = parseUploadedContent(content, file.name);
    if (parsedNames.length === 0) {
      addLog(`Không tìm thấy tên hợp lệ nào trong file "${file.name}".`, "warn");
      return;
    }

    const existing = getNamesFromTextarea();
    const merged = existing.length > 0 ? [...existing, ...parsedNames] : parsedNames;
    dom.namesTextarea.value = merged.join("\n");
    updateNameCount();
    addLog(`Đã tải ${parsedNames.length} tên từ file "${file.name}".`, "success");
  };
  reader.onerror = () => {
    addLog(`Lỗi khi đọc file "${file.name}".`, "error");
  };
  reader.readAsText(file, "UTF-8");
}

function parseUploadedContent(text, fileName) {
  const cleanText = text.replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/);
  const isCsv = /\.csv$/i.test(fileName);

  const names = [];
  lines.forEach((rawLine, index) => {
    let line = rawLine.trim();
    if (!line) return;

    if (isCsv) {
      const match = line.match(/^"([^"]*)"|([^,;\t]+)/);
      line = match ? (match[1] ?? match[2] ?? "").trim() : "";
      if (!line) return;
      if (index === 0 && /^(name|họ tên|họ và tên|tên|full name)$/i.test(line)) {
        return;
      }
    }
    names.push(line);
  });

  return names;
}

function getNamesFromTextarea() {
  return dom.namesTextarea.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function updateNameCount() {
  const count = getNamesFromTextarea().length;
  dom.nameCountBadge.textContent = `${count} tên`;
}

function loadSampleNames() {
  const samples = [
    "Nguyễn Văn An",
    "Trần Thị Bình",
    "Phạm Nhật Vượng",
    "Trương Gia Bình",
    "Ngô Bảo Châu",
  ];
  dom.namesTextarea.value = samples.join("\n");
  updateNameCount();
  addLog("Đã nạp 5 tên mẫu. Nhấn 'Bắt đầu Tra cứu' để chạy ngay!", "info");
}

function deduplicateNames() {
  const names = getNamesFromTextarea();
  const seen = new Set();
  const unique = [];
  for (const n of names) {
    const key = n.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(n);
    }
  }
  const removed = names.length - unique.length;
  dom.namesTextarea.value = unique.join("\n");
  updateNameCount();
  addLog(`Đã lọc trùng: giữ lại ${unique.length} tên (loại bỏ ${removed} dòng trùng).`, "info");
}

// ---------------- GIAO DIỆN & TIỆN ÍCH ----------------
function toggleModeUI() {
  const mode = dom.agentModeSelect.value;
  const isSerper = mode === "serper";
  const isFreeAuto = mode === "free_auto";

  dom.apiConfigBox.style.display = isSerper ? "block" : "none";
  dom.freeModeNote.style.display = isFreeAuto ? "block" : "none";
  dom.resultCountGroup.style.display = mode === "browser_tabs" ? "none" : "block";
}

function persistApiKey() {
  const key = dom.apiKeyInput.value.trim();
  if (dom.saveKeyCheckbox.checked && key) {
    localStorage.setItem(STORAGE_KEY_API, key);
  } else {
    localStorage.removeItem(STORAGE_KEY_API);
  }
}

function setStatusBadge(type, label) {
  dom.agentStatusBadge.className = `status-badge status-${type}`;
  dom.agentStatusBadge.textContent = label;
}

function addLog(message, level = "info") {
  const time = new Date().toLocaleTimeString("vi-VN");
  const entry = document.createElement("div");
  entry.className = `log-entry log-${level}`;
  entry.textContent = `[${time}] ${message}`;
  dom.agentLog.appendChild(entry);
  dom.agentLog.scrollTop = dom.agentLog.scrollHeight;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function stripHtmlTags(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  return (doc.body.textContent || "").trim();
}

function sanitizeUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return "#";
  }
  return "#";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSearchQuery(name) {
  const exact = dom.exactMatchCheckbox.checked;
  const extra = dom.extraKeywordInput.value.trim();
  const base = exact ? `"${name}"` : name;
  return extra ? `${base} ${extra}` : base;
}

function buildGoogleSearchUrl(query, hl, extraSite = "") {
  const fullQ = extraSite ? `${query} ${extraSite}` : query;
  const params = new URLSearchParams({ q: fullQ });
  if (hl) params.set("hl", hl);
  return `https://www.google.com/search?${params.toString()}`;
}

// ---------------- ĐIỀU KHIỂN TÁC NHÂN ----------------
async function startAgent() {
  const names = getNamesFromTextarea();
  if (names.length === 0) {
    addLog("Danh sách tên đang trống! Hãy nhập ít nhất 1 tên hoặc nhấn 'Dữ liệu mẫu'.", "error");
    dom.namesTextarea.focus();
    return;
  }

  const mode = dom.agentModeSelect.value;
  const apiKey = dom.apiKeyInput.value.trim();

  if (mode === "serper" && !apiKey) {
    addLog("Bạn đang chọn chế độ Serper nhưng chưa nhập Key. Chuyển về chế độ 'Miễn phí (Không cần API Key)' để chạy tự động ngay.", "warn");
    dom.agentModeSelect.value = "free_auto";
    toggleModeUI();
  }

  const activeMode = dom.agentModeSelect.value;
  if (activeMode === "serper") persistApiKey();

  agentState.isRunning = true;
  agentState.isPaused = false;
  agentState.isStopped = false;
  agentState.nextGoogleCursor = 0;

  const [glRaw, hl] = dom.regionSelect.value.split("|");
  const gl = glRaw === "global" ? "" : glRaw;
  const delayMs = Math.max(500, Number(dom.delayInput.value || 1) * 1000);
  const numResults = Number(dom.numResultsSelect.value || 5);

  agentState.records = names.map((name, idx) => {
    const query = buildSearchQuery(name);
    return {
      index: idx + 1,
      name,
      query,
      googleUrl: buildGoogleSearchUrl(query, hl),
      fbUrl: buildGoogleSearchUrl(query, hl, "site:facebook.com"),
      liUrl: buildGoogleSearchUrl(query, hl, "site:linkedin.com"),
      newsUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=nws&hl=${encodeURIComponent(hl || "vi")}`,
      status: "pending",
      results: [],
      error: "",
      opened: false,
    };
  });

  renderInitialTable();
  updateStats();
  updateQuickNavBar();
  toggleControlsDuringRun(true);
  setStatusBadge("running", "Đang chạy...");

  const modeNames = {
    free_auto: "Miễn phí Tự động (Không cần Key)",
    browser_tabs: "Mở Tab Google Tự động",
    serper: "Serper API",
  };
  addLog(`Bắt đầu tra cứu ${names.length} tên — Chế độ: ${modeNames[activeMode]}.`, "info");

  let firecrawlBlockedOrLimited = false;
  let popupBlockedWarned = false;

  for (let i = 0; i < agentState.records.length; i++) {
    if (agentState.isStopped) break;

    while (agentState.isPaused && !agentState.isStopped) {
      await sleep(250);
    }
    if (agentState.isStopped) break;

    const record = agentState.records[i];
    record.status = "running";
    updateRowUI(i);
    addLog(`[${i + 1}/${agentState.records.length}] Đang tra cứu: ${record.name}`, "info");

    try {
      if (activeMode === "serper") {
        const items = await fetchSerperGoogle({
          apiKey,
          query: record.query,
          gl,
          hl,
          num: numResults,
        });
        record.results = items;
        record.status = "done";
        addLog(`✔ Tìm thấy ${items.length} kết quả Google cho "${record.name}".`, "success");
      } else if (activeMode === "browser_tabs") {
        const win = window.open(record.googleUrl, "_blank", "noopener,noreferrer");
        if (!win || win.closed || typeof win.closed === "undefined") {
          record.status = "done";
          record.error = "Trình duyệt chặn Pop-up tự động. Hãy bấm nút 'Mở Google tên tiếp theo' ở trên hoặc bấm link bên dưới.";
          if (!popupBlockedWarned) {
            addLog("⚠ Trình duyệt điện thoại đã chặn tự bật tab. Bạn dùng nút 'Mở Google tên tiếp theo' ở ngay phía trên bảng nhé!", "warn");
            popupBlockedWarned = true;
          }
        } else {
          record.opened = true;
          record.status = "done";
          addLog(`✔ Đã mở tab Google cho "${record.name}".`, "success");
        }
      } else {
        // CHẾ ĐỘ MẶC ĐỊNH: MIỄN PHÍ KHÔNG CẦN API KEY
        let collected = [];

        // Tầng 1: Thử Firecrawl Keyless (nếu trình duyệt cho phép CORS & chưa quá giới hạn)
        if (!firecrawlBlockedOrLimited) {
          try {
            const fcItems = await fetchFirecrawlKeyless({
              query: record.query,
              country: gl ? gl.toUpperCase() : "VN",
              limit: numResults,
            });
            collected.push(...fcItems);
          } catch (fcErr) {
            firecrawlBlockedOrLimited = true;
            addLog(`ℹ Chuyển sang nguồn tra cứu công khai Wikipedia/DuckDuckGo + Bộ link Google (${fcErr.message}).`, "info");
          }
        }

        // Tầng 2: Nếu chưa có kết quả, tự động gọi Wikipedia (vi + en) & DuckDuckGo API (CORS 100%)
        if (collected.length === 0) {
          const [wikiVi, wikiEn, ddgItems] = await Promise.all([
            fetchWikipediaSearch(record.name, "vi", 2),
            fetchWikipediaSearch(record.name, "en", 1),
            fetchDuckDuckGoInstant(record.name),
          ]);
          collected.push(...wikiVi, ...wikiEn, ...ddgItems);
        }

        record.results = collected.slice(0, numResults);
        record.status = "done";

        if (record.results.length > 0) {
          addLog(`✔ Tìm thấy ${record.results.length} dữ liệu công khai + tạo bộ link Google cho "${record.name}".`, "success");
        } else {
          addLog(`✔ Đã tạo bộ liên kết Google cho "${record.name}" (chưa có bài trên Wiki/từ điển công khai).`, "success");
        }
      }
    } catch (err) {
      record.status = "error";
      record.error = err.message || "Lỗi không xác định";
      addLog(`✖ Lỗi với "${record.name}": ${record.error}`, "error");
      if (err.fatal) agentState.isStopped = true;
    }

    updateRowUI(i);
    updateStats();

    if (i < agentState.records.length - 1 && !agentState.isStopped) {
      await sleep(delayMs);
    }
  }

  agentState.isRunning = false;
  toggleControlsDuringRun(false);
  updateQuickNavBar();

  if (agentState.isStopped) {
    setStatusBadge("stopped", "Đã dừng");
    addLog("Tác nhân đã dừng.", "warn");
  } else {
    setStatusBadge("done", "Hoàn tất");
    addLog("Hoàn tất! Bạn có thể bấm 'Mở Google tên tiếp theo' hoặc xuất file CSV/JSON.", "success");
  }
}

function togglePauseAgent() {
  if (!agentState.isRunning) return;
  agentState.isPaused = !agentState.isPaused;
  if (agentState.isPaused) {
    dom.pauseBtn.textContent = "▶ Tiếp tục";
    setStatusBadge("paused", "Tạm dừng");
    addLog("Đã tạm dừng Tác nhân.", "warn");
  } else {
    dom.pauseBtn.textContent = "⏸ Tạm dừng";
    setStatusBadge("running", "Đang chạy...");
    addLog("Tiếp tục chạy Tác nhân...", "info");
  }
}

function stopAgent() {
  if (!agentState.isRunning) return;
  agentState.isStopped = true;
  agentState.isPaused = false;
}

function toggleControlsDuringRun(running) {
  dom.startBtn.disabled = running;
  dom.pauseBtn.disabled = !running;
  dom.stopBtn.disabled = !running;
  dom.pauseBtn.textContent = "⏸ Tạm dừng";

  dom.namesTextarea.disabled = running;
  dom.agentModeSelect.disabled = running;

  const hasRecords = agentState.records.length > 0;
  dom.exportCsvBtn.disabled = running || !hasRecords;
  dom.exportJsonBtn.disabled = running || !hasRecords;
}

// ---------------- MỞ GOOGLE NHANH (KHÔNG BỊ CHẶN POP-UP TRÊN MOBILE) ----------------
function updateQuickNavBar() {
  if (agentState.records.length === 0) {
    dom.quickNavBar.style.display = "none";
    return;
  }
  dom.quickNavBar.style.display = "flex";
  const total = agentState.records.length;
  const current = Math.min(agentState.nextGoogleCursor + 1, total);
  dom.nextGoogleIdx.textContent = `${current}/${total}`;

  if (agentState.nextGoogleCursor >= total) {
    dom.openNextGoogleBtn.textContent = `✔ Đã mở hết ${total} tên (Bấm để mở lại từ đầu)`;
  } else {
    const nextName = agentState.records[agentState.nextGoogleCursor].name;
    dom.openNextGoogleBtn.innerHTML = `🔎 Mở Google tiếp: <span>${escapeHtml(nextName)}</span> (${current}/${total})`;
  }
}

function openNextGoogleTab() {
  if (agentState.records.length === 0) return;
  if (agentState.nextGoogleCursor >= agentState.records.length) {
    agentState.nextGoogleCursor = 0;
  }
  const idx = agentState.nextGoogleCursor;
  const record = agentState.records[idx];
  window.open(record.googleUrl, "_blank", "noopener,noreferrer");
  record.opened = true;
  agentState.nextGoogleCursor++;
  updateRowUI(idx);
  updateQuickNavBar();
}

function openAllGoogleTabsNow() {
  if (agentState.records.length === 0) return;
  const limit = Math.min(agentState.records.length, 10);
  if (agentState.records.length > 10) {
    addLog("Để tránh treo trình duyệt, hệ thống mở tối đa 10 tab đầu tiên cùng lúc.", "warn");
  }
  let blocked = false;
  for (let i = 0; i < limit; i++) {
    const r = agentState.records[i];
    const win = window.open(r.googleUrl, "_blank", "noopener,noreferrer");
    if (!win) {
      blocked = true;
      break;
    }
    r.opened = true;
    updateRowUI(i);
  }
  if (blocked) {
    addLog("Trình duyệt đang chặn mở nhiều tab cùng lúc. Hãy dùng nút 'Mở Google tiếp' từng cái một!", "warn");
  }
}

// ---------------- CÁC API TRA CỨU KHÔNG CẦN KEY ----------------
async function fetchFirecrawlKeyless({ query, country, limit }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        limit,
        country: country || "VN",
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Firecrawl HTTP ${res.status}`);
    }

    const json = await res.json();
    const webList = json?.data?.web || [];
    return webList.slice(0, limit).map((item) => ({
      source: "Web Search",
      title: item.title || item.url || "(Không có tiêu đề)",
      link: item.url || "#",
      snippet: item.description || (Array.isArray(item.highlights) ? item.highlights.join(" ") : "") || "",
    }));
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWikipediaSearch(name, lang = "vi", limit = 2) {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&origin=*&srlimit=${limit}&utf8=&format=json&srsearch=${encodeURIComponent(name)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const hits = data?.query?.search || [];
    return hits.map((h) => ({
      source: `Wikipedia (${lang.toUpperCase()})`,
      title: h.title,
      link: `https://${lang}.wikipedia.org/?curid=${h.pageid}`,
      snippet: stripHtmlTags(h.snippet),
    }));
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoInstant(name) {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(name)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const items = [];

    if (data.AbstractText && data.AbstractURL) {
      items.push({
        source: data.AbstractSource || "DuckDuckGo",
        title: data.Heading || name,
        link: data.AbstractURL,
        snippet: data.AbstractText,
      });
    }

    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 2)) {
        if (topic.Text && topic.FirstURL) {
          items.push({
            source: "DuckDuckGo",
            title: topic.Text.split(" - ")[0] || topic.Text,
            link: topic.FirstURL,
            snippet: topic.Text,
          });
        }
      }
    }
    return items;
  } catch {
    return [];
  }
}

// ---------------- SERPER API (NÂNG CAO - TÙY CHỌN) ----------------
async function fetchSerperGoogle({ apiKey, query, gl, hl, num }) {
  const payload = { q: query, num };
  if (gl) payload.gl = gl;
  if (hl) payload.hl = hl;

  const response = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const err = new Error(`HTTP ${response.status}${errText ? `: ${errText}` : ""}`);
    if (response.status === 401 || response.status === 403) {
      err.message = "API Key không hợp lệ hoặc đã hết lượt (HTTP 401/403).";
      err.fatal = true;
    }
    throw err;
  }

  const data = await response.json();
  const organic = Array.isArray(data.organic) ? data.organic : [];
  return organic.slice(0, num).map((item) => ({
    source: "Google (Serper)",
    title: item.title || "(Không có tiêu đề)",
    link: item.link || "#",
    snippet: item.snippet || "",
  }));
}

// ---------------- CẬP NHẬT BẢNG & THỐNG KÊ ----------------
function renderInitialTable() {
  if (agentState.records.length === 0) {
    dom.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="4">Chưa có dữ liệu tra cứu.</td></tr>`;
    return;
  }

  dom.resultsBody.innerHTML = agentState.records
    .map(
      (r, idx) => `
      <tr id="row-${idx}">
        <td>${r.index}</td>
        <td>
          <strong>${escapeHtml(r.name)}</strong>
          <div class="query-preview">${escapeHtml(r.query)}</div>
        </td>
        <td id="status-${idx}">${renderStatusPill(r)}</td>
        <td id="result-${idx}">${renderResultCell(r)}</td>
      </tr>
    `
    )
    .join("");
}

function updateRowUI(idx) {
  const r = agentState.records[idx];
  const statusEl = document.getElementById(`status-${idx}`);
  const resultEl = document.getElementById(`result-${idx}`);
  if (statusEl) statusEl.innerHTML = renderStatusPill(r);
  if (resultEl) resultEl.innerHTML = renderResultCell(r);
}

function renderStatusPill(r) {
  const map = {
    pending: { cls: "pill-pending", text: "Chờ" },
    running: { cls: "pill-running", text: "Đang tìm" },
    done: { cls: "pill-done", text: r.opened ? "Đã mở" : "Xong" },
    error: { cls: "pill-error", text: "Lỗi" },
  };
  const info = map[r.status] || map.pending;
  return `<span class="pill ${info.cls}">${info.text}</span>`;
}

function renderResultCell(r) {
  const safeGoogleUrl = sanitizeUrl(r.googleUrl);
  const safeFbUrl = sanitizeUrl(r.fbUrl);
  const safeLiUrl = sanitizeUrl(r.liUrl);
  const safeNewsUrl = sanitizeUrl(r.newsUrl);

  const deepLinksHtml = `
    <div class="deep-links-box">
      <a href="${safeGoogleUrl}" target="_blank" rel="noopener noreferrer" class="quick-chip-link ${r.opened ? "visited" : ""}">🔍 Google</a>
      <a href="${safeFbUrl}" target="_blank" rel="noopener noreferrer" class="quick-chip-link">📘 Facebook</a>
      <a href="${safeLiUrl}" target="_blank" rel="noopener noreferrer" class="quick-chip-link">💼 LinkedIn</a>
      <a href="${safeNewsUrl}" target="_blank" rel="noopener noreferrer" class="quick-chip-link">📰 Tin tức</a>
    </div>
  `;

  if (r.status === "pending") {
    return `<span style="color:#64748b;">Đang chờ trong hàng đợi...</span>`;
  }
  if (r.status === "running") {
    return `<span style="color:#2563eb;">Tác nhân đang tra cứu tự động...</span>`;
  }
  if (r.status === "error") {
    return `<div style="color:#dc2626; font-weight:600;">${escapeHtml(r.error)}</div>${deepLinksHtml}`;
  }

  let itemsHtml = "";
  if (r.results && r.results.length > 0) {
    itemsHtml = `
      <ul class="serp-list">
        ${r.results
          .map((item) => {
            const safeHref = sanitizeUrl(item.link);
            return `
              <li class="serp-item">
                ${item.source ? `<span class="serp-source-tag">${escapeHtml(item.source)}</span>` : ""}
                <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="serp-title">${escapeHtml(item.title)}</a>
                <div class="serp-url">${escapeHtml(item.link)}</div>
                ${item.snippet ? `<div class="serp-snippet">${escapeHtml(item.snippet)}</div>` : ""}
              </li>
            `;
          })
          .join("")}
      </ul>
    `;
  } else {
    itemsHtml = `<div style="color:#475569; font-size:0.8rem;">Đã chuẩn bị xong bộ link tra cứu Google trực tiếp:</div>`;
  }

  const warningHtml = r.error
    ? `<div style="color:#d97706; font-size:0.78rem; margin-bottom:4px;">${escapeHtml(r.error)}</div>`
    : "";

  return `${warningHtml}${itemsHtml}${deepLinksHtml}`;
}

function updateStats() {
  const total = agentState.records.length;
  const done = agentState.records.filter((r) => r.status === "done").length;
  const error = agentState.records.filter((r) => r.status === "error").length;
  const finished = done + error;
  const remaining = total - finished;
  const percent = total > 0 ? Math.round((finished / total) * 100) : 0;

  dom.statTotal.textContent = total;
  dom.statDone.textContent = done;
  dom.statError.textContent = error;
  dom.statRemaining.textContent = remaining;
  dom.progressBarFill.style.width = `${percent}%`;
}

function clearResults() {
  if (agentState.isRunning) return;
  agentState.records = [];
  agentState.nextGoogleCursor = 0;
  dom.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="4">Chưa có dữ liệu tra cứu. Nhấn "Bắt đầu Tra cứu" để Tác nhân làm việc.</td></tr>`;
  dom.quickNavBar.style.display = "none";
  updateStats();
  setStatusBadge("idle", "Sẵn sàng");
  dom.exportCsvBtn.disabled = true;
  dom.exportJsonBtn.disabled = true;
}

// ---------------- XUẤT FILE BÁO CÁO ----------------
function csvEscape(val) {
  const str = String(val ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

function exportToCsv() {
  if (agentState.records.length === 0) return;

  const headers = [
    "STT",
    "Tên tra cứu",
    "Câu truy vấn",
    "Trạng thái",
    "Link Google",
    "Link Facebook",
    "Link LinkedIn",
    "Kết quả Top 1",
    "Link Top 1",
    "Mô tả Top 1",
  ];

  const rows = agentState.records.map((r) => {
    const top1 = r.results[0] || {};
    return [
      r.index,
      r.name,
      r.query,
      r.status,
      r.googleUrl,
      r.fbUrl,
      r.liUrl,
      top1.title || "",
      top1.link || "",
      top1.snippet || r.error || "",
    ]
      .map(csvEscape)
      .join(",");
  });

  const csvContent = "\uFEFF" + [headers.map(csvEscape).join(","), ...rows].join("\r\n");
  downloadBlob(csvContent, "text/csv;charset=utf-8;", `ket-qua-tra-cuu-${getDateStamp()}.csv`);
  addLog("Đã xuất file báo cáo CSV thành công.", "success");
}

function exportToJson() {
  if (agentState.records.length === 0) return;
  const jsonContent = JSON.stringify(agentState.records, null, 2);
  downloadBlob(jsonContent, "application/json;charset=utf-8;", `ket-qua-tra-cuu-${getDateStamp()}.json`);
  addLog("Đã xuất file báo cáo JSON thành công.", "success");
}

function downloadBlob(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getDateStamp() {
  return new Date().toISOString().slice(0, 10);
}

init();
