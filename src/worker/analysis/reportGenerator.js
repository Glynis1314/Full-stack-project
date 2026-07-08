function pickReadingOrder(entryPoints, hubFiles, fragileFiles) {
  const seen = new Set();
  const ordered = [];

  for (const filePath of [...entryPoints.slice(0, 5), ...hubFiles.map((file) => file.path)]) {
    if (!seen.has(filePath)) {
      seen.add(filePath);
      ordered.push(filePath);
    }
  }

  for (const file of fragileFiles.slice(0, 3)) {
    if (!seen.has(file.path)) {
      seen.add(file.path);
      ordered.push(file.path);
    }
  }

  return ordered.slice(0, 10);
}

function pickSuggestedFirstIssue(fileTree, hubFiles, fragileFiles) {
  const hubPaths = new Set(hubFiles.map((file) => file.path));
  const fragilePaths = new Set(fragileFiles.map((file) => file.path));
  const candidate = fileTree
    .filter((file) => /\.(md|json|js|jsx|ts|tsx)$/.test(file.path))
    .filter((file) => !hubPaths.has(file.path) && !fragilePaths.has(file.path))
    .sort((left, right) => left.size - right.size)[0];

  if (!candidate) {
    return {
      title: "Add documentation around a low-risk module",
      path: "README.md",
      reason: "No obvious low-risk code file was found, so documentation is the safest first contribution."
    };
  }

  return {
    title: `Add tests or documentation for ${candidate.path}`,
    path: candidate.path,
    reason: "This file is small and is not currently a central hub or a fragile hotspot."
  };
}

function generateDevopsConfigs(framework, language) {
  let dockerfile = "";
  let dockerCompose = "";
  let githubActions = "";

  const cleanFramework = (framework || "").toLowerCase();
  const cleanLang = (language || "").toLowerCase();

  if (cleanFramework === "next.js" || cleanFramework === "react" || cleanFramework === "express" || cleanLang === "javascript" || cleanLang === "typescript") {
    dockerfile = `# Multi-stage production build for Node/JS/TS
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build --if-present

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --only=production
COPY --from=builder /app/dist ./dist 2>/dev/null || true
COPY --from=builder /app/.next ./.next 2>/dev/null || true
COPY --from=builder /app/src ./src 2>/dev/null || true
EXPOSE 3000
CMD ["npm", "start"]`;

    dockerCompose = `version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
    restart: always`;

    githubActions = `name: Node.js CI/CD Pipeline

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    - name: Use Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '20'
        cache: 'npm'
    - run: npm ci
    - run: npm run lint --if-present
    - run: npm test --if-present
    - run: npm run build --if-present`;

  } else if (cleanLang === "python") {
    dockerfile = `# Production Dockerfile for Python application
FROM python:3.10-slim AS builder
WORKDIR /app
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

FROM python:3.10-slim AS runner
WORKDIR /app
COPY --from=builder /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY . .
EXPOSE 8000
CMD ["python", "app.py"]`;

    dockerCompose = `version: '3.8'
services:
  web:
    build: .
    ports:
      - "8000:8000"
    restart: always`;

    githubActions = `name: Python Application CI

on: [push, pull_request]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    - name: Set up Python
      uses: actions/setup-python@v4
      with:
        python-version: '3.10'
    - name: Install dependencies
      run: |
        python -m pip install --upgrade pip
        pip install flake8 pytest
        if [ -f requirements.txt ]; then pip install -r requirements.txt; fi
    - name: Lint with flake8
      run: |
        flake8 . --count --select=E9,F63,F7,F82 --show-source --statistics
    - name: Test with pytest
      run: |
        pytest --if-present`;
  } else {
    dockerfile = `# Production multi-stage Dockerfile
FROM golang:1.21-alpine AS builder
WORKDIR /app
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o main .

FROM alpine:latest
WORKDIR /root/
COPY --from=builder /app/main .
EXPOSE 8080
CMD ["./main"]`;

    dockerCompose = `version: '3.8'
services:
  service:
    build: .
    ports:
      - "8080:8080"
    restart: always`;

    githubActions = `name: Go CI Pipeline

on: [push, pull_request]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    - name: Set up Go
      uses: actions/setup-go@v4
      with:
        go-version: '1.21'
    - run: go build -v ./...
    - run: go test -v ./...`;
  }

  return {
    dockerfile,
    dockerCompose,
    githubActions
  };
}

