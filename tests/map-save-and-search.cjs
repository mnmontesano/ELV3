// Run from the repository root with Node 20+.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const html = fs.readFileSync('index.html','utf8');
function fn(name) {
    const start = html.indexOf('        function '+name+'(');
    const end = html.indexOf('\n        }',start);
    assert.ok(start>=0 && end>start,name);
    return html.slice(start,end+10);
}
const helpers = names => names.split(' ').map(fn).join('\n');
const dates = helpers('parseMapInspectionDate formatLocalDateInputValue normalizeDobDateValue addMapCalendarMonths');

function checkRetiredJobs() {
    const deleted={device_status:'Deleted',map_not_applicable:true};
    const removed={device_status:'REMOVED'};
    const active={device_status:'Active',map_not_applicable:true};
    const job={devices:[deleted,removed]};
    const ctx=vm.createContext({
        isMapFutureYearView:()=>true, getMapDisplayedCalendarYear:()=>2027,
        mapInspectionHistory:{},getAdditionalLocationCompletionKey:loc=>loc.bin
    });
    vm.runInContext(helpers('isRemovedFromMapJob mapJobRetiredBeforeView'),ctx);
    const skip=ctx.mapJobRetiredBeforeView;
    assert.equal(skip(job,'1'),true);
    for (const devices of [[active],[deleted,active],[removed,{device_status:'Dismantled'}],[{}],[]]) {
        assert.equal(skip({devices},'1'),false);
    }
    assert.equal(skip({...job,isHouse:true}),false);
    assert.equal(skip({...job,isTransportation:true}),false);
    ctx.isMapFutureYearView=()=>false;
    assert.equal(skip(job,'1'),false);
    ctx.mapInspectionHistory[2026]={lastBulkSearchResults:{binGroups:{1:job}},additionalLocations:[{...job,bin:'2'}]};
    assert.equal(skip(job,'1'),true);
    assert.equal(skip({...job,bin:'2'}),true);
    assert.equal(skip({devices:[active]},'1'),false);
    assert.equal(skip(job,'3'),false);
    assert.equal(job.devices.length,2);
}

function checkYear() {
    const entry={completionType:'Full',completedDates:{category:['2025-01-10'],pvi:['2025-04-01']}};
    const facts={categoryComplete:false,pviComplete:false};
    const ctx=vm.createContext({
        window:{lastBulkSearchResults:{binGroups:{1234567:{address:'Test'}}}},
        getMapCompleted:()=>({1234567:entry}), mapBuildingsData:[],
        getMapDisplayedCalendarYear:()=>2026, getMapBuildingCompletionFacts:()=>facts,
        filterMapScheduleDatesForMapYear:x=>x, getTestDatesForBin:()=>[],
        normalizeMapDateList:x=>x||[], getMapHold:()=>({}),
        getMapAddressAliasNamesForBin:()=>[], getMapUnscheduledJobsFilter:()=>'either'
    });
    vm.runInContext(helpers('mapJobRetiredBeforeView isRemovedFromMapJob getUnscheduledMapJobRecords selectUnscheduledMapJobs mapViewGetCompletedEntry mapAnnualTestCoverage getMapSavedTestCompletionForYear normalizeMapCompletedTestType normalizeMapCompletedDatesRecord'),ctx);
    const missing=()=>Array.from(ctx.getUnscheduledMapJobRecords(),r=>[r.missingCategory,r.missingPvi]);
    assert.deepEqual(missing(),[[true,true]],'last year must not hide this year');
    entry.completedDates.category.push('2026-01-05');
    assert.deepEqual(missing(),[[false,true]]);
    facts.pviComplete=true;
    assert.deepEqual(missing(),[]);
}

