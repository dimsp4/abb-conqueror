const fs = require('fs');
const path = require('path');

/**
 * Recursively discover all .aab files in a directory
 */
function discoverAABFiles(dir, results = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    console.warn(`Cannot read directory: ${dir}`);
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    // Skip hidden directories and node_modules
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
        discoverAABFiles(fullPath, results);
      }
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.aab')) {
      results.push(fullPath);
    }
  }

  return results;
}

module.exports = { discoverAABFiles };
