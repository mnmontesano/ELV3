// Run with node tests/map-rollover.cjs from the repository root.
const html = require('node:fs').readFileSync('index.html','utf8');
const code = html.split('\n');
const fn = name => {
    const start=code.findIndex(s=>s.trim().startsWith('function '+name+'('));
    if(start<0) throw Error(name);
    const indent=code[start].match(/^\s*/)[0];
    const end=code.findIndex((s,i)=>i>start && s.trimEnd()===indent+'}');
    return code.slice(start,end+1).join('\n');
};
const block=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to,html.indexOf(from)));
const src = [ "const ELV3_UPLOAD_LIMITS={mapViewBytes:52428800}, MAP_ADDRESS_ALIAS_MAX=100, escapeMapSuggestionHtml=x=>x;",
    block('// A file owns its history','function showInspectionYears'),
    block("const lanes = ['pvi','category','general'];","function summary()"),
    block('const MAP_VIEW_IMPORT_MAX_VALUES','function restoreMapViewState'),
    ...('normalizeDobCategory normalizeDobDeviceType isDumbwaiterDevice isConveyorDevice isAccessibilityLiftDevice isHydraulicDevice isEscalatorOrMovingWalkDevice isNotApplicableMapDevice isMapBinStoreKey isMapCustomLocationStoreKey isValidMapCompletedStoreKey getAdditionalLocationCompletionKey parseMapTimestamp getMapDeviceReportTestInfo mapDobDeviceIsActiveForCompletion mapDobDeviceCat5DueForSelectedYear normalizeMapCompletedTestType getMapCompletedTestLabel normalizeMapCompletedDatesRecord formatLocalDateInputValue normalizeMapAddressCodes normalizeMapAddressAliases getMapTestBypassKey findMapBinForDevice normalizeMapDateList normalizeMapScheduleType normalizeMapScheduleRecord getMapScheduleDates mapScheduleDateYear parseMapInspectionDate sanitizeMapViewForExport getMapDeviceTestingReadyDate').split(' ').map(fn)
].join('\n');
const test = `
const mapPlanner={normalize};
const getMapDeviceTestBypass=()=>null, getMapCompleted=()=>v.completed, getMapTestDates=()=>({}),getMapBuildingAddressForBin=()=> 'Test';
const key='1234567::1P1';
const d={device_number:'1P1',device_type:'Elevator',cat5_latest_report_filed:'2022-01-01',periodic_latest_inspection:'2026-12-20'};
const v=normalizeImportedMapView({exportedAt:Date.parse('2026-12-31T12:00:00Z'),view:{
    lastBulkSearchResults:{binGroups:{1234567:{devices:[d]},1234568:{devices:[{device_number:'1P2'}]}}},
    completed:{1234567:{completionType:'Full',completedDates:{category:['2026-12-20'],pvi:['2026-04-15']},scheduledDates:{category:['2027-05-01']}},1234569:true,1234570:{completionType:'PVI',completedDates:{pvi:['2026-08-01']}}},
    inProcess:{1234568:{date:'2026-12-22'}},hold:{1234569:{address:'Test',timestamp:1798000000000}},notes:{1234567:'Call ahead'},testDates:{1234567:{pvi:['2026-05-01','2027-01-20','2028-01-20']}},
    pviBypasses:{[key]:{bypassed:true}},cat1Bypasses:{[key]:{bypassed:true,annualYear:2026}}
}});
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
check(partitionInspectionYear(v,2027),'legacy year');
mapInspectionHistory=v.inspectionHistory;
const old=mapInspectionHistory[2026];
check(v.inProcess[1234568] && v.hold[1234569],'retain both operational statuses');
const example=structuredClone(old);
example.completed[1234568]={source:'Manual',completionType:'PVI',completedDates:{pvi:['2026-10-15']}};
mapInspectionHistory[2026]=example;
const pending=()=>inspectionArchiveRows(example,2026).find(r=>r.name.includes('1234568'));
check(pending().missing.length===1 && pending().awaiting.length===1,'review only marked test');
const review=pending().reviews[0];
check(review.suggested==='2026-10-15','suggest manual date');
for(const bad of ['2027-01-02','2026-02-30','']) {
    let rejected=false;
    try {recordInspectionReview(2026,review.key,bad)} catch {rejected=true}
    check(rejected,'invalid date');
}
recordInspectionReview(2026,review.key,review.suggested);
check(!pending().awaiting.length && pending().confirmed.length===1 && pending().missing.length===1 && !pending().progress.PVI.done,'review isolated from DOB and other tests');
const saved=normalizeImportedMapView(JSON.parse(JSON.stringify(sanitizeMapViewForExport(v))));
check(saved.inspectionHistory[2026].manualReviews[review.key].performed===review.suggested && saved.inProcess[1234568].date==='2026-12-22' && saved.hold[1234569].address==='Test','save and reload');
const refreshed=inspectionArchiveRows(example,2026,{1234568:{devices:[{device_number:'1P2',periodic_latest_inspection:'2026-10-15'}]}}).find(r=>r.name.includes('1234568'));
check(!refreshed.confirmed.length && refreshed.progress.PVI.done===1,'later DOB evidence supersedes review');
recordInspectionReview(2026,review.key,null);
check(pending().awaiting.length===1,'undo confirmation');
mapInspectionHistory[2026]=old;
v.lastBulkSearchResults.binGroups[1234567].devices[0].periodic_latest_inspection='2027-01-02';
check(old.lastBulkSearchResults.binGroups[1234567].devices[0].periodic_latest_inspection==='2026-12-20','DOB refresh isolation');
const other=normalizeImportedMapView({view:{inspectionYear:2027,lastBulkSearchResults:{binGroups:{}}}});
check(!partitionInspectionYear(other,2027) && !Object.keys(other.inspectionHistory).length,'file isolation');
check(!mapBypassApplies(old.cat1Bypasses[key],2027) && mapBypassApplies(old.pviBypasses[key],2027),'annual expiration');
check(!mapDobDeviceCat5DueForSelectedYear(d,2026,'1234567'),'CAT 5 prior year');
check(!Object.keys(v.completed).length && Object.keys(old.completed).length===3,'reset');
check(getMapScheduleDates(v.testDates[1234567]).join()==='2027-01-20,2027-05-01,2028-01-20','future schedule');
check(v.notes[1234567]==='Call ahead','carry notes');
v.notes[1234567]='new';
check(old.notes[1234567]==='Call ahead','notes isolated');
check(v.pviBypasses[key] && !v.cat1Bypasses[key] && old.cat1Bypasses[key],'bypass');
check(inspectionArchiveRows(old,2026).find(r=>r.name.includes('1234567')).appointments.join()==='PVI 2026-05-01','archived appointments');
check(inspectionArchiveRows(old,2026).find(r=>r.name.includes('1234568')).missing.length===2,'outstanding');
check(mapDobDeviceCat5DueForSelectedYear(d,2027,'1234567'),'CAT 5');
check(formatLocalDateInputValue(getMapDeviceTestingReadyDate(d))==='2027-03-21','spacing');
const filing=collect('2027-01-02').find(r=>r.d==='2026-12-20');
check(filing && filing.confirmed && filing.due==='2027-01-10' && !filing.filed,'open December filing');
records={1234567:[{d:'2026-12-20',lane:'category',kind:'cat1',device:'1P1',filed:'2027-01-02'}]};
check(collect('2027-01-02').filter(r=>r.d==='2026-12-20' && !r.filed).length===0,'filing closed');
const next=normalizeImportedMapView(JSON.parse(JSON.stringify(sanitizeMapViewForExport(v))));
check(!partitionInspectionYear(next,2027),'once');
check(partitionInspectionYear(next,2028) && Object.keys(next.inspectionHistory).join()==='2026,2027','second rollover');
check(next.inspectionHistory[2026].notes[1234567]==='Call ahead','snapshot survives');
const sameYear = normalizeImportedMapView({view:{inspectionYear:2027,lastBulkSearchResults:{binGroups:{}},completed:{1234567:{completionType:'Full',completedDates:{pvi:['2026-10-10'],category:['2027-01-01']}}}}});
partitionInspectionYear(sameYear,2027);
check(sameYear.completed[1234567].completionType==='Category','mixed-year partial');
check(sameYear.inspectionHistory[2026].completed[1234567],'older manual history');
return 'passed';
`;
console.log(Function('Date','structuredClone',src+'\n'+test)(class extends Date {constructor(...args){super(...(args.length?args:['2027-01-02T12:00:00']))}},structuredClone));
