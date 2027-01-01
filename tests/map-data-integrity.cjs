// Run with node tests/map-data-integrity.cjs. All data are synthetic.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync('index.html','utf8');
const bin='1234567', noop=()=>{}, today=()=>new Date(2026,11,30);
const group={address:'Example',devices:[{device_number:'1P1',device_status:'ACTIVE',periodic_latest_inspection:'2026-12-02',cat1_latest_report_filed:'2026-01-02'}]};
const c=vm.createContext({
    console,Date:class extends Date{static now(){return today().getTime()}},
    window:{lastBulkSearchResults:{binGroups:{[bin]:group}}},mapToday:today,getMapDisplayedCalendarYear:()=>2026,
    isMapFutureYearView:()=>false,getMapDeviceTestBypass:()=>null,mapBypassApplies:()=>false,findMapBinForDevice:()=>bin,
    getMapGroupForBin:()=>group,mapTestDates:{},mapCompleted:{},addMapActivity:noop,scheduleMapLiveTableRefresh:noop,
    getMapHold:()=>({}),getMapAddressAliasNamesForBin:()=>[],getMapUnscheduledJobsFilter:()=>'either',
    mapBuildingsData:[],getAdditionalLocations:()=>[],mapInspectionHistory:{},getMapBuildingAddressForBin:()=>group.address,
    MAP_COMPLETED_TEST_OPTIONS:[],document:{getElementById:()=>null},confirm:()=>true,showMapNotification:noop
});
function load(names,indent=8) {
    for(const n of names.split(' ')){
        const i=html.search(new RegExp('^ {'+indent+'}(async )?function '+n+'\\(','m'));
        assert.ok(i>=0,n);
        const end=html.indexOf('\n'+' '.repeat(indent)+'}',i);
        vm.runInContext(html.slice(i,end+indent+2),c);
    }
}
load('mapYearRoster mapRosterId mapCategoryCreditYear savedMapDobEvidence preserveMapDobEvidence',0);
load('normalizeDobCategory normalizeDobDeviceType isDumbwaiterDevice isConveyorDevice isAccessibilityLiftDevice isHydraulicDevice isEscalatorOrMovingWalkDevice isNotApplicableMapDevice parseMapInspectionDate mapDobDeviceIsActiveForCompletion getMapBuildingCompletionFacts getMapDeviceReportTestInfo mapDobGroupHasCurrentYearCompletion autoCompleteMapBuildingsFromDobData reconcileMapScheduledDatesWithDob');
load('getMapCompleted setMapCompleted normalizeMapCompletedTestType normalizeMapCompletedDatesRecord normalizeMapScheduleRecord normalizeMapScheduleType getMapScheduleDates normalizeMapDateList getMapLatestCompletedDate hasMapCompletedDates mergeMapCompletedDates saveMapCompletedEntry getMapCompletedTestLabel clearScheduledDatesForCompletion mapScheduleDatesThroughYear mapScheduleDatesAfterYear mapScheduleDateYear getMapCompletionDateLanes');
load('getUnscheduledMapJobRecords selectUnscheduledMapJobs mapJobRetiredBeforeView isRemovedFromMapJob filterMapScheduleDatesForMapYear getTestDatesForBin mapViewGetCompletedEntry mapAnnualTestCoverage getMapSavedTestCompletionForYear mapBuildingCountsCompletedOnDisplayedMap');
load('mapManualSpacingDates mapDeviceReadiness mapDiffLocalDays startOfMapLocalDay getMapDeviceReportNextTestAvailability getMapDeviceReportPendingTests getMapDeadlineScheduleStatus mapDeadlineCompletionKey getMapTypedScheduleRows getMapManualTestDates parseMapTimestamp formatLocalDateInputValue getMapDobCompletedTestDateRows getMapDobCompletionTimeframe formatMapTestDateRange getMapTestCompletionDateForYear normalizeMapDeadlineType normalizeMapDeadlineRecord getMapDeadlineEntries getMapDeadlinesForBin clearMapDeadlineForBin clearMapDeadlinesCompletedOnTime persistMapDeadlineRecord getMapDeadlineTypeLabel getMapScheduledReadinessWarning getMapDeviceTestingReadyDate');
c.mapDobScheduleHistory={};
function checkDobTransitions() {
    const sync=()=>c.autoCompleteMapBuildingsFromDobData([bin],'DOB Info Update');
    const manual={testType:'Category',completionType:'Category',source:'Manual',
        completedDates:{category:['2026-01-02']},timestamp:new Date(2026,0,2).getTime()};
    c.mapCompleted[bin]=manual;
    c.mapDeadlines={[bin]:{category:'2026-05-01',pvi:'2026-09-01'}};
    sync();
    assert.equal(c.mapCompleted[bin].completionType,'Full');
    assert.equal(c.formatLocalDateInputValue(c.getMapTestCompletionDateForYear(bin,'pvi',2026)),'2026-12-02');
    assert.equal(c.clearMapDeadlinesCompletedOnTime().length,1);
    assert.equal(c.mapDeadlines[bin].pvi,'2026-09-01');
    assert.equal(c.mapDeadlines[bin].category,undefined);
    c.mapCompleted={};
    c.mapTestDates[bin]={pvi:['2026-12-01','2027-05-01'],category:['2026-01-01']};
    const device=group.devices[0];
    delete device.periodic_latest_inspection;
    sync();
    assert.equal(c.mapDobScheduleHistory[bin].category.join(),'2026-01-01');
    assert.equal(c.getTestDatesForBin(bin,'pvi').length,2);
    device.periodic_latest_inspection='2026-12-02';
    sync();sync();
    assert.equal(c.mapDobScheduleHistory[bin].pvi.join(),'2026-12-01');
    assert.equal(c.getTestDatesForBin(bin).join(),'2027-05-01');
    assert.equal(c.hasMapCompletedDates(c.mapCompleted[bin].filingActualDates),false);
    delete device.periodic_latest_inspection;
    sync();sync();
    assert.equal(c.getTestDatesForBin(bin,'pvi').join(),'2026-12-01,2027-05-01');
    assert.equal(c.getTestDatesForBin(bin,'category').length,0);
    device.periodic_latest_inspection='2026-12-02';
    c.mapCompleted={};c.mapTestDates={};c.mapDobScheduleHistory={};
    const actual={category:['2026-12-28']};
    c.mapCompleted[bin]={...manual,scopeBeforeDob:'Category',completedDates:actual,filingActualDates:actual};
    assert.match(c.getMapScheduledReadinessWarning(bin,'pvi','2026-12-31').message,/Category completion/);
    c.mapInspectionHistory[2026]={completed:c.mapCompleted};
    c.mapCompleted={};
    c.MAP_ANNUAL_TEST_GAP_DAYS=91;
    const jan1=new Date(2027,0,1);
    const originalToday=c.mapToday;
    c.mapToday=()=>new Date(jan1);
    const deadline={type:'category',date:'2026-12-20'};
    const pendingDevice={device_number:'1P1',device_status:'ACTIVE',periodic_latest_inspection:'2026-05-01'};
    const priorGroup=c.getMapGroupForBin;
    c.getMapGroupForBin=()=>({devices:[pendingDevice]});
    const late=c.getMapDeadlineScheduleStatus(bin,deadline,'2027-01-01');
    assert.equal(late.status,'completed');
    assert.equal(late.completedDate,'2026-12-28');
    assert.equal(late.isAfterDeadline,true);
    assert.equal(c.getMapTestCompletionDateForYear(bin,'category',2027),null);
    assert.equal(c.formatLocalDateInputValue(c.getMapTestCompletionDateForYear(bin,'pvi',2026)),'2026-05-01');
    const info=c.getMapDeviceReportTestInfo(pendingDevice,2027,bin);
    const ready=day=>c.mapDeviceReadiness(pendingDevice,bin,info,day);
    assert.equal(ready(jan1).isReady,false);
    assert.equal(c.formatLocalDateInputValue(ready(jan1).eligibleDate),'2027-03-29');
    assert.equal(c.getMapDeviceReportNextTestAvailability(info,jan1,pendingDevice,bin).isAvailableNow,false);
    assert.equal(ready(new Date(2027,2,28)).daysUntil,1);
    assert.equal(ready(new Date(2027,2,29)).isReady,true);
    assert.equal(c.mapDeviceReadiness(pendingDevice,'other',info,jan1).isReady,true);
    c.getMapGroupForBin=priorGroup;
    c.mapToday=originalToday;
    assert.match(c.getMapScheduledReadinessWarning(bin,'pvi','2027-03-28').message,/90 days/);
    assert.equal(c.getMapScheduledReadinessWarning(bin,'pvi','2027-03-29'),null);
    c.mapInspectionHistory={};
}
checkDobTransitions();
group.devices[0].map_not_applicable=true;
assert.equal(c.getUnscheduledMapJobRecords().length,0);
delete group.devices[0].map_not_applicable;
const reconcile=()=>c.autoCompleteMapBuildingsFromDobData([bin]);
reconcile();
assert.equal(c.mapCompleted[bin].completionType,'Full');
group.devices.push({device_number:'1P2',device_status:'ACTIVE'});
reconcile();
assert.equal(c.mapBuildingCountsCompletedOnDisplayedMap(bin),false);
assert.equal(c.getUnscheduledMapJobRecords().length,1);
c.mapCompleted[bin]={completionType:'PVI',testType:'PVI',source:'Manual',completedDates:{pvi:['2026-12-02']}};
reconcile();
assert.equal(c.mapCompleted[bin].testType,'PVI');

