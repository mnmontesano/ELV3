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
    fn('mapYearFileText'), fn('mergePreviousMapNote'),
    block('// A file owns its history','function showInspectionYears'),
    block("const lanes = ['pvi','category','general'];","function summary()"),
    block('const MAP_VIEW_IMPORT_MAX_VALUES','function restoreMapViewState'),
    ...('isRemovedFromMapJob normalizeDobCategory normalizeDobDeviceType isDumbwaiterDevice isConveyorDevice isAccessibilityLiftDevice isHydraulicDevice isEscalatorOrMovingWalkDevice isNotApplicableMapDevice isMapBinStoreKey isMapCustomLocationStoreKey isValidMapCompletedStoreKey getAdditionalLocationCompletionKey parseMapTimestamp getMapDeviceReportTestInfo mapDobDeviceIsActiveForCompletion mapDobDeviceCat5DueForSelectedYear normalizeMapCompletedTestType getMapCompletedTestLabel normalizeMapCompletedDatesRecord formatLocalDateInputValue normalizeMapAddressCodes normalizeMapAddressAliases getMapTestBypassKey findMapBinForDevice normalizeMapDateList normalizeMapScheduleType normalizeMapScheduleRecord getMapScheduleDates mapScheduleDateYear parseMapInspectionDate sanitizeMapViewForExport getMapDeviceTestingReadyDate').split(' ').map(fn)
].join('\n');
const test = `
const notices=[],alert=msg=>notices.push(msg);
const mapPlanner={normalize,data:()=>records};

const getMapGroupForBin=bin=>v.lastBulkSearchResults.binGroups[bin], getMapDeviceTestBypass=()=>null, getMapCompleted=()=>v.completed, getMapTestDates=()=>({}),getMapBuildingAddressForBin=()=> 'Test';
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
check(v.notes[1234567]==='[From 2026]'+String.fromCharCode(10)+'Call ahead' && v.notesByYear[2026][1234567]==='Call ahead','copy notes with source year');
const migrated=structuredClone(v);
delete migrated.notesCarriedYear;
migrated.notes[1234567]='Gate code changed';
migrated.notesByYear[2026][9999999]='Deleted building';
partitionInspectionYear(migrated,2027);
check(migrated.notes[1234567]===['Gate code changed','','[From 2026]','Call ahead'].join(String.fromCharCode(10)) &&
    !migrated.notes[9999999],'existing new year note and active buildings only');
delete migrated.notes[1234567];
const reopenedNotes=normalizeImportedMapView(JSON.parse(mapYearFileText(sanitizeMapViewForExport(migrated))));
partitionInspectionYear(reopenedNotes,2027);
check(!reopenedNotes.notes[1234567] && reopenedNotes.inspectionHistory[2026].notes[1234567]==='Call ahead','note deletion persists');
v.notes[1234567]='new';
check(old.notes[1234567]==='Call ahead','notes isolated');
check(v.pviBypasses[key] && !v.cat1Bypasses[key] && old.cat1Bypasses[key],'bypass');
check(inspectionArchiveRows(old,2026).find(r=>r.name.includes('1234567')).appointments.join()==='PVI 2026-05-01','archived appointments');
check(inspectionArchiveRows(old,2026).find(r=>r.name.includes('1234568')).missing.length===2,'outstanding');
check(mapDobDeviceCat5DueForSelectedYear(d,2027,'1234567'),'CAT 5');
check(formatLocalDateInputValue(getMapDeviceTestingReadyDate(d))==='2027-03-21','spacing');
const findAdditionalLocationByCompletionKey=()=>null;
const former=v.lastBulkSearchResults.binGroups[1234567];
delete v.lastBulkSearchResults.binGroups[1234567];
check(!collect('2027-01-02').some(r=>r.bin==='1234567'),'removed building must stay out of current reminders');
check(old.completed[1234567],'removal preserves historical evidence');
v.lastBulkSearchResults.binGroups[1234567]=former;
// One DOB report must resolve only one cycle, including after saving and reopening.
const archivedBypass=old.cat1Bypasses[key];
delete old.cat1Bypasses[key];
const liveDevice=former.devices[0];
const archiveCount=()=>inspectionArchiveRows(old,2026,{1234567:former}).find(r=>r.name.includes('1234567')).progress['CAT 1'].done;
for (const stamp of ['2027-01-02','2027-01-10','2027-01-11']) {
    liveDevice.cat1_latest_report_filed=stamp;
    const prior=stamp<='2027-01-10';
    const rows=collect(stamp).filter(r=>r.d==='2026-12-20');
    check(rows.length===1 && (rows[0].filed===stamp)===prior,'tracker filing window '+stamp);
    check(getMapDeviceReportTestInfo(liveDevice,2027,'1234567').hasCat1===!prior,'one CAT 1 cycle '+stamp);
    check(archiveCount()===Number(prior),'archive and tracker agree '+stamp);
}
liveDevice.cat1_latest_report_filed='2027-01-02';
records={1234567:[{d:'2027-01-01',lane:'category',kind:'cat1',device:'1P1',filed:''}]};
check(!collect('2027-01-02').find(r=>r.d==='2027-01-01').dob,'January reminder must stay open');
records={};
{
    const incoming={cat1_latest_report_filed:'2027-01-02',cat5_latest_report_filed:'2026-12-30',periodic_latest_inspection:'2026-12-31'};
    check(!preserveMapDobEvidence('1234568',liveDevice,incoming).length,'no match in different building');
    const updates=preserveMapDobEvidence('1234567',liveDevice,incoming);
    check(updates.length===3 && updates.every(row=>row.archiveYear===2026),'report all archived updates');
    check(!preserveMapDobEvidence('1234567',liveDevice,incoming).length,'repeat refresh is quiet');
    const saved=normalizeImportedMapView(JSON.parse(mapYearFileText(sanitizeMapViewForExport(v))));
    const copy=inspectionMapCopy(saved.inspectionHistory[2026],2026);
    const archivedDevice=copy.lastBulkSearchResults.binGroups[1234567].devices[0];
    check(Object.keys(incoming).every(field=>archivedDevice[field]===incoming[field]),'archived MAP dates survive save');
    check(old.lastBulkSearchResults.binGroups[1234567].devices[0].periodic_latest_inspection==='2026-12-20','original snapshot intact');
    historicalMapYear=2026;
    for (const [key,value] of Object.entries(copy.archiveJanuaryDates)) historicalDobDates.set(key,value);
    const facts=getMapDeviceReportTestInfo(archivedDevice,2026,'1234567',copy);
    check(facts.hasCat1 && facts.hasCat5 && facts.hasPVI,'archived device shows credit including January');
    historicalMapYear=0;
    historicalDobDates.clear();
    delete old.dobCredits;
}
// A second filing must not take over an already confirmed December cycle.
{
    const bin='1234567', num='1P1', device={device_number:num};
    const original=old.lastBulkSearchResults.binGroups[bin].devices[0];
    const stamp=cat1_latest_report_filed=>({cat1_latest_report_filed});
    const refresh=fresh=>{
        const changes=preserveMapDobEvidence(bin,device,fresh);
        Object.assign(device,fresh);
        return changes;
    };
    const filing=()=>collect('2027-01-06').find(r=>r.d==='2026-12-20').filed;
    const archived=()=>inspectionMapCopy(mapInspectionHistory[2026],2026).lastBulkSearchResults.binGroups[bin].devices[0];
    refresh(stamp('2026-12-27'));
    check(!refresh(stamp('2027-01-02')).length && getMapDeviceReportTestInfo(device,2027,bin).hasCat1,'new January filing belongs to active year');
    check(archived().cat1_latest_report_filed==='2026-12-27' && filing()==='2026-12-27','December remains confirmed');
    delete old.dobCredits;
    original.cat1_latest_report_filed='2026-12-21';
    refresh(stamp('2026-12-28'));
    check(filing()==='2026-12-28' && archived().cat1_latest_report_filed===filing(),'tracker and MAP prefer corrected date');
    refresh({periodic_latest_inspection:'2026-12-31'});
    const corrected={...stamp('2026-12-20'),periodic_latest_inspection:'2026-12-17'};
    const changes=refresh(corrected);
    check(changes.length===2 && changes.every(row=>row.archiveYear===2026),'backdated corrections reported');
    check(!refresh(corrected).length,'repeat correction is quiet');
    const priorHistory=mapInspectionHistory;
    mapInspectionHistory=normalizeImportedMapView(JSON.parse(mapYearFileText(sanitizeMapViewForExport(v)))).inspectionHistory;
    check(archived().periodic_latest_inspection==='2026-12-17' && filing()==='2026-12-20' &&
        archived().cat1_latest_report_filed===filing(),'earlier corrections survive reload');
    mapInspectionHistory=priorHistory;
    check(original.periodic_latest_inspection==='2026-12-20' && original.cat1_latest_report_filed==='2026-12-21','frozen values untouched');
    delete original.cat1_latest_report_filed;
    delete old.dobCredits;
    refresh({cat5_latest_report_filed:'2026-12-29'});
    const report=inspectionArchiveRows(old,2026).find(r=>r.name.includes(bin));
    check(report.progress['CAT 5']?.done===1 && report.progress['CAT 5'].total===1,'new CAT 5 counts in archive totals');
    delete old.dobCredits;
}
const reread=normalizeImportedMapView(JSON.parse(JSON.stringify(sanitizeMapViewForExport(v))));
check(mapCategoryCreditYear(parseMapInspectionDate('2027-01-02'),'cat1','1234567','1P1',reread.inspectionHistory)===2026,'credit after save');
preserveMapDobEvidence('1234567',liveDevice,{cat1_latest_report_filed:'2027-06-10'});
liveDevice.cat1_latest_report_filed='2027-06-10';
check(archiveCount()===1 && collect('2027-06-11').find(r=>r.d==='2026-12-20').filed==='2027-01-02','January evidence survives a newer DOB report');
check(getMapDeviceReportTestInfo(liveDevice,2027,'1234567').hasCat1,'new report counts for active year');
delete old.dobCredits;
liveDevice.cat1_latest_report_filed='2027-01-02';
// Manual reports entered after December take precedence, even after the deadline.
const decReport={d:'2026-12-20',lane:'category',kind:'cat1',device:'1P1',filed:'2027-01-11'};
records={1234567:[decReport]};
liveDevice.cat1_latest_report_filed=decReport.filed;
check(!getMapDeviceReportTestInfo(liveDevice,2027,'1234567').hasCat1 && archiveCount()===1,'late filing assigned once');
liveDevice.cat1_latest_report_filed='2027-01-12';
check(getMapDeviceReportTestInfo(liveDevice,2027,'1234567').hasCat1,'different filing remains current');
const archivedRoster=old.lastBulkSearchResults.binGroups[1234567].devices;
archivedRoster.push({device_number:'1P3'});
records={1234567:[{...decReport,device:'1P3',filed:''}]};
liveDevice.cat1_latest_report_filed='2027-01-02';
check(getMapDeviceReportTestInfo(liveDevice,2027,'1234567').hasCat1 && archiveCount()===0,'different device cannot claim filing');
check(collect('2027-01-12').some(r=>r.device==='1P3' && r.state==='late'),'other device stays overdue');
old.filingRecords=records;
records={};archivedRoster.pop();
check(!getMapDeviceReportTestInfo(liveDevice,2027,'1234567').hasCat1,'reset removes stale archived device restriction');
delete old.filingRecords;

// A December stamp first seen after rollover must survive a later replacement.
liveDevice.cat1_latest_report_filed='2026-12-30';
preserveMapDobEvidence('1234567',liveDevice,{cat1_latest_report_filed:'2027-06-10'});
liveDevice.cat1_latest_report_filed='2027-06-10';
preserveMapDobEvidence('1234567',{device_number:'1P1',periodic_latest_inspection:'2026-12-29',
    cat5_latest_report_filed:'2026-12-31'},{periodic_latest_inspection:'2027-06-01',cat5_latest_report_filed:'2031-12-25'});
const retained=normalizeImportedMapView(JSON.parse(mapYearFileText(sanitizeMapViewForExport(v))));
check(savedMapDobEvidence(retained.inspectionHistory[2026],'1234567','1P1','pvi')==='2026-12-29','PVI retained');
check(savedMapDobEvidence(retained.inspectionHistory[2026],'1234567','1P1','cat5')==='2026-12-31','CAT 5 retained');
const previousHistory=mapInspectionHistory;
mapInspectionHistory=retained.inspectionHistory;
check(savedMapDobEvidence(mapInspectionHistory[2026],'1234567','1P1','cat1')==='2026-12-30','December CAT 1 survives refresh and reopen');
check(collect('2027-06-11').find(r=>r.d==='2026-12-20').filed==='2026-12-31','combined category uses last filing including CAT 5');
check(inspectionArchiveRows(mapInspectionHistory[2026],2026,{1234567:former}).find(r=>r.name.includes('1234567')).progress['CAT 1'].done===1,'archive keeps December filing');
mapInspectionHistory=previousHistory;
delete old.dobCredits;
liveDevice.cat1_latest_report_filed='2027-01-02';

// Reload legacy mistakes twice. Never overwrite the archive or promote future results.
const legacyDates = structuredClone(v);
legacyDates.dobScheduleHistory={1234567:{category:["2027-03-03"]}};
legacyDates.testDates[1234567].pvi.push('2026-10-01');
legacyDates.completed[1234568]={completionType:'PVI',completedDates:{pvi:['2028-01-02']}};
let imported = legacyDates;
for(let pass=0; pass<2; pass++) {
    imported=normalizeImportedMapView(JSON.parse(mapYearFileText(sanitizeMapViewForExport(imported))));
    partitionInspectionYear(imported,2027);
    const prior=imported.inspectionHistory[2026];
    check(inspectionArchiveRows(imported,2027).find(r=>r.name.includes("1234567")).appointments.includes("CATEGORY 2027-03-03"),"DOB appointment survives reload");
    check(prior.testDates[1234567].pvi.includes('2026-05-01') &&
        prior.testDates[1234567].pvi.filter(d=>d==='2026-10-01').length===1,'recover older date once');
    check(!imported.completed[1234568] && imported.recoveredCompletions.length===1 &&
        imported.recoveredCompletions[0].entry.completedDates.pvi[0]==='2028-01-02','recover future completion separately');
    check(imported.testDates[1234567].pvi.includes('2028-01-20'),'future appointment retained');
}

// Round-trip active, future, and frozen notes. Reject unrelated unreadable fields before saving.
const noteTest=sanitizeMapViewForExport(structuredClone(v));
const noteText=String.fromCharCode(39,34,38,60,62,92,96,10)+'x'.repeat(20001);
noteTest.view.notes[1234567]=noteText;
noteTest.view.notesByYear[2028]={1234567:noteText};
noteTest.view.inspectionHistory[2026].notes[1234567]=noteText;
const checked=normalizeImportedMapView(JSON.parse(mapYearFileText(noteTest)));
check(checked.notes[1234567]===noteText && checked.notesByYear[2028][1234567]===noteText &&
    checked.inspectionHistory[2026].notes[1234567]===noteText,'long notes and punctuation survive');
noteTest.view.lastBulkSearchResults.binGroups[1234567].address=noteText;
check(mapYearFileText(noteTest)===null && notices.at(-1).includes('unchanged'),'block unreadable save');
const originalGroup=old.lastBulkSearchResults.binGroups[1234567];
delete old.lastBulkSearchResults.binGroups[1234567];
const additional={bin:'1234567',devices:[...originalGroup.devices,{device_number:'1P9'}]};
old.additionalLocations.push(additional);
check(!collect('2027-01-02').find(r=>r.d==='2026-12-20').dob,'missing archived device blocks building');
additional.devices.pop();
check(collect('2027-01-02').find(r=>r.d==='2026-12-20').dob && archiveCount()===1,'additional location filing');
old.additionalLocations.pop();
old.lastBulkSearchResults.binGroups[1234567]=originalGroup;
const archivedDevice=originalGroup.devices[0];
archivedDevice.cat5_latest_report_filed='2021-08-01';
liveDevice.cat5_latest_report_filed='2027-01-02';
const credited=getMapDeviceReportTestInfo(liveDevice,2027,'1234567');
check(!credited.hasCat5 && credited.nextCat5DueYear===2031,'CAT 5 five-year cycle follows inspection');
check(inspectionArchiveRows(old,2026,{1234567:former}).find(r=>r.name.includes('1234567')).progress['CAT 5'].done===1,'CAT 5 in archive');
liveDevice.cat5_latest_report_filed=archivedDevice.cat5_latest_report_filed='2022-01-01';
delete liveDevice.cat1_latest_report_filed;
old.cat1Bypasses[key]=archivedBypass;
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
return 'passed';
`;
console.log(Function('Date','structuredClone',src+'\n'+test)(class extends Date {constructor(...args){super(...(args.length?args:['2027-01-02T12:00:00']))}},structuredClone));