function checkDeviceReportYear() {
    const device={device_number:'3P711',device_type:'Passenger',device_status:'Active',
        periodic_latest_inspection:'2026-10-31',cat1_latest_report_filed:'2026-01-29',
        cat5_latest_report_filed:'2022-02-20'};
    const group={address:'Test building',devices:[device]};
    let modal;
    const empty=()=>'',no=()=>false;
    const ctx=vm.createContext({
        MAP_ANNUAL_TEST_GAP_DAYS:91, mapManualSpacingDates:()=>[], Date, mapToday:()=>new Date(2026,11,30), mapFutureYearView:null, MAP_SCHEDULE_FUTURE_YEARS:5,
        window:{}, document:{getElementById:()=>null,createElement:()=>({style:{},dataset:{},addEventListener(){}}),
            body:{appendChild(el){modal=el;}}},
        setMapSchedulePlanningYear(){}, updateMapFutureYearControls(){}, enableDeviceDetailModalDrag(){},
        resolveMapDeviceReportGroup:(bin,options)=>({bin,group,source:options?.source}),
        countMapJobDevices:list=>list.length,escapeMapSuggestionHtml:String,
        isNotApplicableMapDevice:no,isDumbwaiterDevice:no,isConveyorDevice:no,isAccessibilityLiftDevice:no,
        isHydraulicDevice:no,isEscalatorOrMovingWalkDevice:no, findMapBinForDevice:(_,bin)=>bin,
        getMapDeviceTestBypass:no,mapBypassApplies:no, getMapDeviceNotApplicableNote:empty,
        getMapDeviceNotApplicableTag:empty,mapNotApplicableNoteElementId:empty,mapNotApplicableTagElementId:empty,
        renderMapDeviceBypassMenuHtml:empty,getMapDevicePviBypassNote:empty,getMapDeviceCat1BypassNote:empty,
        getMapDeviceCat5BypassNote:empty,getMapDeviceTestBypassExplanation:empty,
        collectMapNotApplicableTags:()=>[],getAdditionalLocations:()=>[]
    });
    const yearHelpers=helpers('getMapInspectionCalendarYear getMapDisplayedCalendarYear isMapFutureYearView toggleMapFutureYearView');
    const completionHelpers=helpers('getMapDeviceReportTestInfo getMapDeviceReportPendingTests mapDobDeviceIsActiveForCompletion getMapBuildingCompletionFacts mapDobGroupHasCurrentYearCompletion');
    const reportHelpers=helpers('mapDeviceReadiness getMapDeviceTestingReadyDate mapDiffLocalDays startOfMapLocalDay formatMapAnnualTestStatusHtml getMapDeviceReportNextTestAvailability showDeviceDetailModal renderMapDeviceReportBodyHtml');
    vm.runInContext([dates,yearHelpers,completionHelpers,reportHelpers].join('\n'),ctx);
    const buildingDone=()=>ctx.mapDobGroupHasCurrentYearCompletion(group,ctx.getMapDisplayedCalendarYear(),'1234567');
    function report(source) {
        ctx.showDeviceDetailModal('1234567',{source});
        return modal.innerHTML;
    }
    assert.match(report(),/2026 Test Summary/);
    assert.match(report(),/All tests complete for 2026/);
    assert.equal(buildingDone(),true);
    ctx.toggleMapFutureYearView(true);
    assert.equal(buildingDone(),false);
    for(const source of ['building','additional']) {
        const shown=report(source);
        assert.match(shown,/2027 Test Summary/);
        assert.match(shown,/No tests in 2027/);
        assert.doesNotMatch(shown,/All tests complete/);
        assert.match(shown,/data-all-complete="0"/);
        for(const kind of ['pvi','cat1','cat5']) assert.ok(shown.includes('data-missing-'+kind+'="1"'),kind);
        assert.match(shown,/PVI, CAT 1, CAT 5/);
    }
    const preview=ctx.renderMapDeviceReportBodyHtml(device);
    assert.match(preview,/PVI \(2027\)/);
    assert.doesNotMatch(preview,/All tests complete/);
    ctx.toggleMapFutureYearView(false);
    assert.equal(buildingDone(),true);
    assert.match(report(),/2026 Test Summary/);
    assert.match(report(),/data-all-complete="1"/);
    assert.match(report(),/All tests complete/);
    assert.match(html,/attachMapTestingAvailabilityTooltip\(marker,.*building, building\.calendarYear, building\.bin\)/);
}

