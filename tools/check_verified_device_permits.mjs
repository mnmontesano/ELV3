#!/usr/bin/env node
// Exercise the same selector, data loaders and disclosure used on both DOB search panels.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = html.slice(html.indexOf('        const binPermitListCache = new Map();'), html.indexOf('        function togglePermitInfo(button)'));
const helper = html.slice(html.indexOf('        async function runWithLimitedConcurrency('), html.indexOf('        async function fetchDobDeviceRecordsChunk('));
const chunk = html.slice(html.indexOf('        function chunkBulkLookupValues('), html.indexOf('        function uniqueBulkDeviceNumbers('));
assert.ok(source.includes('function renderDobPermitInformation'));
const dev = {device_number: '1P0000001', bin: '1000001'};
const raw = [
    {bin: dev.bin, job_filing_number: 'M00000001-I1', descriptionofwork: 'REMOVE CAR 10 ONLY'},
    {bin: dev.bin, job_filing_number: 'M00000002-I1', descriptionofwork: 'INSTALL 1P00000010'},
    {bin: dev.bin, job_filing_number: 'M00000002-I1', descriptionofwork: 'INSTALL 1P0000001'},
    {bin: dev.bin, job_filing_number: 'M00000002-I1', descriptionofwork: 'INSTALL 1P0000001'},
    {bin: dev.bin, job_filing_number: 'M00000002-P1', descriptionofwork: 'DEVICE 1P0000001'},
    {bin: dev.bin, job_filing_number: 'M00000003-I1', descriptionofwork: 'REMOVAL OF CAR 10'},
    {bin: dev.bin, job_filing_number: 'M00000004-I1', descriptionofwork: 'No device number listed'},
];
const links = [
    {device_id: '1P00000010', job_filing_number: 'M00000001-I1', device_job_description: 'Removal'},
    {device_id: dev.device_number, job_filing_number: 'M00000002-I1', device_job_description: 'Installation'},
    {device_id: 'TEMP123', bis_nyc_device_id: dev.device_number, job_filing_number: 'M00000003-I1', device_job_description: 'Modernization'},
    {device_id: dev.device_number, job_filing_number: 'M00000004-I1', device_job_description: 'Removal of existing elevator'},
    {device_id: dev.device_number, job_filing_number: 'M00000005-I1'},
    {device_id: dev.device_number, job_filing_number: 'M00000006-I1'},
];
const calls = []; let failLinks = false, failApplications = false, paginate = false;
const mockFetch = async url => {
    const u = new URL(url); calls.push(u);
    let rows;
    if (u.pathname.includes('e5aq-a4j2')) rows = [dev];
    else if (u.pathname.includes('juyv-2jek')) {
        if (failLinks) return {ok:false,status:503};
        assert.match(u.searchParams.get('$where'), /device_id in\(.+\) OR bis_nyc_device_id in\(/);
        rows = links;
    } else if (u.pathname.includes('kfp4-dz4h')) {
        if (failApplications) return {ok:false,status:503};
        if (paginate) rows = u.searchParams.get('$offset') === '0' ? Array(1000).fill(raw[0]) : raw.slice(1);
        else rows = raw;
    } else throw new Error('Unexpected request ' + url);
    return {ok:true,json:async()=>rows};
};
const ctx = vm.createContext({ console:{error:()=>{}}, URLSearchParams, fetchWithTimeout:process.argv.includes('--live')?fetch:mockFetch,
    normalizeBulkDeviceNumber:v=>String(v||'').trim().toUpperCase(),
    escapeMapSuggestionHtml:v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    DOB_DEVICE_BATCH_SIZE:50,DOB_DEVICE_BATCH_CONCURRENCY:3 });
const calendar = html.slice(html.indexOf('        function formatDobCalendarDate('), html.indexOf('        function getMapDeviceTestingReadyDate('));
vm.runInContext(calendar+helper+chunk+source+'\nthis.lookup=fetchPermitInfo;this.batch=fetchPermitInfoForDevices;this.render=renderPermitDisclosure;this.removal=hasDeviceRemovalScope;',ctx);
const ids = rows => Array.from(rows,r=>r.job_filing_number).sort();
if (process.argv.includes('--live')) {
    const [actual] = await ctx.batch([{device_number:'1P0999146',bin:'1091731'}]);
    assert.equal(actual.linkLookupUnavailable,false);
    assert.equal(actual.permitLookupUnavailable,false);
    for (const filing of ['M00723903-A9','M00723903-B6','M00723903-Z3','M01363704-I1']) assert.ok(ids(actual.permits).includes(filing),filing);
    assert.equal(ids(actual.permits).length,new Set(ids(actual.permits)).size);
    const single=await ctx.lookup('1P0999146');
    assert.deepEqual(ids(single.permits),ids(actual.permits));
    console.log('Live device and BIN paths agree: '+ids(actual.permits).join(', '));
    process.exit(0);
}
let [result] = await ctx.batch([dev]);
assert.deepEqual(ids(result.permits),['M00000002-I1','M00000003-I1','M00000004-I1']);
assert.deepEqual(ids(result.buildingPermits),['M00000001-I1','M00000002-P1']);
assert.deepEqual(Array.from(result.unmatchedFilingNumbers),['M00000005-I1','M00000006-I1']);
assert.equal(result.permits[0].description,'INSTALL 1P0000001','multi-device filing must prefer exact token, not a partial number or duplicate');
assert.equal(ctx.removal(result.permits.find(x=>x.job_filing_number==='M00000003-I1')),false,'other car removal must not be attributed to the verified device');
assert.equal(ctx.removal(result.permits.find(x=>x.job_filing_number==='M00000004-I1')),true);
assert.equal(ctx.removal(result.buildingPermits[0]),false);
assert.equal(ctx.removal({device_specific:true,device_description:'REMOVE DOOR OPERATOR'}),false,'component removal is not device removal');
assert.equal((ctx.render(dev.device_number,result).match(/Verified Device-Specific Filing/g)||[]).length,3);
assert.match(ctx.render(dev.device_number,result),/Other building filings \(2\)/);
assert.match(ctx.render(dev.device_number,result),/2 linked filing\(s\) could not be matched/);
assert.deepEqual(ids((await ctx.lookup(dev.device_number)).permits),ids(result.permits),'single and BIN lookup must agree');
calls.length=0;
await ctx.batch([dev,{device_number:'1P00000010',bin:dev.bin}]);
assert.equal(calls.filter(x=>x.pathname.includes('kfp4-dz4h')).length,1,'one request per building for both devices');
assert.equal(calls.filter(x=>x.pathname.includes('juyv-2jek')).length,1,'batch the exact device links');
failLinks=true;
[result]=await ctx.batch([dev]);
assert.equal(result.success,false); assert.equal(result.linkLookupUnavailable,true); assert.equal(result.permits.length,0);
assert.match(ctx.render(dev.device_number,result),/Device-to-filing lookup unavailable/);
assert.doesNotMatch(ctx.render(dev.device_number,result),/Verified Device-Specific Filing/);
failLinks=false; failApplications=true;
[result]=await ctx.batch([dev]);
assert.equal(result.permitLookupUnavailable,true); assert.match(ctx.render(dev.device_number,result),/Building permit records could not be retrieved/);
failApplications=false; paginate=true;
[result]=await ctx.batch([dev]);
assert.deepEqual(ids(result.permits),['M00000002-I1','M00000003-I1','M00000004-I1'],'must fetch later pages');
console.log('Verified device permit regression checks passed.');
