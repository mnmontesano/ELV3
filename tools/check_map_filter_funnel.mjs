import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('        function setMapFilterPanel(');
const end = html.indexOf('        function mapBuildingHasCat5DueForYear(', start);
assert.ok(start > 0 && end > start);
const nodes = {};
const listeners = {};
const get = id => nodes[id] ??= {
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
    replaceChildren(...rows) { this.rows = rows; },
    querySelector() { return this; },
    focus() {}
};
let view = 'scheduled-pvi', completed = true;
const activeMonthFilters = new Set(['September', 'October', 'November', 'December']);
const context = {
    document: { getElementById: get, addEventListener: (type, fn) => listeners[type] = fn, querySelector: () => null },
    activeMonthFilters, mapBuildingsData: [], getMapMonthLabels: () => ({}),
    getSelectedMapViewFilter: () => view, getMapViewFilterLabel: () => 'PVI Scheduled Jobs',
    isHideMonthLabeledActive: () => false, isHideCompletedActive: () => completed,
    isHideInProcessActive: () => false, isHideHoldActive: () => false,
    toggleHideCompleted: () => { completed = !completed; },
    closeMapLookup() {}, activeMapFilterRow: (label, action, run) => ({ label, action, run }),
    collectVisibleMapMarkerEntries: () => Array.from({ length: 23 }, () => ({ kind: 'building' }))
};
vm.runInNewContext(html.slice(start, end), context);
context.setMapFilterPanel(true);
assert.equal(get('mapFilterCount').textContent, '3');
assert.match(get('mapFilterToggle').title, /PVI Scheduled Jobs/);
assert.equal(get('mapMonthFilterStatusSummary').textContent, '23 buildings displayed');
listeners.keydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
assert.equal(get('mapMonthFilterStatus').hidden, true);
assert.equal(activeMonthFilters.size, 4);
context.setMapFilterPanel(true);
get('mapMonthFilterStatusDetails').rows[2].run();
context.updateMonthFilterStatus();
assert.equal(get('mapFilterCount').textContent, '2');
listeners.pointerdown({ target: { closest: () => null } });
assert.equal(get('mapMonthFilterStatus').hidden, true);
activeMonthFilters.clear();
view = 'all';
context.setMapFilterPanel(true);
assert.equal(get('mapFilterCount').textContent, '');
assert.equal(get('mapFilterClear').hidden, true);
assert.equal(get('mapFilterAddView').hidden, false);
assert.equal(get('mapFilterAddMonths').hidden, false);
console.log('MAP filter funnel checks passed');
