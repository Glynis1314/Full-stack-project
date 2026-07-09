const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

async function request(path, options = {}) {
  const token = localStorage.getItem("token");
  const headers = {
    "Content-Type": "application/json",
    ...options.headers
  };

  if (token && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    throw new Error(payload.error || "Request failed");
  }

  return payload;
}

export function login(username, password) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password })
  }).then(res => {
    if (res.token) localStorage.setItem("token", res.token);
    return res;
  });
}

export function register(username, email, password) {
  return request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password })
  }).then(res => {
    if (res.token) localStorage.setItem("token", res.token);
    return res;
  });
}

export function fetchMe(customToken) {
  const options = {};
  if (customToken) {
    options.headers = { "Authorization": `Bearer ${customToken}` };
  }
  return request("/auth/me", options);
}

export function getStreamToken() {
  return request("/auth/stream-token", {
    method: "POST"
  });
}

export function exchangeGithubCode(code) {
  return request("/auth/github/exchange", {
    method: "POST",
    body: JSON.stringify({ code })
  });
}

export function ensureDemoUser() {
  return request("/users/demo", {
    method: "POST"
  }).then(res => {
    if (res.token) localStorage.setItem("token", res.token);
    return res;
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

export function fetchAnalyses(repoUrl) {
  const url = repoUrl ? `/analyses?repoUrl=${encodeURIComponent(repoUrl)}` : "/analyses";
  return request(url);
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

export function chatWithCodebase(id, messages, geminiApiKey) {
  return request(`/analyze/${id}/chat`, {
    method: "POST",
    body: JSON.stringify({ messages, geminiApiKey })
  });
}

export function compareAnalyses(id1, id2) {
  return request(`/compare?id1=${id1}&id2=${id2}`);
}

export function fetchFile(id, filePath) {
  return request(`/analyze/${id}/file?path=${encodeURIComponent(filePath)}`);
}

export function refactorFile(id, filePath, code, prompt, geminiApiKey) {
  return request(`/analyze/${id}/refactor`, {
    method: "POST",
    body: JSON.stringify({ filePath, code, prompt, geminiApiKey })
  });
}

export function fetchQueueStats() {
  return request("/system/queue");
}

export function fetchChatHistory(id) {
  return request(`/analyze/${id}/chat`);
}

export function createPullRequest(id, filePath, code, branchName, commitMessage, prTitle) {
  return request(`/analyze/${id}/commit-pr`, {
    method: "POST",
    body: JSON.stringify({ filePath, code, branchName, commitMessage, prTitle })
  });
}

export function updateChecklist(id, checklist) {
  return request(`/analyze/${id}/checklist`, {
    method: "PUT",
    body: JSON.stringify({ checklist })
  });
}
