import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('function buildEditableMapTableSheets()');
const code = html.slice(start, html.indexOf('function getMapTableSheet(', start));
const group = {};
const device = { device_number: '4P12203', violations: [
    { violation_status: 'ACTIVE' }, { violation_status: 'open' }, { violation_status: 'Closed' }
] };
const sheet = (id, rows, ids) => ({ id, rows, columns: ids.map(id => ({ id })) });
const sheets = [
    sheet('devices', [{ device, group, bin: '1234567' }], ['extra', 'device:device_number', 'context:address']),
    sheet('buildings', [{ group, bin: '1234567' }], ['context:address']),
    sheet('planning', [{ group, values: { scheduledMonth: 'May' } }, { group: null }], ['context:address']),
    sheet('violations', [{ device, group }], ['context:address', 'violation:issue_date']),
    sheet('not_found', ['4p12203', 'BIN 1234567', 'BIN 0000000'].map(value => ({ value })), ['context:row'])
];
for (const sheet of sheets) {
    const address = sheet.columns.find(column => column.id === 'context:address');
    if (address) address.get = row => row.group ? '250 East 39 Street' : 'Other';
}
const original = sheets[0].columns[1];
original.set = () => {};
const [devices, buildings, planning, violations, missing] = vm.runInNewContext(code + '\nbuildEditableMapTableSheets()', {
    buildMapTableSheets: () => sheets,
    getMapDisplayedCalendarYear: () => 2026,
    getMapAliasGroupDeviceNumbers: () => ['4P12203'],
    getMapAddressAliasNamesForBin: () => ['Park Plaza', 'West Tower'],
    getMapDeviceReportTestInfo: (record, year, bin) => {
        assert.equal(record, device);
        assert.equal(year, 2026);
        assert.equal(bin, '1234567');
        return {};
    },
    getMapDeviceReportPendingTests: () => ['PVI', 'CAT 1']
});
const value = (sheet, key, i = 0) => sheet.columns.find(c => c.id === 'summary:' + key).get(sheet.rows[i]);
assert.equal(devices.columns[0].id, 'context:address');
assert.equal(devices.columns[1].set, original.set);
assert.equal(devices.columns.at(-1).defaultHidden, true);
assert.equal(value(devices, 'tests'), 'PVI, CAT 1');
assert.equal(value(buildings, 'open'), 2);
assert.equal(value(buildings, 'month'), 'May');
assert.equal(value(planning, 'pending'), 1);
assert.equal(value(planning, 'pending', 1), '');
assert.equal(violations.columns[1].id, 'violation:issue_date');
assert.equal(value(missing, 'match'), 'Match found');
assert.equal(value(missing, 'match', 1), 'Match found');
assert.equal(value(missing, 'match', 2), 'No match');

const filterCode = html.slice(html.indexOf('function getMapTableEditKey('), html.indexOf('const MAP_LIVE_TABLE_ENABLED'));
const filter = vm.runInNewContext(filterCode + '\ngetFilteredMapTableRows', { Set, formatMapTableCellValue: String });
for (const sheet of [devices, buildings, planning, violations]) {
    const address = sheet.columns[0];
    const state = { sheets: [sheet], edits: new Map(), columnFilters: {}, sortBySheet: {},
        hiddenColumnsBySheet: { [sheet.id]: new Set(sheet.columns.slice(1).map(c => c.id)) } };
    for (const query of ['PARK plaza', 'west tower', '250 east']) {
        state.globalFilter = query;
        assert.equal(filter(state, sheet).length, 1);
        state.globalFilter = '';
        state.columnFilters[sheet.id] = { 'context:address': query };
        assert.equal(filter(state, sheet).length, 1);
        state.columnFilters = {};
    }
    assert.equal(address.sortValue(null, sheet.rows[0]), '250 East 39 Street');
    state.globalFilter = 'unrelated';
    assert.equal(filter(state, sheet).length, 0);
}

const countCode = html.slice(html.indexOf('function getMapTableBuildingCounts('), html.indexOf('function renderMapTableGrid('));
const countsFor = vm.runInNewContext(countCode + '\ngetMapTableBuildingCounts');
group.devices = Array.from({ length: 60 }, () => ({}));
const other = { devices: [{}] };
const matches = Array.from({ length: 65 }, () => ({ row: { group } }));
assert.equal(countsFor(matches.slice(0, 1)).get(group), 60);
assert.deepEqual([...countsFor([...matches, { row: { group: other } }, { row: { group: null } }]).values()], [60, 1]);
assert.equal(countsFor([]).size, 0);
