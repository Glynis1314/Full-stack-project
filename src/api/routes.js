const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const Analysis = require("../models/Analysis");
const AnalysisLog = require("../models/AnalysisLog");
const AnalysisResult = require("../models/AnalysisResult");
const User = require("../models/User");
const { analysisQueue } = require("../queue/analysisQueue");
const { generateToken, requireAuth } = require("./auth");
const { createRedisConnection } = require("../config/redis");

const redisClient = createRedisConnection();
const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret_key";

const router = express.Router();

// Health check
router.get("/health", (req, res) => {
  res.json({
    status: "ok"
  });
});

// Demo user signup/login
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

    const token = generateToken(user);

    return res.status(201).json({
      token,
      userId: user._id,
      username: user.username
    });
  } catch (error) {
    return next(error);
  }
});

// Authentication Routes
router.post("/auth/register", async (req, res, next) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({ error: "Username is already taken" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      username,
      email,
      password: hashedPassword
    });

    const token = generateToken(user);
    return res.status(201).json({
      token,
      userId: user._id,
      username: user.username
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/auth/login", async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }

    const user = await User.findOne({ username });
    if (!user || !user.password) {
      return res.status(400).json({ error: "Invalid username or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Invalid username or password" });
    }

    const token = generateToken(user);
    return res.json({
      token,
      userId: user._id,
      username: user.username
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/auth/me", requireAuth, (req, res) => {
  return res.json({
    userId: req.user._id,
    username: req.user.username,
    email: req.user.email
  });
});

// Mint a short-lived stream token (60s expiry)
router.post("/auth/stream-token", requireAuth, async (req, res, next) => {
  try {
    const streamToken = jwt.sign(
      { userId: req.user._id.toString(), type: "stream" },
      JWT_SECRET,
      { expiresIn: "60s" }
    );
    return res.json({ streamToken });
  } catch (error) {
    return next(error);
  }
});

// Exchange one-time OAuth code for full session token
router.post("/auth/github/exchange", async (req, res, next) => {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({ error: "Exchange code is required" });
  }

  try {
    const redisKey = `oauth-code:${code}`;
    const userId = await redisClient.get(redisKey);
    if (!userId) {
      return res.status(400).json({ error: "Invalid or expired exchange code" });
    }

    await redisClient.del(redisKey);

    const user = await User.findById(userId).lean();
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const token = generateToken(user);
    return res.json({
      token,
      userId: user._id,
      username: user.username
    });
  } catch (error) {
    return next(error);
  }
});

// Analyze code routing
router.post("/analyze", requireAuth, async (req, res, next) => {
  try {
    const { repoUrl, geminiApiKey } = req.body;
    const userId = req.user._id;

    if (!repoUrl) {
      return res.status(400).json({
        error: "repoUrl is required"
      });
    }

    const analysis = await Analysis.create({
      userId,
      repoUrl,
      status: "queued"
    });

    await analysisQueue.add("analyze-repo", {
      analysisId: analysis._id.toString(),
      geminiApiKey: geminiApiKey || null
    });

    return res.status(202).json({
      analysisId: analysis._id
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/analyses", requireAuth, async (req, res, next) => {
  try {
    const query = { userId: req.user._id };
    if (req.query.repoUrl) {
      query.repoUrl = req.query.repoUrl;
    }
    const analyses = await Analysis.find(query)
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

router.get("/analyze/:id", requireAuth, async (req, res, next) => {
  try {
    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user._id
    }).lean();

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

// SSE Log Stream Route
router.get("/analyze/:id/stream", async (req, res, next) => {
  const analysisId = req.params.id;
  const { token } = req.query;

  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.type !== "stream") {
        throw new Error("Invalid token type");
      }
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired stream token" });
    }

    const redisKey = `used-stream-token:${token}`;
    const wasUsed = await redisClient.get(redisKey);
    if (wasUsed) {
      return res.status(401).json({ error: "Stream token already used" });
    }
    await redisClient.set(redisKey, "1", "EX", 60);

    const userId = decoded.userId;
    const analysis = await Analysis.findOne({
      _id: analysisId,
      userId
    });

    if (!analysis) {
      return res.status(404).json({ error: "Analysis not found" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("Content-Encoding", "none");
    res.flushHeaders();

    // Send existing logs
    const existingLogs = await AnalysisLog.find({ analysisId }).sort({ timestamp: 1 }).lean();
    res.write(`data: ${JSON.stringify({ type: "init", logs: existingLogs })}\n\n`);

    // Send current status
    res.write(`data: ${JSON.stringify({ type: "status", status: analysis.status })}\n\n`);

    if (analysis.status === "done" || analysis.status === "failed") {
      res.write(`data: ${JSON.stringify({ type: "complete" })}\n\n`);
      return res.end();
    }

    // Subscribe to Redis updates
    const subscriber = createRedisConnection();
    const channel = `analysis-logs:${analysisId}`;

    await subscriber.subscribe(channel);

    subscriber.on("message", (chan, message) => {
      if (chan === channel) {
        const parsed = JSON.parse(message);
        res.write(`data: ${JSON.stringify({ type: "log", log: parsed })}\n\n`);

        if (parsed.stepName === "done" || parsed.stepName === "failed") {
          res.write(`data: ${JSON.stringify({ type: "status", status: parsed.stepName })}\n\n`);
          res.write(`data: ${JSON.stringify({ type: "complete" })}\n\n`);
          setTimeout(() => {
            subscriber.unsubscribe(channel).catch(() => {});
            subscriber.disconnect();
            res.end();
          }, 500);
        }
      }
    });

    req.on("close", async () => {
      try {
        await subscriber.unsubscribe(channel);
        subscriber.disconnect();
      } catch (err) {
        // Suppress print if already disconnected
      }
    });

  } catch (error) {
    return next(error);
  }
});

router.get("/analyze/:id/logs", requireAuth, async (req, res, next) => {
  try {
    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user._id
    }).lean();

    if (!analysis) {
      return res.status(404).json({
        error: "Analysis not found or access denied"
      });
    }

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

router.get("/analyze/:id/result", requireAuth, async (req, res, next) => {
  try {
    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user._id
    }).lean();

    if (!analysis) {
      return res.status(404).json({
        error: "Analysis not found or access denied"
      });
    }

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

router.put("/analyze/:id/checklist", requireAuth, async (req, res, next) => {
  const { checklist } = req.body;

  if (!Array.isArray(checklist)) {
    return res.status(400).json({ error: "Checklist must be an array" });
  }

  try {
    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user._id
    }).lean();

    if (!analysis) {
      return res.status(404).json({
        error: "Analysis not found or access denied"
      });
    }

    const result = await AnalysisResult.findOneAndUpdate(
      { analysisId: req.params.id },
      { onboardingChecklist: checklist },
      { new: true }
    ).lean();

    if (!result) {
      return res.status(404).json({
        error: "Analysis result not found"
      });
    }

    return res.json({
      onboardingChecklist: result.onboardingChecklist
    });
  } catch (error) {
    return next(error);
  }
});

const ChatMessage = require("../models/ChatMessage");

// GitHub OAuth Redirect Endpoint
router.get("/auth/github", (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return res.status(400).send("GitHub client ID is not configured in .env");
  }
  const redirectUri = `${req.protocol}://${req.get("host")}/api/auth/github/callback`;
  res.redirect(`https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=repo,user:email`);
});

// GitHub OAuth Callback Endpoint
router.get("/auth/github/callback", async (req, res, next) => {
  const { code } = req.query;
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!code) {
    return res.redirect("/login?error=Code missing");
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code
      })
    });

    const tokenData = await tokenRes.json();
    if (tokenData.error) {
      throw new Error(tokenData.error_description || tokenData.error);
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        "Authorization": `token ${tokenData.access_token}`,
        "User-Agent": "CodebaseOnboardingAgent"
      }
    });
    const profile = await userRes.json();

    let user = await User.findOne({ githubId: profile.id.toString() });
    if (!user) {
      user = await User.create({
        githubId: profile.id.toString(),
        username: profile.login || `github_${profile.id}`,
        email: profile.email || "",
        githubAccessToken: tokenData.access_token
      });
    } else {
      user.githubAccessToken = tokenData.access_token;
      await user.save();
    }

    const oauthTempCode = crypto.randomBytes(24).toString("hex");
    const redisKey = `oauth-code:${oauthTempCode}`;
    await redisClient.set(redisKey, user._id.toString(), "EX", 60);

    const frontendUrl = process.env.NODE_ENV === "production" ? "" : "http://localhost:5173";
    return res.redirect(`${frontendUrl}/login?code=${oauthTempCode}`);
  } catch (err) {
    console.error("OAuth error:", err);
    const frontendUrl = process.env.NODE_ENV === "production" ? "" : "http://localhost:5173";
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(err.message)}`);
  }
});

// Persistent Chat endpoints (GET history)
router.get("/analyze/:id/chat", requireAuth, async (req, res, next) => {
  try {
    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user._id
    }).lean();

    if (!analysis) {
      return res.status(404).json({ error: "Analysis not found or access denied" });
    }

    const messages = await ChatMessage.find({ analysisId: req.params.id })
      .sort({ timestamp: 1 })
      .lean();

    return res.json({ messages });
  } catch (error) {
    return next(error);
  }
});

// POST new chat message
router.post("/analyze/:id/chat", requireAuth, async (req, res, next) => {
  const analysisId = req.params.id;
  const { messages, geminiApiKey } = req.body;

  try {
    const analysis = await Analysis.findOne({
      _id: analysisId,
      userId: req.user._id
    }).lean();

    if (!analysis) {
      return res.status(404).json({ error: "Analysis not found or access denied" });
    }

    const result = await AnalysisResult.findOne({ analysisId }).lean();
    if (!result) {
      return res.status(404).json({ error: "Analysis result not found" });
    }

    const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({ error: "Gemini API key is required to use Chat Buddy" });
    }

    const graph = result.dependencyGraph || {};
    const systemPrompt = `You are a helpful software engineering buddy who assists onboarding developers. You are explaining the codebase of ${analysis.repoUrl}.
Stack: ${graph.framework || "Unknown"} (${graph.language || "Unknown"}).
Files Scanned: ${graph.files?.length || 0}.
Core Hub Files: ${result.hubFiles?.map(h => h.path).join(", ") || "None detected"}.
Fragile Files: ${result.fragileFiles?.map(f => f.path).join(", ") || "None detected"}.

Onboarding Guide Context:
${result.onboardingDoc}

Provide helpful, accurate, technical responses using context from the codebase. Write clean, relevant snippets when requested. Do not make up files.`;

    const contents = messages.map(msg => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }]
    }));

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: contents
      })
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error(errBody.error?.message || `Gemini API returned status ${response.status}`);
    }

    const data = await response.json();
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!replyText) {
      throw new Error("Empty reply returned by Gemini API");
    }

    // Save to Database
    const userMessageText = messages[messages.length - 1].content;
    await ChatMessage.create({
      analysisId,
      role: "user",
      content: userMessageText
    });

    await ChatMessage.create({
      analysisId,
      role: "assistant",
      content: replyText
    });

    return res.json({ reply: replyText });
  } catch (error) {
    return next(error);
  }
});

// Fetch raw file content from GitHub raw content service
router.get("/analyze/:id/file", requireAuth, async (req, res, next) => {
  const { path: filePath } = req.query;

  if (!filePath) {
    return res.status(400).json({ error: "Query parameter 'path' is required" });
  }

  try {
    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user._id
    }).lean();

    if (!analysis) {
      return res.status(404).json({ error: "Analysis not found or access denied" });
    }

    // Extract github user/repo path from url
    const parsedUrl = new URL(analysis.repoUrl);
    const repoPath = parsedUrl.pathname.replace(/^\/|\/$/g, ""); // e.g. "expressjs/express"

    // Try fetching from main branch, fall back to master
    let response = await fetch(`https://raw.githubusercontent.com/${repoPath}/main/${filePath}`);
    if (!response.ok) {
      response = await fetch(`https://raw.githubusercontent.com/${repoPath}/master/${filePath}`);
    }

    if (!response.ok) {
      return res.status(404).json({ error: "Could not retrieve file content from Github" });
    }

    const content = await response.text();
    return res.json({ content });
  } catch (error) {
    return next(error);
  }
});

