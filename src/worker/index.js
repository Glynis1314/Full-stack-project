const { Worker } = require("bullmq");
const { connectDatabase } = require("../config/database");
const { createRedisConnection } = require("../config/redis");
const Analysis = require("../models/Analysis");
const AnalysisLog = require("../models/AnalysisLog");
const AnalysisResult = require("../models/AnalysisResult");
const { cloneRepo, cleanupRepo, getAnalysisTempPath } = require("./analysis/cloneRepo");
const { buildFileTree } = require("./analysis/fileTree");
const { buildImportGraph } = require("./analysis/importGraph");
const { analyzeGitHistory } = require("./analysis/gitHistory");
const { generateOnboardingReport } = require("./analysis/reportGenerator");
const { runSecurityScanner } = require("./analysis/securityScanner");

const redisPublisher = createRedisConnection();

async function writeLog(analysisId, stepName, message) {
  const log = await AnalysisLog.create({
    analysisId,
    stepName,
    message
  });

  try {
    await redisPublisher.publish(
      `analysis-logs:${analysisId}`,
      JSON.stringify({
        _id: log._id,
        analysisId,
        stepName,
        message,
        timestamp: log.timestamp
      })
    );
  } catch (err) {
    console.error("Failed to publish log update to Redis:", err);
  }
}

async function processAnalysisJob(job) {
  const { analysisId, geminiApiKey } = job.data;
  let localRepoPath;

  console.log("Received analysis job for analysisId:", analysisId);

  try {
    const analysis = await Analysis.findById(analysisId);

    if (!analysis) {
      throw new Error(`Analysis ${analysisId} was not found`);
    }

    await Analysis.findByIdAndUpdate(analysisId, {
      status: "running"
    });
    await writeLog(analysisId, "queued", "Analysis job picked up by worker");

    localRepoPath = getAnalysisTempPath(analysisId);
    await writeLog(analysisId, "clone", "Cloning repository...");
    localRepoPath = await cloneRepo(analysis.repoUrl, analysisId);
    await writeLog(analysisId, "clone", "Repository cloned");

    const fileTreeResult = await buildFileTree(localRepoPath);
    await writeLog(
      analysisId,
      "file-tree",
      `Analyzing ${fileTreeResult.files.length} files... Detected ${fileTreeResult.framework}`
    );

    let importGraphResult = {
      entryPoints: [],
      hubFiles: [],
      graph: {}
    };

    if (fileTreeResult.supportsImportGraph) {
      await writeLog(analysisId, "import-graph", "Computing import graph...");
      importGraphResult = buildImportGraph(localRepoPath, fileTreeResult.files);
      await writeLog(
        analysisId,
        "import-graph",
        `Import graph computed for ${Object.keys(importGraphResult.graph).length} source files`
      );
    } else {
      await writeLog(
        analysisId,
        "import-graph",
        `Unsupported language for import graph: ${fileTreeResult.primaryLanguage}`
      );
    }

    await writeLog(analysisId, "git-history", "Computing churn and fragility scores...");
    const historyResult = await analyzeGitHistory(localRepoPath);
    await writeLog(
      analysisId,
      "git-history",
      `Analyzed ${historyResult.commitsAnalyzed} commits and found ${historyResult.fragileFiles.length} fragile files`
    );

    await writeLog(analysisId, "security", "Running credentials and code security audit...");
    const securityIssues = await runSecurityScanner(localRepoPath, fileTreeResult.files);
    await writeLog(
      analysisId,
      "security",
      `Security audit complete: found ${securityIssues.length} vulnerabilities/issues`
    );

    await writeLog(analysisId, "report", "Generating onboarding report (analyzing with AI if key available)...");
    const report = await generateOnboardingReport({
      repoUrl: analysis.repoUrl,
      fileTree: fileTreeResult.files,
      language: fileTreeResult.primaryLanguage,
      framework: fileTreeResult.framework,
      entryPoints: importGraphResult.entryPoints,
      hubFiles: importGraphResult.hubFiles,
      fragileFiles: historyResult.fragileFiles,
      commitsAnalyzed: historyResult.commitsAnalyzed,
      geminiApiKey: geminiApiKey || process.env.GEMINI_API_KEY || null
    });

    await AnalysisResult.findOneAndUpdate(
      {
        analysisId
      },
      {
        analysisId,
        entryPoints: importGraphResult.entryPoints,
        hubFiles: importGraphResult.hubFiles,
        fragileFiles: historyResult.fragileFiles.map((file) => ({
          path: file.path,
          bugfixCommits: file.bugfixCommits,
          authors: file.authors
        })),
        onboardingDoc: report.markdown,
        securityIssues,
        devopsConfigs: report.devopsConfigs,
        onboardingChecklist: report.onboardingChecklist,
        dependencyGraph: {
          type: "adjacency-list",
          files: fileTreeResult.files,
          graph: importGraphResult.graph,
          language: fileTreeResult.primaryLanguage,
          framework: fileTreeResult.framework,
          commitsAnalyzed: historyResult.commitsAnalyzed,
          fragileFiles: historyResult.fragileFiles,
          readingOrder: report.readingOrder,
          suggestedFirstIssue: report.suggestedFirstIssue,
          commitsTimeline: historyResult.commitsTimeline,
          ownershipStats: historyResult.ownershipStats,
          busFactorFiles: historyResult.busFactorFiles
        }
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      }
    );

    await Analysis.findByIdAndUpdate(analysisId, {
      status: "done"
    });
    await writeLog(analysisId, "done", "Onboarding analysis completed");
  } catch (error) {
    const message = error.message || "Static analysis failed";

    console.error(`Analysis ${analysisId} failed:`, error);

    await Analysis.findByIdAndUpdate(analysisId, {
      status: "failed"
    });
    await writeLog(analysisId, "failed", message);
  } finally {
    await cleanupRepo(localRepoPath);
  }
}

async function startWorker() {
  await connectDatabase();

  const worker = new Worker("analysis-queue", processAnalysisJob, {
    connection: createRedisConnection()
  });

  worker.on("completed", (job) => {
    console.log(`Analysis job ${job.id} completed`);
  });

  worker.on("failed", async (job, error) => {
    console.error(`Analysis job ${job && job.id} failed:`, error);

    if (job && job.data.analysisId) {
      await Analysis.findByIdAndUpdate(job.data.analysisId, {
        status: "failed"
      });
      await writeLog(job.data.analysisId, "failed", error.message);
    }
  });

  console.log("Worker listening for analysis-queue jobs");
}

startWorker().catch((error) => {
  console.error("Failed to start worker:", error);
  process.exit(1);
});
