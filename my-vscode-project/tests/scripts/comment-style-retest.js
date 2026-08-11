const fs = require('fs');
require('dotenv').config();

const base = process.env.API_BASE_URL;
const token = (process.env.API_TOKEN || '').replace(/^Bearer\s+/, '');
const noRole = (process.env.API_TOKEN_NO_ROLE || '').replace(/^Bearer\s+/, '');

function headers(tokenValue) {
  return {
    accept: 'application/json',
    ...(tokenValue ? { authorization: 'Bearer ' + tokenValue } : {}),
  };
}

const cases = [
  ['274-1A no token', '/api/podcast-episode-collection-items', null],
  ['274-1B no-role token', '/api/podcast-episode-collection-items', noRole || '__MISSING__'],
  ['274-2 data shape', '/api/podcast-episode-collection-items?collectionId=00000000-0000-0000-0000-000000000000', token],
  ['274-3A pagination default', '/api/mixed-collection-items', token],
  ['274-3B pagination custom', '/api/mixed-collection-items?itemsPerPage=10', token],
  ['274-3C generic cap', '/api/collection-items?itemsPerPage=500', token],
  ['274-4 combined filter', '/api/podcast-collection-items?collectionId=00000000-0000-0000-0000-000000000000&search[title]=Test&sort[position]=asc&publicationBegin[gte]=2026-01-01T00:00:00Z', token],
  ['275-1 ids filter podcasts', '/api/podcasts?ids[]=8831fdac-65a3-45a5-abd0-01b2789bbe3a&ids[]=2bdbcb7c-54d5-4db9-8c0f-f6df2f5d54fd', token],
  ['275-2 ids+search podcasts', '/api/podcasts?ids[]=8831fdac-65a3-45a5-abd0-01b2789bbe3a&ids[]=2bdbcb7c-54d5-4db9-8c0f-f6df2f5d54fd&search[title]=Nieuws', token],
  ['275-3 ids+sort podcasts', '/api/podcasts?ids[]=8831fdac-65a3-45a5-abd0-01b2789bbe3a&ids[]=2bdbcb7c-54d5-4db9-8c0f-f6df2f5d54fd&sort[title]=asc', token],
  ['275-4 malformed ids podcasts', '/api/podcasts?ids[]=8831fdac-65a3-45a5-abd0-01b2789bbe3a&ids[]=not-a-uuid', token],
  ['275-5 malformed ids episodes', '/api/podcast-episodes?ids[]=8831fdac-65a3-45a5-abd0-01b2789bbe3a&ids[]=not-a-uuid', token],
  ['275-6 podcasts no token', '/api/podcasts?ids[]=00000000-0000-0000-0000-000000000000', null],
  ['275-7 episodes no token', '/api/podcast-episodes?ids[]=00000000-0000-0000-0000-000000000000', null],
];

(async () => {
  const lines = [];
  lines.push('Manual comment-style retest');
  lines.push('base=' + base);
  lines.push('date=' + new Date().toISOString());

  for (const [name, path, t] of cases) {
    if (t === '__MISSING__') {
      const row = name + ' | ' + path + ' | SKIP (API_TOKEN_NO_ROLE missing)';
      console.log(row);
      lines.push(row);
      continue;
    }

    try {
      const response = await fetch(base + path, { headers: headers(t) });
      const body = await response.text();
      const snippet = body.replace(/\s+/g, ' ').slice(0, 180);
      const row = name + ' | ' + path + ' | HTTP ' + response.status + ' | ' + snippet;
      console.log(row);
      lines.push(row);
    } catch (error) {
      const row = name + ' | ' + path + ' | ERROR ' + error.message;
      console.log(row);
      lines.push(row);
    }
  }

  const out = 'api/api sprint 9/comment-style-retest.txt';
  fs.writeFileSync(out, lines.join('\n'), 'utf8');
  console.log('SAVED => ' + out);
})();
