import React from "react";

export default function EmptyBlock({ icon: Icon, title, text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon" style={{ margin: "0 auto 12px" }}>
        <Icon size={20} />
      </div>
      <div className="empty-title">{title}</div>
      {text && <div className="empty-text">{text}</div>}
    </div>
  );
}
