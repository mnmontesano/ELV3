#!/usr/bin/env node
// Run with: node tools/check_map_test_dates_aka.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function sliceBetween(startMarker, endMarker) {
    const start = html.indexOf(startMarker);
    const end = html.indexOf(endMarker, start + startMarker.length);
    assert.ok(start >= 0, `missing ${startMarker}`);
    assert.ok(end > start, `missing ${endMarker} after ${startMarker}`);
    return html.slice(start, end);
}

assert.match(html, /Search by address, AKA, BIN, or date/);
assert.match(
    html,
    /<div style="[^"]*white-space:nowrap[^"]*">\s*\$\{addressHtml\}\s*<\/div>\s*\$\{akaHtml\}/,
    'the AKA block is rendered after the building address, not inside the single-line address'
);

const elements = {};
function makeEl(id) {
    return { id, value: '', innerHTML: '', textContent: '', style: {} };
}

const schedules = {
    '1000001': { pvi: [], category: ['2026-12-15'], general: [] },
    '1000002': { pvi: ['2026-12-16'], category: [], general: [] }
};
const aliases = {
    '1000001': ['The Plaza <East>', 'Lobby Name']
};

const context = {
    mapToday: () => new Date(),
    console,
    Date,
    Event,
    window: {
        dispatchEvent() {},
        lastBulkSearchResults: {
            binGroups: {
                '1000001': { address: '1 W 59TH ST' },
                '1000002': { address: '200 PARK & AVE' }
            }
        }
    },
    mapBuildingsData: [],
    document: {
        getElementById(id) {
            if (!elements[id]) elements[id] = makeEl(id);
            return elements[id];
        }
    },
    getMapTestDates: () => schedules,
    getMapSchedulePlanningYear: () => 2026,
    syncMapScheduleYearControls() {},
    getMapScheduleYearChoices: () => [{ year: 2026, label: '2026 (this year)' }],
    countMapScheduledDatesForYear: () => 0,
    getSelectedTestDatesDayFilter: () => '',
    mapDateIsInScheduleYear: () => true,
    getMapTypedScheduleRows(bin) {
        const record = schedules[bin] || { pvi: [], category: [], general: [] };
        return ['pvi', 'category', 'general'].flatMap(type =>
            (record[type] || []).map(date => ({ type, date }))
        );
    },
    getMapAddressAliasNamesForBin(bin) {
        return aliases[bin] ? aliases[bin].slice() : [];
    }
};
vm.createContext(context);
vm.runInContext(
    sliceBetween('        function escapeMapSuggestionHtml(value) {', '        function escapeCsvCell(value) {')
    + sliceBetween('        function updateTestDatesPanel() {', '        function updateMapDeadlinesPanel() {'),
    context
);

context.updateTestDatesPanel();
const panelHtml = elements.testDatesPanelList.innerHTML;
assert.equal(String(elements.mapTestDatesCount.textContent), '2');

function card(bin) {
    const marker = `data-bin="${bin}"`;
    const start = panelHtml.indexOf(marker);
    assert.ok(start >= 0, `missing card for ${bin}`);
    const next = panelHtml.indexOf('data-bin="', start + marker.length);
    return panelHtml.slice(start, next === -1 ? undefined : next);
}

const withAka = card('1000001');
const addressAt = withAka.indexOf('1 W 59TH ST');
const akaAt = withAka.indexOf('class="settings-unscheduled-aka"');
const dateAt = withAka.indexOf('CATEGORY');
assert.ok(addressAt >= 0 && akaAt > addressAt && dateAt > akaAt, 'AKA sits under the address and above the scheduled date');
const nowrapAt = withAka.indexOf('white-space:nowrap');
const addressClose = withAka.indexOf('</div>', nowrapAt);
assert.ok(nowrapAt >= 0 && addressClose > addressAt && addressClose < akaAt, 'AKA is outside the single-line address');
assert.match(withAka, /<span class="settings-unscheduled-aka-label">AKA<\/span> The Plaza &lt;East&gt; · Lobby Name/);
assert.match(withAka, /data-filter-text="2026-12-15 category cat The Plaza &lt;East&gt; Lobby Name"/);

const withoutAka = card('1000002');
assert.match(withoutAka, /200 PARK &amp; AVE/);
assert.equal(withoutAka.includes('settings-unscheduled-aka'), false, 'a building with no AKA does not get an empty AKA line');

delete schedules['1000001'];
delete schedules['1000002'];
context.updateTestDatesPanel();
assert.match(elements.testDatesPanelList.innerHTML, /No scheduled test dates for 2026/);
assert.equal(elements.testDatesPanelList.innerHTML.includes('settings-unscheduled-aka'), false);

console.log('Scheduled test dates show each AKA under the building address.');
