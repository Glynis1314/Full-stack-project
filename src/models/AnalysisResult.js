const mongoose = require("mongoose");

const hubFileSchema = new mongoose.Schema(
  {
    path: {
      type: String,
      required: true
    },
    importedBy: {
      type: Number,
      default: 0
    }
  },
  { _id: false }
);

const fragileFileSchema = new mongoose.Schema(
  {
    path: {
      type: String,
      required: true
    },
    bugfixCommits: {
      type: Number,
      default: 0
    },
    authors: {
      type: [String],
      default: []
    }
  },
  { _id: false }
);

const analysisResultSchema = new mongoose.Schema({
  analysisId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Analysis",
    required: true,
    unique: true
  },
  entryPoints: {
    type: [String],
    default: []
  },
  hubFiles: {
    type: [hubFileSchema],
    default: []
  },
  fragileFiles: {
    type: [fragileFileSchema],
    default: []
  },
  onboardingDoc: {
    type: String,
    default: ""
  },
  securityIssues: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  devopsConfigs: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  dependencyGraph: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  onboardingChecklist: {
    type: [{
      text: { type: String, required: true },
      completed: { type: Boolean, default: false },
      isDefault: { type: Boolean, default: false }
    }],
    default: []
  }
});

module.exports = mongoose.model("AnalysisResult", analysisResultSchema);
