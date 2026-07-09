import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Lock, User, AlertCircle, Play } from "lucide-react";
import { login, ensureDemoUser, fetchMe, exchangeGithubCode } from "../lib/api";

const GithubIcon = (props) => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    stroke="currentColor"
    strokeWidth="2.5"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
  </svg>
);

export default function Login({ onLoginSuccess }) {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // Handle GitHub Redirect tokens on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const err = params.get("error");

    if (code) {
      exchangeGithubCode(code)
        .then((res) => {
          const token = res.token;
          return fetchMe(token).then((userRes) => {
            localStorage.setItem("token", token);
            onLoginSuccess?.({ ...res, token });
            navigate("/");
          });
        })
        .catch((e) => {
          localStorage.removeItem("token");
          setError("Failed to authenticate session via GitHub.");
        });
    } else if (err) {
      setError(decodeURIComponent(err));
    }
  }, [navigate, onLoginSuccess]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await login(username, password);
      onLoginSuccess?.(res);
      navigate("/");
    } catch (err) {
      setError(err.message || "Failed to log in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError("");
    setDemoLoading(true);
    try {
      const res = await ensureDemoUser();
      onLoginSuccess?.(res);
      navigate("/");
    } catch (err) {
      setError(err.message || "Failed to access demo.");
    } finally {
      setDemoLoading(false);
    }
  }

  const handleGithubLogin = () => {
    const apiBaseUrl = import.meta.env.VITE_API_URL || "/api";
    window.location.href = `${apiBaseUrl}/auth/github`;
  };

  return (
    <div className="animate-fade-in" style={{ maxWidth: 420, margin: "60px auto", padding: "0 20px" }}>
      <div style={{ textAlign: "center", marginBottom: 28 }}>
        <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, margin: "0 0 6px 0" }}>Welcome Back</h2>
        <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: 0 }}>
          Log in to manage and run your codebase analyses.
        </p>
      </div>

      <div className="hero-card">
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16, padding: 4 }}>
          {error && (
            <div style={{ padding: "10px 14px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, fontSize: 12, color: "var(--status-failed-text)", display: "flex", gap: 8, alignItems: "flex-start" }}>
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              {error}
            </div>
          )}

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 }}>Username</label>
            <div style={{ position: "relative" }}>
              <User size={14} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                className="input-field"
                style={{ paddingLeft: 38 }}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
                disabled={loading || demoLoading}
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 }}>Password</label>
            <div style={{ position: "relative" }}>
              <Lock size={14} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                type="password"
                className="input-field"
                style={{ paddingLeft: 38 }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                disabled={loading || demoLoading}
              />
            </div>
          </div>

          <button type="submit" className="btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={loading || demoLoading}>
            {loading ? "Logging in..." : "Log In"}
          </button>
        </form>

        <div style={{ margin: "20px 0 16px", display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
          <span style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase" }}>or</span>
          <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button
            className="btn-secondary"
            onClick={handleGithubLogin}
            style={{ width: "100%", justifyContent: "center", gap: 8 }}
            disabled={loading || demoLoading}
          >
            <GithubIcon size={13} /> Sign in with GitHub
          </button>
          
          <button
            className="btn-secondary"
            onClick={handleDemo}
            style={{ width: "100%", justifyContent: "center", gap: 8 }}
            disabled={loading || demoLoading}
          >
            <Play size={13} /> {demoLoading ? "Loading Guest..." : "Continue as Guest"}
          </button>
        </div>
      </div>

      <div style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "var(--text-secondary)" }}>
        Don't have an account?{" "}
        <Link to="/register" style={{ color: "var(--text-primary)", fontWeight: 600, textDecoration: "underline" }}>
          Register
        </Link>
      </div>
    </div>
  );
}
