import React, { useEffect, useMemo, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Braces,
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  Network,
  ShieldCheck,
  Search,
  X,
  ChevronLeft,
  BarChart2 as BarIcon,
  PieChart as PieIcon,
  MessageSquare,
  Terminal,
  ShieldAlert,
  HelpCircle,
  Cpu,
  Eye,
  RefreshCw,
  Play as PlayIcon,
  Pause as PauseIcon,
  GitPullRequest,
  Check,
  Pin,
  Loader2,
  Clock3
} from "lucide-react";
import { Background, Controls, MiniMap, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

// Recharts data visualization
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as ChartTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Legend,
  CartesianGrid
} from "recharts";

import Metric from "../components/Metric";
import EmptyBlock from "../components/EmptyBlock";
import StatusBadge from "../components/StatusBadge";
import {
  fetchResult,
  chatWithCodebase,
  fetchChatHistory,
  fetchFile,
  refactorFile,
  createPullRequest,
  updateChecklist,
  fetchAnalysis,
  fetchLogs,
  createAnalysis,
  getStreamToken
} from "../lib/api";

const CHART_COLORS = ["#38bdf8", "#34d399", "#fbbf24", "#c084fc", "#f87171", "#a1a1aa"];

export default function Results() {
  const { id } = useParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("report");

  // Loading/queued/failed progress state
  const [status, setStatus] = useState(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [logs, setLogs] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    setLogs([]);
    setActiveId(null);
    setStatus(null);

    fetchAnalysis(id)
      .then((res) => {
        setStatus(res.status);
        setRepoUrl(res.repoUrl);

        if (res.status === "done") {
          return fetchResult(id).then((r) => {
            setResult(r.result);
          });
        } else if (res.status === "queued" || res.status === "running") {
          setActiveId(id);
        } else if (res.status === "failed") {
          fetchLogs(id)
            .then((logRes) => setLogs(logRes.logs))
            .catch((e) => console.error("Failed to load logs:", e));
        }
      })
      .catch((err) => {
        setError(err.message || "Failed to load analysis info");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [id]);

  // SSE stream active analysis progress on Results page
  useEffect(() => {
    if (!activeId || status === "done") return;

    let eventSource;
    let isCancelled = false;

    const initSSE = async () => {
      try {
        const { streamToken } = await getStreamToken();
        if (isCancelled) return;

        const apiBaseUrl = import.meta.env.VITE_API_URL || "/api";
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
              setStatus(data.status);
              if (data.status === "done") {
                eventSource.close();
                setActiveId(null);
                setLoading(true);
                fetchResult(activeId)
                  .then((res) => {
                    setResult(res.result);
                  })
                  .catch((err) => setError(err.message))
                  .finally(() => setLoading(false));
              }
            } else if (data.type === "complete") {
              eventSource.close();
            }
          } catch (err) {
            console.error("SSE parse error on Results page:", err);
          }
        };

        eventSource.onerror = (err) => {
          console.error("SSE error on Results page:", err);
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
  }, [activeId, status]);

  const handleRetry = async () => {
    if (!repoUrl || isRetrying) return;
    setIsRetrying(true);
    setError("");
    try {
      const geminiApiKey = localStorage.getItem("gemini_api_key") || "";
      const res = await createAnalysis({ repoUrl, geminiApiKey });
      window.location.href = `/results/${res.analysisId}`;
    } catch (err) {
      setError("Failed to restart analysis: " + err.message);
      setIsRetrying(false);
    }
  };

  if (!id) {
    return <NoResultSelected />;
  }

  if (loading) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <SkeletonBlock height={100} delay={0} />
        <SkeletonBlock height={420} delay={80} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: 16 }}>
          <SkeletonBlock height={300} delay={160} />
          <SkeletonBlock height={300} delay={220} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center" }}>
        <div className="empty-icon" style={{ margin: "0 auto 16px" }}><AlertTriangle size={20} /></div>
        <div className="empty-title" style={{ fontSize: 15, marginBottom: 6 }}>Failed to load result</div>
        <div className="empty-text">{error}</div>
      </div>
    );
  }

  const isRunning = status === "running" || status === "queued";
  const isFailed = status === "failed";

  if (status && status !== "done") {
    return (
      <div className="animate-fade-in" style={{ maxWidth: 760, margin: "20px auto" }}>
        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 16, marginBottom: 20 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              {isRunning ? (
                <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
              ) : (
                <AlertTriangle size={16} style={{ color: "var(--status-failed-text)" }} />
              )}
              {isRunning ? "Analysis in Progress..." : "Analysis Failed"}
            </h2>
            <StatusBadge status={status} />
          </div>

          <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 20, wordBreak: "break-all" }}>
            <strong>Repository:</strong> {repoUrl}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {logs.length > 0 ? (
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
              <EmptyBlock icon={Clock3} title="Waiting for events" text="Logs will appear here once the analysis job updates." />
            )}
          </div>

          {isFailed && (
            <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--border)", paddingTop: 20 }}>
              <div style={{ fontSize: 13, color: "var(--status-failed-text)", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", padding: "10px 14px", borderRadius: 8 }}>
                The intake analysis job encountered an error. You can check the server logs or attempt a re-run.
              </div>
              <button
                className="btn-primary"
                onClick={handleRetry}
                disabled={isRetrying}
                style={{ alignSelf: "flex-start", padding: "8px 20px" }}
              >
                {isRetrying ? "Restarting..." : "Retry Analysis"}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <ResultContent
      result={result}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
    />
  );
}

function SkeletonBlock({ height, delay }) {
  return (
    <div
      className="shimmer"
      style={{ height, borderRadius: 12, border: "1px solid var(--border)", animationDelay: `${delay}ms` }}
    />
  );
}

function NoResultSelected() {
  const navigate = useNavigate();
  return (
    <div
      className="animate-fade-in"
      style={{
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        gap: 16,
        padding: "60px 20px"
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          background: "var(--bg-2)",
          border: "1px solid var(--border)",
          borderRadius: 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-secondary)",
          marginBottom: 8
        }}
      >
        <BookOpen size={24} />
      </div>
      <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: -0.5 }}>No report selected</h2>
      <p style={{ fontSize: 14, color: "var(--text-secondary)", maxWidth: 400, lineHeight: 1.6, margin: 0 }}>
        Run a new analysis or select a completed job from History to view its full onboarding report.
      </p>
      <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
        <button className="btn-primary" onClick={() => navigate("/")}>
          <Braces size={15} /> New Analysis
        </button>
        <button className="btn-secondary" onClick={() => navigate("/history")}>
          View History
        </button>
      </div>
    </div>
  );
}

// BFS shortest path search implementation
function findShortestPath(adjacency, start, end) {
  if (!start || !end || start === end) return null;
  if (!adjacency[start]) return null;

  const queue = [[start]];
  const visited = new Set([start]);

  while (queue.length > 0) {
    const path = queue.shift();
    const node = path[path.length - 1];

    if (node === end) {
      return path;
    }

    const neighbors = adjacency[node] || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([...path, neighbor]);
      }
    }
  }

  return null;
}

