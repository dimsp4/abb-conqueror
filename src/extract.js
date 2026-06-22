const { execSync } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const BASE_DIR = path.join(os.homedir(), '.aab-conqueror');

/**
 * Get repository name from AAB path
 */
function getRepoName(aabPath) {
  // Find 'android' directory in path and get parent
  const androidIndex = aabPath.indexOf('/android/');
  if (androidIndex > 0) {
    const projectRoot = aabPath.substring(0, androidIndex);
    return path.basename(projectRoot);
  }
  return 'unknown';
}

/**
 * Extract AAB file and generate universal APK
 */
async function extractAAB(aabFile, signingConfig, jarPath) {
  const bundleName = path.basename(aabFile, '.aab');
  const repoName = getRepoName(aabFile);
  const outputDir = path.join(BASE_DIR, 'output', repoName, bundleName);

  // Clean up existing folder if it exists
  if (fs.existsSync(outputDir)) {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }

  // Create output directory
  fs.mkdirSync(outputDir, { recursive: true });

  const apksPath = path.join(outputDir, 'app.apks');

  // Build bundletool command
  let cmd = `java -jar "${jarPath}" build-apks --bundle="${aabFile}" --output="${apksPath}" --mode=universal`;

  if (signingConfig && signingConfig.storeFile) {
    cmd += ` --ks="${signingConfig.storeFile}"`;
    cmd += ` --ks-pass=pass:${signingConfig.storePassword || ''}`;
    cmd += ` --ks-key-alias=${signingConfig.keyAlias || ''}`;
    cmd += ` --key-pass=pass:${signingConfig.keyPassword || signingConfig.storePassword || ''}`;
  }

  console.log(`Running bundletool...`);
  console.log(`Output directory: ${outputDir}`);

  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch (err) {
    throw new Error(`Bundletool failed: ${err.message}`);
  }

  // Extract universal.apk from the apks file (which is a ZIP)
  if (fs.existsSync(apksPath)) {
    console.log('Extracting universal.apk from app.apks...');
    const destPath = path.join(outputDir, 'universal.apk');

    try {
      if (os.platform() === 'win32') {
        // Windows 10+ has tar.exe built-in, which supports ZIP
        execSync(`tar -xf "${apksPath}" universal.apk`, { cwd: outputDir, stdio: 'ignore' });
      } else {
        // macOS/Linux
        execSync(`unzip -j -o "${apksPath}" universal.apk -d "${outputDir}"`, { stdio: 'ignore' });
      }

      if (fs.existsSync(destPath)) {
        console.log(`Universal APK: ${destPath}`);
      } else {
        throw new Error('File not created');
      }
    } catch (err) {
      console.log('Note: Could not extract universal.apk from app.apks');
      console.log(`Error details: ${err.message}`);
    }
  }

  // Write summary.json to output directory
  try {
    const summary = require('./summary').extractAABSummary(aabFile, jarPath);
    if (summary) {
      const summaryPath = path.join(outputDir, 'summary.json');
      const summaryData = {
        ...summary,
        extractedAt: new Date().toISOString()
      };
      fs.writeFileSync(summaryPath, JSON.stringify(summaryData, null, 2));
      console.log(`Summary: ${summaryPath}`);
    }
  } catch (err) {
    console.log('Note: Could not write summary file');
  }

  console.log(`Done! Output: ${outputDir}`);
}

module.exports = { extractAAB, getRepoName };
