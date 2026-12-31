// Run from the repository root with node tests/map-device-groups.cjs
const html=require('node:fs').readFileSync('index.html','utf8');
const block=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const check=(v,m)=>{if(!v)throw Error(m)};
const code=block('function getMapTableSheet(','// Change this to true')+block('function getMapTableBuildingCounts(','async function applyMapTableViewEdits');
const api=new Function('cancelMapTableFilterRender','renderMapTableColumnChooser','updateMapTableDirtyState','escapeMapSuggestionHtml','formatMapTableCellValue','getMapTableValueType',code+';return {renderMapTableGrid,mapDevicePages}')(()=>{},()=>{},()=>{},v=>String(v).replaceAll('<','&lt;'),String,()=> 'string');
const a={address:'A <test>\nAKA Alpha',devices:[1,2]},b={address:'B',devices:[3]};
const rows=[a,b,a].map((group,i)=>({group,bin:group===a?'1111111':'2222222',device:'D'+i}));
const entries=rows.map((row,rowIndex)=>({row,rowIndex}));
for(const size of [1,2]){
 const pages=api.mapDevicePages(entries,size);
 check(pages.length===2&&pages[0].length===2&&pages[1].start===2,'keep groups whole');
}
const sheet={id:'devices',label:'Devices',rows,columns:[{id:'context:address',get:r=>r.group.address},{id:'device:device_number',label:'Device',get:r=>r.device}]};
const state={sheets:[sheet],activeSheetId:'devices',edits:new Map(),globalFilter:'',columnFilters:{devices:{}},sortBySheet:{devices:{}},page:1,pageSize:50};
const scroll={dataset:{}},all={},buttons=[0,1].map(()=>({setAttribute(k,v){this[k]=v}}));
const grid={querySelector:q=>q==='[data-building-all]'?all:scroll,querySelectorAll:q=>q==='[data-building-toggle]'?buttons:[]};
const modal={_mapTableState:state,querySelector:q=>q==='#mapTableGrid'?grid:{},querySelectorAll:()=>[]};
const render=()=>api.renderMapTableGrid(modal);
render();
check(grid.innerHTML.includes('A &lt;test>')&&grid.innerHTML.includes('AKA Alpha'),'escaped building and alias');
check(grid.innerHTML.indexOf('value="D2"')<grid.innerHTML.indexOf('value="D1"'),'devices stay together');
buttons[0].onclick();check(state.collapsedBuildings.has(a),'collapse one');
all.onclick();check(state.collapsedBuildings.size===2,'collapse page');
all.onclick();check(!state.collapsedBuildings.size,'expand page');
state.edits.set('devices::2::device:device_number',{rawValue:'Z99'});
state.sortBySheet.devices={columnId:'device:device_number',direction:'desc'};
render();check(grid.innerHTML.includes('value="Z99"')&&grid.innerHTML.indexOf('value="Z99"')<grid.innerHTML.indexOf('value="D0"'),'sort and retain edits');
state.globalFilter='Z99';render();check(grid.innerHTML.includes('1 of 2 devices')&&!grid.innerHTML.includes('2222222'),'filtered count');
state.globalFilter='absent';render();check(grid.innerHTML.includes('No rows match'),'empty search');
