'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../metronome-transport.js'), 'utf8');
const pick = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const functions = pick('    function scheduler() {', '    function scheduleVisualUpdate(') + '\n' + pick('    function schedulerPolyrhythm() {', "    document.addEventListener('visibilitychange'");
const context=vm.createContext({console});
vm.runInContext(`let appMode='metronome',playingMeasureIndex=0,currentStepInMeasure=0,polyEventIndex=0,sequenceRepeatIndex=0n,parallelBlock=null,nextNoteTime=.5,timerID;
const audioCtx={currentTime:3,createGain:()=>({gain:{},connect(){}})},scheduleAheadTime=.1,lookahead=25,window={},document={body:{dataset:{workspace:'metronome'}},hidden:false},training={active:false,engaged:false},currentBank='clic',masterVolume=1,BANK_GAINS={clic:1},VOICE_MAX_ATTACK_SECONDS=.262;
const calls=[],visuals=[],polyCalls=[],polyVisuals=[];const SOUND_BANKS={clic:{play:(out,time)=>polyCalls.push(time)}};
const scheduledMeasureLayouts=new WeakMap(),measures=[{numerator:4,denominator:4,tempo:120,beatStates:[[3],[1],[1],[1]],beatSubdivisions:[1,1,1,1],polyVoices:[{states:[[3],[1],[1],[1]]}]}];
let sequencePlaybackEnding=false,pendingSequencePhaseEvents=[];const flushSequencePhaseEvents=()=>{},getSchedulingMeasure=m=>m,measureTotalSteps=()=>4,getBeatAndSub=(m,s)=>({beat:s,subIndex:0}),getEffectiveTempo=m=>m.tempo,getStepDurationMs=(tempo,d,sub)=>60000/tempo*4/d/sub,getVoiceGroupSize=()=>1,sequencePhaseEvent=(m,g,b,s,sub,t,time)=>({time,audible:true}),isSilentCycleAudible=()=>true,isOtherStrongBeat=()=>false,playClick=(state,time)=>calls.push(time),scheduleVisualUpdate=(m,s,time)=>visuals.push(time),advanceScheduledMeasure=()=>{playingMeasureIndex=0;currentStepInMeasure=0;return false;},schedulerSafely=()=>{},setTimeout=()=>0;
const performance={now:()=>0},getPolyEvents=()=>[0,.25,.5,.75].map((u,beat)=>({u,outer:true,hits:[{voice:0,beat,sub:0}]})),polyBankForVoice=()=> 'clic',getAudioMixDestination=()=>({}),getVoiceMixDestination=()=>({}),schedulePolyVisualUpdate=(m,e,t)=>polyVisuals.push(t),loopedMeasure=null;
${functions}
scheduler();const next=nextNoteTime,step=currentStepInMeasure;appMode='polyrhythm';nextNoteTime=.5;playingMeasureIndex=0;polyEventIndex=0;schedulerPolyrhythm();globalThis.result={calls:calls.slice(),visuals:visuals.slice(),next,step,polyCalls,polyVisuals,polyNext:nextNoteTime};
// Simulate a hidden Android WebView servicing the JS scheduler only once a
// second. A 100 ms foreground buffer drops beats under these callbacks.
function runBackground(native,hidden,workspace){
  appMode='metronome';playingMeasureIndex=0;currentStepInMeasure=0;nextNoteTime=.05;
  audioCtx.currentTime=0;calls.length=0;document.hidden=hidden;document.body.dataset.workspace=workspace;
  if(native)window.__renaxNativeSave={};else delete window.__renaxNativeSave;
  for(const time of [0,1.02,2.1,3.01]){audioCtx.currentTime=time;scheduler();}
  const queued=calls.slice(),end=nextNoteTime;document.hidden=false;
  audioCtx.currentTime=end-.05;scheduler();
  return {queued,next:nextNoteTime,afterResume:calls.slice(queued.length)};
}
globalThis.background=runBackground(true,true,'metronome');
globalThis.webHidden=runBackground(false,true,'metronome');
globalThis.nativeVisible=runBackground(true,false,'metronome');
globalThis.trackHidden=runBackground(true,true,'tracks');`,context);
const result=JSON.parse(JSON.stringify(context.result));
assert.deepEqual(result.calls,[3]);assert.deepEqual(result.visuals,[3]);assert.equal(result.next,3.5);assert.equal(result.step,2);
assert.deepEqual(result.polyCalls,[3,3.5]);assert.deepEqual(result.polyVisuals,[3,3.5]);assert.equal(result.polyNext,4);
console.log('PASS expired beats discarded, next beat and musical phase unchanged in metronome and polyrhythm');

// Preserve all rhythmic coordinates, including the first beat after resume.
const expected=Array.from({length:10},(_,i)=>.05+i*.5);
assert.equal(context.background.queued.length,expected.length);
context.background.queued.forEach((time,i)=>assert(Math.abs(time-expected[i])<1e-10));
assert.equal(context.background.afterResume.length,1);
assert(Math.abs(context.background.afterResume[0]-5.05)<1e-10);
assert(Math.abs(context.background.next-5.55)<1e-10);
for(const control of [context.webHidden,context.nativeVisible,context.trackHidden]){
  assert(control.queued.length<expected.length,'Foreground, ordinary Web and Track scheduling must retain the existing lookahead');
  assert(control.queued.length<=4);
}
console.log('PASS native hidden Metronome bounded scheduling survives batched timer callbacks; foreground, Web and Track unchanged');
