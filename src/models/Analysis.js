const mongoose = require("mongoose");

const analysisSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  repoUrl: {
    type: String,
    required: true,
    trim: true
  },
  status: {
    type: String,
    enum: ["queued", "running", "done", "failed"],
    default: "queued",
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("Analysis", analysisSchema);
