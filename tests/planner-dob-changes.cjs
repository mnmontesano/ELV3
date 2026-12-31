// Run with node tests/planner-dob-changes.cjs
const html=require('node:fs').readFileSync('index.html','utf8');
const check=(ok,label)=>{if(!ok)throw Error(label)};
const block=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);check(start>=0&&end>start,a);return html.slice(start,end)};
const menu=block('id="mapDobMenuPanel"','</div>\n                                </div>\n                            </div>');
check(menu.indexOf('mapDobUpdateButton')>=0&&menu.indexOf('mapDobUpdateButton')<menu.indexOf('mapFilingsButton')&&menu.indexOf('mapFilingsButton')<menu.indexOf('mapDobNowButton'),'DOB action order');
const api=new Function('devices',`
const getMapGroupForBin=()=>({devices}),mapInspectionHistory={},mapDobDeviceIsActiveForCompletion=()=>true;
const getMapDeviceReportTestInfo=()=>({requiresPVI:true,requiresCat1:true,countsCat5ForYear:false});
const deviceId=v=>v,parseMapInspectionDate=()=>null,valid=s=>!!s,fmt=s=>s,isArchived=()=>false;
const labels={pvi:'PVI',general:'Unspecified',cat1:'CAT 1'}, stages={review:'Needs review',late:'Overdue',filed:'Filed'};
const archiveKey=r=>JSON.stringify([r.bin,r.lane,r.d,r.kind,r.device]);
const escapeMapSuggestionHtml=s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;');
${block('function mapYearRoster(', 'function inspectionArchiveRows(')}
${block('    function applyDobEvidence(rows,date)','    // Match a schedule')}
${block('    function filingUpdates(before,after)','    function syncDob(before)')}
${block('        function renderDobFilingChanges(','        function showDobInfoUpdateChangesModal(')}
return {applyDobEvidence,filingUpdates,renderDobFilingChanges};
`);
const devices=[{device_number:'TEST1'},{device_number:'TEST2'}],date='2026-12-30';
const {applyDobEvidence,filingUpdates,renderDobFilingChanges}=api(devices);
const snapshot=(kind='general')=>{
    const items=[{bin:'3418263',address:'<test>',lane:kind,kind,device:'',d:'2026-01-15',state:'review',dobEvidence:[],filed:''}];
    applyDobEvidence(items,date);return {items,date};
};
const before=snapshot();
check(!filingUpdates(before,snapshot().items).length,'no change');
devices[0].periodic_latest_inspection='2026-01-15';
const partial=snapshot(),a=filingUpdates(before,partial.items);
check(a.length===1&&a[0].details[0].includes('TEST1')&&a[0].missing.includes('TEST2 PVI'),'partial update');
const pvi=snapshot('pvi');
devices[1].periodic_latest_inspection='2026-02-15';
for(const d of devices)d.cat1_latest_report_filed='2026-06-20';
const b=filingUpdates(partial,snapshot().items);
check(b.length===1&&b[0].to.includes('Resolved')&&b[0].details.length===3,'annual resolution');
check(filingUpdates(pvi,[])[0].to.includes('Filed · schedule cleared'),'removed schedule with evidence');
const output=renderDobFilingChanges(b);
check(output.includes('&lt;test&gt;')&&!output.includes('<test>')&&output.includes('TEST2')&&output.includes('Needs review'),'safe change display');
check(renderDobFilingChanges([]).includes('No changes'),'empty summary');
const complete=snapshot();
devices[0].cat1_latest_report_filed='';
check(filingUpdates(complete,snapshot().items)[0].to==='Needs review','reopened report');
check(filingUpdates(complete,[])[0].to==='Schedule removed','no false filing for missing row');
console.log('DOB tracker change checks passed');
