const mongoose = require("mongoose");
const { mongodbUri } = require("./env");

async function connectDatabase() {
  if (!mongodbUri) {
    throw new Error("MONGODB_URI is required");
  }

  mongoose.connection.on("connected", () => {
    console.log("MongoDB connected");
  });

  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error);
  });

  return mongoose.connect(mongodbUri);
}

module.exports = {
  connectDatabase
};
