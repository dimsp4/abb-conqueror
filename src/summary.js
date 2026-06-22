const { execSync } = require('child_process');
const os = require('os');

/**
 * Map SDK integer to human-readable Android version name
 */
const SDK_VERSION_MAP = {
  1:  'Android 1.0',
  2:  'Android 1.1',
  3:  'Android 1.5 (Cupcake)',
  4:  'Android 1.6 (Donut)',
  5:  'Android 2.0 (Eclair)',
  6:  'Android 2.0.1 (Eclair)',
  7:  'Android 2.1 (Eclair)',
  8:  'Android 2.2 (Froyo)',
  9:  'Android 2.3 (Gingerbread)',
  10: 'Android 2.3.3 (Gingerbread)',
  11: 'Android 3.0 (Honeycomb)',
  12: 'Android 3.1 (Honeycomb)',
  13: 'Android 3.2 (Honeycomb)',
  14: 'Android 4.0 (ICS)',
  15: 'Android 4.0.3 (ICS)',
  16: 'Android 4.1 (Jelly Bean)',
  17: 'Android 4.2 (Jelly Bean)',
  18: 'Android 4.3 (Jelly Bean)',
  19: 'Android 4.4 (KitKat)',
  20: 'Android 4.4W (KitKat)',
  21: 'Android 5.0 (Lollipop)',
  22: 'Android 5.1 (Lollipop)',
  23: 'Android 6.0 (Marshmallow)',
  24: 'Android 7.0 (Nougat)',
  25: 'Android 7.1 (Nougat)',
  26: 'Android 8.0 (Oreo)',
  27: 'Android 8.1 (Oreo)',
  28: 'Android 9 (Pie)',
  29: 'Android 10',
  30: 'Android 11',
  31: 'Android 12',
  32: 'Android 12L',
  33: 'Android 13',
  34: 'Android 14',
  35: 'Android 15',
  36: 'Android 16',
};

function getSdkLabel(sdkStr) {
  const n = parseInt(sdkStr, 10);
  if (isNaN(n)) return sdkStr;
  return SDK_VERSION_MAP[n] ? `${n}  (${SDK_VERSION_MAP[n]})` : `${n}`;
}

/**
 * List ZIP entries of the AAB file using platform-native tools.
 * Returns raw stdout string or null on failure.
 */
function listAabEntries(aabPath) {
  try {
    if (os.platform() === 'win32') {
      return execSync(`tar -tf "${aabPath}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } else {
      return execSync(`unzip -l "${aabPath}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    }
  } catch {
    return null;
  }
}

/**
 * Parse supported ABIs from a ZIP listing of an AAB file.
 * AAB stores native libs under base/lib/{abi}/
 */
function parseAbis(listing) {
  if (!listing) return [];
  const abiSet = new Set();
  const lines = listing.split('\n');
  for (const line of lines) {
    // Match paths like: base/lib/arm64-v8a/libfoo.so
    const m = line.match(/lib\/(arm64-v8a|armeabi-v7a|armeabi|x86_64|x86|mips64|mips)\//);
    if (m) abiSet.add(m[1]);
  }
  return [...abiSet].sort();
}

/**
 * Parse screen densities from a ZIP listing of an AAB file.
 * Looks for res/drawable-{density} directories.
 */
function parseDensities(listing) {
  if (!listing) return [];
  const densityOrder = ['ldpi', 'mdpi', 'tvdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
  const densitySet = new Set();
  const lines = listing.split('\n');
  for (const line of lines) {
    const m = line.match(/res\/drawable-(ldpi|mdpi|tvdpi|hdpi|xhdpi|xxhdpi|xxxhdpi)[-/]/);
    if (m) densitySet.add(m[1]);
  }
  // Return in logical density order
  return densityOrder.filter((d) => densitySet.has(d));
}

/**
 * Extract AAB summary from an AAB file using bundletool dump manifest
 * and native ZIP listing tools.
 *
 * @param {string} aabPath - Path to the .aab file
 * @param {string} jarPath - Path to the bundletool JAR
 * @returns {object|null} Summary object or null if extraction fails
 */
function extractAABSummary(aabPath, jarPath) {
  try {
    // --- 1. Dump manifest via bundletool ---
    const manifestXml = execSync(
      `java -jar "${jarPath}" dump manifest --bundle="${aabPath}"`,
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );

    // Package name
    const packageMatch = manifestXml.match(/\bpackage\s*=\s*["']([^"']+)["']/);
    const packageName = packageMatch ? packageMatch[1] : 'unknown';

    // Version name
    const versionNameMatch = manifestXml.match(/android:versionName\s*=\s*["']([^"']+)["']/);
    const versionName = versionNameMatch ? versionNameMatch[1] : 'unknown';

    // Version code
    const versionCodeMatch = manifestXml.match(/android:versionCode\s*=\s*["']([^"']+)["']/);
    const versionCode = versionCodeMatch ? versionCodeMatch[1] : 'unknown';

    // Min SDK
    const minSdkMatch = manifestXml.match(/android:minSdkVersion\s*=\s*["']([^"']+)["']/);
    const minSdk = minSdkMatch ? minSdkMatch[1] : 'unknown';

    // Target SDK
    const targetSdkMatch = manifestXml.match(/android:targetSdkVersion\s*=\s*["']([^"']+)["']/);
    const targetSdk = targetSdkMatch ? targetSdkMatch[1] : 'unknown';

    // Permissions
    const permissions = [];
    const permRegex = /uses-permission[^>]+android:name\s*=\s*["']([^"']+)["']/g;
    let permMatch;
    while ((permMatch = permRegex.exec(manifestXml)) !== null) {
      permissions.push(permMatch[1]);
    }

    // --- 2. List AAB ZIP entries for ABIs and densities ---
    const listing = listAabEntries(aabPath);
    const abis = parseAbis(listing);
    const densities = parseDensities(listing);

    return {
      packageName,
      versionName,
      versionCode,
      minSdk,
      targetSdk,
      abis,
      densities,
      permissions
    };
  } catch {
    return null;
  }
}

module.exports = { extractAABSummary, getSdkLabel };
