#!/usr/bin/env node
// Run with: node tools/check_map_dob_not_completed.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

assert.match(html, /id="mcpDobNotCompleted"/);
assert.match(html, /DOB Not Completed - <span id="mapDobNotCompletedCount">/);
assert.match(html, /id="dobNotCompletedList"/);
assert.match(html, /id="mapDobNotCompletedTypeFilter"/);
assert.match(html, /<option value="dob-not-completed">DOB Not Completed<\/option>/);
assert.match(html, /function getMapDobNotCompletedBuildings/);
assert.match(html, /function updateMapDobNotCompletedPanel/);
assert.ok(
    html.indexOf('id="mcpNoTestByJune"') < html.indexOf('id="mcpDobNotCompleted"')
        && html.indexOf('id="mcpDobNotCompleted"') < html.indexOf('id="mcpCategory5"'),
    'DOB Not Completed sits after No Test by June and before Category 5'
);

function sliceBetween(startNeedle, endNeedle) {
    const start = html.indexOf(startNeedle);
    const end = html.indexOf(endNeedle, start + startNeedle.length);
    assert.ok(start >= 0 && end > start, `missing slice ${startNeedle}`);
    return html.slice(start, end);
}

const source = `
${sliceBetween('        function normalizeDobCategory(value) {', '        function getCat5ExemptionLabel(device, machineType = \'\') {')}
${sliceBetween('        function isNotApplicableMapDevice(device) {', '        function getMapDeviceNotApplicableNote(device) {')}
${sliceBetween('        function isWorkInProgressDevice(device) {', '        // WIP devices are not part of Ready/Not Ready')}
${sliceBetween('        function parseMapInspectionDate(value) {', '        function getMapDeviceTestingReadyDate(device) {')}
${sliceBetween('        function getMapDeviceReportTestInfo(device, currentYear, binHint) {', '        function getMapDeviceReportSortRank(device, year, binHint) {')}
${sliceBetween('        function formatMapDobNotCompletedDate(date) {', '        function mapReviewMarkedScope(completionType) {')}
function findMapBinForDevice(device, binHint) { return binHint || ''; }
function isMapDeviceCat5Bypassed() { return false; }
function isMapDeviceCat1Bypassed() { return false; }
function isMapDevicePviBypassed(device) { return !!(device && device.pviBypassedForTest); }
function getMapDeviceCat5BypassNote() { return ''; }
function getMapDeviceCat1BypassNote() { return ''; }
function getMapDevicePviBypassNote() { return ''; }
let sourceGroups = [];
function collectMapNoTestYetSourceGroups() { return sourceGroups; }
function getMapHold() { return {}; }
function getMapCompleted() { return {}; }
this.getMapDobNotCompletedBuildings = getMapDobNotCompletedBuildings;
this.mapDobNotCompletedTestMatchesFilter = mapDobNotCompletedTestMatchesFilter;
this.formatMapDobNotCompletedCopyText = formatMapDobNotCompletedCopyText;
this.getMapDeviceReportPendingTests = getMapDeviceReportPendingTests;
this.setGroups = function(value) { sourceGroups = value; };
`;

const context = vm.createContext({});
vm.runInContext(source, context);

const year = 2026;
const elevator = (number, dates, extra) => Object.assign({
    device_number: number,
    device_type: 'Passenger Elevator',
    device_status: 'ACTIVE',
    periodic_latest_inspection: dates.pvi || null,
    cat1_latest_report_filed: dates.cat1 || null,
    cat5_latest_report_filed: dates.cat5 || null
}, extra || {});

