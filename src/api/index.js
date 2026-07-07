const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { port } = require("../config/env");
const { connectDatabase } = require("../config/database");
const routes = require("./routes");

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api", routes);
app.use(routes);

const frontendDistPath = path.join(__dirname, "..", "..", "dist");
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(frontendDistPath, "index.html"));
  });
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({
    error: "Internal server error"
  });
});

async function startServer() {
  await connectDatabase();

  app.listen(port, () => {
    console.log(`API listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start API:", error);
  process.exit(1);
});
