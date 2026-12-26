const { exec } = require("child_process");
const fs = require("fs");
const path = require("path");

const version = JSON.parse(
  fs.readFileSync("./package.json", { encoding: "utf-8" }),
).version;

const args = process.argv.slice(2);
let target;

if (args[0] === "--target") {
  target = args[1];
}

if (!fs.existsSync("build")) {
  fs.mkdirSync("build");
}

const isPreRelease = args.includes("--pre-release");

const vsceBin = path.join(
  __dirname,
  "..",
  "node_modules",
  "@vscode",
  "vsce",
  "vsce",
);

let command = isPreRelease
  ? `node "${vsceBin}" package --out ./build --pre-release --no-dependencies` // --yarn"
  : `node "${vsceBin}" package --out ./build --no-dependencies`; // --yarn";

if (target) {
  command += ` --target ${target}`;
}

exec(command, (error) => {
  if (error) {
    throw error;
  }
  const vsixName = target
    ? `aivenue-${target}-${version}.vsix`
    : `aivenue-${version}.vsix`;
  console.log(
    `vsce package completed - extension created at extensions/vscode/build/${vsixName}`,
  );
});
