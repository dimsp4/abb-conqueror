const readline = require('readline');

const colors = {
  red: '\x1b[0;31m',
  green: '\x1b[0;32m',
  yellow: '\x1b[1;33m',
  blue: '\x1b[0;34m',
  cyan: '\x1b[0;36m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  nc: '\x1b[0m'
};

function clearLines(count) {
  if (count <= 0) return;
  process.stdout.write(`\x1b[${count}A\x1b[J`);
}

class Prompt {
  constructor() {
    this.linesRendered = 0;
    this.rl = null;
    this.onKeypress = this.onKeypress.bind(this);
  }

  setupStdin() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true
    });
    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }
    process.stdin.on('keypress', this.onKeypress);
  }

  restoreStdin() {
    process.stdin.removeListener('keypress', this.onKeypress);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    this.rl.close();
  }

  onKeypress(str, key) {
    if (key.ctrl && key.name === 'c') {
      this.restoreStdin();
      process.stdout.write('\n');
      process.exit(0);
    } else if (key.name === 'escape' || str === 'q') {
      this.restoreStdin();
      clearLines(this.linesRendered);
      this.reject(new Error('canceled'));
    } else {
      this.handleKey(key);
    }
  }

  handleKey(key) {
    // To be implemented by subclasses
  }

  async run() {
    return new Promise((resolve, reject) => {
      this.resolve = resolve;
      this.reject = reject;
      this.setupStdin();
      this.render();
    });
  }

  finish(value) {
    this.restoreStdin();
    clearLines(this.linesRendered);
    this.resolve(value);
  }
}

class Select extends Prompt {
  constructor(options) {
    super();
    this.name = options.name || 'select';
    this.message = options.message || 'Select an option:';
    this.choices = options.choices || [];
    this.initial = options.initial || 0;
    this.cursor = this.initial;
  }

  handleKey(key) {
    let changed = false;
    if (key.name === 'up') {
      if (this.cursor > 0) {
        this.cursor--;
        changed = true;
      }
    } else if (key.name === 'down') {
      if (this.cursor < this.choices.length - 1) {
        this.cursor++;
        changed = true;
      }
    } else if (key.name === 'return') {
      this.finish(this.choices[this.cursor]);
      return;
    }
    if (changed) {
      this.render();
    }
  }

  render() {
    if (this.linesRendered > 0) {
      clearLines(this.linesRendered);
    }

    let output = '\n';
    output += `  ${this.message}\n\n`;
    let lines = 3;

    for (let i = 0; i < this.choices.length; i++) {
      const choice = this.choices[i];
      const label = typeof choice === 'string' ? choice : choice;
      if (i === this.cursor) {
        output += `  ${colors.green}▶ ${label}${colors.nc}\n`;
      } else {
        output += `  ${colors.dim}  ${label}${colors.nc}\n`;
      }
      lines++;
    }
    output += `\n${colors.dim}Use ↑↓ arrows to select, Enter to confirm${colors.nc}\n`;
    lines += 2;

    process.stdout.write(output);
    this.linesRendered = lines;
  }
}

class Confirm extends Prompt {
  constructor(options) {
    super();
    this.name = options.name || 'confirm';
    this.message = options.message || 'Are you sure?';
    this.initial = options.initial !== undefined ? options.initial : true;
    this.cursor = this.initial ? 0 : 1;
    this.footer = options.footer || '';
  }

  handleKey(key) {
    let changed = false;
    if (key.name === 'up' || key.name === 'down') {
      this.cursor = this.cursor === 0 ? 1 : 0;
      changed = true;
    } else if (key.name === 'return') {
      this.finish(this.cursor === 0);
      return;
    }
    if (changed) {
      this.render();
    }
  }

  render() {
    if (this.linesRendered > 0) {
      clearLines(this.linesRendered);
    }

    let output = '\n';
    output += `  ${this.message}\n\n`;
    let lines = 3;

    const choices = ['Yes', 'No'];
    for (let i = 0; i < choices.length; i++) {
      if (i === this.cursor) {
        output += `  ${colors.green}▶ ${choices[i]}${colors.nc}\n`;
      } else {
        output += `  ${colors.dim}  ${choices[i]}${colors.nc}\n`;
      }
      lines++;
    }
    
    if (this.footer) {
      output += `\n  ${colors.dim}${this.footer}${colors.nc}\n`;
      lines += 2;
    } else {
      output += `\n${colors.dim}Use ↑↓ arrows to toggle, Enter to confirm${colors.nc}\n`;
      lines += 2;
    }

    process.stdout.write(output);
    this.linesRendered = lines;
  }
}

class MultiSelect extends Prompt {
  constructor(options) {
    super();
    this.name = options.name || 'multiselect';
    this.message = options.message || 'Select options:';
    this.choices = options.choices || [];
    this.initial = options.initial || [];
    this.cursor = 0;
    this.selected = this.choices.map((c) => {
      const val = typeof c === 'object' ? c.value : c;
      return this.initial.includes(val);
    });
  }

  handleKey(key) {
    let changed = false;
    if (key.name === 'up') {
      if (this.cursor > 0) {
        this.cursor--;
        changed = true;
      }
    } else if (key.name === 'down') {
      if (this.cursor < this.choices.length - 1) {
        this.cursor++;
        changed = true;
      }
    } else if (key.name === 'space') {
      this.selected[this.cursor] = !this.selected[this.cursor];
      changed = true;
    } else if (key.name === 'return') {
      const selectedValues = this.choices
        .filter((_, i) => this.selected[i])
        .map((c) => (typeof c === 'object' ? c.value : c));
      this.finish(selectedValues);
      return;
    }
    if (changed) {
      this.render();
    }
  }

  render() {
    if (this.linesRendered > 0) {
      clearLines(this.linesRendered);
    }

    let output = '\n';
    output += `  ${this.message}\n\n`;
    let lines = 3;

    for (let i = 0; i < this.choices.length; i++) {
      const choice = this.choices[i];
      const label = typeof choice === 'object' ? choice.message : choice;
      const checkbox = this.selected[i] ? `${colors.green}[x]${colors.nc}` : `${colors.dim}[ ]${colors.nc}`;
      if (i === this.cursor) {
        output += `  ${colors.green}▶ ${checkbox} ${label}${colors.nc}\n`;
      } else {
        output += `  ${colors.dim}  ${checkbox} ${label}${colors.nc}\n`;
      }
      lines++;
    }
    output += `\n${colors.dim}Use ↑↓ arrows, Space to toggle, Enter to confirm${colors.nc}\n`;
    lines += 2;

    process.stdout.write(output);
    this.linesRendered = lines;
  }
}

module.exports = {
  Select,
  Confirm,
  MultiSelect
};
