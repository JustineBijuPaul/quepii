const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");
const fs = require("node:fs");

const projectRoot = __dirname;
// Standalone APK staging lives under dist/mobile-standalone — stay local there.
const isStandalone = fs.existsSync(path.join(projectRoot, "vendor"));
const workspaceRoot = isStandalone
  ? projectRoot
  : path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);
config.watchFolders = isStandalone ? [projectRoot] : [workspaceRoot];
config.resolver.nodeModulesPaths = isStandalone
  ? [path.resolve(projectRoot, "node_modules")]
  : [
      path.resolve(projectRoot, "node_modules"),
      path.resolve(workspaceRoot, "node_modules"),
    ];
config.resolver.disableHierarchicalLookup = false;
config.resolver.unstable_enableSymlinks = true;

module.exports = config;
