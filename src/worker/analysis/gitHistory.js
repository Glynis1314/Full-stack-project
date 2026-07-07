const { execFile } = require("child_process");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const BUGFIX_PATTERN = /\b(fix|bug|hotfix|patch|regression|broken|crash)\b/i;

function normalizeRepoPath(filePath) {
  return filePath.split(path.sep).join("/");
}

async function getGitLog(localRepoPath) {
  const { stdout } = await execFileAsync(
    "git",
    ["log", "--numstat", "--date=iso", "--pretty=format:--COMMIT--%n%H%n%an%n%ad%n%s"],
    {
      cwd: localRepoPath,
      maxBuffer: 1024 * 1024 * 30
    }
  );

  return stdout;
}

function parseGitLog(output) {
  return output
    .split("--COMMIT--\n")
    .filter(Boolean)
    .map((chunk) => {
      const lines = chunk.split("\n").filter((line) => line.trim() !== "");
      const [hash, author, date, subject, ...numstatLines] = lines;

      return {
        hash,
        author,
        date: date ? new Date(date) : null,
        subject: subject || "",
        files: numstatLines
          .map((line) => {
            const [added, deleted, filePath] = line.split("\t");
            if (!filePath) return null;

            return {
              path: normalizeRepoPath(filePath),
              added: added === "-" ? 0 : Number(added),
              deleted: deleted === "-" ? 0 : Number(deleted)
            };
          })
          .filter(Boolean)
      };
    });
}

function computeFragileFiles(commits) {
  const statsByFile = new Map();

  for (const commit of commits) {
    const isBugfix = BUGFIX_PATTERN.test(commit.subject);

    for (const file of commit.files) {
      const current = statsByFile.get(file.path) || {
        path: file.path,
        commits: 0,
        bugfixCommits: 0,
        authors: new Set(),
        churnLines: 0,
        lastTouchedAt: null
      };

      current.commits += 1;
      current.churnLines += file.added + file.deleted;
      current.authors.add(commit.author);
      if (isBugfix) current.bugfixCommits += 1;
      if (commit.date && (!current.lastTouchedAt || commit.date > current.lastTouchedAt)) {
        current.lastTouchedAt = commit.date;
      }

      statsByFile.set(file.path, current);
    }
  }

  return Array.from(statsByFile.values())
    .map((file) => ({
      path: file.path,
      commits: file.commits,
      bugfixCommits: file.bugfixCommits,
      authors: Array.from(file.authors).sort(),
      churnLines: file.churnLines,
      fragilityScore: file.bugfixCommits * 3 + file.commits + file.authors.size,
      lastTouchedAt: file.lastTouchedAt ? file.lastTouchedAt.toISOString() : null
    }))
    .filter((file) => file.bugfixCommits > 0 || file.commits >= 3)
    .sort((left, right) => right.fragilityScore - left.fragilityScore || left.path.localeCompare(right.path))
    .slice(0, 10);
}

async function analyzeGitHistory(localRepoPath) {
  const output = await getGitLog(localRepoPath);
  const commits = parseGitLog(output);

  return {
    commitsAnalyzed: commits.length,
    fragileFiles: computeFragileFiles(commits)
  };
}

module.exports = {
  analyzeGitHistory
};
