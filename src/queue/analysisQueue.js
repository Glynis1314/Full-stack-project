const { Queue } = require("bullmq");
const { createRedisConnection } = require("../config/redis");

const analysisQueue = new Queue("analysis-queue", {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000
    },
    removeOnComplete: true,
    removeOnFail: true
  }
});

module.exports = {
  analysisQueue
};
