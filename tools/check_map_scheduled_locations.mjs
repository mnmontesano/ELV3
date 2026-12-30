import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const locations = [{ bin: '1000001' }, { latitude: 40, longitude: -74 }, { bin: '1000002' }];
const custom = 'custom:40.000000,-74.000000';
const view = {
    lastBulkSearchResults: { binGroups: { '1000003': {} } },
    completed: {},
    testDates: {
        '1000001': { pvi: ['2026-12-17'] },
        [custom]: { pvi: ['2026-12-18'] },
        '1000002': { category: ['2026-12-17'] },
        '1000003': { pvi: ['2027-01-02'] }
    }
};
const visible = new Set();
const context = {
    mapToday: () => new Date(),
    view, mapTestDates: view.testDates, monthLabels: { '1000001': 'December' },
    activeMonthFilters: new Set(), isMapBinStoreKey: key => /^\d{7}$/.test(key),
    isMapFutureYearView: () => false, getMapDisplayedCalendarYear: () => 2026, getMapInspectionCalendarYear: () => 2026,
    getAdditionalLocations: () => locations, shouldHideCompletedAdditionalLocation: () => false,
    additionalLocationMarkers: locations.map((_, index) => ({ index, getLatLng() {} })),
    buildingMap: {
        hasLayer: marker => visible.has(marker.index),
        addLayer: marker => visible.add(marker.index),
        removeLayer: marker => visible.delete(marker.index)
    },
    bounds: { extend() {} }, viewport: { contains: () => true }
};
vm.createContext(context);
vm.runInContext(html.match(/const ALL_MONTHS = .*?;/)[0], context);
for (const name of [
    'getAdditionalLocationCompletionKey', 'normalizeMapDateList', 'normalizeMapScheduleType',
    'normalizeMapScheduleRecord', 'getMapScheduleDates', 'getTestDatesForBin', 'mapScheduleDateYear',
    'mapScheduleDatesThroughYear', 'filterMapScheduleDatesThroughThisYear', 'filterMapScheduleDatesForMapYear',
    'mapViewHasScheduledDates', 'mapViewHasScheduledType', 'mapViewIsCompleted', 'isMapScheduleFilter',
    'additionalLocationMatchesSchedule', 'getMapViewFilterBins', 'mapBuildingMatchesActiveMonthScope',
    'mapViewMatchesMonthScope', 'buildingMatchesMapViewFilter'
]) {
    const start = html.indexOf('        function ' + name + '(');
    assert.ok(start >= 0, name);
    vm.runInContext(html.slice(start, html.indexOf('\n        }', start) + 10), context);
}
const start = html.indexOf('const additionalLocations = getAdditionalLocations();', html.indexOf('const explicitSetFilters ='));
const end = html.indexOf('updateMonthFilterStatus();', start);
assert.ok(start > 0 && end > start);
vm.runInContext(`function apply(filterValue) {
    const bins = getMapViewFilterBins(view, filterValue);
    let shown = 0, shownInViewport = false;
    ${html.slice(start, end)}
    return [...bins];
}`, context);
assert.deepEqual([...context.apply('scheduled-pvi')], ['1000001', custom]);
assert.deepEqual([...visible], [0, 1]);
context.apply('scheduled-cat');
assert.deepEqual([...visible], [2]);
context.apply('scheduled');
assert.deepEqual([...visible].sort(), [0, 1, 2]);
context.activeMonthFilters.add('December');
context.apply('scheduled-pvi');
assert.deepEqual([...visible].sort(), [0, 1], 'unlabeled custom pin uses its PVI date');
context.monthLabels['1000001'] = 'April';
context.apply('scheduled-pvi');
assert.deepEqual([...visible], [1], 'explicit month wins');

context.activeMonthFilters = new Set(['September', 'October', 'November', 'December']);
for (const bin of ['1000004', '1000005']) {
    view.lastBulkSearchResults.binGroups[bin] = { devices: [{}] };
    view.testDates[bin] = { pvi: ['2026-12-21'], category: ['2026-04-01'] };
    const matches = filter => context.buildingMatchesMapViewFilter({ bin }, filter, view, null, context.monthLabels);
    assert.equal(matches('scheduled-pvi'), true);
    assert.equal(matches('scheduled'), true);
    assert.equal(matches('scheduled-cat'), false);
    assert.equal(matches('no-month'), false);
    view.testDates[bin].pvi = ['2026-04-01', '2027-12-21'];
    assert.equal(matches('scheduled-pvi'), false);
}
console.log('Scheduled location checks passed');
