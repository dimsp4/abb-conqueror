const fs = require('fs');
const path = require('path');

/**
 * Detect build type from AAB path or filename
 */
function detectBuildType(aabPath) {
  const lower = aabPath.toLowerCase();
  if (lower.includes('productionrelease') ||
      lower.includes('/release/') ||
      lower.includes('-release') ||
      lower.includes('release.aab')) {
    return 'release';
  }
  return 'debug';
}

/**
 * Find actual keystore path by searching parent directories
 */
function findKeystorePath(storeFileName, propsDir) {
  // If absolute path, check directly
  if (path.isAbsolute(storeFileName)) {
    return fs.existsSync(storeFileName) ? storeFileName : null;
  }

  // Try resolving from props directory
  let resolvedPath = path.resolve(propsDir, storeFileName);
  if (fs.existsSync(resolvedPath)) {
    return resolvedPath;
  }

  // Try resolving from android/app directory (common setup)
  const androidAppDir = path.join(propsDir, 'app');
  resolvedPath = path.join(androidAppDir, storeFileName);
  if (fs.existsSync(resolvedPath)) {
    return resolvedPath;
  }

  // Search in parent directories up to android/ level
  let searchDir = propsDir;
  for (let i = 0; i < 3; i++) {
    resolvedPath = path.join(searchDir, storeFileName);
    if (fs.existsSync(resolvedPath)) {
      return resolvedPath;
    }
    const parentDir = path.dirname(searchDir);
    if (parentDir === searchDir) break;
    searchDir = parentDir;
  }

  return null;
}

/**
 * Extract config for specific build type from properties content
 */
function extractConfigForBuildType(content, buildType, propsDir) {
  const prefix = buildType === 'release' ? 'Release' : 'Debug';

  const storeFileMatch = content.match(new RegExp(`${prefix}StoreFile\\s*[=:]\\s*["']?([^"'\\n]+)["']?`, 'i'));
  const storePasswordMatch = content.match(new RegExp(`${prefix}StorePassword\\s*[=:]\\s*["']?([^"'\\n]+)["']?`, 'i'));
  const keyAliasMatch = content.match(new RegExp(`${prefix}KeyAlias\\s*[=:]\\s*["']?([^"'\\n]+)["']?`, 'i'));
  const keyPasswordMatch = content.match(new RegExp(`${prefix}KeyPassword\\s*[=:]\\s*["']?([^"'\\n]+)["']?`, 'i'));

  if (!storeFileMatch) return null;

  const storeFileName = storeFileMatch[1].trim();
  const actualStoreFilePath = findKeystorePath(storeFileName, propsDir);

  if (!actualStoreFilePath) {
    return null;
  }

  const config = {
    storeFile: actualStoreFilePath
  };

  if (storePasswordMatch) config.storePassword = storePasswordMatch[1].trim();
  if (keyAliasMatch) config.keyAlias = keyAliasMatch[1].trim();
  if (keyPasswordMatch) config.keyPassword = keyPasswordMatch[1].trim();

  return config;
}

/**
 * Find and parse signing configuration from .properties files
 * Searches in directory and parent directories up to android/ level
 */
function findSigningConfig(aabPath) {
  const dir = path.dirname(aabPath);
  const buildType = detectBuildType(aabPath);

  // Search up to 6 levels up to find android/ directory
  let searchDir = dir;
  const maxLevels = 6;

  // First pass: find properties file and its directory
  for (let i = 0; i < maxLevels; i++) {
    let entries;
    try {
      entries = fs.readdirSync(searchDir);
    } catch {
      break;
    }

    const propsFiles = entries.filter((f) => f.endsWith('.properties'));

    for (const propsFile of propsFiles) {
      // Skip gradle.properties, local.properties, etc. - only look for keystore properties
      if (propsFile.includes('gradle') || propsFile.includes('local') || propsFile.includes('version')) {
        continue;
      }

      const propsPath = path.join(searchDir, propsFile);
      const content = fs.readFileSync(propsPath, 'utf8');

      // Try to extract config for detected build type first
      const config = extractConfigForBuildType(content, buildType, searchDir);
      if (config) {
        return config;
      }

      // Fallback: try the other build type if first didn't work
      const otherBuildType = buildType === 'release' ? 'debug' : 'release';
      const fallbackConfig = extractConfigForBuildType(content, otherBuildType, searchDir);
      if (fallbackConfig) {
        return fallbackConfig;
      }
    }

    // Move to parent directory
    const parentDir = path.dirname(searchDir);
    if (parentDir === searchDir) break;
    searchDir = parentDir;
  }

  // Second pass: look for keystore files if no properties found
  searchDir = dir;
  for (let i = 0; i < maxLevels; i++) {
    let entries;
    try {
      entries = fs.readdirSync(searchDir);
    } catch {
      break;
    }

    // Check for keystores that match build type
    const keystoreFiles = entries.filter((f) => f.endsWith('.keystore') || f.endsWith('.jks'));
    let matchingKeystore = null;

    if (buildType === 'release') {
      matchingKeystore = keystoreFiles.find((f) => f.includes('sandia') || f.includes('release'));
    } else {
      matchingKeystore = keystoreFiles.find((f) => f.includes('debug'));
    }

    // Fallback to any keystore
    matchingKeystore = matchingKeystore || keystoreFiles[0];

    if (matchingKeystore) {
      return {
        storeFile: path.join(searchDir, matchingKeystore),
        storePassword: '',
        keyAlias: '',
        keyPassword: ''
      };
    }

    // Move to parent directory
    const parentDir = path.dirname(searchDir);
    if (parentDir === searchDir) break;
    searchDir = parentDir;
  }

  return null;
}

module.exports = { findSigningConfig, detectBuildType };
