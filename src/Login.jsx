import { useState } from "react";

const API_BASE = "http://127.0.0.1:8000/api";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/token/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError("Invalid username or password");
        setLoading(false);
        return;
      }

      localStorage.setItem("access_token", data.access);
      localStorage.setItem("refresh_token", data.refresh);
      onLogin(data.access);
    } catch (err) {
      setError("Could not connect to server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      height: "100vh",
      background: "#0b0f14",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'Share Tech Mono', 'Courier New', monospace",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap" rel="stylesheet" />
      <form onSubmit={handleSubmit} style={{
        background: "#0d1219",
        border: "1px solid #1a2030",
        padding: "32px",
        width: "320px",
        display: "flex",
        flexDirection: "column",
        gap: "16px",
      }}>
        <div style={{ textAlign: "center", marginBottom: "8px" }}>
          <span style={{ fontSize: "18px", letterSpacing: "3px", color: "#e0e8f0" }}>
            LOG<span style={{ color: "#4fc3f7" }}>::</span>VIEWER
          </span>
        </div>

        <div>
          <div style={{ fontSize: "10px", color: "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>
            USERNAME
          </div>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            style={{
              width: "100%",
              padding: "8px",
              background: "#0a0e13",
              border: "1px solid #1e2d3d",
              color: "#c5cdd8",
              fontSize: "13px",
              fontFamily: "inherit",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </div>

        <div>
          <div style={{ fontSize: "10px", color: "#2a3a4a", marginBottom: "4px", letterSpacing: "1px" }}>
            PASSWORD
          </div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              width: "100%",
              padding: "8px",
              background: "#0a0e13",
              border: "1px solid #1e2d3d",
              color: "#c5cdd8",
              fontSize: "13px",
              fontFamily: "inherit",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </div>

        {error && (
          <div style={{ color: "#e57373", fontSize: "11px" }}>✗ {error}</div>
        )}

        <button type="submit" disabled={loading} style={{
          padding: "10px",
          background: loading ? "transparent" : "#4fc3f7",
          color: loading ? "#4fc3f7" : "#0b0f14",
          border: "1px solid #4fc3f7",
          cursor: loading ? "not-allowed" : "pointer",
          fontSize: "12px",
          letterSpacing: "2px",
          fontFamily: "inherit",
          fontWeight: "bold",
        }}>
          {loading ? "LOGGING IN..." : "▶ LOGIN"}
        </button>
      </form>
    </div>
  );
}
