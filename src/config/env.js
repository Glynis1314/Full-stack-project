require("dotenv").config();

module.exports = {
  mongodbUri: process.env.MONGODB_URI,
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
  port: process.env.PORT || 3000
};
