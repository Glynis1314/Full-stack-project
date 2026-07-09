import React, { useEffect, useState, useMemo } from "react";
import {
  GitCompare,
  AlertTriangle,
  ChevronRight,
  BarChart2,
  Shield,
  Settings,
  Database,
  Sparkles,
  Loader2,
  Play,
  CheckCircle2,
  Clock3,
  AlertCircle,
  Plus,
  Check,
  Search,
  Activity
} from "lucide-react";
import { fetchAnalyses, compareAnalyses, fetchQueueStats, createAnalysis, getStreamToken } from "../lib/api";
import EmptyBlock from "../components/EmptyBlock";
import StatusBadge from "../components/StatusBadge";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from "recharts";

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

export default function ComparePage() {
  const [analyses, setAnalyses] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [compareData, setCompareData] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [error, setError] = useState("");
  const [queueStats, setQueueStats] = useState(null);

  const [id1, setId1] = useState("");
  const [id2, setId2] = useState("");

  // Select modes: "select" (dropdown) or "custom" (text url)
  const [mode1, setMode1] = useState("select");
  const [mode2, setMode2] = useState("select");

  const [customUrl1, setCustomUrl1] = useState("");
  const [customUrl2, setCustomUrl2] = useState("");

  const [checkingUrl1, setCheckingUrl1] = useState(false);
  const [checkingUrl2, setCheckingUrl2] = useState(false);

  const [analysis1, setAnalysis1] = useState(null);
  const [analysis2, setAnalysis2] = useState(null);

  const [logs1, setLogs1] = useState([]);
  const [logs2, setLogs2] = useState([]);

  const [activeSseId1, setActiveSseId1] = useState(null);
  const [activeSseId2, setActiveSseId2] = useState(null);

  const refreshAnalysesList = async () => {
    try {
      const res = await fetchAnalyses();
      const completed = (res.analyses || []).filter((a) => a.status === "done");
      setAnalyses(completed);
    } catch (err) {
      console.error("Failed to refresh analyses list:", err);
    }
  };

  useEffect(() => {
    fetchAnalyses()
      .then((res) => {
        const completed = (res.analyses || []).filter((a) => a.status === "done");
        setAnalyses(completed);
        if (completed.length >= 2) {
          setId1(completed[0]._id);
          setId2(completed[1]._id);
        } else if (completed.length === 1) {
          setId1(completed[0]._id);
        }
      })
      .catch((err) => console.error("Failed to load analyses:", err))
      .finally(() => setLoadingList(false));

    fetchQueueStats()
      .then((res) => setQueueStats(res.jobCounts))
      .catch((err) => console.error("Failed to load queue stats:", err));
  }, []);

  // For Repository 1 custom URL check
  useEffect(() => {
    if (mode1 !== "custom") {
      setAnalysis1(null);
      setLogs1([]);
      return;
    }
    
    if (!isValidGithubRepoUrl(customUrl1)) {
      setAnalysis1(null);
      setLogs1([]);
      return;
    }

    setCheckingUrl1(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetchAnalyses(customUrl1.trim());
        if (res.analyses && res.analyses.length > 0) {
          const latest = res.analyses[0];
          setAnalysis1(latest);
          if (latest.status === "running" || latest.status === "queued") {
            setActiveSseId1(latest._id);
          } else {
            setActiveSseId1(null);
          }
        } else {
          setAnalysis1({ status: "not_analyzed", repoUrl: customUrl1.trim() });
          setActiveSseId1(null);
        }
      } catch (err) {
        console.error("Error checking repo 1:", err);
      } finally {
        setCheckingUrl1(false);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [customUrl1, mode1]);

  // For Repository 2 custom URL check
  useEffect(() => {
    if (mode2 !== "custom") {
      setAnalysis2(null);
      setLogs2([]);
      return;
    }

    if (!isValidGithubRepoUrl(customUrl2)) {
      setAnalysis2(null);
      setLogs2([]);
      return;
    }

    setCheckingUrl2(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetchAnalyses(customUrl2.trim());
        if (res.analyses && res.analyses.length > 0) {
          const latest = res.analyses[0];
          setAnalysis2(latest);
          if (latest.status === "running" || latest.status === "queued") {
            setActiveSseId2(latest._id);
          } else {
            setActiveSseId2(null);
          }
        } else {
          setAnalysis2({ status: "not_analyzed", repoUrl: customUrl2.trim() });
          setActiveSseId2(null);
        }
      } catch (err) {
        console.error("Error checking repo 2:", err);
      } finally {
        setCheckingUrl2(false);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [customUrl2, mode2]);

  // SSE stream for Repository 1
  useEffect(() => {
    if (!activeSseId1) return;

    let eventSource;
    let isCancelled = false;

    const initSSE = async () => {
      try {
        const { streamToken } = await getStreamToken();
        if (isCancelled) return;

        const apiBaseUrl = import.meta.env.VITE_API_URL || "/api";
        const sseUrl = `${apiBaseUrl}/analyze/${activeSseId1}/stream?token=${streamToken}`;
        eventSource = new EventSource(sseUrl);

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "init") {
              setLogs1(data.logs);
            } else if (data.type === "log") {
              setLogs1((prev) => {
                if (prev.some((l) => l._id === data.log._id)) return prev;
                return [...prev, data.log];
              });
            } else if (data.type === "status") {
              setAnalysis1((prev) => ({
                ...(prev || {}),
                status: data.status,
                _id: activeSseId1
              }));
              if (data.status === "done") {
                setTimeout(() => {
                  eventSource.close();
                  setActiveSseId1(null);
                  refreshAnalysesList();
                }, 1500);
              }
            } else if (data.type === "complete") {
              eventSource.close();
              setActiveSseId1(null);
            }
          } catch (err) {
            console.error("SSE 1 parse error:", err);
          }
        };

        eventSource.onerror = () => {
          eventSource.close();
          setActiveSseId1(null);
        };
      } catch (err) {
        console.error("Failed to fetch stream token for SSE 1:", err);
      }
    };

    initSSE();

    return () => {
      isCancelled = true;
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [activeSseId1]);

  // SSE stream for Repository 2
  useEffect(() => {
    if (!activeSseId2) return;

    let eventSource;
    let isCancelled = false;

    const initSSE = async () => {
      try {
        const { streamToken } = await getStreamToken();
        if (isCancelled) return;

        const apiBaseUrl = import.meta.env.VITE_API_URL || "/api";
        const sseUrl = `${apiBaseUrl}/analyze/${activeSseId2}/stream?token=${streamToken}`;
        eventSource = new EventSource(sseUrl);

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "init") {
              setLogs2(data.logs);
            } else if (data.type === "log") {
              setLogs2((prev) => {
                if (prev.some((l) => l._id === data.log._id)) return prev;
                return [...prev, data.log];
              });
            } else if (data.type === "status") {
              setAnalysis2((prev) => ({
                ...(prev || {}),
                status: data.status,
                _id: activeSseId2
              }));
              if (data.status === "done") {
                setTimeout(() => {
                  eventSource.close();
                  setActiveSseId2(null);
                  refreshAnalysesList();
                }, 1500);
              }
            } else if (data.type === "complete") {
              eventSource.close();
              setActiveSseId2(null);
            }
          } catch (err) {
            console.error("SSE 2 parse error:", err);
          }
        };

        eventSource.onerror = () => {
          eventSource.close();
          setActiveSseId2(null);
        };
      } catch (err) {
        console.error("Failed to fetch stream token for SSE 2:", err);
      }
    };

    initSSE();

    return () => {
      isCancelled = true;
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [activeSseId2]);

  const handleStartAnalysis1 = async () => {
    if (!isValidGithubRepoUrl(customUrl1)) return;
    setError("");
    try {
      const geminiApiKey = localStorage.getItem("gemini_api_key") || "";
      const res = await createAnalysis({ repoUrl: customUrl1.trim(), geminiApiKey });
      setAnalysis1({ _id: res.analysisId, status: "queued", repoUrl: customUrl1.trim() });
      setLogs1([]);
      setActiveSseId1(res.analysisId);
    } catch (err) {
      setError("Failed to start analysis for Repository 1: " + err.message);
    }
  };

  const handleStartAnalysis2 = async () => {
    if (!isValidGithubRepoUrl(customUrl2)) return;
    setError("");
    try {
      const geminiApiKey = localStorage.getItem("gemini_api_key") || "";
      const res = await createAnalysis({ repoUrl: customUrl2.trim(), geminiApiKey });
      setAnalysis2({ _id: res.analysisId, status: "queued", repoUrl: customUrl2.trim() });
      setLogs2([]);
      setActiveSseId2(res.analysisId);
    } catch (err) {
      setError("Failed to start analysis for Repository 2: " + err.message);
    }
  };

  const handleCompare = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setCompareData(null);

    let targetId1 = "";
    let targetId2 = "";

    if (mode1 === "select") {
      targetId1 = id1;
    } else {
      if (!analysis1 || analysis1.status !== "done") {
        setError("Repository 1 analysis is not complete.");
        return;
      }
      targetId1 = analysis1._id;
    }

    if (mode2 === "select") {
      targetId2 = id2;
    } else {
      if (!analysis2 || analysis2.status !== "done") {
        setError("Repository 2 analysis is not complete.");
        return;
      }
      targetId2 = analysis2._id;
    }

    if (!targetId1 || !targetId2) {
      setError("Please select or enter both repositories to compare.");
      return;
    }

    if (targetId1 === targetId2) {
      setError("Please select two different repositories to compare.");
      return;
    }

    setLoadingCompare(true);
    try {
      const data = await compareAnalyses(targetId1, targetId2);
      setCompareData(data);
    } catch (err) {
      setError(err.message || "Failed to compare analyses.");
    } finally {
      setLoadingCompare(false);
    }
  };

  const isReadyToCompare = useMemo(() => {
    const r1Ready = mode1 === "select" ? !!id1 : (analysis1?.status === "done");
    const r2Ready = mode2 === "select" ? !!id2 : (analysis2?.status === "done");
    return r1Ready && r2Ready;
  }, [mode1, mode2, id1, id2, analysis1, analysis2]);

  const chartData = useMemo(() => {
    if (!compareData) return [];
    const r1 = compareData.repo1;
    const r2 = compareData.repo2;

    const name1 = r1.meta.repoUrl.split("/").pop();
    const name2 = r2.meta.repoUrl.split("/").pop();

    return [
      {
        metric: "Total Files",
        [name1]: r1.result?.dependencyGraph?.files?.length || 0,
        [name2]: r2.result?.dependencyGraph?.files?.length || 0
      },
      {
        metric: "Source Files",
        [name1]: Object.keys(r1.result?.dependencyGraph?.graph || {}).length,
        [name2]: Object.keys(r2.result?.dependencyGraph?.graph || {}).length
      },
      {
        metric: "Commits",
        [name1]: r1.result?.dependencyGraph?.commitsAnalyzed || 0,
        [name2]: r2.result?.dependencyGraph?.commitsAnalyzed || 0
      },
      {
        metric: "Vulnerabilities",
        [name1]: r1.result?.securityIssues?.length || 0,
        [name2]: r2.result?.securityIssues?.length || 0
      }
    ];
  }, [compareData]);

  if (loadingList) {
    return (
      <div style={{ display: "flex", height: "50vh", alignItems: "center", justifyContent: "center", color: "var(--text-secondary)" }}>
        <Loader2 size={24} style={{ animation: "spin 1s linear infinite", marginRight: 10 }} />
        Loading repository list...
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: 1000, margin: "0 auto" }}>
      <div className="page-header" style={{ marginBottom: 16 }}>
        <h1 className="page-title">Compare Repositories</h1>
        <p className="page-subtitle">Select recently analyzed codebases or paste custom public GitHub repositories side-by-side.</p>
      </div>

      {/* Queue Diagnostics Monitor */}
      {queueStats && (
        <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", background: "var(--bg-1)", border: "1px solid var(--border)", padding: "12px 16px", borderRadius: 10, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginRight: 8 }}>
            <Settings size={13} style={{ color: "var(--text-muted)", animation: "spin-slow 8s linear infinite" }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Redis Queue Health:</span>
          </div>
          {[
            { label: "Active", value: queueStats.active, color: "var(--status-running-text)" },
            { label: "Queued", value: queueStats.waiting + (queueStats.wait || 0), color: "var(--status-queued-text)" },
            { label: "Failed", value: queueStats.failed, color: "var(--status-failed-text)" },
            { label: "Completed", value: queueStats.completed, color: "var(--status-done-text)" }
          ].map((stat) => (
            <div key={stat.label} style={{ fontSize: 11, display: "flex", gap: 6, alignItems: "center", background: "var(--bg-2)", padding: "4px 10px", borderRadius: 6, border: "1px solid var(--border)" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: stat.color }} />
              <span style={{ color: "var(--text-secondary)" }}>{stat.label}:</span>
              <strong style={{ color: "var(--text-primary)" }}>{stat.value || 0}</strong>
            </div>
          ))}
        </div>
      )}

      {/* Dual Selector Setup */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20, marginBottom: 20 }}>
        {/* Repo 1 selector card */}
        <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>Repository 1</h3>
            <div style={{ display: "flex", background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 6, padding: 2 }}>
              <button
                onClick={() => setMode1("select")}
                style={{ fontSize: 11, padding: "4px 8px", background: mode1 === "select" ? "var(--bg-3)" : "none", color: mode1 === "select" ? "var(--text-primary)" : "var(--text-secondary)", border: "none", borderRadius: 4, cursor: "pointer", fontWeight: 600 }}
              >
                <Database size={11} style={{ display: "inline-block", marginRight: 4, marginTop: -2 }} />
                Scanned
              </button>
              <button
                onClick={() => setMode1("custom")}
                style={{ fontSize: 11, padding: "4px 8px", background: mode1 === "custom" ? "var(--bg-3)" : "none", color: mode1 === "custom" ? "var(--text-primary)" : "var(--text-secondary)", border: "none", borderRadius: 4, cursor: "pointer", fontWeight: 600 }}
              >
                <Plus size={11} style={{ display: "inline-block", marginRight: 4, marginTop: -2 }} />
                Custom URL
              </button>
            </div>
          </div>

          {mode1 === "select" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label style={{ fontSize: 11, color: "var(--text-secondary)" }}>Choose completed codebase:</label>
              {analyses.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "10px 0" }}>No completed codebases. Scan one first!</div>
              ) : (
                <select
                  value={id1}
                  onChange={(e) => setId1(e.target.value)}
                  style={{ width: "100%", height: 38, background: "var(--bg-2)", border: "1px solid var(--border)", color: "var(--text-primary)", borderRadius: 8, padding: "0 10px", outline: "none" }}
                >
                  {analyses.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.repoUrl.replace("https://github.com/", "")}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ fontSize: 11, color: "var(--text-secondary)" }}>Paste GitHub Repository URL:</label>
              <div style={{ position: "relative" }}>
                <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input
                  className="input-field"
                  style={{ paddingLeft: 34 }}
                  placeholder="https://github.com/owner/repo"
                  value={customUrl1}
                  onChange={(e) => setCustomUrl1(e.target.value)}
                  disabled={!!activeSseId1}
                />
              </div>

              {customUrl1 && !isValidGithubRepoUrl(customUrl1) && (
                <div style={{ fontSize: 11, color: "var(--status-failed-text)" }}>
                  Please enter a valid GitHub repo URL, e.g. <code>https://github.com/owner/repo</code>
                </div>
              )}

              {checkingUrl1 && (
                <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
                  <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> Checking database...
                </div>
              )}

              {!checkingUrl1 && analysis1 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>Status:</span>
                    <StatusBadge status={analysis1.status === "not_analyzed" ? "queued" : analysis1.status} />
                  </div>

                  {analysis1.status === "not_analyzed" && (
                    <button
                      className="btn-primary"
                      onClick={handleStartAnalysis1}
                      style={{ width: "100%", fontSize: 11, padding: "8px 0", justifyContent: "center" }}
                    >
                      <Play size={12} style={{ marginRight: 6 }} /> Start Intake Analysis
                    </button>
                  )}

                  {analysis1.status === "failed" && (
                    <button
                      className="btn-primary"
                      onClick={handleStartAnalysis1}
                      style={{ width: "100%", fontSize: 11, padding: "8px 0", justifyContent: "center", background: "var(--status-failed-border)" }}
                    >
                      <Play size={12} style={{ marginRight: 6 }} /> Re-run Failed Analysis
                    </button>
                  )}

                  {activeSseId1 && (
                    <div style={{ marginTop: 8, padding: 10, background: "var(--bg-0)", border: "1px solid var(--border)", borderRadius: 8, maxHeight: 110, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontSize: 9, fontWeight: 700, color: "var(--status-running-text)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
                        <Activity size={10} style={{ animation: "spin 2s linear infinite" }} /> Streaming Progress Logs
                      </div>
                      {logs1.map((log, i) => (
                        <div key={i} style={{ fontSize: 11, display: "flex", gap: 6, alignItems: "flex-start" }}>
                          <span style={{ marginTop: 5, width: 4, height: 4, borderRadius: "50%", background: log.stepName === "done" ? "var(--status-done-text)" : log.stepName === "failed" ? "var(--status-failed-text)" : "var(--status-running-text)", flexShrink: 0 }} />
                          <span style={{ color: "var(--text-secondary)" }}>{log.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {analysis1.status === "done" && (
                    <div style={{ fontSize: 11, color: "var(--status-done-text)", display: "flex", alignItems: "center", gap: 6, background: "var(--status-done-bg)", padding: "6px 10px", borderRadius: 6, border: "1px solid var(--status-done-border)" }}>
                      <Check size={12} /> Ready for Comparison
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Repo 2 selector card */}
        <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>Repository 2</h3>
            <div style={{ display: "flex", background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 6, padding: 2 }}>
              <button
                onClick={() => setMode2("select")}
                style={{ fontSize: 11, padding: "4px 8px", background: mode2 === "select" ? "var(--bg-3)" : "none", color: mode2 === "select" ? "var(--text-primary)" : "var(--text-secondary)", border: "none", borderRadius: 4, cursor: "pointer", fontWeight: 600 }}
              >
                <Database size={11} style={{ display: "inline-block", marginRight: 4, marginTop: -2 }} />
                Scanned
              </button>
              <button
                onClick={() => setMode2("custom")}
                style={{ fontSize: 11, padding: "4px 8px", background: mode2 === "custom" ? "var(--bg-3)" : "none", color: mode2 === "custom" ? "var(--text-primary)" : "var(--text-secondary)", border: "none", borderRadius: 4, cursor: "pointer", fontWeight: 600 }}
              >
                <Plus size={11} style={{ display: "inline-block", marginRight: 4, marginTop: -2 }} />
                Custom URL
              </button>
            </div>
          </div>

          {mode2 === "select" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label style={{ fontSize: 11, color: "var(--text-secondary)" }}>Choose completed codebase:</label>
              {analyses.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "10px 0" }}>No completed codebases. Scan one first!</div>
              ) : (
                <select
                  value={id2}
                  onChange={(e) => setId2(e.target.value)}
                  style={{ width: "100%", height: 38, background: "var(--bg-2)", border: "1px solid var(--border)", color: "var(--text-primary)", borderRadius: 8, padding: "0 10px", outline: "none" }}
                >
                  {analyses.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.repoUrl.replace("https://github.com/", "")}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ fontSize: 11, color: "var(--text-secondary)" }}>Paste GitHub Repository URL:</label>
              <div style={{ position: "relative" }}>
                <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input
                  className="input-field"
                  style={{ paddingLeft: 34 }}
                  placeholder="https://github.com/owner/repo"
                  value={customUrl2}
                  onChange={(e) => setCustomUrl2(e.target.value)}
                  disabled={!!activeSseId2}
                />
              </div>

              {customUrl2 && !isValidGithubRepoUrl(customUrl2) && (
                <div style={{ fontSize: 11, color: "var(--status-failed-text)" }}>
                  Please enter a valid GitHub repo URL, e.g. <code>https://github.com/owner/repo</code>
                </div>
              )}

              {checkingUrl2 && (
                <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
                  <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> Checking database...
                </div>
              )}

              {!checkingUrl2 && analysis2 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>Status:</span>
                    <StatusBadge status={analysis2.status === "not_analyzed" ? "queued" : analysis2.status} />
                  </div>

                  {analysis2.status === "not_analyzed" && (
                    <button
                      className="btn-primary"
                      onClick={handleStartAnalysis2}
                      style={{ width: "100%", fontSize: 11, padding: "8px 0", justifyContent: "center" }}
                    >
                      <Play size={12} style={{ marginRight: 6 }} /> Start Intake Analysis
                    </button>
                  )}

                  {analysis2.status === "failed" && (
                    <button
                      className="btn-primary"
                      onClick={handleStartAnalysis2}
                      style={{ width: "100%", fontSize: 11, padding: "8px 0", justifyContent: "center", background: "var(--status-failed-border)" }}
                    >
                      <Play size={12} style={{ marginRight: 6 }} /> Re-run Failed Analysis
                    </button>
                  )}

                  {activeSseId2 && (
                    <div style={{ marginTop: 8, padding: 10, background: "var(--bg-0)", border: "1px solid var(--border)", borderRadius: 8, maxHeight: 110, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontSize: 9, fontWeight: 700, color: "var(--status-running-text)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
                        <Activity size={10} style={{ animation: "spin 2s linear infinite" }} /> Streaming Progress Logs
                      </div>
                      {logs2.map((log, i) => (
                        <div key={i} style={{ fontSize: 11, display: "flex", gap: 6, alignItems: "flex-start" }}>
                          <span style={{ marginTop: 5, width: 4, height: 4, borderRadius: "50%", background: log.stepName === "done" ? "var(--status-done-text)" : log.stepName === "failed" ? "var(--status-failed-text)" : "var(--status-running-text)", flexShrink: 0 }} />
                          <span style={{ color: "var(--text-secondary)" }}>{log.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {analysis2.status === "done" && (
                    <div style={{ fontSize: 11, color: "var(--status-done-text)", display: "flex", alignItems: "center", gap: 6, background: "var(--status-done-bg)", padding: "6px 10px", borderRadius: 6, border: "1px solid var(--status-done-border)" }}>
                      <Check size={12} /> Ready for Comparison
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compare submit panel */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
        <button
          className="btn-primary"
          onClick={handleCompare}
          disabled={!isReadyToCompare || loadingCompare}
          style={{ width: "100%", maxWidth: 300, justifyContent: "center", height: 42, gap: 8, fontSize: 14 }}
        >
          {loadingCompare ? (
            <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
          ) : (
            <GitCompare size={16} />
          )}
          {loadingCompare ? "Comparing..." : "Compare Repositories"}
        </button>
      </div>

      {error && (
        <div style={{ marginBottom: 20, padding: "10px 14px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, fontSize: 12, color: "var(--status-failed-text)", display: "flex", gap: 8 }}>
          <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          {error}
        </div>
      )}

      {/* Comparison View */}
      {compareData && (
        <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Comparative Table */}
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "var(--bg-2)", borderBottom: "1px solid var(--border)" }}>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-secondary)" }}>Metric</th>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-primary)" }}>
                    {compareData.repo1.meta.repoUrl.replace("https://github.com/", "")}
                  </th>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-primary)" }}>
                    {compareData.repo2.meta.repoUrl.replace("https://github.com/", "")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: "Stack / Framework", val1: compareData.repo1.result?.dependencyGraph?.framework, val2: compareData.repo2.result?.dependencyGraph?.framework },
                  { label: "Primary Language", val1: compareData.repo1.result?.dependencyGraph?.language, val2: compareData.repo2.result?.dependencyGraph?.language },
                  { label: "Total Files", val1: compareData.repo1.result?.dependencyGraph?.files?.length || 0, val2: compareData.repo2.result?.dependencyGraph?.files?.length || 0 },
                  { label: "Source Files", val1: Object.keys(compareData.repo1.result?.dependencyGraph?.graph || {}).length, val2: Object.keys(compareData.repo2.result?.dependencyGraph?.graph || {}).length },
                  { label: "Commits Analyzed", val1: compareData.repo1.result?.dependencyGraph?.commitsAnalyzed || 0, val2: compareData.repo2.result?.dependencyGraph?.commitsAnalyzed || 0 },
                  { label: "Fragile Hotspots", val1: compareData.repo1.result?.fragileFiles?.length || 0, val2: compareData.repo2.result?.fragileFiles?.length || 0 },
                  { label: "Vulnerabilities Found", val1: compareData.repo1.result?.securityIssues?.length || 0, val2: compareData.repo2.result?.securityIssues?.length || 0 }
                ].map((row, i) => (
                  <tr key={row.label} style={{ borderBottom: "1px solid var(--border)", background: i % 2 === 0 ? "transparent" : "var(--bg-0)" }}>
                    <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-secondary)" }}>{row.label}</td>
                    <td style={{ padding: "12px 16px", color: "var(--text-primary)" }}>{row.val1 || "Unknown"}</td>
                    <td style={{ padding: "12px 16px", color: "var(--text-primary)" }}>{row.val2 || "Unknown"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Comparative Charts */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: 20 }}>
            <div className="card" style={{ padding: 20 }}>
              <h4 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 16px 0", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
                <BarChart2 size={14} style={{ color: "#38bdf8" }} /> Repository Metrics Comparison
              </h4>
              <div style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ left: -10, right: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                    <XAxis dataKey="metric" stroke="#666" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#666" tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 8, fontSize: 11 }} />
                    <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey={compareData.repo1.meta.repoUrl.split("/").pop()} fill="#38bdf8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey={compareData.repo2.meta.repoUrl.split("/").pop()} fill="#fbbf24" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Fragile hotspots contrast list */}
            <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
              <h4 style={{ fontSize: 13, fontWeight: 700, margin: 0, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
                <Shield size={14} style={{ color: "var(--status-failed-text)" }} /> High Risk Hotspots Contrast
              </h4>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, height: "100%", overflowY: "auto", maxHeight: 250 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8, borderBottom: "1px solid var(--border)", paddingBottom: 4 }}>
                    {compareData.repo1.meta.repoUrl.split("/").pop()}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {(compareData.repo1.result?.fragileFiles || []).slice(0, 4).map((f) => (
                      <div key={f.path} style={{ fontSize: 11, padding: "6px 8px", background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: 6 }}>
                        <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.path}>{f.path.split("/").pop()}</div>
                        <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 2 }}>{f.bugfixCommits} bugfixes</div>
                      </div>
                    ))}
                    {!(compareData.repo1.result?.fragileFiles?.length) && <span style={{ fontSize: 11, color: "var(--text-muted)" }}>No hotspots.</span>}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8, borderBottom: "1px solid var(--border)", paddingBottom: 4 }}>
                    {compareData.repo2.meta.repoUrl.split("/").pop()}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {(compareData.repo2.result?.fragileFiles || []).slice(0, 4).map((f) => (
                      <div key={f.path} style={{ fontSize: 11, padding: "6px 8px", background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: 6 }}>
                        <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.path}>{f.path.split("/").pop()}</div>
                        <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 2 }}>{f.bugfixCommits} bugfixes</div>
                      </div>
                    ))}
                    {!(compareData.repo2.result?.fragileFiles?.length) && <span style={{ fontSize: 11, color: "var(--text-muted)" }}>No hotspots.</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
