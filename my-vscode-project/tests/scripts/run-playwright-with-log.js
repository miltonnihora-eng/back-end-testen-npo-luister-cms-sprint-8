const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const logDir = path.resolve(process.cwd(), 'test-results');
const logFile = path.join(logDir, 'console.log');
const textOutputFile = path.join(logDir, 'test-output.txt');

fs.mkdirSync(logDir, { recursive: true });
const logStream = fs.createWriteStream(logFile, { flags: 'w' });
const textOutputStream = fs.createWriteStream(textOutputFile, { flags: 'w' });

const testArgs = process.argv.slice(2);
const quoteArg = (arg) => {
  if (!/[\s"]/g.test(arg)) {
    return arg;
  }
  return `"${arg.replace(/"/g, '\\"')}"`;
};

const command = `npx playwright test ${testArgs.map(quoteArg).join(' ')}`.trim();

const child = spawn(command, {
  env: process.env,
  shell: true,
  stdio: ['inherit', 'pipe', 'pipe'],
});

child.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  logStream.write(chunk);
  textOutputStream.write(chunk);
});

child.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
  logStream.write(chunk);
  textOutputStream.write(chunk);
});

child.on('close', (code) => {
  logStream.end();
  textOutputStream.end();
  process.exit(code ?? 1);
});

child.on('error', (error) => {
  const message = `Failed to start Playwright: ${error.message}\n`;
  process.stderr.write(message);
  logStream.write(message);
  textOutputStream.write(message);
  logStream.end();
  textOutputStream.end();
  process.exit(1);
});
