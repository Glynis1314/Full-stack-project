const { Queue } = require("bullmq");
const { createRedisConnection } = require("../config/redis");

const analysisQueue = new Queue("analysis-queue", {
  connection: createRedisConnection()
});

module.exports = {
  analysisQueue
};
