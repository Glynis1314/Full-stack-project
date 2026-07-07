const IORedis = require("ioredis");
const { redisUrl } = require("./env");

function createRedisConnection() {
  return new IORedis(redisUrl, {
    maxRetriesPerRequest: null
  });
}

module.exports = {
  createRedisConnection
};
