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
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(null);

  const [selectedLevels, setSelectedLevels] = useState([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");

  const [showExport, setShowExport] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const containerRef = useRef(null);
  const bottomRef = useRef(null);
  const isFirstLoad = useRef(true);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const filtersRef = useRef({ selectedLevels, dateFrom, dateTo, timeFrom, timeTo });
  const tokenRef = useRef(token);

  useEffect(() => { pageRef.current = page; }, [page]);
  useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);
  useEffect(() => { loadingMoreRef.current = loadingMore; }, [loadingMore]);
  useEffect(() => { tokenRef.current = token; }, [token]);
  useEffect(() => {
    filtersRef.current = { selectedLevels, dateFrom, dateTo, timeFrom, timeTo };
  }, [selectedLevels, dateFrom, dateTo, timeFrom, timeTo]);

  const authHeaders = () => ({
    Authorization: `Bearer ${tokenRef.current}`,
  });

  const handleUnauthorized = () => {
    setError("Session expired. Please log in again.");
    onLogout();
  };

  const buildUrl = (pageNum, filters) => {
    const { selectedLevels, dateFrom, dateTo, timeFrom, timeTo } = filters;
    let url = `${API_BASE}/logs/?page=${pageNum}`;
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

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Something went wrong");
        return;
      }

      setLines(data.lines);
      setFilename(data.filename);
      setTotalLines(data.total_lines);
      setHasMore(data.has_more);
      setPage(resetPage ? 1 : currentPage);
      setWindowInfo({ start: data.window_start, end: data.window_end });
      setLastRefresh(new Date());
      isFirstLoad.current = true;
    } catch {
      setError("Could not connect to server");
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!hasMoreRef.current || loadingMoreRef.current) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);

    const nextPage = pageRef.current + 1;
    const filters = filtersRef.current;

    try {
      const res = await fetch(buildUrl(nextPage, filters), {
        headers: authHeaders(),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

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
        if (container) {
          container.scrollTop = container.scrollHeight - prevHeight;
        }
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
    } catch {
      setError("Failed to load more");
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (lines.length > 0 && isFirstLoad.current) {
      setTimeout(() => {
        if (bottomRef.current) {
          bottomRef.current.scrollIntoView({ behavior: "auto" });
        }
        isFirstLoad.current = false;
      }, 50);
    }
  }, [lines]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          if (container.scrollTop <= 50 && hasMoreRef.current && !loadingMoreRef.current) {
            loadMore();
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
  }, [lines]);

  // auto refresh — fetches immediately when turned on, then every 5 min
  useEffect(() => {
    if (!autoRefresh) return;

    fetchLogs(true);

    const interval = setInterval(() => fetchLogs(true), 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [autoRefresh]);

  const toggleLevel = (key) => {
    setSelectedLevels(prev =>
      prev.includes(key) ? prev.filter(l => l !== key) : [...prev, key]
    );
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
      setExportError("Please set a date range in the filters above before exporting.");
      return;
    }

    let url = `${API_BASE}/logs/export/?date_from=${dateFrom}&date_to=${dateTo}`;
    if (timeFrom) url += `&time_from=${timeFrom}`;
    if (timeTo) url += `&time_to=${timeTo}`;
    if (selectedLevels.length > 0) url += `&levels=${selectedLevels.join(",")}`;

    setExporting(true);
    try {
      const res = await fetch(url, { headers: authHeaders() });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        const data = await res.json();
        setExportError(data.error || "Export failed");
        return;
      }

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `logs_${dateFrom}_to_${dateTo}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch {
      setExportError("Could not connect to server");
    } finally {
      setExporting(false);
    }
  };

  const inputStyle = (active) => ({
    padding: "5px 8px",
    background: "#0d1219",
    border: `1px solid ${active ? "#4fc3f7" : "#1e2d3d"}`,
    color: "#c5cdd8",
    fontSize: "11px",
    fontFamily: "inherit",
    outline: "none",
    colorScheme: "dark",
  });

  const disabledInputStyle = {
    padding: "5px 8px",
    background: "#0d1219",
    border: "1px solid #111820",
    color: "#1a2535",
    fontSize: "11px",
    fontFamily: "inherit",
    outline: "none",
    colorScheme: "dark",
    cursor: "not-allowed",
  };

  return (
    <div style={{
      height: "100vh",
      background: "#0b0f14",
      color: "#c5cdd8",
      fontFamily: "'Share Tech Mono', 'Courier New', monospace",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap" rel="stylesheet" />

      <div style={{
        padding: "12px 24px",
        borderBottom: "1px solid #1a2030",
        background: "#0d1219",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "10px",
        flexShrink: 0,
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div style={{
              width: "7px", height: "7px", borderRadius: "50%",
              background: autoRefresh ? "#4fc3f7" : "#2a3a4a",
              boxShadow: autoRefresh ? "0 0 8px #4fc3f7" : "none",
              transition: "all 0.3s",
            }} />
            <span style={{ fontSize: "16px", letterSpacing: "3px", color: "#e0e8f0" }}>
              LOG<span style={{ color: "#4fc3f7" }}>::</span>VIEWER
            </span>
          </div>
          <div style={{ fontSize: "10px", color: "#2a3a4a", marginTop: "3px", letterSpacing: "1px" }}>
            {filename ? `▸ ${filename}` : "NO FILE LOADED"}
            {windowInfo && ` · ${windowInfo.start} → ${windowInfo.end}`}
            {lastRefresh && ` · ${lastRefresh.toLocaleTimeString()}`}
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <button onClick={() => setAutoRefresh(p => !p)} style={{
            padding: "6px 12px",
            background: autoRefresh ? "rgba(79,195,247,0.08)" : "transparent",
            border: `1px solid ${autoRefresh ? "#4fc3f7" : "#1e2d3d"}`,
            color: autoRefresh ? "#4fc3f7" : "#2a3a4a",
            cursor: "pointer", fontSize: "10px", letterSpacing: "1px", fontFamily: "inherit",
          }}>
            {autoRefresh ? "⟳ AUTO ON" : "⟳ AUTO OFF"}
          </button>

          <button onClick={() => fetchLogs(true)} disabled={loading} style={{
            padding: "6px 18px",
            background: loading ? "transparent" : "#4fc3f7",
            color: loading ? "#4fc3f7" : "#0b0f14",
            border: "1px solid #4fc3f7",
            cursor: loading ? "not-allowed" : "pointer",
            fontSize: "11px", letterSpacing: "2px", fontFamily: "inherit", fontWeight: "bold",
          }}>
            {loading ? "LOADING..." : "▶ FETCH"}
          </button>

          <button onClick={onLogout} style={{
            padding: "6px 12px",
            background: "transparent",
            border: "1px solid #1e2d3d",
            color: "#6e7681",
            cursor: "pointer", fontSize: "10px", letterSpacing: "1px", fontFamily: "inherit",
          }}>
            LOGOUT
          </button>
        </div>
      </div>

      <div style={{
        padding: "10px 24px",
        borderBottom: "1px solid #1a2030",
        background: "#0a0e13",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>

          <div>
            <div style={{ fontSize: "9px", color: "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>LEVEL</div>
            <div style={{ display: "flex", gap: "5px" }}>
              {LEVELS.map(l => (
                <button key={l.key} onClick={() => toggleLevel(l.key)} style={{
                  padding: "4px 10px",
                  background: selectedLevels.includes(l.key) ? `${l.color}15` : "transparent",
                  border: `1px solid ${selectedLevels.includes(l.key) ? l.color : "#1e2d3d"}`,
                  color: selectedLevels.includes(l.key) ? l.color : "#2a3a4a",
                  cursor: "pointer", fontSize: "9px", letterSpacing: "1px",
                  fontFamily: "inherit", transition: "all 0.15s",
                }}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: "9px", color: "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>DATE FROM</div>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              style={inputStyle(dateFrom)} />
          </div>

          <div>
            <div style={{ fontSize: "9px", color: "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>DATE TO</div>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              style={inputStyle(dateTo)} />
          </div>

          <div>
            <div style={{ fontSize: "9px", color: !dateFrom || !dateTo ? "#1a2030" : "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>TIME FROM</div>
            <input type="time" value={timeFrom} onChange={e => setTimeFrom(e.target.value)}
              disabled={!dateFrom || !dateTo}
              style={!dateFrom || !dateTo ? disabledInputStyle : inputStyle(timeFrom)} />
          </div>

          <div>
            <div style={{ fontSize: "9px", color: !dateFrom || !dateTo ? "#1a2030" : "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>TIME TO</div>
            <input type="time" value={timeTo} onChange={e => setTimeTo(e.target.value)}
              disabled={!dateFrom || !dateTo}
              style={!dateFrom || !dateTo ? disabledInputStyle : inputStyle(timeTo)} />
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            <button onClick={() => fetchLogs(true)} style={{
              padding: "5px 14px", background: "#4fc3f7", color: "#0b0f14",
              border: "none", cursor: "pointer", fontSize: "10px",
              letterSpacing: "1px", fontFamily: "inherit", fontWeight: "bold",
            }}>
              APPLY
            </button>

            {hasActiveFilters && (
              <button onClick={clearFilters} style={{
                padding: "5px 10px", background: "transparent",
                border: "1px solid #e5737330", color: "#e57373",
                cursor: "pointer", fontSize: "10px", fontFamily: "inherit",
              }}>
                ✕ CLEAR
              </button>
            )}

            <button onClick={() => { setShowExport(p => !p); setExportError(null); }} style={{
              padding: "5px 12px",
              background: showExport ? "rgba(129,199,132,0.08)" : "transparent",
              border: `1px solid ${showExport ? "#81c784" : "#1e2d3d"}`,
              color: showExport ? "#81c784" : "#2a3a4a",
              cursor: "pointer", fontSize: "10px", letterSpacing: "1px", fontFamily: "inherit",
            }}>
              ↓ EXPORT CSV
            </button>
          </div>
        </div>

        {showExport && (
          <div style={{
            marginTop: "10px",
            padding: "12px",
            background: "#090d12",
            border: "1px solid #1a2030",
          }}>
            <div style={{ fontSize: "9px", color: "#2a3a4a", marginBottom: "8px", letterSpacing: "1px" }}>
              EXPORT USES FILTERS ABOVE — date range is required
            </div>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              {!dateFrom || !dateTo ? (
                <span style={{ fontSize: "10px", color: "#e57373" }}>
                  ✗ Set DATE FROM and DATE TO in filters above to export
                </span>
              ) : (
                <span style={{ fontSize: "10px", color: "#81c784" }}>
                  ✓ Will export: {dateFrom} → {dateTo}
                  {timeFrom && ` · from ${timeFrom}`}
                  {timeTo && ` to ${timeTo}`}
                  {selectedLevels.length > 0 && ` · levels: ${selectedLevels.join(", ")}`}
                </span>
              )}
              <button onClick={handleExport} disabled={exporting} style={{
                padding: "6px 18px", background: exporting ? "transparent" : "#81c784",
                color: exporting ? "#81c784" : "#0b0f14",
                border: "1px solid #81c784", cursor: exporting ? "not-allowed" : "pointer", fontSize: "10px",
                letterSpacing: "2px", fontFamily: "inherit", fontWeight: "bold",
              }}>
                {exporting ? "EXPORTING..." : "↓ DOWNLOAD CSV"}
              </button>
            </div>
            {exportError && (
              <div style={{ color: "#e57373", fontSize: "10px", marginTop: "6px" }}>✗ {exportError}</div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div style={{
          margin: "10px 24px 0",
          padding: "10px 14px",
          background: "rgba(229,115,115,0.06)",
          border: "1px solid rgba(229,115,115,0.25)",
          color: "#e57373", fontSize: "11px",
          flexShrink: 0,
        }}>
          ✗ {error}
        </div>
      )}

      {!lines.length && !loading && !error && (
        <div style={{
          flex: 1, display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
          color: "#1e2d3d", fontSize: "11px", letterSpacing: "3px", gap: "10px",
        }}>
          <div style={{ fontSize: "36px" }}>▶</div>
          <div>PRESS FETCH TO LOAD LOGS</div>
          <div style={{ fontSize: "9px", color: "#111820" }}>
            use filters above to narrow results · export CSV for large ranges
          </div>
        </div>
      )}

      {lines.length > 0 && (
        <div
          ref={containerRef}
          style={{
            flex: 1,
            overflowY: "auto",
            scrollbarWidth: "thin",
            scrollbarColor: "#1e2d3d #0b0f14",
          }}
        >
          {loadingMore && (
            <div style={{ padding: "8px", textAlign: "center", fontSize: "10px", color: "#4fc3f7", letterSpacing: "2px" }}>
              ↑ LOADING OLDER LOGS...
            </div>
          )}

          {hasMore && !loadingMore && (
            <div style={{ padding: "5px", textAlign: "center", fontSize: "10px", color: "#1a2535", letterSpacing: "1px" }}>
              ↑ scroll to top for older logs
            </div>
          )}

          {!hasMore && (
            <div style={{ padding: "5px", textAlign: "center", fontSize: "10px", color: "#111820", letterSpacing: "1px" }}>
              — beginning of log —
            </div>
          )}

          {lines.map((line, i) => {
            const parsed = parseLogLine(line);
            return (
              <div key={`${page}-${i}`}
                style={{
                  display: "flex",
                  borderBottom: "1px solid rgba(26,32,48,0.4)",
                  padding: "2px 0",
                  transition: "background 0.1s",
                }}
                onMouseEnter={e => e.currentTarget.style.background = "rgba(79,195,247,0.025)"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <span style={{
                  color: "#1a2535", padding: "0 12px", minWidth: "48px",
                  textAlign: "right", fontSize: "10px", flexShrink: 0,
                  userSelect: "none", paddingTop: "3px",
                }}>
                  {i + 1}
                </span>

                {parsed.raw ? (
                  <span style={{ fontSize: "11px", padding: "2px 8px", color: "#2a3a4a", wordBreak: "break-all" }}>
                    {parsed.raw}
                  </span>
                ) : (
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", padding: "2px 8px 2px 0", alignItems: "baseline" }}>
                    <span style={{ fontSize: "10px", color: "#2a3a4a", flexShrink: 0 }}>
                      [{parsed.date} {parsed.time}]
                    </span>
                    <span style={{ fontSize: "10px", color: "#1e2d3d", flexShrink: 0 }}>
                      {parsed.thread}
                    </span>
                    <span style={{
                      fontSize: "9px", padding: "1px 6px", flexShrink: 0, letterSpacing: "1px",
                      border: `1px solid ${getLevelColor(parsed.level)}35`,
                      color: getLevelColor(parsed.level),
                      background: `${getLevelColor(parsed.level)}08`,
                    }}>
                      {getLevelLabel(parsed.level)}
                    </span>
                    <span style={{
                      fontSize: "12px", lineHeight: "1.5", wordBreak: "break-word",
                      color: parsed.level === 'I' ? "#4fc3f7" :
                             parsed.level === 'E' ? "#e57373" :
                             parsed.level === 'W' ? "#ffb74d" :
                             parsed.level === 'D' ? "#81c784" : "#c5cdd8",
                    }}>
                      {parsed.message}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}

      <div style={{
        padding: "5px 24px",
        borderTop: "1px solid #1a2030",
        background: "#0d1219",
        display: "flex",
        justifyContent: "space-between",
        fontSize: "10px",
        color: "#1a2535",
        letterSpacing: "1px",
        flexShrink: 0,
      }}>
        <span>GET /api/logs/ · GET /api/logs/export/ · POST|PUT /api/config/</span>
        <span>PAGE {page} · {lines.length} SHOWN · {totalLines} TOTAL</span>
      </div>
    </div>
  );
}
