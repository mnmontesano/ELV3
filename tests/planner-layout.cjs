// Run from the repository root with node tests/planner-layout.cjs.
// Exercise the real open, layout, and click handlers with lightweight test doubles.
const html=require('node:fs').readFileSync('index.html','utf8');
function block(start,end) {
    const a=html.indexOf(start),b=html.indexOf(end,a);
    if(a<0 || b<0) throw Error('Missing '+start);
    return html.slice(a,b);
}
const code=[
    block("function open(view,filter='',bin='')",'// Read-only DOB evidence'),
    block('let last, drag, timer;', 'bar.onpointerdown='),
    block('function locate(bin)', 'search.oninput='),
    block('dialog.onclick=e=>{','let last, drag, timer;')
].join('\n');
const check=(ok,label)=>{if(!ok)throw Error(label)};
const storage=new Map();
const setup=`
const cls=()=>{const names=new Set();return {
 toggle(name,on){if(on)names.add(name);else names.delete(name)},contains(name){return names.has(name)}
}};
let mapDashboardActive=false,mode,tab,includeCleared,message,selected,month,located='',editing=false;
const empty=()=>{}, resetDates=empty,refresh=empty,requestMapResizeAfterControlsChange=empty,updateMapDashboardButton=empty;
const splitNode={classList:cls(),setAttribute:empty,insertBefore(d){d.parentNode=this}};
const dividerNode={parentNode:splitNode,setAttribute:empty};
const floating={insertBefore(d){d.parentNode=this}};
const layout={focus:empty},mini={setAttribute:empty};
const header={querySelector:s=>s==='[data-layout]'?layout:mini};
const dialog={classList:cls(),before:empty,style:{},open:false,offsetWidth:500,offsetHeight:470,
    addEventListener:empty,querySelector:()=>header,querySelectorAll:()=>[],show(){this.open=true},close(){this.open=false}};
const document={createComment:()=>({parentNode:floating}),getElementById:id=>({
    mapDashboardView:splitNode,mapDashboardSplitter:dividerNode,mapContentRow:{},
    mapCanvasWrapper:{getBoundingClientRect:()=>({left:0,top:0})}
})[id]};
const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const enterMapDashboard=()=>mapDashboardActive=true,exitMapDashboard=()=>mapDashboardActive=false;
const dates={},body={scrollTop:31,querySelector:()=>editing},search={},status={},type={};
const today=()=> '2027-01-02',getMapDisplayedCalendarYear=()=>2027,confirm=()=>false;
const matchMedia=()=>({matches:false});
const innerWidth=1300,innerHeight=900;
const openMapDashboardBuilding=bin=>located=bin;
function click(dataset) {
    const card={dataset:{id:0},querySelector:empty};
    const button={dataset,closest:()=>card};
    dialog.onclick({target:{closest:()=>button}});
}
const rows=[{bin:'1234567'}],visible=rows;
`;
const run=actions=>Function('check','storage',setup+code+'\n'+actions)(check,storage);
run(`
open('calendar');
check(docked && dialog.parentNode===split && mapDashboardActive && layout.textContent==='Float','default left pane');
selected='2027-01-10'; search.value='Test'; editing=true;
click({layout:''});
check(!docked && dialog.parentNode===floating && !mapDashboardActive && layout.textContent==='Dock','float over map');
check(search.value==='Test' && selected==='2027-01-10' && body.scrollTop===31,'retain selection and scroll');
click({layout:''});
check(docked && dialog.open && editing,'redock editor');
releasePlanner();
check(!docked && dialog.open,'retain open editor when exiting split mode');
editing=false;
mapDashboardActive=true;
setDocked(true,'user');
closePlanner();
check(mapDashboardActive && !dialog.open,'restore previous dashboard');
mapDashboardActive=false;
open('filings');
check(docked && mode==='filings','tracker docked');
click({map:''});
check(located==='1234567' && !dialog.classList.contains('vpMini'),'docked locate keeps planner open');
setDocked(false,'user');
closePlanner();
`);
run(`
open('filings');
click({map:''});
check(located==='1234567' && dialog.classList.contains('vpMini'),'floating locate minimizes');
check(!docked && dialog.open && layout.textContent==='Dock','remember float');
setDocked(true,'user');
closePlanner();
check(!mapDashboardActive && !dialog.open,'restore full map');
`);
console.log('Planner layout checks passed');
