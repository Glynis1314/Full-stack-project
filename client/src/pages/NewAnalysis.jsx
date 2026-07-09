import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  CheckCircle2,
  Clock3,
  GitBranch,
  Loader2,
  Play,
  Search,
  AlertCircle
} from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import EmptyBlock from "../components/EmptyBlock";
import {
  createAnalysis,
  fetchAnalysis,
  getStreamToken
} from "../lib/api";

function isValidGithubRepoUrl(url) {
  try {
    const cleanUrl = url.trim().replace(/\/$/, "");
    const match = cleanUrl.match(/^(https?:\/\/)?(www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/);
    if (!match) return false;
    const owner = match[3];
    const repo = match[4];
    return !!(owner && repo);
  } catch (e) {
    return false;
  }
}

export default function NewAnalysis({ apiStatus, onCreated }) {
  const navigate = useNavigate();
  const [repoUrl, setRepoUrl] = useState("https://github.com/expressjs/express");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activeId, setActiveId] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [logs, setLogs] = useState([]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    
    if (!isValidGithubRepoUrl(repoUrl)) {
      setError("Please enter a valid public GitHub repository URL, e.g., https://github.com/owner/repo. Individual user/profile URLs are not supported.");
      return;
    }

    setIsSubmitting(true);
    setLogs([]);
    setAnalysis(null);

    try {
      if (apiStatus !== "online") {
        throw new Error("API is offline. Start the API and worker, then try again.");
      }
      const geminiApiKey = localStorage.getItem("gemini_api_key") || "";
      const res = await createAnalysis({ repoUrl: repoUrl.trim(), geminiApiKey });
      setActiveId(res.analysisId);
      onCreated?.(res.analysisId);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  // SSE Stream active analysis progress
  useEffect(() => {
    if (!activeId) return;

    let eventSource;
    let isCancelled = false;

    const initSSE = async () => {
      try {
        const { streamToken } = await getStreamToken();
        if (isCancelled) return;

        const apiBaseUrl = import.meta.env.VITE_API_URL || "/api";
        // Construct absolute or relative URL
        const sseUrl = `${apiBaseUrl}/analyze/${activeId}/stream?token=${streamToken}`;
        eventSource = new EventSource(sseUrl);

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            if (data.type === "init") {
              setLogs(data.logs);
            } else if (data.type === "log") {
              setLogs((prev) => {
                if (prev.some((l) => l._id === data.log._id)) return prev;
                return [...prev, data.log];
              });
            } else if (data.type === "status") {
              setAnalysis((prev) => ({
                ...(prev || {}),
                status: data.status,
                repoUrl: prev?.repoUrl || repoUrl
              }));

              if (data.status === "done") {
                setTimeout(() => {
                  eventSource.close();
                  navigate(`/results/${activeId}`);
                }, 1500);
              }
            } else if (data.type === "complete") {
              eventSource.close();
            }
          } catch (err) {
            console.error("SSE parse error:", err);
          }
        };

        eventSource.onerror = (err) => {
          console.error("SSE connection error:", err);
          eventSource.close();
        };
      } catch (err) {
        console.error("Failed to fetch stream token for SSE:", err);
      }
    };

    initSSE();

    return () => {
      isCancelled = true;
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [activeId, navigate, repoUrl]);

  const isRunning = analysis?.status === "running" || analysis?.status === "queued";
  const isDone = analysis?.status === "done";
  const isFailed = analysis?.status === "failed";

  return (
    <div className="animate-fade-in" style={{ maxWidth: 760, margin: "0 auto" }}>
      <div className="page-header">
        <h1 className="page-title">New Analysis</h1>
        <p className="page-subtitle">Paste a public GitHub repository URL to generate a full onboarding report.</p>
      </div>

      {/* API offline warning */}
      {apiStatus === "offline" && (
        <div className="warning-banner animate-fade-in" style={{ marginBottom: 20 }}>
          ⚠ API is offline — run <code>npm run dev:all</code> after MongoDB and Redis are running.
        </div>
      )}

      {/* Form card */}
      <div className="hero-card animate-fade-in-1">
        <div className="hero-header">
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                Repository Intake
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                Supports any public JavaScript or TypeScript GitHub repo
              </div>
            </div>
            <div className="icon-box" style={{ width: 40, height: 40, borderRadius: 10 }}>
              <GitBranch size={18} />
            </div>
          </div>
        </div>

        <div className="hero-body">
          <form onSubmit={handleSubmit}>
            <div style={{ position: "relative", marginBottom: 12 }}>
              <Search
                size={16}
                style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }}
              />
              <input
                className="input-field"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/org/repo"
                required
                disabled={isSubmitting || isRunning}
              />
            </div>
            <button
              type="submit"
              className="btn-primary"
              style={{ width: "100%" }}
              disabled={isSubmitting || isRunning || apiStatus !== "online"}
            >
              {isSubmitting || isRunning ? (
                <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
              ) : (
                <Play size={16} />
              )}
              {isSubmitting ? "Queuing…" : isRunning ? "Running (Streaming Logs)…" : "Start Analysis"}
            </button>
            {error && (
              <div style={{ marginTop: 12, padding: "10px 14px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, fontSize: 13, color: "var(--status-failed-text)", display: "flex", gap: 8, alignItems: "flex-start" }}>
                <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                {error}
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Progress Panel — only shows after a submission */}
      {(analysis || logs.length > 0) && (
        <div className="card animate-fade-in" style={{ marginTop: 20 }}>
          <div className="card-head">
            <div className="card-title">
              <div className="icon-box"><Activity size={14} /></div>
              Progress
            </div>
            {analysis && <StatusBadge status={analysis.status} />}
          </div>

          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 14, wordBreak: "break-all" }}>
            {analysis?.repoUrl || repoUrl}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {logs.length ? (
              logs.map((log, i) => (
                <div key={log._id || i} className="log-item">
                  <div className="log-dot" style={{ background: log.stepName === "done" ? "var(--status-done-text)" : log.stepName === "failed" ? "var(--status-failed-text)" : "var(--status-running-text)" }}>
                    <CheckCircle2 size={13} style={{ color: "#000" }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{log.stepName}</div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{log.message}</div>
                  </div>
                </div>
              ))
            ) : (
              <EmptyBlock icon={Clock3} title="Waiting for events" text="Progress logs appear here when analysis starts." />
            )}
          </div>

          {isDone && (
            <div style={{ marginTop: 16, padding: "12px 16px", background: "var(--status-done-bg)", border: "1px solid var(--status-done-border)", borderRadius: 10, fontSize: 13, color: "var(--status-done-text)", display: "flex", gap: 8, alignItems: "center" }}>
              <CheckCircle2 size={14} />
              Analysis complete — redirecting to results…
            </div>
          )}

          {isFailed && (
            <div style={{ marginTop: 16, padding: "12px 16px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 10, fontSize: 13, color: "var(--status-failed-text)", display: "flex", gap: 8, alignItems: "center" }}>
              <AlertCircle size={14} />
              Analysis failed. Check worker logs for details.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
