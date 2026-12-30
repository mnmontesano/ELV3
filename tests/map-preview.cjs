// Run with node tests/map-preview.cjs
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('index.html','utf8');
const noop = () => {};
const bin = '1234567';
const entry = {completionType:'Full',completedDates:{category:['2026-01-29'],pvi:['2026-05-30']}};
const view = {completed:{[bin]:entry},lastBulkSearchResults:{binGroups:{[bin]:{}}}};
const before = JSON.stringify(view);
let year = 2027;
const messages = [];
const ctx = vm.createContext({
    Date, mapToday:()=>new Date(2026,11,30), getMapDisplayedCalendarYear:()=>year,
    isMapFutureYearView:()=>year===2027, mapCompleted:view.completed, normalizeMapDateList:x=>x||[],
    getMapBuildingCompletionFacts:()=>({}), isMapBinStoreKey:()=>true,
    showMapNotification:msg=>messages.push(msg), isHideCompletedActive:()=>true,
    mapCompletedEntryPastOpenTestGrace:()=>false
});
function load(names) {
    for(const name of names.split(' ')){
        const start=html.indexOf('        function '+name+'(');
        const end=html.indexOf('\n        }',start);
        assert.ok(start>=0 && end>start,name);
        vm.runInContext(html.slice(start,end+10),ctx);
    }
}
load('getMapCompleted mapBuildingCountsCompletedOnDisplayedMap getMapSavedTestCompletionForYear normalizeMapCompletedTestType normalizeMapCompletedDatesRecord blockFutureMapCompletionEdit toggleMapCompleted updateMapCompletionStatus clearAllCompleted applyMapSelectBulkCompleted');
load('mapViewIsCompleted mapViewIsFullyCompleted mapViewIsPartiallyCompleted mapViewHasCompletedTest mapViewGetCompletedEntry mapViewGetCompletionType mapBuildingHasDatedTestCompletion getMapViewFilterBins');
load('getAdditionalLocationCompletionKey isAdditionalLocationCompleted shouldHideCompletedAdditionalLocation getMapCompletedEntryForKey mapCompletedTestsKeepVisible mapJobRetiredBeforeView isRemovedFromMapJob');
ctx.toggleMapCompleted(bin);
ctx.updateMapCompletionStatus(bin,'Not Completed');
ctx.clearAllCompleted();
ctx.applyMapSelectBulkCompleted([{bin}],{});
assert.equal(messages.length,4);
assert.equal(JSON.stringify(view),before);
const loc={bin,devices:[{device_status:'Active'}]};
for(year of [2026,2027,2026]){
    const completed=year===2026;
    assert.equal(ctx.mapBuildingCountsCompletedOnDisplayedMap(bin),completed);
    assert.equal(ctx.isAdditionalLocationCompleted(loc),completed);
    assert.equal(ctx.shouldHideCompletedAdditionalLocation(loc),completed);
    for(const filter of ['completed','fully-completed'])
        assert.equal(ctx.getMapViewFilterBins(view,filter).has(bin),completed,filter);
    for(const filter of ['hide-fully-completed','hide-category-completed','hide-pvi-completed'])
        assert.equal(ctx.getMapViewFilterBins(view,filter).has(bin),!completed,filter);
}
year=2027;
entry.completionType='Category';
assert.equal(ctx.mapViewIsPartiallyCompleted(view,bin),false);
ctx.getMapBuildingCompletionFacts=(_,y)=>({pviComplete:y===2027,pviRequiredCount:1});
assert.equal(ctx.mapViewIsPartiallyCompleted(view,bin),true);
assert.equal(ctx.mapViewIsFullyCompleted(view,bin),false);

load('searchMapBuildings mapSearchLatLng mapSearchFieldIncludes');
const input={value:'retired'},count={style:{}},opened=[];
const retired={label:'Retired',latitude:40,longitude:-74,devices:[{device_status:'Deleted'}]};
const buildings=['A','B'].map((bin,i)=>({bin,address:'Address '+bin,latitude:40+i*0.00001,longitude:-74}));
Object.assign(ctx,{
    document:{getElementById:id=>id==='mapSearchInput'?input:count},
    getAdditionalLocations:()=>[retired],mapBuildingsData:buildings,getMapAddressCode:noop,
    clearMapSearchSuggestions:noop,getSelectedMapViewFilter:()=>'all',getMapMonthLabels:noop,
    buildingMap:{setView:noop,hasLayer:()=>true},additionalLocationMarkers:[],
    mapMarkers:buildings.map(b=>({_mapPopupRestoreKey:'building:'+b.bin,getLatLng:()=>({lat:b.latitude,lng:b.longitude})})),
    isMapPhoneLayout:()=>false,openMapMarkerPopup:m=>opened.push(m._mapPopupRestoreKey),
    getMapAddressAliasBinsMatching:()=>new Set(),buildingMatchesMapViewFilter:()=>true,
    restoreMapVisibilityForCurrentFilters:noop,showMapSearchSuggestions:noop,getMapSearchSuggestionCandidates:noop
});
ctx.searchMapBuildings();
assert.equal(count.textContent,'No matches found');
input.value='Address B';
ctx.searchMapBuildings();
assert.deepEqual(opened,['building:B']);
load('mergeDobDeviceRecord normalizeDobDateValue parseMapInspectionDate formatLocalDateInputValue');
const saved={cat1_latest_report_filed:'2026-01-29'};
assert.equal(ctx.mergeDobDeviceRecord(saved,{device_status:'Active'}).length,0);
assert.equal(saved.cat1_latest_report_filed,'2026-01-29');
assert.equal(ctx.mergeDobDeviceRecord(saved,{cat1_latest_report_filed:null})[0].to,'blank');
assert.equal(saved.cat1_latest_report_filed,null);
console.log('MAP preview, search and DOB changes passed.');
