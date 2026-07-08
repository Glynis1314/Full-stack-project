import React, { useEffect, useState, useMemo } from "react";
import { GitCompare, AlertTriangle, ChevronRight, BarChart2, Shield, Settings } from "lucide-react";
import { fetchAnalyses, compareAnalyses, fetchQueueStats } from "../lib/api";
import EmptyBlock from "../components/EmptyBlock";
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

export default function ComparePage() {
  const [analyses, setAnalyses] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [compareData, setCompareData] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [error, setError] = useState("");
  const [queueStats, setQueueStats] = useState(null);

  const [id1, setId1] = useState("");
  const [id2, setId2] = useState("");

  useEffect(() => {
    fetchAnalyses()
      .then((res) => {
        const completed = (res.analyses || []).filter((a) => a.status === "done");
        setAnalyses(completed);
        if (completed.length >= 2) {
          setId1(completed[0]._id);
          setId2(completed[1]._id);
        }
      })
      .catch((err) => console.error("Failed to load analyses:", err))
      .finally(() => setLoadingList(false));

    fetchQueueStats()
      .then((res) => setQueueStats(res.jobCounts))
      .catch((err) => console.error("Failed to load queue stats:", err));
  }, []);

  const handleCompare = async (e) => {
    e.preventDefault();
    if (!id1 || !id2) return;
    if (id1 === id2) {
      setError("Please select two different repositories to compare.");
      return;
    }

    setError("");
    setLoadingCompare(true);
    setCompareData(null);

    try {
      const data = await compareAnalyses(id1, id2);
      setCompareData(data);
    } catch (err) {
      setError(err.message || "Failed to compare analyses.");
    } finally {
      setLoadingCompare(false);
    }
  };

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
        Loading repository checklist...
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: 1000, margin: "0 auto" }}>
      <div className="page-header" style={{ marginBottom: 16 }}>
        <h1 className="page-title">Compare Repositories</h1>
        <p className="page-subtitle">Select two previously analyzed codebases to view side-by-side metrics.</p>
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

      {analyses.length < 2 ? (
        <EmptyBlock
          icon={GitCompare}
          title="Not enough analyses"
          text="You need to scan at least two codebases successfully before you can compare them."
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Form */}
          <div className="card" style={{ padding: 20 }}>
            <form onSubmit={handleCompare} style={{ display: "flex", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 }}>
                  Repository 1
                </label>
                <select
                  value={id1}
                  onChange={(e) => setId1(e.target.value)}
                  style={{
                    width: "100%",
                    height: 38,
                    background: "var(--bg-2)",
                    border: "1px solid var(--border)",
                    color: "var(--text-primary)",
                    borderRadius: 8,
                    padding: "0 10px",
                    outline: "none"
                  }}
                >
                  {analyses.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.repoUrl.replace("https://github.com/", "")}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", height: 38, color: "var(--text-muted)" }}>
                <GitCompare size={16} />
              </div>

              <div style={{ flex: 1, minWidth: 200 }}>
                <label style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 }}>
                  Repository 2
                </label>
                <select
                  value={id2}
                  onChange={(e) => setId2(e.target.value)}
                  style={{
                    width: "100%",
                    height: 38,
                    background: "var(--bg-2)",
                    border: "1px solid var(--border)",
                    color: "var(--text-primary)",
                    borderRadius: 8,
                    padding: "0 10px",
                    outline: "none"
                  }}
                >
                  {analyses.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.repoUrl.replace("https://github.com/", "")}
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn-primary" style={{ height: 38, padding: "0 24px" }} disabled={loadingCompare}>
                {loadingCompare ? "Comparing..." : "Compare"}
              </button>
            </form>

            {error && (
              <div style={{ marginTop: 12, padding: "10px 14px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, fontSize: 12, color: "var(--status-failed-text)", display: "flex", gap: 8 }}>
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                {error}
              </div>
            )}
          </div>

          {/* Results */}
          {loadingCompare && (
            <div style={{ display: "flex", height: "30vh", alignItems: "center", justifyContent: "center", color: "var(--text-secondary)" }}>
              Computing comparative metrics...
            </div>
          )}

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
                        <td style={{ padding: "12px 16px", color: "var(--text-primary)" }}>{row.val1}</td>
                        <td style={{ padding: "12px 16px", color: "var(--text-primary)" }}>{row.val2}</td>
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
      )}
    </div>
  );
}
