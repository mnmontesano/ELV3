import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('let mapLeftDetails = false;');
const end = html.indexOf('function toggleMapViewMenu(', start);
assert.ok(start >= 0 && end > start);
const source = html.slice(start, end);
const storage = new Map();
const button = { setAttribute(name, value) { this[name] = value; } };
const editor = { style: {}, value: 'draft' };
const root = { querySelector: () => editor };
const popup = {
    options: {}, isOpen: () => true, getElement: () => root,
    getLatLng: () => [40, -74], setLatLng() {}
};
const other = { options: {}, isOpen: () => false };
const events = {};
let highlighted = false;
const marker = {
    getPopup: () => popup,
    getElement: () => ({ toggleAttribute(name, on) {
        assert.equal(name, 'data-map-details-active');
        highlighted = on;
    } }),
    on(name, handler) { events[name] = handler; }
};
const context = {
    document: { getElementById: () => button },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    mapMarkers: [marker],
    additionalLocationMarkers: [{ getPopup: () => other }],
    buildingMap: {
        getPane: name => ({ offsetWidth: 400, appendChild(node) { assert.equal(node, root); node.pane = name; } }),
        getSize: () => ({ x: 1000 }), stop() {}, panInside() {}
    },
    closeMapViewMenu() {}, fitMapPopupToVisibleMap() {}, keepMapPopupInViewOnPhone() {}
};
vm.runInNewContext(source, context);
context.trackMapDetailsMarker(marker);
events.popupopen();
assert.equal(highlighted, false);
assert.equal(context.mapLocationPopupOptions().pane, 'popupPane');
context.toggleMapLeftDetails();
assert.equal(root.pane, 'locationDetailsPane');
assert.equal(button['aria-pressed'], 'true');
assert.equal(other.options.pane, root.pane);
assert.equal(popup.options.autoPan, false);
assert.equal(highlighted, true);
events.popupclose();
assert.equal(highlighted, false);
events.popupopen();
assert.equal(highlighted, true);
const reload = { localStorage: context.localStorage };
vm.runInNewContext(source, reload);
assert.equal(reload.mapLocationPopupOptions().pane, 'locationDetailsPane');
context.toggleMapLeftDetails();
assert.equal(highlighted, false);
assert.equal(root.pane, 'popupPane');
assert.equal(other.options.autoPan, true);
assert.equal(editor.value, 'draft');
assert.match(html, /marker\.bindPopup\(popupContent, mapLocationPopupOptions\(\)\)/);
assert.match(html, /additionalMarker\.bindPopup\(additionalPopupContent, mapLocationPopupOptions\(\)\)/);
console.log('Map details placement checks passed');