// AI Refactor Sandbox route
router.post("/analyze/:id/refactor", requireAuth, async (req, res, next) => {
  const { filePath, code, prompt, geminiApiKey } = req.body;

  if (!filePath || !code || !prompt) {
    return res.status(400).json({ error: "filePath, code, and prompt are required" });
  }

  try {
    const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({ error: "Gemini API key is required to use AI Refactoring" });
    }

    const systemPrompt = `You are a professional software engineer. Refactor the provided code file according to the user's instructions.
Return ONLY the refactored code file contents. Do not include markdown wraps (like \`\`\`javascript) or descriptions. Just return the pure code content.`;

    const userPrompt = `File: ${filePath}

Current Code:
\`\`\`
${code}
\`\`\`

Refactoring instructions:
${prompt}`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [{
          parts: [{ text: userPrompt }]
        }]
      })
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error(errBody.error?.message || `Gemini API returned status ${response.status}`);
    }

    const data = await response.json();
    let replyText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!replyText) {
      throw new Error("Empty reply returned by Gemini API");
    }

    // Clean up typical markdown backticks if generated
    replyText = replyText.replace(/^```[a-zA-Z]*\n/, "").replace(/\n```$/, "");

    return res.json({ refactoredCode: replyText });
  } catch (error) {
    return next(error);
  }
});

