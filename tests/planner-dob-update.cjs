// Run from the repository root: node tests/planner-dob-update.cjs
const html=require('node:fs').readFileSync('index.html','utf8');
const check=(ok,message)=>{if(!ok)throw Error(message)};
const block=(start,end)=>{
    const a=html.indexOf(start),b=html.indexOf(end,a);
    check(a>=0&&b>a,'Missing '+start);
    return html.slice(a,b);
};
const markup=block('<dialog id="vtPlan"','<script>');
check(markup.includes('id="plannerDobUpdateButton" data-dob-update'),'tracker has direct update button');
check(html.includes('#vtPlan:not(.vpTracker) #plannerDobUpdateButton {display:none!important}'),'calendar hides tracker update');
const button=()=>({disabled:false,style:{},dataset:{},setAttribute(k,v){this[k]=v}});
const mapBtn=button(),trackerBtn=button(),menuBtn=button(),mapLabel={},trackerLabel={},menuLabel={};
const elements={mapDobUpdateButton:mapBtn,plannerDobUpdateButton:trackerBtn,mapDobUpdateButtonLabel:mapLabel,
    plannerDobUpdateButtonLabel:trackerLabel,mapDobMenuButton:menuBtn,mapDobMenuButtonLabel:menuLabel};
let refreshed=0;
const state=new Function('document','updateMapDobInfoUpdatedDisplay',
    block('        function updateDobInfoButtonState(','        function openDobNowPortal()')+'\nreturn updateDobInfoButtonState;')(
    {getElementById:id=>elements[id]},()=>refreshed++);
state(true,'Updating 40%',40);
check(mapBtn.disabled&&trackerBtn.disabled&&trackerBtn['aria-busy']==='true','both launchers locked during refresh');
check(mapLabel.textContent==='Updating 40%'&&trackerLabel.textContent===mapLabel.textContent,'both labels show same progress');
check(mapBtn.style.background===trackerBtn.style.background,'both show same progress bar');
state(false);
check(!mapBtn.disabled&&!trackerBtn.disabled&&trackerLabel.textContent==='DOB Info Update'&&refreshed===1,'both restore after refresh');
const lock=block('    function lockFilters(locked)','    function refilter()');
check(lock.includes('button:not([data-dob-update])'),'filter unlocking cannot reenable an active DOB refresh');
const handler=block('    dialog.onclick=e=>{','    // Non-modal so Leaflet');
let requests=0,prevented=0;
const dialog={},body={querySelector(){throw Error('Refresh must preserve existing editor');}};
const fire=new Function('dialog','body','mode','updateMapViewDobInfo',handler+'\nreturn dialog.onclick;');
const updateBtn={type:'button',dataset:{dobUpdate:''},disabled:false};
const event={target:{closest:()=>updateBtn},preventDefault(){prevented++}};
fire(dialog,body,'filings',()=>requests++)(event);
check(requests===1&&prevented===1,'tracker calls shared DOB update without discarding editor');
updateBtn.disabled=true;
fire(dialog,body,'filings',()=>requests++)(event);
updateBtn.disabled=false;
fire(dialog,body,'calendar',()=>requests++)(event);
check(requests===1,'disabled and calendar controls do not invoke DOB refresh');
console.log('Planner DOB update checks passed');
