const { execFile } = require("child_process");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function getAnalysisTempPath(analysisId) {
  return path.join(os.tmpdir(), "analyses", analysisId.toString());
}

async function cloneRepo(repoUrl, analysisId) {
  const destination = getAnalysisTempPath(analysisId);

  await fs.rm(destination, {
    recursive: true,
    force: true
  });
  await fs.mkdir(path.dirname(destination), {
    recursive: true
  });

  try {
    await execFileAsync("git", ["clone", "--depth=200", repoUrl, destination], {
      maxBuffer: 1024 * 1024 * 10
    });
  } catch (error) {
    const gitMessage = [error.stderr, error.stdout, error.message]
      .filter(Boolean)
      .join(" ")
      .trim();

    throw new Error(`Failed to clone repository. ${gitMessage}`);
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
