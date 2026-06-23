import { useState, useEffect } from "react";
import Login from "./Login";
import LogViewer from "./LogViewer";
 
function App() {
  const [token, setToken] = useState(null);
  const [checking, setChecking] = useState(true);
 
  useEffect(() => {
    const saved = localStorage.getItem("access_token");
    if (saved) {
      setToken(saved);
    }
    setChecking(false);
  }, []);
 
  const handleLogin = (newToken) => {
    setToken(newToken);
  };
 
  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setToken(null);
  };
 
  if (checking) return null;
 
  if (!token) {
    return <Login onLogin={handleLogin} />;
  }
 
  return <LogViewer token={token} onLogout={handleLogout} />;
}
 
export default App;
 