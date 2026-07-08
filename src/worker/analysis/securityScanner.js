const fs = require("fs/promises");
const path = require("path");

const RULES = [
  {
    name: "AWS Access Key Exposure",
    regex: /\b(AKIA[0-9A-Z]{16})\b/,
    severity: "high",
    evidenceMask: (match) => `${match[1].slice(0, 6)}... (Masked AWS Key)`
  },
  {
    name: "Google API Key Exposure",
    regex: /\b(AIzaSy[0-9a-zA-Z-_]{33})\b/,
    severity: "high",
    evidenceMask: (match) => `${match[1].slice(0, 6)}... (Masked Google Key)`
  },
  {
    name: "Generic Secret / Token Header",
    regex: /\b(token|secret|password|passwd|apiKey|api_key|client_secret)\s*[:=]\s*['"`]([a-zA-Z0-9_\-]{16,})['"`]/i,
    severity: "warning",
    evidenceMask: (match) => `${match[1]}: "******"`
  },
  {
    name: "Dangerous eval() Statement Usage",
    regex: /\beval\s*\(\s*[^)]+\)/,
    severity: "warning",
    evidenceMask: (match) => match[0]
  },
  {
    name: "Unsafe Child Process Execution",
    regex: /\b(exec|execSync)\s*\(\s*['"`]?[^)]+\)/,
    severity: "info",
    evidenceMask: (match) => `Found system call: ${match[0].slice(0, 40)}...`
  }
];

async function scanFileForSecurity(localRepoPath, relativePath) {
  const fullPath = path.join(localRepoPath, relativePath);
  const issues = [];

  try {
    const stats = await fs.stat(fullPath);
    // Don't scan binary or huge files (above 1MB)
    if (stats.size > 1024 * 1024) {
      return [];
    }

    const content = await fs.readFile(fullPath, "utf8");
    const lines = content.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];

      for (const rule of RULES) {
        const match = lineText.match(rule.regex);
        if (match) {
          issues.push({
            path: relativePath,
            line: i + 1,
            rule: rule.name,
            severity: rule.severity,
            evidence: rule.evidenceMask(match)
          });
        }
      }
    }
  } catch (err) {
    console.error(`Failed to scan file ${relativePath} for security:`, err);
  }

  return issues;
}

async function runSecurityScanner(localRepoPath, files) {
  let allIssues = [];

  // Scans up to first 200 source files to keep performance fast
  const targetFiles = files
    .filter(f => /\.(js|jsx|ts|tsx|json|yml|yaml|properties|env|ini|conf)$/.test(f.path))
    .slice(0, 200);

  for (const file of targetFiles) {
    const fileIssues = await scanFileForSecurity(localRepoPath, file.path);
    if (fileIssues.length) {
      allIssues.push(...fileIssues);
    }
  }

  return allIssues;
}

module.exports = {
  runSecurityScanner
};