async function checkSave() {
    let disk='old',stamp=1,opened=0,aborted=0,during=null;
    const handle={
        async getFile(){const text=disk;return {name:'test.json',lastModified:stamp,size:text.length,text:async()=>text};},
        async createWritable({mode}){
            assert.equal(mode,'exclusive');
            opened++;
            let staged;
            return {
                async write(data){staged=data;if(during)during();},
                async close(){disk=staged;stamp++;},
                async abort(){aborted++;}
            };
        }
    };
    const alerts=[];
    const ctx=vm.createContext({
        crypto,TextEncoder,currentMapViewFileHandle:handle,currentMapViewFileName:'test.json',
        alert:m=>alerts.push(m),window:{},updateSaveButtonLabel(){},showMapNotification(){}
    });
    const start=html.indexOf('let mapFileVersion =');
    const end=html.indexOf('async function downloadMapViewFile(',start);
    assert.ok(start>0 && end>start);
    vm.runInContext(dates+'\n'+html.slice(start,end),ctx);
    await vm.runInContext("mapFileDigest('old').then(digest=>mapFileVersion={size:3,modified:1,digest})",ctx);
    disk='new'; // same length and timestamp
    await ctx.saveMapJson('mine',false);
    assert.equal(opened,0);
    assert.equal(disk,'new');
    assert.match(alerts.pop(),/changed on disk/);
    disk='old';
    await ctx.saveMapJson('mine',false);
    await ctx.saveMapJson('next',false);
    assert.equal(disk,'next','successive saves refresh the version');
    assert.equal(alerts.length,0);
    during=()=>{disk='else';};
    await ctx.saveMapJson('last',false);
    assert.equal(aborted,1);
    assert.equal(disk,'else','a concurrent update survives');
    during=null;
    ctx.window.showSaveFilePicker=async()=>({isSameEntry:async h=>h===handle,...handle});
    await ctx.saveMapJson('last',true);
    assert.equal(disk,'else','Save As cannot bypass the check by reselecting the same file');
    assert.equal(opened,3);
    assert.equal(alerts.length,2);
    assert.ok(alerts.every(message=>message.includes('changed on disk')));
    let copy='';
    ctx.assertUploadSize=()=>{};
    ctx.ELV3_UPLOAD_LIMITS={mapViewBytes:1024};
    ctx.window.showSaveFilePicker=async()=>({
        isSameEntry:async()=>false,
        getFile:async()=>({name:'copy.json',size:copy.length,lastModified:1,text:async()=>copy}),
        createWritable:async()=>{let data;return {write:s=>{data=s;},close:()=>{copy=data;}};}
    });
    await ctx.saveMapJson('last',true);
    assert.equal(copy,'last');
    assert.equal(disk,'else','saving a new copy preserves the external changes');
    assert.equal(ctx.currentMapViewFileName,'copy.json');

    // An unlinked lookup replaces another unlinked lookup during a staged save.
    ctx.currentMapViewFileHandle=null;
    vm.runInContext('mapFileVersion=null',ctx);
    ctx.window.lastBulkSearchResults={map:'A'};
    ctx.confirm=()=>true;
    ctx.window.showSaveFilePicker=async()=>handle;
    during=()=>{ ctx.window.lastBulkSearchResults={map:'B'}; };
    await ctx.saveMapJson('Map A',true);
    assert.equal(disk,'else');
    assert.equal(ctx.currentMapViewFileHandle,null);
    assert.match(alerts.pop(),/active MAP changed/);
}

async function checkSearch() {
    const elements={};
    function el(id){return elements[id] ||= {style:{},value:'all'};}
    const link={click(){}};
    const document={getElementById:el,createElement:()=>link,body:{appendChild(){},removeChild(){}}};
    let csv;
    const ctx=vm.createContext({document,window:{URL:{createObjectURL(b){csv=b;return 'blob:test'},revokeObjectURL(){}}},
        Blob,URLSearchParams,AbortController,setTimeout,clearTimeout,console,
        fetch:async()=>({ok:true,json:async()=>[{device_number:'3P711',borough:'BROOKLYN',cat5_latest_report_filed:'2026-01-01'}]})
    });
    const page=fs.readFileSync('device_search.html','utf8');
    vm.runInContext(page.split('<script>')[1].split('</script>')[0],ctx);
    el('boroughFilter').value='BROOKLYN';
    await ctx.fetchDevices();
    el('boroughFilter').value='QUEENS';
    ctx.exportToCSV();
    assert.match(link.download,/devices_brooklyn_/);
    assert.match(await csv.text(),/BROOKLYN/);
    assert.match(el('results').innerHTML,/<td>2026<\/td>/);
    assert.equal(ctx.parseMapInspectionDate('2026-01-01').getFullYear(),2026);
}

function checkFilters() {
    const el={};
    const cards=[1,0].map(index=>({index,style:{},querySelector:()=>null,
        getAttribute:k=>k==='data-original-index'?String(index):''}));
    const container={querySelectorAll:()=>cards,appendChild(card){cards.splice(cards.indexOf(card),1);cards.push(card);}};
    cards.forEach(c=>c.parentElement=container);
    const section={querySelector:()=>cards[0]};
    const document={
        addEventListener(){},getElementById:id=>el[id]||={style:{},value:'all',getAttribute(){return 'false'},setAttribute(){}},
        querySelectorAll:q=>q==='.device-item'?cards:[section]
    };
    const ctx=vm.createContext({document,window:{},updateDeviceTypeSectionVisibility(){}});
    vm.runInContext(dates+'\n'+fs.readFileSync('device-filter-functions.js','utf8'),ctx);
    document.getElementById('dateSortFilter').value='newest';
    ctx.resetFilters();
    assert.deepEqual(cards.map(c=>c.index),[0,1]);
    assert.equal(ctx.normalizeDobDateValue('2026-01-01T00:00:00.000Z'),'2026-01-01');
    assert.equal(ctx.parseMapInspectionDate('2026-02-29'),null);
    assert.equal(ctx.formatLocalDateInputValue(ctx.addMapCalendarMonths(ctx.parseMapInspectionDate('2024-02-29'),60)),'2029-02-28');
}

(async()=>{
    process.env.TZ='America/New_York';
    checkRetiredJobs();
    checkYear();
    checkDeviceReportYear();
    await checkSave();
    for(const zone of ['America/New_York','Asia/Tokyo']){
        process.env.TZ=zone;
        checkFilters();
        await checkSearch();
    }
    console.log('Annual coverage, save conflicts, calendar dates, exports and filter reset passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
