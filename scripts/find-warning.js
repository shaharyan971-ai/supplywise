const fs = require("fs");
const path = require("path");

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach((f) => {
    let dirPath = path.join(dir, f);
    let isDirectory = fs.statSync(dirPath).isDirectory();
    if (isDirectory) {
      if (f !== "node_modules" && f !== ".next" && f !== "dist" && f !== ".git") {
        walkDir(dirPath, callback);
      }
    } else {
      callback(dirPath);
    }
  });
}

console.log("Searching for warning text...");
walkDir(path.join(__dirname, ".."), (filePath) => {
  if (filePath.endsWith(".ts") || filePath.endsWith(".tsx")) {
    const content = fs.readFileSync(filePath, "utf8");
    if (content.includes("Catalog") || content.includes("not found")) {
      const lines = content.split("\n");
      lines.forEach((line, idx) => {
        if (line.includes("not found") || line.includes("Catalog")) {
          console.log(`${filePath}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
  }
});
