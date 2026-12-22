import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const groups = vm.runInNewContext(html.match(/const MAP_SETTINGS_CATEGORIES = (\[[\s\S]*?\]);/)[1]);
const sections = [...html.matchAll(/class="mcp-body" id="([^"]+)"/g)].map(match => match[1]);
const grouped = Array.from(groups).flatMap(group => group[3]);
assert.equal(groups.length, 7);
assert.equal(new Set(groups.map(group => group[0])).size, groups.length);
assert.deepEqual(grouped.sort(), sections.sort(), 'Each Settings section appears exactly once');
assert.deepEqual(Array.from(groups).filter(group => group[2]).map(group => group[1]),
    ['Quick Access', 'Scheduling', 'Needs Attention']);
console.log('Settings categories cover all ' + sections.length + ' sections');

const matches = vm.runInNewContext('(' + html.match(/function mapSettingsMatches\(text, terms\) \{[\s\S]*?\n        \}/)[0] + ')');
assert.ok(matches('Tools Missing Devices', ['devices', 'missing']));
assert.ok(matches('Tools Missing Devices', ['tools']));
assert.ok(matches('Scheduling Scheduled Test Dates', ['test']));
assert.ok(!matches('Scheduling Testing Deadlines', ['test', 'dates']));
assert.ok(matches('Quick Access Favorites', []));

const titles = [...html.matchAll(/<span class="mcp-title">(.+?)<\/span>\s*<span class="(?:mcp-arrow|mcp-disabled-label)"/g)];
assert.match(html, /id = 'mapSettingsUncategorizeButton'/);
assert.match(html, /textContent = categorized \? 'Uncategorize' : 'Categorize'/);
assert.match(html, /mapSettingsCategorized/);
assert.match(css, /#mapControlsPanelBody:not\(\.mcp-detail-mode\) \.mcp-categories\.mcp-uncategorized \.mcp-category-items \{\s*display: block;/);

assert.equal(titles.length, sections.length);
for (const [, title] of titles) {
    assert.match(title, /<span class="mcp-emoji" aria-hidden="true">[^<]+<\/span><span class="mcp-label">/);
    if (title.includes('Count"')) assert.match(title, /class="mcp-count" data-tone="(urgent|pending|info|complete)"/);
}

const scheduleImport = html.slice(html.indexOf('<!-- Import Schedule from Excel -->'), html.indexOf('<!-- Find devices missing'));
assert.match(scheduleImport, /class="mcp-header"[^>]*aria-disabled="true"/);
assert.doesNotMatch(scheduleImport, /toggleMcpSection/);
assert.match(scheduleImport, /<button disabled onclick="showScheduleImportModal/);
