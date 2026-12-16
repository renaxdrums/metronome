'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, save } = require('./audio-harness.cjs');
(async()=>{
  const h=await start(),rows=[];
  try{
    const p=await h.browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    // Force the large-export route on a short but multi-chunk fixture. The
    // reference path remains the original unchunked renderer and mastering.
    let stream=false;
    await p.route('**/song-export.js*',route=>{
      const source=fs.readFileSync(path.join(__dirname,'../song-export.js'),'utf8');
      return route.fulfill({contentType:'text/javascript',body:stream?source.replace('if(duration>=120)return exportStreamed','if(duration>=0)return exportStreamed'):source});
    });
    await p.goto(h.url);await p.waitForFunction(()=>window.RENAX_MP3_EXPORT);
    for(const bank of ['clic','voiceMale']){
      const raw=await p.evaluate(async bank=>{
        const m=createMeasure(4,4,123);m.beatSubdivisions=[1,3,5,7];m.beatStates=[[3],[2,1,3],[1,0,3,1,2],[1,2,3,0,1,2,3]];
        const song={id:'stream-test',name:'Boundary',sections:[{id:'a',label:'Long',count:12,measure:m}]};
        const reference=await RENAX_MP3_EXPORT.isolatedRender(song,bank,.8);
        // Independent voice decodes are not bit-identical in Chromium. Measure
        // that native repeatability instead of mistaking decoder noise for a
        // chunk-boundary regression.
        const controls=[
          await RENAX_MP3_EXPORT.isolatedRender(song,bank,.8),
          await RENAX_MP3_EXPORT.isolatedRender(song,bank,.8)
        ],chunks=[];
        const rendered=await RENAX_MP3_EXPORT.isolatedRender(song,bank,.8,chunk=>{chunks.push(chunk);});
        function delta(parts){let count=0,max=0,squared=0;for(const part of parts)for(const value of part){const d=value-reference.pcm[count++];max=Math.max(max,Math.abs(d));squared+=d*d;}return {frames:count,max,rms:Math.sqrt(squared/count)};}
        const baselines=controls.map(control=>delta([control.pcm])),baseline={max:Math.max(...baselines.map(d=>d.max)),rms:Math.max(...baselines.map(d=>d.rms))},streamed=delta(chunks);
        return {song,score:reference.score,frames:reference.pcm.length,streamFrames:streamed.frames,max:streamed.max,rms:streamed.rms,baselineMax:baseline.max,baselineRms:baseline.rms,sameScore:controls.every(control=>JSON.stringify(reference.score)===JSON.stringify(control.score))&&JSON.stringify(reference.score)===JSON.stringify(rendered.score),maxChunk:Math.max(...chunks.map(c=>c.length))};
      },bank);
      assert.equal(raw.frames,raw.streamFrames);assert(raw.sameScore);
      assert(raw.max<=raw.baselineMax*1.25+1e-5,JSON.stringify(raw));assert(raw.rms<=raw.baselineRms*1.25+1e-6,JSON.stringify(raw));assert(raw.maxChunk<=480000);
      stream=false;await p.reload();await p.waitForFunction(()=>window.RENAX_MP3_EXPORT);
      const reference=await p.evaluate(async({song,bank})=>{const r=await RENAX_MP3_EXPORT.exportSong(song,bank,.8,()=>{},'boost');return {report:r.report,bytes:r.blob.size};},{song:raw.song,bank});
      stream=true;await p.reload();await p.waitForFunction(()=>window.RENAX_MP3_EXPORT);
      const actual=await p.evaluate(async({song,bank})=>{
        const r=await RENAX_MP3_EXPORT.exportSong(song,bank,.8,()=>{},'boost');
        const audio=await new OfflineAudioContext(1,1,48000).decodeAudioData(await r.blob.arrayBuffer()),pcm=audio.getChannelData(0),client=RENAX_MP3_EXPORT.workerClient();
        try{return {report:r.report,bytes:r.blob.size,actualPeak:(await client.call({op:'peak',pcm},[pcm.buffer])).peak};}finally{client.close();}
      },{song:raw.song,bank});
      assert.equal(actual.bytes,reference.bytes);assert.deepEqual(actual.report.score,reference.report.score);assert(actual.actualPeak<=Math.pow(10,-1/20));
      assert(Math.abs(actual.report.sourceTruePeak-reference.report.sourceTruePeak)<1e-5);assert(Math.abs(actual.report.decodedDuration-reference.report.decodedDuration)<.06);
      rows.push({bank,raw:{...raw,song:undefined},reference:reference.report,actual:actual.report,verifiedPeak:actual.actualPeak});
      stream=false;await p.reload();await p.waitForFunction(()=>window.RENAX_MP3_EXPORT);
      if(await p.evaluate(()=>typeof indexedDB.databases==='function'))await p.waitForFunction(async()=>!(await indexedDB.databases()).some(db=>db.name?.startsWith('renax-mp3-temporary-')));
    }
    // A prepared guide fixture avoids downloads and exercises announcement
    // tails and pre-roll in a real OfflineAudioContext at block boundaries.
    const guide=await p.evaluate(async()=>{
      const m=createMeasure(4,4,123),song={id:'guide',name:'Guide',amorce:true,sections:[{id:'a',label:'Intro',count:6,measure:m},{id:'b',label:'Couplet',count:6,measure:m}]};
      const {planAmorce}=await import(new URL('amorce-plan.mjs',location.href));
      const speeches=song.sections.map(()=>({pcm:Float32Array.from({length:24000},(_,i)=>.2*Math.sin(i*.041)*Math.sin(Math.PI*i/24000)),sampleRate:48000,events:[]}));
      const candidates=speeches.map(()=>({anchorSeconds:.2})),plan={...planAmorce(song,speeches,candidates),speeches,candidates};
      async function render(onChunk){const frame=document.createElement('iframe');frame.hidden=true;frame.src=new URL('?mp3-render=1',location.href);await new Promise(resolve=>{frame.onload=resolve;document.body.append(frame);});try{return await frame.contentWindow.RENAX_MP3_RENDER.renderPCM(song,'clic',.8,plan,onChunk);}finally{frame.remove();}}
      const reference=await render(null),chunks=[];const actual=await render(chunk=>chunks.push(chunk));let count=0,max=0;
      for(const chunk of chunks)for(const value of chunk)max=Math.max(max,Math.abs(value-reference.pcm[count++]));
      return {max,frames:count,referenceFrames:reference.pcm.length,scoreEqual:JSON.stringify(reference.score)===JSON.stringify(actual.score)};
    });
    assert.equal(guide.frames,guide.referenceFrames);assert(guide.scoreEqual);assert(guide.max<1e-5,JSON.stringify(guide));
    rows.push({guide});assert.deepEqual(errors,[]);save('mp3-stream-browser-results.json',rows);console.log('PASS streaming PCM, vocal and instrumental continuity, guide, mastering and temp cleanup');
  }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
