// Run with node tests/map-rollover.cjs from the repository root.
const html = require('node:fs').readFileSync('index.html','utf8');
// The embedded map must neither import live bypasses nor write through to the browser.
const startBoot=html.indexOf('const historicalMapYear = Number(');
const bootstrap=html.slice(startBoot,html.indexOf('</script>',startBoot));
const shared=new Map([['theme','dark'],['bypass','live']]);
const storage={getItem:k=>shared.get(k),setItem:(k,v)=>shared.set(k,v)};
const frame={frameElement:{dataset:{inspectionArchive:'2026'}},localStorage:storage,sessionStorage:storage};
Function('window','document',bootstrap)(frame,{documentElement:{classList:{add(){}}}});
if(frame.localStorage.getItem('theme')!=='dark' || frame.localStorage.getItem('bypass')) throw Error('live state leaked into archive');
frame.localStorage.setItem('bypass','temporary');
if(shared.get('bypass')!=='live') throw Error('archive changed browser data');
const code = html.split('\n');
const fn = name => {
    const start=code.findIndex(s=>s.trim().startsWith('function '+name+'('));
    if(start<0) throw Error(name);
    const indent=code[start].match(/^\s*/)[0];
    const end=code.findIndex((s,i)=>i>start && s.trimEnd()===indent+'}');
    return code.slice(start,end+1).join('\n');
};
const block=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to,html.indexOf(from)));
const src = [ "let historicalMapYear=0; const ELV3_UPLOAD_LIMITS={mapViewBytes:52428800}, MAP_ADDRESS_ALIAS_MAX=100, escapeMapSuggestionHtml=x=>x;",
    block('// A file owns its history','function showInspectionYears'),
    block("const lanes = ['pvi','category','general'];","function summary()"),
    block('const MAP_VIEW_IMPORT_MAX_VALUES','function restoreMapViewState'),
    fn('calendarEvents'),fn('build'),fn('getMapTypedScheduleRows'),
    ...('normalizeDobCategory normalizeDobDeviceType isDumbwaiterDevice isConveyorDevice isAccessibilityLiftDevice isHydraulicDevice isEscalatorOrMovingWalkDevice isNotApplicableMapDevice isMapBinStoreKey isMapCustomLocationStoreKey isValidMapCompletedStoreKey getAdditionalLocationCompletionKey parseMapTimestamp getMapDeviceReportTestInfo mapDobDeviceIsActiveForCompletion mapDobDeviceCat5DueForSelectedYear normalizeMapCompletedTestType getMapCompletedTestLabel normalizeMapCompletedDatesRecord formatLocalDateInputValue normalizeMapAddressCodes normalizeMapAddressAliases getMapTestBypassKey findMapBinForDevice normalizeMapDateList normalizeMapScheduleType normalizeMapScheduleRecord getMapScheduleDates mapScheduleDateYear parseMapInspectionDate sanitizeMapViewForExport getMapDeviceTestingReadyDate').split(' ').map(fn)
].join('\n');
const test = `
const mapPlanner={normalize};

let activeView, mapTestDates={}, showDue=true;
const getMapDeviceTestBypass=()=>null, getMapCompleted=()=>activeView.completed, getMapTestDates=()=>mapTestDates,getMapBuildingAddressForBin=bin=>activeView.lastBulkSearchResults?.binGroups?.[bin]?.address || '';
const key='1234567::1P1';
const d={device_number:'1P1',device_type:'Elevator',cat5_latest_report_filed:'2022-01-01',periodic_latest_inspection:'2026-12-20'};
const v=normalizeImportedMapView({exportedAt:Date.parse('2026-12-31T12:00:00Z'),view:{
    lastBulkSearchResults:{binGroups:{1234567:{devices:[d]},1234568:{devices:[{device_number:'1P2'}]}}},
    completed:{1234567:{completionType:'Full',completedDates:{category:['2026-12-20'],pvi:['2026-04-15']},scheduledDates:{category:['2027-05-01']}},1234569:true,1234570:{completionType:'PVI',completedDates:{pvi:['2026-08-01']}}},
    inProcess:{1234568:{date:'2026-12-22'}},hold:{1234569:{address:'Test',timestamp:1798000000000}},notes:{1234567:'Call ahead'},testDates:{1234567:{pvi:['2026-05-01','2027-01-20','2028-01-20']}},
    pviBypasses:{[key]:{bypassed:true}},cat1Bypasses:{[key]:{bypassed:true,annualYear:2026}}
}});
activeView=v;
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
const before=JSON.stringify(next);
check(!hasInspectionMap(sameYear.inspectionHistory[2026]),'partial legacy records have no map');
historicalMapYear=2026;
check(formatLocalDateInputValue(mapToday())==='2026-12-31','historical clock');
const original=next.inspectionHistory[2026];
const preview=normalizeImportedMapView({view:inspectionMapCopy(original,2026)});
check(!partitionInspectionYear(preview,mapToday().getFullYear()),'archive cannot roll over');
check(getMapScheduleDates(preview.testDates[1234567]).join()==='2026-05-01','year-only historical schedule');
check(!getMapScheduleDates(preview.completed[1234567].scheduledDates).length,'future embedded appointments excluded');
check(preview.completed[1234567].completionType==='Full' && preview.inProcess[1234568] && preview.hold[1234569],'archived marker status');
check(preview.cat1Bypasses[key].annualYear===2026 && preview.notes[1234567]==='Call ahead','archived bypass and notes');
check(preview.lastBulkSearchResults.binGroups[1234567].devices[0].periodic_latest_inspection==='2026-12-20','original DOB data');
preview.notes[1234567]='temporary';
delete preview.completed[1234567];
preview.lastBulkSearchResults.binGroups[1234567].devices.length=0;
historicalMapYear=2027;
const second=inspectionMapCopy(next.inspectionHistory[2027],2027);
check(getMapScheduleDates(second.testDates[1234567]).join()==='2027-01-20,2027-05-01','switch archive years');
check(!second.completed[1234567] && second.notes[1234567]==='new','independent year status');
historicalMapYear=0;
check(mapToday().getFullYear()===2027 && JSON.stringify(next)===before,'active map and archived records unchanged');

// Exact regression: a Dec 30 actual PVI must still be visible on Jan 1,
// with its deadline on Jan 13 and five-day notification on Jan 8.
const december=normalizeImportedMapView({view:{
    inspectionYear:2026,lastBulkSearchResults:{binGroups:{1234567:{address:'Test',devices:[]}}},
    completed:{1234567:{source:'Manual',completionType:'PVI',completedDates:{pvi:['2026-12-30']},filingActualDates:{pvi:['2026-12-30']}}},
    testDates:{1234567:{pvi:['2026-12-15','2027-02-03']}}
}});
check(partitionInspectionYear(december,2027),'December rollover');
activeView=december; mapTestDates=december.testDates; mapInspectionHistory=december.inspectionHistory; mapInspectionYear=2027;
records={};
let actualRows=collect('2027-01-01');
let decemberPvi=actualRows.find(r=>r.d==='2026-12-30');
check(!december.completed[1234567] && decemberPvi?.confirmed && decemberPvi.due==='2027-01-13','Dec 30 pending PVI preserved while annual completion resets');
check(actualRows.filter(r=>r.d==='2027-02-03').length===1 && !actualRows.some(r=>r.d==='2026-12-15'),'next year appointment survives without past appointment');
check(calendarEvents(actualRows).some(r=>r.filingEvent && r.eventDate==='2027-01-13') && !calendarEvents(actualRows).some(r=>!r.filingEvent && r.eventDate==='2026-12-30'),'January filing deadline shown without old test appointment');
const lead={value:'5'}, getMapImmediateAttentionItems=()=>[];
mapPlanner.notificationData=()=>({date:'2027-01-08',rows:collect('2027-01-08'),fmt,labels});
check(build().some(r=>r.group==='Filings' && r.title.includes('5 days left') && r.sort==='2027-01-13'),'January 8 five day filing reminder');
records={1234567:[{lane:'pvi',d:'2026-12-30',kind:'pvi',device:'1P1',filed:'2027-01-07'},{lane:'pvi',d:'2026-12-30',kind:'pvi',device:'1P2',filed:''}]};
check(collect('2027-01-08').filter(r=>r.d==='2026-12-30').length===2 && build().filter(r=>r.group==='Filings' && r.sort==='2027-01-13').length===1,'partial device filing remains open, filed device does not remind');
december.filingRecords=records;
Date.testNow='2027-01-08T12:00:00';
const reopened=normalizeImportedMapView(JSON.parse(JSON.stringify(sanitizeMapViewForExport(december))));
check(!partitionInspectionYear(reopened,2027),'reopened MAP does not rotate twice');
activeView=reopened; mapTestDates=reopened.testDates; mapInspectionHistory=reopened.inspectionHistory; records=reopened.filingRecords;
check(collect('2027-01-08').filter(r=>r.d==='2026-12-30').length===2 && build().filter(r=>r.group==='Filings' && r.sort==='2027-01-13').length===1,'filed and partial-open evidence survive save and reload');
// A same-year file may include a dated prior-year manual completion not present
// in an already saved full archive (e.g. an imported/late-entered result).
reopened.completed[1234567]={address:'Test',source:'Manual',completionType:'PVI',completedDates:{pvi:['2026-12-31']}};
reopened.completed[1234568]={address:'Historical building',source:'DOB',completionType:'PVI',completedDates:{pvi:['2026-12-31']}};
reopened.completed[1234569]={address:'Other building',source:'Manual',completionType:'Category',completedDates:{category:['2026-12-29']},filingActualDates:{category:['2026-12-29']}};
const immutableArchive=JSON.stringify(reopened.inspectionHistory[2026].completed);
partitionInspectionYear(reopened,2027);
check(!reopened.completed[1234567] && JSON.stringify(reopened.inspectionHistory[2026].completed)===immutableArchive,'keep original historical map intact');
check(collect('2027-01-08').some(r=>r.d==='2026-12-31' && r.confirmed && r.due==='2027-01-14'),'late prior-year completion is not lost when archive already exists');
check(collect('2027-01-08').some(r=>r.bin==='1234568' && !r.confirmed && r.state==='review' && r.address==='Historical building'),'DOB date remains unconfirmed, archived address retained');
check(collect('2027-01-08').some(r=>r.bin==='1234569' && r.confirmed && r.due==='2027-01-19'),'category deadline retained');
const resaved=normalizeImportedMapView(JSON.parse(JSON.stringify(sanitizeMapViewForExport(reopened))));
check(!partitionInspectionYear(resaved,2027),'repeat load stays in the same year');
activeView=resaved; mapTestDates=resaved.testDates; mapInspectionHistory=resaved.inspectionHistory; records=resaved.filingRecords;
check(collect('2027-01-08').filter(r=>r.bin==='1234567' && r.d==='2026-12-31').length===1,'supplemental filing preserved exactly once on reload');
check(JSON.stringify(resaved.inspectionHistory[2026].completed)===immutableArchive,'supplemental save does not change original historical completions');
check(build().some(r=>r.bin==='1234567' && r.sort==='2027-01-13'),'original filing still reminds');
check(build().every(r=>r.bin!=='1234567' || r.sort!=='2027-01-14'),'six days remaining does not trigger early reminder');
mapPlanner.notificationData=()=>({date:'2027-01-09',rows:collect('2027-01-09'),fmt,labels});
check(build().some(r=>r.bin==='1234567' && r.sort==='2027-01-14' && r.title.includes('5 days left')),'late-added filing triggers five-day reminder');
check(partitionInspectionYear(resaved,2028),'subsequent annual rollover');
mapInspectionHistory=resaved.inspectionHistory;
check(collect('2028-01-01').filter(r=>r.bin==='1234567' && r.d==='2026-12-31').length===1,'unfiled evidence survives later rollover');
return 'passed';
`;
console.log(Function('Date','structuredClone',src+'\n'+test)(class extends Date {static testNow='2027-01-02T12:00:00';constructor(...args){super(...(args.length?args:[new.target.testNow]))}static now(){return Date.parse(this.testNow)}},structuredClone));
