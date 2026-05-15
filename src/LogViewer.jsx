import { useState, useEffect, useRef } from "react";

const API_BASE = "http://127.0.0.1:8000/api";

const glitchKeyframes = `
@import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Barlow:wght@300;400;600&display=swap');

@keyframes scanline {
  0% { transform: translateY(-100%); }
  100% { transform: translateY(100vh); }
}
@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}
@keyframes fadeSlideIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(0,255,128,0.4); }
  50% { box-shadow: 0 0 0 6px rgba(0,255,128,0); }
}
@keyframes spinDot {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
`;

export default function LogViewer() {
  const [logs, setLogs] = useState(null);
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("");
  const [fetchTime, setFetchTime] = useState(null);
  const [lineCount, setLineCount] = useState(0);
  const bottomRef = useRef(null);

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    const start = Date.now();
    try {
      const res = await fetch(`${API_BASE}/logs/`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const data = await res.json();
      setLogs(data.content);
      setFilename(data.filename);
      setLineCount(data.content.split("\n").length);
      setFetchTime(Date.now() - start);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const downloadLog = () => {
    window.open(`${API_BASE}/logs/download/`, "_blank");
  };

  const filteredLines = logs
    ? logs.split("\n").filter((line) =>
        filter ? line.toLowerCase().includes(filter.toLowerCase()) : true
      )
    : [];

  const getLineColor = (line) => {
    const l = line.toLowerCase();
    if (l.includes("error") || l.includes("fail") || l.includes("critical"))
      return "#ff4d6d";
    if (l.includes("warn")) return "#ffd166";
    if (l.includes("success") || l.includes("completed") || l.includes("ok"))
      return "#06d6a0";
    if (l.includes("info") || l.includes("started")) return "#90e0ef";
    return "#c9d1d9";
  };

  useEffect(() => {
    if (bottomRef.current && logs) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs]);

  return (
    <>
      <style>{glitchKeyframes}</style>
      <div style={{
        minHeight: "100vh",
        background: "#0a0c0f",
        fontFamily: "'Barlow', sans-serif",
        color: "#c9d1d9",
        position: "relative",
        overflow: "hidden",
      }}>

        {/* Scanline overlay */}
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)",
          pointerEvents: "none", zIndex: 10,
        }} />

        {/* Moving scan beam */}
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, height: "2px",
          background: "linear-gradient(90deg, transparent, rgba(0,255,128,0.15), transparent)",
          animation: "scanline 6s linear infinite",
          pointerEvents: "none", zIndex: 11,
        }} />

        <div style={{ maxWidth: "960px", margin: "0 auto", padding: "40px 24px" }}>

          {/* Header */}
          <div style={{ marginBottom: "36px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
              <div style={{
                width: "8px", height: "8px", borderRadius: "50%",
                background: "#00ff80", animation: "pulse 2s infinite",
              }} />
              <span style={{
                fontFamily: "'Share Tech Mono', monospace",
                fontSize: "11px", letterSpacing: "4px",
                color: "#00ff80", textTransform: "uppercase",
              }}>System Active</span>
            </div>
            <h1 style={{
              fontFamily: "'Share Tech Mono', monospace",
              fontSize: "clamp(24px, 4vw, 36px)",
              fontWeight: 400, margin: 0,
              color: "#e6edf3", letterSpacing: "2px",
            }}>
              LOG<span style={{ color: "#00ff80" }}>/</span>VIEWER
            </h1>
            <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#6e7681", letterSpacing: "0.5px" }}>
              Django REST API · File Stream Interface
            </p>
          </div>

          {/* Controls */}
          <div style={{
            display: "flex", flexWrap: "wrap", gap: "12px",
            marginBottom: "24px", alignItems: "center",
          }}>
            <button onClick={fetchLogs} disabled={loading} style={{
              background: loading ? "transparent" : "#00ff80",
              color: loading ? "#00ff80" : "#0a0c0f",
              border: "1px solid #00ff80",
              padding: "10px 24px",
              fontFamily: "'Share Tech Mono', monospace",
              fontSize: "13px", letterSpacing: "2px",
              cursor: loading ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              display: "flex", alignItems: "center", gap: "8px",
            }}>
              {loading ? (
                <>
                  <div style={{
                    width: "10px", height: "10px",
                    border: "2px solid #00ff80",
                    borderTopColor: "transparent",
                    borderRadius: "50%",
                    animation: "spinDot 0.7s linear infinite",
                  }} />
                  FETCHING...
                </>
              ) : "▶ FETCH LOGS"}
            </button>

            {logs && (
              <button onClick={downloadLog} style={{
                background: "transparent",
                color: "#90e0ef", border: "1px solid #90e0ef",
                padding: "10px 24px",
                fontFamily: "'Share Tech Mono', monospace",
                fontSize: "13px", letterSpacing: "2px",
                cursor: "pointer", transition: "all 0.2s",
              }}
                onMouseEnter={e => {
                  e.target.style.background = "#90e0ef";
                  e.target.style.color = "#0a0c0f";
                }}
                onMouseLeave={e => {
                  e.target.style.background = "transparent";
                  e.target.style.color = "#90e0ef";
                }}
              >
                ↓ DOWNLOAD
              </button>
            )}

            {logs && (
              <input
                type="text"
                placeholder="Filter lines..."
                value={filter}
                onChange={e => setFilter(e.target.value)}
                style={{
                  background: "#0d1117", border: "1px solid #30363d",
                  color: "#c9d1d9", padding: "10px 16px",
                  fontFamily: "'Share Tech Mono', monospace",
                  fontSize: "13px", outline: "none",
                  flex: "1", minWidth: "160px",
                  transition: "border-color 0.2s",
                }}
                onFocus={e => e.target.style.borderColor = "#00ff80"}
                onBlur={e => e.target.style.borderColor = "#30363d"}
              />
            )}
          </div>

          {/* Error */}
          {error && (
            <div style={{
              background: "rgba(255,77,109,0.08)",
              border: "1px solid rgba(255,77,109,0.4)",
              padding: "14px 18px", marginBottom: "20px",
              fontFamily: "'Share Tech Mono', monospace",
              fontSize: "13px", color: "#ff4d6d",
              animation: "fadeSlideIn 0.3s ease",
            }}>
              ✗ {error}
            </div>
          )}

          {/* Meta bar */}
          {logs && (
            <div style={{
              display: "flex", gap: "24px", flexWrap: "wrap",
              padding: "10px 16px", marginBottom: "12px",
              background: "#0d1117", border: "1px solid #21262d",
              fontFamily: "'Share Tech Mono', monospace",
              fontSize: "11px", color: "#6e7681",
              animation: "fadeSlideIn 0.3s ease",
            }}>
              <span>FILE: <span style={{ color: "#c9d1d9" }}>{filename}</span></span>
              <span>LINES: <span style={{ color: "#c9d1d9" }}>{lineCount}</span></span>
              <span>MATCHED: <span style={{ color: "#00ff80" }}>{filteredLines.length}</span></span>
              {fetchTime && <span>FETCHED IN: <span style={{ color: "#ffd166" }}>{fetchTime}ms</span></span>}
            </div>
          )}

          {/* Log output */}
          {logs && (
            <div style={{
              background: "#0d1117",
              border: "1px solid #21262d",
              borderLeft: "3px solid #00ff80",
              maxHeight: "520px", overflowY: "auto",
              animation: "fadeSlideIn 0.4s ease",
              scrollbarWidth: "thin",
              scrollbarColor: "#30363d #0d1117",
            }}>
              {filteredLines.length === 0 ? (
                <div style={{
                  padding: "40px", textAlign: "center",
                  fontFamily: "'Share Tech Mono', monospace",
                  color: "#6e7681", fontSize: "13px",
                }}>
                  No lines match "{filter}"
                </div>
              ) : (
                filteredLines.map((line, i) => (
                  <div key={i} style={{
                    display: "flex", gap: "0",
                    borderBottom: "1px solid rgba(33,38,45,0.5)",
                    transition: "background 0.15s",
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = "rgba(0,255,128,0.04)"}
                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                  >
                    <span style={{
                      fontFamily: "'Share Tech Mono', monospace",
                      fontSize: "11px", color: "#3d444d",
                      padding: "8px 14px", minWidth: "52px",
                      textAlign: "right", userSelect: "none",
                      borderRight: "1px solid #21262d",
                      flexShrink: 0,
                    }}>
                      {(i + 1).toString().padStart(3, "0")}
                    </span>
                    <span style={{
                      fontFamily: "'Share Tech Mono', monospace",
                      fontSize: "13px", padding: "8px 16px",
                      color: getLineColor(line),
                      wordBreak: "break-all", lineHeight: "1.6",
                    }}>
                      {line || <span style={{ color: "#3d444d" }}>·</span>}
                    </span>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>
          )}

          {/* Empty state */}
          {!logs && !loading && !error && (
            <div style={{
              border: "1px dashed #21262d", padding: "80px 40px",
              textAlign: "center",
            }}>
              <div style={{
                fontFamily: "'Share Tech Mono', monospace",
                fontSize: "32px", color: "#21262d", marginBottom: "12px",
              }}>▶</div>
              <p style={{
                fontFamily: "'Share Tech Mono', monospace",
                fontSize: "13px", color: "#3d444d", letterSpacing: "2px",
              }}>
                AWAITING FETCH COMMAND
              </p>
            </div>
          )}

          {/* Footer */}
          <div style={{
            marginTop: "32px", paddingTop: "16px",
            borderTop: "1px solid #21262d",
            display: "flex", justifyContent: "space-between",
            fontFamily: "'Share Tech Mono', monospace",
            fontSize: "10px", color: "#3d444d", letterSpacing: "1px",
          }}>
            <span>GET /api/logs/</span>
            <span style={{ animation: "blink 1.2s infinite" }}>█</span>
          </div>

        </div>
      </div>
    </>
  );
}
