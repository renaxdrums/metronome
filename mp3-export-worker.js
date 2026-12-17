/* Export only: whole-program gain, safety limiter, true-peak analysis and LAME. */
importScripts('vendor/lamejs/lame.min.js');
const CEILING = Math.pow(10, -1.15 / 20);
// Eight-phase, 32-tap windowed-sinc reconstruction. Original samples are also
// measured; the extra 0.15 dB margin protects the -1 dBTP export ceiling.
const phases = Array.from({length:7}, (_, p) => {
  const f=(p+1)/8, c=[];let sum=0;
  for(let k=-15;k<=16;k++) {
    const x=k-f, sinc=Math.sin(Math.PI*x)/(Math.PI*x);
    const w=0.42+0.5*Math.cos(Math.PI*x/16)+0.08*Math.cos(2*Math.PI*x/16);
    const v=sinc*w;c.push(v);sum+=v;
  }
  return c.map(v=>v/sum);
});
function truePeak(a, begin=-1, endCenter=a.length, previousPeak=0) {
  let peak=previousPeak;
  for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]));
  if(!peak)return 0;
  // For each phase, |interpolated sample| is bounded by the largest input
  // magnitude in its 32-tap window times the sum of absolute coefficients.
  // Skip windows that cannot beat the already measured sample peak.
  const maximumWeight=phases.reduce((v,c)=>Math.max(v,c.reduce((sum,x)=>sum+Math.abs(x),0)),0);
  const capacity=33,deque=new Int32Array(capacity);let head=0,tail=0,added=Math.max(-1,begin-16);
  for(let i=begin;i<endCenter;i++){
      const end=Math.min(a.length-1,i+16);
      while(added<end){const n=++added;while(tail>head&&Math.abs(a[deque[(tail-1)%capacity]])<=Math.abs(a[n]))tail--;deque[tail%capacity]=n;tail++;}
      while(tail>head&&deque[head%capacity]<i-15)head++;
    if(tail===head||Math.abs(a[deque[head%capacity]])*maximumWeight<peak*.999999999)continue;
    for(const c of phases){
    let v=0;
    for(let j=0;j<32;j++){const n=i+j-15;if(n>=0&&n<a.length)v+=a[n]*c[j];}
    peak=Math.max(peak,Math.abs(v));
    }
  }
  return peak;
}
function limit(a, rate, ceiling=CEILING, reinforced=false) {
  const look=Math.ceil(rate*(reinforced ? .001 : .005)), release=Math.exp(-1/(rate*(reinforced ? .005 : .05)));
  // The maximum look-ahead window is only a few milliseconds. Keep its
  // monotonic deque in a ring and write samples after they leave the window.
  const capacity=look+2,deque=new Int32Array(capacity);
  let head=0,tail=0,gain=1,minGain=1;
  for(let i=0;i<a.length+look;i++) {
    if(i<a.length){while(tail>head&&Math.abs(a[deque[(tail-1)%capacity]])<=Math.abs(a[i]))tail--;deque[tail%capacity]=i;tail++;}
    const n=i-look;if(n<0)continue;
    while(tail>head&&deque[head%capacity]<n)head++;
    const peak=tail>head?Math.abs(a[deque[head%capacity]]):0;
    const required=peak>ceiling?ceiling/peak:1;
    gain=required<gain?required:Math.min(required,1-(1-gain)*release);
    minGain=Math.min(minGain,gain);
    if(tail>head&&deque[head%capacity]===n)head++;
    a[n]*=gain;
  }
  return {pcm:a,minGain};
}
function encode(pcm,rate) {
  const encoder=new lamejs.Mp3Encoder(1,rate,320),chunks=[];
  let size=0;
  for(let i=0;i<pcm.length;i+=1152){
    const samples=new Int16Array(Math.min(1152,pcm.length-i));
    for(let j=0;j<samples.length;j++)samples[j]=Math.round(Math.max(-1,Math.min(1,pcm[i+j]))*32767);
    const data=encoder.encodeBuffer(samples);if(data.length){chunks.push(new Uint8Array(data));size+=data.length;}
  }
  const end=encoder.flush();chunks.push(new Uint8Array(end));size+=end.length;
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return bytes;
}
// A continuous peak window, including the samples straddling a chunk boundary.
class PeakStream {
  constructor(){this.tail=new Float32Array(0);this.total=0;this.next=-1;this.peak=0;}
  push(pcm,final=false){
    const origin=this.total-this.tail.length,a=new Float32Array(this.tail.length+pcm.length);
    a.set(this.tail);a.set(pcm,this.tail.length);this.total+=pcm.length;
    const end=final?this.total:Math.max(this.next,this.total-16);
    this.peak=truePeak(a,this.next-origin,end-origin,this.peak);this.next=end;
    this.tail=final?new Float32Array(0):a.slice(Math.max(0,end-origin-15));
    return this.peak;
  }
}
// Same sliding-window limiter and Float32 rounding as the original whole-file pass.
class StreamLimiter {
  constructor(rate,level,peak){
    this.boostDb=level==='boost'?2:0;
    this.inputGain=peak>0?CEILING/peak*Math.pow(10,this.boostDb/20):1;
    this.look=Math.ceil(rate*(level==='boost'?.001:.005));
    this.release=Math.exp(-1/(rate*(level==='boost'?.005:.05)));
    this.capacity=this.look+2;this.samples=new Float32Array(this.capacity);this.deque=new Float64Array(this.capacity);
    this.head=0;this.tail=0;this.index=0;this.gain=1;this.minGain=1;this.peak=new PeakStream();
  }
  push(input,final=false){
    const first=this.index, end=first+input.length+(final?this.look:0),out=new Float32Array(Math.max(0,end-Math.max(first,this.look)));let count=0;
    for(;this.index<end;this.index++){
      const i=this.index,position=i%this.capacity;
      if(i<first+input.length){const value=Math.fround(input[i-first]*this.inputGain);this.samples[position]=value;
        while(this.tail>this.head&&Math.abs(this.samples[this.deque[(this.tail-1)%this.capacity]%this.capacity])<=Math.abs(value))this.tail--;
        this.deque[this.tail%this.capacity]=i;this.tail++;
      }
      const n=i-this.look;if(n<0)continue;
      while(this.tail>this.head&&this.deque[this.head%this.capacity]<n)this.head++;
      const peak=this.tail>this.head?Math.abs(this.samples[this.deque[this.head%this.capacity]%this.capacity]):0,required=peak>CEILING?CEILING/peak:1;
      this.gain=required<this.gain?required:Math.min(required,1-(1-this.gain)*this.release);this.minGain=Math.min(this.minGain,this.gain);
      if(this.tail>this.head&&this.deque[this.head%this.capacity]===n)this.head++;
      out[count++]=this.samples[n%this.capacity]*this.gain;
    }
    this.peak.push(out,final);return out;
  }
}
class StreamEncoder {
  constructor(rate,scales){this.encoder=new lamejs.Mp3Encoder(1,rate,320);this.scales=scales;this.tail=new Float32Array(0);}
  push(input,final=false){
    const pcm=new Float32Array(this.tail.length+input.length);pcm.set(this.tail);pcm.set(input,this.tail.length);
    const end=final?pcm.length:pcm.length-pcm.length%1152,parts=[];let size=0;
    for(let i=0;i<end;i+=1152){const samples=new Int16Array(Math.min(1152,end-i));
      for(let j=0;j<samples.length;j++){let v=pcm[i+j];for(const scale of this.scales)v=Math.fround(v*scale);samples[j]=Math.round(Math.max(-1,Math.min(1,v))*32767);}
      const bytes=this.encoder.encodeBuffer(samples);if(bytes.length){parts.push(new Uint8Array(bytes));size+=bytes.length;}
    }
    this.tail=pcm.slice(end);if(final){const bytes=this.encoder.flush();parts.push(new Uint8Array(bytes));size+=bytes.length;}
    const output=new Uint8Array(size);let offset=0;for(const part of parts){output.set(part,offset);offset+=part.length;}return output;
  }
}
// LAME emits MPEG-1 Layer III, 320 kbps at 48 kHz: 960-byte frames.
// A single WebCodecs decoder preserves the bit reservoir and peak across frames.
class StreamDecoder {
  constructor(){this.peak=new PeakStream();this.tail=new Uint8Array(0);this.frames=0;this.samples=0;this.error=null;
    this.decoder=new self.AudioDecoder({output:audio=>{try{if(audio.numberOfChannels!==1||audio.sampleRate!==48000)throw Error('Format MP3 décodé incorrect.');const pcm=new Float32Array(audio.numberOfFrames);audio.copyTo(pcm,{planeIndex:0,format:'f32-planar'});this.peak.push(pcm);this.samples+=pcm.length;}catch(error){this.error=error;}finally{audio.close();}},error:error=>{this.error=error;}});
    this.decoder.configure({codec:'mp3',sampleRate:48000,numberOfChannels:1});
  }
  async push(bytes,final=false){
    const a=new Uint8Array(this.tail.length+bytes.length);a.set(this.tail);a.set(bytes,this.tail.length);let i=0;
    for(;i+960<=a.length;i+=960){
      if(this.error)throw this.error;
      if(a[i]!==255||(a[i+1]&254)!==250||(a[i+2]&254)!==228)throw Error('Trame MP3 inattendue.');
      this.decoder.decode(new self.EncodedAudioChunk({type:'key',timestamp:this.frames++*24000,duration:24000,data:a.subarray(i,i+960)}));
      while(this.decoder.decodeQueueSize>64){if(this.error)throw this.error;await new Promise(resolve=>setTimeout(resolve,0));}
    }
    this.tail=a.slice(i);
    if(final){try{if(this.tail.length)throw Error('Trame MP3 incomplète.');await this.decoder.flush();if(this.error)throw this.error;if(!this.samples)throw Error('Vérification MP3 vide.');return {peak:this.peak.push(new Float32Array(0),true),duration:this.samples/48000};}finally{this.decoder.close();}}
    return null;
  }
}
let rendered=null,rate=48000,report=null,streamPeak=null,streamLimiter=null,streamEncoder=null,streamDecoder=null;
self.onmessage=async({data})=>{
  try {
    if(data.op==='streamAnalyzeStart'){streamPeak=new PeakStream();self.postMessage({});return;}
    if(data.op==='streamAnalyze'){const peak=streamPeak.push(data.pcm,!!data.final);self.postMessage({peak});return;}
    if(data.op==='streamLimitStart'){streamLimiter=new StreamLimiter(data.rate,data.level,data.peak);self.postMessage({gain:streamLimiter.inputGain,boostDb:streamLimiter.boostDb});return;}
    if(data.op==='streamLimit'){const pcm=streamLimiter.push(data.pcm,!!data.final);self.postMessage({pcm,minGain:streamLimiter.minGain,peak:streamLimiter.peak.peak},[pcm.buffer]);return;}
    if(data.op==='streamEncodeStart'){
      streamEncoder=new StreamEncoder(data.rate,data.scales);streamDecoder=null;
      if(self.AudioDecoder&&self.EncodedAudioChunk){let supported=false;try{supported=(await self.AudioDecoder.isConfigSupported({codec:'mp3',sampleRate:data.rate,numberOfChannels:1})).supported;}catch{}if(supported)streamDecoder=new StreamDecoder();}
      self.postMessage({streamVerification:!!streamDecoder});return;
    }
    if(data.op==='streamEncode'){const bytes=streamEncoder.push(data.pcm,!!data.final),decoded=streamDecoder?await streamDecoder.push(bytes,!!data.final):null;self.postMessage({bytes,decoded},[bytes.buffer]);return;}
    if(data.op==='peak') {self.postMessage({peak:truePeak(data.pcm)});return;}
    if(data.op==='limiterTest'){const result=limit(data.pcm,data.rate,data.ceiling);self.postMessage(result,[result.pcm.buffer]);return;}
    if(data.op==='prepare') {
      rate=data.rate;const input=data.pcm,peak=truePeak(input);
      // A bounded lift; shorter recovery keeps subsequent soft clicks from ducking.
      const boostDb=data.level==='boost'?2:0;
      const gain=peak>0?CEILING/peak*Math.pow(10,boostDb/20):1;
      for(let i=0;i<input.length;i++)input[i]*=gain;
      const limited=limit(input,rate,CEILING,data.level==='boost');rendered=limited.pcm;
      const limitedPeak=truePeak(rendered);
      if(limitedPeak>CEILING)for(let i=0;i<rendered.length;i++)rendered[i]*=CEILING/limitedPeak;
      report={level:data.level==='boost'?'boost':'original',boostDb,sourceTruePeak:peak,gainDb:20*Math.log10(gain),limiterMinGain:limited.minGain,preEncodingTruePeak:limitedPeak>CEILING?CEILING:limitedPeak};
    }
    if(!rendered)throw Error('Rendu audio absent.');
    const correction=data.correction||1;
    if(correction!==1){for(let i=0;i<rendered.length;i++)rendered[i]*=correction;report.gainDb+=20*Math.log10(correction);report.preEncodingTruePeak*=correction;}
    const bytes=encode(rendered,rate);self.postMessage({bytes,report},[bytes.buffer]);
  }catch(e){self.postMessage({error:e.message});}
};