function DependencyGraph({
  graph,
  selectedNode,
  setSelectedNode,
  searchQuery,
  setSearchQuery,
  pathStart,
  setPathStart,
  pathEnd,
  setPathEnd,
  highlightedPath,
  setHighlightedPath
}) {
  const adjacency = graph?.graph || {};
  const fileNames = useMemo(() => Object.keys(adjacency), [adjacency]);
  const timeline = graph?.commitsTimeline || [];

  // Git Hotspot Time-Lapse playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [commitIdx, setCommitIdx] = useState(-1);
  const playTimer = useRef(null);

  const activeTimelineCommit = commitIdx >= 0 && commitIdx < timeline.length ? timeline[commitIdx] : null;
  const activeTimelineFiles = useMemo(() => {
    return activeTimelineCommit ? new Set(activeTimelineCommit.files) : null;
  }, [activeTimelineCommit]);

  // Handle player playback
  useEffect(() => {
    if (isPlaying) {
      playTimer.current = setInterval(() => {
        setCommitIdx((prev) => {
          if (prev >= timeline.length - 1) {
            setIsPlaying(false);
            return -1;
          }
          return prev + 1;
        });
      }, 1500);
    } else {
      if (playTimer.current) clearInterval(playTimer.current);
    }

    return () => {
      if (playTimer.current) clearInterval(playTimer.current);
    };
  }, [isPlaying, timeline.length]);

  const handlePlayToggle = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (commitIdx === -1 || commitIdx >= timeline.length - 1) {
        setCommitIdx(0);
      }
      setIsPlaying(true);
    }
  };

  const handleResetTimeline = () => {
    setIsPlaying(false);
    setCommitIdx(-1);
  };

  const { nodes, edges } = useMemo(() => {
    const nodeSubset = fileNames.slice(0, 35);
    const nodeSet = new Set(nodeSubset);

    if (selectedNode && !nodeSet.has(selectedNode)) nodeSet.add(selectedNode);
    if (pathStart && !nodeSet.has(pathStart)) nodeSet.add(pathStart);
    if (pathEnd && !nodeSet.has(pathEnd)) nodeSet.add(pathEnd);

    // Make sure timeline-active files are shown in the current window during play
    if (activeTimelineFiles) {
      activeTimelineFiles.forEach(file => {
        if (nodeSet.size < 40) nodeSet.add(file);
      });
    }

    for (const source of Array.from(nodeSet)) {
      for (const target of adjacency[source] || []) {
        if (nodeSet.size < 40) nodeSet.add(target);
      }
    }

    // BFS-based level calculation for organic hierarchical layout
    const levels = {};
    const queue = [];
    const entryPointsList = graph?.entryPoints || [];

    entryPointsList.forEach(ep => {
      if (nodeSet.has(ep)) {
        levels[ep] = 0;
        queue.push(ep);
      }
    });

    if (queue.length === 0) {
      const incomingCount = {};
      nodeSet.forEach(node => { incomingCount[node] = 0; });
      nodeSet.forEach(node => {
        (adjacency[node] || []).forEach(target => {
          if (nodeSet.has(target)) {
            incomingCount[target] = (incomingCount[target] || 0) + 1;
          }
        });
      });
      const roots = Array.from(nodeSet).filter(node => incomingCount[node] === 0);
      roots.slice(0, 5).forEach(root => {
        levels[root] = 0;
        queue.push(root);
      });
    }

    if (queue.length === 0 && nodeSet.size > 0) {
      const first = Array.from(nodeSet)[0];
      levels[first] = 0;
      queue.push(first);
    }

    while (queue.length > 0) {
      const current = queue.shift();
      const currentLevel = levels[current];
      const neighbors = adjacency[current] || [];
      for (const target of neighbors) {
        if (nodeSet.has(target) && levels[target] === undefined) {
          levels[target] = currentLevel + 1;
          queue.push(target);
        }
      }
    }

    let maxLevel = Math.max(...Object.values(levels), 0);
    nodeSet.forEach(node => {
      if (levels[node] === undefined) {
        levels[node] = maxLevel + 1;
      }
    });

    const nodesInLevel = {};
    nodeSet.forEach(node => {
      const lvl = levels[node];
      if (!nodesInLevel[lvl]) nodesInLevel[lvl] = [];
      nodesInLevel[lvl].push(node);
    });

    const nodes = Array.from(nodeSet).map((filePath, index) => {
      const isSelected = selectedNode === filePath;
      const isMatch = searchQuery ? filePath.toLowerCase().includes(searchQuery.toLowerCase()) : false;
      const isPath = highlightedPath && highlightedPath.has(filePath);
      
      // Git timeline highlighting
      const isTimelineActive = activeTimelineFiles?.has(filePath);
      const isBugfixCommit = activeTimelineCommit?.isBugfix;

      const label = filePath.split("/").slice(-2).join("/");

      let borderStyle = "1px solid var(--border)";
      let boxShadowStyle = "0 4px 12px rgba(0,0,0,0.5)";
      let colorStyle = "#f5f5f5";
      let backgroundStyle = "#111";
      let classNameStyle = "";

      if (isTimelineActive) {
        classNameStyle = "pulse-active";
        if (isBugfixCommit) {
          borderStyle = "2px solid #ef4444";
          boxShadowStyle = "0 0 20px rgba(239, 68, 68, 0.9)";
          colorStyle = "#ef4444";
          backgroundStyle = "#2e1616";
        } else {
          borderStyle = "2px solid #fbbf24";
          boxShadowStyle = "0 0 20px rgba(251, 191, 36, 0.9)";
          colorStyle = "#fbbf24";
          backgroundStyle = "#282012";
        }
      } else if (isPath) {
        borderStyle = "2px solid #34d399";
        boxShadowStyle = "0 0 15px rgba(52, 211, 153, 0.6)";
        colorStyle = "#34d399";
        backgroundStyle = "#11261a";
      } else if (isSelected) {
        borderStyle = "2px solid #fbbf24";
        boxShadowStyle = "0 0 12px rgba(251, 191, 36, 0.5)";
        colorStyle = "#fbbf24";
        backgroundStyle = "#222215";
      } else if (isMatch) {
        borderStyle = "2px solid #38bdf8";
        boxShadowStyle = "0 0 12px rgba(56, 189, 248, 0.5)";
        colorStyle = "#38bdf8";
        backgroundStyle = "#15222b";
      }

      const lvl = levels[filePath];
      const lvlIndex = nodesInLevel[lvl].indexOf(filePath);
      const x = lvl * 280 + 50;
      const y = lvlIndex * 110 + 50;

      return {
        id: filePath,
        position: { x, y },
        data: { label },
        style: {
          background: backgroundStyle,
          border: borderStyle,
          borderRadius: 8,
          color: colorStyle,
          fontSize: 10,
          fontWeight: 600,
          padding: "8px 10px",
          width: 195,
          cursor: "pointer",
          boxShadow: boxShadowStyle,
          transition: "all 0.25s ease"
        },
        className: classNameStyle
      };
    });

    const edges = [];
    for (const [source, targets] of Object.entries(adjacency)) {
      if (!nodeSet.has(source)) continue;
      for (const target of targets) {
        if (nodeSet.has(target)) {
          let isPathEdge = false;
          if (highlightedPath) {
            const arr = Array.from(highlightedPath);
            const srcIdx = arr.indexOf(source);
            if (srcIdx !== -1 && arr[srcIdx + 1] === target) {
              isPathEdge = true;
            }
          }

          const isSelectedEdge = selectedNode === source || selectedNode === target;

          edges.push({
            id: `${source}->${target}`,
            source,
            target,
            style: {
              stroke: isPathEdge ? "#34d399" : isSelectedEdge ? "#fbbf24" : "#333",
              strokeWidth: isPathEdge ? 3 : isSelectedEdge ? 2 : 1
            }
          });
        }
      }
    }

    return { nodes, edges };
  }, [fileNames, adjacency, selectedNode, searchQuery, pathStart, pathEnd, highlightedPath, activeTimelineFiles, activeTimelineCommit]);

  const handleFindPath = () => {
    if (!pathStart || !pathEnd) return;
    const path = findShortestPath(adjacency, pathStart, pathEnd);
    if (path) {
      setHighlightedPath(new Set(path));
    } else {
      alert("No import path found linking these two files.");
    }
  };

  const handleClearPath = () => {
    setPathStart("");
    setPathEnd("");
    setHighlightedPath(null);
  };

  return (
    <div className="card animate-fade-in-2" style={{ padding: 0, overflow: "hidden" }}>
      {/* Path finder toolbar */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, background: "var(--bg-2)", borderBottom: "1px solid var(--border)", padding: "8px 16px", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Pathfinder (BFS):</span>
          <select
            value={pathStart}
            onChange={(e) => setPathStart(e.target.value)}
            style={{ background: "#111", border: "1px solid var(--border)", color: "#eee", fontSize: 10, padding: 4, borderRadius: 4, width: 130 }}
          >
            <option value="">Start File</option>
            {fileNames.map(f => <option key={f} value={f}>{f.split("/").pop()}</option>)}
          </select>
          <ChevronLeft size={10} style={{ color: "var(--text-muted)", transform: "rotate(180deg)" }} />
          <select
            value={pathEnd}
            onChange={(e) => setPathEnd(e.target.value)}
            style={{ background: "#111", border: "1px solid var(--border)", color: "#eee", fontSize: 10, padding: 4, borderRadius: 4, width: 130 }}
          >
            <option value="">End File</option>
            {fileNames.map(f => <option key={f} value={f}>{f.split("/").pop()}</option>)}
          </select>
          <button className="btn-primary" onClick={handleFindPath} style={{ padding: "4px 10px", fontSize: 9 }} disabled={!pathStart || !pathEnd}>
            Find Path
          </button>
          {highlightedPath && (
            <button className="btn-secondary" onClick={handleClearPath} style={{ padding: "4px 8px", fontSize: 9 }}>
              Clear
            </button>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ position: "relative" }}>
            <Search size={12} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: "var(--bg-0)",
                border: "1px solid var(--border)",
                color: "var(--text-primary)",
                borderRadius: 6,
                fontSize: 10,
                padding: "3px 10px 3px 26px",
                width: 120,
                outline: "none"
              }}
            />
          </div>
        </div>
      </div>

      <div style={{ height: 400, background: "var(--bg-0)", position: "relative" }}>
        {nodes.length ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodeClick={(e, node) => setSelectedNode(node.id === selectedNode ? null : node.id)}
            fitView
          >
            <MiniMap pannable zoomable />
            <Controls />
            <Background color="#1f1f1f" gap={20} />
          </ReactFlow>
        ) : (
          <div style={{ padding: 24 }}>
            <EmptyBlock icon={Network} title="No graph data" text="Graph appears after a JS or TS repository finishes analysis." />
          </div>
        )}
      </div>

      {/* Git Hotspot Time-Lapse Player UI */}
      {timeline.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, background: "var(--bg-2)", borderTop: "1px solid var(--border)", padding: "10px 20px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              onClick={handlePlayToggle}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-primary)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center"
              }}
            >
              {isPlaying ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
            </button>
            <button className="btn-secondary" onClick={handleResetTimeline} style={{ fontSize: 9, padding: "3px 8px" }}>
              Reset Timeline
            </button>
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>
              Git Hotspots Player ({timeline.length} Commits)
            </span>
          </div>

          <div style={{ flex: 1, margin: "0 24px", display: "flex", alignItems: "center" }}>
            <input
              type="range"
              min="-1"
              max={timeline.length - 1}
              value={commitIdx}
              onChange={(e) => {
                setIsPlaying(false);
                setCommitIdx(Number(e.target.value));
              }}
              style={{ width: "100%", accentColor: "var(--text-primary)" }}
            />
          </div>

          {activeTimelineCommit && (
            <div style={{ fontSize: 11, color: "var(--text-secondary)", minWidth: 240, textAlign: "right" }}>
              <span style={{ color: activeTimelineCommit.isBugfix ? "#ef4444" : "var(--text-muted)", marginRight: 6, fontWeight: 700 }}>
                {activeTimelineCommit.isBugfix ? "[BUGFIX]" : "[COMMIT]"}
              </span>
              <strong>{activeTimelineCommit.author}</strong> - {new Date(activeTimelineCommit.date).toLocaleDateString()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FileInspector({ filePath, result, onClose, onViewCode }) {
  const graph = result?.dependencyGraph || {};
  const files = graph.files || [];
  
  const fileMeta = files.find(f => f.path === filePath) || {};
  const outgoing = graph.graph?.[filePath] || [];
  const incoming = Object.entries(graph.graph || {})
    .filter(([src, targets]) => targets.includes(filePath))
    .map(([src]) => src);
  
  const gitStats = result?.fragileFiles?.find(f => f.path === filePath);

  return (
    <div
      className="card animate-slide-in"
      style={{
        borderLeft: "2px solid var(--status-running-text)",
        background: "var(--bg-2)",
        padding: 20,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        height: "100%",
        maxHeight: 420,
        overflowY: "auto"
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <span style={{ fontSize: 10, textTransform: "uppercase", color: "var(--text-muted)", fontWeight: 700 }}>
            File Inspector
          </span>
          <h4 style={{ margin: "4px 0 0 0", fontSize: 14, fontWeight: 700, wordBreak: "break-all", color: "var(--text-primary)" }}>
            {filePath.split("/").pop()}
          </h4>
        </div>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
          <X size={15} />
        </button>
      </div>

      <div style={{ fontSize: 11, color: "var(--text-secondary)", wordBreak: "break-all" }}>
        {filePath}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div style={{ background: "var(--bg-3)", padding: "8px 10px", borderRadius: 8, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Size</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>
            {fileMeta.size ? `${(fileMeta.size / 1024).toFixed(1)} KB` : "N/A"}
          </div>
        </div>
        <div style={{ background: "var(--bg-3)", padding: "8px 10px", borderRadius: 8, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Type</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, textTransform: "uppercase" }}>
            {fileMeta.type || "N/A"}
          </div>
        </div>
      </div>

      <button className="btn-primary" onClick={() => onViewCode(filePath)} style={{ justifyContent: "center", gap: 6 }}>
        <Eye size={13} /> View Code Sandbox
      </button>

      {gitStats && (
        <div style={{ background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--status-failed-text)", display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
            <AlertTriangle size={13} /> Fragile Hotspot
          </div>
          <div style={{ fontSize: 11, color: "var(--text-primary)", lineHeight: 1.4 }}>
            This file has <strong>{gitStats.bugfixCommits} bugfixes</strong> in the sampled git history.
          </div>
        </div>
      )}

      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
          Imports Out ({outgoing.length})
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 100, overflowY: "auto" }}>
          {outgoing.map(o => (
            <div key={o} style={{ fontSize: 11, color: "var(--text-primary)", padding: "4px 6px", background: "var(--bg-3)", borderRadius: 4, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }} title={o}>
              {o.split("/").pop()}
            </div>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
          Imported By ({incoming.length})
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 100, overflowY: "auto" }}>
          {incoming.map(i => (
            <div key={i} style={{ fontSize: 11, color: "var(--text-primary)", padding: "4px 6px", background: "var(--bg-3)", borderRadius: 4, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }} title={i}>
              {i.split("/").pop()}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CodeSandboxModal({ filePath, result, onClose, prefilledPrompt }) {
  const [code, setCode] = useState("");
  const [refactoredCode, setRefactoredCode] = useState("");
  const [loadingCode, setLoadingCode] = useState(true);
  const [refactoring, setRefactoring] = useState(false);
  const [prompt, setPrompt] = useState(prefilledPrompt || "");
  const [error, setError] = useState("");

  // Direct GitHub write-back UI form state
  const [committing, setCommitting] = useState(false);
  const [prUrl, setPrUrl] = useState("");
  const [branchName, setBranchName] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [prTitle, setPrTitle] = useState("");

  useEffect(() => {
    setLoadingCode(true);
    setError("");
    fetchFile(result.analysisId, filePath)
      .then((res) => {
        setCode(res.content);
        const filename = filePath.split("/").pop().replace(/\.[a-zA-Z0-9]+$/, "");
        setBranchName(`codebase-buddy/refactor-${filename}`);
        setCommitMessage(`Refactor ${filePath.split("/").pop()} for clean optimization`);
        setPrTitle(`AI Refactoring: Optimization for ${filePath.split("/").pop()}`);
      })
      .catch((err) => setError("Failed to load code from repository. Private repos or branches might require OAuth setup."))
      .finally(() => setLoadingCode(false));
  }, [filePath, result.analysisId]);

  const handleRefactor = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || refactoring) return;

    setRefactoring(true);
    setError("");
    setRefactoredCode("");
    setPrUrl("");

    try {
      const apiKey = localStorage.getItem("gemini_api_key");
      const res = await refactorFile(result.analysisId, filePath, code, prompt, apiKey);
      setRefactoredCode(res.refactoredCode);
    } catch (err) {
      setError(err.message || "Failed to refactor file. Verify your Gemini API Key.");
    } finally {
      setRefactoring(false);
    }
  };

  const handleCommitPR = async (e) => {
    e.preventDefault();
    if (!refactoredCode || committing) return;

    setCommitting(true);
    setError("");

    try {
      const res = await createPullRequest(result.analysisId, filePath, refactoredCode, branchName, commitMessage, prTitle);
      setPrUrl(res.prUrl);
    } catch (err) {
      setError(err.message || "Failed to create Pull Request. Please verify GitHub permissions.");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        background: "rgba(0,0,0,0.85)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 99999,
        padding: 24,
        animation: "fadeIn 0.25s ease"
      }}
    >
      <div
        className="card animate-fade-in"
        style={{
          width: "100%",
          maxWidth: 1100,
          height: "90vh",
          display: "flex",
          flexDirection: "column",
          padding: 0,
          background: "var(--bg-1)",
          border: "1px solid var(--border-light)"
        }}
      >
        <div style={{ display: "flex", padding: "16px 20px", borderBottom: "1px solid var(--border)", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>AI Sandbox</span>
            <h3 style={{ margin: "2px 0 0 0", fontSize: 15, fontWeight: 700 }}>{filePath}</h3>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
            <X size={18} />
          </button>
        </div>

        {error && (
          <div style={{ margin: 16, padding: "10px 14px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, fontSize: 12, color: "var(--status-failed-text)" }}>
            {error}
          </div>
        )}

        {prUrl && (
          <div style={{ margin: "16px 16px 0", padding: "12px 16px", background: "var(--status-done-bg)", border: "1px solid var(--status-done-border)", borderRadius: 8, fontSize: 13, color: "var(--status-done-text)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <GitPullRequest size={15} />
              <span>Pull Request created successfully!</span>
            </div>
            <a href={prUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", color: "var(--status-done-text)", fontWeight: 700 }}>
              View PR on GitHub
            </a>
          </div>
        )}

        <div style={{ flex: 1, display: "grid", gridTemplateColumns: refactoredCode ? "1fr 1fr" : "1fr", gap: 16, padding: 16, overflow: "hidden" }}>
          {/* Left panel: original */}
          <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>Original Code</span>
            <div style={{ flex: 1, background: "#050505", borderRadius: 8, padding: 12, overflow: "auto" }}>
              {loadingCode ? (
                <div style={{ color: "var(--text-muted)", fontSize: 12 }}>Loading file content...</div>
              ) : (
                <pre style={{ margin: 0, fontSize: 11, fontFamily: "monospace", color: "#ccc", whiteSpace: "pre" }}>{code}</pre>
              )}
            </div>
          </div>

          {/* Right panel: refactored / PR commit */}
          {refactoredCode && (
            <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--status-done-text)", marginBottom: 6 }}>AI Refactored Code</span>
              <div style={{ flex: 1, background: "#050505", borderRadius: 8, padding: 12, overflow: "auto" }}>
                <pre style={{ margin: 0, fontSize: 11, fontFamily: "monospace", color: "#34d399", whiteSpace: "pre" }}>{refactoredCode}</pre>
              </div>

              {/* Commit PR Form */}
              <form onSubmit={handleCommitPR} style={{ marginTop: 12, background: "var(--bg-2)", border: "1px solid var(--border)", padding: 12, borderRadius: 8, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Commit & Submit Pull Request</div>
                <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 8 }}>
                  <input
                    className="input-field"
                    style={{ fontSize: 10, height: 28, padding: "0 8px" }}
                    placeholder="branch-name"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    required
                    disabled={committing}
                  />
                  <input
                    className="input-field"
                    style={{ fontSize: 10, height: 28, padding: "0 8px" }}
                    placeholder="PR Title"
                    value={prTitle}
                    onChange={(e) => setPrTitle(e.target.value)}
                    required
                    disabled={committing}
                  />
                </div>
                <input
                  className="input-field"
                  style={{ fontSize: 10, height: 28, padding: "0 8px" }}
                  placeholder="Commit message"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  required
                  disabled={committing}
                />
                <button type="submit" className="btn-primary" style={{ padding: "4px 0", fontSize: 11, justifyContent: "center" }} disabled={committing || !!prUrl}>
                  <GitPullRequest size={12} /> {committing ? "Submitting Commit & PR..." : prUrl ? "PR Created!" : "Push Refactoring to PR"}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Action input form */}
        {!loadingCode && (
          <form onSubmit={handleRefactor} style={{ display: "flex", gap: 12, padding: 16, borderTop: "1px solid var(--border)", background: "var(--bg-2)" }}>
            <input
              className="input-field"
              placeholder="Refactoring instructions (e.g. 'convert to async/await', 'add try catch blocks')"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
              disabled={refactoring}
            />
            <button type="submit" className="btn-primary" style={{ padding: "0 24px" }} disabled={refactoring}>
              {refactoring ? "Refactoring..." : "AI Refactor"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function AnalyticsDashboard({ result }) {
  const graph = result?.dependencyGraph || {};
  const files = graph.files || [];
  const busFactorFiles = graph.busFactorFiles || [];

  const languageData = useMemo(() => {
    const counts = {};
    files.forEach(f => {
      let ext = f.type || "other";
      if (ext === "jsx") ext = "react (jsx)";
      if (ext === "tsx") ext = "typescript (tsx)";
      if (ext === "ts") ext = "typescript";
      if (ext === "js") ext = "javascript";
      counts[ext] = (counts[ext] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a,b) => b.value - a.value);
  }, [files]);

  const churnData = useMemo(() => {
    const fragile = result?.fragileFiles || [];
    return fragile.slice(0, 7).map(f => ({
      name: f.path.split("/").pop(),
      bugfixes: f.bugfixCommits,
      authors: f.authors?.length || 0
    }));
  }, [result]);

  const sizeData = useMemo(() => {
    return [...files]
      .sort((a, b) => b.size - a.size)
      .slice(0, 8)
      .map(f => ({
        name: f.path.split("/").pop(),
        kb: Math.round(f.size / 10.24) / 100
      }));
  }, [files]);

  const ownershipData = useMemo(() => {
    const stats = graph.ownershipStats || {};
    const authorCommits = {};
    Object.values(stats).forEach(f => {
      (f.contributors || []).forEach(c => {
        authorCommits[c.author] = (authorCommits[c.author] || 0) + c.commits;
      });
    });
    return Object.entries(authorCommits)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [graph]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }} className="animate-fade-in">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 20 }}>
        {/* Languages composition */}
        <div className="card" style={{ padding: 20 }}>
          <h4 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 16px 0", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
            <PieIcon size={14} style={{ color: "#38bdf8" }} /> Codebase Language Composition
          </h4>
          <div style={{ height: 220 }}>
            {languageData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={languageData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {languageData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
                  />
                  <Legend
                    layout="horizontal"
                    verticalAlign="bottom"
                    align="center"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 10, color: "var(--text-secondary)" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--text-muted)" }}>
                No file types analyzed.
              </div>
            )}
          </div>
        </div>

        {/* Ownership share */}
        <div className="card" style={{ padding: 20 }}>
          <h4 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 16px 0", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
            <PieIcon size={14} style={{ color: "#c084fc" }} /> Author Commit Share
          </h4>
          <div style={{ height: 220 }}>
            {ownershipData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={ownershipData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {ownershipData.map((entry, index) => (
                      <Cell key={`cell-own-${index}`} fill={CHART_COLORS[(index + 3) % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
                  />
                  <Legend
                    layout="horizontal"
                    verticalAlign="bottom"
                    align="center"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 10, color: "var(--text-secondary)" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--text-muted)" }}>
                No authorship commits stats found.
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 20 }}>
        {/* Largest files */}
        <div className="card" style={{ padding: 20 }}>
          <h4 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 16px 0", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
            <BarIcon size={14} style={{ color: "#34d399" }} /> Top Largest Source Files
          </h4>
          <div style={{ height: 220 }}>
            {sizeData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sizeData} margin={{ left: -10, right: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                  <XAxis dataKey="name" stroke="#666" tick={{ fontSize: 9 }} />
                  <YAxis label={{ value: 'Size (KB)', angle: -90, position: 'insideLeft', style: { fill: '#666', fontSize: 10 } }} stroke="#666" tick={{ fontSize: 9 }} />
                  <ChartTooltip
                    contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
                  />
                  <Bar dataKey="kb" name="File Size" fill="#34d399" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--text-muted)" }}>
                No files detected.
              </div>
            )}
          </div>
        </div>

        {/* Bus Factor Alert List */}
        <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", height: 282 }}>
          <h4 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 12px 0", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={14} style={{ color: "var(--status-failed-text)" }} /> Key-Person Risk (Bus Factor = 1)
          </h4>
          <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
            {busFactorFiles.slice(0, 5).map((bf, idx) => (
              <div key={idx} style={{ padding: "8px 12px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={bf.path}>
                    {bf.path.split("/").pop()}
                  </div>
                  <div style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 2 }}>
                    Owned entirely by <strong>{bf.author}</strong> ({bf.commits} commits)
                  </div>
                </div>
                <span style={{ fontSize: 8, fontWeight: 700, background: "var(--status-failed-text)", color: "#000", padding: "1px 6px", borderRadius: 4, textTransform: "uppercase" }}>
                  Risk
                </span>
              </div>
            ))}
            {busFactorFiles.length === 0 && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: 1, textAlign: "center", color: "var(--text-muted)", gap: 6 }}>
                <Check size={18} style={{ color: "var(--status-done-text)" }} />
                <span style={{ fontSize: 11, fontWeight: 600 }}>No Bus Factor 1 Risks</span>
                <span style={{ fontSize: 10 }}>Knowledge is distributed across multiple contributors.</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hotspots chart */}
      <div className="card" style={{ padding: 20 }}>
        <h4 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 16px 0", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
          <AlertTriangle size={14} style={{ color: "#fbbf24" }} /> Hotspot Git Fragility Details
        </h4>
        <div style={{ height: 260 }}>
          {churnData.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={churnData} margin={{ left: -10, right: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                <XAxis dataKey="name" stroke="#666" tick={{ fontSize: 9 }} />
                <YAxis stroke="#666" tick={{ fontSize: 9 }} />
                <ChartTooltip
                  contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
                />
                <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="bugfixes" name="Bugfix Commits" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                <Bar dataKey="authors" name="Total Contributors" fill="#a1a1aa" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--text-muted)" }}>
              No hotspot commits found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SecurityAuditPanel({ result, onFixWithAI }) {
  const issues = result?.securityIssues || [];
  
  const highCount = issues.filter(i => i.severity === "high").length;
  const warnCount = issues.filter(i => i.severity === "warning").length;
  const infoCount = issues.filter(i => i.severity === "info").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }} className="animate-fade-in">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        <div style={{ background: "var(--bg-2)", border: "1px solid var(--border)", padding: 12, borderRadius: 10, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>High Severity</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--status-failed-text)", marginTop: 4 }}>{highCount}</div>
        </div>
        <div style={{ background: "var(--bg-2)", border: "1px solid var(--border)", padding: 12, borderRadius: 10, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Warnings</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--status-queued-text)", marginTop: 4 }}>{warnCount}</div>
        </div>
        <div style={{ background: "var(--bg-2)", border: "1px solid var(--border)", padding: 12, borderRadius: 10, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Info / System Calls</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--status-running-text)", marginTop: 4 }}>{infoCount}</div>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="card-head" style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
          <div className="card-title">
            <div className="icon-box"><ShieldAlert size={14} style={{ color: "var(--status-failed-text)" }} /></div>
            Vulnerabilities & Exposed Keys
          </div>
        </div>

        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
          {issues.map((iss, i) => (
            <div
              key={i}
              style={{
                padding: 12,
                background: iss.severity === "high" ? "var(--status-failed-bg)" : iss.severity === "warning" ? "var(--status-queued-bg)" : "var(--bg-1)",
                border: "1px solid",
                borderColor: iss.severity === "high" ? "var(--status-failed-border)" : iss.severity === "warning" ? "var(--status-queued-border)" : "var(--border)",
                borderRadius: 8,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 12
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: iss.severity === "high" ? "var(--status-failed-text)" : iss.severity === "warning" ? "var(--status-queued-text)" : "var(--text-primary)" }}>
                  {iss.rule}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4, fontFamily: "monospace" }}>
                  Evidence: {iss.evidence}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                  File: {iss.path} (Line {iss.line})
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button
                  className="btn-secondary"
                  style={{ fontSize: 10, padding: "4px 8px" }}
                  onClick={() => onFixWithAI(iss.path, `Secure the file by resolving the following vulnerability:\nRule: ${iss.rule}\nEvidence: ${iss.evidence}\nEnsure credentials are not hardcoded or hazardous code is sanitized safely.`)}
                >
                  Fix with AI
                </button>
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    padding: "2px 8px",
                    borderRadius: 4,
                    background: iss.severity === "high" ? "var(--status-failed-text)" : iss.severity === "warning" ? "var(--status-queued-text)" : "var(--status-running-text)",
                    color: "#000"
                  }}
                >
                  {iss.severity}
                </span>
              </div>
            </div>
          ))}

          {issues.length === 0 && (
            <EmptyBlock icon={CheckCircle2} title="No security risks found" text="Secrets scanning completed with no exposed credentials or warnings detected." />
          )}
        </div>
      </div>
    </div>
  );
}

function DevopsPanel({ result }) {
  const configs = result?.devopsConfigs || {};
  const [selectedConfig, setSelectedConfig] = useState("dockerfile");
  const [copied, setCopied] = useState(false);

  const activeContent =
    selectedConfig === "dockerfile"
      ? configs.dockerfile
      : selectedConfig === "compose"
      ? configs.dockerCompose
      : configs.githubActions;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeContent || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="card animate-fade-in" style={{ padding: 0, overflow: "hidden" }}>
      <div className="card-head" style={{ padding: "12px 18px", borderBottom: "1px solid var(--border)", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { id: "dockerfile", label: "Dockerfile" },
            { id: "compose", label: "docker-compose.yml" },
            { id: "actions", label: "GitHub Actions" }
          ].map(opt => (
            <button
              key={opt.id}
              onClick={() => setSelectedConfig(opt.id)}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                background: selectedConfig === opt.id ? "var(--bg-3)" : "none",
                border: "1px solid",
                borderColor: selectedConfig === opt.id ? "var(--border-light)" : "transparent",
                color: selectedConfig === opt.id ? "var(--text-primary)" : "var(--text-muted)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button className="btn-secondary" onClick={handleCopy} style={{ padding: "6px 12px", fontSize: 11 }}>
          {copied ? "Copied!" : "Copy Configuration"}
        </button>
      </div>

      <div style={{ padding: 16 }}>
        <pre className="code-block" style={{ margin: 0, overflowX: "auto", maxHeight: 380, fontSize: 12 }}>
          {activeContent || "# Configuration not available."}
        </pre>
      </div>
    </div>
  );
}

function ChatBuddyPanel({ result }) {
  const graph = result?.dependencyGraph || {};
  const fileList = graph.files || [];

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Multi-File context pinning workspace state
  const [pinnedFiles, setPinnedFiles] = useState(new Set());
  const [showWorkspace, setShowWorkspace] = useState(false);

  // Split screen code inspect state
  const [chatInspectFile, setChatInspectFile] = useState(null);
  const [chatInspectCode, setChatInspectCode] = useState("");
  const [loadingChatInspect, setLoadingChatInspect] = useState(false);

  const handleInspectChatFile = async (filePath) => {
    setChatInspectFile(filePath);
    setLoadingChatInspect(true);
    try {
      const res = await fetchFile(result.analysisId, filePath);
      setChatInspectCode(res.content);
    } catch (err) {
      setChatInspectCode("// Failed to retrieve code contents for " + filePath);
    } finally {
      setLoadingChatInspect(false);
    }
  };

  const findMentionedFiles = (text) => {
    if (!text) return [];
    const words = text.split(/[\s,`"'\(\)\[\]]+/);
    const found = new Set();
    words.forEach(word => {
      const clean = word.replace(/[:.,]$/, "").trim();
      if (clean) {
        const matching = fileList.find(
          p => p.path === clean || p.path.endsWith("/" + clean) || p.path.endsWith("\\" + clean)
        );
        if (matching) found.add(matching.path);
      }
    });
    return Array.from(found);
  };

  // Load chat history from database on mount
  useEffect(() => {
    setLoadingHistory(true);
    fetchChatHistory(result.analysisId)
      .then((res) => {
        if (res.messages && res.messages.length) {
          setMessages(res.messages);
        } else {
          setMessages([
            { role: "assistant", content: "Hi! I'm your Codebase Chat Buddy. Ask me anything about this repository's layout, entry points, design patterns, or fragile spots!" }
          ]);
        }
      })
      .catch(() => {
        setMessages([
          { role: "assistant", content: "Hi! I'm your Codebase Chat Buddy. Ask me anything about this repository's layout, entry points, design patterns, or fragile spots!" }
        ]);
      })
      .finally(() => setLoadingHistory(false));
  }, [result.analysisId]);

  const togglePin = (path) => {
    setPinnedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    setLoading(true);
    setChatError("");

    let pinnedContext = "";
    if (pinnedFiles.size > 0) {
      const fileContents = await Promise.all(
        Array.from(pinnedFiles).map(async (filePath) => {
          try {
            const res = await fetchFile(result.analysisId, filePath);
            return `// File: ${filePath}\n${res.content}`;
          } catch (e) {
            return `// File: ${filePath} (failed to read contents)`;
          }
        })
      );
      pinnedContext = `Pinned workspace context:\n${fileContents.join("\n\n")}\n\n`;
    }

    const finalUserContent = `${pinnedContext}User Question:\n${input.trim()}`;
    const userMessage = { role: "user", content: finalUserContent };
    
    const renderMessage = { role: "user", content: input.trim() };
    const updatedMessages = [...messages, renderMessage];

    setMessages(updatedMessages);
    setInput("");

    try {
      const apiKey = localStorage.getItem("gemini_api_key");
      const res = await chatWithCodebase(result.analysisId, [...messages, userMessage], apiKey);
      setMessages([...updatedMessages, { role: "assistant", content: res.reply }]);
    } catch (err) {
      setChatError(err.message || "Failed to fetch response. Make sure your Gemini API key is set in Settings.");
    } finally {
      setLoading(false);
    }
  };

  if (loadingHistory) {
    return (
      <div style={{ display: "flex", height: 200, alignItems: "center", justifyContent: "center", color: "var(--text-secondary)" }}>
        Loading conversation history...
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: chatInspectFile ? "1fr 420px" : "1fr", gap: 16 }} className="animate-fade-in">
      <div style={{ display: "grid", gridTemplateColumns: showWorkspace ? "220px 1fr" : "1fr", gap: 16 }}>
        {/* Pin Workspace sidebar */}
        {showWorkspace && (
          <div className="card" style={{ display: "flex", flexDirection: "column", padding: 12, height: 420 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12, borderBottom: "1px solid var(--border)", paddingBottom: 6 }}>
              <Pin size={13} style={{ color: "var(--status-running-text)" }} />
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>Pin Workspace</span>
            </div>
            <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
              {fileList.map((f) => {
                const isPinned = pinnedFiles.has(f.path);
                return (
                  <div
                    key={f.path}
                    onClick={() => togglePin(f.path)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 11,
                      padding: "6px 8px",
                      background: isPinned ? "var(--bg-3)" : "transparent",
                      border: "1px solid",
                      borderColor: isPinned ? "var(--border-light)" : "transparent",
                      borderRadius: 6,
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={() => {}}
                      style={{ pointerEvents: "none", accentColor: "var(--status-running-text)" }}
                    />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: isPinned ? "var(--text-primary)" : "var(--text-secondary)" }} title={f.path}>
                      {f.path.split("/").pop()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column", height: 420 }}>
          {/* Chat Header */}
          <div style={{ display: "flex", justifyContent: "space-between", background: "var(--bg-2)", borderBottom: "1px solid var(--border)", padding: "10px 16px", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <MessageSquare size={13} style={{ color: "var(--text-muted)" }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>Codebase Assistant</span>
              {pinnedFiles.size > 0 && (
                <span style={{ fontSize: 10, background: "var(--bg-3)", border: "1px solid var(--border)", padding: "1px 6px", borderRadius: 4, color: "var(--status-running-text)", fontWeight: 600 }}>
                  {pinnedFiles.size} Pinned
                </span>
              )}
            </div>
            <button
              onClick={() => setShowWorkspace(!showWorkspace)}
              className="btn-secondary"
              style={{ fontSize: 10, padding: "4px 8px" }}
            >
              {showWorkspace ? "Hide Pin" : "Pin Context"}
            </button>
          </div>

          {/* Scroll message area */}
          <div style={{ flex: 1, padding: 16, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
            {messages.map((msg, i) => {
              const mentioned = findMentionedFiles(msg.content);
              return (
                <div
                  key={i}
                  style={{
                    alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                    maxWidth: "85%",
                    padding: "10px 14px",
                    background: msg.role === "user" ? "var(--bg-3)" : "var(--bg-1)",
                    border: "1px solid",
                    borderColor: msg.role === "user" ? "var(--border-light)" : "var(--border)",
                    borderRadius: 12,
                    borderBottomRightRadius: msg.role === "user" ? 2 : 12,
                    borderBottomLeftRadius: msg.role === "assistant" ? 2 : 12
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
                    {msg.role === "user" ? "YOU" : "CHAT BUDDY"}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text-primary)", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                    {msg.content}
                  </div>
                  
                  {mentioned.length > 0 && msg.role === "assistant" && (
                    <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", borderTop: "1px solid var(--border)", paddingTop: 6 }}>
                      <span style={{ fontSize: 8, fontWeight: 700, color: "var(--text-muted)" }}>CODE SHORTCUTS:</span>
                      {mentioned.map(filePath => (
                        <button
                          key={filePath}
                          onClick={() => handleInspectChatFile(filePath)}
                          className="btn-secondary"
                          style={{ fontSize: 9, padding: "2px 6px", display: "flex", gap: 4, alignItems: "center" }}
                        >
                          <BookOpen size={10} /> {filePath.split("/").pop()}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {loading && (
              <div style={{ alignSelf: "flex-start", padding: "10px 14px", background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 12, borderBottomLeftRadius: 2 }}>
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Analyzing workspace & answering...</span>
              </div>
            )}
            {chatError && (
              <div style={{ alignSelf: "center", padding: "8px 12px", background: "var(--status-failed-bg)", border: "1px solid var(--status-failed-border)", borderRadius: 8, fontSize: 12, color: "var(--status-failed-text)", marginTop: 10 }}>
                {chatError}
              </div>
            )}
          </div>

          {/* Chat input submit */}
          <form onSubmit={handleSend} style={{ display: "flex", padding: 12, borderTop: "1px solid var(--border)", gap: 10, background: "var(--bg-2)" }}>
            <input
              className="input-field"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={pinnedFiles.size > 0 ? "Ask code-specific questions about pinned files..." : "Ask a question about this codebase..."}
              required
              disabled={loading}
              style={{ height: 38 }}
            />
            <button type="submit" className="btn-primary" style={{ padding: "0 18px", height: 38 }} disabled={loading}>
              Send
            </button>
          </form>
        </div>
      </div>

      {/* Code Inspector right-pane */}
      {chatInspectFile && (
        <div className="card animate-fade-in" style={{ display: "flex", flexDirection: "column", padding: 0, height: 420, overflow: "hidden" }}>
          <div style={{ display: "flex", justifyContent: "space-between", background: "var(--bg-2)", borderBottom: "1px solid var(--border)", padding: "10px 16px", alignItems: "center" }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Chat Inspector</span>
              <div style={{ fontSize: 11, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={chatInspectFile}>
                {chatInspectFile.split("/").pop()}
              </div>
            </div>
            <button onClick={() => setChatInspectFile(null)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
              <X size={15} />
            </button>
          </div>
          <div style={{ flex: 1, padding: 12, background: "#050505", overflow: "auto" }}>
            {loadingChatInspect ? (
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>Loading file content...</div>
            ) : (
              <pre style={{ margin: 0, fontSize: 11, fontFamily: "monospace", color: "#ccc", whiteSpace: "pre" }}>{chatInspectCode}</pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function renderInteractiveMarkdown(text, files, onFileClick) {
  if (!text) return null;
  const filePaths = new Set(files.map(f => f.path));

  // Regex to split by backticks `...`
  const parts = text.split(/(`[^`\n]+`)/g);

  return parts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      const rawContent = part.slice(1, -1);
      const cleanPath = rawContent.replace(/[:.,]$/, "").trim();

      const matchingFile = Array.from(filePaths).find(
        (p) => p === cleanPath || p.endsWith("/" + cleanPath) || p.endsWith("\\" + cleanPath)
      );

      if (matchingFile) {
        return (
          <code
            key={index}
            onClick={() => onFileClick(matchingFile)}
            style={{
              cursor: "pointer",
              color: "var(--status-running-text)",
              textDecoration: "underline",
              background: "var(--bg-3)",
              padding: "2px 6px",
              borderRadius: 4,
              fontFamily: "monospace",
              fontSize: "0.95em",
              fontWeight: 600,
              transition: "all 0.2s"
            }}
            title="Click to view file"
          >
            {rawContent}
          </code>
        );
      }
      return <code key={index} style={{ background: "var(--bg-3)", padding: "2px 6px", borderRadius: 4, fontFamily: "monospace", fontSize: "0.95em" }}>{rawContent}</code>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function ChecklistPanel({ result, onFileClick }) {
  const [checklist, setChecklist] = useState(result?.onboardingChecklist || []);
  const [newItemText, setNewItemText] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedRole, setSelectedRole] = useState("all");
  const [mentorSigned, setMentorSigned] = useState(false);

  useEffect(() => {
    if (result?.onboardingChecklist) {
      setChecklist(result.onboardingChecklist);
    }
  }, [result]);

  const filteredChecklist = useMemo(() => {
    if (selectedRole === "all") return checklist;
    return checklist.filter(item => {
      const text = item.text.toLowerCase();
      if (selectedRole === "frontend") {
        return text.includes("react") || text.includes("vite") || text.includes("style") || text.includes("ui") || text.includes("tree") || !item.isDefault;
      }
      if (selectedRole === "backend") {
        return text.includes("database") || text.includes("api") || text.includes("security") || text.includes("env") || text.includes("dependency") || !item.isDefault;
      }
      return true;
    });
  }, [checklist, selectedRole]);

  const completedCount = filteredChecklist.filter(item => item.completed).length;
  const totalCount = filteredChecklist.length;
  const percentComplete = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleToggle = async (indexInFiltered) => {
    // Map filtered index back to absolute checklist index
    const targetItem = filteredChecklist[indexInFiltered];
    const absoluteIndex = checklist.findIndex(item => item.text === targetItem.text);
    
    if (absoluteIndex === -1) return;

    const updated = checklist.map((item, idx) =>
      idx === absoluteIndex ? { ...item, completed: !item.completed } : item
    );
    setChecklist(updated);
    setSaving(true);
    try {
      await updateChecklist(result.analysisId, updated);
    } catch (err) {
      alert("Failed to save checklist state: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!newItemText.trim()) return;
    const updated = [
      ...checklist,
      { text: newItemText.trim(), completed: false, isDefault: false }
    ];
    setChecklist(updated);
    setNewItemText("");
    setSaving(true);
    try {
      await updateChecklist(result.analysisId, updated);
    } catch (err) {
      alert("Failed to add task: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (indexInFiltered) => {
    const targetItem = filteredChecklist[indexInFiltered];
    const absoluteIndex = checklist.findIndex(item => item.text === targetItem.text);
    
    if (absoluteIndex === -1) return;

    const updated = checklist.filter((_, idx) => idx !== absoluteIndex);
    setChecklist(updated);
    setSaving(true);
    try {
      await updateChecklist(result.analysisId, updated);
    } catch (err) {
      alert("Failed to delete task: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const renderTaskText = (text) => {
    const words = text.split(" ");
    const files = result?.dependencyGraph?.files || [];
    const filePaths = new Set(files.map(f => f.path));

    return words.map((word, idx) => {
      const cleanWord = word.replace(/[:.,'`]/g, "").trim();
      const matchingFile = Array.from(filePaths).find(
        p => p === cleanWord || p.endsWith("/" + cleanWord) || p.endsWith("\\" + cleanWord)
      );

      if (matchingFile) {
        return (
          <span
            key={idx}
            onClick={(e) => {
              e.stopPropagation();
              onFileClick(matchingFile);
            }}
            style={{
              color: "var(--status-running-text)",
              textDecoration: "underline",
              cursor: "pointer",
              marginLeft: 4,
              marginRight: 4,
              fontWeight: 600
            }}
            title="Click to view file in graph / sandbox"
          >
            {word}
          </span>
        );
      }
      return word + " ";
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }} className="animate-fade-in">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 20 }}>
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {/* Header & Role Switcher */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, background: "var(--bg-2)", borderBottom: "1px solid var(--border)", padding: "10px 16px", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Select Onboarding Role:</span>
              {["all", "frontend", "backend"].map(role => (
                <button
                  key={role}
                  onClick={() => setSelectedRole(role)}
                  className="btn-secondary"
                  style={{
                    fontSize: 10,
                    padding: "3px 8px",
                    background: selectedRole === role ? "var(--bg-3)" : "none",
                    borderColor: selectedRole === role ? "var(--border-light)" : "transparent"
                  }}
                >
                  {role === "all" ? "Full Stack" : role === "frontend" ? "Frontend" : "Backend / DevOps"}
                </button>
              ))}
            </div>
            {saving && <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Saving changes...</span>}
          </div>

          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            {filteredChecklist.map((item, idx) => (
              <div
                key={idx}
                onClick={() => handleToggle(idx)}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  padding: "12px 16px",
                  background: item.completed ? "var(--bg-1)" : "var(--bg-2)",
                  border: "1px solid",
                  borderColor: item.completed ? "var(--border)" : "var(--border-light)",
                  borderRadius: 10,
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={() => {}}
                  style={{ pointerEvents: "none", accentColor: "var(--status-done-text)", marginTop: 2 }}
                />
                <div style={{ flex: 1, fontSize: 13, textDecoration: item.completed ? "line-through" : "none", color: item.completed ? "var(--text-muted)" : "var(--text-primary)" }}>
                  {renderTaskText(item.text)}
                </div>
                {!item.isDefault && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteItem(idx);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--status-failed-text)",
                      cursor: "pointer",
                      padding: 2,
                      display: "flex",
                      alignItems: "center"
                    }}
                    title="Delete custom task"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}

            {totalCount === 0 && (
              <EmptyBlock icon={CheckCircle2} title="No tasks" text="No checklist tasks match the selected role filter." />
            )}
          </div>

          <form onSubmit={handleAddItem} style={{ display: "flex", gap: 12, padding: 16, borderTop: "1px solid var(--border)", background: "var(--bg-2)" }}>
            <input
              className="input-field"
              placeholder="Add a custom onboarding task (e.g. 'Sync with designer', 'Review config variables')..."
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary" style={{ padding: "0 20px" }}>
              Add Task
            </button>
          </form>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Progress Card */}
          <div className="card" style={{ padding: 20 }}>
            <h4 style={{ fontSize: 12, fontWeight: 700, margin: "0 0 12px 0", color: "var(--text-secondary)", textTransform: "uppercase" }}>
              Checklist Progress
            </h4>
            <div style={{ fontSize: 32, fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "baseline", gap: 4 }}>
              {completedCount} <span style={{ fontSize: 16, color: "var(--text-muted)", fontWeight: 500 }}>/ {totalCount} done</span>
            </div>
            <div style={{ width: "100%", height: 6, background: "var(--bg-3)", borderRadius: 3, marginTop: 16, overflow: "hidden" }}>
              <div style={{ width: `${percentComplete}%`, height: "100%", background: "var(--status-done-text)", borderRadius: 3, transition: "width 0.4s ease" }} />
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 8, textAlign: "right" }}>
              {percentComplete}% Complete
            </div>
          </div>

          {/* Mentor Sign-off Card */}
          <div className="card" style={{ padding: 20 }}>
            <h4 style={{ fontSize: 12, fontWeight: 700, margin: "0 0 12px 0", color: "var(--text-secondary)", textTransform: "uppercase" }}>
              Mentor Sign-Off
            </h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={mentorSigned}
                  onChange={(e) => setMentorSigned(e.target.checked)}
                  style={{ accentColor: "var(--status-done-text)" }}
                />
                <span>Verify onboarding completion</span>
              </label>
              {mentorSigned ? (
                <div style={{ color: "var(--status-done-text)", fontSize: 12, display: "flex", alignItems: "center", gap: 6, background: "var(--status-done-bg)", padding: 8, borderRadius: 6, border: "1px solid var(--status-done-border)" }}>
                  <Check size={14} /> Approved by Mentor
                </div>
              ) : (
                <div style={{ color: "var(--text-muted)", fontSize: 11 }}>
                  A senior engineer can review the checklist progress and mark this onboarding cohort as verified.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function generateStories(framework, language, files, entryPoints) {
  const stories = [];
  const cleanFramework = (framework || "").toLowerCase();
  const cleanLang = (language || "").toLowerCase();

  if (cleanFramework === "react" || cleanFramework === "vite" || files.some(f => f.path.endsWith("main.jsx") || f.path.endsWith("App.jsx") || f.path.endsWith("main.js") || f.path.endsWith("App.js"))) {
    stories.push({
      title: "React Application Mounting Flow",
      steps: [
        {
          title: "Vite HTML Mounting Point",
          file: files.find(f => f.path.endsWith("index.html"))?.path || "index.html",
          explanation: "This is the HTML template index page that serves as the root container. Vite parses it and dynamically embeds the scripts bundle."
        },
        {
          title: "React bundle initialization source",
          file: files.find(f => f.path.endsWith("main.jsx") || f.path.endsWith("main.js"))?.path || entryPoints[0] || "src/main.jsx",
          explanation: "Instantiates React DOM client root, hooks it to the DOM container, and renders the central App component."
        },
        {
          title: "Root Routing & Container Views",
          file: files.find(f => f.path.endsWith("App.jsx") || f.path.endsWith("App.js"))?.path || "src/App.jsx",
          explanation: "Manages react routers state, registers app endpoints, sets styles, and wraps child components with session context providers."
        }
      ]
    });
  }

  if (cleanFramework === "express" || cleanLang === "javascript" || files.some(f => f.path.includes("api/") || f.path.includes("routes"))) {
    stories.push({
      title: "Express API Controller Sequence",
      steps: [
        {
          title: "Express Server Bootstrap Setup",
          file: files.find(f => f.path.endsWith("index.js") || f.path.endsWith("server.js"))?.path || "src/api/index.js",
          explanation: "Initializes express router applications, configs headers, routes path middleware, and opens DB connections."
        },
        {
          title: "Path Routes mappings",
          file: files.find(f => f.path.includes("route"))?.path || "src/api/routes.js",
          explanation: "Declares app request controllers, token authentication check layers, and passes queries to mongoose schemas."
        },
        {
          title: "Database User Accounts Schemas",
          file: files.find(f => f.path.includes("models/User") || f.path.includes("models/"))?.path || "src/models/User.js",
          explanation: "Declares accounts properties models and handles middleware data hashes."
        }
      ]
    });
  }

  if (stories.length === 0) {
    stories.push({
      title: "Core Manifest & Code Configuration Setup",
      steps: [
        {
          title: "Repository Manifest File",
          file: files.find(f => f.path.endsWith("package.json") || f.path.endsWith("go.mod") || f.path.endsWith("requirements.txt"))?.path || "package.json",
          explanation: "Examine key scripts definition directories and third party dependencies."
        },
        {
          title: "Core Entrypoint setup",
          file: entryPoints[0] || files[0]?.path || "index.js",
          explanation: "Inspect primary initialization files."
        }
      ]
    });
  }

  return stories;
}

function StoriesPanel({ result, onFileClick }) {
  const graph = result?.dependencyGraph || {};
  const files = graph.files || [];
  const entryPoints = graph.entryPoints || [];

  const stories = useMemo(() => {
    return generateStories(graph.framework, graph.language, files, entryPoints);
  }, [graph, files, entryPoints]);

  const [selectedStoryIdx, setSelectedStoryIdx] = useState(0);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [codeContent, setCodeContent] = useState("");
  const [loadingCode, setLoadingCode] = useState(false);

  const activeStory = stories[selectedStoryIdx];
  const activeStep = activeStory?.steps?.[currentStepIdx];

  useEffect(() => {
    if (activeStep) {
      setLoadingCode(true);
      fetchFile(result.analysisId, activeStep.file)
        .then(res => setCodeContent(res.content))
        .catch(() => setCodeContent("// Failed to retrieve code for " + activeStep.file))
        .finally(() => setLoadingCode(false));
      
      onFileClick(activeStep.file);
    }
  }, [activeStep, result.analysisId]);

  if (stories.length === 0) {
    return <EmptyBlock icon={Cpu} title="No stories" text="No dynamic stories could be generated for this codebase." />;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }} className="animate-fade-in">
      <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 20 }}>
        {/* Left pane: Stories list and Steps stepper */}
        <div className="card" style={{ display: "flex", flexDirection: "column", padding: 16, height: 420 }}>
          <div style={{ marginBottom: 12 }}>
            <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Select Walkthrough Story:</span>
            <select
              value={selectedStoryIdx}
              onChange={(e) => {
                setSelectedStoryIdx(Number(e.target.value));
                setCurrentStepIdx(0);
              }}
              style={{
                width: "100%",
                background: "var(--bg-2)",
                border: "1px solid var(--border)",
                color: "var(--text-primary)",
                padding: "6px 10px",
                borderRadius: 6,
                fontSize: 12,
                marginTop: 6,
                outline: "none"
              }}
            >
              {stories.map((s, idx) => (
                <option key={idx} value={idx}>{s.title}</option>
              ))}
            </select>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, flex: 1, overflowY: "auto" }}>
            <div style={{ fontSize: 10, color: "var(--text-secondary)", fontWeight: 700, textTransform: "uppercase", marginBottom: 10 }}>Steps:</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {activeStory.steps.map((step, idx) => {
                const isActive = idx === currentStepIdx;
                return (
                  <div
                    key={idx}
                    onClick={() => setCurrentStepIdx(idx)}
                    style={{
                      padding: "8px 12px",
                      background: isActive ? "var(--bg-3)" : "var(--bg-2)",
                      border: "1px solid",
                      borderColor: isActive ? "var(--border-light)" : "var(--border)",
                      borderRadius: 8,
                      cursor: "pointer",
                      fontSize: 12,
                      display: "flex",
                      gap: 8,
                      alignItems: "center"
                    }}
                  >
                    <span style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: isActive ? "var(--status-running-text)" : "var(--bg-4)",
                      color: isActive ? "#000" : "var(--text-secondary)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 9,
                      fontWeight: 700
                    }}>
                      {idx + 1}
                    </span>
                    <span style={{ fontWeight: isActive ? 700 : 500, color: isActive ? "var(--text-secondary)" : "var(--text-secondary)" }}>
                      {step.title}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, display: "flex", justifyContent: "space-between" }}>
            <button
              className="btn-secondary"
              disabled={currentStepIdx === 0}
              onClick={() => setCurrentStepIdx(prev => prev - 1)}
              style={{ fontSize: 11, padding: "4px 10px" }}
            >
              Prev
            </button>
            <button
              className="btn-primary"
              disabled={currentStepIdx === activeStory.steps.length - 1}
              onClick={() => setCurrentStepIdx(prev => prev + 1)}
              style={{ fontSize: 11, padding: "4px 10px" }}
            >
              Next
            </button>
          </div>
        </div>

        {/* Right pane: Step details and Source Code */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Explanation panel */}
          {activeStep && (
            <div className="card" style={{ padding: 16, background: "var(--bg-2)", borderLeft: "3px solid var(--status-running-text)" }}>
              <h4 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 6px 0", color: "var(--text-primary)" }}>{activeStep.title}</h4>
              <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
                {activeStep.explanation}
              </p>
              <div style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace" }}>
                Target File: {activeStep.file}
              </div>
            </div>
          )}

          {/* Source Code Viewer */}
          <div className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column", height: 260 }}>
            <div className="card-head" style={{ padding: "8px 16px", borderBottom: "1px solid var(--border)", background: "var(--bg-2)" }}>
              <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>File Preview</span>
            </div>
            <div style={{ flex: 1, padding: 12, background: "#050505", overflow: "auto" }}>
              {loadingCode ? (
                <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>Loading preview code...</div>
              ) : (
                <pre style={{ margin: 0, fontSize: 11, fontFamily: "monospace", color: "#ccc", whiteSpace: "pre" }}>{codeContent}</pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResultContent({ result, activeTab, setActiveTab }) {
  const graph = result?.dependencyGraph || {};
  const suggestedFirstIssue = graph.suggestedFirstIssue;
  const fragileFiles = graph.fragileFiles || [];
  const readingOrder = graph.readingOrder || [];

  const [selectedNode, setSelectedNode] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  // BFS path starting/ending state
  const [pathStart, setPathStart] = useState("");
  const [pathEnd, setPathEnd] = useState("");
  const [highlightedPath, setHighlightedPath] = useState(null);

  // Code Sandbox modal state
  const [sandboxFile, setSandboxFile] = useState(null);
  const [prefilledPrompt, setPrefilledPrompt] = useState("");

  const handleFileClick = (filePath) => {
    setSelectedNode(filePath);
    const graphEl = document.querySelector(".react-flow");
    if (graphEl) {
      graphEl.scrollIntoView({ behavior: "smooth" });
    }
  };

  function downloadMarkdown() {
    const blob = new Blob([result.onboardingDoc || ""], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.repoUrl.split("/").pop()}-onboarding.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  if (!result) {
    return <NoResultSelected />;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Metrics row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
        <Metric icon={BookOpen} label="Files Scanned" value={graph.files?.length || 0} delay={0} />
        <Metric icon={GitBranch} label="Source Files" value={Object.keys(graph.graph || {}).length} delay={60} />
        <Metric icon={AlertTriangle} label="Fragile Files" value={fragileFiles.length} delay={120} />
        <Metric icon={Activity} label="Commits" value={graph.commitsAnalyzed || 0} delay={180} />
      </div>

      {/* Dependency Graph + Inspector Panel */}
      <div style={{ display: "grid", gridTemplateColumns: selectedNode ? "1fr 340px" : "1fr", gap: 20, transition: "grid-template-columns 0.3s ease" }}>
        <DependencyGraph
          graph={graph}
          selectedNode={selectedNode}
          setSelectedNode={setSelectedNode}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          pathStart={pathStart}
          setPathStart={setPathStart}
          pathEnd={pathEnd}
          setPathEnd={setPathEnd}
          highlightedPath={highlightedPath}
          setHighlightedPath={setHighlightedPath}
        />
        {selectedNode && (
          <FileInspector
            filePath={selectedNode}
            result={result}
            onClose={() => setSelectedNode(null)}
            onViewCode={(file) => setSandboxFile(file)}
          />
        )}
      </div>

      {/* Tabs Selector */}
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", gap: 4 }}>
        <button
          onClick={() => setActiveTab("report")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "report" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "report" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <FileText size={14} /> Onboarding Guide
        </button>
        <button
          onClick={() => setActiveTab("analytics")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "analytics" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "analytics" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <BarIcon size={14} /> Analytics
        </button>
        <button
          onClick={() => setActiveTab("security")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "security" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "security" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <ShieldAlert size={14} /> Security Audit
        </button>
        <button
          onClick={() => setActiveTab("devops")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "devops" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "devops" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <Terminal size={14} /> DevOps Configs
        </button>
        <button
          onClick={() => setActiveTab("stories")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "stories" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "stories" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <Cpu size={14} /> Code Stories
        </button>
        <button
          onClick={() => setActiveTab("checklist")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "checklist" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "checklist" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <CheckCircle2 size={14} /> Checklist
        </button>
        <button
          onClick={() => setActiveTab("chat")}
          style={{
            background: "none",
            border: "none",
            borderBottom: activeTab === "chat" ? "2px solid var(--text-primary)" : "2px solid transparent",
            color: activeTab === "chat" ? "var(--text-primary)" : "var(--text-muted)",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            transition: "all 0.2s"
          }}
        >
          <MessageSquare size={14} /> Chat Buddy
        </button>
      </div>

      {/* Content based on selected tab */}
      {activeTab === "report" && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 340px", gap: 20 }}>
          <div className="card animate-fade-in-3" style={{ padding: 0, overflow: "hidden" }}>
            <div className="card-head" style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
              <div className="card-title">
                <div className="icon-box"><FileText size={14} /></div>
                Onboarding Report
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-secondary" onClick={downloadMarkdown}>
                  <Download size={13} /> Markdown
                </button>
                <button className="btn-secondary" onClick={handlePrint}>
                  Export PDF
                </button>
              </div>
            </div>

            <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
              {suggestedFirstIssue && (
                <div style={{ padding: "14px 16px", background: "var(--status-done-bg)", border: "1px solid var(--status-done-border)", borderRadius: 10, display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <ShieldCheck size={16} style={{ color: "var(--status-done-text)", flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--status-done-text)", marginBottom: 3 }}>
                      Suggested First Task: {suggestedFirstIssue.title}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--status-done-text)", opacity: 0.8 }}>
                      Why: {suggestedFirstIssue.reason}
                    </div>
                  </div>
                </div>
              )}
              <div style={{ whiteSpace: "pre-wrap", fontFamily: "var(--font-family)", fontSize: 14, color: "#e5e5e5", lineHeight: 1.6 }} className="report-markdown-view">
                {renderInteractiveMarkdown(result.onboardingDoc, graph.files || [], handleFileClick)}
              </div>
            </div>
          </div>

          {/* Side panels */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Reading Order */}
            <div className="card animate-fade-in-4" style={{ padding: 0, overflow: "hidden" }}>
              <div className="card-head" style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
                <div className="card-title">
                  <div className="icon-box"><BookOpen size={14} /></div>
                  Reading Order
                </div>
              </div>
              <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
                {readingOrder.slice(0, 8).map((filePath, i) => (
                  <button
                    key={filePath}
                    className="list-item"
                    onClick={() => setSelectedNode(filePath)}
                    style={{ background: "none", border: "none", cursor: "pointer", width: "100%", textAlign: "left" }}
                  >
                    <div className="list-num">{i + 1}</div>
                    <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-secondary)", fontSize: 12 }}>
                      {filePath}
                    </div>
                  </button>
                ))}
                {!readingOrder.length && <EmptyBlock icon={BookOpen} title="No reading order" text="Generated with the report." />}
              </div>
            </div>

            {/* Fragile Files */}
            <div className="card animate-fade-in-4" style={{ padding: 0, overflow: "hidden" }}>
              <div className="card-head" style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
                <div className="card-title">
                  <div className="icon-box"><AlertTriangle size={14} /></div>
                  Fragile Files
                </div>
              </div>
              <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
                {fragileFiles.slice(0, 6).map((file) => (
                  <button
                    key={file.path}
                    className="list-item"
                    onClick={() => setSelectedNode(file.path)}
                    style={{ background: "none", border: "none", cursor: "pointer", width: "100%", textAlign: "left", flexDirection: "column", alignItems: "flex-start", gap: 4 }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%" }}>
                      {file.path}
                    </div>
                    <div style={{ display: "flex", gap: 10, fontSize: 11, color: "var(--text-muted)" }}>
                      <span>{file.bugfixCommits} bugfixes</span>
                      <span>·</span>
                      <span>{file.authors?.length || 0} authors</span>
                    </div>
                  </button>
                ))}
                {!fragileFiles.length && <EmptyBlock icon={AlertTriangle} title="No hotspots" text="No fragile files detected." />}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "analytics" && <AnalyticsDashboard result={result} />}
      {activeTab === "security" && (
        <SecurityAuditPanel
          result={result}
          onFixWithAI={(filePath, promptText) => {
            setPrefilledPrompt(promptText);
            setSandboxFile(filePath);
          }}
        />
      )}
      {activeTab === "devops" && <DevopsPanel result={result} />}
      {activeTab === "chat" && <ChatBuddyPanel result={result} />}
      {activeTab === "checklist" && (
        <ChecklistPanel
          result={result}
          onFileClick={handleFileClick}
        />
      )}
      {activeTab === "stories" && (
        <StoriesPanel
          result={result}
          onFileClick={handleFileClick}
        />
      )}

      {/* Code Sandbox Modal */}
      {sandboxFile && (
        <CodeSandboxModal
          filePath={sandboxFile}
          result={result}
          onClose={() => {
            setSandboxFile(null);
            setPrefilledPrompt("");
          }}
          prefilledPrompt={prefilledPrompt}
        />
      )}
    </div>
  );
}
