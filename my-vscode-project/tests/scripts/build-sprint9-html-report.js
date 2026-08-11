const fs = require('fs');
const path = require('path');

const runPath = path.join('api', 'api sprint 9', 'playwright-run-output.txt');
const commentPath = path.join('api', 'api sprint 9', 'comment-style-retest.txt');
const outPath = path.join('api', 'api sprint 9', 'sprint9-report.html');

const runText = fs.existsSync(runPath) ? fs.readFileSync(runPath, 'utf8') : 'Run output not found';
const commentText = fs.existsSync(commentPath) ? fs.readFileSync(commentPath, 'utf8') : 'Comment-style retest not found';

const summaryMatch = runText.match(/\n\s*(\d+) failed[\s\S]*?\n\s*(\d+) skipped\n\s*(\d+) passed \(([^)]+)\)/);
const failed = summaryMatch ? Number(summaryMatch[1]) : null;
const skipped = summaryMatch ? Number(summaryMatch[2]) : null;
const passed = summaryMatch ? Number(summaryMatch[3]) : null;
const duration = summaryMatch ? summaryMatch[4] : 'unknown';

const failureLines = runText
  .split(/\r?\n/)
  .filter((line) => line.includes('[api]') && (line.includes('›') || line.includes('>')))
  .slice(0, 80);

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const failuresHtml = failureLines.length
  ? `<ol>${failureLines.map((line) => `<li><code>${esc(line.trim())}</code></li>`).join('')}</ol>`
  : '<p>Geen failure-regels gevonden in run output.</p>';

const html = `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sprint 9 API Test Report</title>
  <style>
    body { margin: 0; font-family: Segoe UI, Arial, sans-serif; background: #f3f4f6; color: #111827; }
    .wrap { max-width: 1200px; margin: 0 auto; padding: 24px; }
    h1 { margin: 0 0 6px; }
    .muted { color: #6b7280; margin-bottom: 18px; }
    .cards { display: grid; grid-template-columns: repeat(4, minmax(140px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .card { background: #fff; border-radius: 8px; padding: 14px; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
    .label { font-size: 12px; color: #6b7280; text-transform: uppercase; }
    .val { font-size: 28px; font-weight: 700; margin-top: 4px; }
    .failed { color: #b91c1c; }
    .passed { color: #15803d; }
    .skipped { color: #b45309; }
    .panel { background: #fff; border-radius: 8px; padding: 16px; margin-bottom: 14px; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
    h2 { margin-top: 0; }
    code, pre { font-family: Consolas, monospace; font-size: 12px; }
    pre { white-space: pre-wrap; word-break: break-word; background: #0b1020; color: #e5e7eb; padding: 14px; border-radius: 8px; overflow: auto; }
    li { margin-bottom: 6px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Sprint 9 API Test Report</h1>
    <div class="muted">Bron: playwright-run-output.txt en comment-style-retest.txt</div>

    <div class="cards">
      <div class="card"><div class="label">Failed</div><div class="val failed">${failed ?? '-'}</div></div>
      <div class="card"><div class="label">Passed</div><div class="val passed">${passed ?? '-'}</div></div>
      <div class="card"><div class="label">Skipped</div><div class="val skipped">${skipped ?? '-'}</div></div>
      <div class="card"><div class="label">Duration</div><div class="val">${esc(duration)}</div></div>
    </div>

    <div class="panel">
      <h2>Playwright Failures</h2>
      ${failuresHtml}
    </div>

    <div class="panel">
      <h2>Comment-Style Retest</h2>
      <pre>${esc(commentText)}</pre>
    </div>

    <div class="panel">
      <h2>Volledige Playwright Output</h2>
      <pre>${esc(runText)}</pre>
    </div>
  </div>
</body>
</html>`;

fs.writeFileSync(outPath, html, 'utf8');
console.log('Created ' + outPath);
