const os = require('os');
const path = require('path');

/**
 * Get temp directory for aab-conqueror outputs
 */
function getTempDir() {
  return path.join(os.tmpdir(), 'aab-conqueror');
}

/**
 * Format bytes to human readable
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

module.exports = { getTempDir, formatBytes };
