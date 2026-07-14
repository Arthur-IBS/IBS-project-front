import { useState, useEffect, useRef } from "react";

const API_BASE = "http://127.0.0.1:8000/api";

const LEVELS = [
  { key: "I", label: "INFO", color: "#4fc3f7" },
  { key: "D", label: "DEBUG", color: "#81c784" },
  { key: "W", label: "WARN", color: "#ffb74d" },
  { key: "E", label: "ERROR", color: "#e57373" },
];

function parseLogLine(line) {
  const match = line.match(/\[(\d{2}\.\d{2}\.\d{4})\s(\d{2}:\d{2}:\d{2})\],\s(\w+),\s([DIWE])\s+(.*)/);
  if (!match) return { raw: line };
  return {
    date: match[1],
    time: match[2],
    thread: match[3],
    level: match[4],
    message: match[5],
  };
}

function getLevelColor(level) {
  const l = LEVELS.find(x => x.key === level);
  return l ? l.color : "#8896a5";
}

function getLevelLabel(level) {
  const map = { I: "INFO", D: "DEBUG", W: "WARN", E: "ERROR" };
  return map[level] || level;
}

export default function LogViewer({ token, onLogout }) {
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [filename, setFilename] = useState("");
  const [totalLines, setTotalLines] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [windowInfo, setWindowInfo] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [newLinesCount, setNewLinesCount] = useState(0); // show how many new lines came in

  // filters
  const [selectedApp, setSelectedApp] = useState("logs");
  const [apps, setApps] = useState([]);
  const [selectedLevels, setSelectedLevels] = useState([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");

  // export
  const [showExport, setShowExport] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const containerRef = useRef(null);
  const bottomRef = useRef(null);
  const isFirstLoad = useRef(true);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const filtersRef = useRef({ selectedApp, selectedLevels, dateFrom, dateTo, timeFrom, timeTo });
  const tokenRef = useRef(token);
  const latestTimestampRef = useRef(null); // tracks latest @timestamp for background refresh

  useEffect(() => { pageRef.current = page; }, [page]);
  useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);
  useEffect(() => { loadingMoreRef.current = loadingMore; }, [loadingMore]);
  useEffect(() => { tokenRef.current = token; }, [token]);
  useEffect(() => {
    filtersRef.current = { selectedApp, selectedLevels, dateFrom, dateTo, timeFrom, timeTo };
  }, [selectedApp, selectedLevels, dateFrom, dateTo, timeFrom, timeTo]);

  // fetch apps on load
  useEffect(() => {
    fetch(`${API_BASE}/apps/`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setApps(data);
          setSelectedApp(data[0].app_name);
        }
      })
      .catch(() => {});
  }, [token]);

  const authHeaders = () => ({
    Authorization: `Bearer ${tokenRef.current}`,
  });

  const handleUnauthorized = () => {
    setError("Session expired. Please log in again.");
    onLogout();
  };

  const buildUrl = (pageNum, filters) => {
    const { selectedApp, selectedLevels, dateFrom, dateTo, timeFrom, timeTo } = filters;
    let url = `${API_BASE}/logs/?page=${pageNum}&app=${selectedApp}`;
    if (selectedLevels.length > 0) url += `&levels=${selectedLevels.join(",")}`;
    if (dateFrom) url += `&date_from=${dateFrom}`;
    if (dateTo) url += `&date_to=${dateTo}`;
    if (timeFrom && dateFrom && dateTo) url += `&time_from=${timeFrom}`;
    if (timeTo && dateFrom && dateTo) url += `&time_to=${timeTo}`;
    return url;
  };

  const fetchLogs = async (resetPage = true) => {
    setLoading(true);
    setError(null);
    const currentPage = resetPage ? 1 : pageRef.current;
    const filters = filtersRef.current;

    try {
      const res = await fetch(buildUrl(currentPage, filters), {
        headers: authHeaders(),
      });

      if (res.status === 401) { handleUnauthorized(); return; }

      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong"); return; }

      setLines(data.lines);
      setFilename(data.filename);
      setTotalLines(data.total_lines);
      setHasMore(data.has_more);
      hasMoreRef.current = data.has_more;
      setPage(resetPage ? 1 : currentPage);
      pageRef.current = resetPage ? 1 : currentPage;
      setWindowInfo({ start: data.window_start, end: data.window_end });
      setLastRefresh(new Date());
      setNewLinesCount(0);
      isFirstLoad.current = true;

      // store latest timestamp for background refresh
      if (data.latest_timestamp) {
        latestTimestampRef.current = data.latest_timestamp;
      }
    } catch {
      setError("Could not connect to server");
    } finally {
      setLoading(false);
    }
  };

  // Silent background refresh — fetches only new lines and appends to bottom
  const fetchNewLines = async () => {
    if (!latestTimestampRef.current) return;

    const { selectedApp, selectedLevels } = filtersRef.current;
    let url = `${API_BASE}/logs/latest/?app=${selectedApp}&since=${encodeURIComponent(latestTimestampRef.current)}`;
    if (selectedLevels.length > 0) url += `&levels=${selectedLevels.join(",")}`;

    try {
      const res = await fetch(url, { headers: authHeaders() });
      if (res.status === 401) { handleUnauthorized(); return; }
      if (!res.ok) return;

      const data = await res.json();

      if (data.lines && data.lines.length > 0) {
        // Append new lines to bottom — don't touch scroll position
        setLines(prev => [...prev, ...data.lines]);
        setNewLinesCount(prev => prev + data.lines.length);
        setLastRefresh(new Date());

        // Update latest timestamp for next background refresh
        if (data.latest_timestamp) {
          latestTimestampRef.current = data.latest_timestamp;
        }
      }
    } catch {
      // Silent fail — don't show error for background refresh
    }
  };

  // Background refresh every 1 minute — silent, no scroll jump
  useEffect(() => {
    const interval = setInterval(() => {
      fetchNewLines();
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const loadMore = async () => {
    if (!hasMoreRef.current || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    const nextPage = pageRef.current + 1;
    const filters = filtersRef.current;

    try {
      const res = await fetch(buildUrl(nextPage, filters), { headers: authHeaders() });
      if (res.status === 401) { handleUnauthorized(); return; }
      const data = await res.json();
      if (!res.ok) return;

      const container = containerRef.current;
      const prevHeight = container ? container.scrollHeight : 0;

      setLines(prev => [...data.lines, ...prev]);
      setHasMore(data.has_more);
      hasMoreRef.current = data.has_more;
      setPage(nextPage);
      pageRef.current = nextPage;

      requestAnimationFrame(() => {
        if (container) container.scrollTop = container.scrollHeight - prevHeight;
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
    } catch {
      setError("Failed to load more");
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  // Scroll to bottom on first load
  useEffect(() => {
    if (lines.length > 0 && isFirstLoad.current) {
      setTimeout(() => {
        if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior: "auto" });
        isFirstLoad.current = false;
      }, 50);
    }
  }, [lines]);

  // Scroll detection for infinite scroll up
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onScroll = () => {
      if (container.scrollTop <= 100 && hasMoreRef.current && !loadingMoreRef.current) {
        loadMore();
      }
    };

    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
  }, [lines]);

  const toggleLevel = (key) => {
    setSelectedLevels(prev => prev.includes(key) ? prev.filter(l => l !== key) : [...prev, key]);
  };

  const clearFilters = () => {
    setSelectedLevels([]);
    setDateFrom("");
    setDateTo("");
    setTimeFrom("");
    setTimeTo("");
  };

  const hasActiveFilters = selectedLevels.length > 0 || dateFrom || dateTo;

  const handleExport = async () => {
    setExportError(null);
    if (!dateFrom || !dateTo) {
      setExportError("Please set a date range before exporting.");
      return;
    }
    let url = `${API_BASE}/logs/export/?app=${filtersRef.current.selectedApp}&date_from=${dateFrom}&date_to=${dateTo}`;
    if (timeFrom) url += `&time_from=${timeFrom}`;
    if (timeTo) url += `&time_to=${timeTo}`;
    if (selectedLevels.length > 0) url += `&levels=${selectedLevels.join(",")}`;

    setExporting(true);
    try {
      const res = await fetch(url, { headers: authHeaders() });
      if (res.status === 401) { handleUnauthorized(); return; }
      if (!res.ok) { const d = await res.json(); setExportError(d.error || "Export failed"); return; }
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = window.URL.createObjectURL(blob);
      a.download = `logs_${selectedApp}_${dateFrom}_to_${dateTo}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch { setExportError("Could not connect to server"); }
    finally { setExporting(false); }
  };

  const inputStyle = (active) => ({
    padding: "5px 8px", background: "#0d1219",
    border: `1px solid ${active ? "#4fc3f7" : "#1e2d3d"}`,
    color: "#c5cdd8", fontSize: "11px", fontFamily: "inherit",
    outline: "none", colorScheme: "dark",
  });

  const disabledInputStyle = {
    padding: "5px 8px", background: "#0d1219",
    border: "1px solid #111820", color: "#1a2535",
    fontSize: "11px", fontFamily: "inherit",
    outline: "none", colorScheme: "dark", cursor: "not-allowed",
  };

  const selectStyle = {
    padding: "5px 8px", background: "#0d1219",
    border: "1px solid #1e2d3d", color: "#c5cdd8",
    fontSize: "11px", fontFamily: "inherit", outline: "none",
    cursor: "pointer",
  };

  return (
    <div style={{
      height: "100vh", background: "#0b0f14", color: "#c5cdd8",
      fontFamily: "'Share Tech Mono', 'Courier New', monospace",
      display: "flex", flexDirection: "column", overflow: "hidden",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap" rel="stylesheet" />

      {/* Header */}
      <div style={{
        padding: "12px 24px", borderBottom: "1px solid #1a2030",
        background: "#0d1219", display: "flex", alignItems: "center",
        justifyContent: "space-between", flexWrap: "wrap", gap: "10px", flexShrink: 0,
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {/* Pulsing dot — always on, shows live background refresh is active */}
            <div style={{
              width: "7px", height: "7px", borderRadius: "50%",
              background: "#4fc3f7",
              boxShadow: "0 0 8px #4fc3f7",
              animation: "pulse 2s infinite",
            }} />
            <span style={{ fontSize: "16px", letterSpacing: "3px", color: "#e0e8f0" }}>
              LOG<span style={{ color: "#4fc3f7" }}>::</span>VIEWER
            </span>
            {/* Show new lines count if any came in from background refresh */}

          </div>
          <div style={{ fontSize: "10px", color: "#ffffff", marginTop: "3px", letterSpacing: "1px" }}>
            {filename ? `▸ ${filename}` : "NO FILE LOADED"}
            {windowInfo && ` · ${windowInfo.start} → ${windowInfo.end}`}
            {lastRefresh && ` · ${lastRefresh.toLocaleTimeString()}`}
            <span style={{ color: "#1a2535" }}> · auto-refresh 1min</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <button onClick={onLogout} style={{
            padding: "6px 12px", background: "transparent",
            border: "1px solid #1e2d3d", color: "#6e7681",
            cursor: "pointer", fontSize: "10px", letterSpacing: "1px", fontFamily: "inherit",
          }}>
            LOGOUT
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{
        padding: "10px 24px", borderBottom: "1px solid #1a2030",
        background: "#0a0e13", flexShrink: 0,
      }}>
        <div style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>

          {/* App dropdown */}
          <div>
            <div style={{ fontSize: "9px", color: "#ffffff", marginBottom: "4px", letterSpacing: "1px" }}>APPLICATION</div>
            <select value={selectedApp} onChange={e => setSelectedApp(e.target.value)} style={selectStyle}>
              {apps.map(app => (
                <option key={app.app_name} value={app.app_name}>
                  {app.app_name.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          {/* Level */}
          <div>
            <div style={{ fontSize: "9px", color: "#ffffff", marginBottom: "4px", letterSpacing: "1px" }}>LEVEL</div>
            <div style={{ display: "flex", gap: "5px" }}>
              {LEVELS.map(l => (
                <button key={l.key} onClick={() => toggleLevel(l.key)} style={{
                  padding: "4px 10px",
                  background: selectedLevels.includes(l.key) ? `${l.color}15` : "transparent",
                  border: `1px solid ${selectedLevels.includes(l.key) ? l.color : "#1e2d3d"}`,
                  color: selectedLevels.includes(l.key) ? l.color : "#ffffff",
                  cursor: "pointer", fontSize: "9px", letterSpacing: "1px",
                  fontFamily: "inherit", transition: "all 0.15s",
                }}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dates */}
          <div>
            <div style={{ fontSize: "9px", color: "#ffffff", marginBottom: "4px", letterSpacing: "1px" }}>DATE FROM</div>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={inputStyle(dateFrom)} />
          </div>
          <div>
            <div style={{ fontSize: "9px", color: "#ffffff", marginBottom: "4px", letterSpacing: "1px" }}>DATE TO</div>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={inputStyle(dateTo)} />
          </div>

          {/* Times */}
          <div>
            <div style={{ fontSize: "9px", color: !dateFrom || !dateTo ? "#1a2030" : "#ffffff", marginBottom: "4px", letterSpacing: "1px" }}>TIME FROM</div>
            <input type="time" value={timeFrom} onChange={e => setTimeFrom(e.target.value)}
              disabled={!dateFrom || !dateTo}
              style={!dateFrom || !dateTo ? disabledInputStyle : inputStyle(timeFrom)} />
          </div>
          <div>
            <div style={{ fontSize: "9px", color: !dateFrom || !dateTo ? "#1a2030" : "#ffffff", marginBottom: "4px", letterSpacing: "1px" }}>TIME TO</div>
            <input type="time" value={timeTo} onChange={e => setTimeTo(e.target.value)}
              disabled={!dateFrom || !dateTo}
              style={!dateFrom || !dateTo ? disabledInputStyle : inputStyle(timeTo)} />
          </div>
          {/* Actions */}
          <div style={{ display: "flex", gap: "6px" }}>
            <button onClick={() => fetchLogs(true)} style={{
              padding: "5px 14px", background: "#4fc3f7", color: "#0b0f14",
              border: "none", cursor: "pointer", fontSize: "10px",
              letterSpacing: "1px", fontFamily: "inherit", fontWeight: "bold",
            }}>APPLY</button>

            {hasActiveFilters && (
              <button onClick={clearFilters} style={{
                padding: "5px 10px", background: "transparent",
                border: "1px solid #e5737330", color: "#e57373",
                cursor: "pointer", fontSize: "10px", fontFamily: "inherit",
              }}>✕ CLEAR</button>
            )}

            <button onClick={() => { setShowExport(p => !p); setExportError(null); }} style={{
              padding: "5px 12px",
              background: showExport ? "rgba(129,199,132,0.08)" : "transparent",
              border: `1px solid ${showExport ? "#81c784" : "#1e2d3d"}`,
              color: showExport ? "#81c784" : "#ffffff",
              cursor: "pointer", fontSize: "10px", letterSpacing: "1px", fontFamily: "inherit",
            }}>↓ EXPORT CSV</button>
          </div>
        </div>

        {/* Export panel */}
        {showExport && (
          <div style={{ marginTop: "10px", padding: "12px", background: "#090d12", border: "1px solid #1a2030" }}>
            <div style={{ fontSize: "9px", color: "#ffffff", marginBottom: "8px", letterSpacing: "1px" }}>
              EXPORT USES FILTERS ABOVE — date range required
            </div>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              {!dateFrom || !dateTo ? (
                <span style={{ fontSize: "10px", color: "#e57373" }}>✗ Set DATE FROM and DATE TO to export</span>
              ) : (
                <span style={{ fontSize: "10px", color: "#81c784" }}>
                  ✓ {selectedApp.toUpperCase()} · {dateFrom} → {dateTo}
                  {timeFrom && ` · from ${timeFrom}`}{timeTo && ` to ${timeTo}`}
                  {selectedLevels.length > 0 && ` · ${selectedLevels.join(", ")}`}
                </span>
              )}
              <button onClick={handleExport} disabled={exporting} style={{
                padding: "6px 18px",
                background: exporting ? "transparent" : "#81c784",
                color: exporting ? "#81c784" : "#0b0f14",
                border: "1px solid #81c784",
                cursor: exporting ? "not-allowed" : "pointer",
                fontSize: "10px", letterSpacing: "2px", fontFamily: "inherit", fontWeight: "bold",
              }}>{exporting ? "EXPORTING..." : "↓ DOWNLOAD CSV"}</button>
            </div>
            {exportError && <div style={{ color: "#e57373", fontSize: "10px", marginTop: "6px" }}>✗ {exportError}</div>}
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div style={{
          margin: "10px 24px 0", padding: "10px 14px",
          background: "rgba(229,115,115,0.06)", border: "1px solid rgba(229,115,115,0.25)",
          color: "#e57373", fontSize: "11px", flexShrink: 0,
        }}>✗ {error}</div>
      )}

      {/* Empty state */}
      {!lines.length && !loading && !error && (
        <div style={{
          flex: 1, display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
          color: "#1e2d3d", fontSize: "11px", letterSpacing: "3px", gap: "10px",
        }}>
          <div style={{ fontSize: "36px" }}>▶</div>
          <div>PRESS FETCH TO LOAD LOGS</div>
          <div style={{ fontSize: "9px", color: "#111820" }}>
            new lines will appear automatically every 1 minute
          </div>
        </div>
      )}

      {/* Log area */}
      {lines.length > 0 && (
        <div ref={containerRef} style={{
          flex: 1, overflowY: "auto",
          scrollbarWidth: "thin", scrollbarColor: "#1e2d3d #0b0f14",
        }}>
          {loadingMore && (
            <div style={{ padding: "8px", textAlign: "center", fontSize: "10px", color: "#4fc3f7", letterSpacing: "2px" }}>
              ↑ LOADING OLDER LOGS...
            </div>
          )}
          {hasMore && !loadingMore && (
            <div style={{ padding: "5px", textAlign: "center", fontSize: "10px", color: "#1a2535" }}>
              ↑ scroll to top for older logs
            </div>
          )}
          {!hasMore && (
            <div style={{ padding: "5px", textAlign: "center", fontSize: "10px", color: "#111820" }}>
              — beginning of log —
            </div>
          )}

          {lines.map((line, i) => {
            const parsed = parseLogLine(line);
            return (
              <div key={i}
                style={{ display: "flex", borderBottom: "1px solid rgba(26,32,48,0.4)", padding: "2px 0", transition: "background 0.1s" }}
                onMouseEnter={e => e.currentTarget.style.background = "rgba(79,195,247,0.025)"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <span style={{
                  color: "#1a2535", padding: "0 12px", minWidth: "48px",
                  textAlign: "right", fontSize: "10px", flexShrink: 0,
                  userSelect: "none", paddingTop: "3px",
                }}>{i + 1}</span>

                {parsed.raw ? (
                  <span style={{ fontSize: "11px", padding: "2px 8px", color: "#ffffff", wordBreak: "break-all" }}>
                    {parsed.raw}
                  </span>
                ) : (
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", padding: "2px 8px 2px 0", alignItems: "baseline" }}>
                    <span style={{ fontSize: "10px", color: "#ffffff", flexShrink: 0 }}>[{parsed.date} {parsed.time}]</span>
                    <span style={{ fontSize: "10px", color: "#ffffff", flexShrink: 0 }}>{parsed.thread}</span>
                    <span style={{
                      fontSize: "9px", padding: "1px 6px", flexShrink: 0, letterSpacing: "1px",
                      border: `1px solid ${getLevelColor(parsed.level)}35`,
                      color: getLevelColor(parsed.level),
                      background: `${getLevelColor(parsed.level)}08`,
                    }}>{getLevelLabel(parsed.level)}</span>
                    <span style={{
                      fontSize: "12px", lineHeight: "1.5", wordBreak: "break-word",
                      color: parsed.level === 'I' ? "#4fc3f7" :
                        parsed.level === 'E' ? "#e57373" :
                        parsed.level === 'W' ? "#ffb74d" :
                        parsed.level === 'D' ? "#81c784" : "#c5cdd8",
                    }}>{parsed.message}</span>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Footer */}
      <div style={{
        padding: "5px 24px", borderTop: "1px solid #1a2030", background: "#0d1219",
        display: "flex", justifyContent: "space-between",
        fontSize: "10px", color: "#1a2535", letterSpacing: "1px", flexShrink: 0,
      }}>
        <span>PAGE {page} · {lines.length} SHOWN · {totalLines} TOTAL · {selectedApp.toUpperCase()}</span>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
