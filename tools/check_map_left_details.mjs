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
const root = {
    querySelector: selector => selector === '.map-float-handle' ? root.handle : editor,
    handles: {},
    prepend(handle) {
        this.handles[handle.className] = handle;
        if (handle.className === 'map-float-handle') this.handle = handle;
    },
    style: { setProperty(key, value) { this[key] = value; } },
    parentElement: {
        style: {
            setProperty(key, value) { this[key] = value; },
            removeProperty(key) { delete this[key]; }
        },
        getBoundingClientRect: () => ({ left: 30, top: 40, width: 800, height: 600 })
    },
    getBoundingClientRect: () => ({ left: 100, top: 150, width: 390, height: 300 })
};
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
    document: { querySelector: () => null, getElementById: () => button, createElement: () => ({
        setPointerCapture(id) { this.pointer = id; },
        hasPointerCapture(id) { return this.pointer === id; }
    }) },
    L: { DomEvent: { disableClickPropagation() {} } },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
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
context.toggleMapFloat();
assert.equal(root.pane, 'floatDetailsPane');
assert.equal(other.options.pane, root.pane);
assert.equal(popup.options.autoPan, false);
assert.equal(highlighted, true);
const floatingReload = { localStorage: context.localStorage };
vm.runInNewContext(source, floatingReload);
assert.equal(floatingReload.mapLocationPopupOptions().pane, root.pane);
root.handle.onpointerdown({
    pointerId: 1, isPrimary: true, button: 0, clientX: 110, clientY: 155, stopPropagation() {}
});
root.handle.onpointermove({ pointerId: 1, clientX: 200, clientY: 300 });
assert.equal(root.style['--float-x'], '160px');
assert.equal(root.style['--float-y'], '255px');
const right = root.handles['map-float-resize map-resize-right'];
const left = root.handles['map-float-resize map-resize-left'];
const size = root.parentElement.style;
right.onpointerdown({
    pointerId: 2, isPrimary: true, button: 0, clientX: 490, clientY: 450, stopPropagation() {}
});
right.onpointermove({ pointerId: 2, clientX: 1200, clientY: 1000 });
assert.equal(size['--float-width'], '730px');
assert.equal(size['--float-height'], '490px');
function reopenedSize() {
    const session = { localStorage: context.localStorage };
    vm.runInNewContext(source, session);
    const style = { setProperty: size.setProperty, removeProperty: size.removeProperty };
    session.applyMapFloatSize({ style });
    return [style['--float-width'], style['--float-height']];
}
right.onlostpointercapture();
assert.deepEqual(reopenedSize(), ['730px', '490px']);
left.onkeydown({ key: 'ArrowLeft', preventDefault() {}, stopPropagation() {} });
assert.equal(root.style['--float-x'], '58px');
assert.equal(size['--float-width'], '402px');
assert.deepEqual(reopenedSize(), ['402px', '300px']);
left.ondblclick();
assert.equal(storage.has('mapFloatSize'), false);
assert.deepEqual(reopenedSize(), [undefined, undefined]);
storage.set('mapFloatSize', 'invalid');
assert.deepEqual(reopenedSize(), [undefined, undefined]);
assert.equal(size['--float-width'], undefined);
assert.equal(size['--float-height'], undefined);
context.toggleMapLeftDetails();
assert.equal(root.pane, 'locationDetailsPane');
assert.equal(storage.get('mapFloat'), 'false');
context.toggleMapFloat();
assert.equal(storage.get('mapLeftDetails'), 'false');
context.toggleMapFloat();
assert.equal(root.pane, 'popupPane');
assert.equal(editor.value, 'draft');
console.log('Map details placement checks passed');