context.setGroups([
    {
        key: '100001',
        bin: '100001',
        address: '10 Open Street',
        devices: [
            elevator('1P100', { pvi: '2025-04-01', cat1: '2026-03-02', cat5: '2024-01-15' }),
            elevator('1P150', { pvi: '2024-01-01', cat1: '2024-01-02', cat5: '2019-01-01' }, { device_status: 'Work in Progress' }),
            elevator('1P200', { pvi: '2026-05-01', cat1: '2026-05-02', cat5: '2026-05-03' }),
            elevator('1P300', { pvi: '2026-02-01', cat1: '2026-02-02', cat5: '2020-06-01' })
        ]
    },
    {
        key: '100002',
        bin: '100002',
        address: '2 Finished Avenue',
        devices: [
            elevator('1P400', { pvi: '2026-01-10', cat1: '2026-01-11', cat5: '2023-08-01' })
        ]
    },
    {
        key: '100003',
        bin: '100003',
        address: '3 Conveyor Court',
        devices: [
            elevator('1P500', { cat1: '2024-09-01', cat5: '2021-01-01' }, { device_type: 'Conveyor' })
        ]
    },
    {
        key: '100004',
        bin: '100004',
        address: '4 Not Mine Place',
        devices: [
            elevator('1P600', {}, { map_not_applicable: true })
        ]
    },
    {
        key: '100005',
        bin: '100005',
        address: '5 Bypassed Boulevard',
        devices: [
            elevator('1P700', { cat1: '2026-04-01', cat5: '2024-04-01' }, { pviBypassedForTest: true })
        ]
    },
    {
        key: '100006',
        bin: '100006',
        address: '6 Removed Road',
        devices: [
            elevator('1P800', {}, { device_status: 'REMOVED' })
        ]
    },
    {
        key: '100007',
        bin: '100007',
        address: '7 Progress Place',
        devices: [
            elevator('1P900', {}, { device_status: 'WORK IN PROGRESS' })
        ]
    }
]);

function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

const all = plain(context.getMapDobNotCompletedBuildings(year, 'all'));
const byBin = Object.fromEntries(all.map(row => [row.bin, row]));

assert.deepEqual(Object.keys(byBin).sort(), ['100001', '100003']);
assert.deepEqual(byBin['100001'].devices.map(device => device.number), ['1P100', '1P300']);
assert.ok(!byBin['100007'], 'a building with only work-in-progress devices is left off');
assert.deepEqual(byBin['100001'].devices[0].pending, ['PVI']);
assert.equal(byBin['100001'].devices[0].details[0].lastDate.slice(0, 4), '2025');
assert.deepEqual(byBin['100001'].devices[1].pending, ['CAT 5']);
assert.equal(byBin['100001'].devices[1].details[0].dueYear, 2025);
assert.deepEqual(byBin['100003'].devices[0].pending, ['CAT 1']);
assert.ok(!byBin['100003'].devices[0].pending.includes('PVI'), 'conveyors do not need PVI');
assert.ok(!byBin['100003'].devices[0].pending.includes('CAT 5'), 'conveyors do not need CAT 5');

const pviOnly = plain(context.getMapDobNotCompletedBuildings(year, 'pvi'));
assert.deepEqual(pviOnly.map(row => row.bin), ['100001']);
assert.deepEqual(pviOnly[0].devices.map(device => device.number), ['1P100']);

const catOnly = plain(context.getMapDobNotCompletedBuildings(year, 'category'));
assert.deepEqual(catOnly.map(row => row.bin).sort(), ['100001', '100003']);
assert.deepEqual(catOnly.find(row => row.bin === '100001').devices.map(device => device.pending.join('+')), ['CAT 5']);

const cat5Only = plain(context.getMapDobNotCompletedBuildings(year, 'cat5'));
assert.deepEqual(cat5Only.map(row => row.bin), ['100001']);
assert.deepEqual(cat5Only[0].devices.map(device => device.number), ['1P300']);

const cat1Only = plain(context.getMapDobNotCompletedBuildings(year, 'cat1'));
assert.deepEqual(cat1Only.map(row => row.bin), ['100003']);

assert.equal(context.mapDobNotCompletedTestMatchesFilter('PVI', 'category'), false);
assert.equal(context.mapDobNotCompletedTestMatchesFilter('CAT 1', 'category'), true);
assert.equal(context.mapDobNotCompletedTestMatchesFilter('CAT 5', 'all'), true);

const copied = context.formatMapDobNotCompletedCopyText(pviOnly);
assert.match(copied, /^Device\tMissing\tBuilding\tBIN/);
assert.match(copied, /1P100\tPVI\t10 Open Street\t100001/);

console.log('DOB Not Completed checks passed');
