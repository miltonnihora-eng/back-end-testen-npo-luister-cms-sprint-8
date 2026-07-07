// Generates a flat (non-collapsible) HTML test report from a Playwright JSON result file.
// Usage: node scripts/generate-flat-html-report.js <input.json> <output.html>

const fs = require('fs');
const path = require('path');

const [,, inputFile, outputFile] = process.argv;
if (!inputFile || !outputFile) {
  console.error('Usage: node generate-flat-html-report.js <input.json> <output.html>');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(inputFile, 'utf8'));

function flattenTests(suites, ancestors = []) {
  const results = [];
  for (const suite of suites || []) {
    const title = [...ancestors, suite.title].filter(Boolean);
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        const result = test.results?.[0] ?? {};
        results.push({
          suite: title.join(' › '),
          title: spec.title,
          status: result.status ?? test.status ?? 'unknown',
          duration: result.duration ?? 0,
          error: result.error?.message ?? result.error?.value ?? '',
          stdout: (result.stdout || []).map(e => e.text ?? e).join(''),
          stderr: (result.stderr || []).map(e => e.text ?? e).join(''),
        });
      }
    }
    results.push(...flattenTests(suite.suites || [], title));
  }
  return results;
}

const tests = flattenTests(raw.suites || []);
const stats = raw.stats ?? {};
const passed = tests.filter(t => t.status === 'passed').length;
const failed = tests.filter(t => t.status === 'failed').length;
const skipped = tests.filter(t => ['skipped', 'pending'].includes(t.status)).length;
const total = tests.length;
const duration = ((stats.duration ?? 0) / 1000).toFixed(1);
const runDate = stats.startTime ? new Date(stats.startTime).toLocaleString('nl-NL') : new Date().toLocaleString('nl-NL');

function statusBadge(status) {
  const map = {
    passed:  { bg: '#22c55e', label: '✔ PASSED' },
    failed:  { bg: '#ef4444', label: '✘ FAILED' },
    skipped: { bg: '#f59e0b', label: '⊘ SKIPPED' },
    pending: { bg: '#f59e0b', label: '⊘ SKIPPED' },
  };
  const s = map[status] ?? { bg: '#6b7280', label: status.toUpperCase() };
  return `<span style="background:${s.bg};color:#fff;padding:2px 10px;border-radius:4px;font-size:0.8rem;font-weight:700;white-space:nowrap;">${s.label}</span>`;
}

function escape(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const rows = tests.map((t, i) => {
  const errorBlock = t.error
    ? `<div style="margin-top:8px;background:#fee2e2;border-left:4px solid #ef4444;padding:8px 12px;font-family:monospace;font-size:0.8rem;white-space:pre-wrap;word-break:break-all;">${escape(t.error)}</div>`
    : '';
  return `
  <tr style="background:${i % 2 === 0 ? '#ffffff' : '#f9fafb'}">
    <td style="padding:10px 12px;color:#6b7280;font-size:0.8rem;white-space:nowrap;">${i + 1}</td>
    <td style="padding:10px 12px;font-size:0.78rem;color:#374151;">${escape(t.suite)}</td>
    <td style="padding:10px 12px;font-weight:500;">${escape(t.title)}${errorBlock}</td>
    <td style="padding:10px 12px;text-align:center;">${statusBadge(t.status)}</td>
    <td style="padding:10px 12px;text-align:right;color:#6b7280;white-space:nowrap;">${(t.duration / 1000).toFixed(2)}s</td>
  </tr>`;
}).join('');

const overallColor = failed > 0 ? '#ef4444' : '#22c55e';
const overallLabel = failed > 0 ? `${failed} FAILED` : 'ALL PASSED';

const html = `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Testrapport – NPOLCMS-224 Uitgelicht Delete</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f3f4f6; color: #111827; }
    .header { background: #1e293b; color: #fff; padding: 28px 40px; }
    .header h1 { font-size: 1.4rem; font-weight: 700; }
    .header p  { font-size: 0.85rem; color: #94a3b8; margin-top: 4px; }
    .summary { display: flex; gap: 16px; padding: 20px 40px; flex-wrap: wrap; }
    .card { background: #fff; border-radius: 8px; padding: 16px 24px; flex: 1; min-width: 140px;
            box-shadow: 0 1px 3px rgba(0,0,0,.08); text-align: center; }
    .card .num { font-size: 2rem; font-weight: 800; }
    .card .lbl { font-size: 0.75rem; color: #6b7280; text-transform: uppercase; letter-spacing: .05em; margin-top: 2px; }
    .content { padding: 0 40px 40px; }
    table { width: 100%; border-collapse: collapse; background: #fff;
            border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    th { background: #1e293b; color: #fff; padding: 10px 12px; text-align: left; font-size: 0.8rem;
         text-transform: uppercase; letter-spacing: .05em; }
    td { border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    tr:last-child td { border-bottom: none; }
  </style>
</head>
<body>
  <div class="header">
    <h1>Testrapport – NPOLCMS-224 Uitgelicht Api Delete</h1>
    <p>Uitgevoerd op ${runDate} &nbsp;|&nbsp; Duur: ${duration}s &nbsp;|&nbsp;
      <strong style="color:${overallColor}">${overallLabel}</strong></p>
  </div>

  <div class="summary">
    <div class="card"><div class="num">${total}</div><div class="lbl">Totaal</div></div>
    <div class="card"><div class="num" style="color:#22c55e">${passed}</div><div class="lbl">Geslaagd</div></div>
    <div class="card"><div class="num" style="color:#ef4444">${failed}</div><div class="lbl">Mislukt</div></div>
    <div class="card"><div class="num" style="color:#f59e0b">${skipped}</div><div class="lbl">Overgeslagen</div></div>
    <div class="card"><div class="num">${duration}s</div><div class="lbl">Duur</div></div>
  </div>

  <div class="content">
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Suite</th>
          <th>Test</th>
          <th style="text-align:center">Status</th>
          <th style="text-align:right">Tijd</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</body>
</html>`;

fs.writeFileSync(outputFile, html, 'utf8');
console.log(`Report written to ${outputFile}`);