// Advance one saved file repeatedly, including leap years, with a DOB update
// in each new cycle. Use the application's real save and import validators.
Function('Date','structuredClone',src+'\n'+String.raw`
const alert = message => {throw Error(message)};
const check=(ok,msg)=>{if(!ok)throw Error(msg+' in '+Date.year)};
const mapPlanner={normalize,data:()=>({})}, getMapDeviceTestBypass=()=>null;
const bin='1234567', id='1P1';
const base=()=>normalizeImportedMapView({view:{
    inspectionYear:2027, notesYear:2027, notes:{[bin]:'Gate key',1234568:'Retired'},
    notesByYear:{2028:{[bin]:'New contact'}},
    lastBulkSearchResults:{binGroups:{[bin]:{devices:[{device_number:id}]},
        1234568:{devices:[{device_number:'2P2',device_status:'DELETED'}]}}}
}});
const reopen=view=>normalizeImportedMapView(JSON.parse(mapYearFileText(sanitizeMapViewForExport(view))));
let file=base(), mapNotesByYear;
for (let year=2028;year<=2036;year++) {
    Date.year=year;
    const prior=year-1;
    file.completed[bin]={completionType:'Full',completedDates:{category:[prior+'-12-22'],pvi:[prior+'-06-01']}};
    file.testDates[bin]={pvi:[year+'-03-01']};
    const original=file.notes[bin];
    file=reopen(file);
    check(partitionInspectionYear(file,year),'rollover');
    mapInspectionHistory=file.inspectionHistory;
    const archived=mapInspectionHistory[prior];
    check(archived.notes[bin]===original && !file.notes[1234568],'preserve old notes and skip retired jobs');
    check(!file.completed[bin] && file.testDates[bin].pvi[0]===year+'-03-01','reset progress and retain schedule');
    check(file.notes[bin].split('Gate key').length===2 && file.notes[bin].includes('[From 2027]\nGate key'),'original label once');
    mapNotesByYear=file.notesByYear;
    check(mergePreviousMapNote(bin,prior,original,file.notes[bin])===file.notes[bin],'manual copy must not duplicate notes');
    if(year>2028) check(file.notes[bin].includes('[From '+prior+']\nAdded '+prior),'date appended notes');
    const device=file.lastBulkSearchResults.binGroups[bin].devices[0];
    const dob={cat1_latest_report_filed:year+'-01-05',periodic_latest_inspection:prior+'-06-01'};
    const rows=preserveMapDobEvidence(bin,device,dob);
    check(rows.length===2 && rows.every(r=>r.archiveYear===prior),'prior cycle report');
    Object.assign(device,dob);
    check(!getMapDeviceReportTestInfo(device,year,bin).hasCat1,'January belongs to previous December');
    file=reopen(file);
    check(!partitionInspectionYear(file,year),'idempotent reload');
    mapInspectionHistory=file.inspectionHistory;
    for (let y=2027;y<year;y++) {
        const copy=inspectionMapCopy(mapInspectionHistory[y],y);
        const saved=copy.lastBulkSearchResults.binGroups[bin].devices[0];
        check(saved.periodic_latest_inspection===y+'-06-01' && saved.cat1_latest_report_filed===(y+1)+'-01-05','old archive '+y);
    }
    file.notes[bin]+='\nAdded '+year;
}
const edit=base();
edit.notes[bin]='Keep this line\nGate A';
edit.notesByYear={};
partitionInspectionYear(edit,2028);
edit.notes[bin]='[From 2027]\nKeep this line\nGate AB\nCall security first';
const edited=reopen(edit);
partitionInspectionYear(edited,2029);
check(edited.notes[bin]==='[From 2027]\nKeep this line\n\n[From 2028]\nGate AB\nCall security first','edited lines belong to editing year');
const again=reopen(edited);
partitionInspectionYear(again,2030);
check(again.notes[bin]===edited.notes[bin],'edited labels stay stable after another rollover');
check(again.inspectionHistory[2027].notes[bin]==='Keep this line\nGate A','original note preserved');
const skipped=base();
partitionInspectionYear(skipped,2030);
check(skipped.notes[bin]==='[From 2028]\nNew contact\n\n[From 2027]\nGate key','skipped years preserve note dates');
check(!skipped.inspectionHistory[2028] && !skipped.inspectionHistory[2029],'no invented snapshots');
`)(class Clock extends Date {
    static year=2027;
    constructor(...args){super(...(args.length?args:[Clock.year,0,6,12]))}
},structuredClone);
console.log('Recurring annual rollover passed');

