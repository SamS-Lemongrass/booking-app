const fs = require("fs");
const path = require("path");
const archiver = require("archiver");

const copyRecursiveSync = (src, dest) => {
  if (!fs.existsSync(src)) {
    throw new Error(`Source path does not exist: ${src}`);
  }

  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      const lowerEntry = entry.toLowerCase();
      if (entry === "dist" || lowerEntry.endsWith(".zip")) continue;
      const srcPath = path.join(src, entry);
      const destPath = path.join(dest, entry);
      copyRecursiveSync(srcPath, destPath);
    }
    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
};

const zipDirectory = (sourceDir, zipPath) =>
  new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver("zip", { zlib: { level: 9 } });

    output.on("close", resolve);
    archive.on("error", reject);
    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize();
  });

const main = async () => {
  const appName = process.argv[2];
  if (!appName) {
    throw new Error("Usage: node build-html5.js <appName>");
  }

  const rootDir = process.cwd();
  const distDir = path.join(rootDir, "dist");
  const tmpZipPath = path.join(rootDir, `${appName}.zip`);
  const distZipPath = path.join(distDir, `${appName}.zip`);

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.rmSync(tmpZipPath, { force: true });
  fs.mkdirSync(distDir, { recursive: true });

  copyRecursiveSync(rootDir, distDir);
  await zipDirectory(distDir, tmpZipPath);
  fs.renameSync(tmpZipPath, distZipPath);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
