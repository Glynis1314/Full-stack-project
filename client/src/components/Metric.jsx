import React from "react";

export default function Metric({ icon: Icon, label, value, delay = 0 }) {
  return (
    <div className="metric-card" style={{ animationDelay: `${delay}ms` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
        <div className="metric-label">{label}</div>
        <div className="metric-icon">
          <Icon size={15} />
        </div>
      </div>
      <div className="metric-value">{value}</div>
    </div>
  );
}
