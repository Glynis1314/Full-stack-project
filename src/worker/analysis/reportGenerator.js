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

function generateOnboardingReport({
  repoUrl,
  fileTree,
  language,
  framework,
  entryPoints,
  hubFiles,
  fragileFiles,
  commitsAnalyzed
}) {
  const readingOrder = pickReadingOrder(entryPoints, hubFiles, fragileFiles);
  const suggestedFirstIssue = pickSuggestedFirstIssue(fileTree, hubFiles, fragileFiles);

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

  return {
    readingOrder,
    suggestedFirstIssue,
    markdown: `# Codebase Onboarding Guide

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

## Verification Notes

- Entry points are files with no incoming local imports in the static graph.
- Hub files are ranked by incoming local imports.
- Fragile files are ranked from shallow git history using churn, authors, and bugfix-like commit messages.
`
  };
}

module.exports = {
  generateOnboardingReport
};
