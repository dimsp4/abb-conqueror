const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const { createWriteStream } = require('fs');

const BUNDLETOOL_VERSION = '1.18.3';
const CACHE_DIR = path.join(os.homedir(), '.aab-conqueror', 'cache');

/**
 * Check if Java is installed
 */
function checkJava() {
  try {
    execSync('java -version 2>&1', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get path to cached bundletool JAR
 */
function getBundletoolPath() {
  return path.join(CACHE_DIR, `bundletool-all-${BUNDLETOOL_VERSION}.jar`);
}

/**
 * Download bundletool JAR from GitHub releases using curl
 */
async function downloadBundletool() {
  const jarPath = getBundletoolPath();

  if (fs.existsSync(jarPath)) {
    fs.unlinkSync(jarPath); // Remove corrupt file if exists
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const url = `https://github.com/google/bundletool/releases/download/${BUNDLETOOL_VERSION}/bundletool-all-${BUNDLETOOL_VERSION}.jar`;

  console.log(`Downloading bundletool ${BUNDLETOOL_VERSION}...`);

  try {
    execSync(`curl -L -o "${jarPath}" "${url}"`, { stdio: 'inherit' });
    console.log('Download complete.');
    return jarPath;
  } catch (err) {
    throw new Error(`Failed to download bundletool: ${err.message}`);
  }
}

/**
 * Ensure bundletool JAR is available, download if needed
 */
async function ensureBundletool() {
  const jarPath = getBundletoolPath();
  if (!fs.existsSync(jarPath)) {
    await downloadBundletool();
  }
  return jarPath;
}

module.exports = { checkJava, ensureBundletool, getBundletoolPath };
