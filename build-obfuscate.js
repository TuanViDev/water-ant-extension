const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const SRC = __dirname;
const OUT = path.join(__dirname, 'dist');

const FILES = ['content.js', 'background.js', 'popup.js', 'account-interceptor.js'];
const STATIC = ['manifest.json', 'popup.html', 'popup.css'];

const options = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.75,
  deadCodeInjection: false,
  debugProtection: false,
  disableConsoleOutput: false,
  identifierNamesGenerator: 'hexadecimal',
  numbersToExpressions: true,
  renameGlobals: false,
  selfDefending: false,
  simplify: true,
  splitStrings: true,
  splitStringsChunkLength: 10,
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayIndexShift: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersCount: 2,
  stringArrayWrappersChainedCalls: true,
  stringArrayWrappersParametersMaxCount: 4,
  stringArrayThreshold: 1,
  transformObjectKeys: true,
  unicodeEscapeSequence: false,
};

fs.mkdirSync(OUT, { recursive: true });

for (const f of STATIC) {
  fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
  console.log('copied  ' + f);
}

for (const f of FILES) {
  const code = fs.readFileSync(path.join(SRC, f), 'utf8');
  const result = JavaScriptObfuscator.obfuscate(code, options).getObfuscatedCode();
  fs.writeFileSync(path.join(OUT, f), result);
  const kb = (result.length / 1024).toFixed(1);
  console.log('obfuscated  ' + f + '  (' + kb + ' KB)');
}

console.log('\nDone. Output: ' + OUT);