// System Queue Diagnostics endpoint
router.get("/system/queue", requireAuth, async (req, res, next) => {
  try {
    const jobCounts = await analysisQueue.getJobCounts();
    return res.json({ jobCounts });
  } catch (error) {
    return next(error);
  }
});

router.get("/compare", requireAuth, async (req, res, next) => {
  const { id1, id2 } = req.query;

  if (!id1 || !id2) {
    return res.status(400).json({ error: "Both id1 and id2 parameters are required" });
  }

  try {
    const [a1, a2] = await Promise.all([
      Analysis.findOne({ _id: id1, userId: req.user._id }).lean(),
      Analysis.findOne({ _id: id2, userId: req.user._id }).lean()
    ]);

    if (!a1 || !a2) {
      return res.status(404).json({ error: "One or both analyses not found or access denied" });
    }

    const [r1, r2] = await Promise.all([
      AnalysisResult.findOne({ analysisId: id1 }).lean(),
      AnalysisResult.findOne({ analysisId: id2 }).lean()
    ]);

    return res.json({
      repo1: { meta: a1, result: r1 },
      repo2: { meta: a2, result: r2 }
    });
  } catch (error) {
    return next(error);
  }
});

// Direct GitHub Commit & Pull Request write-back
router.post("/analyze/:id/commit-pr", requireAuth, async (req, res, next) => {
  const { filePath, code, branchName, commitMessage, prTitle } = req.body;
  const analysisId = req.params.id;

  if (!filePath || !code || !branchName || !commitMessage || !prTitle) {
    return res.status(400).json({ error: "filePath, code, branchName, commitMessage, and prTitle are required" });
  }

  try {
    const user = await User.findById(req.user._id);
    const token = user.githubAccessToken;

    if (!token) {
      return res.status(400).json({ error: "You must be logged in with GitHub to commit and create PRs." });
    }

    const analysis = await Analysis.findOne({ _id: analysisId, userId: req.user._id }).lean();
    if (!analysis) {
      return res.status(404).json({ error: "Analysis not found or access denied" });
    }

    const parsedUrl = new URL(analysis.repoUrl);
    const repoPath = parsedUrl.pathname.replace(/^\/|\/$/g, ""); // e.g. "org/repo"

    // 1. Fetch repo to get default branch
    const repoRes = await fetch(`https://api.github.com/repos/${repoPath}`, {
      headers: {
        "Authorization": `token ${token}`,
        "User-Agent": "CodebaseOnboardingAgent",
        "Accept": "application/vnd.github.v3+json"
      }
    });

    if (!repoRes.ok) {
      const err = await repoRes.json().catch(() => ({}));
      throw new Error(`Failed to fetch repo info from GitHub: ${err.message || repoRes.statusText}`);
    }
    const repoInfo = await repoRes.json();
    const defaultBranch = repoInfo.default_branch || "main";

    // 2. Get latest commit SHA on default branch
    const refRes = await fetch(`https://api.github.com/repos/${repoPath}/git/ref/heads/${defaultBranch}`, {
      headers: {
        "Authorization": `token ${token}`,
        "User-Agent": "CodebaseOnboardingAgent"
      }
    });
    if (!refRes.ok) {
      throw new Error(`Failed to fetch branch ref for ${defaultBranch}`);
    }
    const refInfo = await refRes.json();
    const baseCommitSha = refInfo.object.sha;

    // 3. Create branch
    const createBranchRes = await fetch(`https://api.github.com/repos/${repoPath}/git/refs`, {
      method: "POST",
      headers: {
        "Authorization": `token ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "CodebaseOnboardingAgent"
      },
      body: JSON.stringify({
        ref: `refs/heads/${branchName}`,
        sha: baseCommitSha
      })
    });

    if (!createBranchRes.ok && createBranchRes.status !== 422) { // 422 usually means branch already exists
      const err = await createBranchRes.json().catch(() => ({}));
      throw new Error(`Failed to create branch: ${err.message || createBranchRes.statusText}`);
    }

    // 4. Check if file already exists on this new branch to get its SHA (needed for updates)
    let fileSha = undefined;
    const fileCheckRes = await fetch(`https://api.github.com/repos/${repoPath}/contents/${filePath}?ref=${branchName}`, {
      headers: {
        "Authorization": `token ${token}`,
        "User-Agent": "CodebaseOnboardingAgent"
      }
    });
    if (fileCheckRes.ok) {
      const fileData = await fileCheckRes.json();
      fileSha = fileData.sha;
    }

    // 5. Create or update file content
    const commitRes = await fetch(`https://api.github.com/repos/${repoPath}/contents/${filePath}`, {
      method: "PUT",
      headers: {
        "Authorization": `token ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "CodebaseOnboardingAgent"
      },
      body: JSON.stringify({
        message: commitMessage,
        content: Buffer.from(code).toString("base64"),
        branch: branchName,
        sha: fileSha
      })
    });

    if (!commitRes.ok) {
      const err = await commitRes.json().catch(() => ({}));
      throw new Error(`Failed to commit file content: ${err.message || commitRes.statusText}`);
    }

    // 6. Create Pull Request
    const prRes = await fetch(`https://api.github.com/repos/${repoPath}/pulls`, {
      method: "POST",
      headers: {
        "Authorization": `token ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "CodebaseOnboardingAgent"
      },
      body: JSON.stringify({
        title: prTitle,
        head: branchName,
        base: defaultBranch,
        body: `This Pull Request was generated automatically by Codebase Onboarding Agent.

Refactored file: \`${filePath}\``
      })
    });

    if (!prRes.ok) {
      const err = await prRes.json().catch(() => ({}));
      throw new Error(`Failed to create pull request: ${err.message || prRes.statusText}`);
    }
    const prInfo = await prRes.json();

    return res.json({ prUrl: prInfo.html_url, prNumber: prInfo.number });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
