import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, History, RefreshCw, Search } from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import EmptyBlock from "../components/EmptyBlock";
import { fetchAnalyses } from "../lib/api";

export default function HistoryPage() {
  const navigate = useNavigate();
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  async function load() {
    setLoading(true);
    try {
      const res = await fetchAnalyses();
      setAnalyses(res.analyses);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = analyses.filter((a) => {
    const matchSearch = a.repoUrl.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === "all" || a.status === filter;
    return matchSearch && matchFilter;
  });

  return (
    <div className="animate-fade-in">
      <div className="page-header" style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 className="page-title">History</h1>
          <p className="page-subtitle">Browse all previous and running analyses.</p>
        </div>
        <button className="btn-icon" onClick={load} title="Refresh">
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Toolbar */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        {/* Search */}
        <div style={{ position: "relative", flex: "1 1 240px" }}>
          <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
          <input
            className="input-field"
            style={{ paddingLeft: 36 }}
            placeholder="Search repositories…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {/* Filter chips */}
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {["all", "done", "running", "queued", "failed"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                height: 36,
                padding: "0 14px",
                borderRadius: 8,
                border: "1px solid",
                borderColor: filter === f ? "var(--border-light)" : "var(--border)",
                background: filter === f ? "var(--bg-3)" : "var(--bg-1)",
                color: filter === f ? "var(--text-primary)" : "var(--text-secondary)",
                fontSize: 12,
                fontWeight: 500,
                cursor: "pointer",
                textTransform: "capitalize",
                transition: "all 0.15s"
              }}
            >
              {f === "all" ? "All" : f}
            </button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      {!loading && (
        <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          {[
            { label: "Total", value: analyses.length },
            { label: "Done", value: analyses.filter(a => a.status === "done").length },
            { label: "Running", value: analyses.filter(a => a.status === "running").length },
            { label: "Failed", value: analyses.filter(a => a.status === "failed").length }
          ].map(({ label, value }) => (
            <div key={label} style={{ padding: "6px 14px", background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text-secondary)" }}>
              <span style={{ color: "var(--text-primary)", fontWeight: 700, marginRight: 5 }}>{value}</span>{label}
            </div>
          ))}
        </div>
      )}

      {/* List */}
      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {[...Array(5)].map((_, i) => (
            <div key={i} className="shimmer" style={{ height: 64, borderRadius: 10, border: "1px solid var(--border)", animationDelay: `${i * 60}ms` }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyBlock
          icon={History}
          title={search || filter !== "all" ? "No matches found" : "No analyses yet"}
          text={search || filter !== "all" ? "Try a different search or filter." : "Start a new analysis to see it appear here."}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {filtered.map((a, i) => (
            <div
              key={a._id}
              className="history-row animate-fade-in"
              style={{ animationDelay: `${i * 30}ms` }}
              onClick={() => navigate(`/results/${a._id}`)}
            >
              {/* Repo name */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {a.repoUrl.replace("https://github.com/", "")}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                  {new Date(a.createdAt).toLocaleString()}
                </div>
              </div>

              {/* Status */}
              <StatusBadge status={a.status} />

              {/* Open icon */}
              <ExternalLink size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
