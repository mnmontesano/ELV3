// Run from repository root: node tests/planner-unspecified.cjs
// Exercise the production reconciliation function with synthetic annual DOB records.
const html=require('node:fs').readFileSync('index.html','utf8');
const start=html.indexOf('    function applyDobEvidence(rows,date)');
const end=html.indexOf('    // Match a schedule',start);
if(start<0||end<0)throw Error('Missing tracker reconciliation');
const source=html.slice(html.indexOf('function mapYearRoster('),html.indexOf('function inspectionArchiveRows('))+html.slice(start,end);
const check=(condition,message)=>{if(!condition)throw Error(message)};
const mkDevice=(id,overrides={})=>({
    device_number:id,periodic_latest_inspection:'2026-02-10',
    cat1_latest_report_filed:'2026-06-15',cat5_latest_report_filed:'2024-02-01',
    requiresPVI:true,requiresCat1:true,countsCat5ForYear:false,...overrides
});
const mkRow=(kind='general',overrides={})=>({
    bin:'3418263',lane:kind,kind,device:'',d:'2026-01-15',due:kind==='general'?'':'2026-02-05',
    state:'review',confirmed:false,filed:'',...overrides
});
const today='2026-12-30';
function run(devices,row=mkRow(),history={}) {
    const apply=new Function('getMapGroupForBin','mapInspectionHistory','mapDobDeviceIsActiveForCompletion',
        'getMapDeviceReportTestInfo','deviceId','parseMapInspectionDate','formatLocalDateInputValue','valid','labels',
        source+'\nreturn applyDobEvidence;')(
        ()=>({devices}),history,d=>!d.removed,d=>d,
        v=>String(v||'').trim().toUpperCase(),
        v=>v?new Date(v):null,d=>d.toISOString().slice(0,10),
        s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s)),
        {pvi:'PVI',cat1:'CAT 1',cat5:'CAT 5'});
    apply([row],today);
    return row;
}
// The BIN and appointment date mirror the reported card; device data are synthetic.
const complete=[mkDevice('TEST-A'),mkDevice('TEST-B')];
let row=run(complete);
check(row.state==='filed'&&row.dob===true,'fully complete unspecified appointment clears Needs Review');
check(!row.confirmed&&!row.filed&&!row.annualDate,'do not invent an actual test or filing date');
row=run([complete[0],mkDevice('TEST-B',{periodic_latest_inspection:'2025-02-10'})]);
check(row.state==='review'&&row.outstanding.includes('TEST-B PVI'),'missing PVI stays in review');
row=run([complete[0],mkDevice('TEST-B',{cat1_latest_report_filed:''})]);
check(row.state==='review'&&row.outstanding.includes('TEST-B CAT 1'),'missing CAT 1 stays in review');
row=run([mkDevice('TEST-A',{countsCat5ForYear:true,cat5_latest_report_filed:'2021-01-01'})]);
check(row.state==='review'&&row.outstanding.includes('TEST-A CAT 5'),'required CAT 5 stays in review');
row=run([mkDevice('TEST-A',{countsCat5ForYear:true,cat5_latest_report_filed:'2026-09-01'})]);
check(row.state==='filed','completed required CAT 5 resolves annual evidence');
row=run([mkDevice('TEST-A',{requiresCat1:false,cat1_latest_report_filed:''}),mkDevice('REMOVED',{removed:true,cat1_latest_report_filed:''})]);
check(row.state==='filed','non-required CAT 1 and removed devices do not block');
check(run([]).state==='review','no devices is not DOB evidence');
check(run([mkDevice('',{})]).state==='review','unknown identifier is not DOB evidence');
check(run(complete,mkRow('general',{d:'2027-01-15',state:'planned'})).state==='planned','future appointment stays planned');
check(run(complete,mkRow('general',{d:'2025-01-15'})).state==='review','current-year dates do not clear prior-year reminder');
check(run([mkDevice('TEST-A',{cat1_latest_report_filed:''})],mkRow('pvi')).state==='filed','typed PVI still resolves independently');
check(run([mkDevice('TEST-A',{periodic_latest_inspection:''})],mkRow('category')).state==='filed','typed Category still resolves independently');
check(run([mkDevice('TEST-A',{cat1_latest_report_filed:'2027-01-01'})]).state==='review','future filing is not counted');
console.log('Unspecified DOB filing regression checks passed');

const frozen={2025:{completed:{3418263:{completedDates:{category:['2025-12-20']}}},lastBulkSearchResults:{binGroups:{3418263:{devices:[mkDevice('TEST-A',{cat1_latest_report_filed:''})]}}}}};
const december=()=>mkRow('cat1',{d:'2025-12-20',due:'2026-01-10'});
const updated=stamp=>[mkDevice('TEST-A',{cat1_latest_report_filed:stamp})];
check(run(updated('2026-01-02'),december(),frozen).filed==='2026-01-02','January filing within window');
check(run(updated('2025-12-24'),december(),frozen).filed==='2025-12-24','December filing received later');
check(run(updated('2026-05-01'),december(),frozen).state==='review','unrelated new cycle');
check(run([mkDevice('TEST-B',{cat1_latest_report_filed:'2026-01-02'})],december(),frozen).state==='review','wrong device');
check(!frozen[2025].lastBulkSearchResults.binGroups[3418263].devices[0].cat1_latest_report_filed,'archive unchanged');