// Simulate the same toolbar before and after midnight, including the mobile menu.
const shortcutSource=['mapYearShortcut','openMapYearShortcut','updateMapFutureYearControls',
    'getMapInspectionCalendarYear','hasInspectionMap'].map(fn).join('\n');
if (!html.includes('id="mapFutureYearButton" class="map-header-action" onclick="openMapYearShortcut()"'))
    throw Error('Toolbar is not wired to the year shortcut');
Function(shortcutSource+'\n'+`
let now=new Date(2026,11,31,23,59), action='', future=false;
const historicalMapYear=0, mapToday=()=>now, checkInspectionYear=()=>{};
const button={setAttribute(){},removeAttribute(){}}, label={}, previewButton={setAttribute(){}};
const document={getElementById:id=>({mapFutureYearButton:button,mapFutureYearButtonLabel:label,mapPreviewNextYear:previewButton})[id]};
const isMapFutureYearView=()=>future,getMapDisplayedCalendarYear=()=>now.getFullYear()+Number(future);
const mapInspectionHistory={2025:{lastBulkSearchResults:{binGroups:{1234567:{devices:[]}}}}};
mapInspectionHistory[2026]=mapInspectionHistory[2025];
const toggleMapFutureYearView=()=>{future=!future;action='preview'};
const openInspectionMap=year=>action='map'+year,showInspectionYears=(mode,year)=>action=mode+year;
const alert=()=>action='missing';
const check=(ok,label)=>{if(!ok)throw Error(label)};
updateMapFutureYearControls();
openMapYearShortcut();
check(label.textContent==='2025 MAP' && action==='map2025' && !previewButton.hidden && previewButton.textContent.includes('2027'),'December archive and preview');
now=new Date(2027,0,1);future=false;
updateMapFutureYearControls();
openMapYearShortcut();
check(label.textContent==='2026 MAP' && action==='map2026' && !future,'January direct archive');
check(!previewButton.hidden && previewButton.textContent.includes('2028'),'future planning still available');
now=new Date(2028,0,1);
updateMapFutureYearControls();
openMapYearShortcut();
check(label.textContent==='2027 MAP' && action==='missing','missing archive does not display live data');
mapInspectionHistory[2027]={datesOnly:true};
openMapYearShortcut();
check(action==='history2027','partial archive report');
for (const year of [2029,2030,2032,2040]) {
    now=new Date(year,0,1);
    mapInspectionHistory[year-1]=mapInspectionHistory[2026];
    updateMapFutureYearControls();
    openMapYearShortcut();
    check(label.textContent===(year-1)+' MAP' && action==='map'+(year-1) &&
        previewButton.textContent.includes(String(year+1)),'year controls '+year);
}
`)();
console.log('Year toolbar checks passed');