load('getUpcomingTestDatesForBin isMapScheduleDateUpcoming formatLocalDateInputValue addTestDateForBin');
load('applyBulkTestDate',12);
const original=['2026-11-21','2026-12-31','2027-02-01','2028-02-01'];
c.mapTestDates[bin]={pvi:original};
Object.assign(c,{
    document:{getElementById:id=>id==='mapBulkPviDate'?{value:'2027-01-15'}:null},
    getMapSelectedBuildingSummaries:()=>[{bin,address:'Test'}],followMapScheduleDateYear:noop,
    mapScheduleYearMismatchMessage:()=>'',mapDobHasCompletedTestDate:()=>false,
    validateMapScheduledTestDate:()=>({valid:true}),getMapScheduledReadinessWarning:()=>({message:'91 days'}),
    refreshMapAfterBulkChange:noop
});
c.applyBulkTestDate('pvi','replace');
assert.deepEqual(Array.from(c.mapTestDates[bin].pvi),original);
c.getMapScheduledReadinessWarning=()=>null;
c.applyBulkTestDate('pvi','replace');
assert.deepEqual(Array.from(c.mapTestDates[bin].pvi),['2026-11-21','2026-12-31','2027-01-15','2028-02-01']);

load('autoCompleteMapBuildingsFromDobUpdate updateMapViewDobInfo collectMapDobDeviceRefs isDobDataLikelyIncomplete mergeDobDeviceRecord normalizeDobDateValue');
let stamps=0,release;
Object.assign(c,{
    historicalMapYear:0,checkInspectionYear:noop,collectMonitoredMapDobBinTargets:()=>[],getMapDeadlines:()=>({}),updateDobInfoButtonState:noop,
    fetchCurrentDobDeviceRecords:()=>new Promise(r=>release=r),DOB_INCOMPLETE_DATA_MIN_DEVICES:20,
    DOB_INCOMPLETE_DATA_MISSING_SHARE:0.5,mapPlanner:{filingSnapshot:noop,syncDob:()=>[]},
    recordMapDobCompletionConfirmations:()=>[],setMapDobInfoUpdatedAt:()=>stamps++,setTimeout,
    showDobInfoUpdateChangesModal:noop,updateMapControlsPanel:noop,refreshMapViewAfterDobInfoUpdate:noop,currentMapViewFileHandle:null
});
async function refresh(){
    const response={freshByDevice:{},failed:['1P1','1P2'],unavailableDevices:[],serviceUnavailable:false};
    let work=c.updateMapViewDobInfo();
    release(response);
    await work;
    assert.equal(stamps,0);
    work=c.updateMapViewDobInfo();
    const other={device_number:'1P2'};
    c.window.lastBulkSearchResults={binGroups:{[bin]:{devices:[other]}}};
    const good={...response,freshByDevice:{'1P2':{periodic_latest_inspection:'2026-07-01'}},failed:[]};
    release(good);
    await work;
    assert.equal(stamps,0);
    assert.equal(other.periodic_latest_inspection,undefined);
    assert.equal(group.devices[1].periodic_latest_inspection,undefined);
    work=c.updateMapViewDobInfo(); release(good); await work;
    assert.equal(stamps,1);
    assert.equal(other.periodic_latest_inspection,'2026-07-01');
    load('resetMapForNewLookup');
    Object.assign(c,{activeMonthFilters:new Set(),mapInbox:{load:noop},mapPlanner:{load:(data)=>c.loaded=data},
        resetMapSelectMode:noop,setMapSchedulePlanningYear:noop,updateMapFutureYearControls:noop,
        resetMapTestBypassesForNewSearch:noop,mapNotes:{[bin]:'Old note'}});
    c.resetMapForNewLookup();
    for(const value of [c.mapTestDates,c.mapCompleted,c.mapNotes,c.loaded]) assert.equal(Object.keys(value).length,0);
}
function checkYearEdits(){
    const editor={id:'mapNote_'+bin,dataset:{noteYear:'2026'},value:'December draft'};
    Object.assign(c,{mapNotesYear:2026,mapNotes:{},mapNotesByYear:{2027:{[bin]:'January'}},
        getMapDisplayedCalendarYear:()=>2027,isMapFutureYearView:()=>true,document:{
            querySelectorAll:()=>[editor],getElementById:id=>id==='mapBulkNoteInput'?{value:'New'}:editor
        },mapMonthLabels:{},mapDeadlines:{},mapFavorites:{},mapHidden:{},mapInProcess:{},mapHold:{},mapDeviceMonitors:{},
        getMapTablePlanningAddress:()=>'',setMapTableFlagEntry:noop,setMapAddressCode:noop,
        getMapSelectedBuildingSummaries:()=>[{bin}],refreshMapAfterBulkChange:noop});
    load('setMapNoteForYear getMapNoteForYear getMapDisplayedNote updateDisplayedMapNote syncMapNoteDraftsFromDom commitMapTablePlanningRow clearMapScheduledDatesForBinType');
    c.syncMapNoteDraftsFromDom();
    assert.equal(c.mapNotes[bin],'December draft');
    assert.equal(c.getMapDisplayedNote(bin),'January');
    editor.dataset.noteYear='2027';
    c.mapTestDates[bin]={pvi:['2027-07-01']};
    const prior=c.mapCompleted[bin]={completionType:'Full'};
    c.commitMapTablePlanningRow({bin,changedFields:new Set(['note']),values:{note:'Table',scheduledPviDates:[],scheduledCategoryDates:[],scheduledGeneralDates:[]}});
    assert.equal(c.mapCompleted[bin],prior);
    assert.equal(c.mapTestDates[bin].pvi.join(),'2027-07-01');
    assert.equal(editor.value,'Table');
    load('applyBulkNote',12);
    c.applyBulkNote('append');
    c.syncMapNoteDraftsFromDom();
    assert.equal(c.getMapDisplayedNote(bin),'Table\nNew');
    assert.equal(c.mapNotes[bin],'December draft');
    c.mapTestDates[bin]={category:['2026-11-01','2027-11-01','2028-11-01']};
    c.clearMapScheduledDatesForBinType(bin,'category',{year:2027,quiet:true});
    assert.equal(c.mapTestDates[bin].category.join(),'2026-11-01,2028-11-01');
    load('removeLocation',4);
    Object.assign(c,{records:{[bin]:[{}]},hiddenFilings:new Map([['a',[bin]],['b',['7654321']]]),references:new Map(),closePlanner:noop});
    c.removeLocation(bin);
    assert.equal(c.records[bin],undefined);
    assert.deepEqual([...c.hiddenFilings.keys()],['b']);
}
// Regression coverage for year-scoped clears and Table View validation.
async function checkMapSafeguards() {
    load('rollMapNotesToCurrentYear getMapNote getMapDisplayedNotes clearAllMapNotes clearAllTestDates getMapTestDates countMapScheduledDatesForYear getMapTypedScheduleRows mapDateIsInScheduleYear clearMapScheduledDatesForBin');
    load('getMapTestCompletionForYear validateMapScheduledTestDate getMapScheduledReadinessWarning getMapDeviceTestingReadyDate parseMapTableDateListInput parseMapTableSingleDateInput formatMapTableReadableDate getMapTableSheet applyMapTableViewEdits');
    const prompts=[];
    const editor={dataset:{noteYear:'2027'},value:'Next'};
    const modal={};
    const sample={devices:[{device_number:'1P1',device_status:'ACTIVE',periodic_latest_inspection:'2026-12-02'}]};
    Object.assign(c,{
        mapNotesYear:2026,mapNotes:{[bin]:'Prior'},mapNotesByYear:{2027:{[bin]:'Next'},2028:{other:'Later'}},
        mapTestDates:{[bin]:{pvi:['2026-12-31','2027-01-02','2028-01-01'],category:['2027-01-02']},other:{general:['2027-03-01']}},
        mapCompleted:{},mapToday:today,getMapGroupForBin:()=>sample,window:{lastBulkSearchResults:{binGroups:{[bin]:sample}}},
        getMapDisplayedCalendarYear:()=>2027,getMapSchedulePlanningYear:()=>2027,isMapFutureYearView:()=>true,
        document:{getElementById:id=>id==='mapDataTableModal'?modal:editor},confirm:msg=>{prompts.push(msg);return false},
        updateMapControlsPanel:noop,initBuildingMap:noop,updateTestDatesPanel:noop
    });
    c.clearAllMapNotes();
    c.clearAllTestDates();
    assert.match(prompts[0],/1 building note for 2027/);
    assert.match(prompts[1],/3 scheduled tests for 2027/);
    assert.equal(c.getMapDisplayedNote(bin),'Next');
    assert.equal(c.countMapScheduledDatesForYear(2027),3);
    c.confirm=()=>true;
    c.clearAllMapNotes();
    c.clearAllTestDates();
    assert.equal(editor.value,'');
    assert.equal(c.getMapDisplayedNote(bin),'');
    assert.equal(c.mapNotes[bin],'Prior');
    assert.equal(c.mapNotesByYear[2028].other,'Later');
    assert.equal(c.countMapScheduledDatesForYear(2027),0);
    assert.equal(c.mapTestDates[bin].pvi.join(),'2026-12-31,2028-01-01');
    assert.equal(c.mapTestDates.other,undefined);
    c.mapNotesByYear[2027]={other:'January'};
    c.mapToday=()=>new Date(2027,0,1);
    c.rollMapNotesToCurrentYear();
    assert.equal(c.getMapNoteForYear(bin,2026),'Prior');
    assert.equal(c.getMapDisplayedNote(bin),'');
    assert.equal(c.getMapDisplayedNote('other'),'January');

    for(const bad of ['01/01/0027','2/29/27','02/29/2027','2027-02-29','Apr 31, 2027']) {
        assert.equal(c.parseMapTableSingleDateInput(bad).valid,false);
    }
    assert.equal(c.parseMapTableSingleDateInput('2/29/28').value,'2028-02-29');
    assert.equal(c.parseMapTableSingleDateInput('Feb 29, 2028').value,'2028-02-29');
    assert.equal(c.validateMapScheduledTestDate(bin,'pvi','2027-02-29').valid,false);
    c.isMapFutureYearView=()=>false;
    const start=html.indexOf('const planningColumn =');
    const makeColumn=vm.runInContext('(()=>{'+html.slice(start,html.indexOf('const monthOptions =',start))+'return planningDateListColumn})()',c);
    const schedule=makeColumn('pvi','Scheduled PVI','scheduledPviDates','pvi');
    const row={bin,changedFields:new Set(),values:{scheduledPviDates:[],completionType:''}};
    assert.match(schedule.parse('2027-01-02',row).message,/not ready/);
    assert.equal(schedule.parse('2027-03-03',row).valid,true);
    row.values.scheduledPviDates=['2027-01-02'];
    assert.equal(schedule.parse('2027-01-02;2027-03-03',row).valid,true);

    const dates=makeColumn('completed','Completed PVI Dates','completedTestPviDates','');
    load('parseExcelDate validMapCompletionYear');
    for (const invalid of ['February 29, 2027','02/29/27','01/01/0027','2026-12-30','2027-04-31']) {
        assert.equal(c.parseExcelDate(invalid),null,invalid);
    }
    assert.equal(c.parseExcelDate('Feb 29, 2028'),'2028-02-29');
    assert.equal(c.parseExcelDate('03/07/27'),'2027-03-07');
    assert.equal(c.parseMapTableDateListInput('01/01/0027').valid,false);
    assert.equal(c.validMapCompletionYear({pvi:['2027-03-01','2028-05-01']},'PVI'),false);
    assert.equal(dates.parse('2028-01-02',row).valid,false);
    assert.equal(schedule.parse('2026-12-10',row).valid,false);
    const general=makeColumn('gen','Unspecified','scheduledGeneralDates','');
    assert.equal(general.parse('2026-12-10',row).valid,false);
    assert.equal(general.parse('2028-12-10',row).valid,true);
    c.mapTestDates[bin]={category:['2027-04-01']};
    assert.match(schedule.parse('2027-04-02',row).message,/91 days/);
    assert.match(schedule.parse('2027-03-31',row).message,/91 days/);
    assert.equal(schedule.parse('2027-07-01',row).valid,true);
    assert.equal(c.getMapScheduledReadinessWarning(bin,'category','2027-04-02',['2027-01-01']),null);
    assert.match(c.getMapScheduledReadinessWarning(bin,'category','2027-01-02',['2026-12-30']).message,/91 days/);
    c.mapTestDates[bin]={};
    const scope={id:'scope',field:'completionType',parse:value=>({valid:true,value}),set:(r,v)=>{r.values.completionType=v}};
    const sheets=[{id:'planning',columns:[dates,scope],rows:[row]}];
    const edits=new Map([[1,{sheetId:'planning',columnId:dates.id,rowIndex:0,rawValue:'2027-04-01'}]]);
    modal._mapTableState={results:c.window.lastBulkSearchResults,year:2027,preview:false,sheets,edits};
    Object.assign(c,{cancelMapTableFilterRender:noop,setMapTableStatus:(_,msg)=>{modal.status=msg},
        confirmMapManualDateForDobCompletedTest:(_,type,date)=>type==="PVI" && date==="2027-04-01",confirmMapCompletionRequirements:()=>true,
        buildEditableMapTableSheets:()=>sheets,renderMapTableGrid:noop});
    assert.equal(await c.applyMapTableViewEdits(false),false);
    assert.match(modal.status,/completion scope/);
    assert.equal(edits.size,1);
    edits.set(2,{sheetId:'planning',columnId:'scope',rowIndex:0,rawValue:'Category'});
    assert.equal(await c.applyMapTableViewEdits(false),false);
    assert.equal(row.changedFields.size,0);
    edits.get(2).rawValue='PVI';
    assert.equal(await c.applyMapTableViewEdits(false),true);
    assert.equal(row.values.completedTestPviDates.join(),'2027-04-01');
    const cat=makeColumn('cat','Category','scheduledCategoryDates','category');
    sheets[0].columns.push(schedule,cat);
    row.values.scheduledCategoryDates=[];
    c.getMapCategoryScheduleRules=()=>({categoryCompleteForYear:false});
    const change=(column,rawValue)=>({sheetId:'planning',columnId:column.id,rowIndex:0,rawValue});
    edits.set(1,change(cat,'2027-06-02'));
    edits.set(2,change(dates,'2027-06-01'));
    assert.equal(await c.applyMapTableViewEdits(false),false);
    assert.match(modal.status,/PVI completion/);
    assert.equal(edits.size,2);
    edits.set(1,change(schedule,'2027-04-02'));
    edits.set(2,change(cat,'2027-04-01'));
    assert.equal(await c.applyMapTableViewEdits(false),false);
    assert.match(modal.status,/91 days/);
    assert.equal(edits.size,2);
    c.mapTestDates[bin]={category:['2027-04-01']};
    edits.set(2,change(cat,''));
    assert.equal(await c.applyMapTableViewEdits(false),true);
    const processDate={id:'processDate',field:'inProcessDate',parse:c.parseMapTableSingleDateInput,set:noop};
    const completionDate={id:'date',field:'completionDate',parse:c.parseMapTableSingleDateInput,set:noop};
    sheets[0].columns.push(processDate,completionDate);
    edits.set(1,change(processDate,'2027-04-01'));
    assert.equal(await c.applyMapTableViewEdits(false),false);
    assert.match(modal.status,/Enable In Process/);
    edits.set(1,change(completionDate,'2028-01-01'));
    assert.equal(await c.applyMapTableViewEdits(false),false);
    assert.match(modal.status,/must be in 2027/);
    edits.clear();
    c.applyDobVerifiedCompletionDates=noop;
    c.mapTestDates[bin]={general:['2027-01-01','2028-01-01']};
    c.commitMapTablePlanningRow({bin,changedFields:new Set(['completionType']),values:{
        completionType:'PVI',completionDate:'2027-01-01',completedTestPviDates:['2027-01-01'],
        completedTestCategoryDates:[],completedPviDates:[],completedCategoryDates:[],completedGeneralDates:[]
    }});
    assert.equal(c.mapCompleted[bin].scheduledDates.general.join(),'2027-01-01');
    assert.equal(c.mapTestDates[bin].general.join(),'2028-01-01');
    assert.equal(edits.size,0);
}
refresh().then(checkYearEdits).then(checkMapSafeguards).then(()=>console.log('MAP integrity checks passed')).catch(e=>{console.error(e);process.exitCode=1});
