const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const handlers={};
const base='https://example.test/metronome/';
const cached=new Response('verified shell',{status:200,headers:{'X-Renax-Hash':'oldversion000'}});
const cache={match:async request=>{
 const url=request instanceof URL?request.href:typeof request==='string'?request:request.url;
 return url===base+'index.html'||url===base+'assets/legacy.js'?cached.clone():undefined;
}};
const context={
 self:{location:{href:base},addEventListener:(type,fn)=>handlers[type]=fn},
 URL,Response,Headers,AbortController,setTimeout,clearTimeout,TextEncoder,
 Request:class{constructor(request){this.url=request.url;this.method=request.method;this.mode=request.mode;}},
 caches:{open:async()=>cache},fetch:async()=>new Response('temporary failure',{status:503}),
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8'),context);
async function request(url,mode){let response;handlers.fetch({request:{url,method:'GET',mode},respondWith:promise=>response=promise});return response;}
(async()=>{
 const navigation=await request(base+'index.html','navigate');
 assert.equal(navigation.status,200);assert.equal(await navigation.text(),'verified shell');
 const legacy=await request(base+'assets/legacy.js?v=20261011-legacy','same-origin');
 assert.equal(legacy.status,200);assert.equal(await legacy.text(),'verified shell');
 const exact=await request(base+'assets/legacy.js?v=0123456789ab','same-origin');
 assert.equal(exact.status,503,'A newer hash must never load old code');
 console.log('PASS HTTP 503 falls back to installed navigation and historical import, while a new hash stays isolated');
})().catch(error=>{console.error(error);process.exitCode=1;});