// Exercise the real midnight callback, including a delayed duplicate focus event.
Function('Date','structuredClone',src+'\n'+fn('checkInspectionYear')+'\n'+fn('scheduleInspectionMidnight')+'\n'+`
let calls=0,wake,delay;
const window={lastBulkSearchResults:{binGroups:{1234567:{devices:[{device_number:'1P1'}]}}}};
const setTimeout=(fn,ms)=>{wake=fn;delay=ms};
const buildMapViewExportPayload=()=>({view:{inspectionYear:mapInspectionYear,inspectionHistory:mapInspectionHistory,
 lastBulkSearchResults:window.lastBulkSearchResults,additionalLocations:[],completed:{1234567:{completionType:'Full',completedDates:{pvi:['2026-12-01']}}},
 testDates:{1234567:{category:['2027-06-01']}},notes:{1234567:'old'},notesByYear:{2027:{1234567:'new'}}}});
let active;
function restoreMapViewState(view){
 calls++;partitionInspectionYear(view,mapToday().getFullYear());active=view;
 mapInspectionYear=view.inspectionYear;mapInspectionHistory=view.inspectionHistory;
}
scheduleInspectionMidnight();
if(delay!==1000)throw Error('incorrect wake time '+delay);
Date.january=true;
wake();checkInspectionYear();
if(calls!==1 || active.inspectionYear!==2027 || active.completed[1234567] || active.notes[1234567]!==['new','','[From 2026]','old'].join(String.fromCharCode(10)) ||
 active.testDates[1234567].category[0]!=='2027-06-01' || !hasInspectionMap(mapInspectionHistory[2026]) ||
 inspectionMapCopy(mapInspectionHistory[2026],2026).notes[1234567]!=='old') throw Error('midnight transition');
`)(class Clock extends Date {constructor(...args){super(...(args.length?args:Clock.january?[2027,0,1]:[2026,11,31,23,59,59]))}},structuredClone);
console.log('Midnight transition passed');
