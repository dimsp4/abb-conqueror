const { MultiSelect, Confirm } = require('./prompts');
const { getSdkLabel } = require('./summary');

/**
 * Multi-select prompt for AAB files with file sizes
 */
async function selectAABFiles(aabFiles) {
  const prompt = new MultiSelect({
    name: 'aabFiles',
    message: 'Select AAB files to process:',
    choices: aabFiles.map((f) => ({
      message: `${f.name}  ${f.size}`,
      value: f.path
    })),
    initial: aabFiles.map((f) => f.path)
  });

  return prompt.run();
}

/**
 * Confirm signing config usage
 */
async function confirmSigning() {
  const prompt = new Confirm({
    name: 'useSigning',
    message: 'Use signing config from properties file?',
    initial: true,
    footer: '(Use detected signing credentials)'
  });

  return prompt.run();
}

/**
 * Confirm before extraction
 */
async function confirmExtract(count) {
  const prompt = new Confirm({
    name: 'confirm',
    message: `Extract ${count} file(s)?`,
    initial: true
  });

  return prompt.run();
}

/**
 * Show intro banner
 */
function showBanner() {
  console.log('');
  console.log('  ╔═══════════════════════════════════════╗');
  console.log('  ║         AAB CONQUEROR v1.0            ║');
  console.log('  ║   Extract AAB & Generate Universal APK ║');
  console.log('  ╚═══════════════════════════════════════╝');
  console.log('');
}

/**
 * Show section header
 */
function showSection(name) {
  console.log('');
  console.log(`━━━ ${name} ━━━`);
  console.log('');
}

/**
 * Show success message
 */
function showSuccess(message) {
  console.log(`  ${message}`);
}

/**
 * Show error message
 */
function showError(message) {
  console.error(`  ✗ ${message}`);
}

/**
 * Show info message
 */
function showInfo(message) {
  console.log(`  ℹ  ${message}`);
}
/**
 * Show AAB summary after extraction
 */
function showAABSummary(summary, bundleName) {
  showSection(`AAB Summary: ${bundleName}`);

  if (!summary) {
    showInfo('Could not extract AAB metadata.');
    return;
  }

  const c = {
    label:  '\x1b[2m',   // dim
    value:  '\x1b[0m',   // reset / normal
    green:  '\x1b[0;32m',
    nc:     '\x1b[0m'
  };

  function row(label, value) {
    const padded = label.padEnd(14);
    console.log(`  ${c.label}${padded}${c.nc}${c.value}${value}${c.nc}`);
  }

  row('Version',    `${summary.versionName} (${summary.versionCode})`);
  row('Package',    summary.packageName);
  row('Min SDK',    getSdkLabel(summary.minSdk));
  row('Target SDK', getSdkLabel(summary.targetSdk));
  row('ABIs',       summary.abis.length > 0 ? summary.abis.join(', ') : 'none detected');
  row('Densities',  summary.densities.length > 0 ? summary.densities.join(', ') : 'none detected');

  // Permissions — show up to 10, then summarise the rest
  const maxShown = 10;
  if (summary.permissions.length === 0) {
    row('Permissions', 'none');
  } else {
    const shown = summary.permissions.slice(0, maxShown);
    const remaining = summary.permissions.length - shown.length;
    shown.forEach((p, i) => {
      if (i === 0) {
        row('Permissions', p);
      } else {
        console.log(`  ${' '.repeat(14)}${c.value}${p}${c.nc}`);
      }
    });
    if (remaining > 0) {
      console.log(`  ${' '.repeat(14)}${c.label}(+${remaining} more)${c.nc}`);
    }
  }

  console.log('');
}


module.exports = {
  selectAABFiles,
  confirmSigning,
  confirmExtract,
  showBanner,
  showSection,
  showSuccess,
  showError,
  showInfo,
  showAABSummary
};
