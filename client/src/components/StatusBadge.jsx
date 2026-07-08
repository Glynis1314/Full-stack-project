import React from "react";

export default function StatusBadge({ status }) {
  const cls = `status-badge status-${status || "queued"}`;
  const dotColor = {
    queued: "var(--status-queued-text)",
    running: "var(--status-running-text)",
    done: "var(--status-done-text)",
    failed: "var(--status-failed-text)",
  }[status] || "var(--status-queued-text)";

  return (
    <span className={cls}>
      <span className="status-dot" style={{ background: dotColor }} />
      {status}
    </span>
  );
}
