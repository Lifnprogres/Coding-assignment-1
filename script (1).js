/*
  Attendance Logger (Improved)
  ----------------------------
  Improvements:
  - ES2015+ (const/let, template literals), encapsulated in an IIFE to avoid globals.
  - Configurable attendance window via data attributes on #config (data-start, data-end).
  - Accessible live regions (role="status", aria-live) for status/summary updates.
  - Summary of present/total days and dynamic window label.
  - Extra actions: Clear My Logs (per student) and Export (download JSON).
  - Safer DOM updates without relying on innerHTML where avoidable.
*/

(() => {
  // ===== 1) DOM helpers =====
  const $ = (id) => /** @type {HTMLElement|null} */(document.getElementById(id));
  const statusBox = /** @type {HTMLElement} */($("status"));
  const nameSelect = /** @type {HTMLSelectElement} */($("nameSelect"));
  const logBtn = /** @type {HTMLButtonElement} */($("logBtn"));
  const clearBtn = /** @type {HTMLButtonElement} */($("clearBtn"));
  const exportBtn = /** @type {HTMLButtonElement} */($("exportBtn"));
  const historyBody = /** @type {HTMLElement} */($("historyBody"));
  const summaryEl = /** @type {HTMLElement} */($("summary"));
  const windowInfo = /** @type {HTMLElement} */($("windowInfo"));
  const configEl = /** @type {HTMLElement} */($("config"));

  const setStatus = (msg) => {
    if (!statusBox) return;
    statusBox.textContent = msg || "";
    if (msg) {
      setTimeout(() => {
        if (statusBox.textContent === msg) statusBox.textContent = "";
      }, 3000);
    }
  };

  // ===== 2) Date helpers (LOCAL time only) =====
  const toISODateLocal = (date) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const todayISO = () => toISODateLocal(new Date());
  const prettyDate = (iso) => {
    const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
    return new Date(y, m - 1, d).toLocaleDateString();
  };
  const parseISO = (iso) => {
    const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
    return new Date(y, m - 1, d);
  };
  const buildDateList = (startISO, endISO) => {
    const list = [];
    const start = parseISO(startISO);
    const end = parseISO(endISO);
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
      list.push(toISODateLocal(cur));
    }
    return list;
  };

  // ===== 3) Configurable window =====
  const defaultStart = "2025-09-29";
  const defaultEnd = "2025-10-29";
  const startISO = (configEl?.getAttribute("data-start") || defaultStart);
  const endISO = (configEl?.getAttribute("data-end") || defaultEnd);
  const ALLOWED_DATES = buildDateList(startISO, endISO);

  // ===== 4) Storage helpers =====
  const keyFor = (name) => `attendance_${name}`;
  const loadData = (name) => {
    try {
      const raw = localStorage.getItem(keyFor(name));
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const saveData = (name, obj) => {
    localStorage.setItem(keyFor(name), JSON.stringify(obj));
  };
  const clearData = (name) => localStorage.removeItem(keyFor(name));

  // ===== 5) Rendering =====
  const renderHistory = (name) => {
    if (!historyBody) return;
    historyBody.innerHTML = "";
    if (!name) return;

    const data = loadData(name);
    let presentCount = 0;

    for (const day of ALLOWED_DATES) {
      const tr = document.createElement("tr");

      const tdDate = document.createElement("td");
      tdDate.textContent = prettyDate(day);

      const tdStatus = document.createElement("td");
      const span = document.createElement("span");

      if (data[day]) {
        presentCount += 1;
        span.className = "present";
        span.textContent = "Present";
        const sep = document.createTextNode(" — ");
        const timeText = document.createTextNode(String(data[day]));
        tdStatus.appendChild(span);
        tdStatus.appendChild(sep);
        tdStatus.appendChild(timeText);
      } else {
        span.className = "absent";
        span.textContent = "Absent";
        tdStatus.appendChild(span);
      }

      tr.appendChild(tdDate);
      tr.appendChild(tdStatus);
      historyBody.appendChild(tr);
    }

    if (summaryEl) {
      summaryEl.textContent = `${presentCount} / ${ALLOWED_DATES.length} days logged`;
    }
  };

  const renderWindowInfo = () => {
    if (windowInfo) {
      windowInfo.textContent = `${prettyDate(startISO)} – ${prettyDate(endISO)} (${ALLOWED_DATES.length} days)`;
    }
  };

  const refreshButtons = () => {
    const enabled = !!nameSelect?.value;
    if (logBtn) logBtn.disabled = !enabled;
    if (clearBtn) clearBtn.disabled = !enabled;
    if (exportBtn) exportBtn.disabled = !enabled;
  };

  // ===== 6) Wire up events =====
  window.addEventListener("DOMContentLoaded", () => {
    renderWindowInfo();
    refreshButtons();
    renderHistory(nameSelect?.value || "");

    nameSelect?.addEventListener("change", () => {
      refreshButtons();
      if (nameSelect.value) setStatus(`Viewing history for "${nameSelect.value}".`);
      renderHistory(nameSelect.value || "");
    });

    logBtn?.addEventListener("click", () => {
      const name = nameSelect?.value;
      if (!name) return;

      const dateKey = todayISO();
      const isAllowed = ALLOWED_DATES.includes(dateKey);
      if (!isAllowed) {
        setStatus(`Today (${prettyDate(dateKey)}) is not within the scheduled ${prettyDate(startISO)}–${prettyDate(endISO)} range.`);
        return;
      }

      const data = loadData(name);
      if (data[dateKey]) {
        setStatus(`Already logged for "${name}" on ${prettyDate(dateKey)}: ${data[dateKey]}.`);
        return;
      }

      const stamp = new Date().toLocaleString();
      data[dateKey] = stamp;
      saveData(name, data);

      setStatus(`Logged ${stamp} for "${name}" on ${prettyDate(dateKey)}.`);
      renderHistory(name);
    });

    clearBtn?.addEventListener("click", () => {
      const name = nameSelect?.value;
      if (!name) return;
      if (confirm(`This will clear ALL local logs for "${name}" on this browser. Continue?`)) {
        clearData(name);
        setStatus(`Cleared logs for "${name}".`);
        renderHistory(name);
      }
    });

    exportBtn?.addEventListener("click", () => {
      const name = nameSelect?.value;
      if (!name) return;
      const data = loadData(name);
      const blob = new Blob([JSON.stringify({ name, startISO, endISO, data }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${name}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  });
})();