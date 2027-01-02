// Run with node tests/map-cat5-priority.cjs
const html = require('node:fs').readFileSync('index.html','utf8');
function extract(name) {
    const start = html.indexOf('function '+name+'(');
    if (start < 0) throw Error(name);
    const indent = html.slice(html.lastIndexOf('\n',start)+1,start);
    const end = html.indexOf('\n'+indent+'}',start);
    return html.slice(start, end + indent.length + 2);
}
const names = [
    'normalizeDobDeviceType','normalizeDobCategory','isAccessibilityLiftDevice',
    'isDumbwaiterDevice','isHydraulicDevice','isEscalatorOrMovingWalkDevice','isConveyorDevice',
    'mapBypassApplies','isNotApplicableMapDevice','mapDobDeviceIsActiveForCompletion',
    'parseMapInspectionDate','mapCategoryCreditYear','mapRosterId','mapScheduleDateYear',
    'getMapCategory5NextDueYear','mapDobDeviceCat5DueForSelectedYear',
    'formatLocalDateInputValue','escapeMapSuggestionHtml','mapCat5Priority','mapCat5Html',
    'focusMapCategoryInput','mapCat5BeforePvi','refreshMapCat5Banners'
];
function cases() {
    const check = (value,label) => { if (!value) throw Error(label); };
    let year = 2027, category = [], saved = false, bypass, dialog, focused, continued = 0;
    const mapInspectionHistory = {};
    const mapToday = () => new Date(year,0,2);
    const getMapDisplayedCalendarYear = () => year;
    const findMapBinForDevice = (_,bin) => bin;
    const getMapDeviceTestBypass = (_,bin,id) => id === 'A' && bypass;
    const getTestDatesForBin = (bin,type) => type === 'category' ? category : [];
    const getMapSavedCategoryCompletionForYear = () => ({isComplete:saved});
    const d = (device_number,cat5_latest_report_filed,props) => ({device_number,cat5_latest_report_filed,...props});
    const a = d('A','2022-08-10'), b = d('B','2023-02-10');
    const devices = [a,b,d('C','2022-04-30',{machine_type:'Hydraulic'}),
        d('D','2022-05-01',{device_status:'REMOVED'}),d('E',null,{map_not_applicable:true})];
    const getMapGroupForBin = () => ({ devices });
    const p = () => mapCat5Priority('1');
    const box = {dataset:{cat5Building:'1'}};
    const render = () => {
        refreshMapCat5Banners({querySelectorAll:()=>[box]});
        return box.innerHTML;
    };
    check(p().total===3 && p().due.length===1 && p().state==='due','one due');
    check(render().includes('Schedule Category Testing') && mapCat5Html('1','pin').includes('>5<'),'banner and marker');
    check(mapCat5Priority('1',2028).due[0].number==='B','planning ahead');
    bypass={bypassed:true,annualYear:2027};
    check(!p() && !render(),'year bypass');
    bypass=null;
    b.cat5_latest_report_filed='2022-01-12';
    check(p().due[0].number==='B' && p().state==='urgent','earliest deadline');
    b.cat5_latest_report_filed='2027-01-01';
    check(p().due.length===1,'partial DOB update');
    const document = {
        createElement:()=>dialog={setAttribute(){},addEventListener:(_,fn)=>{dialog.close=fn;},showModal(){},remove(){}},
        body:{appendChild(){}}, getElementById:id=>({focus(){focused=id;},scrollIntoView(){}})
    };
    function warn(choice) {
        dialog={};
        const shown=mapCat5BeforePvi([{bin:'1',address:'<test>'}],'2027-05-20','cat',()=>continued++);
        if (shown) { check(dialog.innerHTML.includes("&lt;test&gt;"),"escaped address"); dialog.returnValue=choice; dialog.close(); }
        return shown;
    }
    check(warn('cancel') && !continued && !focused,'cancel');
    check(warn('category') && focused==='cat' && !continued,'category first');
    category=['2027-07-01'];
    check(warn('pvi') && continued===1 && p().state==='planned','override later appointment');
    category=['2027-03-01'];
    check(!warn() && render().includes('unconfirmed'),'earlier category');
    category=['2027-09-01'];
    check(p().state==='urgent','late appointment');
    category=[]; saved=true;
    check(!warn() && render().includes('Verify CAT 5'),'manual completion');
    saved=false; year++;
    check(p().state==='urgent' && p().due[0].deadline.getFullYear()===2027,'overdue after rollover');
    a.cat5_latest_report_filed='2028-01-01';
    check(!p() && !render() && !mapCat5Html('1','pin') && !warn(),'all filed');
}
const source = cases.toString();
new Function(names.map(extract).join('\n') + '\n' + source.slice(source.indexOf('{')+1,-1))();
