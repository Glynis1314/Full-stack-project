const mongoose = require("mongoose");

const analysisLogSchema = new mongoose.Schema({
  analysisId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Analysis",
    required: true
  },
  stepName: {
    type: String,
    required: true,
    trim: true
  },
  message: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("AnalysisLog", analysisLogSchema);
