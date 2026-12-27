"""Exercise musical control options in the release WebView on disposable data."""
import json


def run_control_checks(api, android_sdk=None):
    js, wait, tap, nav, set_value, check, require = api

    def tempos():
        nav('metronome')
        tested=[]
        for first in range(2,1000,50):
            last=min(1000,first+50)
            rows=js('(()=>{const rows=[];for(let bpm='+str(first)+';bpm<'+str(last)+';bpm++){bpmSlider.value=String(bpm);bpmSlider.dispatchEvent(new Event("input",{bubbles:true}));const state={tempo,measure:measures[activeMeasureIndex].tempo,display:Number(bpmSlider.value)};if(Object.values(state).some(v=>v!==bpm))throw Error("Tempo mismatch "+JSON.stringify(state));rows.push(state)}return rows})()')
            tested.extend(rows)
        set_value('#bpmSlider',120,'input')
        return tested

    def metrics():
        nav('metronome')
        rows=js('''(()=>{
          const rows=[];
          for(const d of [2,4,8,16,32])for(let n=1;n<=20;n++){
            for(const [id,value] of [['activeNumerator',n],['activeDenominator',d]]){
              const e=document.getElementById(id);e.value=String(value);e.dispatchEvent(new Event('change',{bubbles:true}));
            }
            const m=measures[activeMeasureIndex];
            if(m.numerator!==n||m.denominator!==d||m.beatSubdivisions.length!==n||m.beatStates.length!==n)
              throw Error('Metric option failed '+n+'/'+d);
            rows.push({n,d,steps:measureTotalSteps(m)});
          }
          return rows;
        })()''')
        set_value('#activeNumerator',4);set_value('#activeDenominator',4)
        return {'combinations':rows}

    def subdivisions():
        nav('metronome')
        if js('document.querySelector("#workspaceMobileViews [data-pane=visu]")?.getBoundingClientRect().height>0'):tap('#workspaceMobileViews [data-pane=visu]')
        tap('.step[data-beat="0"]')
        bounds=js('(()=>{beatEditor.style.left=innerWidth+"px";beatEditor.style.right="auto";refreshBeatEditor();const r=beatEditor.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth}})()')
        require(bounds['left']>=0 and bounds['right']<=bounds['width'],'Beat editor reopened outside the phone viewport: '+str(bounds))
        rows=[]
        for division in range(1,9):
            set_value('#beatEditorDivision',division)
            state=js('({subdivision:measures[activeMeasureIndex].beatSubdivisions[0],pads:document.querySelectorAll("#beatEditorPads button").length,states:measures[activeMeasureIndex].beatStates[0]})')
            require(state['subdivision']==division and state['pads']==division,'Subdivision mismatch '+str(state))
            rows.append(state)
        set_value('#beatEditorDivision',1)
        before=js('measures[activeMeasureIndex].beatStates[0][0]');states=[]
        for index in range(4):
            tap('#beatEditorPads button')
            # Native input acknowledgement precedes the WebView click handler.
            # Observe the result of this one tap; never send a replacement tap.
            state=wait('measures[activeMeasureIndex].beatStates[0][0]',lambda value:value==(before+index+1)%4)
            require(state==(before+index+1)%4,'Accent cycle mismatch');states.append(state)
        tap('#beatEditor [aria-label="Fermer"]');wait('document.querySelector("#beatEditor").hidden')
        return {'subdivisions':rows,'accent_states':states,'immediate_popup_bounds':bounds}

    def volume():
        nav('metronome');rows=[]
        rows=js('(()=>{const rows=[];for(let value=0;value<=100;value++){volumeSlider.value=String(value);volumeSlider.dispatchEvent(new Event("input",{bubbles:true}));if(masterVolume!==1||volumeSlider.value!=="100"||!volumeSlider.disabled||volumeSlider.getBoundingClientRect().width!==0)throw Error("Master gain not fixed at 100%: "+value);rows.push({requested:value,gain:masterVolume})}return rows})()')
        set_value('#volumeSlider',100,'input')
        return rows

    def polyrhythms():
        nav('polyrhythm')
        # Each pair still dispatches both production change handlers and checks
        # the generated events. Yield between numerators instead of holding the
        # WebView JS task for all 361 expensive redraws (the probe has a 25 s deadline).
        rows=[]
        for n in range(2,21):
            batch=js('''(()=>{
              const rows=[],n='''+str(n)+''';
              for(let d=2;d<=20;d++){
                for(const [id,value] of [['polyNumerator',n],['polyDenominator',d]]){
                  const e=document.getElementById(id);e.value=String(value);e.dispatchEvent(new Event('change',{bubbles:true}));
                }
                const m=measures[activeMeasureIndex],events=getPolyEvents(m);
                if(m.numerator!==n||m.denominator!==d||events.filter(e=>e.outer).length!==n||events.filter(e=>e.inner).length!==d)
                  throw Error('Polyrhythm option failed '+n+':'+d);
                rows.push({n,d,events:events.length});
              }return rows;
            })()''')
            require([(r['n'],r['d']) for r in batch]==[(n,d) for d in range(2,21)],'Incomplete polyrhythm batch for numerator '+str(n))
            rows.extend(batch)
        require(len(rows)==361,'Missing polyrhythm combinations')
        set_value('#polyNumerator',5);set_value('#polyDenominator',4)
        tap('#playBtn');wait('isPlaying');tap('#playBtn');wait('!isPlaying')
        return {'ratios':rows,'play_stop':True}

    def training_curves():
        nav('training')
        if js('document.body.dataset.mobilePane!=="training"&&document.querySelector("#workspaceMobileViews [data-pane=training]")?.getBoundingClientRect().height>0'):
            tap('#workspaceMobileViews [data-pane=training]',ack=True)
            wait('document.body.dataset.mobilePane',lambda value:value=='training')
        curves=js('Array.from(document.querySelectorAll("[data-curve]")).map(e=>e.dataset.curve)')
        set_value('#trainStart',80);set_value('#trainEnd',140);set_value('#trainDuration',2);set_value('#trainDurationUnit','seconds')
        rows=[]
        midpoints={'linear-up':110,'linear-down':110,'linear-up-down':140,'linear-down-up':80,'round-up':125,'round-down':125,'round-up-down':140,'round-down-up':80,'exponential-up':91,'exponential-down':91,'inverse-up':127,'inverse-down':127}
        require(len(curves)==len(midpoints) and set(curves)==set(midpoints),'Expected all twelve distinct training curves: '+str(curves))

        def select_curve(curve):
            # OS dispatch is not confirmation of the DOM handler (or <details>
            # default toggle). Require one trusted click on each control and
            # observe the actual selection and closed menu before measuring.
            tap('.training-curve-select > summary',ack=True)
            wait('document.querySelector(".training-curve-select").open')
            tap('[data-curve='+json.dumps(curve)+']',ack=True)
            state=wait('({curve:RENAX_TRAINING.editState.curve,open:document.querySelector(".training-curve-select").open,pressed:Array.from(document.querySelectorAll("[data-curve][aria-pressed=true]")).map(e=>e.dataset.curve)})',
                       lambda value:value['curve']==curve and not value['open'] and value['pressed']==[curve])
            require(state['curve']==curve,'Wrong selected curve: expected '+curve+', got '+str(state))

        for curve in curves:
            select_curve(curve)
            values=js('(()=>{const run=RENAX_TRAINING.prepare(80,140,2,"up");return [0,1000,2000].map(t=>RENAX_TRAINING.at(run,t))})()')
            require(all(80<=x['bpm']<=140 for x in values) and values[-1]['done'],'Invalid tempo trajectory')
            require(values[1]['bpm']==midpoints[curve],'Curve midpoint mismatch '+curve)
            rows.append({'curve':curve,'trajectory':values})
        select_curve('linear-up')
        tap('#trainBtn');wait('isPlaying&&training.active');wait('({done:!isPlaying&&!training.engaged,clock:audioCtx?.currentTime,state:audioCtx?.state,start:training.audioStartTime})',lambda x:x['done'],timeout=30)
        return {'curves':rows,'real_two_second_training_completed':True}

    def training_steps():
        rows=[]
        for direction,target in [('up',84),('down',76)]:
            nav('training')
            if js('document.body.dataset.mobilePane!=="training"&&document.querySelector("#workspaceMobileViews [data-pane=training]")?.getBoundingClientRect().height>0'):tap('#workspaceMobileViews [data-pane=training]')
            tap('#trainingMode-steps');tap('#dirToggle [data-dir='+json.dumps(direction)+']')
            for selector,value in [('#trainStart',80),('#trainStep',4),('#trainInterval',1),('#trainIntervalUnit','seconds')]:set_value(selector,value)
            tap('#trainBtn');wait('isPlaying&&training.active')
            observed=wait('({tempo,clock:audioCtx?.currentTime,state:audioCtx?.state,start:training.audioStartTime})',lambda x:(x['tempo']>=target if direction=='up' else x['tempo']<=target) and abs(x['tempo']-80)%4==0,timeout=30)
            selector=js('(()=>{for(const id of ["trainBtn","trainingVisualBtn"]){const e=document.getElementById(id);if(e&&e.getBoundingClientRect().height>0)return "#"+id}throw Error("Training stop unavailable")})()')
            tap(selector);wait('!isPlaying&&!training.engaged')
            rows.append({'direction':direction,'first_step_bpm':target,'observed_bpm':observed['tempo'],'step':4,'interval_seconds':1,'stopped':True})
        nav('training')
        if js('document.body.dataset.mobilePane!=="training"&&document.querySelector("#workspaceMobileViews [data-pane=training]")?.getBoundingClientRect().height>0'):tap('#workspaceMobileViews [data-pane=training]')
        tap('#trainingMode-progressive')
        return rows

    for name,fn in [
        ('tempo_range_and_boundaries',tempos),
        ('all_100_metric_options',metrics),
        ('all_subdivisions_and_four_accent_states',subdivisions),
        ('volume_controls_zero_to_full',volume),
        ('all_361_polyrhythm_ratios',polyrhythms),
        ('all_twelve_training_curves_and_end_stop',training_curves),
        ('training_steps_up_and_down_real_clock',training_steps),
    ]:
        if android_sdk=='36' and name in ('all_twelve_training_curves_and_end_stop','training_steps_up_and_down_real_clock'):
            check(name,lambda: {'unsupported':'Headless API 36 AudioContext clock does not advance; timed training is covered on API 34 and 35'})
        else:
            check(name,fn)
