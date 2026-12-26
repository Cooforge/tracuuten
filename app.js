// ============================================================
// AutoGoogle Name Agent - Logic xử lý hoàn toàn phía trình duyệt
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

  agentLog: document.getElementById("agentLog"),
  clearLogBtn: document.getElementById("clearLogBtn"),

  resultsBody: document.getElementById("resultsBody"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  exportJsonBtn: document.getElementById("exportJsonBtn"),
  clearResultsBtn: document.getElementById("clearResultsBtn"),
};

// Trạng thái của Tác nhân
const agentState = {
  isRunning: false,
  isPaused: false,
  isStopped: false,
  records: [], // Lưu danh sách kết quả để xuất file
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
  // Upload file (Click + Drag & Drop)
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

  // Quản lý danh sách tên
  dom.namesTextarea.addEventListener("input", updateNameCount);
  dom.loadSampleBtn.addEventListener("click", loadSampleNames);
  dom.dedupeBtn.addEventListener("click", deduplicateNames);
  dom.clearNamesBtn.addEventListener("click", () => {
    dom.namesTextarea.value = "";
    updateNameCount();
  });

  // Chế độ & API key
  dom.agentModeSelect.addEventListener("change", toggleModeUI);
  dom.toggleKeyBtn.addEventListener("click", () => {
    const isPass = dom.apiKeyInput.type === "password";
    dom.apiKeyInput.type = isPass ? "text" : "password";
    dom.toggleKeyBtn.textContent = isPass ? "Ẩn" : "Hiện";
  });
  dom.saveKeyCheckbox.addEventListener("change", persistApiKey);
  dom.apiKeyInput.addEventListener("change", persistApiKey);

  // Điều khiển Tác nhân
  dom.startBtn.addEventListener("click", startAgent);
  dom.pauseBtn.addEventListener("click", togglePauseAgent);
  dom.stopBtn.addEventListener("click", stopAgent);

  // Log & Export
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
  // Loại bỏ UTF-8 BOM nếu có
  const cleanText = text.replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/);
  const isCsv = /\.csv$/i.test(fileName);

  const names = [];
  lines.forEach((rawLine, index) => {
    let line = rawLine.trim();
    if (!line) return;

    if (isCsv) {
      // Tách cột đầu tiên của CSV (xử lý cơ bản dấu ngoặc kép)
      const match = line.match(/^"([^"]*)"|([^,;\t]+)/);
      line = match ? (match[1] ?? match[2] ?? "").trim() : "";
      if (!line) return;

      // Bỏ qua dòng tiêu đề phổ biến ở dòng 1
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
  addLog("Đã nạp 5 tên mẫu để thử nghiệm.", "info");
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
  const isSerper = dom.agentModeSelect.value === "serper";
  dom.apiConfigBox.style.display = isSerper ? "block" : "none";
  dom.resultCountGroup.style.display = isSerper ? "block" : "none";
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

function buildGoogleSearchUrl(query, hl) {
  const params = new URLSearchParams({ q: query });
  if (hl) params.set("hl", hl);
  return `https://www.google.com/search?${params.toString()}`;
}

// ---------------- ĐIỀU KHIỂN TÁC NHÂN ----------------
async function startAgent() {
  const names = getNamesFromTextarea();
  if (names.length === 0) {
    addLog("Danh sách tên đang trống! Vui lòng nhập tên hoặc tải file lên.", "error");
    return;
  }

  const mode = dom.agentModeSelect.value;
  const apiKey = dom.apiKeyInput.value.trim();

  if (mode === "serper" && !apiKey) {
    addLog("Vui lòng nhập Serper API Key hoặc chuyển sang chế độ 'Mở tab Google trên trình duyệt'.", "error");
    dom.apiKeyInput.focus();
    return;
  }

  persistApiKey();

  // Khởi tạo bảng và trạng thái
  agentState.isRunning = true;
  agentState.isPaused = false;
  agentState.isStopped = false;

  const [glRaw, hl] = dom.regionSelect.value.split("|");
  const gl = glRaw === "global" ? "" : glRaw;
  const delayMs = Math.max(500, Number(dom.delayInput.value || 1.5) * 1000);
  const numResults = Number(dom.numResultsSelect.value || 5);

  agentState.records = names.map((name, idx) => {
    const query = buildSearchQuery(name);
    return {
      index: idx + 1,
      name,
      query,
      googleUrl: buildGoogleSearchUrl(query, hl),
      status: "pending",
      results: [],
      error: "",
    };
  });

  renderInitialTable();
  updateStats();
  toggleControlsDuringRun(true);
  setStatusBadge("running", "Đang chạy...");
  addLog(`Bắt đầu tra cứu ${names.length} tên ở chế độ [${mode === "serper" ? "Serper API" : "Mở Tab Google"}].`, "info");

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
    addLog(`[${i + 1}/${agentState.records.length}] Đang tra cứu: ${record.query}`, "info");

    try {
      if (mode === "serper") {
        const items = await fetchSerperGoogle({
          apiKey,
          query: record.query,
          gl,
          hl,
          num: numResults,
        });
        record.results = items;
        record.status = "done";
        addLog(`✔ Tìm thấy ${items.length} kết quả cho "${record.name}".`, "success");
      } else {
        // Chế độ mở tab tự động
        const win = window.open(record.googleUrl, "_blank", "noopener,noreferrer");
        if (!win || win.closed || typeof win.closed === "undefined") {
          record.status = "done";
          record.error = "Trình duyệt chặn Pop-up (Hãy bấm link thủ công bên cạnh)";
          if (!popupBlockedWarned) {
            addLog("⚠ Trình duyệt đang chặn mở nhiều tab (Pop-up). Bạn có thể cho phép Pop-up hoặc bấm từng link trong bảng.", "warn");
            popupBlockedWarned = true;
          }
        } else {
          record.status = "done";
          addLog(`✔ Đã mở tab Google cho "${record.name}".`, "success");
        }
      }
    } catch (err) {
      record.status = "error";
      record.error = err.message || "Lỗi không xác định";
      addLog(`✖ Lỗi với "${record.name}": ${record.error}`, "error");

      // Nếu sai API key hoặc hết quota thì dừng sớm để tránh lãng phí
      if (err.fatal) {
        addLog("Dừng tác nhân do lỗi xác thực hoặc giới hạn API.", "error");
        agentState.isStopped = true;
      }
    }

    updateRowUI(i);
    updateStats();

    if (i < agentState.records.length - 1 && !agentState.isStopped) {
      await sleep(delayMs);
    }
  }

  agentState.isRunning = false;
  toggleControlsDuringRun(false);

  if (agentState.isStopped) {
    setStatusBadge("stopped", "Đã dừng");
    addLog("Tác nhân đã dừng theo yêu cầu.", "warn");
  } else {
    setStatusBadge("done", "Hoàn tất");
    addLog("Hoàn tất toàn bộ danh sách tra cứu!", "success");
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

// ---------------- GỌI SERPER GOOGLE SEARCH API ----------------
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
      err.message = "API Key không hợp lệ hoặc hết tín dụng (HTTP 401/403).";
      err.fatal = true;
    }
    throw err;
  }

  const data = await response.json();
  const organic = Array.isArray(data.organic) ? data.organic : [];
  return organic.slice(0, num).map((item) => ({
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
        <td id="status-${idx}">${renderStatusPill(r.status)}</td>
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
  if (statusEl) statusEl.innerHTML = renderStatusPill(r.status);
  if (resultEl) resultEl.innerHTML = renderResultCell(r);
}

function renderStatusPill(status) {
  const map = {
    pending: { cls: "pill-pending", text: "Chờ" },
    running: { cls: "pill-running", text: "Đang tìm" },
    done: { cls: "pill-done", text: "Xong" },
    error: { cls: "pill-error", text: "Lỗi" },
  };
  const info = map[status] || map.pending;
  return `<span class="pill ${info.cls}">${info.text}</span>`;
}

function renderResultCell(r) {
  const safeGoogleUrl = sanitizeUrl(r.googleUrl);
  const directLinkHtml = `<a href="${safeGoogleUrl}" target="_blank" rel="noopener noreferrer" class="google-direct-link">🔗 Mở trực tiếp trên Google</a>`;

  if (r.status === "pending") {
    return `<span style="color:#64748b;">Đang chờ trong hàng đợi...</span>`;
  }
  if (r.status === "running") {
    return `<span style="color:#2563eb;">Đang gửi yêu cầu tới Google...</span>`;
  }
  if (r.status === "error") {
    return `<div style="color:#dc2626; font-weight:600;">${escapeHtml(r.error)}</div>${directLinkHtml}`;
  }

  // Status = done
  if (r.results && r.results.length > 0) {
    const itemsHtml = r.results
      .map((item) => {
        const safeHref = sanitizeUrl(item.link);
        return `
          <li class="serp-item">
            <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="serp-title">${escapeHtml(item.title)}</a>
            <div class="serp-url">${escapeHtml(item.link)}</div>
            ${item.snippet ? `<div class="serp-snippet">${escapeHtml(item.snippet)}</div>` : ""}
          </li>
        `;
      })
      .join("");
    return `<ul class="serp-list">${itemsHtml}</ul>${directLinkHtml}`;
  }

  if (r.error) {
    return `<div style="color:#d97706; font-size:0.82rem;">${escapeHtml(r.error)}</div>${directLinkHtml}`;
  }

  return `<span style="color:#64748b;">Không có kết quả trả về hoặc đã mở trên tab mới.</span><br/>${directLinkHtml}`;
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
  dom.resultsBody.innerHTML = `<tr class="empty-row"><td colspan="4">Chưa có dữ liệu tra cứu. Nhấn "Bắt đầu Tra cứu" để Tác nhân làm việc.</td></tr>`;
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
    "Tiêu đề Top 1",
    "Link Top 1",
    "Mô tả Top 1",
    "Danh sách các link khác",
  ];

  const rows = agentState.records.map((r) => {
    const top1 = r.results[0] || {};
    const otherLinks = r.results
      .slice(1)
      .map((x) => `${x.title} (${x.link})`)
      .join(" | ");

    return [
      r.index,
      r.name,
      r.query,
      r.status,
      r.googleUrl,
      top1.title || "",
      top1.link || "",
      top1.snippet || r.error || "",
      otherLinks,
    ]
      .map(csvEscape)
      .join(",");
  });

  // Thêm UTF-8 BOM (\uFEFF) để Microsoft Excel hiển thị chuẩn tiếng Việt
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
