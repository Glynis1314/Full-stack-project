const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    },
    ...options
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || "Request failed");
  }

  return payload;
}

export function ensureDemoUser() {
  return request("/users/demo", {
    method: "POST"
  });
}

export function fetchHealth() {
  return request("/health");
}

export function createAnalysis(data) {
  return request("/analyze", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function fetchAnalyses() {
  return request("/analyses");
}

export function fetchAnalysis(id) {
  return request(`/analyze/${id}`);
}

export function fetchLogs(id) {
  return request(`/analyze/${id}/logs`);
}

export function fetchResult(id) {
  return request(`/analyze/${id}/result`);
}