async function callGemini(apiKey, repoUrl, framework, language, files, entryPoints, hubFiles, fragileFiles, commitsAnalyzed) {
  const fileSummary = files.slice(0, 60).map(f => `- ${f.path} (${f.size} bytes)`).join("\n");
  const hubSummary = hubFiles.map(h => `- ${h.path} (${h.importedBy} imports)`).join("\n");
  const fragileSummary = fragileFiles.map(f => `- ${f.path} (${f.bugfixCommits} bugfixes, ${f.authors.length} authors)`).join("\n");
  const entrySummary = entryPoints.slice(0, 5).join(", ");

  const prompt = `You are an expert onboarding buddy. Write a detailed Codebase Onboarding Guide for a developer starting to work on this repository.

Codebase Details:
- Repository: ${repoUrl}
- Stack: ${framework} (${language})
- Total files scanned: ${files.length}
- Commits analyzed: ${commitsAnalyzed}
- Core entry points: ${entrySummary || "None detected"}
- Central hub files:
${hubSummary || "None detected"}
- Fragile files / Git hotspots:
${fragileSummary || "None detected"}

Sample file list:
${fileSummary}

Format the guide beautifully in Markdown. Make sure it contains:
1. **System Architecture Overview**: Detail the layers (Frontend/Backend/etc.) based on the file tree and framework. Explain how code flows.
2. **First Impressions & Getting Started**: Suggest where to start reading, noting the entry points and hub files.
3. **Hotspots & High-Risk Areas**: Explain why the fragile files are marked as hot/fragile and warn them about common patterns that lead to bugs there.
4. **Hands-On Exercises**: Provide 2-3 specific exercises or issues for them to tackle, highlighting low-risk files.

Use clear headings, bolding, lists, and advice blocks. Do not print code blocks of the files themselves, just write analytical text.`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }]
        }]
      })
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error(errBody.error?.message || `Gemini API returned status ${response.status}`);
    }

    const data = await response.json();
    const markdown = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!markdown) {
      throw new Error("No text returned in Gemini response");
    }

    return markdown;
  } catch (error) {
    console.error("Gemini API error:", error);
    return null;
  }
}

function generateDefaultChecklist(framework, language, entryPoints, hubFiles, fragileFiles, suggestedFirstIssue) {
  const checklist = [
    { text: "Clone the repository and explore the local file tree layout", completed: false, isDefault: true },
    { text: `Set up the environment and install dependencies for the ${framework || language || "project"} stack`, completed: false, isDefault: true }
  ];

  if (entryPoints && entryPoints.length > 0) {
    checklist.push({ text: `Inspect the primary entry point file: ${entryPoints[0]}`, completed: false, isDefault: true });
  }

  if (hubFiles && hubFiles.length > 0) {
    checklist.push({ text: `Analyze the main architectural hub: ${hubFiles[0].path}`, completed: false, isDefault: true });
  }

  if (fragileFiles && fragileFiles.length > 0) {
    checklist.push({ text: `Review fragile hotspots / high-churn files, starting with: ${fragileFiles[0].path}`, completed: false, isDefault: true });
  }

  if (suggestedFirstIssue) {
    checklist.push({ text: `Tackle the suggested first task: ${suggestedFirstIssue.title}`, completed: false, isDefault: true });
  }

  return checklist;
}

async function generateOnboardingReport({
  repoUrl,
  fileTree,
  language,
  framework,
  entryPoints,
  hubFiles,
  fragileFiles,
  commitsAnalyzed,
  geminiApiKey
}) {
  const readingOrder = pickReadingOrder(entryPoints, hubFiles, fragileFiles);
  const suggestedFirstIssue = pickSuggestedFirstIssue(fileTree, hubFiles, fragileFiles);
  const devopsConfigs = generateDevopsConfigs(framework, language);
  const onboardingChecklist = generateDefaultChecklist(framework, language, entryPoints, hubFiles, fragileFiles, suggestedFirstIssue);

  let markdown = "";

  if (geminiApiKey) {
    console.log("Generating report using Gemini API...");
    const aiReport = await callGemini(
      geminiApiKey,
      repoUrl,
      framework,
      language,
      fileTree,
      entryPoints,
      hubFiles,
      fragileFiles,
      commitsAnalyzed
    );
    if (aiReport) {
      markdown = aiReport;
    }
  }

  if (!markdown) {
    console.log("Using deterministic report generator fallback...");
    const hubSection = hubFiles.length
      ? hubFiles.map((file) => `- ${file.path} (${file.importedBy} incoming imports)`).join("\n")
      : "- No high-centrality files were found yet.";

    const fragileSection = fragileFiles.length
      ? fragileFiles
          .map(
            (file) =>
              `- ${file.path} (${file.bugfixCommits} bugfix commits, ${file.authors.length} authors, score ${file.fragilityScore})`
          )
          .join("\n")
      : "- No fragile files were detected in the sampled git history.";

    const readingSection = readingOrder.length
      ? readingOrder.map((filePath, index) => `${index + 1}. ${filePath}`).join("\n")
      : "1. Start with the project manifest and README.";

    markdown = `# Codebase Onboarding Guide

Repository: ${repoUrl}

## Snapshot

- Detected stack: ${framework} (${language})
- Files scanned: ${fileTree.length}
- Commits analyzed: ${commitsAnalyzed}
- Import graph support: ${language === "javascript" ? "enabled" : "unsupported language"}

## Suggested Reading Order

${readingSection}

## Core Hub Files

${hubSection}

## Fragile Files

${fragileSection}

## Suggested First Issue

${suggestedFirstIssue.title}

Path: ${suggestedFirstIssue.path}

Why: ${suggestedFirstIssue.reason}

---
*Note: This is a static generated report fallback. To unlock custom deep AI analysis, provide a Gemini API Key in the application settings.*
`;
  }

  return {
    readingOrder,
    suggestedFirstIssue,
    markdown,
    devopsConfigs,
    onboardingChecklist
  };
}

module.exports = {
  generateOnboardingReport
};
