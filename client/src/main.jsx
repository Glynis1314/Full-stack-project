import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Braces,
  CheckCircle2,
  Clock3,
  Database,
  Download,
  FileText,
  GitBranch,
  History,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck
} from "lucide-react";
import { Background, Controls, MiniMap, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./styles.css";
import {
  createAnalysis,
  ensureDemoUser,
  fetchAnalyses,
  fetchAnalysis,
  fetchHealth,
  fetchLogs,
  fetchResult
} from "./lib/api";

const statusTone = {
  queued: "border-amber-200 bg-amber-50 text-amber-700",
  running: "border-sky-200 bg-sky-50 text-sky-700",
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700"
};

function cx(...classes) {
  return classes.filter(Boolean).join(" ");
}

function StatusBadge({ status }) {
  return (
    <span
      className={cx(
        "inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-xs font-semibold capitalize",
        statusTone[status] || statusTone.queued
      )}
    >
      {status}
    </span>
  );
}

function Section({ title, icon: Icon, action, children, className = "" }) {
  return (
    <section className={cx("panel", className)}>
      <div className="section-head">
        <div className="flex min-w-0 items-center gap-2">
          <span className="icon-box">
            <Icon className="h-4 w-4" />
          </span>
          <h2 className="truncate text-sm font-semibold text-slate-950">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Metric({ icon: Icon, label, value, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-50 text-slate-600",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    sky: "bg-sky-50 text-sky-700"
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
        <span className={cx("inline-flex h-8 w-8 items-center justify-center rounded-lg", tones[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-3 text-3xl font-semibold tracking-normal text-slate-950">{value}</div>
    </div>
  );
}

function AnalysisForm({ onCreated, apiStatus }) {
  const [repoUrl, setRepoUrl] = useState("https://github.com/expressjs/express");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      if (apiStatus !== "online") {
        throw new Error("API is offline. Start the API and worker, then try again.");
      }

      const user = await ensureDemoUser();
      const analysis = await createAnalysis({
        repoUrl,
        userId: user.userId
      });
      onCreated(analysis.analysisId);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="overflow-hidden rounded-lg bg-slate-950 shadow-panel">
      <div className="border-b border-white/10 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-white">Repository intake</div>
            <div className="mt-1 text-sm text-slate-400">Public GitHub URL</div>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-slate-200">
            <GitBranch className="h-5 w-5" />
          </span>
        </div>
      </div>
      <div className="p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            className="h-11 w-full rounded-lg border border-white/10 bg-white pl-9 pr-3 text-sm text-slate-950 outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-500/20"
            placeholder="https://github.com/org/repo"
            required
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-sky-400 px-4 text-sm font-semibold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Start analysis
        </button>
        {error ? <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
      </div>
    </form>
  );
}

function ApiStatus({ status }) {
  const isOnline = status === "online";
  const isChecking = status === "checking";

  return (
    <div
      className={cx(
        "hidden items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium sm:flex",
        isOnline ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"
      )}
    >
      <span className={cx("h-2 w-2 rounded-full", isOnline ? "bg-emerald-500" : "bg-amber-500")} />
      {isChecking ? "Checking API" : isOnline ? "API online" : "API offline"}
    </div>
  );
}

function ApiOfflineNotice({ status }) {
  if (status === "online" || status === "checking") {
    return null;
  }

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
      The UI is running, but Express is not reachable. Use <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">npm run dev:all</span> after MongoDB and Redis are running.
    </div>
  );
}

function ProgressPanel({ analysis, logs }) {
  return (
    <Section
      title="Progress"
      icon={Activity}
      action={analysis ? <StatusBadge status={analysis.status} /> : <Clock3 className="h-4 w-4 text-slate-400" />}
    >
      <p className="mt-3 truncate text-sm text-slate-500">{analysis?.repoUrl || "No active analysis"}</p>
      <div className="mt-4 max-h-72 space-y-3 overflow-auto pr-1">
        {logs.length ? (
          logs.map((log) => (
            <div key={log._id} className="relative flex gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 ring-1 ring-slate-200">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">{log.stepName}</div>
                <div className="mt-0.5 text-sm leading-5 text-slate-500">{log.message}</div>
              </div>
            </div>
          ))
        ) : (
          <EmptyBlock icon={Clock3} title="Waiting for events" text="Progress logs appear when an analysis starts." />
        )}
      </div>
    </Section>
  );
}

function HistoryPanel({ analyses, onSelect, selectedId, onRefresh }) {
  return (
    <Section
      title="History"
      icon={History}
      action={
        <button onClick={onRefresh} className="icon-button" title="Refresh history">
          <RefreshCw className="h-4 w-4" />
        </button>
      }
    >
      <div className="mt-4 space-y-2">
        {analyses.map((analysis) => (
          <button
            key={analysis._id}
            onClick={() => onSelect(analysis._id)}
            className={cx(
              "group w-full rounded-lg border p-3 text-left transition",
              selectedId === analysis._id
                ? "border-slate-900 bg-slate-950 text-white shadow-sm"
                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className={cx("truncate text-sm font-semibold", selectedId === analysis._id ? "text-white" : "text-slate-900")}>
                  {analysis.repoUrl.replace("https://github.com/", "")}
                </div>
                <div className={cx("mt-1 text-xs", selectedId === analysis._id ? "text-slate-300" : "text-slate-500")}>
                  {new Date(analysis.createdAt).toLocaleString()}
                </div>
              </div>
              <StatusBadge status={analysis.status} />
            </div>
          </button>
        ))}
        {!analyses.length ? <EmptyBlock icon={History} title="No analyses yet" text="Completed and running jobs will stay here." /> : null}
      </div>
    </Section>
  );
}

function EmptyBlock({ icon: Icon, title, text }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
        <Icon className="h-5 w-5" />
      </span>
      <div className="mt-3 text-sm font-semibold text-slate-900">{title}</div>
      <div className="mt-1 text-sm leading-5 text-slate-500">{text}</div>
    </div>
  );
}

function DependencyGraph({ graph }) {
  const { nodes, edges } = useMemo(() => {
    const adjacency = graph?.graph || {};
    const fileNames = Object.keys(adjacency).slice(0, 35);
    const nodeSet = new Set(fileNames);

    for (const source of fileNames) {
      for (const target of adjacency[source] || []) {
        if (nodeSet.size < 35) nodeSet.add(target);
      }
    }

    const nodes = Array.from(nodeSet).map((filePath, index) => ({
      id: filePath,
      position: {
        x: (index % 5) * 220,
        y: Math.floor(index / 5) * 112
      },
      data: {
        label: filePath.split("/").slice(-2).join("/")
      },
      style: {
        background: "#ffffff",
        border: "1px solid #cbd5e1",
        borderRadius: 8,
        boxShadow: "0 8px 20px rgba(15, 23, 42, 0.06)",
        color: "#0f172a",
        fontSize: 12,
        fontWeight: 600,
        padding: 9,
        width: 178
      }
    }));

    const edges = [];
    for (const [source, targets] of Object.entries(adjacency)) {
      if (!nodeSet.has(source)) continue;
      for (const target of targets) {
        if (nodeSet.has(target)) {
          edges.push({
            id: `${source}->${target}`,
            source,
            target,
            style: {
              stroke: "#64748b"
            }
          });
        }
      }
    }

    return { nodes, edges };
  }, [graph]);

  return (
    <Section title="Dependency Graph" icon={Network} className="overflow-hidden p-0">
      <div className="h-[430px] bg-slate-50">
        {nodes.length ? (
          <ReactFlow nodes={nodes} edges={edges} fitView>
            <MiniMap pannable zoomable />
            <Controls />
            <Background />
          </ReactFlow>
        ) : (
          <div className="p-5">
            <EmptyBlock icon={Network} title="No graph data" text="The graph appears after a supported JS or TS repository finishes." />
          </div>
        )}
      </div>
    </Section>
  );
}

function ReportPanel({ result }) {
  if (!result) {
    return (
      <section className="panel min-h-[600px] p-0">
        <div className="report-empty">
          <div className="max-w-xl">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg bg-slate-950 text-white">
              <BookOpen className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-2xl font-semibold tracking-normal text-slate-950">No report selected</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              The workspace will show repository metrics, dependency graph, fragile files, and a generated onboarding guide once an analysis completes.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <EmptyPill icon={Braces} label="Import graph" />
              <EmptyPill icon={AlertTriangle} label="Fragility" />
              <EmptyPill icon={FileText} label="Guide" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  const graph = result.dependencyGraph || {};
  const suggestedFirstIssue = graph.suggestedFirstIssue;
  const fragileFiles = graph.fragileFiles || [];
  const readingOrder = graph.readingOrder || [];

  function downloadMarkdown() {
    const blob = new Blob([result.onboardingDoc || ""], {
      type: "text/markdown"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "onboarding-guide.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={BookOpen} label="Files scanned" value={graph.files?.length || 0} tone="slate" />
        <Metric icon={GitBranch} label="Source files" value={Object.keys(graph.graph || {}).length} tone="sky" />
        <Metric icon={AlertTriangle} label="Fragile files" value={fragileFiles.length} tone="amber" />
        <Metric icon={Activity} label="Commits" value={graph.commitsAnalyzed || 0} tone="emerald" />
      </div>

      <DependencyGraph graph={graph} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Section
          title="Onboarding Report"
          icon={FileText}
          action={
            <button onClick={downloadMarkdown} className="secondary-button">
              <Download className="h-4 w-4" />
              Markdown
            </button>
          }
        >
          {suggestedFirstIssue ? (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                <div>
                  <div className="text-sm font-semibold text-emerald-950">{suggestedFirstIssue.title}</div>
                  <div className="mt-1 text-sm leading-5 text-emerald-800">{suggestedFirstIssue.reason}</div>
                </div>
              </div>
            </div>
          ) : null}
          <pre className="mt-4 max-h-[560px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-5 text-sm leading-6 text-slate-100">
            {result.onboardingDoc}
          </pre>
        </Section>

        <div className="space-y-5">
          <Section title="Reading Order" icon={BookOpen}>
            <div className="mt-4 space-y-2">
              {readingOrder.slice(0, 8).map((filePath, index) => (
                <div key={filePath} className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700">
                    {index + 1}
                  </span>
                  <div className="min-w-0 truncate text-sm font-medium text-slate-800">{filePath}</div>
                </div>
              ))}
              {!readingOrder.length ? <EmptyBlock icon={BookOpen} title="No reading order" text="Reading order is generated with the report." /> : null}
            </div>
          </Section>

          <Section title="Fragile Files" icon={AlertTriangle}>
            <div className="mt-4 space-y-2">
              {fragileFiles.slice(0, 6).map((file) => (
                <div key={file.path} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="truncate text-sm font-semibold text-slate-900">{file.path}</div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                    <span>{file.bugfixCommits} bugfixes</span>
                    <span className="h-1 w-1 rounded-full bg-slate-300" />
                    <span>{file.authors?.length || 0} authors</span>
                  </div>
                </div>
              ))}
              {!fragileFiles.length ? <EmptyBlock icon={AlertTriangle} title="No hotspots" text="No fragile files were detected in the sampled history." /> : null}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

function EmptyPill({ icon: Icon, label }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm font-medium text-slate-700">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-slate-500" />
        {label}
      </div>
    </div>
  );
}

function App() {
  const [analyses, setAnalyses] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [logs, setLogs] = useState([]);
  const [result, setResult] = useState(null);
  const [apiStatus, setApiStatus] = useState("checking");

  async function loadHistory() {
    const response = await fetchAnalyses();
    setAnalyses(response.analyses);
    if (!selectedId && response.analyses[0]) {
      setSelectedId(response.analyses[0]._id);
    }
  }

  async function loadSelected(id) {
    if (!id) return;
    const [analysisResponse, logsResponse] = await Promise.all([fetchAnalysis(id), fetchLogs(id)]);
    setAnalysis(analysisResponse);
    setLogs(logsResponse.logs);

    if (analysisResponse.status === "done") {
      const resultResponse = await fetchResult(id);
      setResult(resultResponse.result);
    } else {
      setResult(null);
    }
  }

  useEffect(() => {
    async function boot() {
      try {
        await fetchHealth();
        setApiStatus("online");
        await loadHistory();
      } catch (error) {
        setApiStatus("offline");
      }
    }

    boot();
  }, []);

  useEffect(() => {
    loadSelected(selectedId).catch(console.error);
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId || analysis?.status === "done" || analysis?.status === "failed") return undefined;

    const timer = window.setInterval(() => {
      loadSelected(selectedId).catch(console.error);
      loadHistory().catch(console.error);
    }, 2000);

    return () => window.clearInterval(timer);
  }, [selectedId, analysis?.status]);

  function handleCreated(analysisId) {
    setSelectedId(analysisId);
    setResult(null);
    loadHistory().catch(console.error);
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-950">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-white shadow-sm">
              <Database className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold tracking-normal text-slate-950">Codebase Onboarding Agent</h1>
              <p className="mt-0.5 truncate text-sm text-slate-500">MongoDB analysis workspace for GitHub repositories</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 md:flex">
              <Server className="h-4 w-4" />
              Port 3001
            </div>
            <ApiStatus status={apiStatus} />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 px-5 py-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <ApiOfflineNotice status={apiStatus} />
          <AnalysisForm onCreated={handleCreated} apiStatus={apiStatus} />
          <HistoryPanel analyses={analyses} selectedId={selectedId} onSelect={setSelectedId} onRefresh={loadHistory} />
          <ProgressPanel analysis={analysis} logs={logs} />
        </aside>
        <ReportPanel result={result} />
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
