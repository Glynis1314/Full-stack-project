const express = require("express");
const Analysis = require("../models/Analysis");
const AnalysisLog = require("../models/AnalysisLog");
const AnalysisResult = require("../models/AnalysisResult");
const User = require("../models/User");
const { analysisQueue } = require("../queue/analysisQueue");

const router = express.Router();

router.get("/health", (req, res) => {
  res.json({
    status: "ok"
  });
});

router.post("/users/demo", async (req, res, next) => {
  try {
    const user = await User.findOneAndUpdate(
      {
        githubId: "demo-user"
      },
      {
        githubId: "demo-user",
        username: "demo.engineer",
        email: "demo@example.com"
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      }
    );

    return res.status(201).json({
      userId: user._id,
      username: user.username
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/analyze", async (req, res, next) => {
  try {
    const { repoUrl, userId } = req.body;

    if (!repoUrl || !userId) {
      return res.status(400).json({
        error: "repoUrl and userId are required"
      });
    }

    const analysis = await Analysis.create({
      userId,
      repoUrl,
      status: "queued"
    });

    await analysisQueue.add("analyze-repo", {
      analysisId: analysis._id.toString()
    });

    return res.status(202).json({
      analysisId: analysis._id
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/analyses", async (req, res, next) => {
  try {
    const analyses = await Analysis.find({})
      .sort({
        createdAt: -1
      })
      .limit(20)
      .lean();

    return res.json({
      analyses
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/analyze/:id", async (req, res, next) => {
  try {
    const analysis = await Analysis.findById(req.params.id).lean();

    if (!analysis) {
      return res.status(404).json({
        error: "Analysis not found"
      });
    }

    return res.json({
      analysisId: analysis._id,
      repoUrl: analysis.repoUrl,
      status: analysis.status,
      createdAt: analysis.createdAt
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/analyze/:id/logs", async (req, res, next) => {
  try {
    const logs = await AnalysisLog.find({
      analysisId: req.params.id
    })
      .sort({
        timestamp: 1
      })
      .lean();

    return res.json({
      logs
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/analyze/:id/result", async (req, res, next) => {
  try {
    const result = await AnalysisResult.findOne({
      analysisId: req.params.id
    }).lean();

    if (!result) {
      return res.status(404).json({
        error: "Analysis result not found"
      });
    }

    return res.json({
      result
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
