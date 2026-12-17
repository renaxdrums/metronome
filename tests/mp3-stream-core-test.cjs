'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({ self: {}, setTimeout, console });
context.importScripts = name => vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'mp3-export-worker.js'), 'utf8') + '\nself.test={truePeak,limit,encode,PeakStream,StreamLimiter,StreamEncoder,CEILING};', context);
const { truePeak, limit, encode, PeakStream, StreamLimiter, StreamEncoder, CEILING } = context.self.test;
const pcm = Float32Array.from({ length: 73121 }, (_, i) => Math.fround((i % 1049 < 130 ? 1 : .13) * .94 * Math.sin(i * .49) + .008 * Math.cos(i * .31)));
// An adversarial peak sits across an irregular chunk boundary. Also exercise tiny chunks and padding.
pcm[1151] = .98; pcm[1152] = .98; pcm[1153] = -.99;
const cuts = [0, 3, 17, 1152, 1153, 1170, 4820, 12000, 12001, 47001, pcm.length];
const chunks = cuts.slice(1).map((end, i) => pcm.slice(cuts[i], end));
const peak = new PeakStream();for (let i=0;i<chunks.length;i++) peak.push(chunks[i], i===chunks.length-1);
assert.equal(peak.peak, truePeak(pcm));
for(const level of ['original','boost']) {
  const scale=CEILING/peak.peak*Math.pow(10,(level==='boost'?2:0)/20), reference=Float32Array.from(pcm,x=>x*scale);
  const expected=limit(reference,48000,CEILING,level==='boost');
  const limiter=new StreamLimiter(48000,level,peak.peak), outputs=chunks.map((chunk,i)=>limiter.push(chunk,i===chunks.length-1));
  const actual=new Float32Array(outputs.reduce((n,a)=>n+a.length,0));let pos=0;for(const output of outputs){actual.set(output,pos);pos+=output.length;}
  assert.equal(actual.length,pcm.length);assert.equal(limiter.minGain,expected.minGain);assert.equal(limiter.peak.peak,truePeak(expected.pcm));
  assert.deepEqual(actual,Float32Array.from(expected.pcm));
  const scales=[Math.min(1,CEILING/limiter.peak.peak),.97,.99];for(let i=0;i<reference.length;i++)for(const g of scales)reference[i]*=g;
  const encoder=new StreamEncoder(48000,scales),parts=outputs.map((chunk,i)=>Buffer.from(encoder.push(chunk,i===outputs.length-1)));
  assert(Buffer.concat(parts).equals(Buffer.from(encode(reference,48000))),'One continuous LAME stream must be byte-identical');
}
const zero=new PeakStream();assert.equal(zero.push(new Float32Array(2),true),0);
console.log('PASS exact peak across boundaries, both limiter settings and byte-identical MP3 with cumulative corrections');
