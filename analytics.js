(function () {
  const stateByContainer = new WeakMap();
  const chartInstanceByContainer = new WeakMap();
  const chartInstances = new Set();
  let chartResizeBound = false;
  const ANALYTICS_SUB_TAB_UTILIZATION = "utilization";
  const ANALYTICS_SUB_TAB_REALIZATION = "realization";
  const ANALYTICS_SUB_TAB_PROFITABILITY = "profitability";
  const ANALYTICS_SUB_TABS = [
    { key: ANALYTICS_SUB_TAB_UTILIZATION, label: "Utilization" },
    { key: ANALYTICS_SUB_TAB_REALIZATION, label: "Realization" },
    { key: ANALYTICS_SUB_TAB_PROFITABILITY, label: "Profitability" },
  ];
  const ANALYTICS_UI_STORAGE_PREFIX = "timesheet-studio.analytics-ui.v1";
  const ANALYTICS_UI_PERSISTED_FIELDS = [
    "activeTab", "fromDate", "toDate", "scope", "scopeId", "clientId", "projectId", "trendMetric",
    "profitabilityPeriod", "utilizationPeriod", "utilizationFromDate", "utilizationToDate",
    "utilizationGroupBy", "utilizationOfficeId", "utilizationDepartmentId", "utilizationSelectedKey",
    "utilizationOverviewView", "utilizationDetailView", "utilizationMemberSort", "utilizationMemberTitle",
    "realizationStatus", "realizationScope",
    "realizationScopeId", "realizationOfficeId", "realizationDepartmentId", "realizationClientId", "realizationProjectId", "realizationGroupBy",
    "realizationCompanyGroupBy", "realizationAnalysisMode",
    "realizationGroupByIsManual", "realizationSort", "realizationSelectedKey", "realizationOverviewView",
    "realizationDetailView",
  ];

  function analyticsUiStorageKey(currentUser) {
    const userId = safeText(currentUser?.id || currentUser?.userId || currentUser?.user_id);
    return userId ? `${ANALYTICS_UI_STORAGE_PREFIX}:${userId}` : "";
  }

  function restoreAnalyticsUiState(defaultState, currentUser) {
    const state = { ...defaultState };
    const key = analyticsUiStorageKey(currentUser);
    if (!key) return state;
    try {
      if (!window.localStorage) return state;
      const saved = JSON.parse(window.localStorage.getItem(key) || "null");
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) return state;
      ANALYTICS_UI_PERSISTED_FIELDS.forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(saved, field)) state[field] = saved[field];
      });
    } catch (_error) {
      // Storage can be unavailable or contain an obsolete value; defaults remain valid.
    }
    return state;
  }

  function persistAnalyticsUiState(uiState, currentUser) {
    const key = analyticsUiStorageKey(currentUser);
    if (!key) return;
    const saved = {};
    ANALYTICS_UI_PERSISTED_FIELDS.forEach((field) => {
      saved[field] = uiState?.[field];
    });
    try {
      if (!window.localStorage) return;
      window.localStorage.setItem(key, JSON.stringify(saved));
    } catch (_error) {
      // Analytics remains usable when browser storage is unavailable.
    }
  }

  function ensureStyles() {
    if (document.getElementById("analytics-phase1-style")) return;
    const style = document.createElement("style");
    style.id = "analytics-phase1-style";
    style.textContent = `
      .analytics-panel { display: grid; gap: 14px; padding-top: 2px; }
      .analytics-subtabs {
        display: inline-flex;
        gap: 8px;
        padding: 0 4px 8px;
        border-bottom: 1px solid var(--panel-border);
        width: fit-content;
      }
      .analytics-subtab {
        border: 1px solid var(--panel-border);
        background: var(--surface);
        color: var(--ink);
        border-radius: 10px 10px 4px 4px;
        padding: 8px 14px;
        font-family: var(--font-head);
        font-size: .9rem;
        letter-spacing: .01em;
        cursor: pointer;
      }
      .analytics-subtab.is-active {
        background: var(--panel);
        border-color: var(--accent);
      }
      .analytics-subtab-shell {
        border: 1px solid var(--line);
        border-radius: 10px;
        background: var(--surface);
        padding: 14px;
        display: grid;
        gap: 8px;
      }
      .analytics-subtab-shell h3 {
        margin: 0;
        font-size: 1rem;
      }
      .analytics-subtab-shell p {
        margin: 0;
        color: var(--muted);
      }
      .analytics-filters {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 8px;
        padding: 0;
        border: 0;
        border-radius: 0;
        background: transparent;
        align-items: end;
      }
      .analytics-filters label { display: grid; gap: 4px; min-width: 0; font-size: .72rem; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
      .analytics-filters select, .analytics-filters input { width: 100%; min-width: 0; min-height: 34px; background: #fff; }
      .analytics-filter-range { min-width: 0; }
      .analytics-realization-filters {
        grid-template-columns: repeat(var(--realization-filter-columns, 3), minmax(0, 1fr));
        justify-content: stretch;
        column-gap: 10px;
      }
      .analytics-realization-filters .analytics-filter-range { min-width: 220px; }
      .analytics-realization-status {
        display: grid;
        gap: 4px;
        min-width: 0;
        margin: 0;
        padding: 0;
        border: 0;
      }
      .analytics-realization-status legend {
        margin: 0 0 4px;
        padding: 0;
        color: var(--muted);
        font-size: .72rem;
        letter-spacing: .04em;
        text-transform: uppercase;
      }
      .analytics-realization-status-options {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        min-height: 34px;
        overflow: hidden;
        border: 1px solid var(--panel-border);
        border-radius: 9px;
        background: var(--surface);
      }
      .analytics-realization-status-options label {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 34px;
        padding: 6px 12px;
        color: var(--muted);
        font-size: .82rem;
        font-weight: 620;
        letter-spacing: 0;
        text-transform: none;
        cursor: pointer;
      }
      .analytics-realization-status-options label + label { border-left: 1px solid var(--panel-border); }
      .analytics-realization-status-options label.is-active { background: var(--accent); color: #fff; }
      .analytics-realization-status-options label.is-disabled { opacity: .42; cursor: not-allowed; }
      .analytics-realization-status-options input { position: absolute; opacity: 0; pointer-events: none; }
      .analytics-realization-status-options label:focus-within { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent) 55%, transparent); }
      .analytics-realization-path {
        justify-content: flex-start !important;
        gap: 10px;
        min-height: 48px;
        margin: 2px 0 10px;
        padding: 6px 2px;
        font-size: .9rem;
      }
      .analytics-realization-path > span:first-child {
        color: var(--muted);
        font-size: .78rem;
        text-transform: uppercase;
        letter-spacing: .05em;
      }
      .analytics-realization-path .analytics-view-toggle {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .analytics-realization-path-clear {
        color: var(--muted);
        font-size: .9rem;
        font-weight: 500;
        line-height: 1;
      }
      .analytics-realization-question {
        color: var(--muted);
        font-size: .82rem;
        text-transform: none;
        letter-spacing: 0;
      }
      .analytics-realization-question::before {
        content: "—";
        margin-right: 10px;
      }
      .analytics-kpis { display: grid; grid-template-columns: repeat(5, minmax(140px, 1fr)); gap: 10px; }
      .analytics-kpi {
        border: 1px solid var(--line);
        border-radius: 10px;
        padding: 12px;
        background: linear-gradient(180deg, color-mix(in srgb, var(--surface) 95%, #fff 5%) 0%, var(--surface) 100%);
      }
      .analytics-kpi-label { font-size: .72rem; color: var(--muted); margin-bottom: 6px; text-transform: uppercase; letter-spacing: .05em; }
      .analytics-kpi-value { font-size: 1.2rem; font-weight: 650; line-height: 1.2; }
      .analytics-chart-wrap { border: 1px solid var(--line); border-radius: 10px; padding: 10px 10px 6px; background: var(--surface); }
      .analytics-chart-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
      .analytics-chart-empty { color: var(--muted); font-size: .9rem; padding: 14px 0; }
      .analytics-trend-chart { width: 100%; height: 280px; }
      .analytics-footnote { color: var(--muted); font-size: .76rem; }
      .analytics-util-filters {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        align-items: end;
      }
      .analytics-util-filters label { display: grid; gap: 4px; min-width: 0; font-size: .72rem; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
      .analytics-util-filters select, .analytics-util-filters input { width: 100%; min-width: 0; min-height: 34px; background: #fff; }
      .analytics-util-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        align-items: stretch;
      }
      .analytics-util-shared-legend {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 8px 14px;
        align-items: center;
        padding: 0 2px;
      }
      .analytics-util-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: .78rem;
        color: var(--muted);
      }
      .analytics-util-legend-swatch {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        display: inline-block;
      }
      .analytics-member-title-select {
        appearance: none;
        min-height: 28px;
        padding: 0 28px 0 8px;
        border-radius: 7px;
        border: 1px solid color-mix(in srgb, var(--line) 72%, transparent);
        background: color-mix(in srgb, var(--surface) 92%, transparent);
        color: color-mix(in srgb, var(--ink) 72%, var(--muted) 28%);
        font-size: .82rem;
        font-weight: 560;
      }
      .analytics-member-title-select:focus-visible {
        outline: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
        outline-offset: 1px;
      }
      .analytics-member-title-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
      }
      .analytics-member-title-chevron {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        color: color-mix(in srgb, var(--ink) 52%, var(--muted) 48%);
        font-size: .72rem;
        pointer-events: none;
        line-height: 1;
      }
      .analytics-util-select-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 100%;
      }
      .analytics-util-select {
        appearance: none;
        width: 100%;
        min-height: 34px;
        padding-right: 28px;
      }
      .analytics-util-select-wrap .analytics-member-title-chevron {
        right: 10px;
        font-size: .7rem;
      }
      body[data-theme="dark"] .analytics-filters select,
      body[data-theme="dark"] .analytics-filters input,
      body[data-theme="dark"] .analytics-util-filters select,
      body[data-theme="dark"] .analytics-util-filters input,
      body[data-theme="dark"] .analytics-util-select {
        background-color: var(--control) !important;
        border-color: var(--control-border) !important;
        color: var(--ink) !important;
        -webkit-text-fill-color: var(--ink);
        color-scheme: dark;
      }
      body[data-theme="dark"] .analytics-filters select:not(.analytics-util-select),
      body[data-theme="dark"] .analytics-util-filters select:not(.analytics-util-select) {
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='8' viewBox='0 0 14 8'%3E%3Cpath d='M1 1l6 6 6-6' fill='none' stroke='%23d8e2ed' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 12px center;
        background-size: 12px 7px;
      }
      body[data-theme="dark"] .analytics-filters option,
      body[data-theme="dark"] .analytics-util-filters option,
      body[data-theme="dark"] .analytics-util-select option {
        background: var(--surface-strong);
        color: var(--ink);
      }
      body[data-theme="dark"] .analytics-util-select-wrap .analytics-member-title-chevron {
        color: #d8e2ed;
      }
      body[data-theme="dark"] .analytics-chart-head [data-analytics-member-sort-toggle],
      body[data-theme="dark"] .analytics-chart-head [data-analytics-realization-sort-toggle] {
        color: #c4cfdd !important;
      }
      body[data-theme="dark"] .analytics-util-legend-item {
        color: #c4cfdd;
      }
      .analytics-util-card {
        border: 1px solid var(--line);
        border-radius: 10px;
        background: var(--surface);
        padding: 10px 10px 8px;
        min-height: 430px;
      }
      .analytics-util-left-scroll {
        height: 380px;
        overflow-y: auto;
        overflow-x: hidden;
        padding-right: 4px;
      }
      .analytics-util-left-chart {
        min-height: 260px;
      }
      .analytics-util-right-chart {
        width: 100%;
        height: 380px;
      }
      .analytics-view-toggle {
        border: 1px solid var(--control-border);
        border-radius: 8px;
        background: var(--surface-soft);
        color: var(--ink);
        min-height: 30px;
        padding: 5px 10px;
        font: 650 .76rem/1 var(--font-head);
        cursor: pointer;
      }
      .analytics-view-toggle:hover {
        background: var(--surface-hover);
        border-color: var(--control-hover);
      }
      .analytics-table-wrap {
        max-height: 380px;
        overflow: auto;
        border: 1px solid var(--line);
        border-radius: 9px;
      }
      .analytics-data-table {
        width: 100%;
        border-collapse: collapse;
        font-size: .82rem;
      }
      .analytics-data-table th,
      .analytics-data-table td {
        padding: 10px 12px;
        border-bottom: 1px solid var(--line);
        text-align: right;
        white-space: nowrap;
      }
      .analytics-data-table th:first-child,
      .analytics-data-table td:first-child {
        text-align: left;
      }
      .analytics-data-table th {
        position: sticky;
        top: 0;
        z-index: 1;
        background: var(--surface-strong);
        color: var(--muted);
        font-size: .7rem;
        letter-spacing: .04em;
        text-transform: uppercase;
      }
      .analytics-data-table tbody tr:last-child td { border-bottom: 0; }
      .analytics-data-table tbody tr:hover { background: var(--surface-hover); }
      .analytics-data-table tbody tr[data-analytics-overview-row] { cursor: pointer; }
      .analytics-data-table tbody tr.is-selected {
        background: color-mix(in srgb, var(--accent-soft) 72%, transparent);
        box-shadow: inset 3px 0 0 var(--accent);
      }
      .analytics-data-table tfoot td {
        position: sticky;
        bottom: 0;
        background: var(--surface-strong);
        border-top: 2px solid var(--control-border);
        border-bottom: 0;
        color: var(--ink);
        font-weight: 750;
      }
      .analytics-data-table .analytics-table-primary {
        color: var(--ink);
        font-weight: 700;
      }
      .analytics-realization-controls {
        display: grid;
        grid-template-columns: auto repeat(3, minmax(0, 1fr));
        gap: 8px;
        align-items: end;
      }
      .analytics-realization-layer {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        border: 1px solid var(--line);
        border-radius: 9px;
        padding: 3px;
        background: var(--surface);
      }
      .analytics-realization-layer button {
        border: 0;
        background: transparent;
        color: var(--muted);
        border-radius: 6px;
        padding: 5px 10px;
        font-size: .8rem;
        font-weight: 620;
        cursor: pointer;
      }
      .analytics-realization-layer button.is-active {
        background: color-mix(in srgb, var(--accent) 14%, var(--surface) 86%);
        color: var(--ink);
      }
      .analytics-realization-layer button:disabled {
        cursor: not-allowed;
        opacity: .52;
      }
      .analytics-realization-chart {
        width: 100%;
        height: 340px;
      }
      .analytics-realization-trend {
        width: 100%;
        height: 280px;
      }
      @media (max-width: 980px) {
        .analytics-util-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .analytics-util-grid { grid-template-columns: minmax(0, 1fr); }
        .analytics-util-card { min-height: 340px; }
        .analytics-util-left-scroll { height: 300px; }
        .analytics-util-right-chart { height: 300px; }
        .analytics-realization-controls { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .analytics-realization-layer { grid-column: 1 / -1; }
      }
      @media (max-width: 640px) {
        .analytics-util-filters { grid-template-columns: minmax(0, 1fr); }
        .analytics-realization-controls { grid-template-columns: minmax(0, 1fr); }
        .analytics-realization-filters { grid-template-columns: minmax(0, 1fr); }
        .analytics-realization-path { flex-wrap: wrap; }
      }
    `;
    document.head.appendChild(style);
  }

  function toNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function safeText(value) {
    return value === null || value === undefined ? "" : String(value).trim();
  }

  function formatMoney(value) {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(
      toNumber(value)
    );
  }

  function formatCompactMoney(value) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(toNumber(value));
  }

  function formatPercent(value) {
    if (!Number.isFinite(value)) return "—";
    return `${toNumber(value).toFixed(1)}%`;
  }

  function formatPercentagePoints(value) {
    if (!Number.isFinite(value)) return "—";
    const amount = toNumber(value);
    return `${amount > 0 ? "+" : ""}${amount.toFixed(1)} pp`;
  }

  function percentagePointVariance(actual, target) {
    return Number.isFinite(actual) && Number.isFinite(target) ? actual - target : null;
  }

  function formatHours(value) {
    const n = toNumber(value);
    return n > 0 ? `${n.toFixed(2)}h` : "—";
  }

  function wrapTwoLineLabel(text, maxCharsPerLine) {
    const source = safeText(text);
    if (!source) return "";
    const maxChars = Math.max(8, Number(maxCharsPerLine) || 16);
    if (source.length <= maxChars) return source;
    const words = source.split(/\s+/).filter(Boolean);
    if (!words.length) return source;

    const lines = [];
    let current = "";
    words.forEach((word) => {
      if (!current) {
        current = word;
        return;
      }
      const next = `${current} ${word}`;
      if (next.length <= maxChars) {
        current = next;
        return;
      }
      lines.push(current);
      current = word;
    });
    if (current) lines.push(current);

    if (lines.length <= 2) return lines.join("\n");
    const second = lines[1];
    const clippedSecond = second.length > maxChars - 1 ? `${second.slice(0, maxChars - 1)}…` : `${second}…`;
    return `${lines[0]}\n${clippedSecond}`;
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function endOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
  }

  function startOfQuarter(date) {
    const month = date.getMonth();
    const quarterStartMonth = month - (month % 3);
    return new Date(date.getFullYear(), quarterStartMonth, 1);
  }

  function endOfQuarter(date) {
    const start = startOfQuarter(date);
    return new Date(start.getFullYear(), start.getMonth() + 3, 0);
  }

  function toIsoDate(date) {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function addDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  function startOfWeekMonday(date) {
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    return addDays(date, diff);
  }

  const UTILIZATION_PERIODS = [
    { id: "this_week", name: "This Week" },
    { id: "last_week", name: "Last Week" },
    { id: "this_month", name: "This Month" },
    { id: "last_month", name: "Last Month" },
    { id: "this_quarter", name: "This Quarter" },
    { id: "last_quarter", name: "Last Quarter" },
    { id: "ytd", name: "YTD" },
    { id: "last_12_months", name: "Last 12 Months" },
    { id: "last_year", name: "Last Year" },
  ];
  const UTILIZATION_PERIOD_OPTIONS = [
    ...UTILIZATION_PERIODS,
    { id: "custom", name: "Custom" },
  ];
  const PROFITABILITY_PERIODS = UTILIZATION_PERIOD_OPTIONS;
  const PROFITABILITY_CHART_VIEWS = [
    { id: "composition", name: "Composition" },
    { id: "revenue", name: "Revenue" },
    { id: "cost", name: "Cost" },
    { id: "profit", name: "Profit" },
  ];

  const UTILIZATION_GROUP_BY_OPTIONS = [
    { id: "member", name: "Member" },
    { id: "title", name: "Title" },
    { id: "department", name: "Department" },
    { id: "office", name: "Office" },
  ];

  const UTILIZATION_MEMBER_SORT_OPTIONS = [
    { id: "high_to_low", name: "High → Low" },
    { id: "low_to_high", name: "Low → High" },
  ];
  const UTILIZATION_MEMBER_TITLE_ALL = "__all_titles__";
  const REALIZATION_STATUS_OPTIONS = [
    { id: "open", name: "Ongoing" },
    { id: "closed", name: "Completed" },
  ];
  const REALIZATION_SCOPE_OPTIONS = ["company", "office", "department"];
  const REALIZATION_GROUP_BY_OPTIONS = [
    { id: "office", name: "Office" },
    { id: "department", name: "Department" },
    { id: "client", name: "Client" },
    { id: "project", name: "Project" },
  ];
  const REALIZATION_ANALYSIS_OPTIONS = [
    { id: "offices_company", name: "Offices across the company" },
    { id: "departments_company", name: "Departments across the company" },
    { id: "department_across_offices", name: "One department across offices" },
    { id: "departments_within_office", name: "Departments within one office" },
    { id: "view_client", name: "View client" },
    { id: "view_project", name: "View project" },
  ];
  const REALIZATION_RESTRICTED_ANALYSIS = {
    department: { id: "clients_within_department", name: "Clients within your department" },
    projects: { id: "projects_led", name: "Projects you lead" },
  };
  const REALIZATION_SORT_OPTIONS = [
    { id: "high_to_low", name: "High → Low" },
    { id: "low_to_high", name: "Low → High" },
  ];

  function normalizeUtilizationPeriod(value) {
    const key = safeText(value).toLowerCase();
    return UTILIZATION_PERIOD_OPTIONS.some((item) => item.id === key) ? key : "this_month";
  }

  function normalizeProfitabilityPeriod(value) {
    const key = safeText(value).toLowerCase();
    return PROFITABILITY_PERIODS.some((item) => item.id === key) ? key : "this_month";
  }

  function normalizeProfitabilityChartView(value) {
    const key = safeText(value).toLowerCase();
    return PROFITABILITY_CHART_VIEWS.some((item) => item.id === key) ? key : "composition";
  }

  function profitabilityChartTitle(view) {
    const normalized = normalizeProfitabilityChartView(view);
    if (normalized === "revenue") return "Revenue trend";
    if (normalized === "cost") return "Cost trend";
    if (normalized === "profit") return "Profit trend";
    return "Revenue composition: Cost + Profit";
  }

  function normalizeUtilizationGroupBy(value) {
    const key = safeText(value).toLowerCase();
    return UTILIZATION_GROUP_BY_OPTIONS.some((item) => item.id === key) ? key : "member";
  }

  function normalizeUtilizationMemberSort(value) {
    const key = safeText(value).toLowerCase();
    return UTILIZATION_MEMBER_SORT_OPTIONS.some((item) => item.id === key) ? key : "high_to_low";
  }

  function utilizationSortValue(row) {
    const n = Number(row?.utilizationPct);
    return Number.isFinite(n) ? n : -1;
  }

  function sortUtilizationRowsForUi(rows, groupBy, memberSortOrder) {
    const list = Array.isArray(rows) ? [...rows] : [];
    if (normalizeUtilizationGroupBy(groupBy) !== "member") return list;
    const order = normalizeUtilizationMemberSort(memberSortOrder);
    list.sort((a, b) => {
      const left = utilizationSortValue(a);
      const right = utilizationSortValue(b);
      if (order === "low_to_high") {
        return left - right || safeText(a?.name).localeCompare(safeText(b?.name));
      }
      return right - left || safeText(a?.name).localeCompare(safeText(b?.name));
    });
    return list;
  }

  function nextUtilizationMemberSort(current) {
    return normalizeUtilizationMemberSort(current) === "high_to_low" ? "low_to_high" : "high_to_low";
  }

  function normalizeUtilizationMemberTitle(value) {
    const key = safeText(value);
    return key || UTILIZATION_MEMBER_TITLE_ALL;
  }

  function memberTitleLabel(row) {
    return safeText(row?.memberTitle) || "Unassigned";
  }

  function memberTitleByRowKey(rows) {
    const index = new Map();
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      const key = safeText(row?.key);
      if (!key) return;
      index.set(key, memberTitleLabel(row));
    });
    return index;
  }

  function filterUtilizationRowsByMemberTitle(rows, groupBy, selectedTitle) {
    const list = Array.isArray(rows) ? [...rows] : [];
    if (normalizeUtilizationGroupBy(groupBy) !== "member") return list;
    const selected = normalizeUtilizationMemberTitle(selectedTitle);
    if (selected === UTILIZATION_MEMBER_TITLE_ALL) return list;
    return list.filter((row) => memberTitleLabel(row) === selected);
  }

  function utilizationPeriodRange(periodId, nowDate) {
    const now = nowDate && typeof nowDate.getTime === "function" && Number.isFinite(nowDate.getTime())
      ? nowDate
      : new Date();
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const period = normalizeUtilizationPeriod(periodId);

    if (period === "this_week") {
      return { fromDate: toIsoDate(startOfWeekMonday(todayDate)), toDate: toIsoDate(todayDate) };
    }
    if (period === "last_week") {
      const thisWeekMonday = startOfWeekMonday(todayDate);
      const lastWeekMonday = addDays(thisWeekMonday, -7);
      const lastWeekSunday = addDays(thisWeekMonday, -1);
      return { fromDate: toIsoDate(lastWeekMonday), toDate: toIsoDate(lastWeekSunday) };
    }
    if (period === "this_month") {
      return { fromDate: toIsoDate(startOfMonth(todayDate)), toDate: toIsoDate(endOfMonth(todayDate)) };
    }
    if (period === "last_month") {
      const month = new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1);
      return { fromDate: toIsoDate(startOfMonth(month)), toDate: toIsoDate(endOfMonth(month)) };
    }
    if (period === "this_quarter") {
      return { fromDate: toIsoDate(startOfQuarter(todayDate)), toDate: toIsoDate(endOfQuarter(todayDate)) };
    }
    if (period === "last_quarter") {
      const startThisQuarter = startOfQuarter(todayDate);
      const anyLastQuarterDate = new Date(startThisQuarter.getFullYear(), startThisQuarter.getMonth() - 1, 1);
      return { fromDate: toIsoDate(startOfQuarter(anyLastQuarterDate)), toDate: toIsoDate(endOfQuarter(anyLastQuarterDate)) };
    }
    if (period === "ytd") {
      return { fromDate: `${todayDate.getFullYear()}-01-01`, toDate: toIsoDate(todayDate) };
    }
    if (period === "last_12_months") {
      const fromDate = new Date(
        todayDate.getFullYear() - 1,
        todayDate.getMonth(),
        todayDate.getDate()
      );
      return { fromDate: toIsoDate(fromDate), toDate: toIsoDate(todayDate) };
    }
    if (period === "last_year") {
      const year = todayDate.getFullYear() - 1;
      return { fromDate: `${year}-01-01`, toDate: `${year}-12-31` };
    }
    return { fromDate: toIsoDate(startOfMonth(todayDate)), toDate: toIsoDate(endOfMonth(todayDate)) };
  }

  function normalizeRealizationScope(value) {
    const key = safeText(value).toLowerCase();
    return REALIZATION_SCOPE_OPTIONS.includes(key) ? key : "company";
  }

  function realizationCompareByOptions(scope, clientId, projectId) {
    if (safeText(projectId) || safeText(clientId)) {
      return REALIZATION_GROUP_BY_OPTIONS.filter((item) => item.id === "project");
    }
    const normalizedScope = normalizeRealizationScope(scope);
    const allowed = normalizedScope === "office"
      ? ["department", "client", "project"]
      : normalizedScope === "department"
        ? ["client", "project"]
        : ["office", "department", "client", "project"];
    return REALIZATION_GROUP_BY_OPTIONS.filter((item) => allowed.includes(item.id));
  }

  function normalizeRealizationStatus(value) {
    const key = safeText(value).toLowerCase();
    return REALIZATION_STATUS_OPTIONS.some((item) => item.id === key) ? key : "open";
  }

  function isCompletedRealizationProject(project) {
    return ["closed_out", "completed"].includes(
      safeText(project?.lifecycleStatus || project?.lifecycle_status).toLowerCase()
    );
  }

  function isAnalyticsProject(project) {
    return isCompletedRealizationProject(project) ||
      (project?.isActive !== false && project?.is_active !== false);
  }

  function normalizeRealizationGroupBy(value) {
    const key = safeText(value).toLowerCase();
    return REALIZATION_GROUP_BY_OPTIONS.some((item) => item.id === key) ? key : "client";
  }

  function normalizeRealizationSort(value) {
    const key = safeText(value).toLowerCase();
    return REALIZATION_SORT_OPTIONS.some((item) => item.id === key) ? key : "high_to_low";
  }

  function nextRealizationSort(current) {
    return normalizeRealizationSort(current) === "high_to_low" ? "low_to_high" : "high_to_low";
  }

  function sortRealizationRows(rows, sortOrder) {
    const order = normalizeRealizationSort(sortOrder);
    const list = Array.isArray(rows) ? [...rows] : [];
    list.sort((a, b) => {
      const left = Number.isFinite(Number(a?.realizationPct)) ? Number(a.realizationPct) : -1;
      const right = Number.isFinite(Number(b?.realizationPct)) ? Number(b.realizationPct) : -1;
      if (order === "low_to_high") {
        return left - right || safeText(a?.name).localeCompare(safeText(b?.name));
      }
      return right - left || safeText(a?.name).localeCompare(safeText(b?.name));
    });
    return list;
  }

  function isInternalClientName(name) {
    const text = safeText(name).toLowerCase();
    return text === "internal" || text === "internal work";
  }

  function buildInternalScopeSets(dataState) {
    const clients = Array.isArray(dataState?.clients) ? dataState.clients : [];
    const projects = Array.isArray(dataState?.projects) ? dataState.projects : [];
    const internalClientIds = new Set();
    const internalProjectIds = new Set();

    clients.forEach((client) => {
      const id = safeText(client?.id);
      const name = safeText(client?.name || client?.client || client?.clientName);
      if (id && isInternalClientName(name)) {
        internalClientIds.add(id);
      }
    });

    projects.forEach((project) => {
      const id = safeText(project?.id);
      const clientId = safeText(project?.clientId || project?.client_id);
      const clientName = safeText(project?.client || project?.clientName);
      if (!id) return;
      if (internalClientIds.has(clientId) || isInternalClientName(clientName)) {
        internalProjectIds.add(id);
      }
    });

    return { internalClientIds, internalProjectIds };
  }

  function isInternalRecord(record, internalScope) {
    const projectId = safeText(record?.projectId || record?.project_id);
    const clientId = safeText(record?.clientId || record?.client_id);
    const clientName = safeText(record?.client || record?.clientName || record?.client_name);
    if (projectId && internalScope.internalProjectIds.has(projectId)) return true;
    if (clientId && internalScope.internalClientIds.has(clientId)) return true;
    return isInternalClientName(clientName);
  }

  function excludeInternalAnalyticsData(dataState) {
    const internalScope = buildInternalScopeSets(dataState);
    const clients = (Array.isArray(dataState?.clients) ? dataState.clients : []).filter((client) => {
      const id = safeText(client?.id);
      const name = safeText(client?.name || client?.client || client?.clientName);
      if (id && internalScope.internalClientIds.has(id)) return false;
      return !isInternalClientName(name);
    });
    const projects = (Array.isArray(dataState?.projects) ? dataState.projects : []).filter((project) => {
      const id = safeText(project?.id);
      const clientId = safeText(project?.clientId || project?.client_id);
      const clientName = safeText(project?.client || project?.clientName);
      if (id && internalScope.internalProjectIds.has(id)) return false;
      if (clientId && internalScope.internalClientIds.has(clientId)) return false;
      return !isInternalClientName(clientName);
    });
    const entries = (Array.isArray(dataState?.entries) ? dataState.entries : []).filter(
      (entry) => !isInternalRecord(entry, internalScope)
    );
    const expenses = (Array.isArray(dataState?.expenses) ? dataState.expenses : []).filter(
      (expense) => !isInternalRecord(expense, internalScope)
    );

    return {
      clients,
      projects,
      entries,
      expenses,
    };
  }

  function formatShortDate(isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || "")) return "";
    const [year, month, day] = isoDate.split("-");
    return `${month}/${day}/${year.slice(-2)}`;
  }

  function setRangeDisplayValue(input, fromIso, toIso) {
    if (!input) return;
    if (fromIso && toIso) {
      input.value = `${formatShortDate(fromIso)} – ${formatShortDate(toIso)}`;
      return;
    }
    if (fromIso) {
      input.value = `${formatShortDate(fromIso)} –`;
      return;
    }
    input.value = "Select date range";
  }

  function wireAnalyticsDateRangePicker(filterForm, openImmediately = false) {
    const rangeInput = filterForm?.elements?.dateRange;
    const fromInput = filterForm?.elements?.fromDate;
    const toInput = filterForm?.elements?.toDate;
    if (!rangeInput || !fromInput || !toInput) return;

    const fromIso = safeText(fromInput.value);
    const toIso = safeText(toInput.value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(fromIso)) {
      fromInput.dataset.dpCanonical = fromIso;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(toIso)) {
      toInput.dataset.dpCanonical = toIso;
    }

    rangeInput.dataset.dpFilter = "true";
    rangeInput.dataset.dpRange = "true";
    rangeInput._dpRangeFrom = fromInput;
    rangeInput._dpRangeTo = toInput;
    rangeInput._dpAnchor = rangeInput;

    setRangeDisplayValue(rangeInput, safeText(fromInput.value), safeText(toInput.value));

    const picker = window.datePicker;
    if (picker && typeof picker.register === "function" && rangeInput.dataset.dpBound !== "true") {
      picker.register(rangeInput);
      setRangeDisplayValue(rangeInput, safeText(fromInput.value), safeText(toInput.value));
    }
    if (openImmediately) {
      window.setTimeout(() => {
        if (rangeInput.isConnected) rangeInput.click();
      }, 0);
    }
  }

  function monthLabel(isoMonthDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoMonthDate || "")) return "";
    const [year, month] = isoMonthDate.split("-");
    return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString(undefined, {
      month: "short",
      year: "2-digit",
    });
  }

  function dateBoundsFromData(dataState) {
    let minDate = "";
    let maxDate = "";
    const inspect = (date) => {
      const d = safeText(date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      if (!minDate || d < minDate) minDate = d;
      if (!maxDate || d > maxDate) maxDate = d;
    };
    (dataState.entries || []).forEach((entry) => inspect(entry?.date));
    (dataState.expenses || []).forEach((expense) => inspect(expense?.expenseDate || expense?.expense_date || expense?.date));
    return {
      minDate,
      maxDate,
    };
  }

  function initialUiState(dataState) {
    const bounds = dateBoundsFromData(dataState);
    return {
      fromDate: bounds.minDate || "",
      toDate: bounds.maxDate || "",
      activeTab: ANALYTICS_SUB_TAB_PROFITABILITY,
      scope: "company",
      scopeId: "",
      clientId: "",
      projectId: "",
      trendMetric: "composition",
      profitabilityPeriod: "this_month",
      profitabilityOpenCustomPicker: false,
      utilizationPeriod: "this_month",
      utilizationFromDate: "",
      utilizationToDate: "",
      utilizationOpenCustomPicker: false,
      utilizationGroupBy: "member",
      utilizationOfficeId: "",
      utilizationDepartmentId: "",
      utilizationSelectedKey: "",
      utilizationOverviewView: "chart",
      utilizationDetailView: "chart",
      utilizationMemberSort: "high_to_low",
      utilizationMemberTitle: UTILIZATION_MEMBER_TITLE_ALL,
      realizationStatus: "open",
      realizationScope: "company",
      realizationScopeId: "",
      realizationClientId: "",
      realizationProjectId: "",
      realizationOfficeId: "",
      realizationDepartmentId: "",
      realizationGroupBy: "office",
      realizationCompanyGroupBy: "office",
      realizationAnalysisMode: "offices_company",
      realizationGroupByIsManual: false,
      realizationSort: "high_to_low",
      realizationSelectedKey: "",
      realizationOverviewView: "chart",
      realizationDetailView: "chart",
    };
  }

  function normalizeAnalyticsSubTab(value) {
    const key = safeText(value).toLowerCase();
    const found = ANALYTICS_SUB_TABS.find((tab) => tab.key === key);
    return found ? found.key : ANALYTICS_SUB_TAB_PROFITABILITY;
  }

  function renderAnalyticsSubTabHtml(activeTab) {
    return `
      <div class="analytics-subtabs" role="tablist" aria-label="Analytics sections">
        ${ANALYTICS_SUB_TABS.map(
          (tab) =>
            `<button class="analytics-subtab ${activeTab === tab.key ? "is-active" : ""}" type="button" role="tab" aria-selected="${
              activeTab === tab.key ? "true" : "false"
            }" data-analytics-subtab="${escapeHtml(tab.key)}">${escapeHtml(tab.label)}</button>`
        ).join("")}
      </div>
    `;
  }

  function bindAnalyticsSubTabEvents(body, uiState, options) {
    body.querySelectorAll("[data-analytics-subtab]").forEach((button) => {
      button.addEventListener("click", () => {
        const nextTab = normalizeAnalyticsSubTab(button.dataset.analyticsSubtab);
        if (nextTab === uiState.activeTab) return;
        uiState.activeTab = nextTab;
        renderAnalyticsPage(options);
      });
    });
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function renderOptions(items, selectedValue, placeholder) {
    const options = [];
    if (placeholder !== undefined) {
      options.push(`<option value="">${escapeHtml(placeholder)}</option>`);
    }
    (items || []).forEach((item) => {
      const value = safeText(item?.id ?? item?.value);
      const label = safeText(item?.name ?? item?.label);
      if (!value || !label) return;
      options.push(`<option value="${escapeHtml(value)}" ${value === selectedValue ? "selected" : ""}>${escapeHtml(label)}</option>`);
    });
    return options.join("");
  }

  function bindChartResize() {
    if (chartResizeBound) return;
    chartResizeBound = true;
    window.addEventListener("resize", () => {
      chartInstances.forEach((instance) => {
        if (instance && !instance.isDisposed()) {
          instance.resize();
        }
      });
    });
  }

  function analyticsChartColors() {
    const dark = document.body?.dataset?.theme === "dark";
    return dark
      ? { text: "#c4cfdd", strong: "#e7edf5", grid: "rgba(196, 207, 221, 0.20)", target: "#b7c4d4" }
      : { text: "#596274", strong: "#283142", grid: "rgba(128,128,128,0.25)", target: "#596274" };
  }

  function renderTrendChart(container, trend, focusMetric) {
    if (!container) return;
    const echarts = window.echarts;
    if (!echarts || typeof echarts.init !== "function") {
      container.innerHTML = '<div class="analytics-chart-empty">Chart library failed to load.</div>';
      return;
    }
    const points = trend || [];
    if (!points.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No trend data for the current filter range.</div>';
      return;
    }
    const nonZeroPoints = points.filter((item) => {
      const revenue = toNumber(item?.revenue);
      const cost = toNumber(item?.cost);
      const profit = toNumber(item?.profit);
      return Math.abs(revenue) > 0.0001 || Math.abs(cost) > 0.0001 || Math.abs(profit) > 0.0001;
    }).length;
    if (nonZeroPoints === 0) {
      container.innerHTML =
        '<div class="analytics-chart-empty">Not enough meaningful data points to plot a trend yet.</div>';
      return;
    }

    container.innerHTML = '<div class="analytics-trend-chart" data-analytics-trend-chart></div>';
    const chartEl = container.querySelector("[data-analytics-trend-chart]");
    if (!chartEl) return;

    const existing = chartInstanceByContainer.get(container);
    if (existing?.instance && !existing.instance.isDisposed()) {
      chartInstances.delete(existing.instance);
      existing.instance.dispose();
    }
    const chart = echarts.init(chartEl);
    chartInstanceByContainer.set(container, { instance: chart });
    chartInstances.add(chart);
    bindChartResize();

    const labels = points.map((item) => monthLabel(item?.month));
    const costValues = points.map((item) => toNumber(item?.cost));
    const profitValues = points.map((item) => toNumber(item?.profit));
    const revenueValues = costValues.map((cost, index) => cost + profitValues[index]);
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2f6fed";
    const areaCostColor = "rgba(64, 120, 192, 0.78)";
    const areaProfitColor = "rgba(74, 180, 132, 0.78)";
    const selectedView = normalizeProfitabilityChartView(focusMetric);
    const metricDefinitions = {
      revenue: { name: "Revenue", data: revenueValues, color: accent },
      cost: { name: "Cost", data: costValues, color: areaCostColor },
      profit: { name: "Profit", data: profitValues, color: areaProfitColor },
    };
    const singleMetric = metricDefinitions[selectedView] || null;
    const series = singleMetric
      ? [
          {
            name: singleMetric.name,
            data: singleMetric.data,
            type: "line",
            smooth: false,
            symbol: "circle",
            symbolSize: 7,
            lineStyle: { width: 3, color: singleMetric.color },
            itemStyle: { color: singleMetric.color },
            areaStyle: { color: singleMetric.color, opacity: 0.14 },
            emphasis: { focus: "series" },
          },
        ]
      : [
          {
            name: "Cost",
            data: costValues,
            type: "line",
            stack: "total",
            smooth: false,
            symbol: "none",
            lineStyle: { width: 1.6, color: areaCostColor },
            itemStyle: { color: areaCostColor },
            areaStyle: { color: "rgba(64, 120, 192, 0.30)" },
            emphasis: { focus: "series" },
          },
          {
            name: "Profit",
            data: profitValues,
            type: "line",
            stack: "total",
            smooth: false,
            symbol: "none",
            lineStyle: { width: 1.6, color: areaProfitColor },
            itemStyle: { color: areaProfitColor },
            areaStyle: { color: "rgba(74, 180, 132, 0.28)" },
            emphasis: { focus: "series" },
          },
          {
            name: "Revenue",
            data: revenueValues,
            type: "line",
            smooth: false,
            symbol: "circle",
            symbolSize: 7,
            lineStyle: { width: 3, color: accent },
            itemStyle: { color: accent },
            emphasis: { focus: "series" },
          },
        ];

    chart.setOption({
      animation: false,
      textStyle: { color: analyticsChartColors().text },
      grid: { left: 44, right: 18, top: singleMetric ? 18 : 46, bottom: 34 },
      legend: singleMetric
        ? { show: false }
        : {
            show: true,
            top: 0,
            data: ["Cost", "Profit", "Revenue"],
          },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          const rows = Array.isArray(params) ? params : [];
          const first = rows[0];
          const label = first?.axisValueLabel || "";
          const byName = (name) => rows.find((row) => row?.seriesName === name)?.value ?? 0;
          if (singleMetric) {
            return [label, `${singleMetric.name}: ${formatMoney(byName(singleMetric.name))}`].join("<br/>");
          }
          return [label, `Revenue: ${formatMoney(byName("Revenue"))}`, `Cost: ${formatMoney(byName("Cost"))}`, `Profit: ${formatMoney(byName("Profit"))}`].join("<br/>");
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        axisTick: { show: false },
        axisLabel: { color: analyticsChartColors().text },
      },
      yAxis: {
        type: "value",
        axisLabel: {
          color: analyticsChartColors().text,
          formatter: (value) => {
            const abs = Math.abs(value);
            if (abs >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
            if (abs >= 1000) return `${(value / 1000).toFixed(0)}k`;
            return String(Math.round(value));
          },
        },
        splitLine: { lineStyle: { color: analyticsChartColors().grid } },
      },
      series,
    });
  }

  function renderUtilizationOverviewChart(options) {
    const container = options?.container;
    const rows = Array.isArray(options?.rows) ? options.rows : [];
    const groupByLabel = safeText(options?.groupByLabel || "Group");
    const selectedKey = safeText(options?.selectedKey);
    const onSelect = typeof options?.onSelect === "function" ? options.onSelect : null;
    if (!container) return;
    const echarts = window.echarts;
    if (!echarts || typeof echarts.init !== "function") {
      container.innerHTML = '<div class="analytics-chart-empty">Chart library failed to load.</div>';
      return;
    }
    if (!rows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No utilization data for the selected filters.</div>';
      return;
    }
    const scrollHost = container.closest(".analytics-util-left-scroll");
    const availableHeight = Number(scrollHost?.clientHeight) || 380;
    const chartHeight = Math.max(availableHeight, rows.length * 42);
    container.innerHTML = `<div class="analytics-util-left-chart" data-analytics-util-left-chart style="height:${chartHeight}px;"></div>`;
    const resolvedChartEl = container.querySelector("[data-analytics-util-left-chart]");
    if (!resolvedChartEl) return;

    const existing = chartInstanceByContainer.get(container);
    if (existing?.instance && !existing.instance.isDisposed()) {
      chartInstances.delete(existing.instance);
      existing.instance.dispose();
    }
    const chart = echarts.init(resolvedChartEl);
    chartInstanceByContainer.set(container, { instance: chart });
    chartInstances.add(chart);
    bindChartResize();

    const labels = rows.map((item) => safeText(item?.name));
    const makeSeriesData = (key) =>
      rows.map((row) => {
        const isSelected = safeText(row?.key) === selectedKey;
        return {
          value: toNumber(row?.[key]),
          itemStyle: {
            opacity: isSelected ? 1 : 0.42,
            borderColor: isSelected ? "#193f94" : "transparent",
            borderWidth: isSelected ? 1.2 : 0,
          },
        };
      });
    const capacityByIndex = rows.map((item) =>
      toNumber(item?.clientHours) + toNumber(item?.internalHours) + toNumber(item?.ptoHours) + toNumber(item?.idleHours)
    );
    const utilizationLabelByIndex = rows.map((item) => formatPercent(item?.utilizationPct));

    chart.setOption({
      animation: false,
      textStyle: { color: analyticsChartColors().text },
      grid: { left: 118, right: 22, top: 26, bottom: 28, containLabel: false },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const rowsData = Array.isArray(params) ? params : [];
          const first = rowsData[0];
          const label = first?.axisValueLabel || "";
          const dataIndex = Number(first?.dataIndex);
          const sample = Number.isInteger(dataIndex) ? rows[dataIndex] : null;
          const get = (name) => toNumber(rowsData.find((row) => row?.seriesName === name)?.value?.value ?? rowsData.find((row) => row?.seriesName === name)?.value);
          const c = get("Client");
          const i = get("Internal");
          const p = get("PTO");
          const d = get("Idle");
          const cap = sample ? toNumber(sample.capacityHours) : c + i + p + d;
          const util = sample ? sample.utilizationPct : cap > 0 ? (c / cap) * 100 : null;
          return [
            `${escapeHtml(groupByLabel)}: ${escapeHtml(label)}`,
            `Utilization: ${formatPercent(util)}`,
            `Client: ${formatHours(c)}`,
            `Internal: ${formatHours(i)}`,
            `PTO: ${formatHours(p)}`,
            `Idle: ${formatHours(d)}`,
            `Capacity: ${formatHours(cap)}`,
          ].join("<br/>");
        },
      },
      xAxis: {
        type: "value",
        max: (value) => {
          const maxValue = toNumber(value?.max);
          if (maxValue <= 0) return 1;
          return maxValue * 1.08;
        },
        axisLabel: {
          color: analyticsChartColors().text,
          formatter: (value) => `${Math.round(value)}`,
          margin: 10,
          hideOverlap: true,
        },
        splitLine: { lineStyle: { color: analyticsChartColors().grid } },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: labels,
        axisTick: { show: false },
        axisLabel: {
          color: analyticsChartColors().text,
          width: 168,
          lineHeight: 18,
          formatter: (value, index) => {
            const row = rows[index];
            const prefix = safeText(row?.key) === selectedKey ? "● " : "";
            return `${prefix}${wrapTwoLineLabel(value, 18)}`;
          },
        },
      },
      series: [
        { name: "Client", type: "bar", stack: "hours", data: makeSeriesData("clientHours"), itemStyle: { color: "#2f9988" } },
        { name: "Internal", type: "bar", stack: "hours", data: makeSeriesData("internalHours"), itemStyle: { color: "#2f6fed" } },
        { name: "PTO", type: "bar", stack: "hours", data: makeSeriesData("ptoHours"), itemStyle: { color: "#9a78d1" } },
        { name: "Idle", type: "bar", stack: "hours", data: makeSeriesData("idleHours"), itemStyle: { color: "#b8bdc7" } },
        {
          name: "__utilization_label__",
          type: "bar",
          data: capacityByIndex,
          barGap: "-100%",
          silent: true,
          tooltip: { show: false },
          itemStyle: { color: "rgba(0,0,0,0)" },
          label: {
            show: true,
            position: "right",
            distance: 6,
            color: analyticsChartColors().strong,
            fontSize: 12,
            fontWeight: 700,
            formatter: (params) => safeText(utilizationLabelByIndex[Number(params?.dataIndex)]),
            hideOverlap: true,
          },
          z: 20,
          zlevel: 0,
          emphasis: { disabled: true },
          select: { disabled: true },
          blur: { itemStyle: { opacity: 0 } },
        },
      ],
    });

    // Keep left chart labels visible in dense lists by preferring display over animation interpolation.
    chart.setOption({
      animation: false,
      textStyle: { color: analyticsChartColors().text },
      series: [
        {},
        {},
        {},
        {},
        {
          labelLayout: { hideOverlap: true },
        },
      ],
    });

    chart.off("click");
    chart.on("click", (params) => {
      const dataIndex = Number(params?.dataIndex);
      if (!Number.isInteger(dataIndex)) return;
      const row = rows[dataIndex];
      const key = safeText(row?.key);
      if (!key || key === selectedKey || !onSelect) return;
      onSelect(key);
    });
  }

  function renderUtilizationDetailChart(options) {
    const container = options?.container;
    const seriesRows = Array.isArray(options?.seriesRows) ? options.seriesRows : [];
    if (!container) return;
    const echarts = window.echarts;
    if (!echarts || typeof echarts.init !== "function") {
      container.innerHTML = '<div class="analytics-chart-empty">Chart library failed to load.</div>';
      return;
    }
    if (!seriesRows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No time-bucket utilization data for the selected item.</div>';
      return;
    }

    container.innerHTML = '<div class="analytics-util-right-chart" data-analytics-util-right-chart></div>';
    const chartEl = container.querySelector("[data-analytics-util-right-chart]");
    if (!chartEl) return;
    const existing = chartInstanceByContainer.get(container);
    if (existing?.instance && !existing.instance.isDisposed()) {
      chartInstances.delete(existing.instance);
      existing.instance.dispose();
    }
    const chart = echarts.init(chartEl);
    chartInstanceByContainer.set(container, { instance: chart });
    chartInstances.add(chart);
    bindChartResize();

    const labels = seriesRows.map((item) => safeText(item?.label));
    const client = seriesRows.map((item) => toNumber(item?.clientHours));
    const internal = seriesRows.map((item) => toNumber(item?.internalHours));
    const pto = seriesRows.map((item) => toNumber(item?.ptoHours));
    const idle = seriesRows.map((item) => toNumber(item?.idleHours));
    const totals = seriesRows.map((item) =>
      toNumber(item?.clientHours) + toNumber(item?.internalHours) + toNumber(item?.ptoHours) + toNumber(item?.idleHours)
    );
    const utilizationLabelByIndex = seriesRows.map((item) => formatPercent(item?.utilizationPct));

    chart.setOption({
      animation: false,
      grid: { left: 46, right: 20, top: 34, bottom: 56 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const rowsData = Array.isArray(params) ? params : [];
          const first = rowsData[0];
          const index = Number(first?.dataIndex);
          const point = Number.isInteger(index) ? seriesRows[index] : null;
          const get = (name) => toNumber(rowsData.find((row) => row?.seriesName === name)?.value);
          const c = get("Client");
          const i = get("Internal");
          const p = get("PTO");
          const d = get("Idle");
          return [
            safeText(first?.axisValueLabel),
            `Utilization: ${formatPercent(point?.utilizationPct)}`,
            `Client: ${formatHours(c)}`,
            `Internal: ${formatHours(i)}`,
            `PTO: ${formatHours(p)}`,
            `Idle: ${formatHours(d)}`,
          ].join("<br/>");
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        axisTick: { show: false },
        axisLabel: { color: analyticsChartColors().text },
      },
      yAxis: {
        type: "value",
        max: (value) => {
          const maxValue = toNumber(value?.max);
          if (maxValue <= 0) return 1;
          return maxValue * 1.12;
        },
        axisLabel: { color: analyticsChartColors().text, formatter: (value) => `${Math.round(value)}` },
        splitLine: { lineStyle: { color: analyticsChartColors().grid } },
      },
      series: [
        { name: "Client", type: "bar", stack: "hours", data: client, itemStyle: { color: "#2f9988" } },
        { name: "Internal", type: "bar", stack: "hours", data: internal, itemStyle: { color: "#2f6fed" } },
        { name: "PTO", type: "bar", stack: "hours", data: pto, itemStyle: { color: "#9a78d1" } },
        { name: "Idle", type: "bar", stack: "hours", data: idle, itemStyle: { color: "#b8bdc7" } },
        {
          name: "__utilization_label__",
          type: "bar",
          data: totals,
          barGap: "-100%",
          silent: true,
          tooltip: { show: false },
          itemStyle: { color: "rgba(0,0,0,0)" },
          label: {
            show: true,
            position: "top",
            distance: 4,
            color: analyticsChartColors().strong,
            fontSize: 11,
            fontWeight: 700,
            formatter: (params) => safeText(utilizationLabelByIndex[Number(params?.dataIndex)]),
            hideOverlap: true,
          },
          z: 10,
          emphasis: { disabled: true },
          select: { disabled: true },
        },
      ],
    });
  }

  function renderUtilizationDetailTable(container, seriesRows) {
    if (!container) return;
    const rows = Array.isArray(seriesRows) ? seriesRows : [];
    if (!rows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No time-bucket utilization data for the selected item.</div>';
      return;
    }
    const body = rows
      .map((row) => {
        const client = toNumber(row?.clientHours);
        const internal = toNumber(row?.internalHours);
        const pto = toNumber(row?.ptoHours);
        const idle = toNumber(row?.idleHours);
        const capacity = toNumber(row?.capacityHours) || client + internal + pto + idle;
        return `<tr>
          <td>${escapeHtml(safeText(row?.label) || "—")}</td>
          <td class="analytics-table-primary">${escapeHtml(formatPercent(row?.utilizationPct))}</td>
          <td>${escapeHtml(formatHours(client))}</td>
          <td>${escapeHtml(formatHours(internal))}</td>
          <td>${escapeHtml(formatHours(pto))}</td>
          <td>${escapeHtml(formatHours(idle))}</td>
          <td>${escapeHtml(formatHours(capacity))}</td>
        </tr>`;
      })
      .join("");
    const totals = rows.reduce(
      (sum, row) => {
        const client = toNumber(row?.clientHours);
        const internal = toNumber(row?.internalHours);
        const pto = toNumber(row?.ptoHours);
        const idle = toNumber(row?.idleHours);
        const capacity = toNumber(row?.capacityHours) || client + internal + pto + idle;
        sum.client += client;
        sum.internal += internal;
        sum.pto += pto;
        sum.idle += idle;
        sum.capacity += capacity;
        return sum;
      },
      { client: 0, internal: 0, pto: 0, idle: 0, capacity: 0 }
    );
    const totalUtilization = totals.capacity > 0 ? (totals.client / totals.capacity) * 100 : null;
    container.innerHTML = `<div class="analytics-table-wrap">
      <table class="analytics-data-table">
        <thead><tr>
          <th>Period</th><th>Utilization</th><th>Client</th><th>Internal</th><th>PTO</th><th>Idle</th><th>Capacity</th>
        </tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr>
          <td>Total</td>
          <td class="analytics-table-primary">${escapeHtml(formatPercent(totalUtilization))}</td>
          <td>${escapeHtml(formatHours(totals.client))}</td>
          <td>${escapeHtml(formatHours(totals.internal))}</td>
          <td>${escapeHtml(formatHours(totals.pto))}</td>
          <td>${escapeHtml(formatHours(totals.idle))}</td>
          <td>${escapeHtml(formatHours(totals.capacity))}</td>
        </tr></tfoot>
      </table>
    </div>`;
  }

  function renderUtilizationOverviewTable(options) {
    const container = options?.container;
    const rows = Array.isArray(options?.rows) ? options.rows : [];
    const groupByLabel = safeText(options?.groupByLabel) || "Group";
    const selectedKey = safeText(options?.selectedKey);
    const onSelect = typeof options?.onSelect === "function" ? options.onSelect : null;
    if (!container) return;
    if (!rows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No utilization data for the selected filters.</div>';
      return;
    }
    const totals = rows.reduce(
      (sum, row) => {
        sum.client += toNumber(row?.clientHours);
        sum.internal += toNumber(row?.internalHours);
        sum.pto += toNumber(row?.ptoHours);
        sum.idle += toNumber(row?.idleHours);
        sum.capacity += toNumber(row?.capacityHours);
        return sum;
      },
      { client: 0, internal: 0, pto: 0, idle: 0, capacity: 0 }
    );
    const totalUtilization = totals.capacity > 0 ? (totals.client / totals.capacity) * 100 : null;
    const body = rows
      .map((row) => {
        const key = safeText(row?.key);
        return `<tr data-analytics-overview-row="${escapeHtml(key)}" class="${key === selectedKey ? "is-selected" : ""}">
          <td>${escapeHtml(safeText(row?.name) || "—")}</td>
          <td class="analytics-table-primary">${escapeHtml(formatPercent(row?.utilizationPct))}</td>
          <td>${escapeHtml(formatHours(row?.clientHours))}</td>
          <td>${escapeHtml(formatHours(row?.internalHours))}</td>
          <td>${escapeHtml(formatHours(row?.ptoHours))}</td>
          <td>${escapeHtml(formatHours(row?.idleHours))}</td>
          <td>${escapeHtml(formatHours(row?.capacityHours))}</td>
        </tr>`;
      })
      .join("");
    container.innerHTML = `<div class="analytics-table-wrap">
      <table class="analytics-data-table">
        <thead><tr>
          <th>${escapeHtml(groupByLabel)}</th><th>Utilization</th><th>Client</th><th>Internal</th><th>PTO</th><th>Idle</th><th>Capacity</th>
        </tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr>
          <td>Total</td><td class="analytics-table-primary">${escapeHtml(formatPercent(totalUtilization))}</td>
          <td>${escapeHtml(formatHours(totals.client))}</td><td>${escapeHtml(formatHours(totals.internal))}</td>
          <td>${escapeHtml(formatHours(totals.pto))}</td><td>${escapeHtml(formatHours(totals.idle))}</td>
          <td>${escapeHtml(formatHours(totals.capacity))}</td>
        </tr></tfoot>
      </table>
    </div>`;
    container.querySelectorAll("[data-analytics-overview-row]").forEach((row) => {
      row.addEventListener("click", () => {
        const key = safeText(row.dataset.analyticsOverviewRow);
        if (key && key !== selectedKey && onSelect) onSelect(key);
      });
    });
  }

  function renderRealizationPrimaryChart(options) {
    const container = options?.container;
    const rows = Array.isArray(options?.rows) ? options.rows : [];
    const groupByLabel = safeText(options?.groupByLabel || "Group");
    const selectedKey = safeText(options?.selectedKey);
    const onSelect = typeof options?.onSelect === "function" ? options.onSelect : null;
    const revenueLabel = safeText(options?.revenueLabel || "Revenue");
    const targetRealizationPct = Number.isFinite(options?.targetRealizationPct)
      ? Number(options.targetRealizationPct)
      : null;
    if (!container) return;
    const echarts = window.echarts;
    if (!echarts || typeof echarts.init !== "function") {
      container.innerHTML = '<div class="analytics-chart-empty">Chart library failed to load.</div>';
      return;
    }
    if (!rows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No realization data for the selected filters.</div>';
      return;
    }
    container.innerHTML = '<div class="analytics-realization-chart" data-analytics-realization-chart></div>';
    const chartEl = container.querySelector("[data-analytics-realization-chart]");
    if (!chartEl) return;
    const existing = chartInstanceByContainer.get(container);
    if (existing?.instance && !existing.instance.isDisposed()) {
      chartInstances.delete(existing.instance);
      existing.instance.dispose();
    }
    const chart = echarts.init(chartEl);
    chartInstanceByContainer.set(container, { instance: chart });
    chartInstances.add(chart);
    bindChartResize();

    const labels = rows.map((row) => safeText(row?.name));
    const values = rows.map((row) => {
      const isSelected = safeText(row?.key) === selectedKey;
      return {
        value: Number.isFinite(Number(row?.realizationPct)) ? Number(row.realizationPct) : 0,
        itemStyle: {
          opacity: isSelected ? 1 : 0.72,
          borderColor: isSelected ? "#193f94" : "transparent",
          borderWidth: isSelected ? 1.2 : 0,
        },
      };
    });
    const maxValue = Math.max(
      100,
      Number.isFinite(targetRealizationPct) ? targetRealizationPct : 0,
      ...rows.map((row) => Number.isFinite(Number(row?.realizationPct)) ? Number(row.realizationPct) : 0)
    );

    chart.setOption({
      animation: false,
      textStyle: { color: analyticsChartColors().text },
      grid: { left: 180, right: 24, top: 22, bottom: 28 },
      tooltip: {
        trigger: "item",
        formatter: (param) => {
          const row = rows[Number(param?.dataIndex)] || null;
          return [
            `${escapeHtml(groupByLabel)}: ${escapeHtml(safeText(row?.name))}`,
            `Realization: ${formatPercent(row?.realizationPct)}`,
            `Target: ${formatPercent(row?.targetRealizationPct)}`,
            `Variance: ${formatPercentagePoints(percentagePointVariance(row?.realizationPct, row?.targetRealizationPct))}`,
            `${escapeHtml(revenueLabel)}: ${formatMoney(row?.actualRevenue)}`,
            `Standard: ${formatMoney(row?.standardRevenue)}`,
          ].join("<br/>");
        },
      },
      xAxis: {
        type: "value",
        max: maxValue * 1.12,
        axisLabel: { color: analyticsChartColors().text, formatter: (value) => `${Math.round(value)}%` },
        splitLine: { lineStyle: { color: analyticsChartColors().grid } },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: labels,
        axisTick: { show: false },
        axisLabel: {
          color: analyticsChartColors().text,
          width: 160,
          lineHeight: 17,
          formatter: (value) => wrapTwoLineLabel(value, 24),
        },
      },
      series: [
        {
          type: "bar",
          data: values,
          barWidth: 18,
          itemStyle: { color: "#2f6fed" },
          label: {
            show: true,
            position: "right",
            distance: 6,
            color: analyticsChartColors().strong,
            fontSize: 12,
            fontWeight: 700,
            formatter: (params) => formatPercent(rows[Number(params?.dataIndex)]?.realizationPct),
          },
          markLine: Number.isFinite(targetRealizationPct) ? {
            silent: true,
            symbol: "none",
            lineStyle: { color: analyticsChartColors().target, width: 1.5, type: "dashed" },
            label: {
              show: true,
              position: "insideEndTop",
              distance: 6,
              formatter: `${targetRealizationPct.toFixed(1)}% target`,
              color: analyticsChartColors().target,
            },
            data: [{ xAxis: targetRealizationPct }],
          } : undefined,
        },
      ],
    });

    chart.off("click");
    chart.on("click", (params) => {
      const dataIndex = Number(params?.dataIndex);
      if (!Number.isInteger(dataIndex)) return;
      const row = rows[dataIndex];
      const key = safeText(row?.key);
      if (!key || key === selectedKey || !onSelect) return;
      onSelect(key);
    });
  }

  function renderRealizationTrendChart(options) {
    const container = options?.container;
    const seriesRows = Array.isArray(options?.seriesRows) ? options.seriesRows : [];
    const revenueLabel = safeText(options?.revenueLabel || "Modeled Revenue");
    const targetRealizationPct = Number.isFinite(options?.targetRealizationPct)
      ? Number(options.targetRealizationPct)
      : null;
    if (!container) return;
    const echarts = window.echarts;
    if (!echarts || typeof echarts.init !== "function") {
      container.innerHTML = '<div class="analytics-chart-empty">Chart library failed to load.</div>';
      return;
    }
    if (!seriesRows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No monthly realization trend for the selected item.</div>';
      return;
    }
    container.innerHTML = '<div class="analytics-realization-trend" data-analytics-realization-trend></div>';
    const chartEl = container.querySelector("[data-analytics-realization-trend]");
    if (!chartEl) return;
    const existing = chartInstanceByContainer.get(container);
    if (existing?.instance && !existing.instance.isDisposed()) {
      chartInstances.delete(existing.instance);
      existing.instance.dispose();
    }
    const chart = echarts.init(chartEl);
    chartInstanceByContainer.set(container, { instance: chart });
    chartInstances.add(chart);
    bindChartResize();

    const labels = seriesRows.map((row) => {
      const month = safeText(row?.month);
      if (!month) return "";
      const [year, mm] = month.split("-");
      const date = new Date(Number(year), Number(mm) - 1, 1);
      return date.toLocaleDateString(undefined, { month: "short", year: "numeric" });
    });
    const realizationValues = seriesRows.map((row) => Number.isFinite(Number(row?.realizationPct)) ? Number(row.realizationPct) : null);
    const maxValue = Math.max(100, Number.isFinite(targetRealizationPct) ? targetRealizationPct : 0, ...realizationValues.filter(Number.isFinite));

    chart.setOption({
      animation: false,
      textStyle: { color: analyticsChartColors().text },
      legend: {
        top: 4,
        data: ["Realization", "Target"],
        textStyle: { color: analyticsChartColors().text, fontSize: 11 },
      },
      grid: { left: 58, right: 20, top: 44, bottom: 52 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line" },
        formatter: (params) => {
          const first = Array.isArray(params) ? params[0] : params;
          const idx = Number(first?.dataIndex);
          const row = Number.isInteger(idx) ? seriesRows[idx] : null;
          return [
            safeText(first?.axisValueLabel),
            `Cumulative realization: ${formatPercent(row?.realizationPct)}`,
            `Target: ${formatPercent(row?.targetRealizationPct ?? targetRealizationPct)}`,
            `Variance: ${formatPercentagePoints(percentagePointVariance(row?.realizationPct, row?.targetRealizationPct ?? targetRealizationPct))}`,
            `${escapeHtml(revenueLabel)}: ${formatMoney(row?.actualRevenue)}`,
            `Standard value: ${formatMoney(row?.standardRevenue)}`,
          ].join("<br/>");
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        axisTick: { show: false },
        axisLabel: { color: analyticsChartColors().text },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: Math.ceil(maxValue * 1.1),
        axisLabel: { color: analyticsChartColors().text, formatter: (value) => `${Math.round(value)}%` },
        splitLine: { lineStyle: { color: analyticsChartColors().grid } },
      },
      series: [
        {
          name: "Realization",
          type: "line",
          data: realizationValues,
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { width: 3, color: "#2f6fed" },
          itemStyle: { color: "#2f6fed" },
          areaStyle: { color: "rgba(47,111,237,.08)" },
        },
        ...(Number.isFinite(targetRealizationPct) ? [{
          name: "Target",
          type: "line",
          data: seriesRows.map(() => targetRealizationPct),
          symbol: "none",
          lineStyle: { width: 2, color: analyticsChartColors().target, type: "dashed" },
        }] : []),
      ],
    });
  }

  function renderRealizationOverviewTable(options) {
    const container = options?.container;
    const rows = Array.isArray(options?.rows) ? options.rows : [];
    const groupByLabel = safeText(options?.groupByLabel || "Group");
    const selectedKey = safeText(options?.selectedKey);
    const onSelect = typeof options?.onSelect === "function" ? options.onSelect : null;
    if (!container) return;
    if (!rows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No realization data for the selected filters.</div>';
      return;
    }
    const body = rows.map((row) => {
      const variancePp = percentagePointVariance(row?.realizationPct, row?.targetRealizationPct);
      return `<tr data-analytics-realization-row="${escapeHtml(safeText(row?.key))}" class="${safeText(row?.key) === selectedKey ? "is-selected" : ""}">
        <td>${escapeHtml(safeText(row?.name) || "—")}</td>
        <td class="analytics-table-primary">${escapeHtml(formatPercent(row?.realizationPct))}</td>
        <td>${escapeHtml(formatPercent(row?.targetRealizationPct))}</td>
        <td>${escapeHtml(formatPercentagePoints(variancePp))}</td>
        <td>${escapeHtml(formatMoney(row?.actualRevenue))}</td>
        <td>${escapeHtml(formatMoney(row?.standardRevenue))}</td>
        <td>${escapeHtml(formatMoney(toNumber(row?.actualRevenue) - toNumber(row?.standardRevenue)))}</td>
      </tr>`;
    }).join("");
    const totals = rows.reduce((sum, row) => {
      const standard = toNumber(row?.standardRevenue);
      sum.actual += toNumber(row?.actualRevenue);
      sum.standard += standard;
      if (Number.isFinite(row?.targetRealizationPct) && standard > 0) {
        sum.targetWeighted += Number(row.targetRealizationPct) * standard;
        sum.targetWeight += standard;
      }
      return sum;
    }, { actual: 0, standard: 0, targetWeighted: 0, targetWeight: 0 });
    const totalRealization = totals.standard > 0 ? (totals.actual / totals.standard) * 100 : null;
    const totalTarget = totals.targetWeight > 0 ? totals.targetWeighted / totals.targetWeight : null;
    container.innerHTML = `<div class="analytics-table-wrap"><table class="analytics-data-table">
      <thead><tr><th>${escapeHtml(groupByLabel)}</th><th>Realization</th><th>Target</th><th>Variance</th><th>Revenue</th><th>Standard Value</th><th>$ Variance</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td>Total</td><td class="analytics-table-primary">${escapeHtml(formatPercent(totalRealization))}</td>
        <td>${escapeHtml(formatPercent(totalTarget))}</td><td>${escapeHtml(formatPercentagePoints(percentagePointVariance(totalRealization, totalTarget)))}</td>
        <td>${escapeHtml(formatMoney(totals.actual))}</td><td>${escapeHtml(formatMoney(totals.standard))}</td><td>${escapeHtml(formatMoney(totals.actual - totals.standard))}</td></tr></tfoot>
    </table></div>`;
    container.querySelectorAll("[data-analytics-realization-row]").forEach((row) => {
      row.addEventListener("click", () => {
        const key = safeText(row.dataset.analyticsRealizationRow);
        if (key && key !== selectedKey && onSelect) onSelect(key);
      });
    });
  }

  function renderRealizationDetailTable(container, seriesRows) {
    const rows = Array.isArray(seriesRows) ? seriesRows : [];
    if (!container) return;
    if (!rows.length) {
      container.innerHTML = '<div class="analytics-chart-empty">No monthly realization trend for the selected item.</div>';
      return;
    }
    const body = rows.map((row) => {
      const month = safeText(row?.month);
      const date = month ? new Date(`${month}T00:00:00`) : null;
      const label = date && Number.isFinite(date.getTime())
        ? date.toLocaleDateString(undefined, { month: "short", year: "numeric" })
        : month;
      return `<tr><td>${escapeHtml(label)}</td>
        <td class="analytics-table-primary">${escapeHtml(formatPercent(row?.realizationPct))}</td>
        <td>${escapeHtml(formatPercent(row?.targetRealizationPct))}</td>
        <td>${escapeHtml(formatPercentagePoints(percentagePointVariance(row?.realizationPct, row?.targetRealizationPct)))}</td>
        <td>${escapeHtml(formatMoney(row?.actualRevenue))}</td>
        <td>${escapeHtml(formatMoney(row?.standardRevenue))}</td>
      </tr>`;
    }).join("");
    container.innerHTML = `<div class="analytics-table-wrap"><table class="analytics-data-table">
      <thead><tr><th>Period</th><th>Realization</th><th>Target</th><th>Variance</th><th>Revenue</th><th>Standard Value</th></tr></thead>
      <tbody>${body}</tbody>
    </table></div>`;
  }

  function renderRealizationFinancialImpact(options) {
    const container = options?.container;
    if (!container) return;
    const targetPct = Number.isFinite(options?.targetPct) ? Number(options.targetPct) : null;
    const targetRevenue = targetPct === null
      ? null
      : toNumber(options?.standardRevenue) * (targetPct / 100);
    const variance = targetRevenue === null
      ? null
      : toNumber(options?.actualRevenue) - targetRevenue;
    container.innerHTML = `<div style="display:grid;gap:18px;padding:42px 18px 18px;">
      <div style="text-align:center;padding:28px 12px;">
        <div class="analytics-kpi-label">Dollar Variance to Target</div>
        <div class="analytics-kpi-value" style="font-size:2rem;">${escapeHtml(variance === null ? "—" : formatMoney(variance))}</div>
        <div class="analytics-footnote" style="margin-top:8px;">Revenue compared with target value for the current view</div>
      </div>
      <div class="analytics-kpis" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <article class="analytics-kpi"><div class="analytics-kpi-label">Revenue</div><div class="analytics-kpi-value">${escapeHtml(formatMoney(options?.actualRevenue))}</div></article>
        <article class="analytics-kpi"><div class="analytics-kpi-label">Target Revenue</div><div class="analytics-kpi-value">${escapeHtml(targetRevenue === null ? "—" : formatMoney(targetRevenue))}</div></article>
      </div>
    </div>`;
  }

  function renderAnalyticsPage(options) {
    ensureStyles();

    const container = options?.container;
    const appState = options?.state || {};
    const engine = window.analyticsEngine;

    if (!container || !engine || typeof engine.computeAnalytics !== "function") {
      return;
    }

    const profitabilityData = excludeInternalAnalyticsData({
      ...appState,
      projects: Array.isArray(appState?.analyticsProjects) ? appState.analyticsProjects.filter(isAnalyticsProject) : [],
      clients: Array.isArray(appState?.analyticsClients) ? appState.analyticsClients : [],
    });
    const utilizationData = {
      entries: Array.isArray(appState?.utilizationEntries) && appState.utilizationEntries.length
        ? appState.utilizationEntries
        : (Array.isArray(appState?.entries) ? appState.entries : []),
      users: Array.isArray(appState?.users) || Array.isArray(appState?.inactiveUsers)
        ? (
          Array.isArray(appState?.utilizationUsers) && appState.utilizationUsers.length
            ? appState.utilizationUsers
            : Array.from(
            new Map(
              [...(Array.isArray(appState?.users) ? appState.users : []), ...(Array.isArray(appState?.inactiveUsers) ? appState.inactiveUsers : [])]
                .filter(Boolean)
                .map((user) => [safeText(user?.id || user?.userId || user?.user_id) || safeText(user?.username || user?.displayName), user])
                .filter((pair) => safeText(pair[0]))
            ).values()
          )
        )
        : [],
      projects: Array.isArray(appState?.analyticsProjects) ? appState.analyticsProjects : [],
      clients: Array.isArray(appState?.analyticsClients) ? appState.analyticsClients : [],
    };
    const body = container.querySelector(".analytics-body") || container;
    let uiState = stateByContainer.get(container);
    if (!uiState) {
      uiState = restoreAnalyticsUiState(
        initialUiState({
          entries: profitabilityData.entries,
          expenses: profitabilityData.expenses,
        }),
        appState.currentUser
      );
      stateByContainer.set(container, uiState);
    }
    uiState.activeTab = normalizeAnalyticsSubTab(uiState.activeTab);
    persistAnalyticsUiState(uiState, appState.currentUser);
    const subTabsHtml = renderAnalyticsSubTabHtml(uiState.activeTab);

    if (uiState.activeTab === ANALYTICS_SUB_TAB_REALIZATION) {
      uiState.realizationStatus = normalizeRealizationStatus(uiState.realizationStatus);
      uiState.realizationSort = normalizeRealizationSort(uiState.realizationSort);
      const scopeOptions = engine.listScopeOptions({
        offices: appState.officeLocations,
        departments: appState.departments,
      });
      const analyticsAuthority = appState.analyticsAuthority || {};
      const hasCompanyAnalytics = analyticsAuthority.all === true;
      const authorizedOfficeIds = new Set((analyticsAuthority.officeIds || []).map(safeText).filter(Boolean));
      const authorizedDepartmentPairs = (analyticsAuthority.officeDepartments || [])
        .map((item) => ({ officeId: safeText(item?.officeId), departmentId: safeText(item?.departmentId) }))
        .filter((item) => item.officeId && item.departmentId);
      const authorizedOfficeOptions = hasCompanyAnalytics
        ? scopeOptions.offices
        : scopeOptions.offices.filter((item) => authorizedOfficeIds.has(safeText(item?.id)));
      if (!uiState.realizationOfficeId && uiState.realizationScope === "office") {
        uiState.realizationOfficeId = safeText(uiState.realizationScopeId);
      }
      if (!uiState.realizationDepartmentId && uiState.realizationScope === "department") {
        uiState.realizationDepartmentId = safeText(uiState.realizationScopeId);
      }
      uiState.realizationScope = "company";
      uiState.realizationScopeId = "";
      if (uiState.realizationOfficeId && !scopeOptions.offices.some((item) => safeText(item?.id) === safeText(uiState.realizationOfficeId))) {
        uiState.realizationOfficeId = "";
        uiState.realizationDepartmentId = "";
        uiState.realizationClientId = "";
        uiState.realizationProjectId = "";
      }
      if (uiState.realizationDepartmentId && !scopeOptions.departments.some((item) => safeText(item?.id) === safeText(uiState.realizationDepartmentId))) {
        uiState.realizationDepartmentId = "";
        uiState.realizationClientId = "";
        uiState.realizationProjectId = "";
      }
      if (!hasCompanyAnalytics && authorizedOfficeOptions.length) {
        if (!["departments_within_office", "view_client", "view_project"].includes(uiState.realizationAnalysisMode)) {
          uiState.realizationAnalysisMode = "departments_within_office";
        }
        if (!authorizedOfficeIds.has(safeText(uiState.realizationOfficeId))) {
          uiState.realizationOfficeId = safeText(authorizedOfficeOptions[0]?.id);
        }
      } else if (!hasCompanyAnalytics && authorizedDepartmentPairs.length) {
        if (![REALIZATION_RESTRICTED_ANALYSIS.department.id, "view_client", "view_project"].includes(uiState.realizationAnalysisMode)) {
          uiState.realizationAnalysisMode = REALIZATION_RESTRICTED_ANALYSIS.department.id;
        }
        const currentPair = authorizedDepartmentPairs.find((item) =>
          item.officeId === safeText(uiState.realizationOfficeId) && item.departmentId === safeText(uiState.realizationDepartmentId)
        ) || authorizedDepartmentPairs[0];
        uiState.realizationOfficeId = currentPair.officeId;
        uiState.realizationDepartmentId = currentPair.departmentId;
      } else if (!hasCompanyAnalytics) {
        if (![REALIZATION_RESTRICTED_ANALYSIS.projects.id, "view_project"].includes(uiState.realizationAnalysisMode)) {
          uiState.realizationAnalysisMode = REALIZATION_RESTRICTED_ANALYSIS.projects.id;
        }
        uiState.realizationOfficeId = "";
        uiState.realizationDepartmentId = "";
      } else if (!REALIZATION_ANALYSIS_OPTIONS.some((item) => item.id === uiState.realizationAnalysisMode)) {
        uiState.realizationAnalysisMode = uiState.realizationCompanyGroupBy === "department"
          ? "departments_company"
          : "offices_company";
      }
      if (uiState.realizationAnalysisMode === "offices_company") {
        uiState.realizationOfficeId = "";
        uiState.realizationDepartmentId = "";
        uiState.realizationClientId = "";
        uiState.realizationProjectId = "";
      } else if (uiState.realizationAnalysisMode === "departments_company") {
        uiState.realizationOfficeId = "";
        uiState.realizationDepartmentId = "";
        uiState.realizationClientId = "";
        uiState.realizationProjectId = "";
      } else if (uiState.realizationAnalysisMode === "department_across_offices" && !uiState.realizationDepartmentId) {
        uiState.realizationDepartmentId = safeText(scopeOptions.departments[0]?.id);
      } else if (uiState.realizationAnalysisMode === "departments_within_office" && !uiState.realizationOfficeId) {
        uiState.realizationOfficeId = safeText(scopeOptions.offices[0]?.id);
      }
      const periodRange = {
        fromDate: "1900-01-01",
        toDate: toIsoDate(new Date()),
      };
      const clientProjectOptions = engine.listClientProjectOptions({
        clients: profitabilityData.clients,
        projects: profitabilityData.projects,
        entries: typeof options?.loadAnalyticsReport === "function" ? undefined : profitabilityData.entries,
        expenses: typeof options?.loadAnalyticsReport === "function" ? undefined : profitabilityData.expenses,
        users: appState.users,
        offices: appState.officeLocations,
        departments: appState.departments,
        filters: {
          fromDate: periodRange.fromDate,
          toDate: periodRange.toDate,
          scope: uiState.realizationDepartmentId ? "department" : uiState.realizationOfficeId ? "office" : "company",
          scopeId: uiState.realizationDepartmentId || uiState.realizationOfficeId,
          officeId: uiState.realizationOfficeId,
          departmentId: uiState.realizationDepartmentId,
        },
        levelLabels: appState.levelLabels,
      });
      const availableClientIds = new Set(clientProjectOptions.clients.map((item) => safeText(item?.id)));
      if (uiState.realizationClientId && !availableClientIds.has(uiState.realizationClientId)) {
        uiState.realizationClientId = "";
        uiState.realizationProjectId = "";
      }
      const realizationProjectItems = uiState.realizationClientId
        ? clientProjectOptions.projectsByClient.get(uiState.realizationClientId) || []
        : clientProjectOptions.projects || [];
      const availableProjectIds = new Set(realizationProjectItems.map((item) => safeText(item?.id)));
      if (uiState.realizationProjectId && !availableProjectIds.has(uiState.realizationProjectId)) {
        uiState.realizationProjectId = "";
      }
      const statusScopedProjects = profitabilityData.projects.filter((project) =>
        availableProjectIds.has(safeText(project?.id))
      );
      const realizationStatusCounts = statusScopedProjects.reduce((counts, project) => {
        counts[isCompletedRealizationProject(project) ? "closed" : "open"] += 1;
        return counts;
      }, { open: 0, closed: 0 });
      const alternateRealizationStatus = uiState.realizationStatus === "open" ? "closed" : "open";
      if (
        realizationStatusCounts[uiState.realizationStatus] === 0 &&
        realizationStatusCounts[alternateRealizationStatus] > 0
      ) {
        uiState.realizationStatus = alternateRealizationStatus;
      }
      const selectedStatusProject = profitabilityData.projects.find(
        (project) => safeText(project?.id) === safeText(uiState.realizationProjectId)
      );
      if (
        selectedStatusProject &&
        (isCompletedRealizationProject(selectedStatusProject) ? "closed" : "open") !== uiState.realizationStatus
      ) {
        uiState.realizationProjectId = "";
        uiState.realizationSelectedKey = "";
      }
      uiState.realizationGroupBy = uiState.realizationProjectId || uiState.realizationClientId
        ? "project"
        : uiState.realizationAnalysisMode === REALIZATION_RESTRICTED_ANALYSIS.projects.id
          ? "project"
          : uiState.realizationOfficeId && uiState.realizationDepartmentId
          ? "client"
          : uiState.realizationAnalysisMode === "department_across_offices"
            ? "office"
            : uiState.realizationAnalysisMode === "departments_within_office"
              ? "department"
              : uiState.realizationAnalysisMode === "departments_company"
                ? "department"
                : "office";
      const realizationFilters = {
        fromDate: periodRange.fromDate,
        toDate: periodRange.toDate,
        period: "all_time",
        groupBy: uiState.realizationGroupBy,
        officeId: uiState.realizationOfficeId,
        departmentId: uiState.realizationDepartmentId,
        memberId: "",
        memberTitle: "",
        clientId: uiState.realizationClientId,
        projectId: uiState.realizationProjectId,
        statusMode: uiState.realizationStatus,
        authorityLens: hasCompanyAnalytics
          ? "company"
          : authorizedOfficeOptions.length
            ? "office"
            : authorizedDepartmentPairs.length
            ? "department"
            : "projects",
      };
      if (typeof options?.loadAnalyticsReport === "function") {
        options.loadAnalyticsReport("realization", realizationFilters);
      }
      const realizationSnapshot = appState.analyticsResults?.realization;
      const serverRealization = realizationSnapshot?.filterKey === JSON.stringify(realizationFilters)
        ? realizationSnapshot.data
        : null;
      if (!serverRealization && typeof options?.loadAnalyticsReport === "function") {
        body.innerHTML = `${subTabsHtml}<div class="analytics-chart-empty">Loading realization analytics…</div>`;
        bindAnalyticsSubTabEvents(body, uiState, options);
        return;
      }
      const realizationComputed = serverRealization ||
        (typeof engine.computeRealizationAnalytics === "function"
          ? engine.computeRealizationAnalytics({
              entries: profitabilityData.entries,
              expenses: profitabilityData.expenses,
              users: appState.users,
              projects: profitabilityData.projects,
              clients: profitabilityData.clients,
              offices: appState.officeLocations,
              departments: appState.departments,
              assignments: appState.assignments,
              projectMemberBudgets: appState.projectMemberBudgets,
              levelLabels: appState.levelLabels,
              filters: realizationFilters,
            })
          : { kpis: {}, rows: [], monthlyByKey: {} });
      const realizationRows = sortRealizationRows(realizationComputed.rows, uiState.realizationSort);
      const groupByLabel =
        REALIZATION_GROUP_BY_OPTIONS.find((item) => item.id === uiState.realizationGroupBy)?.name || "Client";
      const selectedOfficeItem = scopeOptions.offices.find((item) => safeText(item?.id) === safeText(uiState.realizationOfficeId));
      const selectedDepartmentItem = scopeOptions.departments.find((item) => safeText(item?.id) === safeText(uiState.realizationDepartmentId));
      const selectedClientItem = clientProjectOptions.clients.find(
        (item) => safeText(item?.id) === safeText(uiState.realizationClientId)
      );
      const selectedProjectItem = realizationProjectItems.find(
        (item) => safeText(item?.id) === safeText(uiState.realizationProjectId)
      );
      const departmentFirst = uiState.realizationAnalysisMode === "department_across_offices";
      const organizationPath = departmentFirst
        ? [
            ...(selectedDepartmentItem ? [{ level: "department", name: selectedDepartmentItem.name }] : []),
            ...(selectedOfficeItem ? [{ level: "office", name: selectedOfficeItem.name }] : []),
          ]
        : [
            ...(selectedOfficeItem ? [{ level: "office", name: selectedOfficeItem.name }] : []),
            ...(selectedDepartmentItem ? [{ level: "department", name: selectedDepartmentItem.name }] : []),
          ];
      const realizationPath = [
        ...(hasCompanyAnalytics ? [{ level: "company", name: "Company" }] : []),
        ...(!hasCompanyAnalytics && uiState.realizationAnalysisMode === REALIZATION_RESTRICTED_ANALYSIS.projects.id
          ? [{ level: "projects", name: "Projects you lead" }]
          : []),
        ...organizationPath,
        ...(selectedClientItem ? [{ level: "client", name: selectedClientItem.name }] : []),
        ...(selectedProjectItem ? [{ level: "project", name: selectedProjectItem.name }] : []),
      ];
      const lockedPathLength = hasCompanyAnalytics
        ? 0
        : uiState.realizationAnalysisMode === REALIZATION_RESTRICTED_ANALYSIS.department.id
          ? 2
          : 1;
      const realizationContextLabel = realizationPath.at(-1)?.name || "Company";
      const realizationBreadcrumbHtml = realizationPath.map((item, index) => {
        const current = index === realizationPath.length - 1;
        const locked = index < lockedPathLength;
        const removable = !locked && (!current || item.level === "project");
        return `${index ? '<span aria-hidden="true">›</span>' : ""}${removable
          ? `<button type="button" class="analytics-view-toggle" data-realization-breadcrumb-level="${escapeHtml(item.level)}" title="${current ? "Clear" : "Return to"} ${escapeHtml(item.name)}${current ? " selection" : " and clear deeper selections"}">${escapeHtml(item.name)}<span class="analytics-realization-path-clear" aria-hidden="true">×</span></button>`
          : `<strong>${escapeHtml(item.name)}</strong>`}`;
      }).join("");
      const departmentScopeOptions = authorizedDepartmentPairs.map((pair) => {
        const officeName = scopeOptions.offices.find((item) => safeText(item?.id) === pair.officeId)?.name || "Office";
        const departmentName = scopeOptions.departments.find((item) => safeText(item?.id) === pair.departmentId)?.name || "Department";
        return { id: `${pair.officeId}::${pair.departmentId}`, name: `${officeName} — ${departmentName}` };
      });
      const availableAnalysisOptions = hasCompanyAnalytics
        ? REALIZATION_ANALYSIS_OPTIONS
        : authorizedOfficeOptions.length
          ? [
                { id: "departments_within_office", name: "Departments within your office" },
                { id: "view_client", name: "View client" },
                { id: "view_project", name: "View project" },
              ]
          : authorizedDepartmentPairs.length
            ? [
                REALIZATION_RESTRICTED_ANALYSIS.department,
                { id: "view_client", name: "View client" },
                { id: "view_project", name: "View project" },
              ]
            : [REALIZATION_RESTRICTED_ANALYSIS.projects, { id: "view_project", name: "View project" }];
      const analysisSubjectHtml = uiState.realizationAnalysisMode === "department_across_offices"
        ? `<label><span>Department</span><select name="analysisDepartmentId">${renderOptions(scopeOptions.departments, uiState.realizationDepartmentId)}</select></label>`
        : uiState.realizationAnalysisMode === "departments_within_office"
          ? `<label><span>Office</span><select name="analysisOfficeId">${renderOptions(authorizedOfficeOptions, uiState.realizationOfficeId)}</select></label>`
          : uiState.realizationAnalysisMode === REALIZATION_RESTRICTED_ANALYSIS.department.id && departmentScopeOptions.length > 1
            ? `<label><span>Office / Department</span><select name="analysisDepartmentScope">${renderOptions(departmentScopeOptions, `${uiState.realizationOfficeId}::${uiState.realizationDepartmentId}`)}</select></label>`
          : uiState.realizationAnalysisMode === "view_client"
            ? `<label><span>Client</span><select name="analysisClientId">${renderOptions(clientProjectOptions.clients, uiState.realizationClientId, "Select client")}</select></label>`
          : uiState.realizationAnalysisMode === "view_project"
            ? `<label><span>Project</span><select name="analysisProjectId">${renderOptions(realizationProjectItems, uiState.realizationProjectId, "Select project")}</select></label>`
          : "";
      const hasAnalysisSubject = Boolean(analysisSubjectHtml);
      const filterColumnCount = 2 + (hasAnalysisSubject ? 1 : 0);
      const realizationQuestion = uiState.realizationAnalysisMode === "department_across_offices"
        ? `Comparing ${selectedDepartmentItem?.name || "the selected department"} across offices`
        : uiState.realizationAnalysisMode === "departments_within_office"
          ? `Comparing departments within ${selectedOfficeItem?.name || "the selected office"}`
          : uiState.realizationAnalysisMode === REALIZATION_RESTRICTED_ANALYSIS.department.id
            ? `Viewing clients within ${selectedOfficeItem?.name || "your office"} — ${selectedDepartmentItem?.name || "your department"}`
            : uiState.realizationAnalysisMode === REALIZATION_RESTRICTED_ANALYSIS.projects.id
              ? "Viewing projects you lead"
          : uiState.realizationAnalysisMode === "view_client"
            ? `Viewing ${selectedClientItem?.name || "a selected client"}`
          : uiState.realizationAnalysisMode === "view_project"
            ? `Viewing ${selectedProjectItem?.name || "a selected project"}`
          : uiState.realizationAnalysisMode === "departments_company"
            ? "Comparing departments across the company"
            : "Comparing offices across the company";
      const isOpenRealization = uiState.realizationStatus === "open";
      const realizationLabel = isOpenRealization ? "Projected Realization" : "Final Modeled Realization";
      const revenueLabel = isOpenRealization ? "Revenue at Completion" : "Modeled Final Revenue";
      const targetRealizationPct = Number.isFinite(realizationComputed.kpis.targetRealizationPct)
        ? Number(realizationComputed.kpis.targetRealizationPct)
        : null;
      const hasTargetRealization = targetRealizationPct !== null;
      const realizationVariancePp = percentagePointVariance(
        realizationComputed.kpis.avgRealizationPct,
        hasTargetRealization ? targetRealizationPct : null
      );
      const realizationOverviewIsTable = uiState.realizationOverviewView === "table";

      body.innerHTML = `
        <div class="analytics-panel" data-analytics-root>
          ${subTabsHtml}
          ${appState.analyticsLoading?.realization ? '<p class="analytics-footnote">Refreshing server analytics…</p>' : ""}
          ${appState.analyticsErrors?.realization ? `<p class="feedback error">${escapeHtml(appState.analyticsErrors.realization)}</p>` : ""}
          <form class="analytics-filters analytics-realization-filters" data-analytics-realization-controls style="--realization-filter-columns:${filterColumnCount};">
            <fieldset class="analytics-realization-status">
              <legend>Projects</legend>
              <div class="analytics-realization-status-options">
                ${REALIZATION_STATUS_OPTIONS.map((item) => {
                  const disabled = realizationStatusCounts[item.id] === 0;
                  return `<label class="${item.id === uiState.realizationStatus ? "is-active" : ""}${disabled ? " is-disabled" : ""}" title="${disabled ? `No ${item.name.toLowerCase()} projects in this view` : `${item.name} projects`}"><input type="radio" name="statusMode" value="${escapeHtml(item.id)}" ${item.id === uiState.realizationStatus ? "checked" : ""} ${disabled ? "disabled" : ""} />${escapeHtml(item.name)}</label>`;
                }).join("")}
              </div>
            </fieldset>
            <label>
              <span>What would you like to see?</span>
              <select name="analysisMode">${renderOptions(availableAnalysisOptions, uiState.realizationAnalysisMode)}</select>
            </label>
            ${analysisSubjectHtml}
          </form>

          <nav class="analytics-chart-head analytics-realization-path" aria-label="Realization drill path">
            <span>Viewing</span>
            ${realizationBreadcrumbHtml}
            <span class="analytics-realization-question">${escapeHtml(realizationQuestion)}</span>
          </nav>

          <section class="analytics-kpis">
            <article class="analytics-kpi"><div class="analytics-kpi-label">${escapeHtml(realizationLabel)} %</div><div class="analytics-kpi-value">${escapeHtml(formatPercent(realizationComputed.kpis.avgRealizationPct))}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">Target Realization %</div><div class="analytics-kpi-value">${escapeHtml(formatPercent(hasTargetRealization ? targetRealizationPct : null))}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">Variance to Target</div><div class="analytics-kpi-value">${escapeHtml(formatPercentagePoints(realizationVariancePp))}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">Projects Below Target</div><div class="analytics-kpi-value">${escapeHtml(String(realizationComputed.kpis.belowTargetProjectCount || 0))}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">${isOpenRealization ? "Ongoing Projects" : "Completed Projects"}</div><div class="analytics-kpi-value">${escapeHtml(String(realizationComputed.kpis.projectCount || 0))}</div></article>
          </section>

          <section class="analytics-util-shared-legend" aria-label="Realization legend">
            <span class="analytics-util-legend-item"><span class="analytics-util-legend-swatch" style="background:#2f6fed;"></span>Realization</span>
            <span class="analytics-util-legend-item"><span class="analytics-util-legend-swatch" style="height:2px;background:#596274;"></span>${escapeHtml(hasTargetRealization ? `${targetRealizationPct.toFixed(1)}% target` : "Target not configured")}</span>
          </section>

          <section class="analytics-util-grid">
            <article class="analytics-util-card">
              <div class="analytics-chart-head"><strong>${escapeHtml(realizationContextLabel)} Breakdown by ${escapeHtml(groupByLabel)}</strong>
              <span style="display:inline-flex;align-items:center;gap:8px;"><button
                  type="button"
                  data-analytics-realization-sort-toggle
                  style="border:0;background:transparent;padding:0;font-size:.82rem;font-weight:620;color:var(--muted);cursor:pointer;text-decoration:underline;"
                >Sort: ${escapeHtml(REALIZATION_SORT_OPTIONS.find((item) => item.id === uiState.realizationSort)?.name || "High → Low")}</button>
                <button type="button" class="analytics-view-toggle" data-analytics-realization-overview-toggle>${realizationOverviewIsTable ? "View Chart" : "View Table"}</button>
              </span></div>
              <div class="analytics-util-left-scroll"><div data-analytics-realization-primary-host></div></div>
            </article>
            <article class="analytics-util-card">
              <div class="analytics-chart-head"><strong>${escapeHtml(realizationContextLabel)} Financial Impact</strong></div>
              <div data-analytics-realization-trend-host></div>
            </article>
          </section>

          <p class="analytics-footnote">Target weighting: each project uses its project-specific realization target when configured; otherwise it uses the target for that project's office and department. Aggregate company, office, department, and client targets are weighted by each included project's standard value. Target revenue equals standard value × the weighted target percentage. Ongoing project forecasts use planned member budgets first, then percent complete, project budget, or actual-to-date as fallbacks. ${escapeHtml(String(realizationComputed.kpis.limitedForecastCount || 0))} project(s) currently use a limited forecast. Completed projects use full-lifetime activity. Revenue is modeled—not invoiced or collected revenue.</p>
        </div>
      `;
      bindAnalyticsSubTabEvents(body, uiState, options);
      const realizationControls = body.querySelector("[data-analytics-realization-controls]");
      if (realizationControls) {
        realizationControls.addEventListener("change", (event) => {
          const previousStatus = uiState.realizationStatus;
          uiState.realizationStatus = normalizeRealizationStatus(realizationControls.elements.statusMode?.value);
          if (uiState.realizationStatus !== previousStatus) {
            uiState.realizationProjectId = "";
            uiState.realizationSelectedKey = "";
          }
          const nextAnalysisMode = safeText(realizationControls.elements.analysisMode?.value);
          if (nextAnalysisMode && nextAnalysisMode !== uiState.realizationAnalysisMode) {
            uiState.realizationAnalysisMode = REALIZATION_ANALYSIS_OPTIONS.some((item) => item.id === nextAnalysisMode)
              ? nextAnalysisMode
              : "offices_company";
            if (hasCompanyAnalytics) {
              uiState.realizationOfficeId = uiState.realizationAnalysisMode === "departments_within_office"
                ? safeText(scopeOptions.offices[0]?.id)
                : "";
              uiState.realizationDepartmentId = uiState.realizationAnalysisMode === "department_across_offices"
                ? safeText(scopeOptions.departments[0]?.id)
                : "";
            }
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
          } else if (safeText(event?.target?.name) === "analysisOfficeId") {
            if (realizationControls.elements.analysisOfficeId) {
              uiState.realizationOfficeId = safeText(realizationControls.elements.analysisOfficeId.value);
              uiState.realizationDepartmentId = "";
            }
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
          } else if (safeText(event?.target?.name) === "analysisDepartmentId") {
            if (realizationControls.elements.analysisDepartmentId) {
              uiState.realizationDepartmentId = safeText(realizationControls.elements.analysisDepartmentId.value);
              uiState.realizationOfficeId = "";
            }
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
          } else if (safeText(event?.target?.name) === "analysisDepartmentScope") {
            const [officeId, departmentId] = safeText(realizationControls.elements.analysisDepartmentScope?.value).split("::");
            uiState.realizationOfficeId = officeId || "";
            uiState.realizationDepartmentId = departmentId || "";
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
          } else if (safeText(event?.target?.name) === "analysisClientId") {
            uiState.realizationClientId = safeText(realizationControls.elements.analysisClientId?.value);
            uiState.realizationProjectId = "";
          } else if (safeText(event?.target?.name) === "analysisProjectId") {
            uiState.realizationProjectId = safeText(realizationControls.elements.analysisProjectId?.value);
            uiState.realizationClientId = "";
          }
          renderAnalyticsPage(options);
        });
      }
      body.querySelectorAll("[data-realization-breadcrumb-level]").forEach((button) => {
        button.addEventListener("click", () => {
          const level = safeText(button.dataset.realizationBreadcrumbLevel);
          if (level === "company") {
            uiState.realizationOfficeId = "";
            uiState.realizationDepartmentId = "";
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
            uiState.realizationAnalysisMode = departmentFirst ? "departments_company" : "offices_company";
          } else if (level === "office") {
            if (!departmentFirst) uiState.realizationDepartmentId = "";
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
          } else if (level === "department") {
            if (departmentFirst) uiState.realizationOfficeId = "";
            uiState.realizationClientId = "";
            uiState.realizationProjectId = "";
          } else if (level === "client") {
            uiState.realizationProjectId = "";
          } else if (level === "project") {
            uiState.realizationProjectId = "";
          }
          uiState.realizationSelectedKey = "";
          renderAnalyticsPage(options);
        });
      });
      const realizationSortToggle = body.querySelector("[data-analytics-realization-sort-toggle]");
      if (realizationSortToggle) {
        realizationSortToggle.addEventListener("click", () => {
          uiState.realizationSort = nextRealizationSort(uiState.realizationSort);
          renderAnalyticsPage(options);
        });
      }
      const selectRealizationRow = (nextKey) => {
        const [dimension, id] = safeText(nextKey).split("::");
        if (!id || id === "unassigned") return;
        if (dimension === "office") {
          uiState.realizationOfficeId = id;
          if (uiState.realizationAnalysisMode !== "department_across_offices") {
            uiState.realizationDepartmentId = "";
            uiState.realizationAnalysisMode = "departments_within_office";
          }
          uiState.realizationClientId = "";
          uiState.realizationProjectId = "";
        } else if (dimension === "department") {
          uiState.realizationDepartmentId = id;
          if (uiState.realizationAnalysisMode !== "departments_within_office") {
            uiState.realizationOfficeId = "";
            uiState.realizationAnalysisMode = "department_across_offices";
          }
          uiState.realizationClientId = "";
          uiState.realizationProjectId = "";
        } else if (dimension === "client") {
          uiState.realizationClientId = id;
          uiState.realizationProjectId = "";
        } else if (dimension === "project") {
          uiState.realizationProjectId = id;
        } else {
          return;
        }
        uiState.realizationSelectedKey = "";
        renderAnalyticsPage(options);
      };
      const realizationOverviewHost = body.querySelector("[data-analytics-realization-primary-host]");
      const realizationOverviewOptions = {
        container: realizationOverviewHost,
        rows: realizationRows,
        groupByLabel,
        selectedKey: "",
        revenueLabel,
        targetRealizationPct: hasTargetRealization ? targetRealizationPct : null,
        onSelect: selectRealizationRow,
      };
      if (realizationOverviewIsTable) renderRealizationOverviewTable(realizationOverviewOptions);
      else renderRealizationPrimaryChart(realizationOverviewOptions);
      const realizationDetailHost = body.querySelector("[data-analytics-realization-trend-host]");
      renderRealizationFinancialImpact({
        container: realizationDetailHost,
        actualPct: realizationComputed.kpis.avgRealizationPct,
        targetPct: hasTargetRealization ? targetRealizationPct : null,
        actualRevenue: realizationComputed.kpis.actualRevenue,
        standardRevenue: realizationComputed.kpis.standardRevenue,
      });
      body.querySelector("[data-analytics-realization-overview-toggle]")?.addEventListener("click", () => {
        uiState.realizationOverviewView = realizationOverviewIsTable ? "chart" : "table";
        renderAnalyticsPage(options);
      });
      return;
    }

    if (uiState.activeTab === ANALYTICS_SUB_TAB_UTILIZATION) {
      uiState.utilizationPeriod = normalizeUtilizationPeriod(uiState.utilizationPeriod);
      uiState.utilizationGroupBy = normalizeUtilizationGroupBy(uiState.utilizationGroupBy);
      uiState.utilizationMemberSort = normalizeUtilizationMemberSort(uiState.utilizationMemberSort);
      uiState.utilizationMemberTitle = normalizeUtilizationMemberTitle(uiState.utilizationMemberTitle);

      const scopeOptions = typeof engine.listUtilizationScopeOptions === "function"
        ? engine.listUtilizationScopeOptions({
            currentUser: appState.currentUser,
            utilizationScope: appState.utilizationScope,
            users: utilizationData.users,
            offices: appState.officeLocations,
            departments: appState.departments,
            levelLabels: appState.levelLabels,
            departmentLeadAssignments: appState.departmentLeadAssignments,
          })
        : engine.listScopeOptions({
            offices: appState.officeLocations,
            departments: appState.departments,
          });
      const utilizationScope = scopeOptions?.scope || appState?.utilizationScope || {};
      const scopeType = safeText(utilizationScope?.type).toLowerCase();
      const isSelfOnlyScope = scopeType === "self";
      const isAdminOfficeScope = scopeType === "office";
      const isDepartmentHeadScope = scopeType === "office_department";
      if (isSelfOnlyScope) {
        uiState.utilizationGroupBy = "member";
        uiState.utilizationOfficeId = "";
        uiState.utilizationDepartmentId = "";
      }
      if (uiState.utilizationGroupBy === "office") uiState.utilizationOfficeId = "";
      if (uiState.utilizationGroupBy === "department") uiState.utilizationDepartmentId = "";

      const defaultUtilizationRange = utilizationPeriodRange("this_month", new Date());
      const periodRange = uiState.utilizationPeriod === "custom"
        ? {
            fromDate: safeText(uiState.utilizationFromDate) || defaultUtilizationRange.fromDate,
            toDate: safeText(uiState.utilizationToDate) || defaultUtilizationRange.toDate,
          }
        : utilizationPeriodRange(uiState.utilizationPeriod, new Date());
      const allowedOfficeIds = new Set((scopeOptions.offices || []).map((item) => safeText(item?.id)).filter(Boolean));
      const allowedDepartmentIds = new Set(
        (scopeOptions.departments || []).map((item) => safeText(item?.id)).filter(Boolean)
      );
      if (uiState.utilizationOfficeId && !allowedOfficeIds.has(uiState.utilizationOfficeId)) {
        uiState.utilizationOfficeId = "";
      }
      if (uiState.utilizationDepartmentId && !allowedDepartmentIds.has(uiState.utilizationDepartmentId)) {
        uiState.utilizationDepartmentId = "";
      }
      if (isAdminOfficeScope) {
        const scopedOfficeId = safeText(utilizationScope?.officeId);
        if (scopedOfficeId) {
          uiState.utilizationOfficeId = scopedOfficeId;
        }
      }
      if (isDepartmentHeadScope) {
        const scopedOfficeId = safeText(utilizationScope?.officeId);
        const scopedDepartmentId = safeText(utilizationScope?.departmentId);
        if (scopedOfficeId) {
          uiState.utilizationOfficeId = scopedOfficeId;
        }
        if (scopedDepartmentId) {
          uiState.utilizationDepartmentId = scopedDepartmentId;
        }
      }
      const selectedUtilizationOfficeName = safeText(
        (scopeOptions.offices || []).find(
          (item) => safeText(item?.id) === uiState.utilizationOfficeId
        )?.name
      );
      const selectedUtilizationDepartmentName = safeText(
        (scopeOptions.departments || []).find(
          (item) => safeText(item?.id) === uiState.utilizationDepartmentId
        )?.name
      );
      const utilizationGroupByOptions = isDepartmentHeadScope
        ? UTILIZATION_GROUP_BY_OPTIONS.filter((item) => {
            const id = safeText(item?.id);
            return id !== "office" && id !== "department";
          })
        : isAdminOfficeScope
          ? UTILIZATION_GROUP_BY_OPTIONS.filter((item) => safeText(item?.id) !== "office")
          : UTILIZATION_GROUP_BY_OPTIONS;
      if (!utilizationGroupByOptions.some((item) => item.id === uiState.utilizationGroupBy)) {
        uiState.utilizationGroupBy = "member";
      }
      const groupByLabel =
        utilizationGroupByOptions.find((item) => item.id === uiState.utilizationGroupBy)?.name || "Group";
      const utilizationFilters = {
        fromDate: periodRange.fromDate,
        toDate: periodRange.toDate,
        period: uiState.utilizationPeriod,
        groupBy: uiState.utilizationGroupBy,
        officeId: uiState.utilizationOfficeId,
        departmentId: uiState.utilizationDepartmentId,
      };
      if (typeof options?.loadAnalyticsReport === "function") {
        options.loadAnalyticsReport("utilization", utilizationFilters);
      }
      const utilizationSnapshot = appState.analyticsResults?.utilization;
      const serverUtilization = utilizationSnapshot?.filterKey === JSON.stringify(utilizationFilters)
        ? utilizationSnapshot.data
        : null;
      if (!serverUtilization && typeof options?.loadAnalyticsReport === "function") {
        const message = appState.analyticsErrors?.utilization || "Loading utilization analytics…";
        body.innerHTML = `${subTabsHtml}<div class="analytics-chart-empty">${escapeHtml(message)}</div>`;
        bindAnalyticsSubTabEvents(body, uiState, options);
        return;
      }
      const utilization = serverUtilization || engine.computeUtilizationAnalytics({
        entries: utilizationData.entries,
        users: utilizationData.users,
        currentUser: appState.currentUser,
        utilizationScope: appState.utilizationScope,
        departmentLeadAssignments: appState.departmentLeadAssignments,
        projects: utilizationData.projects,
        clients: utilizationData.clients,
        offices: appState.officeLocations,
        departments: appState.departments,
        corporateFunctionCategories: appState.corporateFunctionCategories,
        levelLabels: appState.levelLabels,
        filters: utilizationFilters,
      });
      const rawUtilizationRows = Array.isArray(utilization?.rows) ? utilization.rows : [];
      const isMemberGrouping = uiState.utilizationGroupBy === "member";
      const memberTitleIndex = memberTitleByRowKey(rawUtilizationRows);
      const memberTitleOptions = [
        { id: UTILIZATION_MEMBER_TITLE_ALL, name: "All Titles" },
        ...Array.from(
          new Set(
            rawUtilizationRows
              .map((row) => memberTitleIndex.get(safeText(row?.key)) || "Unassigned")
              .filter(Boolean)
          )
        )
          .sort((a, b) => a.localeCompare(b))
          .map((title) => ({ id: title, name: title })),
      ];
      if (
        isMemberGrouping &&
        uiState.utilizationMemberTitle !== UTILIZATION_MEMBER_TITLE_ALL &&
        !memberTitleOptions.some((item) => item.id === uiState.utilizationMemberTitle)
      ) {
        uiState.utilizationMemberTitle = UTILIZATION_MEMBER_TITLE_ALL;
      }
      const titleFilteredRows = filterUtilizationRowsByMemberTitle(
        rawUtilizationRows.map((row) => ({
          ...row,
          memberTitle: memberTitleIndex.get(safeText(row?.key)) || memberTitleLabel(row),
        })),
        uiState.utilizationGroupBy,
        uiState.utilizationMemberTitle
      );
      const utilizationRows = sortUtilizationRowsForUi(
        titleFilteredRows,
        uiState.utilizationGroupBy,
        uiState.utilizationMemberSort
      );
      const showMemberSortControl = isMemberGrouping && !isSelfOnlyScope;
      const availableKeys = new Set(utilizationRows.map((row) => safeText(row?.key)).filter(Boolean));
      const preferredSelectedKey = safeText(uiState.utilizationSelectedKey);
      if (!preferredSelectedKey || !availableKeys.has(preferredSelectedKey)) {
        uiState.utilizationSelectedKey = safeText(utilizationRows[0]?.key);
      }
      const selectedRow =
        utilizationRows.find((row) => safeText(row?.key) === safeText(uiState.utilizationSelectedKey)) || null;
      const selectedSeries = selectedRow
        ? Array.isArray(utilization?.timeSeriesByKey?.[selectedRow.key])
          ? utilization.timeSeriesByKey[selectedRow.key]
          : []
        : [];
      const groupByControlHtml = isSelfOnlyScope
        ? ""
        : `<label>
              <span>Group By</span>
              <span class="analytics-util-select-wrap">
                <select name="groupBy" class="analytics-util-select">${renderOptions(
                  utilizationGroupByOptions,
                  uiState.utilizationGroupBy
                )}</select>
                <span class="analytics-member-title-chevron" aria-hidden="true">▾</span>
              </span>
            </label>`;
      const adminOfficeName = isAdminOfficeScope
        ? safeText((scopeOptions.offices || [])[0]?.name || utilizationScope?.officeName || "")
        : "";
      const departmentHeadOfficeName = isDepartmentHeadScope
        ? safeText((scopeOptions.offices || [])[0]?.name || utilizationScope?.officeName || "")
        : "";
      const departmentHeadDepartmentName = isDepartmentHeadScope
        ? safeText((scopeOptions.departments || [])[0]?.name || utilizationScope?.departmentName || "")
        : "";
      const officeControlHtml = isSelfOnlyScope || uiState.utilizationGroupBy === "office"
        ? ""
        : (isAdminOfficeScope || isDepartmentHeadScope)
          ? `<label>
              <span>Office</span>
              <div class="analytics-util-select" style="display:flex;align-items:center;min-height:34px;padding:0 10px;background:#fff;border:1px solid var(--line);border-radius:8px;">${escapeHtml(
                (isDepartmentHeadScope ? departmentHeadOfficeName : adminOfficeName) || "Assigned office"
              )}</div>
            </label>`
        : `<label>
              <span>Office</span>
              <span class="analytics-util-select-wrap">
                <select name="officeId" class="analytics-util-select">${renderOptions(
                  scopeOptions.offices,
                  uiState.utilizationOfficeId,
                  "All"
                )}</select>
                <span class="analytics-member-title-chevron" aria-hidden="true">▾</span>
              </span>
            </label>`;
      const departmentControlHtml = isSelfOnlyScope || uiState.utilizationGroupBy === "department"
        ? ""
        : isDepartmentHeadScope
          ? `<label>
              <span>Department</span>
              <div class="analytics-util-select" style="display:flex;align-items:center;min-height:34px;padding:0 10px;background:#fff;border:1px solid var(--line);border-radius:8px;">${escapeHtml(
                departmentHeadDepartmentName || "Assigned department"
              )}</div>
            </label>`
        : `<label>
              <span>Department</span>
              <span class="analytics-util-select-wrap">
                <select name="departmentId" class="analytics-util-select">${renderOptions(
                  scopeOptions.departments,
                  uiState.utilizationDepartmentId,
                  "All"
                )}</select>
                <span class="analytics-member-title-chevron" aria-hidden="true">▾</span>
              </span>
            </label>`;
      const utilizationFilterColumnCount =
        1 +
        (uiState.utilizationPeriod === "custom" ? 1 : 0) +
        (isSelfOnlyScope ? 0 : 1) +
        (officeControlHtml ? 1 : 0) +
        (departmentControlHtml ? 1 : 0);
      const utilizationOverviewIsTable = uiState.utilizationOverviewView === "table";
      const utilizationOverviewToggleLabel = utilizationOverviewIsTable ? "View Chart" : "View Table";
      const utilizationDetailIsTable = uiState.utilizationDetailView === "table";
      const utilizationDetailToggleLabel = utilizationDetailIsTable ? "View Chart" : "View Table";
      const utilizationContextLabel = [
        selectedUtilizationOfficeName,
        selectedUtilizationDepartmentName,
      ].filter(Boolean).join(" / ");
      const utilizationOverviewTitle = utilizationContextLabel
        ? `${utilizationContextLabel} Utilization by ${groupByLabel}`
        : `Current Utilization by ${groupByLabel}`;
      const utilizationDetailTitle = selectedRow
        ? `${selectedRow.name}${utilizationContextLabel ? ` — ${utilizationContextLabel}` : ""}`
        : `${utilizationContextLabel ? `${utilizationContextLabel} ` : ""}Utilization`;
      const utilizationMainHtml = isSelfOnlyScope
        ? `
          <section class="analytics-chart-wrap">
            <div class="analytics-chart-head">
              <strong>${escapeHtml(selectedRow ? utilizationDetailTitle : "My Utilization")}</strong>
              <button type="button" class="analytics-view-toggle" data-analytics-utilization-detail-toggle>${utilizationDetailToggleLabel}</button>
            </div>
            <div data-analytics-utilization-right-host></div>
          </section>
        `
        : `
          <section class="analytics-util-grid">
            <article class="analytics-util-card">
              <div class="analytics-chart-head">
                ${
                  showMemberSortControl
                    ? `<span style="display:inline-flex;align-items:center;gap:8px;min-width:0;">
                        <strong>Members:</strong>
                        <span class="analytics-member-title-wrap" style="max-width:200px;">
                          <select name="memberTitle" data-analytics-member-title class="analytics-member-title-select" style="max-width:200px;">
                            ${renderOptions(memberTitleOptions, uiState.utilizationMemberTitle)}
                          </select>
                          <span class="analytics-member-title-chevron" aria-hidden="true">▾</span>
                        </span>
                      </span>`
                    : `<strong>${escapeHtml(utilizationOverviewTitle)}</strong>`
                }
                <span style="display:inline-flex;align-items:center;gap:8px;">
                  ${
                    showMemberSortControl
                      ? `<button
                        type="button"
                        data-analytics-member-sort-toggle
                        style="border:0;background:transparent;padding:0;font-size:.82rem;font-weight:620;color:var(--muted);cursor:pointer;text-decoration:underline;"
                      >
                        Sort: ${escapeHtml(
                          UTILIZATION_MEMBER_SORT_OPTIONS.find((item) => item.id === uiState.utilizationMemberSort)?.name ||
                            "High → Low"
                        )}
                        </button>`
                      : ""
                  }
                  <button type="button" class="analytics-view-toggle" data-analytics-utilization-overview-toggle>${utilizationOverviewToggleLabel}</button>
                </span>
              </div>
              <div class="analytics-util-left-scroll">
                <div data-analytics-utilization-left-host></div>
              </div>
            </article>
            <article class="analytics-util-card">
              <div class="analytics-chart-head">
                <strong>${escapeHtml(utilizationDetailTitle)}</strong>
                <button type="button" class="analytics-view-toggle" data-analytics-utilization-detail-toggle>${utilizationDetailToggleLabel}</button>
              </div>
              <div data-analytics-utilization-right-host></div>
            </article>
          </section>
        `;

      body.innerHTML = `
        <div class="analytics-panel" data-analytics-root>
          ${subTabsHtml}
          ${appState.analyticsLoading?.utilization ? '<p class="analytics-footnote">Refreshing server analytics…</p>' : ""}
          ${appState.analyticsErrors?.utilization ? `<p class="feedback error">${escapeHtml(appState.analyticsErrors.utilization)}</p>` : ""}

          <form class="analytics-util-filters" data-analytics-utilization-filters style="grid-template-columns:repeat(${utilizationFilterColumnCount},minmax(0,1fr));">
            <label>
              <span>Period</span>
              <span class="analytics-util-select-wrap">
                <select name="period" class="analytics-util-select">${renderOptions(
                  UTILIZATION_PERIOD_OPTIONS,
                  uiState.utilizationPeriod
                )}</select>
                <span class="analytics-member-title-chevron" aria-hidden="true">▾</span>
              </span>
            </label>
            ${
              uiState.utilizationPeriod === "custom"
                ? `<label class="analytics-filter-range">
                    <span>Date range</span>
                    <input type="text" name="dateRange" value="" readonly autocomplete="off" />
                    <input type="hidden" name="fromDate" value="${escapeHtml(periodRange.fromDate)}" />
                    <input type="hidden" name="toDate" value="${escapeHtml(periodRange.toDate)}" />
                  </label>`
                : ""
            }
            ${groupByControlHtml}
            ${officeControlHtml}
            ${departmentControlHtml}
          </form>

          <section class="analytics-kpis">
            <article class="analytics-kpi"><div class="analytics-kpi-label">Avg Utilization %</div><div class="analytics-kpi-value">${escapeHtml(
              formatPercent(utilization.kpis.avgUtilizationPct)
            )}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">Client Hours</div><div class="analytics-kpi-value">${escapeHtml(
              formatHours(utilization.kpis.clientHours)
            )}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">Internal Hours</div><div class="analytics-kpi-value">${escapeHtml(
              formatHours(utilization.kpis.internalHours)
            )}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">PTO Hours</div><div class="analytics-kpi-value">${escapeHtml(
              formatHours(utilization.kpis.ptoHours)
            )}</div></article>
            <article class="analytics-kpi"><div class="analytics-kpi-label">Idle Hours</div><div class="analytics-kpi-value">${escapeHtml(
              formatHours(utilization.kpis.idleHours)
            )}</div></article>
          </section>

          <section class="analytics-util-shared-legend" aria-label="Utilization legend">
            <span class="analytics-util-legend-item"><span class="analytics-util-legend-swatch" style="background:#2f9988;"></span>Client</span>
            <span class="analytics-util-legend-item"><span class="analytics-util-legend-swatch" style="background:#2f6fed;"></span>Internal</span>
            <span class="analytics-util-legend-item"><span class="analytics-util-legend-swatch" style="background:#9a78d1;"></span>PTO</span>
            <span class="analytics-util-legend-item"><span class="analytics-util-legend-swatch" style="background:#b8bdc7;"></span>Idle</span>
          </section>

          ${utilizationMainHtml}

          <p class="analytics-footnote">${escapeHtml(utilization.assumptions?.capacity || "")}</p>
          <p class="analytics-footnote">${escapeHtml(utilization.assumptions?.categoryMapping || "")}</p>
        </div>
      `;

      bindAnalyticsSubTabEvents(body, uiState, options);
      const utilizationFilterForm = body.querySelector("[data-analytics-utilization-filters]");
      if (utilizationFilterForm) {
        wireAnalyticsDateRangePicker(utilizationFilterForm, uiState.utilizationOpenCustomPicker);
        uiState.utilizationOpenCustomPicker = false;
        utilizationFilterForm.addEventListener("change", () => {
          const previousPeriod = uiState.utilizationPeriod;
          const nextPeriod = normalizeUtilizationPeriod(utilizationFilterForm.elements.period?.value);
          if (nextPeriod === "custom") {
            const previousRange = previousPeriod === "custom"
              ? periodRange
              : utilizationPeriodRange(previousPeriod, new Date());
            const fromInput = utilizationFilterForm.elements.fromDate;
            const toInput = utilizationFilterForm.elements.toDate;
            uiState.utilizationFromDate = safeText(
              fromInput?.dataset?.dpCanonical || fromInput?.value || previousRange.fromDate
            );
            uiState.utilizationToDate = safeText(
              toInput?.dataset?.dpCanonical || toInput?.value || previousRange.toDate
            );
          }
          if (nextPeriod === "custom" && previousPeriod !== "custom") {
            uiState.utilizationOpenCustomPicker = true;
          }
          if (previousPeriod === "custom" && nextPeriod !== "custom" && typeof window.datePicker?.close === "function") {
            window.datePicker.close();
          }
          uiState.utilizationPeriod = nextPeriod;
          if (!isSelfOnlyScope) {
            uiState.utilizationGroupBy = normalizeUtilizationGroupBy(utilizationFilterForm.elements.groupBy?.value);
            if (uiState.utilizationGroupBy === "office") uiState.utilizationOfficeId = "";
            if (uiState.utilizationGroupBy === "department") uiState.utilizationDepartmentId = "";
            if (utilizationFilterForm.elements.officeId) {
              uiState.utilizationOfficeId = safeText(utilizationFilterForm.elements.officeId?.value);
            } else if (isAdminOfficeScope || isDepartmentHeadScope) {
              uiState.utilizationOfficeId = safeText(utilizationScope?.officeId);
            }
            if (utilizationFilterForm.elements.departmentId) {
              uiState.utilizationDepartmentId = safeText(utilizationFilterForm.elements.departmentId?.value);
            } else if (isDepartmentHeadScope) {
              uiState.utilizationDepartmentId = safeText(utilizationScope?.departmentId);
            }
          }
          renderAnalyticsPage(options);
        });
      }
      if (!isSelfOnlyScope) {
        const memberSortToggle = body.querySelector("[data-analytics-member-sort-toggle]");
        if (memberSortToggle) {
          memberSortToggle.addEventListener("click", () => {
            uiState.utilizationMemberSort = nextUtilizationMemberSort(uiState.utilizationMemberSort);
            renderAnalyticsPage(options);
          });
        }
        const memberTitleSelect = body.querySelector("[data-analytics-member-title]");
        if (memberTitleSelect) {
          memberTitleSelect.addEventListener("change", () => {
            uiState.utilizationMemberTitle = normalizeUtilizationMemberTitle(memberTitleSelect.value);
            renderAnalyticsPage(options);
          });
        }
        const selectOverviewRow = (nextKey) => {
          uiState.utilizationSelectedKey = safeText(nextKey);
          renderAnalyticsPage(options);
        };
        const utilizationOverviewHost = body.querySelector("[data-analytics-utilization-left-host]");
        if (utilizationOverviewIsTable) {
          renderUtilizationOverviewTable({
            container: utilizationOverviewHost,
            rows: utilizationRows,
            groupByLabel,
            selectedKey: uiState.utilizationSelectedKey,
            onSelect: selectOverviewRow,
          });
        } else {
          renderUtilizationOverviewChart({
            container: utilizationOverviewHost,
            rows: utilizationRows,
            groupByLabel,
            selectedKey: uiState.utilizationSelectedKey,
            onSelect: selectOverviewRow,
          });
        }
        const utilizationOverviewToggle = body.querySelector("[data-analytics-utilization-overview-toggle]");
        if (utilizationOverviewToggle) {
          utilizationOverviewToggle.addEventListener("click", () => {
            uiState.utilizationOverviewView = utilizationOverviewIsTable ? "chart" : "table";
            renderAnalyticsPage(options);
          });
        }
      }
      const utilizationDetailToggle = body.querySelector("[data-analytics-utilization-detail-toggle]");
      if (utilizationDetailToggle) {
        utilizationDetailToggle.addEventListener("click", () => {
          uiState.utilizationDetailView = utilizationDetailIsTable ? "chart" : "table";
          renderAnalyticsPage(options);
        });
      }
      const utilizationDetailHost = body.querySelector("[data-analytics-utilization-right-host]");
      if (utilizationDetailIsTable) {
        renderUtilizationDetailTable(utilizationDetailHost, selectedSeries);
      } else {
        renderUtilizationDetailChart({
          container: utilizationDetailHost,
          seriesRows: selectedSeries,
        });
      }
      return;
    }

    const allScopeOptions = engine.listScopeOptions({
      offices: appState.officeLocations,
      departments: appState.departments,
    });
    const profitabilityAuthority = appState.analyticsAuthority || {};
    const isDirectProjectOnlyAuthority =
      profitabilityAuthority.all !== true &&
      !(profitabilityAuthority.officeIds || []).length &&
      !(profitabilityAuthority.officeDepartments || []).length;
    const directProfitabilityProjectIds = new Set(
      (profitabilityAuthority.directProjectIds || []).map(safeText).filter(Boolean)
    );
    const profitabilityClientsById = new Map(
      (profitabilityData.clients || []).map((client) => [safeText(client?.id), client])
    );
    const directProjects = isDirectProjectOnlyAuthority
      ? (profitabilityData.projects || []).filter((project) =>
          directProfitabilityProjectIds.has(safeText(project?.id))
        )
      : [];
    const profitabilityVisibleProjects = isDirectProjectOnlyAuthority
      ? directProjects
      : profitabilityData.projects;
    const directOfficeIds = new Set(
      directProjects.map((project) => {
        const client = profitabilityClientsById.get(safeText(project?.clientId || project?.client_id));
        return safeText(project?.officeId || project?.office_id || client?.officeId || client?.office_id);
      }).filter(Boolean)
    );
    const directDepartmentIds = new Set(
      directProjects
        .map((project) => safeText(project?.projectDepartmentId || project?.project_department_id))
        .filter(Boolean)
    );
    const scopeOptions = isDirectProjectOnlyAuthority
      ? {
          offices: (allScopeOptions.offices || []).filter((office) => directOfficeIds.has(safeText(office?.id))),
          departments: (allScopeOptions.departments || []).filter((department) => directDepartmentIds.has(safeText(department?.id))),
        }
      : allScopeOptions;
    const activeScopeItems = uiState.scope === "office" ? scopeOptions.offices : scopeOptions.departments;
    if (
      uiState.scope !== "company" &&
      uiState.scopeId &&
      !activeScopeItems.some((item) => safeText(item?.id) === safeText(uiState.scopeId))
    ) {
      uiState.scopeId = "";
      uiState.clientId = "";
      uiState.projectId = "";
    }
    uiState.profitabilityPeriod = normalizeProfitabilityPeriod(uiState.profitabilityPeriod);
    if (uiState.profitabilityPeriod !== "custom") {
      const profitabilityRange = utilizationPeriodRange(uiState.profitabilityPeriod, new Date());
      uiState.fromDate = profitabilityRange.fromDate;
      uiState.toDate = profitabilityRange.toDate;
    }
    const clientProjectOptions = engine.listClientProjectOptions({
      clients: profitabilityData.clients,
      projects: profitabilityVisibleProjects,
      entries: typeof options?.loadAnalyticsReport === "function" ? undefined : profitabilityData.entries,
      expenses: typeof options?.loadAnalyticsReport === "function" ? undefined : profitabilityData.expenses,
      users: appState.users,
      offices: appState.officeLocations,
      departments: appState.departments,
      filters: {
        fromDate: uiState.fromDate,
        toDate: uiState.toDate,
        scope: uiState.scope,
        scopeId: uiState.scopeId,
      },
    });

    const availableClientIds = new Set(clientProjectOptions.clients.map((item) => safeText(item?.id)));
    if (uiState.clientId && !availableClientIds.has(uiState.clientId)) {
      uiState.clientId = "";
      uiState.projectId = "";
    }
    const selectedClientId = uiState.clientId;
    const projectItems = selectedClientId
      ? clientProjectOptions.projectsByClient.get(selectedClientId) || []
      : clientProjectOptions.projects || [];
    const availableProjectIds = new Set(projectItems.map((item) => safeText(item?.id)));
    if (uiState.projectId && !availableProjectIds.has(uiState.projectId)) {
      uiState.projectId = "";
    }

    const profitabilityFilters = {
      fromDate: uiState.fromDate,
      toDate: uiState.toDate,
      scope: uiState.scope,
      scopeId: uiState.scopeId,
      clientId: uiState.clientId,
      projectId: uiState.projectId,
      groupBy: "client",
    };
    if (typeof options?.loadAnalyticsReport === "function") {
      options.loadAnalyticsReport("profitability", profitabilityFilters);
    }
    const serverSnapshot = appState.analyticsResults?.profitability;
    const serverComputed = serverSnapshot?.filterKey === JSON.stringify(profitabilityFilters)
      ? serverSnapshot.data
      : null;
    if (!serverComputed && typeof options?.loadAnalyticsReport === "function") {
      body.innerHTML = `${subTabsHtml}<div class="analytics-chart-empty">Loading profitability analytics…</div>`;
      bindAnalyticsSubTabEvents(body, uiState, options);
      return;
    }
    const computed = serverComputed || engine.computeAnalytics({
      entries: profitabilityData.entries,
      expenses: profitabilityData.expenses,
      users: appState.users,
      projects: profitabilityVisibleProjects,
      clients: profitabilityData.clients,
      offices: appState.officeLocations,
      departments: appState.departments,
      assignments: appState.assignments,
      levelLabels: appState.levelLabels,
      filters: profitabilityFilters,
    });

    const scopeItems = uiState.scope === "office" ? scopeOptions.offices : scopeOptions.departments;
    const scopeLabel = uiState.scope === "office" ? "Office" : "Department";
    const scopeSelectorHtml =
      uiState.scope === "company"
        ? ""
        : `<label>
            <span>${escapeHtml(scopeLabel)}</span>
            <select name="scopeId">${renderOptions(scopeItems, uiState.scopeId, "All")}</select>
          </label>`;
    const profitabilityFilterColumnCount =
      5 +
      (uiState.profitabilityPeriod === "custom" ? 1 : 0) +
      (uiState.scope === "company" ? 0 : 1);

    body.innerHTML = `
      <div class="analytics-panel" data-analytics-root>
        ${subTabsHtml}
        ${appState.analyticsLoading?.profitability ? '<p class="analytics-footnote">Refreshing server analytics…</p>' : ""}
        ${appState.analyticsErrors?.profitability ? `<p class="feedback error">${escapeHtml(appState.analyticsErrors.profitability)}</p>` : ""}
        <form class="analytics-filters" data-analytics-filters style="grid-template-columns:repeat(${profitabilityFilterColumnCount},minmax(0,1fr));">
          <label>
            <span>Period</span>
            <select name="profitabilityPeriod">${renderOptions(
              PROFITABILITY_PERIODS,
              uiState.profitabilityPeriod
            )}</select>
          </label>
          ${
            uiState.profitabilityPeriod === "custom"
              ? `<label class="analytics-filter-range">
                  <span>Date range</span>
                  <input type="text" name="dateRange" value="" readonly autocomplete="off" />
                  <input type="hidden" name="fromDate" value="${escapeHtml(uiState.fromDate)}" />
                  <input type="hidden" name="toDate" value="${escapeHtml(uiState.toDate)}" />
                </label>`
              : `<input type="hidden" name="fromDate" value="${escapeHtml(uiState.fromDate)}" />
                 <input type="hidden" name="toDate" value="${escapeHtml(uiState.toDate)}" />`
          }
          <label>
            <span>Scope</span>
            <select name="scope">
              <option value="company" ${uiState.scope === "company" ? "selected" : ""}>Company</option>
              <option value="office" ${uiState.scope === "office" ? "selected" : ""}>Office</option>
              <option value="department" ${uiState.scope === "department" ? "selected" : ""}>Department</option>
            </select>
          </label>
          ${scopeSelectorHtml}
          <label>
            <span>Client</span>
            <select name="clientId">${renderOptions(clientProjectOptions.clients, uiState.clientId, "All")}</select>
          </label>
          <label>
            <span>Project</span>
            <select name="projectId">${renderOptions(projectItems, uiState.projectId, "All")}</select>
          </label>
          <label>
            <span>Chart view</span>
            <select name="trendMetric">
              ${renderOptions(PROFITABILITY_CHART_VIEWS, normalizeProfitabilityChartView(uiState.trendMetric))}
            </select>
          </label>
        </form>

        <section class="analytics-kpis">
          <article class="analytics-kpi"><div class="analytics-kpi-label">Revenue</div><div class="analytics-kpi-value">${escapeHtml(formatMoney(computed.kpis.revenue))}</div></article>
          <article class="analytics-kpi"><div class="analytics-kpi-label">Cost</div><div class="analytics-kpi-value">${escapeHtml(formatMoney(computed.kpis.cost))}</div></article>
          <article class="analytics-kpi"><div class="analytics-kpi-label">Profit</div><div class="analytics-kpi-value">${escapeHtml(formatMoney(computed.kpis.profit))}</div></article>
          <article class="analytics-kpi"><div class="analytics-kpi-label">Realization %</div><div class="analytics-kpi-value">${escapeHtml(formatPercent(computed.kpis.realizationPct))}</div></article>
          <article class="analytics-kpi"><div class="analytics-kpi-label">Total Hours</div><div class="analytics-kpi-value">${escapeHtml(formatHours(computed.kpis.totalHours))}</div></article>
        </section>

        <section class="analytics-chart-wrap">
          <div class="analytics-chart-head">
            <strong>${escapeHtml(profitabilityChartTitle(uiState.trendMetric))}</strong>
          </div>
          <div data-analytics-chart-host></div>
        </section>

        <p class="analytics-footnote">Realization is computed as Revenue / Standard Revenue, where Standard Revenue is hours multiplied by base rates plus billable expense revenue in T&M context.</p>
      </div>
    `;

    bindAnalyticsSubTabEvents(body, uiState, options);
    const filterForm = body.querySelector("[data-analytics-filters]");
    if (!filterForm) return;
    wireAnalyticsDateRangePicker(filterForm, uiState.profitabilityOpenCustomPicker);
    uiState.profitabilityOpenCustomPicker = false;
    renderTrendChart(
      body.querySelector("[data-analytics-chart-host]"),
      computed.trend,
      uiState.trendMetric
    );

    const syncUiStateFromForm = () => {
      const fromInput = filterForm.elements.fromDate;
      const toInput = filterForm.elements.toDate;
      uiState.fromDate = safeText(fromInput?.dataset?.dpCanonical || fromInput?.value);
      uiState.toDate = safeText(toInput?.dataset?.dpCanonical || toInput?.value);
      uiState.scope = safeText(filterForm.elements.scope?.value || "company");
      uiState.scopeId = safeText(filterForm.elements.scopeId?.value);
      uiState.clientId = safeText(filterForm.elements.clientId?.value);
      uiState.projectId = safeText(filterForm.elements.projectId?.value);
      uiState.trendMetric = normalizeProfitabilityChartView(filterForm.elements.trendMetric?.value);
      uiState.profitabilityPeriod = normalizeProfitabilityPeriod(
        filterForm.elements.profitabilityPeriod?.value
      );
    };

    filterForm.addEventListener("change", (event) => {
      const targetName = safeText(event?.target?.name);
      const previousProfitabilityPeriod = uiState.profitabilityPeriod;
      syncUiStateFromForm();
      if (
        targetName === "profitabilityPeriod" &&
        uiState.profitabilityPeriod === "custom" &&
        previousProfitabilityPeriod !== "custom"
      ) {
        uiState.profitabilityOpenCustomPicker = true;
      }
      if (
        targetName === "profitabilityPeriod" &&
        previousProfitabilityPeriod === "custom" &&
        uiState.profitabilityPeriod !== "custom" &&
        typeof window.datePicker?.close === "function"
      ) {
        window.datePicker.close();
      }
      if (targetName === "scope") {
        uiState.scopeId = "";
      }
      if (targetName === "clientId") {
        const projectList = clientProjectOptions.projectsByClient.get(uiState.clientId) || [];
        const hasProject = projectList.some((item) => safeText(item?.id) === uiState.projectId);
        if (!hasProject) {
          uiState.projectId = "";
        }
      }
      renderAnalyticsPage(options);
    });
  }

  window.analyticsFeature = {
    persistUiState: persistAnalyticsUiState,
    periodOptions: UTILIZATION_PERIOD_OPTIONS,
    periodRange: utilizationPeriodRange,
    realizationCompareByOptions,
    restoreUiState: restoreAnalyticsUiState,
    renderAnalyticsPage,
  };
})();
