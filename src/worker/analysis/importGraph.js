const fs = require("fs");
const path = require("path");
const { Project, SyntaxKind } = require("ts-morph");

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx"];
const RESOLUTION_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".json"];

function toRepoPath(rootDir, filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join("/");
}

function isSourceFile(filePath) {
  return SOURCE_EXTENSIONS.includes(path.extname(filePath));
}

function collectSourceFiles(rootDir, fileTree) {
  return fileTree
    .filter((file) => isSourceFile(file.path))
    .map((file) => path.join(rootDir, file.path));
}

function resolveWithExtensions(basePath) {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
    return basePath;
  }

  for (const extension of RESOLUTION_EXTENSIONS) {
    const candidate = `${basePath}${extension}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  if (fs.existsSync(basePath) && fs.statSync(basePath).isDirectory()) {
    for (const extension of RESOLUTION_EXTENSIONS) {
      const candidate = path.join(basePath, `index${extension}`);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }

  return null;
}

function resolveRelativeImport(rootDir, sourcePath, moduleSpecifier) {
  if (!moduleSpecifier.startsWith(".")) {
    return null;
  }

  const sourceDir = path.dirname(sourcePath);
  const candidatePath = path.resolve(sourceDir, moduleSpecifier);
  const resolvedPath = resolveWithExtensions(candidatePath);

  if (!resolvedPath) {
    return null;
  }

  const relative = path.relative(rootDir, resolvedPath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }

  return toRepoPath(rootDir, resolvedPath);
}

function sortEntryPoints(entryPoints) {
  const likelyEntryPattern = /(^|\/)(index|main|app|server|cli)\.(js|jsx|ts|tsx)$/i;

  return entryPoints.sort((left, right) => {
    const leftLikely = likelyEntryPattern.test(left) ? 0 : 1;
    const rightLikely = likelyEntryPattern.test(right) ? 0 : 1;

    if (leftLikely !== rightLikely) {
      return leftLikely - rightLikely;
    }

    return left.localeCompare(right);
  });
}

function buildImportGraph(rootDir, fileTree) {
  const sourceFilePaths = collectSourceFiles(rootDir, fileTree);
  const project = new Project({
    skipAddingFilesFromTsConfig: true
  });

  project.addSourceFilesAtPaths(sourceFilePaths);

  const graph = {};
  const importedByCount = new Map();
  const sourceFiles = project.getSourceFiles();

  for (const sourceFile of sourceFiles) {
    const sourcePath = sourceFile.getFilePath();
    const sourceRepoPath = toRepoPath(rootDir, sourcePath);
    const importsForFile = new Set();
    graph[sourceRepoPath] = [];
    importedByCount.set(sourceRepoPath, importedByCount.get(sourceRepoPath) || 0);

    function addResolvedImport(moduleSpecifier) {
      const importedRepoPath = resolveRelativeImport(
        rootDir,
        sourcePath,
        moduleSpecifier
      );

      if (importedRepoPath && !importsForFile.has(importedRepoPath)) {
        importsForFile.add(importedRepoPath);
        graph[sourceRepoPath].push(importedRepoPath);
        importedByCount.set(importedRepoPath, (importedByCount.get(importedRepoPath) || 0) + 1);
      }
    }

    for (const declaration of sourceFile.getImportDeclarations()) {
      addResolvedImport(declaration.getModuleSpecifierValue());
    }

    for (const declaration of sourceFile.getExportDeclarations()) {
      const moduleSpecifier = declaration.getModuleSpecifierValue();
      if (moduleSpecifier) {
        addResolvedImport(moduleSpecifier);
      }
    }

    for (const callExpression of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const expression = callExpression.getExpression();
      const [firstArgument] = callExpression.getArguments();

      if (expression.getText() === "require" && firstArgument && firstArgument.isKind(SyntaxKind.StringLiteral)) {
        addResolvedImport(firstArgument.getLiteralValue());
      }
    }
  }

  const importedFiles = new Set();
  for (const imports of Object.values(graph)) {
    for (const importedFile of imports) {
      importedFiles.add(importedFile);
    }
  }

  const entryPoints = sortEntryPoints(
    Object.keys(graph).filter((filePath) => !importedFiles.has(filePath))
  );

  const hubFiles = Array.from(importedByCount.entries())
    .filter(([, importedBy]) => importedBy > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 10)
    .map(([filePath, importedBy]) => ({
      path: filePath,
      importedBy
    }));

  return {
    entryPoints,
    hubFiles,
    graph
  };
}

module.exports = {
  buildImportGraph
};
