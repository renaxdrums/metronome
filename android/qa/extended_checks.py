"""Native WebView checks for editing, transport rules and every exposed preference."""
import json, time, sys


def run_extended_checks(api, api_request, type_ascii):
    js, wait, tap, nav, set_value, check, require = api

    def text_button(root, text):
        selector=js('''(()=>{const root=document.querySelector('''+json.dumps(root)+''');if(!root)throw Error('Missing action container');const rows=[...root.querySelectorAll('button,[role=menuitem]')].filter(e=>e.textContent.trim()==='''+json.dumps(text)+'''&&!e.hidden&&getComputedStyle(e).visibility!=='hidden');if(rows.length!==1)throw Error('Expected one action '+'''+json.dumps(text)+'''+', found '+rows.length);rows[0].dataset.qaAction='active';return '[data-qa-action=active]'})()''')
        try:tap(selector)
        finally:js('(()=>{document.querySelectorAll("[data-qa-action]").forEach(e=>e.removeAttribute("data-qa-action"));return true})()')

    def modal(value=None):
        wait('!!document.querySelector("dialog[open] .song-confirm-accept")')
        if value is not None:require(set_value('dialog[open] input',value,'input')==str(value),'Dialog input did not retain the requested value')
        # Preserve the expected input across asynchronous native IME layout.
        # The probe requires exactly one trusted click, never retries a tap.
        tap('dialog[open] .song-confirm-accept',ack=True,dialog_value=value)
        wait('!document.querySelector("dialog[open]")')

    def seed_tracks():
        return js('''(()=>{const original=JSON.parse(JSON.stringify(RENAX_SONGS.library));const make=(id)=>({id,name:id,sections:[{id:'block-'+id,label:'Intro',count:1,measure:createMeasure(4,4,240)}]});RENAX_SONGS.replaceLibrary({version:1,activeProfile:'qa-empty',profiles:[{id:'qa-empty',name:'Vide QA',songs:[]},{id:'qa-first',name:'Playlist QA',songs:[make('Track QA A'),make('Track QA B')]},{id:'qa-next',name:'Autre QA',songs:[make('Track QA C')]}]},true);RENAX_SONGS.restoreNavigation({pane:'songs',view:'playlists',profile:'qa-empty',song:null});return original})()''')

    def restore_tracks(original):
        js('(()=>{stopMetronome();RENAX_SONGS.replaceLibrary('+json.dumps(original)+''',true);RENAX_SONGS.restoreNavigation({pane:'songs',view:'playlist',profile:RENAX_SONGS.library.activeProfile,song:null});return true})()''')

    def tap_tempo():
        nav('metronome')
        js('(()=>{window.__qaTapTimes=[];window.__qaTapStart=()=>{window.__qaTapBefore=performance.now()};window.__qaTapListener=event=>__qaTapTimes.push({before:__qaTapBefore,processed:tapTimes.at(-1),after:performance.now(),trusted:event.isTrusted});tapBtn.addEventListener("click",__qaTapStart,true);tapBtn.addEventListener("click",__qaTapListener);return true})()')
        try:
            api_request('tapCss',selector='#tapBtn',count=4,intervalMs=250)
            wait('__qaTapTimes.length',lambda x:x==4)
            state=js('({times:__qaTapTimes,bpm:tempo,measure:measures[activeMeasureIndex].tempo,retained:tapTimes.slice()})')
            # Native gestures can exceed the app's two-second reset on a busy emulator.
            # Bound the app's processing time by listeners before/after its handler.
            # A busy UI can legitimately spend more than 5 ms inside that handler.
            require(all(event['trusted'] and event['before']<=event['processed']<=event['after'] for event in state['times']),'Tap was not processed during its trusted native click: '+str(state))
            # Derive the last uninterrupted series from processing times, not its BPM.
            retained=[]
            for event in state['times']:
                instant=event['processed']
                if retained and instant-retained[-1]>=2000:retained=[]
                retained.append(instant)
            require(len(retained)>=2,'Emulator too slow to retain two Tap events: '+str(state))
            require(state['retained']==retained,'Tap history does not match captured events and the two-second reset: '+str(state))
            expected=round(60000/((retained[-1]-retained[0])/(len(retained)-1)))
            require(len(state['times'])==4 and abs(state['bpm']-expected)<=1 and state['measure']==state['bpm'],'Tap tempo differs from the real tap intervals: '+str(state)+'; expected='+str(expected))
            return {'four_native_taps':True,'measured_bpm':expected,'applied_bpm':state['bpm']}
        finally:
            js('(()=>{tapBtn.removeEventListener("click",__qaTapStart,true);tapBtn.removeEventListener("click",__qaTapListener);return true})()');set_value('#bpmSlider',120,'input')

    def step_limits():
        nav('metronome');rows=[]
        for bpm,button,expected in [(2,'tempoDecrease',2),(2,'tempoIncrease',3),(999,'tempoIncrease',999),(999,'tempoDecrease',998)]:
            set_value('#bpmSlider',bpm,'input')
            disabled=js('document.querySelector('+json.dumps('#'+button)+').disabled')
            if disabled:require(expected==bpm,'Valid stepper action is disabled')
            else:tap('#'+button)
            value=wait('tempo',lambda x:x==expected);require(value==expected,'Tempo boundary button failed: '+str({'from':bpm,'button':button,'actual':value,'expected':expected}));rows.append({'from':bpm,'button':button,'result':value})
        set_value('#bpmSlider',120,'input');return rows

    def volume_output():
        nav('metronome');set_value('#soundBank','clic');set_value('#bpmSlider',240,'input');tap('#playBtn');wait('isPlaying')
        # Observe the existing mix without creating an additional QA-only audio sink.
        # The all-bank signal check uses the same unconnected-output analyser.
        js('(()=>{window.__qaVolumeAnalyser=audioCtx.createAnalyser();__qaVolumeAnalyser.fftSize=4096;getAudioMixDestination(audioCtx).connect(__qaVolumeAnalyser);window.__qaVolumeEvents=[];window.__qaVolumeClick=playClick;playClick=function(...args){__qaVolumeEvents.push({volume:masterVolume,bank:currentBank,time:args[1]});return __qaVolumeClick(...args)};return true})()')
        peaks=[]
        try:
            for value in [0,100]:
                set_value('#volumeSlider',value,'input')
                js('(()=>{window.__qaVolumePeak=null;const data=new Float32Array(__qaVolumeAnalyser.fftSize),start=performance.now();let peak=0;const timer=setInterval(()=>{__qaVolumeAnalyser.getFloatTimeDomainData(data);if(performance.now()-start>300)for(const x of data)peak=Math.max(peak,Math.abs(x));if(performance.now()-start>900){clearInterval(timer);__qaVolumePeak=peak}},20);return true})()')
                peak=wait('window.__qaVolumePeak',lambda x:x is not None);peaks.append({'volume':value,'peak':peak})
            require(all(peak['peak']>1e-5 for peak in peaks) and all(event['volume']==1 for event in js('__qaVolumeEvents')),'Fixed master gain must remain audible, including legacy volume input: '+str(peaks)+'; events='+str(js('__qaVolumeEvents')))
            require(js('isPlaying'),'Playback stopped unexpectedly during the fixed-gain check')
            # Keep the measured graph intact until the trusted native Stop.
            tap('#playBtn');wait('!isPlaying')
            return peaks
        finally:
            failed=sys.exc_info()[0] is not None
            try:
                # Only cleanup may stop directly after a failed native gesture;
                # the original failure is still raised and recorded by check().
                js('(()=>{try{if(isPlaying)stopMetronome()}finally{playClick=__qaVolumeClick;getAudioMixDestination(audioCtx).disconnect(__qaVolumeAnalyser);__qaVolumeAnalyser.disconnect()}return true})()');set_value('#bpmSlider',120,'input');set_value('#volumeSlider',100,'input')
            except Exception as error:
                if not failed:raise
                print('Fixed-gain cleanup also failed: '+str(error),flush=True)

    def reset_undo():
        nav('metronome');set_value('#bpmSlider',126,'input');time.sleep(.35);set_value('#bpmSlider',174,'input');time.sleep(.35)
        tap('#undoBtn');wait('tempo',lambda x:x==126);require(js('masterVolume')==1,'Undo must preserve fixed master gain')
        set_value('#activeNumerator',7);set_value('#activeDenominator',8);set_value('#measureCount',2)
        tap('#panicBtn');state=js('({playing:isPlaying,count:measures.length,n:measures[0].numerator,d:measures[0].denominator})')
        require(state=={'playing':False,'count':1,'n':4,'d':4},'Reset did not restore one 4/4 measure')
        set_value('#volumeSlider',100,'input');return {'undo_restored_tempo':126,'reset':state}

    def ensure_silent_controls():
        # Sequencer shows these controls directly. The optional collapse button
        # is deliberately hidden outside Training by the existing theme CSS.
        inspection = '''(()=>{
          const section=document.querySelector(".silent-section");
          const shown=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
          return {section:shown(section),toggle:shown(document.getElementById("silentToggle")),
            settings:shown(document.getElementById("silentSettings")),
            expand:shown(section?.querySelector(".silent-collapse"))};
        })()'''
        state=js(inspection)
        require(state['section'],'Silent measures panel is not visible in Sequencer: '+str(state))
        if not (state['toggle'] and state['settings']):
            require(state['expand'],'Silent measures controls have no visible way to expand: '+str(state))
            tap('.silent-collapse')
            state=js(inspection)
        require(state['toggle'] and state['settings'],'Silent measures controls are not visible: '+str(state))

    def silent_options():
        nav('training')
        require(js('document.querySelector(".silent-section").hidden'),'Silent measures still appear in Training')
        nav('sequence')
        if js('document.body.dataset.mobilePane!=="seq"'):tap('#workspaceMobileViews [data-pane=seq]')
        require(not js('document.querySelector(".silent-section").hidden'),'Silent measures are absent from Sequencer')
        if not js('silentModeEnabled'):tap('#silentToggle')
        ensure_silent_controls()
        rows=[]
        for selector,field,start in [('#clickMeasureCount','clickMeasures',1),('#silentMeasureCount','silentMeasures',0)]:
            for value in range(start,33):
                set_value(selector,value);require(js(field)==value,'Silent cycle option failed');rows.append({'field':field,'value':value})
        set_value('#clickMeasureCount',1);set_value('#silentMeasureCount',1);tap('#silentToggle');require(not js('silentModeEnabled'),'Silent mode did not turn off')
        return {'enabled_and_disabled':True,'all_click_and_silent_counts':rows}

    def score_editor():
        nav('metronome');tap('#scorePartitionBtn')
        wait('RENAX_SCORE.enabled&&!!document.querySelector("#rhythmScore svg")',timeout=30)
        before=js('RENAX_SCORE.snapshot');require(before['font']=='Bravura' and before['notes']>0,'Missing notation')
        tap('#scoreEditBtn');wait('!document.querySelector("#rhythmEditor").hidden')
        set_value('#activeNumerator',7);set_value('#activeDenominator',8)
        wait('document.querySelectorAll("#rhythmEditor .score-group-tools select").length',lambda x:x==3)
        groups=js('Array.from(document.querySelectorAll("#rhythmEditor .score-group-tools select")).map(e=>Number(e.value))');require(groups==[2,2,3],'Wrong default 7/8 grouping')
        tap('#scoreGroupingToggle');require(js('document.querySelector("#scoreGroupingToggle").getAttribute("aria-pressed")')=='true','Free grouping did not enable')
        tap('#scoreGroupingToggle');tap('#scoreEditBtn');tap('#scoreMetronomeBtn');require(not js('RENAX_SCORE.enabled'),'Circular view did not restore')
        set_value('#activeNumerator',4);set_value('#activeDenominator',4)
        return {'notation':before,'grouping_7_8':groups,'free_grouping_toggle':True,'circular_view_restored':True}

    def preferences_and_bluetooth():
        nav('metronome');tap('#index2SettingsBtn');wait('document.querySelector("#index2SettingsBtn").getAttribute("aria-expanded")',lambda x:x=='true')
        for state in [True,False]:
            if js('document.querySelector("#bluetoothHeadphones").checked')!=state:tap('#bluetoothHeadphones')
            require(js('RENAX_PLAYBACK.delayMs({outputLatency:0,baseLatency:0})')==(200 if state else 0),'Bluetooth visual correction mismatch')
            require(js('localStorage.getItem("renax.bluetoothHeadphones.v1")')==str(state).lower(),'Bluetooth preference not persisted')
        tap('#index2SettingsBtn');wait('document.querySelector("#index2SettingsBtn").getAttribute("aria-expanded")',lambda x:x=='false')
        return {'bluetooth_manual_ms':[200,0],'setting_persisted':True,'gear_opens_and_closes':True}

    def observe_track_transport(expected):
        # The fixture lasts one second at 240 BPM. Native tap acknowledgement
        # and host polling can return after the complete song on a busy emulator.
        # Observe transitions inside the WebView BEFORE the one native gesture;
        # never simulate playback, retry taps, or infer success from a final state.
        js('''(()=>{
          if(isPlaying)throw Error("Track transport must start stopped");
          const q={states:[],clicks:[]};
          q.sample=()=>{
            const n=RENAX_SONGS.navigation;
            const state={playing:!!isPlaying,profile:n.profile,song:n.song};
            const last=q.states.at(-1);
            if(!last||last.playing!==state.playing||last.profile!==state.profile||last.song!==state.song)
              q.states.push({...state,t:performance.now()});
          };
          q.listener=e=>{
            if(e.target.closest?.("#playBtn")) {
              q.clicks.push({trusted:e.isTrusted,t:performance.now()});
              q.sample();
            }
          };
          document.addEventListener("click",q.listener,true);
          q.sample();q.timer=setInterval(q.sample,20);
          window.__qaTrackTransport=q;return true;
        })()''')
        snapshot='(()=>{const q=window.__qaTrackTransport;q.sample();return {states:q.states,clicks:q.clicks}})()'
        def played(state):
            tracks=[]
            for event in state['states']:
                if event['playing']:
                    ident=(event['profile'],event['song'])
                    if not tracks or tracks[-1]!=ident:tracks.append(ident)
            return tracks
        expected_tracks=[('qa-first',song) for song in expected]
        try:
            tap('#playBtn')
            wait(snapshot,lambda state:bool(played(state)),timeout=20)
            observed=wait(snapshot,lambda state:len(played(state))>=len(expected_tracks) and not state['states'][-1]['playing'],timeout=20)
            require(played(observed)==expected_tracks,'Track playback order/profile mismatch: '+str(observed))
            require(len(observed['clicks'])==1 and observed['clicks'][0]['trusted'],'Expected exactly one trusted Play click: '+str(observed))
            return observed
        except Exception as error:
            try: detail=js(snapshot)
            except Exception as nested: detail=str(nested)
            raise AssertionError(str(error)+'; track transport trace='+str(detail)) from error
        finally:
            js('(()=>{const q=window.__qaTrackTransport;if(q){clearInterval(q.timer);document.removeEventListener("click",q.listener,true);delete window.__qaTrackTransport}return true})()')

    def playlist_transport():
        nav('tracks');original=seed_tracks()
        try:
            first=observe_track_transport(['Track QA A'])
            require(js('RENAX_SONGS.navigation.profile')=='qa-first','Playback chose wrong first nonempty playlist')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs.every(s=>s.chainNext!==true)'),'Chaining should be off initially for every song')
            tap('.song-playlist-card[data-song-id="Track QA B"] .song-open');selected=observe_track_transport(['Track QA B'])
            # Chaining is a per-song detail control, not the removed playlist toggle.
            js('RENAX_SONGS.restoreNavigation({pane:"songs",view:"detail",profile:"qa-first",song:"Track QA A"})')
            require(js('document.querySelector(".song-next-toggle").getAttribute("aria-pressed")')=='false','First song chaining should be off')
            tap('.song-next-toggle')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].chainNext===true'),'First song chaining was not saved')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[1].chainNext!==true'),'Chaining leaked to the second song')
            chained=observe_track_transport(['Track QA A','Track QA B'])
            require(js('RENAX_SONGS.navigation.profile')=='qa-first','Playback crossed into a different playlist')
            return {'first_nonempty_playlist':True,'selected_track':True,'default_end_stop':True,'optional_chain_within_playlist_only':True,'transport_traces':[first,selected,chained]}
        finally:restore_tracks(original)

    def empty_track():
        nav('tracks');original=seed_tracks()
        try:
            js('RENAX_SONGS.replaceLibrary({version:1,activeProfile:"only-empty",profiles:[{id:"only-empty",name:"Vide",songs:[]}]},true)')
            require(js('document.querySelector("#playBtn").hidden&&getComputedStyle(document.querySelector("#playBtn")).display==="none"'),'Empty Track still shows a play button')
            js('startMetronome()');require(not js('isPlaying'),'Empty track workspace started another mode')
            return {'empty_playlist_keeps_transport_stopped':True,'empty_track_play_button_hidden':True}
        finally:restore_tracks(original)

    def track_actions():
        nav('tracks');original=seed_tracks()
        try:
            js('RENAX_SONGS.restoreNavigation({pane:"songs",view:"playlist",profile:"qa-first",song:null})')
            tap('.song-playlist-card .song-more[aria-haspopup=menu]');text_button('.song-playlist-card .song-more-menu','Renommer');modal('Renommé QA')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].name')=='Renommé QA','Rename failed')
            tap('.song-playlist-card .song-more[aria-haspopup=menu]');text_button('.song-playlist-card .song-more-menu','Dupliquer')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs.length')==3,'Duplicate failed')
            tap('.song-playlist-card .song-more[aria-haspopup=menu]');text_button('.song-playlist-card .song-more-menu','Supprimer');modal()
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs.length')==2,'Delete failed')
            return {'rename':True,'duplicate':True,'delete_confirmation':True}
        finally:restore_tracks(original)

    def section_actions():
        nav('tracks');original=seed_tracks()
        try:
            js('RENAX_SONGS.restoreNavigation({pane:"songs",view:"detail",profile:"qa-first",song:"Track QA A"})')
            tap('.song-section .song-block-header')
            fields=js('Array.from(document.querySelectorAll(".song-section .song-block-controls select")).map(e=>({label:e.getAttribute("aria-label"),value:e.value}))')
            require(len(fields)>=2,'Section controls absent')
            set_value('.song-section .song-block-controls select',2)
            set_value('.song-section .song-block-controls label:nth-child(2) select','custom');modal('120')
            tap('.song-ramp-toggle input')
            set_value('.song-ramp-target select','custom');modal('180')
            s=js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].sections[0]')
            require(s['count']==2 and s['measure']['tempo']==120 and s['tempoRamp']['enabled'] and s['tempoRamp']['endTempo']==180,'Section count/tempo/ramp failed')
            tap('.song-section .song-more[aria-haspopup=menu]');text_button('.song-section .song-more-menu','Dupliquer')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].sections.length')==2,'Block duplication failed')
            tap('.song-section .song-more[aria-haspopup=menu]');text_button('.song-section .song-more-menu','Supprimer')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].sections.length')==1,'Block removal failed')
            tap('[aria-label="Ajouter un décompte"]')
            count_in=js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].countIn');require(count_in['count']==1,'Count-in missing')
            tap('[aria-label="Actions du décompte"]');text_button('.song-count-in .song-more-menu','Supprimer')
            require(not js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].countIn'),'Count-in removal failed')
            return {'measure_count':2,'tempo':120,'ramp_end':180,'duplicate_delete_block':True,'add_delete_count_in':True}
        finally:restore_tracks(original)

    def multi_confirm(value=None):
        wait('!!document.querySelector(".multi-modal")')
        if value is not None:set_value('.multi-modal input',value,'input')
        text_button('.multi-modal-actions','Valider');wait('!document.querySelector(".multi-modal")')

    def sequence_actions():
        nav('sequence');rows=[]
        for value in range(1,9):
            set_value('#measureCount',value);require(js('measures.length')==value,'Sequence measure count failed');rows.append(value)
        require(js('document.querySelector("#sequenceAddMeasure").disabled'),'Ninth measure was not prevented')
        set_value('#measureCount',1)
        tap('#measureList .sequence-more summary');text_button('#measureList .sequence-more-actions','Dupliquer');wait('measures.length',lambda x:x==2)
        tap('#measureList .sequence-more summary');text_button('#measureList .sequence-more-actions','Renommer')
        wait('document.activeElement===document.querySelector(".multi-modal input")')
        type_ascii('Mesure QA')
        wait('document.querySelector(".multi-modal input").value',lambda value:value=='Mesure QA')
        multi_confirm()
        # The modal closes before its awaited rename continuation updates the model.
        # Require both persisted measure data and the rendered card to agree.
        renamed=wait('({names:measures.map(m=>m.name||""),labels:[...document.querySelectorAll("#measureList .measure-num")].map(e=>e.textContent.trim())})',lambda s:s['names'][0]=='Mesure QA' and s['labels'][0]=='Mesure QA',timeout=6)
        require(renamed['names'][0]=='Mesure QA' and renamed['labels'][0]=='Mesure QA','Sequence rename did not persist and render: '+str(renamed))
        tap('#measureList .sequence-more summary');text_button('#measureList .sequence-more-actions','Supprimer');wait('measures.length',lambda x:x==1)
        tap('#measureList .sequence-preview-play');wait('isPlaying&&loopedMeasure===measures[0]')
        tap('#measureList .sequence-preview-play');wait('!isPlaying')
        return {'all_measure_counts':rows,'limit_eight':True,'duplicate_rename_delete':True,'isolated_measure_play_stop':True}

    def multi_actions():
        nav('multi')
        if js('!document.querySelector("#multiPresetLibrary").hidden'):tap('#multiPresetLibrary > button')
        set_value('#multiControls .multi-preset-name','Ensemble QA','input')
        set_value('#multiControls .multi-preset-name','Ensemble QA','change')
        tap('#multiControls .multi-add')
        count=js('document.querySelectorAll("#multiTracks .multi-track").length')
        tap('#multiTracks .multi-mute');require(js('document.querySelector("#multiTracks .multi-mute").getAttribute("aria-pressed")')=='true','Track mute failed')
        tap('#multiTracks .multi-mute');tap('#multiTracks .multi-solo');wait('isPlaying&&!!RENAX_MULTI.solo');tap('#playBtn');wait('!isPlaying&&!RENAX_MULTI.solo')
        tap('#multiTracks .multi-more summary');text_button('#multiTracks .multi-actions','Dupliquer');wait('document.querySelectorAll("#multiTracks .multi-track").length',lambda x:x==count+1)
        tap('#multiTracks .multi-more summary');text_button('#multiTracks .multi-actions','Renommer');multi_confirm('Piste QA')
        require(js('document.querySelector("#multiTracks .multi-track-name").textContent')=='Piste QA','Track rename failed')
        set_value('#multiTracks .multi-bank-row select','voiceFemale')
        wait('JSON.parse(localStorage.getItem("renax.multimetro.v1")).tracks[0].bank',lambda x:x=='voiceFemale')
        tap('#multiTracks .multi-more summary');text_button('#multiTracks .multi-actions','Supprimer');wait('document.querySelectorAll("#multiTracks .multi-track").length',lambda x:x==count)
        selected=js('JSON.parse(localStorage.getItem("renax.multimetro.v1")).selectedPreset')
        tap('#multiControls .song-back')
        selector='#multiPresetLibrary [data-preset-id='+json.dumps(selected)+']'
        tap(selector+' .multi-more summary');text_button(selector+' .multi-actions','Renommer');multi_confirm('Ensemble QA renommé')
        require(js('JSON.parse(localStorage.getItem("renax.multimetro.v1")).presets.find(p=>p.id==='+json.dumps(selected)+').name')=='Ensemble QA renommé','Preset rename did not persist')
        before=js('JSON.parse(localStorage.getItem("renax.multimetro.v1")).presets.length')
        tap(selector+' .multi-more summary');text_button(selector+' .multi-actions','Dupliquer')
        require(js('JSON.parse(localStorage.getItem("renax.multimetro.v1")).presets.length')==before+1,'Preset duplicate failed')
        tap(selector+' .multi-more summary');text_button(selector+' .multi-actions','Supprimer');multi_confirm()
        require(js('JSON.parse(localStorage.getItem("renax.multimetro.v1")).presets.length')==before,'Preset delete failed')
        tap('#multiPresetLibrary > button')
        return {'mute_and_unmute':True,'solo_transport':True,'track_duplicate_rename_delete':True,'per_track_bank_persisted':True,'preset_rename_duplicate_delete':True}

    def playlist_actions():
        nav('tracks');original=seed_tracks()
        try:
            tap('.playlist-create');modal('Nouvelle QA')
            require(js('RENAX_SONGS.library.profiles.length')==4,'Playlist creation failed')
            js('RENAX_SONGS.restoreNavigation({pane:"songs",view:"playlists",profile:RENAX_SONGS.library.activeProfile,song:null})')
            root='.playlist-list > div:last-child'
            tap(root+' .song-more[aria-haspopup=menu]');text_button(root+' .song-more-menu','Renommer');modal('Playlist renommée QA')
            require(js('RENAX_SONGS.library.profiles.at(-1).name')=='Playlist renommée QA','Playlist rename failed')
            tap(root+' .song-more[aria-haspopup=menu]');text_button(root+' .song-more-menu','Supprimer');modal()
            require(js('RENAX_SONGS.library.profiles.length')==3,'Playlist deletion failed')
            return {'create':True,'rename':True,'delete_with_confirmation':True}
        finally:restore_tracks(original)

    def copy_move_track():
        nav('tracks');original=seed_tracks()
        try:
            js('RENAX_SONGS.restoreNavigation({pane:"songs",view:"playlist",profile:"qa-first",song:null})')
            tap('.song-playlist-card .song-more[aria-haspopup=menu]');text_button('.song-playlist-card .song-more-menu','Copier vers…')
            wait('!!document.querySelector("dialog[open] select")');set_value('dialog[open] select','qa-next');modal()
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-next").songs.length')==2,'Track copy failed')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs.length')==2,'Copy removed source track')
            tap('.song-playlist-card .song-more[aria-haspopup=menu]');text_button('.song-playlist-card .song-more-menu','Déplacer vers…')
            wait('!!document.querySelector("dialog[open] select")');set_value('dialog[open] select','qa-next');modal()
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-next").songs.length')==3,'Track move did not add destination')
            require(js('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs.length')==1,'Track move retained source')
            return {'copy_preserves_source':True,'move_removes_source_and_adds_destination':True}
        finally:restore_tracks(original)

    def native_reorder():
        nav('tracks');original=seed_tracks()
        try:
            js('RENAX_SONGS.restoreNavigation({pane:"songs",view:"playlist",profile:"qa-first",song:null})')
            if js('document.body.dataset.mobilePane!=="seq"'):tap('#workspaceMobileViews [data-pane=seq]')
            api_request('dragCss',source='.song-playlist-card[data-song-id="Track QA A"] .song-open',target='.song-playlist-card[data-song-id="Track QA B"] .song-open')
            order=wait('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs.map(s=>s.id)',lambda x:x==['Track QA B','Track QA A'])
            return {'native_long_press_and_drag':True,'result_order':order}
        finally:restore_tracks(original)

    def score_duration_options():
        nav('metronome');tap('#panicBtn')
        # Give the notation controls a fresh 8/4 measure independent of earlier edits.
        js('(()=>{measures=[createMeasure(8,4,120)];activeMeasureIndex=0;renderSequencerList();renderActiveMeasure();return true})()')
        tap('#scorePartitionBtn');wait('!!document.querySelector("#rhythmScore svg")',timeout=30)
        tap('#scoreEditBtn');tap('#scoreFreeMeasureBtn');wait('measures[0].rhythmEditor?.free')
        tap('#rhythmScore [data-event="0"]')
        wait('document.querySelector(".score-editor-title")?.textContent',lambda value:bool(value and ('Note 1 ' in value or 'Silence 1 ' in value)))
        rows=[]
        try:
            for duration in [1,2,4,8,16,32]:
                for dotted in [False,True]:
                    selector='#rhythmEditor [data-duration="'+str(duration)+'"][data-dotted="'+str(dotted).lower()+'"]'
                    disabled=js('document.querySelector('+json.dumps(selector)+').disabled')
                    expected=4/duration*(1.5 if dotted else 1)
                    if disabled:
                        require(duration==32 and dotted,'Unexpected disabled note duration: '+str(duration)+', dotted='+str(dotted))
                        rows.append({'duration':duration,'dotted':dotted,'disabled_by_32nd_note_resolution':True})
                    else:
                        tap(selector);actual=wait('measures[0].rhythmEditor.events[0].end-measures[0].rhythmEditor.events[0].start',lambda x:abs(x-expected)<1e-8)
                        rows.append({'duration':duration,'dotted':dotted,'beat_units':actual})
            return {'free_measure_enabled':True,'all_twelve_duration_controls':rows}
        finally:
            if js('document.querySelector("#scoreEditBtn").getAttribute("aria-pressed")==="true"'):tap('#scoreEditBtn')
            tap('#scoreMetronomeBtn');tap('#panicBtn')

    def silent_audio():
        nav('sequence')
        if js('document.body.dataset.mobilePane!=="seq"'):tap('#workspaceMobileViews [data-pane=seq]')
        if not js('silentModeEnabled'):tap('#silentToggle')
        ensure_silent_controls()
        set_value('#measureCount',1);set_value('#activeNumerator',2);set_value('#activeDenominator',4);set_value('#bpmSlider',300,'input')
        set_value('#clickMeasureCount',1);set_value('#silentMeasureCount',1);set_value('#soundBank','clic')
        js('(()=>{window.__qaSilentCalls=[];window.__qaSilentClick=playClick;playClick=function(...args){__qaSilentCalls.push(args[1]);return __qaSilentClick(...args)};return true})()')
        try:
            tap('#playBtn');wait('isPlaying');wait('__qaSilentCalls.length',lambda count:count>=8,timeout=8)
            tap('#playBtn');wait('!isPlaying')
            calls=js('__qaSilentCalls');gaps=[b-a for a,b in zip(calls,calls[1:])]
            require(len(calls)>=4 and min(gaps)<.22 and max(gaps)>.5,'Silent measures did not create the expected missing beats: '+str(gaps))
            return {'recorded_note_times':calls,'note_intervals':gaps,'one_audible_one_silent_bar':True}
        finally:
            js('(()=>{playClick=__qaSilentClick;stopMetronome();endTraining();return true})()')
            nav('sequence')
            if js('silentModeEnabled'):tap('#silentToggle')
            set_value('#activeNumerator',4);set_value('#activeDenominator',4);set_value('#bpmSlider',120,'input')

    def native_block_reorder():
        nav('tracks');original=seed_tracks()
        try:
            js('(()=>{const l=JSON.parse(JSON.stringify(RENAX_SONGS.library)),s=l.profiles.find(p=>p.id==="qa-first").songs[0];s.sections=[{id:"qa-block-A",label:"Intro",count:1,measure:createMeasure(4,4,120)},{id:"qa-block-B",label:"Refrain",count:1,measure:createMeasure(4,4,120)}];RENAX_SONGS.replaceLibrary(l,true);RENAX_SONGS.restoreNavigation({pane:"songs",view:"detail",profile:"qa-first",song:s.id});return true})()')
            if js('document.body.dataset.mobilePane!=="seq"'):tap('#workspaceMobileViews [data-pane=seq]')
            api_request('dragCss',source='.song-section[data-section-id="qa-block-A"] .song-reorder-handle',target='.song-section[data-section-id="qa-block-B"] .song-reorder-handle')
            order=wait('RENAX_SONGS.library.profiles.find(p=>p.id==="qa-first").songs[0].sections.map(s=>s.id)',lambda x:x==['qa-block-B','qa-block-A'])
            return {'native_block_long_press_and_drag':True,'result_order':order}
        finally:restore_tracks(original)

    for name,fn in [
        ('sequence_all_counts_and_edit_actions',sequence_actions),
        ('multipiste_track_and_preset_edit_actions',multi_actions),
        ('playlist_create_rename_delete',playlist_actions),
        ('track_copy_and_move_between_playlists',copy_move_track),
        ('native_long_press_track_reorder',native_reorder),
        ('partition_all_note_duration_controls',score_duration_options),
        ('silent_cycle_creates_actual_missing_beats',silent_audio),
        ('native_long_press_block_reorder',native_block_reorder),
        ('native_tap_tempo_measured_intervals',tap_tempo),
        ('native_tempo_stepper_boundaries',step_limits),
        ('fixed_master_gain_remains_audible',volume_output),
        ('reset_and_undo_controls',reset_undo),
        ('all_silent_cycle_count_options',silent_options),
        ('bravura_partition_editor_and_grouping',score_editor),
        ('preferences_gear_and_bluetooth_storage',preferences_and_bluetooth),
        ('track_first_selected_chain_and_playlist_boundaries',playlist_transport),
        ('empty_track_workspace_does_not_start_metronome',empty_track),
        ('track_rename_duplicate_delete_native_actions',track_actions),
        ('section_count_tempo_ramp_copy_delete_and_count_in',section_actions),
    ]:check(name,fn)
