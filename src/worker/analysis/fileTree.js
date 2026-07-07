const fs = require("fs/promises");
const path = require("path");

const EXCLUDED_DIRECTORIES = new Set(["node_modules", ".git", "dist", "build"]);

async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch (error) {
    return false;
  }
}

function toRepoPath(rootDir, filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join("/");
}

async function walkDirectory(rootDir, currentDir = rootDir, files = []) {
  const entries = await fs.readdir(currentDir, {
    withFileTypes: true
  });

  for (const entry of entries) {
    if (entry.isDirectory() && EXCLUDED_DIRECTORIES.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(currentDir, entry.name);

    if (entry.isDirectory()) {
      await walkDirectory(rootDir, fullPath, files);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const stats = await fs.stat(fullPath);
    const extension = path.extname(entry.name).replace(".", "").toLowerCase();

    files.push({
      path: toRepoPath(rootDir, fullPath),
      size: stats.size,
      type: extension || "unknown"
    });
  }

  return files;
}

async function detectProject(rootDir) {
  const hasPackageJson = await pathExists(path.join(rootDir, "package.json"));

  if (hasPackageJson) {
    const packageJsonPath = path.join(rootDir, "package.json");
    const packageJson = JSON.parse(await fs.readFile(packageJsonPath, "utf8"));
    const dependencies = {
      ...packageJson.dependencies,
      ...packageJson.devDependencies
    };

    let framework = "Node.js";
    if (dependencies.next) framework = "Next.js";
    else if (dependencies.react) framework = "React";
    else if (dependencies.vue) framework = "Vue";
    else if (dependencies.express) framework = "Express";

    return {
      primaryLanguage: "javascript",
      framework,
      supportsImportGraph: true
    };
  }

  if (await pathExists(path.join(rootDir, "requirements.txt"))) {
    return {
      primaryLanguage: "python",
      framework: "Python",
      supportsImportGraph: false
    };
  }

  if (await pathExists(path.join(rootDir, "go.mod"))) {
    return {
      primaryLanguage: "go",
      framework: "Go",
      supportsImportGraph: false
    };
  }

  return {
    primaryLanguage: "unknown",
    framework: "unknown",
    supportsImportGraph: false
  };
}

async function buildFileTree(rootDir) {
  const files = await walkDirectory(rootDir);
  const project = await detectProject(rootDir);

  return {
    files,
    ...project
  };
}

module.exports = {
  buildFileTree
};
