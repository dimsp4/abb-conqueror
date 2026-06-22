const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const { checkJava, ensureBundletool } = require('./bundletool');
const { discoverAABFiles } = require('./discover');
const { findSigningConfig, detectBuildType } = require('./signing');
const { extractAAB, getRepoName } = require('./extract');
const {
  selectAABFiles,
  confirmSigning,
  confirmExtract,
  showBanner,
  showSection,
  showSuccess,
  showError,
  showInfo,
  showAABSummary
} = require('./ui');
const { extractAABSummary } = require('./summary');
const { Select } = require('./prompts');

const BASE_DIR = path.join(os.homedir(), '.aab-conqueror');

/**
 * Reveal file or directory in system file explorer
 */
function revealInFinder(targetPath) {
  const platform = os.platform();

  // If the target file does not exist, fall back to its parent directory
  let resolvedPath = targetPath;
  if (!fs.existsSync(resolvedPath)) {
    resolvedPath = path.dirname(targetPath);
  }

  // If even the directory doesn't exist, nothing to reveal
  if (!fs.existsSync(resolvedPath)) {
    return false;
  }

  try {
    if (platform === 'darwin') {
      // -R selects the file in Finder; for a directory it opens it
      execSync(`open -R "${resolvedPath}"`, { stdio: 'ignore' });
    } else if (platform === 'win32') {
      if (fs.statSync(resolvedPath).isDirectory()) {
        execSync(`explorer "${resolvedPath}"`, { stdio: 'ignore' });
      } else {
        execSync(`explorer /select,"${resolvedPath}"`, { stdio: 'ignore' });
      }
    } else {
      // Linux: open the directory containing the target
      const dir = fs.statSync(resolvedPath).isDirectory()
        ? resolvedPath
        : path.dirname(resolvedPath);
      execSync(`xdg-open "${dir}"`, { stdio: 'ignore' });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Format bytes to human readable
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Print help manual
 */
function showHelp() {
  console.log(`
  Usage: aab-conqueror [options] [path]

  Extract AAB files and generate universal APK effortlessly.

  Arguments:
    path             Path to an .aab file or a directory to scan.
                     If omitted, the current directory will be scanned.

  Options:
    -h, --help       Show this help message and exit
    -v, --version    Show version and exit

  Examples:
    aab-conqueror
    aab-conqueror ./app-release.aab
    aab-conqueror ~/Downloads/my-app/
  `);
}

/**
 * Main interactive CLI
 */
async function main() {
  const args = process.argv.slice(2);
  let targetPath = process.cwd();
  let directFileMode = false;

  // Parse arguments
  for (let arg of args) {
    if (arg === '-h' || arg === '--help') {
      showHelp();
      process.exit(0);
    } else if (arg === '-v' || arg === '--version') {
      const pkg = require('../package.json');
      console.log(`v${pkg.version}`);
      process.exit(0);
    } else if (!arg.startsWith('-')) {
      targetPath = path.resolve(arg);
    }
  }

  showBanner();

  // 1. Check Java
  showSection('Checking Prerequisites');
  if (!checkJava()) {
    showError('Java not found. Please install JDK/JRE.');
    process.exit(1);
  }
  showSuccess('Java found');

  // 2. Discover AAB files or set exact file
  let selectedFiles = [];
  
  if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile() && targetPath.endsWith('.aab')) {
    directFileMode = true;
    selectedFiles = [ targetPath ];
    showSection('Target File');
    showInfo(`File: ${path.basename(targetPath)}`);
  } else {
    showSection('Scanning Directory');
    showInfo(`Scanning: ${targetPath}`);

    const rawFiles = discoverAABFiles(targetPath);

    if (rawFiles.length === 0) {
      showError('No .aab files found in target directory.');
      process.exit(1);
    }

    showSuccess(`Found ${rawFiles.length} AAB file(s)`);

    // 3. Get file info
    const aabFiles = rawFiles.map((f) => ({
      path: f,
      name: path.basename(f),
      size: formatBytes(fs.statSync(f).size)
    }));

    // 4. Select files to process
    showSection('Select Files');
    try {
      selectedFiles = await selectAABFiles(aabFiles);
    } catch (err) {
      if (err.message === 'canceled') {
        showInfo('Selection cancelled.');
        process.exit(0);
      }
      throw err;
    }

    if (selectedFiles.length === 0) {
      showError('No files selected.');
      process.exit(0);
    }
    showSuccess(`${selectedFiles.length} file(s) selected`);
  }

  // 5. Check signing config
  let signingConfig = null;
  let useSigning = false;

  showSection('Signing Config');

  // Detect build type from first selected AAB
  const buildType = detectBuildType(selectedFiles[0]);
  showInfo(`Detected build type: ${buildType}`);

  signingConfig = findSigningConfig(selectedFiles[0]);

  if (signingConfig) {
    showInfo('Signing config detected in properties file');
    if (signingConfig.storePassword && signingConfig.keyAlias) {
      showSuccess(`Keystore: ${path.basename(signingConfig.storeFile)}`);
      showSuccess(`Alias: ${signingConfig.keyAlias}`);
    }
    try {
      useSigning = await confirmSigning();
    } catch (err) {
      if (err.message === 'canceled') {
        showInfo('Signing selection cancelled. Proceeding without signing.');
        useSigning = false;
      }
    }
  } else {
    showInfo('No signing config found');
  }

  // 6. Confirm extraction
  showSection('Confirm');
  let confirmExtract = true;
  try {
    confirmExtract = await require('./ui').confirmExtract(selectedFiles.length);
  } catch (err) {
    if (err.message === 'canceled') {
      showInfo('Extraction cancelled.');
      process.exit(0);
    }
  }

  if (!confirmExtract) {
    showInfo('Extraction cancelled.');
    process.exit(0);
  }

  // 7. Ensure bundletool
  showSection('Bundletool');
  const jarPath = await ensureBundletool();
  showSuccess('Bundletool ready');

  // 8. Process files
  showSection('Extracting');

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < selectedFiles.length; i++) {
    const aabFile = selectedFiles[i];
    const bundleName = path.basename(aabFile, '.aab');
    const outputPath = path.join('/tmp/aab-conqueror', bundleName);

    process.stdout.write(`  [${i + 1}/${selectedFiles.length}] ${bundleName}... `);

    try {
      await extractAAB(
        aabFile,
        useSigning ? signingConfig : null,
        jarPath
      );
      console.log('\x1b[32m✓\x1b[0m');
      successCount++;
    } catch (err) {
      console.log('\x1b[31m✗\x1b[0m');
      showError(`${err.message}`);
      failCount++;
    }
  }

  // 9. Show results
  showSection('Results');
  showSuccess(`${successCount} file(s) extracted successfully`);

  if (failCount > 0) {
    showError(`${failCount} file(s) failed`);
  }

  console.log('');
  selectedFiles.forEach((f) => {
    const bundleName = path.basename(f, '.aab');
    const repoName = getRepoName(f);
    const apkPath = path.join(BASE_DIR, 'output', repoName, bundleName, 'universal.apk');
    console.log(`  → ${apkPath}`);
  });

  // 10. Show AAB summary for each successfully processed file
  for (const f of selectedFiles) {
    const bundleName = path.basename(f, '.aab');
    const summary = extractAABSummary(f, jarPath);
    showAABSummary(summary, bundleName);
  }

  if (successCount > 0) {
    const firstFile = selectedFiles[0];
    const firstBundleName = path.basename(firstFile, '.aab');
    const firstRepoName = getRepoName(firstFile);
    const firstApkPath = path.join(BASE_DIR, 'output', firstRepoName, firstBundleName, 'universal.apk');
    // Fall back to the output directory if the APK file itself doesn't exist
    const revealTarget = fs.existsSync(firstApkPath)
      ? firstApkPath
      : path.join(BASE_DIR, 'output', firstRepoName, firstBundleName);

    showSection('Open APK');
    try {
      const answer = await new Select({
        name: 'reveal',
        message: 'Reveal output in Finder/Explorer?',
        choices: ['Yes', 'No']
      }).run();

      if (answer === 'Yes') {
        if (revealInFinder(revealTarget)) {
          showSuccess('Opened in Finder');
        } else {
          showError('Failed to open file explorer');
        }
      }
    } catch (err) {
      // User cancelled, do nothing
    }
  }

  console.log('');
}

main().catch((err) => {
  showError(err.message);
  process.exit(1);
});
