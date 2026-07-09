const { execFile } = require("child_process");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function getAnalysisTempPath(analysisId) {
  return path.join(os.tmpdir(), "analyses", analysisId.toString());
}

async function getDirectorySize(dir) {
  let totalSize = 0;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      totalSize += await getDirectorySize(fullPath);
    } else if (entry.isFile()) {
      const stats = await fs.stat(fullPath);
      totalSize += stats.size;
    }
  }
  return totalSize;
}

async function cloneRepo(repoUrl, analysisId) {
  let parsedUrl;
  try {
    parsedUrl = new URL(repoUrl);
  } catch (e) {
    throw new Error("Invalid repository URL.");
  }

  if (parsedUrl.protocol !== "https:") {
    throw new Error("Only https:// URLs are allowed.");
  }

  if (!["github.com", "gitlab.com"].includes(parsedUrl.hostname)) {
    throw new Error("Repository host is not allowed. Only github.com and gitlab.com are permitted.");
  }

  const destination = getAnalysisTempPath(analysisId);

  await fs.rm(destination, {
    recursive: true,
    force: true
  });
  await fs.mkdir(path.dirname(destination), {
    recursive: true
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  try {
    await execFileAsync("git", ["clone", "--depth=200", "--", repoUrl, destination], {
      maxBuffer: 1024 * 1024 * 10,
      signal: controller.signal,
      env: {
        ...process.env,
        GIT_ALLOW_PROTOCOL: "https"
      }
    });
  } catch (error) {
    const isAborted = error.name === "AbortError" || error.code === "ABORT_ERR";
    const gitMessage = isAborted
      ? "Clone timed out after 60 seconds."
      : [error.stderr, error.stdout, error.message]
        .filter(Boolean)
        .join(" ")
        .trim();

    throw new Error(`Failed to clone repository. ${gitMessage}`);
  } finally {
    clearTimeout(timeoutId);
  }

  const MAX_REPO_SIZE = 100 * 1024 * 1024; // 100MB
  const size = await getDirectorySize(destination);
  if (size > MAX_REPO_SIZE) {
    await cleanupRepo(destination);
    throw new Error("Repository size exceeds the maximum limit of 100MB.");
  }

  return destination;
}

async function cleanupRepo(localPath) {
  if (!localPath) {
    return;
  }

  await fs.rm(localPath, {
    recursive: true,
    force: true
  });
}

module.exports = {
  cloneRepo,
  cleanupRepo,
  getAnalysisTempPath
};
