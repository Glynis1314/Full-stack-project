import React, { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Database,
  GitBranch,
  History,
  Plus,
  Settings,
  LogOut,
  User as UserIcon,
  X,
  Key,
  GitCompare
} from "lucide-react";

export default function Layout({ children, apiStatus, user, onLogout }) {
  const [collapsed, setCollapsed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const location = useLocation();

  const lastAnalysisId = localStorage.getItem("lastAnalysisId");
  const navItems = [
    { to: "/", label: "New Analysis", icon: Plus, end: true },
    { to: "/compare", label: "Compare Repos", icon: GitCompare },
    { to: "/history", label: "History", icon: History },
    { to: lastAnalysisId ? `/results/${lastAnalysisId}` : "/history", label: "Last Result", icon: GitBranch },
  ];

  useEffect(() => {
    const savedKey = localStorage.getItem("gemini_api_key") || "";
    setApiKey(savedKey);
  }, []);

  const pageName =
    location.pathname === "/"
      ? "New Analysis"
      : location.pathname.startsWith("/results")
      ? "Results"
      : location.pathname.startsWith("/compare")
      ? "Compare"
      : "History";

  const handleSaveSettings = (e) => {
    e.preventDefault();
    localStorage.setItem("gemini_api_key", apiKey.trim());
    setShowSettings(false);
  };

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
        <div className="sidebar-logo">
          <div className="logo-icon">
            <Database size={16} />
          </div>
          <div style={{ overflow: "hidden", minWidth: 0 }}>
            <div className="logo-text">CodebaseAgent</div>
            <div className="logo-sub">GitHub Analyser</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="section-title" style={{ opacity: collapsed ? 0 : 1, transition: "opacity 0.2s" }}>
            Menu
          </div>
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              title={collapsed ? label : undefined}
            >
              <Icon className="nav-icon" />
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-toggle">
          <button
            className="toggle-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main-content">
        {/* Topbar */}
        <header className="topbar" style={{ justifyContent: "space-between" }}>
          <div className="topbar-left">
            <span className="breadcrumb">
              <span>CodebaseAgent</span>
              <span style={{ color: "var(--border-light)" }}>/</span>
              <span className="breadcrumb-current">{pageName}</span>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <ApiStatusPill status={apiStatus} />

            <button
              onClick={() => setShowSettings(true)}
              style={{
                background: "var(--bg-2)",
                border: "1px solid var(--border)",
                color: "var(--text-secondary)",
                borderRadius: 8,
                width: 34,
                height: 34,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "all 0.2s"
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = "var(--text-primary)"; e.currentTarget.style.borderColor = "var(--border-light)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-secondary)"; e.currentTarget.style.borderColor = "var(--border)"; }}
              title="Settings"
            >
              <Settings size={15} />
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "4px 8px",
                background: "var(--bg-2)",
                border: "1px solid var(--border)",
                borderRadius: 20
              }}
            >
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: "var(--border-light)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-primary)"
                }}
              >
                <UserIcon size={11} />
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginRight: 4 }}>
                {user?.username}
              </span>
              <button
                onClick={onLogout}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center"
                }}
                onMouseEnter={(e) => e.currentTarget.style.color = "var(--status-failed-text)"}
                onMouseLeave={(e) => e.currentTarget.style.color = "var(--text-muted)"}
                title="Log Out"
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="page-content">{children}</main>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(0,0,0,0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            animation: "fadeIn 0.2s ease"
          }}
        >
          <div
            className="card animate-fade-in"
            style={{
              width: "100%",
              maxWidth: 460,
              padding: 24,
              border: "1px solid var(--border-light)",
              background: "var(--bg-1)",
              boxShadow: "0 20px 40px rgba(0,0,0,0.8)"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  className="icon-box"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: "var(--bg-3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  }}
                >
                  <Settings size={15} style={{ color: "var(--text-primary)" }} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Application Settings</h3>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
                onMouseEnter={(e) => e.currentTarget.style.color = "var(--text-primary)"}
                onMouseLeave={(e) => e.currentTarget.style.color = "var(--text-muted)"}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 }}>
                  Gemini API Key
                </label>
                <div style={{ position: "relative" }}>
                  <Key size={14} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input
                    type="password"
                    className="input-field"
                    style={{ paddingLeft: 38 }}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="AIzaSy..."
                  />
                </div>
                <span style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6, display: "block", lineHeight: 1.4 }}>
                  Providing a Gemini API key enables deep generative AI analysis of your repository directory, coding patterns, and hotspots. Left empty, the system will fall back to static reports.
                </span>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowSettings(false)}
                  style={{ padding: "8px 16px" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ padding: "8px 20px" }}
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ApiStatusPill({ status }) {
  const cls =
    status === "online" ? "api-pill online" : status === "offline" ? "api-pill offline" : "api-pill";
  const label =
    status === "checking" ? "Checking…" : status === "online" ? "API online" : "API offline";

  return (
    <div className={cls}>
      <span className="api-pill-dot" />
      {label}
    </div>
  );
}
