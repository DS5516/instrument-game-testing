const chooser=document.querySelector('#chooser');
const welcome=document.querySelector('#welcome');
const player=document.querySelector('#player');
const controls=document.querySelector('#controls');
const art=document.querySelector('#instrument-art');
const audioContext=window.AudioContext||window.webkitAudioContext;
let audio=null,master=null,limiter=null,nextStickingHand='R';
const activeSources=new Set(),activeVoices=new Set(),instrumentVoices=new Map();
const activeControls=new Set(),controlHeld=new WeakMap(),heldPianoKeys=new Map(),selectedGuitarFrets=new Map(),selectedViolinNotes=new Map();let clearWindControls=()=>{},clearInstrumentKeyboard=()=>{};
const keyboardFeedbackKeys=new Map(),feedbackVoices=new Set();
let guitarKeyboardKeydown=()=>{},guitarKeyboardKeyup=()=>{},drumKeyboardKeydown=()=>{},drumKeyboardKeyup=()=>{},violinKeyboardKeydown=()=>{},violinKeyboardKeyup=()=>{},currentClarinetKeyboardMode='notes',currentViolinKeyboardMode='easy';
let composerSession=null;const composerPlaybackTimers=new Set();
const monophonicInstruments=new Set(['flute','clarinet']);
const violinPositionStarts=[2,3,5,7,9,10,12,14,15,17,19,21],violinFingerOffsets=[0,2,3,5];
const pitchName=midi=>`${['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12]}${Math.floor(midi/12)-1}`;
const frequency=midi=>440*2**((midi-69)/12);
const sampleCache=new Map(),instrumentBuffers={},loadPromises={},pendingNotes={},pendingDrums=[],loadingInstruments=new Set();
const sampleAnchors={
  piano:Array.from({length:8},(_,oct)=>[21+oct*12,24+oct*12,27+oct*12,30+oct*12]).flat().concat(108).filter(midi=>midi<=108),
  guitar:[38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,64,65,66,67,68,69,70,71,72,73,74],
  violin:[55,57,60,64,67,69,72,76,79,81,84,88,91,93,96],
  flute:[60,64,69,72,76,81,84,88,93,96],
  clarinet:[50,53,58,62,65,70,74,77,82,86,90]
};
const sampleRoots={
  piano:'https://nbrosowsky.github.io/tonejs-instruments/samples/piano/',
  guitar:'https://nbrosowsky.github.io/tonejs-instruments/samples/guitar-acoustic/',
  violin:'https://nbrosowsky.github.io/tonejs-instruments/samples/violin/',
  flute:'https://nbrosowsky.github.io/tonejs-instruments/samples/flute/',
  clarinet:'https://nbrosowsky.github.io/tonejs-instruments/samples/clarinet/'
};
const sampleShiftLimits={piano:12,guitar:7,violin:7,flute:7,clarinet:3};
const drumUrls={
  bass:'https://tonejs.github.io/audio/drum-samples/acoustic-kit/kick.mp3',
  snare:'https://tonejs.github.io/audio/drum-samples/acoustic-kit/snare.mp3',
  hat:'https://tonejs.github.io/audio/drum-samples/acoustic-kit/hihat.mp3',
  hatOpen:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/hats/open-01.wav',
  snareSnap:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/snares/snap-01.wav',
  tomHigh:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/percs/tom-01.wav',
  tomMid:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/percs/tom-02.wav',
  tomLow:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/percs/tom-03.wav',
  ride:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/cymbals/ride-01.wav',
  crash:'https://raw.githubusercontent.com/octalmusic/octal-samples/main/samples/cymbals/crash-01.wav'
};
const midiForName=name=>{const match=String(name).match(/^([A-G])([#♯b♭]?)(-?\d+)$/);if(!match)return null;const semitones={C:0,D:2,E:4,F:5,G:7,A:9,B:11};const accidental=match[2]==='#'||match[2]==='♯'?1:match[2]==='b'||match[2]==='♭'?-1:0;return (Number(match[3])+1)*12+semitones[match[1]]+accidental};
const fileNote=midi=>pitchName(midi).replace('♯','s');
const notes={
  piano:Array.from({length:88},(_,i)=>[pitchName(21+i),frequency(21+i),21+i]),
  guitar:[['E2',82.41],['A2',110],['D3',146.83],['G3',196],['B3',246.94],['E4',329.63]],
  violin:[['G3',196],['D4',293.66],['A4',440],['E5',659.25]],
  flute:Array.from({length:2},(_,oct)=>Array.from({length:7},(_,step)=>72+12*oct+[0,2,4,5,7,9,11][step])).flat().concat(96).map(midi=>[pitchName(midi),midi]),
  clarinet:Array.from({length:40},(_,i)=>52+i).map(midi=>[pitchName(midi),midi])
};
const info={piano:{name:'Piano',icon:'♬',caption:'Tap a key or press its letter key to play',kind:'keys'},guitar:{name:'Guitar',icon:'♩',caption:'Choose a string, then try different frets',kind:'strings'},drums:{name:'Drums',icon:'◉',caption:'Tap a drum or cymbal to play',kind:'drums'},violin:{name:'Violin',icon:'𝄞',caption:'Choose a string and explore its notes',kind:'strings'},flute:{name:'Flute',icon:'〰',caption:'Touch the flute keys to play notes',kind:'buttons'},clarinet:{name:'Clarinet',icon:'♭',caption:'Touch the clarinet keys to play notes',kind:'buttons'}};
const colors={piano:'#e8eee5',guitar:'#f8eee3',drums:'#f7e9e7',violin:'#f1eaf3',flute:'#e8eff2',clarinet:'#f4efdf'};
function setAudioStatus(state,label){const status=document.querySelector('#audio-status'),dot=document.querySelector('.sound-dot');if(status){status.dataset.state=state;status.textContent=label}if(dot)dot.dataset.state=state}
function initAudio(){
  if(!audio&&audioContext){try{audio=new audioContext();master=audio.createGain();limiter=audio.createDynamicsCompressor();limiter.threshold.value=-8;limiter.knee.value=12;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.18;master.gain.value=Number(document.querySelector('#volume-slider').value)/100;master.connect(limiter);limiter.connect(audio.destination)}catch(error){audio=null;setAudioStatus('error','Audio unavailable');console.error('Audio initialization failed',error);return null}}
  if(!audio){setAudioStatus('error','Audio unavailable');return null}
  if(audio.state==='running'){setAudioStatus('on','Audio enabled');return audio}
  setAudioStatus('waiting','Enabling audio…');audio.resume().then(()=>setAudioStatus(audio.state==='running'?'on':'waiting',audio.state==='running'?'Audio enabled':'Tap a key to enable audio')).catch(error=>{setAudioStatus('error','Audio blocked · interact to retry');console.warn('Audio could not resume',error)});return audio;
}
async function ensureAudioReady(){const ctx=initAudio();if(!ctx)return false;if(ctx.state==='running'){setAudioStatus('on','Audio enabled');return true}try{await ctx.resume();const ready=ctx.state==='running';setAudioStatus(ready?'on':'waiting',ready?'Audio enabled':'Tap a key to enable audio');return ready}catch(error){setAudioStatus('error','Audio blocked · interact to retry');return false}}
function track(source,instrument){
  activeSources.add(source);
  source.addEventListener('ended',()=>activeSources.delete(source),{once:true});
  return source;
}
function stopInstrumentSounds(instrument,immediate=true,fadeTime=.11){
  for(const voice of instrumentVoices.get(instrument)||[])stopVoice(voice,immediate,fadeTime);
  instrumentVoices.get(instrument)?.clear();
}
function stopVoice(voice,immediate=false,fadeTime=.11){
  if(!voice||voice.stopped)return;if(voice.pending){voice.stopped=true;if(voice.actual)stopVoice(voice.actual,immediate,fadeTime);const queue=pendingNotes[voice.instrument];if(queue)pendingNotes[voice.instrument]=queue.filter(note=>note!==voice);return}if(voice.composerEvent&&Number.isFinite(voice.composerStartedAt))voice.composerEvent.durationBeats=Math.max(.125,((audio?.currentTime||voice.composerStartedAt)-voice.composerStartedAt)*Number(voice.composerBpm||120)/60);voice.stopped=true;forgetFeedbackVoice(voice);
  const now=audio?.currentTime||0;
  try{
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value,now);
    if(immediate){voice.gain.gain.setValueAtTime(0,now);(voice.sources||[voice.source]).forEach(source=>{try{source.stop(now)}catch{}})}
    else{voice.gain.gain.linearRampToValueAtTime(0,now+fadeTime);(voice.sources||[voice.source]).forEach(source=>{try{source.stop(now+fadeTime+.005)}catch{}})}
  }catch{for(const source of voice.sources||[voice.source])try{source.stop()}catch{}}
}
function stopSounds(){
  for(const voice of [...activeVoices])stopVoice(voice,true);
  activeVoices.clear();for(const voices of instrumentVoices.values())voices.clear();activeSources.clear();
}
function clearHeldControls(){
  for(const control of activeControls){control.classList.remove('playing');controlHeld.delete(control)}activeControls.clear();heldPianoKeys.clear();clearKeyboardFeedback();
}
function stopPlayback(){stopComposerPlayback();stopSheetPlayback();for(const [instrument,queue] of Object.entries(pendingNotes)){queue.forEach(note=>stopVoice(note,true));delete pendingNotes[instrument]}pendingDrums.length=0;stopSounds();clearHeldControls();clearWindControls();clearInstrumentKeyboard()}async function loadBuffer(url){
  if(!sampleCache.has(url)){const request=(async()=>{const response=await fetch(url,{mode:'cors',cache:'force-cache'});if(!response.ok)throw new Error(`Sample request failed (${response.status}): ${url}`);return audio.decodeAudioData(await response.arrayBuffer())})();sampleCache.set(url,request);request.catch(()=>{if(sampleCache.get(url)===request)sampleCache.delete(url)})}
  return sampleCache.get(url);
}
function urlForNote(instrument,midi){
  if(instrument==='piano'&&midi===21)return 'https://tonejs.github.io/audio/salamander/A0.mp3';
  return `${sampleRoots[instrument]}${fileNote(midi)}.mp3`;
}
function flushPendingNotes(instrument){
  const pending=pendingNotes[instrument];if(!pending?.length||loadingInstruments.has(instrument))return;delete pendingNotes[instrument];for(const note of pending)if(!note.stopped)note.actual=playInstrumentNote(instrument,note.midi,note.level,note.control,false);
}async function loadInstrument(instrument){
  if(loadPromises[instrument])return loadPromises[instrument];
  loadPromises[instrument]=(async()=>{
    await ensureAudioReady();
    const anchors=instrument==='drums'?Object.entries(drumUrls).map(([part,url])=>[part,url]):sampleAnchors[instrument].map(midi=>[midi,urlForNote(instrument,midi)]);
    const buffers=new Map();instrumentBuffers[instrument]=buffers;loadingInstruments.add(instrument);const preferred={piano:[21,48,60,72,84,96],guitar:[40,45,52,57,64,69],violin:[55,64,72,81,91],flute:[60,72,84,96],clarinet:[50,58,65,74,82,90]},primary=instrument==='drums'?anchors:preferred[instrument].map(midi=>anchors.find(([key])=>key===midi)).filter(Boolean);
    const loadBatch=async(batch)=>{const results=await Promise.allSettled(batch.map(async([key,url])=>[key,await loadBuffer(url)]));let failed=0;results.forEach(result=>{if(result.status==='fulfilled')buffers.set(...result.value);else{failed++;console.warn('Instrument sample unavailable',result.reason)}});return failed};
    const primaryFailed=await loadBatch(primary);loadingInstruments.delete(instrument);flushPendingNotes(instrument);
    if(player.dataset.instrument===instrument){document.querySelector('#sound-caption').textContent=primaryFailed?`${info[instrument].caption} · backup tone ready; samples loading`:'Quick samples ready · loading the full range';if(primaryFailed)setAudioStatus('fallback','Audio enabled · backup instrument sound active')}
    const primaryUrls=new Set(primary.map(([,url])=>url)),remaining=anchors.filter(([,url])=>!primaryUrls.has(url));if(remaining.length)void loadBatch(remaining).then(failed=>{if(failed&&player.dataset.instrument===instrument){document.querySelector('#sound-caption').textContent=`Some samples unavailable · built-in ${instrument} sound covers missing notes`;setAudioStatus('fallback','Audio enabled · backup instrument sound active')}});
    return buffers;
  })();
  return loadPromises[instrument];
}
function sampleForNote(instrument,midi){
  const loaded=instrumentBuffers[instrument];
  if(!loaded?.size)return null;
  let anchor=null,distance=Infinity;
  for(const candidate of sampleAnchors[instrument]||[]){
    const gap=Math.abs(midi-candidate);
    if(loaded.has(candidate)&&gap<distance){anchor=candidate;distance=gap}
  }
  // Shifting a distant sample changes its attack and length too much. The built-in tone plays the requested MIDI pitch directly.
  if(anchor===null||distance>sampleShiftLimits[instrument])return null;
  return {anchor,buffer:loaded.get(anchor),rate:2**((midi-anchor)/12)};
}
function playBuffer(buffer,rate=1,level=.24,instrument=null,startAt=null,loop=null){
  const ctx=initAudio();if(!ctx||!buffer)return null;
  const source=track(ctx.createBufferSource(),instrument),gain=ctx.createGain(),toneNodes=[];source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=level*(instrument==='clarinet'?1.5:1);source.connect(gain);
  if(loop){
    source.loopStart=loop.start;
    source.loopEnd=loop.end;
    source.loop=true;
  }
  if(instrument==='clarinet'){
    const body=ctx.createBiquadFilter();body.type='lowshelf';body.frequency.value=250;body.gain.value=4.5;
    const core=ctx.createBiquadFilter();core.type='peaking';core.frequency.value=900;core.Q.value=.75;core.gain.value=2.5;
    const air=ctx.createBiquadFilter();air.type='highshelf';air.frequency.value=2000;air.gain.value=-12;
    const rolloff=ctx.createBiquadFilter();rolloff.type='lowpass';rolloff.frequency.value=3300;rolloff.Q.value=.72;
    gain.connect(body);body.connect(core);core.connect(air);air.connect(rolloff);rolloff.connect(master);toneNodes.push(body,core,air,rolloff);
  }else gain.connect(master);
  const voice={source,gain,instrument,toneNodes,stopped:false};activeVoices.add(voice);
  if(instrument){if(!instrumentVoices.has(instrument))instrumentVoices.set(instrument,new Set());instrumentVoices.get(instrument).add(voice)}
  source.addEventListener('ended',()=>{activeVoices.delete(voice);instrumentVoices.get(instrument)?.delete(voice);forgetFeedbackVoice(voice);try{source.disconnect();gain.disconnect();toneNodes.forEach(node=>node.disconnect())}catch{}},{once:true});source.start(startAt===null?ctx.currentTime:startAt);return voice;
}
const fallbackHarmonics={piano:[1,.56,.34,.22,.15,.1,.07,.05,.035],guitar:[1,.72,.48,.32,.22,.15,.1,.065,.04],violin:[1,.78,.62,.48,.38,.29,.22,.17,.12,.09],flute:[1,.08,.28,.035,.12,.02,.06,.012],clarinet:[1,0,.7,0,.43,0,.27,0,.17,0,.1]};
function registerFallbackVoice(sources,gain,instrument,toneNodes=[]){
  const voice={source:sources[0],sources,gain,instrument,toneNodes,stopped:false};activeVoices.add(voice);if(instrument){if(!instrumentVoices.has(instrument))instrumentVoices.set(instrument,new Set());instrumentVoices.get(instrument).add(voice)}let remaining=sources.length;const cleanup=()=>{if(--remaining>0)return;activeVoices.delete(voice);instrumentVoices.get(instrument)?.delete(voice);forgetFeedbackVoice(voice);try{gain.disconnect();toneNodes.forEach(node=>node.disconnect())}catch{}};sources.forEach(source=>{track(source,instrument);source.addEventListener('ended',cleanup,{once:true})});return voice;
}
function playFallbackNote(instrument,midi,level=.24,duration=null,holdSeconds=0){
  const ctx=initAudio();if(!ctx||!master)return null;const partials=fallbackHarmonics[instrument]||fallbackHarmonics.piano,real=new Float32Array(partials.length+1),imag=new Float32Array(partials.length+1);partials.forEach((amplitude,index)=>{imag[index+1]=amplitude});const wave=ctx.createPeriodicWave(real,imag),oscillator=ctx.createOscillator(),filter=ctx.createBiquadFilter(),envelope=ctx.createGain(),now=ctx.currentTime;
  const fullAttack={piano:.006,guitar:.008,violin:.035,flute:.06,clarinet:.025}[instrument]||.02;
  const attack=holdSeconds>0?Math.min(fullAttack,holdSeconds*.35):fullAttack;
  oscillator.setPeriodicWave(wave);oscillator.frequency.setValueAtTime(frequency(midi),now);filter.type='lowpass';filter.frequency.value={piano:7600,guitar:5200,violin:6200,flute:7200,clarinet:4300}[instrument]||6000;filter.Q.value=.45;oscillator.connect(filter);filter.connect(envelope);envelope.connect(master);const peak=level*(instrument==='clarinet'?.72:.62);envelope.gain.setValueAtTime(.0001,now);envelope.gain.linearRampToValueAtTime(peak,now+attack);if(instrument==='piano'||instrument==='guitar')envelope.gain.setTargetAtTime(peak*(instrument==='piano'?.38:.2),now+attack+.08,instrument==='piano'?.65:.34);oscillator.start(now);const voice=registerFallbackVoice([oscillator],envelope,instrument,[filter]);if(duration)window.setTimeout(()=>stopVoice(voice,false,.12),duration*1000);return voice;
}
function playFallbackDrum(part,level=.38){
  const ctx=initAudio();if(!ctx||!master)return null;const now=ctx.currentTime,duration=part==='crash'?.9:part==='ride'?.55:part==='hatOpen'?.42:part==='hat'?.12:part==='snareSnap'?.16:part==='snare'?.25:.38,envelope=ctx.createGain(),sources=[],nodes=[];envelope.gain.setValueAtTime(.0001,now);envelope.gain.linearRampToValueAtTime(part==='hat'?level*.58:level,now+.004);envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);envelope.connect(master);
  if(part==='bass'||part.startsWith('tom')){const osc=ctx.createOscillator(),startHz=part==='bass'?145:part==='tomHigh'?245:part==='tomMid'?185:135,endHz=part==='bass'?48:startHz*.58;osc.type=part==='bass'?'sine':'triangle';osc.frequency.setValueAtTime(startHz,now);osc.frequency.exponentialRampToValueAtTime(endHz,now+Math.min(.16,duration*.65));osc.connect(envelope);osc.start(now);osc.stop(now+duration);sources.push(osc)}else{const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);for(let index=0;index<data.length;index++)data[index]=Math.random()*2-1;const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter();noise.buffer=buffer;filter.type=part==='snare'||part==='snareSnap'?'bandpass':'highpass';filter.frequency.value=part==='hat'?7200:part==='hatOpen'?5400:part==='ride'?3100:part==='crash'?2200:1900;filter.Q.value=part==='snare'||part==='snareSnap'?0.8:.5;noise.connect(filter);filter.connect(envelope);noise.start(now);noise.stop(now+duration);sources.push(noise);nodes.push(filter);if(part==='snare'||part==='snareSnap'){const body=ctx.createOscillator(),bodyGain=ctx.createGain();body.type='triangle';body.frequency.setValueAtTime(part==='snare'?190:240,now);bodyGain.gain.setValueAtTime(.12,now);bodyGain.gain.exponentialRampToValueAtTime(.0001,now+duration*.65);body.connect(bodyGain);bodyGain.connect(envelope);body.start(now);body.stop(now+duration);sources.push(body);nodes.push(bodyGain)}}
  const voice=registerFallbackVoice(sources,envelope,'drums',nodes);sources.forEach(source=>source.addEventListener('ended',()=>{try{source.disconnect()}catch{}},{once:true}));return voice;
}
function playBackingNote(instrument,midi,duration){
  const sample=sampleForNote(instrument,midi);
  if(!sample)return playFallbackNote(instrument,midi,.13,duration);
  const voice=playBuffer(sample.buffer,sample.rate,.085,instrument);
  if(voice)window.setTimeout(()=>stopVoice(voice,false,.14),duration*1000);
  return voice;
}
function playBackingDrum(part){const buffer=instrumentBuffers.drums?.get(part);return buffer?playBuffer(buffer,1,.16):playFallbackDrum(part,.18)}
function playMetronomeClick(accent=false){const ctx=initAudio();if(!ctx||!master)return null;const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.setValueAtTime(accent?1450:1050,now);gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(accent?0.13:0.085,now+.003);gain.gain.exponentialRampToValueAtTime(.0001,now+.055);osc.connect(gain);gain.connect(master);const voice=registerFallbackVoice([osc],gain,'metronome');osc.start(now);osc.stop(now+.06);return voice}
function playSongBacking(state,event){
  if(state.instrument==='drums'){event.parts.forEach(playBackingDrum);return}const shift={piano:-12,guitar:-12,violin:-5,flute:0,clarinet:-12}[state.instrument]||0,root=event.root+shift,duration=Math.min(2.4,60/state.bpm*3.65),tones=monophonicInstruments.has(state.instrument)?[root]:[root,root+4,root+7];tones.forEach(midi=>playBackingNote(state.instrument,midi,duration));
}
function showNoteInfo(instrument,midi,control=''){
  const written=instrument==='clarinet'?midi+2:midi;
  const note=instrument==='clarinet'?`Written ${pitchName(written)} · concert ${pitchName(midi)}`:pitchName(midi);
  document.querySelector('#note-info').textContent=`${info[instrument].name} · ${note}${control?` · ${control}`:''}`;
}
function queuePendingNote(instrument,targetMidi,level,control,monophonic){
  const pending={pending:true,instrument,midi:targetMidi,level,control,stopped:false};pendingNotes[instrument]=pendingNotes[instrument]||[];
  if(monophonic)pendingNotes[instrument]=[pending];else{pendingNotes[instrument].push(pending);if(pendingNotes[instrument].length>8)pendingNotes[instrument].shift()}
  return pending;
}function playInstrumentNote(instrument,targetMidi,level=.24,control='',judge=true,{holdSeconds=0}={}){
  if(judge)recordPlayerAction(instrument);
  const compositionEvent=judge?recordCompositionEvent(instrument,{kind:'note',midi:targetMidi}):null;
  if(judge)judgeRhythmInput(instrument,targetMidi);
  const monophonic=monophonicInstruments.has(instrument);
  if(monophonic){stopInstrumentSounds(instrument,instrument==='clarinet'?false:true,instrument==='clarinet' ? .001 : .11);for(const note of pendingNotes[instrument]||[])stopVoice(note,true);pendingNotes[instrument]=[]}
  showNoteInfo(instrument,targetMidi,control||`Note ${instrument==='clarinet'?pitchName(targetMidi+2):pitchName(targetMidi)}`);
  const finishRhythmVoice=voice=>{if(voice){rememberFeedbackVoice(voice,instrument,targetMidi);if(compositionEvent){voice.composerEvent=compositionEvent;voice.composerStartedAt=audio?.currentTime||0;voice.composerBpm=composerSession?.bpm||120}}const state=rhythmState;if(voice&&state?.instrument===instrument){const slotDuration=(state.stepBeats||.5)*60/(state.bpm||selectedSong?.bpm||120)*.9,duration=instrument==='clarinet'?Math.max(.42,slotDuration):slotDuration;window.setTimeout(()=>stopVoice(voice),duration*1000)}return voice};
  const fallback=()=>finishRhythmVoice(playFallbackNote(instrument,targetMidi,level,null,holdSeconds));
  const sample=sampleForNote(instrument,targetMidi);
  if(!sample){
    document.querySelector('#sound-caption').textContent=`Using built-in ${instrument} sound for ${pitchName(targetMidi)}`;
    return fallback();
  }
  const {anchor,buffer,rate}=sample;
  const sustained=instrument==='violin'||monophonic;
  const loop=sustained&&holdSeconds>0?SheetExpression.sustainLoopForSample(buffer,rate,holdSeconds,anchor):null;
  if(sustained&&holdSeconds>buffer.duration/rate&&!loop){
    return fallback();
  }
  return finishRhythmVoice(playBuffer(buffer,rate,level,instrument,null,loop));
}function playDrum(part,judge=true,dynamicGain=1){
  if(judge)recordPlayerAction('drums');
  if(judge)recordCompositionEvent('drums',{kind:'drum',part});
  if(judge)judgeRhythmInput('drums',null,part);
  const drumLabel=part==='hat'?'Closed hi-hat':part==='hatOpen'?'Open hi-hat':part==='bass'?'Bass drum':part==='snare'?'Snare':part==='snareSnap'?'Snare snap':part.replace(/([A-Z])/g,' $1');
  const sticking=part==='bass'?'Foot':part==='hat'||part==='hatOpen'?'Right hand or foot':nextStickingHand==='R'?'Right hand':'Left hand';
  if(part!=='bass'&&part!=='hat'&&part!=='hatOpen')nextStickingHand=nextStickingHand==='R'?'L':'R';
  document.querySelector('#note-info').textContent=`Drums · ${drumLabel} · percussion pad · Suggested: ${sticking}`;
  const showDrum=voice=>rememberFeedbackVoice(voice,'drums',null,drumLabel),buffers=instrumentBuffers.drums;if(!buffers?.size){document.querySelector('#sound-caption').textContent='Drum samples loading · built-in percussion sound active';return showDrum(playFallbackDrum(part,.38*dynamicGain))}
  const buffer=buffers.get(part);if(!buffer){document.querySelector('#sound-caption').textContent=`Built-in percussion sound active for ${drumLabel}`;return showDrum(playFallbackDrum(part,.38*dynamicGain))}
  return showDrum(playBuffer(buffer,1,.32*dynamicGain));
}function hitDrum(part){return playDrum(part)}
function flash(button){button.classList.add('playing');window.setTimeout(()=>button.classList.remove('playing'),260)}
function makeButton(label,cls=''){const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.setAttribute('aria-label',`Play ${label}`);return b}
function isTypingTarget(target){return target instanceof Element&&!!target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]')}
function addComputerKeyLabel(control,key){const label=document.createElement('kbd');label.className='computer-key-label';label.textContent=key;label.setAttribute('aria-hidden','true');control.append(label);return label}
function buildKeyboardGuide(entries,{open=false,title='Computer keyboard guide'}={}){const details=document.createElement('details');details.className='clarinet-keyboard-guide instrument-keyboard-guide';details.open=open;const summary=document.createElement('summary');summary.textContent=title;const list=document.createElement('div');list.className='clarinet-keyboard-list';entries.forEach(([keyName,descriptionText])=>{const row=document.createElement('div');row.className='clarinet-keyboard-row';const cap=document.createElement('kbd');cap.textContent=keyName;const description=document.createElement('span');description.textContent=descriptionText;row.append(cap,description);list.append(row)});details.append(summary,list);return details}
function releaseControl(button,immediate=false,force=false){
  const held=controlHeld.get(button);if(!held)return;
  if(!force&&!immediate&&held.release&&held.minHoldMs>0&&!held.releaseRequested){const remaining=held.minHoldMs-(performance.now()-held.startedAt);if(remaining>0){held.releaseRequested=true;controlHeld.delete(button);activeControls.delete(button);button.classList.remove('playing');held.releaseTimer=window.setTimeout(()=>{if(held.voice)stopVoice(held.voice,immediate)},remaining);return}}
  if(held.releaseTimer)window.clearTimeout(held.releaseTimer);controlHeld.delete(button);activeControls.delete(button);button.classList.remove('playing');
  if(held.release&&held.voice){if(Array.isArray(held.voice))held.voice.forEach(voice=>stopVoice(voice,immediate));else stopVoice(held.voice,immediate)}
}
function wirePlay(button,callback,{release=false,minHoldMs=0}={}){
  const press=event=>{
    if(event)event.preventDefault();
    if(controlHeld.has(button))return;
    const voice=callback(event);
    const held={voice,release,minHoldMs,startedAt:performance.now(),releaseRequested:false,releaseTimer:0};
    controlHeld.set(button,held);activeControls.add(button);button.classList.add('playing');
    if(!release&&voice?.source)voice.source.addEventListener('ended',()=>{
      if(controlHeld.get(button)===held)releaseControl(button);
    },{once:true});
  };
  button.addEventListener('pointerdown',event=>{press(event);try{button.setPointerCapture(event.pointerId)}catch{}});
  button.addEventListener('pointerup',()=>releaseControl(button));button.addEventListener('pointercancel',()=>releaseControl(button));button.addEventListener('lostpointercapture',()=>releaseControl(button));
  button.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.repeat)press(event)});
  button.addEventListener('keyup',event=>{if(event.key==='Enter'||event.key===' ')releaseControl(button)});
}function buildPiano(){
  const keys=document.createElement('div');keys.className='keys';const white=notes.piano.filter(([, ,m])=>![1,3,6,8,10].includes(m%12)),black=notes.piano.filter(([, ,m])=>[1,3,6,8,10].includes(m%12));
  controls.appendChild(keys);
  const whiteWidth=parseFloat(getComputedStyle(keys).getPropertyValue('--white-key-width'))||28,blackWidth=parseFloat(getComputedStyle(keys).getPropertyValue('--black-key-width'))||18;
  const positions=new Map();white.forEach(([label,,midi],i)=>positions.set(midi,i));
  const keyByMidi=new Map();Object.entries(pianoKeyMap).forEach(([key,midi])=>keyByMidi.set(midi,key.length===1?key.toUpperCase():key));
  white.forEach(([label,,midi])=>{const b=makeButton(midi%12===0?label:'','white-key');b.setAttribute('aria-label',`Play ${label}`);b.title=label;const computerKey=keyByMidi.get(midi);if(computerKey)addComputerKeyLabel(b,computerKey);wirePlay(b,()=>playInstrumentNote('piano',midi,.24,'Piano key'),{release:true});keys.appendChild(b)});
  black.forEach(([label,,midi])=>{const b=makeButton('','black-key');b.style.left=`${(positions.get(midi-1)+1)*whiteWidth-blackWidth/2}px`;b.setAttribute('aria-label',`Play ${label}`);b.title=label;const computerKey=keyByMidi.get(midi);if(computerKey)addComputerKeyLabel(b,computerKey);wirePlay(b,()=>playInstrumentNote('piano',midi,.24,'Piano key'),{release:true});keys.appendChild(b)});
   const hint=document.createElement('p');hint.className='key-hint';hint.textContent='C–B plays natural notes C4–B4 · Full 88-key range · scroll to explore';
   const guide=buildKeyboardGuide(Object.entries(pianoKeyMap).map(([key,midi])=>[key.length===1?key.toUpperCase():key,pitchName(midi)]));
  guide.querySelector('.clarinet-keyboard-list').append((()=>{const row=document.createElement('div');row.className='clarinet-keyboard-row';row.innerHTML='<kbd>Space</kbd><span>Stop active sounds.</span>';return row})());
  controls.append(keys,hint,guide);window.requestAnimationFrame(()=>{if(keys.scrollWidth>controls.clientWidth*1.7){const middleC=keys.querySelector('[aria-label="Play C4"]');if(middleC)controls.scrollLeft=Math.max(0,middleC.offsetLeft+middleC.offsetWidth/2-controls.clientWidth/2)}});
}
// C–B are note shortcuts (written C4–B4); the remaining keys operate the
// clarinet's physical controls. T is the left-thumb hole key.
const clarinetNoteKeyboardMap=Object.freeze({KeyC:'C4',KeyD:'D4',KeyE:'E4',KeyF:'F4',KeyG:'G4',KeyA:'A4',KeyB:'B4'});
const fluteNoteKeyboardMap=Object.freeze({KeyC:'C5',KeyD:'D5',KeyE:'E5',KeyF:'F5',KeyG:'G5',KeyA:'A5',KeyB:'B5'});
const clarinetKeyboardMap=Object.freeze({KeyT:'T',KeyW:'R',KeyQ:'L1',KeyS:'L2',KeyH:'L3',KeyN:'R1',KeyM:'R2',KeyV:'R3',KeyJ:'A',KeyK:'G#-side',KeyX:'Eb',KeyU:'E/B-L',KeyI:'F-R',KeyO:'F#-R',KeyP:'C#-L',KeyR:'G#-L',KeyY:'B'});
const clarinetComputerKeyByModelKey=Object.fromEntries(Object.entries(clarinetKeyboardMap).map(([code,modelKey])=>[modelKey,code.replace(/^Key/,'')]));
let clarinetKeyboardKeydown=()=>{},clarinetKeyboardKeyup=()=>{},releaseClarinetKeyboard=()=>{};let fluteKeyboardKeydown=()=>{},fluteKeyboardKeyup=()=>{},releaseFluteKeyboard=()=>{};const pianoKeyMap={z:48,s:49,x:50,'1':51,'4':52,v:53,'8':54,'-':55,h:56,n:57,j:58,m:59,',':60,l:61,'.':62,';':63,'/':64,q:60,2:61,w:62,3:63,e:64,r:65,5:66,t:67,6:68,y:69,7:70,u:71,i:72,9:73,o:74,0:75,p:76,c:60,d:62,e:64,f:65,g:67,a:69,b:71};
const guitarKeyboardMap=Object.freeze({Digit1:0,Digit2:1,Digit3:2,Digit4:3,Digit5:4,Digit6:5});
const guitarNoteKeyboardMap=Object.freeze({KeyC:{stringIndex:4,fret:1,midi:60,label:'C4'},KeyD:{stringIndex:4,fret:3,midi:62,label:'D4'},KeyE:{stringIndex:4,fret:5,midi:64,label:'E4'},KeyF:{stringIndex:4,fret:6,midi:65,label:'F4'},KeyG:{stringIndex:4,fret:8,midi:67,label:'G4'},KeyA:{stringIndex:4,fret:10,midi:69,label:'A4'},KeyB:{stringIndex:4,fret:12,midi:71,label:'B4'}});
const drumKeyboardMap=Object.freeze({KeyA:'hat',KeyS:'snare',KeyD:'bass',KeyF:'tomHigh',KeyG:'tomMid',KeyH:'tomLow',KeyJ:'crash',KeyK:'ride',KeyL:'hatOpen',Semicolon:'snareSnap'});
const violinKeyboardMap=Object.freeze({KeyQ:0,KeyW:1,KeyE:2,KeyR:3});
const violinFingerKeyboardMap=Object.freeze({Digit1:1,Digit2:2,Digit3:3,Digit4:4,Digit0:0});
const violinEasyKeyboardMap=Object.freeze({KeyC:[0,3,'C4'],KeyD:[0,4,'D4'],KeyE:[1,1,'E4'],KeyF:[1,2,'F4'],KeyG:[1,3,'G4'],KeyA:[1,4,'A4'],KeyB:[2,1,'B4']});
function keyboardDisplayLabel(event){if(event.code.startsWith('Key'))return event.code.slice(3);if(event.code.startsWith('Digit'))return event.code.slice(5);return ({Comma:',',Period:'.',Semicolon:';',Slash:'/',Minus:'-'})[event.code]||''}
function isMappedKeyboardInput(instrument,event){const code=event.code;switch(instrument){case'piano':return Object.hasOwn(pianoKeyMap,event.key.toLowerCase());case'guitar':return Object.hasOwn(guitarKeyboardMap,code)||Object.hasOwn(guitarNoteKeyboardMap,code);case'drums':return Object.hasOwn(drumKeyboardMap,code);case'violin':return currentViolinKeyboardMode==='easy'?Object.hasOwn(violinEasyKeyboardMap,code):Object.hasOwn(violinKeyboardMap,code)||Object.hasOwn(violinFingerKeyboardMap,code);case'flute':return Object.hasOwn(fluteNoteKeyboardMap,code)||code==='KeyW';case'clarinet':return currentClarinetKeyboardMode==='notes'?Object.hasOwn(clarinetNoteKeyboardMap,code)||code==='KeyW':Object.hasOwn(clarinetKeyboardMap,code);default:return false}}
function refreshKeyboardFeedback(){const keys=document.querySelector('#keys-pressed'),playing=document.querySelector('#playing-notes'),label=document.querySelector('#playing-label');if(!keys||!playing||!label)return;keys.textContent=[...keyboardFeedbackKeys.values()].join(' + ')||'—';const instrument=player.dataset.instrument;label.textContent=instrument==='drums'?'Playing Sounds':'Playing Notes';playing.textContent=[...new Set([...feedbackVoices].filter(voice=>!voice.stopped&&voice.feedbackLabel).map(voice=>voice.feedbackLabel))].join(' + ')||'—'}
function rememberFeedbackVoice(voice,instrument,midi,labelOverride=''){if(!voice)return voice;voice.feedbackLabel=labelOverride||(instrument==='clarinet'?`Written ${pitchName(midi+2)} · concert ${pitchName(midi)}`:pitchName(midi));feedbackVoices.add(voice);refreshKeyboardFeedback();return voice}
function forgetFeedbackVoice(voice){if(feedbackVoices.delete(voice))refreshKeyboardFeedback()}
function clearKeyboardFeedback(){keyboardFeedbackKeys.clear();refreshKeyboardFeedback()}
function rememberMappedKeyDown(event){if(rhythmState||player.classList.contains('hidden')||isTypingTarget(event.target)||event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;const instrument=player.dataset.instrument,label=keyboardDisplayLabel(event);if(!label||!isMappedKeyboardInput(instrument,event)||keyboardFeedbackKeys.has(event.code))return;keyboardFeedbackKeys.set(event.code,label);refreshKeyboardFeedback()}
function forgetMappedKeyUp(event){if(keyboardFeedbackKeys.delete(event.code))refreshKeyboardFeedback()}
function playFromComputerKey(event){
  if(player.classList.contains('hidden')||player.dataset.instrument!=='piano'||isTypingTarget(event.target)||event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
  const keyName=event.key.toLowerCase(),midi=pianoKeyMap[keyName];if(!midi||heldPianoKeys.has(keyName))return;
  event.preventDefault();const voice=playInstrumentNote('piano',midi,.24,'Computer key '+keyName.toUpperCase());heldPianoKeys.set(keyName,voice);
  const key=controls.querySelector(`[aria-label="Play ${pitchName(midi)}"]`);if(key){key.classList.add('playing');activeControls.add(key);}
}
function releasePianoComputerKey(event){
  const keyName=event.key.toLowerCase();if(!heldPianoKeys.has(keyName))return;const voice=heldPianoKeys.get(keyName);heldPianoKeys.delete(keyName);if(voice)stopVoice(voice);const midi=pianoKeyMap[keyName],samePitchStillHeld=[...heldPianoKeys.keys()].some(otherKey=>pianoKeyMap[otherKey]===midi),key=controls.querySelector(`[aria-label="Play ${pitchName(midi)}"]`);if(key&&!samePitchStillHeld){key.classList.remove('playing');activeControls.delete(key)}
}function stopActiveSoundsKey(event){if(event.code!=='Space'||event.repeat||player.classList.contains('hidden')||rhythmState||isTypingTarget(event.target)||(event.target instanceof Element&&event.target.closest('button'))||['clarinet','flute'].includes(player.dataset.instrument))return;event.preventDefault();stopPlayback();document.querySelector('#sound-caption').textContent='Playback stopped'}
function renderGuitarSvg(){
  const fretLines=Array.from({length:24},(_,index)=>{const fret=index+1,x=132+760*(1-2**(-fret/12));return `<line class="guitar-fret-wire" x1="${x.toFixed(1)}" y1="94" x2="${x.toFixed(1)}" y2="186"/>`}).join('');
  const strings=Array.from({length:6},(_,index)=>{const y=111+index*12,stringIndex=index,thickness=(2.3-index*.19).toFixed(1);return `<g class="guitar-svg-string" data-guitar-string="${stringIndex}" role="button" tabindex="0" aria-label="Strum ${notes.guitar[stringIndex][0]} string"><line class="guitar-string-hit" x1="77" y1="${y}" x2="919" y2="${y}"/><line class="guitar-string-visible" style="stroke-width:${thickness}" x1="77" y1="${y}" x2="919" y2="${y}"/></g>`}).join('');
  const tuningMachines=Array.from({length:6},(_,index)=>{const x=43+(index%3)*23,y=index<3?96:168,side=index<3?-1:1;return `<g class="guitar-tuning-machine"><path d="M${x} ${y}h${side*18}"/><circle cx="${x}" cy="${y}" r="6"/><ellipse cx="${x+side*21}" cy="${y}" rx="8" ry="5"/></g>`}).join('');
  return `<svg class="guitar-diagram" viewBox="0 0 1000 280" role="img" aria-label="Acoustic guitar with six correctly ordered strings, wood body, sound hole, bridge, frets and tuning pegs">
    <defs>
      <linearGradient id="guitarWood" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#f1c58e"/><stop offset=".28" stop-color="#d9975d"/><stop offset=".62" stop-color="#b96f3e"/><stop offset="1" stop-color="#754326"/></linearGradient>
      <linearGradient id="guitarFretboard" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#503c2e"/><stop offset=".5" stop-color="#312920"/><stop offset="1" stop-color="#6d4a2c"/></linearGradient>
      <radialGradient id="guitarTop" cx=".28" cy=".24" r=".9"><stop stop-color="#ffe1ad" stop-opacity=".65"/><stop offset=".45" stop-color="#d28a51" stop-opacity=".12"/><stop offset="1" stop-color="#392319" stop-opacity=".38"/></radialGradient>
      <filter id="guitarShadow" x="-.1" y="-.2" width="1.2" height="1.5"><feGaussianBlur stdDeviation="8"/></filter>
    </defs>
    <ellipse cx="566" cy="246" rx="395" ry="17" fill="#382719" opacity=".14" filter="url(#guitarShadow)"/>
    <path class="guitar-body" d="M589 105C631 61 685 30 747 33C799 35 823 68 852 76C883 84 912 50 946 63C987 79 997 121 974 143C959 158 960 170 975 186C995 207 980 248 944 263C907 278 879 245 851 237C821 228 801 261 753 267C690 274 634 242 599 202C565 164 560 135 589 105Z"/>
    <path d="M590 105C631 61 685 30 747 33C799 35 823 68 852 76C883 84 912 50 946 63C987 79 997 121 974 143C959 158 960 170 975 186C995 207 980 248 944 263C907 278 879 245 851 237C821 228 801 261 753 267C690 274 634 242 599 202C565 164 560 135 590 105Z" fill="url(#guitarTop)"/>
    <path class="guitar-binding" d="M604 107C644 69 691 43 747 46C798 48 822 79 852 88C888 98 915 65 943 77C973 91 981 122 962 143C946 161 947 171 964 189C981 208 968 237 941 250C909 265 882 234 850 225C814 215 797 248 751 251C696 256 649 228 617 194C586 161 579 133 604 107Z"/>
    <path class="guitar-neck-wood" d="M101 104H683L704 188H101Z"/><path class="guitar-fretboard" d="M136 106H682L703 186H136Z"/>${fretLines}
    <path class="guitar-head" d="M127 99L66 88Q38 83 31 105L22 139Q18 160 43 167L130 185Z"/><path class="guitar-nut" d="M132 101L135 187"/>
    <circle class="guitar-rosette-outer" cx="750" cy="147" r="48"/><circle class="guitar-soundhole" cx="750" cy="147" r="35"/><circle class="guitar-rosette-inner" cx="750" cy="147" r="39"/>
    <path class="guitar-pickguard" d="M798 160Q829 162 846 199Q822 219 794 213Q779 191 779 166Z"/><path class="guitar-bridge" d="M867 116Q880 147 867 178"/><path class="guitar-saddle" d="M861 112Q870 147 861 182"/>
    ${Array.from({length:6},(_,index)=>`<circle class="guitar-bridge-pin" cx="872" cy="${111+index*12}" r="3.6"/>`).join('')}${tuningMachines}
    <path class="guitar-inlay" d="M272 125l6 20-6 20-6-20zM409 125l6 20-6 20-6-20zM515 125l6 20-6 20-6-20zM602 125l6 20-6 20-6-20z"/>${strings}
  </svg>`;
}
function renderViolinSvg(){
  const stringMarkup=[225,241,258,275].map((y,index)=>{const [label]=notes.violin[index];return `<g class="violin-model-string" data-string-index="${index}" role="button" tabindex="0" aria-label="Play open ${label} violin string"><line class="violin-string-hit" x1="127" y1="${y}" x2="1072" y2="${y}"/><line class="violin-string-visible" x1="127" y1="${y}" x2="1072" y2="${y}"/><line class="violin-string-glint" x1="127" y1="${y-1}" x2="1072" y2="${y-1}"/></g>`}).join('');
  return `<svg class="violin-diagram" viewBox="0 0 1240 500" role="img" aria-label="Full acoustic violin viewed from the front, with carved scroll, four tuning pegs, ebony fingerboard, four strings, bridge, f-holes, tailpiece, and chin rest">
    <defs>
      <linearGradient id="violinWood" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#542d1d"/><stop offset=".18" stop-color="#ad6940"/><stop offset=".38" stop-color="#d99a5e"/><stop offset=".58" stop-color="#9d552f"/><stop offset=".78" stop-color="#c77d49"/><stop offset="1" stop-color="#63351f"/></linearGradient>
      <linearGradient id="violinPlate" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e1ab6c"/><stop offset=".22" stop-color="#b96f3f"/><stop offset=".5" stop-color="#8b492a"/><stop offset=".76" stop-color="#c57c48"/><stop offset="1" stop-color="#6a3823"/></linearGradient>
      <linearGradient id="violinEbony" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#302a27"/><stop offset=".45" stop-color="#171616"/><stop offset="1" stop-color="#44352c"/></linearGradient>
      <linearGradient id="violinStringMetal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7c715d"/><stop offset=".4" stop-color="#fff4d8"/><stop offset=".7" stop-color="#b9a788"/><stop offset="1" stop-color="#f7e9c7"/></linearGradient>
      <linearGradient id="violinBridgeWood" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#c9a572"/><stop offset=".5" stop-color="#f0d6a2"/><stop offset="1" stop-color="#9b744b"/></linearGradient>
      <radialGradient id="violinVarnish" cx=".35" cy=".28" r=".82"><stop stop-color="#f1bd7a" stop-opacity=".58"/><stop offset=".45" stop-color="#e39a59" stop-opacity=".15"/><stop offset="1" stop-color="#351d13" stop-opacity=".38"/></radialGradient>
      <filter id="violinShadow" x="-.12" y="-.2" width="1.24" height="1.5"><feGaussianBlur stdDeviation="9"/></filter>
    </defs>
    <ellipse class="violin-shadow" cx="631" cy="462" rx="552" ry="20" filter="url(#violinShadow)"/>
    <path class="violin-body" d="M602 176C635 112 699 73 770 78C816 81 838 108 865 128C884 141 906 141 925 128C956 107 980 78 1032 80C1110 83 1162 142 1167 211Q1169 231 1148 242Q1127 250 1148 258Q1169 269 1167 290C1162 359 1110 417 1032 420C980 422 956 393 925 372C906 359 884 359 865 372C838 392 816 419 770 422C699 427 635 389 602 324C577 275 577 225 602 176Z"/>
    <path class="violin-varnish" d="M602 176C635 112 699 73 770 78C816 81 838 108 865 128C884 141 906 141 925 128C956 107 980 78 1032 80C1110 83 1162 142 1167 211Q1169 231 1148 242Q1127 250 1148 258Q1169 269 1167 290C1162 359 1110 417 1032 420C980 422 956 393 925 372C906 359 884 359 865 372C838 392 816 419 770 422C699 427 635 389 602 324C577 275 577 225 602 176Z"/>
    <path class="violin-purfling" d="M616 179C650 123 705 89 768 91C811 93 834 118 858 137C883 157 909 157 933 137C965 110 988 92 1030 94C1095 97 1143 149 1150 212Q1152 231 1134 243Q1114 250 1134 257Q1152 269 1150 289C1143 352 1095 402 1030 406C988 408 965 390 933 363C909 343 883 343 858 363C834 382 811 407 768 409C705 411 650 377 616 321C594 276 594 224 616 179Z"/>
    <path class="violin-neck-wood" d="M98 205L623 178Q650 176 674 191L674 309Q648 324 623 322L98 295Z"/>
    <path class="violin-pegbox" d="M87 207L161 211L164 289L87 293L54 272Q44 250 54 228Z"/>
    <path class="violin-scroll" d="M102 210C67 188 32 204 31 235C28 270 57 292 84 279C105 269 108 245 91 234C76 224 60 235 63 249C66 263 83 261 85 250"/>
    <path class="violin-scroll-highlight" d="M95 215C65 198 43 211 42 235C39 260 57 279 78 270"/>
    <path class="violin-fingerboard" d="M119 215L665 184L665 316L119 285Z"/>
    <path class="violin-fingerboard-highlight" d="M131 221L653 193"/>
    <path class="violin-nut" d="M121 210L133 211L133 289L121 289Z"/>
    <g class="violin-pegs">
      <path class="violin-peg-shaft" d="M138 213L166 191M173 211L201 190M140 287L168 309M175 289L203 311"/>
      <ellipse cx="164" cy="191" rx="19" ry="9" transform="rotate(-35 164 191)"/>
      <ellipse cx="202" cy="190" rx="19" ry="9" transform="rotate(-35 202 190)"/>
      <ellipse cx="166" cy="309" rx="19" ry="9" transform="rotate(35 166 309)"/>
      <ellipse cx="204" cy="311" rx="19" ry="9" transform="rotate(35 204 311)"/>
    </g>
    <path class="violin-f-hole" d="M742 177C730 187 727 198 731 211L737 229C739 235 735 239 728 244M748 323C736 313 733 301 737 289L743 271C745 265 741 261 734 256"/>
    <path class="violin-f-hole" d="M1002 177C1014 187 1017 198 1013 211L1007 229C1005 235 1009 239 1016 244M996 323C1008 313 1011 301 1007 289L1001 271C999 265 1003 261 1010 256"/>
    <circle class="violin-f-hole-nick" cx="734" cy="229" r="4"/><circle class="violin-f-hole-nick" cx="1009" cy="229" r="4"/>
    <path class="violin-tailpiece" d="M909 228Q977 231 1056 241L1063 250L1056 259Q977 269 909 272L894 260V240Z"/>
    <path class="violin-tailpiece-inlay" d="M921 239Q978 241 1038 248M921 261Q978 259 1038 252"/>
    <path class="violin-chinrest" d="M930 326Q990 311 1058 329L1070 350Q1015 371 954 356Q934 349 930 326Z"/>
    <path class="violin-chinrest-edge" d="M939 331Q994 320 1055 335"/>
    <path class="violin-bridge-svg" d="M866 209Q877 199 888 209L894 224L891 274L886 292Q879 299 872 290L866 270L863 229Z"/>
    <path class="violin-bridge-cutout" d="M870 218Q880 222 890 217M872 280Q880 275 889 281"/>
    <path class="violin-bridge-foot" d="M866 286L894 286M867 292L892 292"/>
    ${stringMarkup}
    <path class="violin-tailgut" d="M1056 250L1080 250"/>
    <ellipse class="violin-endpin" cx="1082" cy="250" rx="11" ry="8"/>
    <g class="violin-fine-tuners"><circle cx="918" cy="225" r="4"/><circle cx="918" cy="241" r="4"/><circle cx="918" cy="258" r="4"/><circle cx="918" cy="275" r="4"/></g>
  </svg>`;
}
function renderFluteSvg(){
  const keys=[
    ['T',382,132,'thumb'],['B',420,140,'lever'],['Bb',452,140,'lever'],
    ['L1',485,190,'main'],['L2',550,190,'main'],['L3',615,190,'main'],['G#',665,194,'lever'],
    ['R1',735,190,'main'],['R2',800,190,'main'],['R3',865,190,'main'],
    ['D',925,143,'trill'],['Eb',957,218,'trill'],['C',990,143,'trill'],['C#',1022,218,'trill'],['Bfoot',1090,216,'foot']
  ];
  const keyMarkup=keys.map(([key,x,y,type])=>{
    const main=type==='main',foot=type==='foot',r=main?17:foot?14:12,ry=main?14:foot?11:9;
    const rodY=y<165?124:226,armX=x+(key==='G#'?18:0);
    const label=key.replace('#','♯');
    return `<g class="wind-key flute-key open ${type}" data-key="${key}" data-finger="${label}">
      <circle class="flute-key-hit" cx="${x}" cy="${y}" r="${main?27:23}"/>
      <path class="flute-key-arm-shadow" d="M${x} ${y+ry-2}L${armX} ${rodY}"/>
      <path class="flute-key-arm" d="M${x} ${y+ry-2}L${armX} ${rodY}"/>
      <circle class="flute-post" cx="${armX}" cy="${rodY}" r="4"/>
      <ellipse class="key-rim" cx="${x}" cy="${y}" rx="${r}" ry="${ry}"/>
      <circle class="key-pad" cx="${x}" cy="${y}" r="${main?10:8}"/>
      <ellipse class="flute-pad-glint" cx="${x-3}" cy="${y-4}" rx="${main?4:3}" ry="2"/>
      <text class="flute-key-label" x="${x}" y="${main||foot?249:y-16}">${label}</text>
    </g>`;
  }).join('');
  const posts=[388,425,485,550,615,665,735,800,865,925,990,1022,1072].map((x,i)=>`<circle class="flute-post" cx="${x}" cy="${i<2?124:226}" r="3.5"/>`).join('');
  return `<svg class="flute-diagram" viewBox="0 0 1200 330" role="img" aria-label="Concert flute with headjoint, crown, lip plate, embouchure hole, silver body and footjoint, key rods, posts, and playable keys">
    <defs>
      <linearGradient id="fluteMetal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#707a7b"/><stop offset=".13" stop-color="#f9fbfa"/><stop offset=".31" stop-color="#b9c0c0"/><stop offset=".48" stop-color="#f5f7f5"/><stop offset=".68" stop-color="#a7aeae"/><stop offset=".86" stop-color="#eef0ee"/><stop offset="1" stop-color="#737b7c"/></linearGradient>
      <linearGradient id="fluteRodMetal" x1="0" x2="1"><stop stop-color="#697172"/><stop offset=".22" stop-color="#f7f8f7"/><stop offset=".5" stop-color="#9aa1a1"/><stop offset=".78" stop-color="#fff"/><stop offset="1" stop-color="#727a7b"/></linearGradient>
      <linearGradient id="fluteCupMetal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".35" stop-color="#b9c0bf"/><stop offset=".58" stop-color="#f9fbf8"/><stop offset="1" stop-color="#778080"/></linearGradient>
      <linearGradient id="fluteInside" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#202729"/><stop offset=".5" stop-color="#090d0e"/><stop offset="1" stop-color="#485153"/></linearGradient>
      <filter id="fluteShadow" x="-.1" y="-.5" width="1.2" height="2"><feGaussianBlur stdDeviation="6"/></filter>
    </defs>
    <ellipse class="flute-shadow" cx="600" cy="258" rx="510" ry="16" filter="url(#fluteShadow)"/>
    <path class="flute-tube-shadow" d="M80 152Q80 137 99 137H1002Q1025 137 1043 147L1110 153Q1140 157 1140 179Q1140 200 1110 204L1041 212Q1022 218 1002 218H99Q80 218 80 202Z"/>
    <path class="flute-tube" d="M80 148Q80 134 99 134H1001Q1024 134 1042 144L1111 150Q1132 152 1140 167V185Q1132 201 1111 203L1041 210Q1023 216 1001 216H99Q80 216 80 202Z"/>
    <path class="flute-headjoint" d="M102 139H348V211H102Q80 211 80 194V156Q80 139 102 139Z"/>
    <path class="flute-body-joint" d="M348 139H1004V211H348Z"/>
    <path class="flute-footjoint" d="M1000 145Q1023 145 1042 151L1112 157Q1130 159 1137 171V184Q1129 196 1111 198L1041 205Q1020 211 1000 211Z"/>
    <path class="flute-cylinder-highlight" d="M103 145H1004Q1028 145 1046 153L1110 159" />
    <path class="flute-cylinder-shadow" d="M102 204H1000Q1022 204 1040 198L1111 192"/>
    <path class="flute-joint-ring" d="M344 137V213M353 138V212M994 141V211M1003 143V210"/>
    <ellipse class="flute-crown" cx="80" cy="175" rx="12" ry="37"/>
    <ellipse class="flute-crown-cap" cx="74" cy="175" rx="7" ry="26"/>
    <path class="flute-lip-plate" d="M170 148Q176 119 208 115Q241 117 251 145L247 157Q214 151 174 165Z"/>
    <ellipse class="embouchure" cx="211" cy="139" rx="15" ry="6"/>
    <ellipse class="flute-embouchure-inner" cx="211" cy="139" rx="9" ry="3"/>
    <path class="flute-rod-shadow" d="M382 125H909M392 230H913M930 125H1025M936 230H1051"/>
    <path class="flute-rod" d="M382 123H909M392 228H913M930 123H1025M936 228H1051"/>
    <path class="flute-rod-link" d="M485 178V123M550 178V228M615 178V123M665 182V228M735 178V123M800 178V228M865 178V123M925 131V123M957 209V228M990 131V123M1022 209V228"/>
    <g class="flute-tone-holes"><circle cx="485" cy="177" r="9"/><circle cx="550" cy="177" r="9"/><circle cx="615" cy="177" r="9"/><circle cx="665" cy="181" r="8"/><circle cx="735" cy="177" r="9"/><circle cx="800" cy="177" r="9"/><circle cx="865" cy="177" r="9"/></g>
    <path class="flute-foot-key-arm" d="M1062 206L1088 230M1100 199L1110 223"/>
    <ellipse class="flute-foot-cup" cx="1090" cy="231" rx="17" ry="8"/>
    <ellipse class="flute-foot-cup" cx="1114" cy="224" rx="13" ry="7"/>
    <ellipse class="flute-bell-rim" cx="1137" cy="178" rx="5" ry="16"/>
    <ellipse class="flute-bell-opening" cx="1138" cy="178" rx="2.5" ry="10"/>
    <g class="flute-key-posts">${posts}</g>${keyMarkup}
  </svg>`;
}
function renderClarinetSvg(){
  const keys=[
    ['T',74,329,'back'],['R',118,329,'back'],
    ['L1',220,356,'ring'],['L2',220,416,'ring'],['L3',220,476,'tone'],
    ['R1',220,625,'ring'],['R2',220,685,'ring'],['R3',220,745,'ring'],
    ['A',277,356,'side'],['G#-side',281,411,'side'],['Eb',158,469,'side'],['B',281,536,'side'],
    ['C#-L',151,608,'pinky'],['E/B-L',151,653,'pinky'],['F-L',151,698,'pinky'],['F#-L',151,743,'pinky'],['G#-L',151,788,'pinky'],
    ['E/B-R',289,608,'pinky'],['F-R',289,653,'pinky'],['F#-R',289,698,'pinky'],['G#-R',289,743,'pinky']
  ];
  const actionByKey={'E/B-L':'E/B','E/B-R':'E/B','F-L':'F','F-R':'F','F#-L':'F#','F#-R':'F#','G#-L':'G#','G#-R':'G#','C#-L':'C#'};
  const fingerForKey={T:'Left thumb · thumb hole',R:'Left thumb · register vent',L1:'Left index · ring',L2:'Left middle · ring',L3:'Left ring finger · tone hole',R1:'Right index · ring',R2:'Right middle · ring',R3:'Right ring finger · tone hole',A:'Left index · A key','G#-side':'Left index · side G-sharp key',Eb:'Left little finger · E-flat sliver key',B:'Right little finger · B/F-sharp sliver key','C#-L':'Left little finger · C-sharp/G-sharp key','E/B-L':'Left little finger · low E/B key','F-L':'Left little finger · low F/C key','F#-L':'Left little finger · low F-sharp/C-sharp key','G#-L':'Left little finger · G-sharp/D-sharp key','E/B-R':'Right little finger · low E/B key','F-R':'Right little finger · low F/C key','F#-R':'Right little finger · low F-sharp/C-sharp key','G#-R':'Right little finger · G-sharp/D-sharp key'};
  const keyMarkup=keys.map(([key,x,y,type])=>{
    const computerKey=clarinetComputerKeyByModelKey[key]||'';
    const action=actionByKey[key]||key, label=key==='G#-side'?'G♯ side':key==='B'?'B/F♯':key.replace('&','&amp;').replace('#','♯'), isMain=type==='ring'||type==='tone';
    const target=isMain?17:type==='back'?16:15;
    const armX=type==='ring'||type==='tone'?267:type==='back'?x: x<200?180:264;
    const arm=isMain?`<path class="clarinet-key-arm-shadow" d="M${x+12} ${y}L${armX} ${y}"/><path class="clarinet-key-arm" d="M${x+12} ${y}L${armX} ${y}"/>`:type==='back'?'':`<path class="clarinet-key-arm-shadow" d="M${x+(x<200?10:-10)} ${y}L${armX} ${y}"/><path class="clarinet-key-arm" d="M${x+(x<200?10:-10)} ${y}L${armX} ${y}"/>`;
    const hinge=type==='back'?'':`<circle class="clarinet-hinge" cx="${armX}" cy="${y}" r="3.4"/><circle class="clarinet-hinge-pin" cx="${armX}" cy="${y}" r="1.2"/>`;
    const face=type==='ring'?`<circle class="clarinet-ring-hole" cx="${x}" cy="${y}" r="10"/>`:type==='tone'?`<circle class="clarinet-hole-edge" cx="${x}" cy="${y}" r="12"/><circle class="clarinet-hole" cx="${x}" cy="${y}" r="8"/>`:type==='pinky'?`<ellipse class="clarinet-pinky-touch" cx="${x}" cy="${y}" rx="9" ry="14" transform="rotate(-22 ${x} ${y})"/>`:type==='back'?(key==='T'?`<circle class="clarinet-hole-edge" cx="${x}" cy="${y}" r="9"/><circle class="clarinet-hole" cx="${x}" cy="${y}" r="5"/>`:`<ellipse class="clarinet-cup" cx="${x}" cy="${y}" rx="11" ry="7"/>`):`<ellipse class="clarinet-cup" cx="${x}" cy="${y}" rx="12" ry="8" transform="rotate(-16 ${x} ${y})"/><circle class="clarinet-cup-screw" cx="${x-4}" cy="${y}" r="1.4"/>`;
    const labelX=type==='ring'||type==='tone'?x+28:type==='pinky'&&x<200?x-14:x+18, labelY=y+3;
    const keyboard=computerKey?`<text class="clarinet-computer-key" x="${labelX}" y="${y+15}">${computerKey}</text>`:'';
    const names=type==='pinky'?`<text class="clarinet-key-name" x="${labelX}" y="${labelY}">${label.replace('-L',' · LH').replace('-R',' · RH')}</text>`:`<text class="clarinet-key-name" x="${labelX}" y="${labelY}">${label}</text>`;
    return `<g class="wind-key clarinet-key ${type} open" data-key="${key}" data-function="${action}" data-finger="${fingerForKey[key]}" data-computer-key="${computerKey||''}" aria-label="${fingerForKey[key]}"><circle class="clarinet-touch-target" cx="${x}" cy="${y}" r="${target}"/>${arm}${hinge}${type==='ring'?`<circle class="key-rim" cx="${x}" cy="${y}" r="16"/>`:''}${face}${type==='side'||type==='pinky'||type==='back'&&key==='R'?`<circle class="clarinet-key-cap" cx="${x}" cy="${y}" r="${type==='pinky'?6:5}"/>`:''}${names}${keyboard}</g>`;
  }).join('');
  const posts=[[267,340],[267,400],[267,460],[267,520],[267,610],[267,655],[267,700],[267,745],[174,340],[174,395],[174,450],[174,605],[174,650],[174,695],[174,740],[174,785]].map(([x,y])=>`<circle class="clarinet-post" cx="${x}" cy="${y}" r="3"/>`).join('');
  return `<svg class="clarinet-diagram rebuilt" viewBox="0 0 420 1120" role="img" aria-label="Boehm B-flat clarinet, front keywork view with six main finger positions in one line, side keys and duplicated left and right pinky stacks; a rear inset shows the left-thumb hole and register key"><defs>
    <linearGradient id="clarinetBody" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#050706"/><stop offset=".12" stop-color="#343a34"/><stop offset=".24" stop-color="#141a17"/><stop offset=".52" stop-color="#070a09"/><stop offset=".76" stop-color="#252b26"/><stop offset=".9" stop-color="#111613"/><stop offset="1" stop-color="#030504"/></linearGradient>
    <linearGradient id="clarinetSilver" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#656a67"/><stop offset=".18" stop-color="#f1f1e9"/><stop offset=".34" stop-color="#9a9f9b"/><stop offset=".52" stop-color="#fffef6"/><stop offset=".72" stop-color="#888e8a"/><stop offset=".88" stop-color="#f5f3ea"/><stop offset="1" stop-color="#646a66"/></linearGradient>
    <linearGradient id="clarinetReed" x1="0" x2="1"><stop stop-color="#705039"/><stop offset=".45" stop-color="#d1ae83"/><stop offset="1" stop-color="#684832"/></linearGradient>
    <linearGradient id="clarinetBell" x1="0" x2="1"><stop stop-color="#090d0b"/><stop offset=".25" stop-color="#292e29"/><stop offset=".5" stop-color="#080b09"/><stop offset=".78" stop-color="#3b403a"/><stop offset="1" stop-color="#080b09"/></linearGradient></defs>
    <ellipse class="clarinet-shadow" cx="210" cy="1084" rx="104" ry="15"/><path class="clarinet-bell" d="M169 899H251V985Q251 1015 278 1037Q307 1058 329 1082Q210 1110 91 1082Q113 1058 142 1037Q169 1015 169 985Z"/><ellipse class="clarinet-bell-rim" cx="210" cy="1082" rx="119" ry="25"/><ellipse class="clarinet-bell-opening" cx="210" cy="1082" rx="84" ry="12"/>
    <path class="clarinet-joint" d="M174 222Q210 213 246 222V570H174Z"/><path class="clarinet-joint" d="M174 586H246V913Q210 923 174 913Z"/><path class="clarinet-barrel" d="M175 145Q210 137 245 145V225Q210 235 175 225Z"/><path class="clarinet-mouthpiece" d="M187 24Q210 11 233 24L245 140Q210 151 175 140Z"/><path class="clarinet-reed" d="M198 26Q210 35 222 26L226 133Q210 140 194 133Z"/><path class="clarinet-ligature" d="M175 65Q210 77 245 65M178 111Q210 121 242 111"/><path class="clarinet-ligature-screw" d="M237 66L253 69L251 82L237 79M234 111L250 114L248 127L234 124"/>
    <path class="clarinet-body-highlight" d="M183 227V565M183 591V905M190 245V550M190 610V886"/><path class="clarinet-body-edge" d="M242 244V558M242 608V889"/><path class="clarinet-joint-ring" d="M167 215Q210 226 253 215M167 238Q210 249 253 238M167 566Q210 578 253 566M167 585Q210 597 253 585M167 908Q210 920 253 908M169 932Q210 946 251 932M143 1002Q210 1024 277 1002"/>
    <g class="clarinet-tone-holes"><circle cx="220" cy="356" r="12"/><circle cx="220" cy="416" r="12"/><circle cx="220" cy="476" r="12"/><circle cx="220" cy="625" r="12"/><circle cx="220" cy="685" r="12"/><circle cx="220" cy="745" r="12"/></g>
    <path class="clarinet-key-rod-shadow" d="M267 330V540M267 600V820M174 330V540M174 600V820"/><path class="clarinet-key-rod" d="M267 330V540M267 600V820M174 330V540M174 600V820"/><path class="clarinet-linkage" d="M220 356H267M220 416H267M220 476H267M220 625H267M220 685H267M220 745H267M174 600V810M267 600V810"/>
    <g class="clarinet-thumb-inset"><rect x="20" y="270" width="138" height="205" rx="12"/><text x="89" y="292" text-anchor="middle">REAR · LEFT THUMB</text><path d="M57 308Q89 300 121 308V454Q89 463 57 454Z"/></g>
    <path class="clarinet-thumb-rest" d="M251 844Q281 830 296 850L291 900Q272 910 254 896Z"/><path class="clarinet-thumb-rest-highlight" d="M260 852Q274 846 285 853"/>${posts}${keyMarkup}</svg>`;
}function updateWindDiagram(pressedKeys){
  const pressed=new Set(pressedKeys);art.querySelectorAll('.wind-key[data-key]').forEach(key=>{const isPressed=pressed.has(key.dataset.key)||pressed.has(key.dataset.function);key.classList.toggle('pressed',isPressed);key.classList.toggle('open',!isPressed);key.setAttribute('aria-pressed',String(isPressed))});
}
function buildClarinetViewControls(svg){
  const toolbar=document.createElement('div');toolbar.className='clarinet-view-tools';toolbar.setAttribute('aria-label','Clarinet viewing controls');
  const views={Closeup:[18,250,385,650],Full:[0,0,420,1120],Upper:[130,300,220,300],Lower:[130,555,220,305],Thumb:[18,270,150,220]};let view='Full',zoom=1,rotated=false;
  const apply=()=>{const [x,y,w,h]=views[view],nextW=w/zoom,nextH=h/zoom;svg.setAttribute('viewBox',`${x+(w-nextW)/2} ${y+(h-nextH)/2} ${nextW} ${nextH}`);svg.classList.toggle('rotated',rotated);toolbar.querySelectorAll('[data-view]').forEach(button=>{const selected=button.dataset.view===view;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected))});const rotateButton=toolbar.querySelector('.rotate-button');if(rotateButton)rotateButton.setAttribute('aria-pressed',String(rotated))};
  Object.keys(views).forEach(name=>{const button=makeButton(name,'clarinet-view-button');button.dataset.view=name;button.setAttribute('aria-label','View clarinet '+name.toLowerCase()+' section');button.setAttribute('aria-pressed',String(name===view));button.addEventListener('click',()=>{view=name;zoom=1;apply();document.querySelector('#stage').scrollTop=0});toolbar.append(button)});
  const minus=makeButton('−','clarinet-view-button zoom-button');minus.setAttribute('aria-label','Zoom out on clarinet');minus.addEventListener('click',()=>{zoom=Math.max(.75,zoom/1.2);apply()});
  const plus=makeButton('+','clarinet-view-button zoom-button');plus.setAttribute('aria-label','Zoom in on clarinet');plus.addEventListener('click',()=>{zoom=Math.min(2.5,zoom*1.2);apply()});
  const rotate=makeButton('↻','clarinet-view-button rotate-button');rotate.setAttribute('aria-label','Rotate clarinet view');rotate.setAttribute('aria-pressed',String(rotated));rotate.addEventListener('click',()=>{rotated=!rotated;rotate.setAttribute('aria-pressed',String(rotated));apply()});toolbar.append(minus,plus,rotate);apply();return toolbar;
}function sameKeySet(left,right){return left.size===right.size&&[...left].every(key=>right.has(key))}
function buildWind(id){
  const fingeringMap=id==='flute'?{
    C5:['L1','Eb'],D5:['T','L2','L3','R1','R2','R3'],E5:['T','L2','L3','R1','R2','R3','Eb'],F5:['T','L1','L2','L3','R1','R2','Eb'],G5:['T','L1','L2','L3','R1','Eb'],A5:['T','L1','L2','L3','G#','Eb'],B5:['T','L1','R1','Eb'],
    C6:['B','L1','Eb'],D6:['T','L2','L3','Eb'],E6:['T','L1','L2','L3','G#','R1','R2','R3','Eb'],F6:['T','L1','L2','L3','R1','R2','Eb'],G6:['L1','L2','L3','Eb'],A6:['T','L2','R1','Eb'],B6:['T','R1','D'],C7:['L1','L2','L3','G#','R1','Bfoot']
  }:{
    // Boehm-system standard fingerings transcribed from the Woodwind Fingering Guide.
    E3:['T','L1','L2','L3','R1','R2','R3','E/B'],F3:['T','L1','L2','L3','R1','R2','R3','F'],'F♯3':['T','L1','L2','L3','R1','R2','R3','F#'],G3:['T','L1','L2','L3','R1','R2','R3'],'G♯3':['T','L1','L2','L3','R1','R2','R3','G#'],A3:['T','L1','L2','L3','R1','R2'],'A♯3':['T','L1','L2','L3','R1'],B3:['T','L1','L2','L3','R2'],C4:['T','L1','L2','L3'],'C♯4':['T','L1','L2','L3','C#'],D4:['T','L1','L2'],'D♯4':['T','L1','L2','Eb'],E4:['T','L1'],F4:['T'],'F♯4':['L1'],G4:[],'G♯4':['G#-side'],A4:['A'],'A♯4':['R','A'],B4:['T','R','L1','L2','L3','R1','R2','R3','E/B'],C5:['T','R','L1','L2','L3','R1','R2','R3','F'],'C♯5':['T','R','L1','L2','L3','R1','R2','R3','F#'],D5:['T','R','L1','L2','L3','R1','R2','R3'],'D♯5':['T','R','L1','L2','L3','R1','R2','R3','G#'],E5:['T','R','L1','L2','L3','R1','R2'],F5:['T','R','L1','L2','L3','R1'],'F♯5':['T','R','L1','L2','L3','R2'],G5:['T','R','L1','L2','L3'],'G♯5':['T','R','L1','L2','L3','C#'],A5:['T','R','L1','L2'],'A♯5':['T','R','L1','L2','Eb'],B5:['T','R','L1'],C6:['T','R'],'C♯6':['T','R','L2','L3','R1','R2'],D6:['T','R','L2','L3','R1','G#'],'D♯6':['T','R','L2','L3','R1','B','G#'],E6:['T','R','L2','L3','G#'],F6:['T','R','L2','L3','C#','G#'],'F♯6':['T','R','L2','G#'],G6:['T','R','L2','R1','R2','G#']
  };
  const pressed=new Set(),heldDirectNoteKeys=new Set();let selectedWrittenMidi=null,highRegister=false,practiceTarget=null,fingerGuide=true,practiceStatus=null,keyboardNote={code:null,label:null,chartLabel:null,voice:null},registerLatched=false,keyboardMode=currentClarinetKeyboardMode,clarinetAccidental='natural',startNoteShortcut=()=>false,setAccidental=()=>{},stopOpenClarinet=()=>{},fluteAccidental='natural',fluteKeyboardNote={code:null,label:null,voice:null},startFluteNoteShortcut=()=>false,setFluteAccidental=()=>{},setFluteRegister=()=>{};
  art.innerHTML=id==='flute'?renderFluteSvg():renderClarinetSvg();
  const clarinetFunctions=new Map([...art.querySelectorAll('.clarinet-key')].map(key=>[key.dataset.key,key.dataset.function||key.dataset.key]));
  const currentFingering=()=>id==='clarinet'?new Set([...pressed].map(key=>clarinetFunctions.get(key)||key)):pressed;
  if(id==='clarinet')controls.append(buildClarinetViewControls(art.querySelector('.clarinet-diagram')));
  if(id==='flute'){const embouchure=art.querySelector('.embouchure');embouchure.setAttribute('role','button');embouchure.setAttribute('tabindex','0');embouchure.setAttribute('aria-label','Switch to the upper flute octave');embouchure.setAttribute('aria-pressed','false');embouchure.addEventListener('click',()=>setFluteRegister(!highRegister));embouchure.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.repeat){event.preventDefault();embouchure.click()}});}
  if(id==='clarinet'){
    const mouthpiece=art.querySelector('.clarinet-mouthpiece');let openVoice=null;
    mouthpiece.setAttribute('role','button');mouthpiece.setAttribute('tabindex','0');mouthpiece.setAttribute('aria-label','Hold the clarinet mouthpiece to play open written G4');mouthpiece.setAttribute('aria-pressed','false');
    const startOpen=event=>{if(heldDirectNoteKeys.size){clearDirectNoteState(true);stopInstrumentSounds('clarinet',true);updateWindDiagram(pressed)}if(pressed.size||openVoice)return;if(event){event.preventDefault();try{mouthpiece.setPointerCapture(event.pointerId)}catch{}}void ensureAudioReady();openVoice=playInstrumentNote('clarinet',midiForName('G4')-2,.24,'Open G4 · breath');mouthpiece.classList.add('mouthpiece-active');mouthpiece.setAttribute('aria-pressed','true');document.querySelector('#note-info').textContent=`Clarinet · Written G4 · concert ${pitchName(midiForName('G4')-2)} · open fingering`;if(practiceStatus&&practiceTarget==='G4'){practiceStatus.textContent='Correct · Written G4 · concert '+pitchName(midiForName('G4')-2);practiceStatus.classList.add('practice-success')}};
    const stopOpen=()=>{if(!openVoice)return;stopVoice(openVoice,false);openVoice=null;mouthpiece.classList.remove('mouthpiece-active');mouthpiece.setAttribute('aria-pressed','false')};stopOpenClarinet=stopOpen;
    mouthpiece.addEventListener('pointerdown',startOpen);mouthpiece.addEventListener('pointerup',stopOpen);mouthpiece.addEventListener('pointercancel',stopOpen);mouthpiece.addEventListener('lostpointercapture',stopOpen);mouthpiece.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.repeat){event.preventDefault();startOpen()}});mouthpiece.addEventListener('keyup',event=>{if(event.key==='Enter')stopOpen()});
  }  const heldInputs=new Map(),heldComputerKeys=new Map();
  const clearDirectNoteState=(immediate=true)=>{heldDirectNoteKeys.clear();registerLatched=false;if(keyboardNote.voice)stopVoice(keyboardNote.voice,immediate,.006);keyboardNote={code:null,label:null,chartLabel:null,voice:null}};
  const stopPendingWindNotes=()=>{for(const note of pendingNotes[id]||[])stopVoice(note,true);pendingNotes[id]=[]};
  const pressWindKey=(key,source)=>{if(id==='clarinet'){void ensureAudioReady();stopOpenClarinet();if(heldDirectNoteKeys.size){clearDirectNoteState(true);stopInstrumentSounds('clarinet',true);stopPendingWindNotes()}}const keyName=key.dataset.key,holders=heldInputs.get(keyName)||new Set();if(holders.has(source))return;holders.add(source);heldInputs.set(keyName,holders);if(pressed.has(keyName))return;pressed.add(keyName);updateWindDiagram(pressed);playRecognizedFingering()};
  const releaseWindKey=(key,source)=>{const keyName=key.dataset.key,holders=heldInputs.get(keyName);if(!holders?.has(source))return;holders.delete(source);if(holders.size)return;heldInputs.delete(keyName);pressed.delete(keyName);updateWindDiagram(pressed);if(pressed.size){playRecognizedFingering();return}stopInstrumentSounds(id,false,id==='clarinet'?.008:.11);stopPendingWindNotes();document.querySelector('#note-info').textContent=`${info[id].name} · Released · all keys open`};
  const resetClarinetInput=()=>{clearDirectNoteState(true);pressed.clear();heldInputs.clear();heldComputerKeys.clear();stopOpenClarinet();window.clearTimeout(clarinetRhythmFingeringTimer);clarinetRhythmFingeringTimer=0;selectedWrittenMidi=null;stopInstrumentSounds('clarinet',true);stopPendingWindNotes();updateWindDiagram(pressed)};
  clearWindControls=()=>{if(id==='flute')releaseFluteKeyboard();if(id==='clarinet')resetClarinetInput();else{pressed.clear();heldInputs.clear();heldComputerKeys.clear();updateWindDiagram(pressed);stopInstrumentSounds(id,true);stopPendingWindNotes()}};
  art.querySelectorAll('.wind-key[data-key]').forEach(key=>{
    key.setAttribute('role','button');key.setAttribute('tabindex','0');key.setAttribute('aria-pressed','false');key.setAttribute('aria-label',id==='clarinet'?`Press ${key.dataset.key} with ${key.dataset.finger||'the correct finger'}`:`Press flute key ${key.dataset.key}`);
    if(id==='clarinet'){
      key.addEventListener('pointerdown',event=>{event.preventDefault();pressWindKey(key,`pointer:${event.pointerId}`);try{key.setPointerCapture(event.pointerId)}catch{}});
      const releasePointer=event=>releaseWindKey(key,`pointer:${event.pointerId}`);
      key.addEventListener('pointerup',releasePointer);key.addEventListener('pointercancel',releasePointer);key.addEventListener('lostpointercapture',releasePointer);
      key.addEventListener('keydown',event=>{if(keyboardMode==='physical'&&event.key==='Enter'&&!event.repeat){event.preventDefault();pressWindKey(key,`keyboard:${event.key}`)}});
      key.addEventListener('keyup',event=>{if(keyboardMode==='physical'&&event.key==='Enter')releaseWindKey(key,`keyboard:${event.key}`)});
    }else{
      key.addEventListener('click',()=>{const keyName=key.dataset.key;if(pressed.has(keyName))pressed.delete(keyName);else pressed.add(keyName);updateWindDiagram(pressed);playRecognizedFingering()});
      key.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.repeat){event.preventDefault();key.click()}});
    }
  });
  if(id==='clarinet'){
    const isTypingTarget=target=>target instanceof Element&&!!target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]');
    const clearPhysicalKeyboard=()=>{for(const [code,key] of heldComputerKeys){const keyName=key.dataset.key,holders=heldInputs.get(keyName);holders?.delete(`computer:${code}`);if(!holders?.size){heldInputs.delete(keyName);pressed.delete(keyName)}}heldComputerKeys.clear();updateWindDiagram(pressed)};
    const refreshNoteShortcut=()=>{
      const code=[...heldDirectNoteKeys].at(-1);
      if(!code){const oldVoice=keyboardNote.voice,startedAt=keyboardNote.startedAt||performance.now(),rhythmStateForNote=rhythmState?.instrument==='clarinet'?rhythmState:null,minAudibleDurationMs=rhythmStateForNote?Math.max(420,(rhythmStateForNote.stepBeats||.5)*60000/(rhythmStateForNote.bpm||120)*.9):220,releaseDelay=oldVoice?Math.max(0,minAudibleDurationMs-(performance.now()-startedAt)):0;keyboardNote={code:null,label:null,chartLabel:null,voice:null};if(oldVoice){if(releaseDelay)window.setTimeout(()=>stopVoice(oldVoice,false,.09),releaseDelay);else stopVoice(oldVoice,false,.008)}updateWindDiagram(pressed);if(pressed.size)playRecognizedFingering();else{if(!releaseDelay)stopInstrumentSounds('clarinet',false,.008);stopPendingWindNotes();document.querySelector('#note-info').textContent='Clarinet · Released'}return false}
      const baseLabel=clarinetNoteKeyboardMap[code];if(!baseLabel)return false;
      const naturalLabel=registerLatched?baseLabel.replace(/4$/,'5'):baseLabel;
      const adjustment=clarinetAccidental==='sharp'?1:clarinetAccidental==='flat'?-1:0,writtenMidi=midiForName(naturalLabel)+adjustment;
      const symbol=clarinetAccidental==='sharp'?'♯':clarinetAccidental==='flat'?'♭':'';
      const label=`${naturalLabel[0]}${symbol}${naturalLabel.slice(1)}`;
      const chartLabel=Object.keys(fingeringMap).find(candidate=>midiForName(candidate)===writtenMidi);if(!chartLabel){stopInstrumentSounds('clarinet',true);stopPendingWindNotes();keyboardNote={code,label,chartLabel:null,voice:null};document.querySelector('#note-info').textContent=`Clarinet · No chart fingering for ${label}`;return false}
      if(keyboardNote.code===code&&keyboardNote.label===label&&keyboardNote.voice&&!keyboardNote.voice.stopped)return true;
      if(keyboardNote.voice)stopVoice(keyboardNote.voice,true);
      stopInstrumentSounds('clarinet',true);stopPendingWindNotes();
      const concertMidi=writtenMidi-2;keyboardNote={code,label,chartLabel,voice:null,startedAt:performance.now()};selectedWrittenMidi=writtenMidi;
      updateWindDiagram(new Set(fingeringMap[chartLabel]||[]));keyboardNote.voice=playInstrumentNote('clarinet',concertMidi,.24,`Keyboard note · Written ${label}`);
      document.querySelector('#note-info').textContent=`Clarinet · Written ${label} · concert ${pitchName(concertMidi)} · keyboard note`;
      if(practiceStatus&&practiceTarget){const hit=midiForName(practiceTarget)===writtenMidi;practiceStatus.textContent=hit?`Correct · Written ${label} · concert ${pitchName(concertMidi)}`:`Detected ${label} · keep trying for ${practiceTarget}`;practiceStatus.classList.toggle('practice-success',hit)}
      return true;
    };
    startNoteShortcut=code=>{
      if(keyboardMode!=='notes'||!clarinetNoteKeyboardMap[code])return false;
      void ensureAudioReady();
      if(!heldDirectNoteKeys.size){stopOpenClarinet();clearPhysicalKeyboard();pressed.clear();heldInputs.clear();stopInstrumentSounds('clarinet',true);stopPendingWindNotes()}
      heldDirectNoteKeys.add(code);return refreshNoteShortcut();
    };
    const releaseNoteShortcut=code=>{if(!heldDirectNoteKeys.delete(code))return false;return refreshNoteShortcut()};
    const releaseRegisterModifier=()=>{if(!registerLatched)return;registerLatched=false;if(heldDirectNoteKeys.size)refreshNoteShortcut()};
    releaseClarinetKeyboard=()=>{resetClarinetInput()};
    clarinetKeyboardKeydown=event=>{
      if(player.classList.contains('hidden')||player.dataset.instrument!=='clarinet'||isTypingTarget(event.target)||event.ctrlKey||event.altKey||event.metaKey)return;
      if(event.code==='Space'&&!document.querySelector('#song-picker').classList.contains('hidden'))return;
      if(event.code==='Space'){event.preventDefault();if(!event.repeat){if(rhythmState?.instrument==='clarinet')toggleRhythmPause();else{stopPlayback();document.querySelector('#sound-caption').textContent='Playback stopped'}}return}
      if(event.code==='BracketLeft'||event.code==='BracketRight'){event.preventDefault();if(!event.repeat)setAccidental(event.code==='BracketRight'?'sharp':'flat');return}
      if(keyboardMode==='notes'){
        if(event.code==='KeyW'){event.preventDefault();if(!registerLatched){registerLatched=true;if(heldDirectNoteKeys.size)refreshNoteShortcut()}return}
        if(clarinetNoteKeyboardMap[event.code]){event.preventDefault();if(!event.repeat)startNoteShortcut(event.code);return}
        return;
      }
      const modelKey=clarinetKeyboardMap[event.code];if(!modelKey)return;event.preventDefault();if(event.repeat||heldComputerKeys.has(event.code))return;
      const key=art.querySelector(`.clarinet-key[data-key="${modelKey}"]`);if(!key)return;heldComputerKeys.set(event.code,key);pressWindKey(key,`computer:${event.code}`);
    };
    clarinetKeyboardKeyup=event=>{if(player.dataset.instrument!=='clarinet')return;if(event.code==='Space'){event.preventDefault();return}if(heldDirectNoteKeys.has(event.code)){event.preventDefault();releaseNoteShortcut(event.code);return}if(event.code==='KeyW'&&registerLatched&&keyboardMode==='notes'){event.preventDefault();releaseRegisterModifier();return}const key=heldComputerKeys.get(event.code);if(!key)return;event.preventDefault();heldComputerKeys.delete(event.code);releaseWindKey(key,`computer:${event.code}`)};
  }  let clarinetRhythmFingeringTimer=0;
  function playRecognizedFingering(){
    const evaluate=()=>{
      const soundingKeys=currentFingering(),matches=notes[id].filter(([label])=>fingeringMap[label]&&sameKeySet(soundingKeys,new Set(fingeringMap[label])));
      if(!matches.length){stopInstrumentSounds(id);for(const note of pendingNotes[id]||[])stopVoice(note,true);pendingNotes[id]=[];document.querySelector('#note-info').textContent=`${info[id].name} · ${pressed.size?'No mapped fingering':'All keys open'}`;return}
      const registerMatches=id==='flute'?matches.filter(candidate=>highRegister?candidate[1]>=84:candidate[1]<84):matches,candidates=registerMatches.length?registerMatches:matches,preferred=selectedWrittenMidi??(id==='flute'?(highRegister?84:72):60),chosen=candidates.reduce((best,candidate)=>Math.abs(candidate[1]-preferred)<Math.abs(best[1]-preferred)?candidate:best,candidates[0]);
      selectedWrittenMidi=chosen[1];const soundingMidi=id==='clarinet'?chosen[1]-2:chosen[1],label=id==='clarinet'?`Written ${chosen[0]} · concert ${pitchName(soundingMidi)}`:chosen[0];if(practiceStatus&&practiceTarget){const hit=chosen[0]===practiceTarget;practiceStatus.textContent=hit?`Correct · ${label}`:`Detected ${label} · keep trying for ${practiceTarget}`;practiceStatus.classList.toggle('practice-success',hit)}
      playInstrumentNote(id,soundingMidi,.24,`Fingering · ${[...pressed].join(', ')||'open'}`);document.querySelector('#note-info').textContent=`${info[id].name} · ${label} · ${[...pressed].join(', ')||'open'}`;
    };
    if(id==='clarinet'&&rhythmState?.instrument==='clarinet'){window.clearTimeout(clarinetRhythmFingeringTimer);clarinetRhythmFingeringTimer=window.setTimeout(evaluate,14);return}
    evaluate();
  }
  if(id==='flute'){
    const fluteControls=document.createElement('section');fluteControls.className='clarinet-practice flute-keyboard-controls';fluteControls.setAttribute('aria-label','Flute keyboard controls');
    const fluteHead=document.createElement('div');fluteHead.className='clarinet-practice-head';
    const fluteTitle=document.createElement('strong');fluteTitle.textContent='Play flute notes with your keyboard';
    const fluteStatus=document.createElement('span');fluteStatus.className='clarinet-practice-status';fluteStatus.setAttribute('aria-live','polite');fluteStatus.textContent='C-B plays C5-B5. Press W for C6-B6.';
    fluteHead.append(fluteTitle,fluteStatus);

    const fluteActions=document.createElement('div');fluteActions.className='clarinet-practice-actions';
    const octaveButton=makeButton('','clarinet-practice-button');
    octaveButton.setAttribute('aria-label','Toggle flute octave');octaveButton.setAttribute('aria-pressed','false');
    octaveButton.addEventListener('click',()=>setFluteRegister(!highRegister));
    fluteActions.append(octaveButton);

    const accidentalControls=document.createElement('div');accidentalControls.className='clarinet-accidental-controls';accidentalControls.setAttribute('aria-label','Flute note modifiers');
    const accidentalLabel=document.createElement('span');accidentalLabel.className='clarinet-accidental-label';accidentalLabel.textContent='Keyboard note modifier';
    const sharpButton=makeButton(String.fromCharCode(0x266f)+' Sharp','clarinet-accidental-button');sharpButton.setAttribute('aria-label','Toggle sharp notes');sharpButton.setAttribute('aria-pressed','false');
    const flatButton=makeButton(String.fromCharCode(0x266d)+' Flat','clarinet-accidental-button');flatButton.setAttribute('aria-label','Toggle flat notes');flatButton.setAttribute('aria-pressed','false');
    setFluteAccidental=mode=>{
      fluteAccidental=fluteAccidental===mode?'natural':mode;
      sharpButton.classList.toggle('active',fluteAccidental==='sharp');flatButton.classList.toggle('active',fluteAccidental==='flat');
      sharpButton.setAttribute('aria-pressed',String(fluteAccidental==='sharp'));flatButton.setAttribute('aria-pressed',String(fluteAccidental==='flat'));
      if(fluteKeyboardNote.code)startFluteNoteShortcut(fluteKeyboardNote.code);
      else fluteStatus.textContent='C-B plays octave '+(highRegister?'6':'5')+' notes; '+(fluteAccidental==='natural'?'natural pitch':fluteAccidental==='sharp'?'sharp pitch selected':'flat pitch selected');
    };
    sharpButton.addEventListener('click',()=>setFluteAccidental('sharp'));flatButton.addEventListener('click',()=>setFluteAccidental('flat'));
    accidentalControls.append(accidentalLabel,sharpButton,flatButton);

    setFluteRegister=high=>{
      highRegister=!!high;
      const embouchure=art.querySelector('.embouchure');
      embouchure.classList.toggle('high-register',highRegister);embouchure.setAttribute('aria-pressed',String(highRegister));
      embouchure.setAttribute('aria-label',highRegister?'Return to flute octave 5':'Switch to flute octave 6');
      octaveButton.textContent='Octave: '+(highRegister?'C6-B6':'C5-B5');
      octaveButton.setAttribute('aria-pressed',String(highRegister));
      document.querySelector('#sound-caption').textContent=highRegister?'Upper flute octave selected':'Middle flute octave selected';
      if(fluteKeyboardNote.code)startFluteNoteShortcut(fluteKeyboardNote.code);
      else if(pressed.size)playRecognizedFingering();
      else fluteStatus.textContent='C-B plays '+(highRegister?'C6-B6':'C5-B5')+'; W or the embouchure toggles octave';
    };

    startFluteNoteShortcut=code=>{
      const baseLabel=fluteNoteKeyboardMap[code];if(!baseLabel)return false;
      const naturalLabel=highRegister?baseLabel.replace(/5$/,'6'):baseLabel;
      const baseMidi=midiForName(naturalLabel),adjustment=fluteAccidental==='sharp'?1:fluteAccidental==='flat'?-1:0,soundingMidi=baseMidi+adjustment;
      const symbol=fluteAccidental==='sharp'?String.fromCharCode(0x266f):fluteAccidental==='flat'?String.fromCharCode(0x266d):'';
      const label=naturalLabel[0]+symbol+naturalLabel.slice(1);
      const chartLabel=fluteAccidental==='natural'?naturalLabel:null;if(!fingeringMap[naturalLabel])return false;
      if(fluteKeyboardNote.code===code&&fluteKeyboardNote.label===label)return true;
      if(fluteKeyboardNote.voice)stopVoice(fluteKeyboardNote.voice,false,.001);
      selectedWrittenMidi=baseMidi;
      updateWindDiagram(chartLabel?new Set(fingeringMap[chartLabel]):new Set());
      fluteKeyboardNote={code,label,voice:null};
      fluteKeyboardNote.voice=playInstrumentNote('flute',soundingMidi,.24,'Keyboard note '+label);
      document.querySelector('#note-info').textContent='Flute | '+label+' | keyboard note';
      fluteStatus.textContent=chartLabel?'Playing '+label+' | press another note key to switch':'Playing '+label+' | chromatic fingering not highlighted';
      return true;
    };

    releaseFluteKeyboard=()=>{
      if(fluteKeyboardNote.voice)stopVoice(fluteKeyboardNote.voice,false,.008);
      fluteKeyboardNote={code:null,label:null,voice:null};updateWindDiagram(pressed);
    };

    const isTypingTarget=target=>target instanceof Element&&!!target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]');
    fluteKeyboardKeydown=event=>{
      if(player.classList.contains('hidden')||player.dataset.instrument!=='flute'||isTypingTarget(event.target)||event.ctrlKey||event.altKey||event.metaKey)return;
      if(event.code==='Space'&&!document.querySelector('#song-picker').classList.contains('hidden'))return;
      if(event.code==='Space'){event.preventDefault();if(!event.repeat){if(rhythmState?.instrument==='flute')toggleRhythmPause();else{stopPlayback();document.querySelector('#sound-caption').textContent='Playback stopped';fluteStatus.textContent='Sound stopped';}}return}
      if(event.code==='BracketLeft'||event.code==='BracketRight'){event.preventDefault();if(!event.repeat)setFluteAccidental(event.code==='BracketRight'?'sharp':'flat');return}
      if(event.code==='KeyW'){event.preventDefault();if(!event.repeat)setFluteRegister(!highRegister);return}
      if(fluteNoteKeyboardMap[event.code]){event.preventDefault();if(!event.repeat)startFluteNoteShortcut(event.code)}
    };
    fluteKeyboardKeyup=event=>{
      if(player.dataset.instrument!=='flute')return;
      if(event.code==='Space'){event.preventDefault();return}
      if(fluteKeyboardNote.code!==event.code)return;
      event.preventDefault();releaseFluteKeyboard();
      if(pressed.size)playRecognizedFingering();
      else{stopInstrumentSounds('flute',false,.008);document.querySelector('#note-info').textContent='Flute | Released';fluteStatus.textContent='Released | press C-B to play another note';}
    };

    const keyboardGuide=document.createElement('details');keyboardGuide.className='clarinet-keyboard-guide';keyboardGuide.open=false;const keyboardSummary=document.createElement('summary');keyboardSummary.textContent='Computer keyboard guide';keyboardGuide.append(keyboardSummary);
    const keyboardList=document.createElement('div');keyboardList.className='clarinet-keyboard-list';
    Object.entries(fluteNoteKeyboardMap).forEach(([code,label])=>{const row=document.createElement('div');row.className='clarinet-keyboard-row';const cap=document.createElement('kbd');cap.textContent=code.replace(/^Key/,'');const description=document.createElement('span');description.textContent='Play '+label+'; in octave 6, it plays '+label.replace(/5$/,'6');row.append(cap,description);keyboardList.append(row)});
    [['W','Toggle between octaves 5 and 6'],['[','Toggle flat; press again for natural'],[']','Toggle sharp; press again for natural'],['Space','Stop active sounds']].forEach(([keyName,descriptionText])=>{const row=document.createElement('div');row.className='clarinet-keyboard-row';const cap=document.createElement('kbd');cap.textContent=keyName;const description=document.createElement('span');description.textContent=descriptionText;row.append(cap,description);keyboardList.append(row)});
    keyboardGuide.append(keyboardList);fluteControls.append(fluteHead,fluteActions,accidentalControls,keyboardGuide);controls.append(fluteControls);
    setFluteRegister(highRegister);
  }
  if(id==='clarinet'){
    const practice=document.createElement('section');practice.className='clarinet-practice';practice.setAttribute('aria-label','Clarinet fingering practice');
    const practiceHead=document.createElement('div');practiceHead.className='clarinet-practice-head';
    const practiceTitle=document.createElement('strong');practiceTitle.textContent='Fingering practice';
    practiceStatus=document.createElement('span');practiceStatus.className='clarinet-practice-status';practiceStatus.setAttribute('aria-live','polite');practiceStatus.textContent='Practice natural notes C–B; hold the matching keys together.';practiceHead.append(practiceTitle,practiceStatus);
    const practiceActions=document.createElement('div');practiceActions.className='clarinet-practice-actions';
    const guideButton=makeButton('Finger guide: on','clarinet-practice-button');guideButton.setAttribute('aria-pressed','true');
    const setTarget=label=>{practiceTarget=label;practiceStatus.textContent=`Play written ${label} · concert ${pitchName(midiForName(label)-2)}`;practiceStatus.classList.remove('practice-success');art.querySelectorAll('.clarinet-key').forEach(key=>key.classList.toggle('guide-key',fingerGuide&&(fingeringMap[label]||[]).includes(key.dataset.function||key.dataset.key)))};
    guideButton.addEventListener('click',()=>{fingerGuide=!fingerGuide;guideButton.textContent=`Finger guide: ${fingerGuide?'on':'off'}`;guideButton.setAttribute('aria-pressed',String(fingerGuide));art.querySelectorAll('.clarinet-key').forEach(key=>key.classList.toggle('guide-key',fingerGuide&&practiceTarget&&(fingeringMap[practiceTarget]||[]).includes(key.dataset.function||key.dataset.key)))});
    const newPractice=highOnly=>{const choices=notes.clarinet.filter(([label,midi])=>fingeringMap[label]&&/^[A-G]\d+$/.test(label)&&(!highOnly||midi>=83));if(!choices.length)return;const choice=choices[Math.floor(Math.random()*choices.length)];setTarget(choice[0])};
    const practiceButton=makeButton('Practice a note','clarinet-practice-button');practiceButton.addEventListener('click',()=>newPractice(false));
    const highButton=makeButton('High-note practice','clarinet-practice-button');highButton.addEventListener('click',()=>newPractice(true));
    practiceActions.append(practiceButton,highButton,guideButton);
    const accidentalControls=document.createElement('div');accidentalControls.className='clarinet-accidental-controls';accidentalControls.setAttribute('aria-label','Note accidental controls');
    const accidentalLabel=document.createElement('span');accidentalLabel.className='clarinet-accidental-label';accidentalLabel.textContent='Note modifier';
    const sharpButton=makeButton('♯ Sharp','clarinet-accidental-button');sharpButton.setAttribute('aria-label','Toggle sharp notes');sharpButton.setAttribute('aria-pressed','false');
    const flatButton=makeButton('♭ Flat','clarinet-accidental-button');flatButton.setAttribute('aria-label','Toggle flat notes');flatButton.setAttribute('aria-pressed','false');
    setAccidental=mode=>{clarinetAccidental=clarinetAccidental===mode?'natural':mode;sharpButton.classList.toggle('active',clarinetAccidental==='sharp');flatButton.classList.toggle('active',clarinetAccidental==='flat');sharpButton.setAttribute('aria-pressed',String(clarinetAccidental==='sharp'));flatButton.setAttribute('aria-pressed',String(clarinetAccidental==='flat'));if(keyboardNote.code)startNoteShortcut(keyboardNote.code);else document.querySelector('#note-info').textContent=`Clarinet · ${clarinetAccidental==='natural'?'Natural notes':`${clarinetAccidental==='sharp'?'Sharp':'Flat'} mode selected`}`};
    sharpButton.addEventListener('click',()=>setAccidental('sharp'));flatButton.addEventListener('click',()=>setAccidental('flat'));accidentalControls.append(accidentalLabel,sharpButton,flatButton);
    const keyboardModeControls=document.createElement('div');keyboardModeControls.className='clarinet-keyboard-modes';keyboardModeControls.setAttribute('role','group');keyboardModeControls.setAttribute('aria-label','Choose clarinet computer keyboard input mode');
    const keyboardModeLabel=document.createElement('span');keyboardModeLabel.className='clarinet-accidental-label';keyboardModeLabel.textContent='Computer keyboard mode';
    const noteModeButton=makeButton('Easy notes · C–B','clarinet-practice-button');noteModeButton.setAttribute('aria-pressed','false');
    const fingeringModeButton=makeButton('Advanced fingering keys','clarinet-practice-button');fingeringModeButton.setAttribute('aria-pressed','false');
    const keyboardModeStatus=document.createElement('span');keyboardModeStatus.className='clarinet-keyboard-mode-status';keyboardModeStatus.setAttribute('aria-live','polite');
    const keyboardGuide=document.createElement('details');keyboardGuide.className='clarinet-keyboard-guide';keyboardGuide.open=false;const keyboardSummary=document.createElement('summary');const keyboardList=document.createElement('div');keyboardList.className='clarinet-keyboard-list';keyboardGuide.append(keyboardSummary,keyboardList);
    const appendKeyboardRow=(keyText,descriptionText)=>{const row=document.createElement('div');row.className='clarinet-keyboard-row';const cap=document.createElement('kbd');cap.textContent=keyText;const description=document.createElement('span');description.textContent=descriptionText;row.append(cap,description);keyboardList.append(row)};
    const updateKeyboardGuide=()=>{
      const direct=keyboardMode==='notes';keyboardList.replaceChildren();keyboardSummary.textContent=direct?'Keyboard guide · Direct note shortcuts':'Keyboard guide · Physical clarinet keys';
      if(direct){Object.entries(clarinetNoteKeyboardMap).forEach(([code,label])=>appendKeyboardRow(code.replace(/^Key/,''),`Written ${label} → concert ${pitchName(midiForName(label)-2)}`));appendKeyboardRow('W','Hold for the next octave; release to return.');appendKeyboardRow('[','Toggle flat; press again for natural.');appendKeyboardRow(']','Toggle sharp; press again for natural.')}
      else{Object.entries(clarinetKeyboardMap).forEach(([code,modelKey])=>{const key=art.querySelector(`.clarinet-key[data-key="${modelKey}"]`);if(key)appendKeyboardRow(code.replace(/^Key/,''),`${modelKey} · ${key.dataset.finger||'Clarinet key'}`)});appendKeyboardRow('Enter','Press/release the focused virtual key.')}
      appendKeyboardRow('Space','Stop all active sound.');
    };
    const updateKeyboardMode=()=>{const direct=keyboardMode==='notes';noteModeButton.setAttribute('aria-pressed',String(direct));fingeringModeButton.setAttribute('aria-pressed',String(!direct));art.classList.toggle('clarinet-direct-note-mode',direct);keyboardModeStatus.textContent=direct?'C–B plays written C4–B4; hold W for the higher octave. Physical keys such as Q are inactive in this mode.':'Q controls the left index ring. Hold the listed physical keys together; their combination selects the fingering.';updateKeyboardGuide()};
    const selectKeyboardMode=mode=>{if(keyboardMode===mode)return;resetClarinetInput();keyboardMode=mode;currentClarinetKeyboardMode=mode;playerProgress.settings.clarinetControlMode=mode;savePlayerProgress();updateKeyboardMode();document.querySelector('#note-info').textContent=mode==='notes'?'Clarinet · Easy note keyboard selected':'Clarinet · Advanced fingering keyboard selected'};
    noteModeButton.addEventListener('click',()=>selectKeyboardMode('notes'));fingeringModeButton.addEventListener('click',()=>selectKeyboardMode('physical'));keyboardModeControls.append(keyboardModeLabel,noteModeButton,fingeringModeButton,keyboardModeStatus);updateKeyboardMode();
    const chart=document.createElement('details');chart.className='clarinet-chart';const summary=document.createElement('summary');summary.textContent='Full chromatic fingering chart · advanced';chart.append(summary);
    const chartList=document.createElement('div');chartList.className='clarinet-chart-list';
    notes.clarinet.filter(([label])=>fingeringMap[label]).forEach(([label,midi])=>{const row=makeButton('','clarinet-chart-note');row.setAttribute('aria-label',`Show fingering for written ${label}, concert ${pitchName(midi-2)}`);const noteName=document.createElement('strong');noteName.textContent=label;const concertName=document.createElement('span');concertName.textContent=`Concert ${pitchName(midi-2)}`;const keyNames=document.createElement('small');keyNames.textContent=(fingeringMap[label].length?fingeringMap[label].join(' + '):'Open fingering · hold mouthpiece');row.append(noteName,concertName,keyNames);row.addEventListener('click',()=>setTarget(label));chartList.append(row)});
    const sourceNote=document.createElement('p');sourceNote.className='clarinet-chart-source';sourceNote.textContent='Boehm B♭ soprano clarinet · written E3–G6 · transposing pitch is written note down a major second. Core fingerings follow the Woodwind Fingering Guide.';chart.append(chartList,sourceNote);practice.append(practiceHead,practiceActions,accidentalControls,keyboardModeControls,keyboardGuide,chart);controls.append(practice);
  }  const tip=document.createElement('p');tip.className='key-hint';tip.textContent=id==='clarinet'?'Use the open keyboard guide for the active mode. Easy note keys C-B are selected by default. Use the keyboard guide or choose Advanced fingering keys for combinations.':id==='flute'?'Use C-B for flute notes. Press W or the embouchure to switch octaves; [ and ] toggle flat and sharp.':'Tap the instrument keys to cover or uncover them; a matching fingering plays its note.';controls.append(tip);
}
function buildStrings(id){
  if(id==='violin'){
    art.innerHTML=renderViolinSvg();
    const board=document.createElement('div');board.className='string-board instrument-neck violin-neck';
    const header=document.createElement('div');header.className='neck-labels';header.innerHTML='<span>G3 · LOW</span><span>SELECT STRING + FINGER</span><span>E5 · HIGH</span>';board.append(header);
    const positionPicker=document.createElement('div');positionPicker.className='violin-position-picker';positionPicker.setAttribute('role','group');positionPicker.setAttribute('aria-label','Violin hand position');
    const roman=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];let activePosition=0;
    const neck=document.createElement('div');neck.className='neck violin-fingerboard';neck.dataset.position='0';
    const stringData=notes.violin.map(([label,base])=>({label,baseMidi:Math.round(69+12*Math.log2(base/440))}));
    const buttonRows=[];
    const updateViolinReadout=()=>{const choices=[...selectedViolinNotes.values()];document.querySelector('#note-info').textContent=choices.length?`Violin · ${choices.map(note=>`${pitchName(note.midi)} · ${note.label} string · ${note.place}`).join(' + ')}`:`Violin · Position ${roman[activePosition]} · choose one or two strings`};
    const playViolinFinger=(stringIndex,finger,button,string)=>{const [label]=notes.violin[stringIndex],midi=Number(button.dataset.midi),place=finger===0?'open string':`position ${roman[activePosition]}, finger ${finger}`,semitones=finger===0?0:violinPositionStarts[activePosition]+violinFingerOffsets[finger-1];selectedViolinNotes.set(stringIndex,{midi,label,place,finger});updateViolinReadout();markers[stringIndex].setAttribute('visibility','visible');markers[stringIndex].setAttribute('cx',String(toScreenX(semitones)));markers[stringIndex].setAttribute('cy',String([225,241,258,275][stringIndex]));bow.disabled=false;string.classList.add('playing');window.setTimeout(()=>string.classList.remove('playing'),280);return playInstrumentNote('violin',midi,.24,`${label} string · ${place}`)};
    stringData.forEach(({label},stringIndex)=>{
      const string=document.createElement('div');string.className='neck-string violin-string-row';string.dataset.stringIndex=String(stringIndex);string.style.top=`${100*stringIndex/stringData.length}%`;string.style.height=`${100/stringData.length}%`;string.style.setProperty('--string-weight',`${Math.max(1.5,4.3-stringIndex*.48)}px`);
      const name=document.createElement('span');name.className='neck-string-name';name.textContent=label;string.append(name);
      const path=document.createElement('div');path.className='string-path';string.append(path);
      const touchSurface=document.createElement('div');touchSurface.className='violin-string-touch-surface';touchSurface.setAttribute('role','button');touchSurface.setAttribute('tabindex','0');touchSurface.setAttribute('aria-label',`Play notes on the ${label} string`);touchSurface.title=`Touch along the ${label} string to choose a finger position`;
      wirePlay(touchSurface,event=>{const candidates=buttonRows.filter(button=>Number(button.dataset.stringIndex)===stringIndex);const fingerButton=event&&Number.isFinite(event.clientX)?candidates.reduce((nearest,button)=>Math.abs(button.getBoundingClientRect().left+button.getBoundingClientRect().width/2-event.clientX)<Math.abs(nearest.getBoundingClientRect().left+nearest.getBoundingClientRect().width/2-event.clientX)?button:nearest,candidates[0]):candidates.find(button=>Number(button.dataset.finger)===0);const finger=Number(fingerButton.dataset.finger);string.querySelectorAll('.selected-position').forEach(el=>el.classList.remove('selected-position'));fingerButton.classList.add('selected-position');return playViolinFinger(stringIndex,finger,fingerButton,string)},{release:true,minHoldMs:420});string.append(touchSurface);
      for(let finger=0;finger<=4;finger++){
        const button=makeButton('','position-button violin-finger-button');button.dataset.stringIndex=String(stringIndex);button.dataset.finger=String(finger);
        const fingerName=document.createElement('span');fingerName.className='finger-number';fingerName.textContent=finger===0?'0':String(finger);
        const pitchLabel=document.createElement('span');pitchLabel.className='pitch-label';button.append(fingerName,pitchLabel);
        button.addEventListener('pointerdown',()=>{string.querySelectorAll('.selected-position').forEach(el=>el.classList.remove('selected-position'));button.classList.add('selected-position')});
        wirePlay(button,()=>playViolinFinger(stringIndex,finger,button,string),{release:true,minHoldMs:420});
        string.append(button);buttonRows.push(button);
      }
      neck.append(string);
    });
    const fretEdge=n=>100*(1-2**(-n/12));
    const setHandPosition=index=>{
      if(activePosition!==index)stopInstrumentSounds('violin',true);activePosition=index;neck.dataset.position=String(index);positionPicker.querySelectorAll('.violin-position-button').forEach((button,buttonIndex)=>{const selected=buttonIndex===index;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected))});
      buttonRows.forEach(button=>{const stringIndex=Number(button.dataset.stringIndex),finger=Number(button.dataset.finger),[label,base]=notes.violin[stringIndex],root=Math.round(69+12*Math.log2(base/440)),semitones=finger===0?0:violinPositionStarts[index]+violinFingerOffsets[finger-1],midi=root+semitones,place=finger===0?'open string':`position ${roman[index]}, finger ${finger}`;button.dataset.midi=String(midi);button.style.left=`${finger===0?6:6+94*(fretEdge(semitones-1)+fretEdge(semitones))/2}%`;button.setAttribute('aria-label',`Play ${label} string, ${place}, ${pitchName(midi)}`);button.title=`${label} string · ${place} · ${pitchName(midi)}`;button.querySelector('.pitch-label').textContent=pitchName(midi)});
      board.querySelectorAll('.selected-position').forEach(el=>el.classList.remove('selected-position'));selectedViolinNotes.clear();bow.disabled=true;markers.forEach(marker=>marker.setAttribute('visibility','hidden'));updateViolinReadout();
    };
    roman.forEach((name,index)=>{const button=makeButton(name,'violin-position-button');button.setAttribute('aria-label',`Select violin hand position ${name}`);button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>setHandPosition(index));positionPicker.append(button)});
    const frets=document.createElement('div');frets.className='fret-wires violin-position-guides';neck.append(frets);board.append(positionPicker,neck);controls.appendChild(board);
    const bow=makeButton('Hold bow to play selected note(s)','bow-control');bow.disabled=true;const hint=document.createElement('p');hint.className='key-hint';hint.textContent='Touch anywhere along a lower string to play that position. Hold two string rows together for a double stop, or select both notes and hold the bow.';wirePlay(bow,()=>[...selectedViolinNotes.values()].map(note=>playInstrumentNote('violin',note.midi,.24,`${note.label} string · ${note.place} · bow`)),{release:true});
    const svg=art.querySelector('.violin-diagram'),markers=Array.from({length:4},()=>{const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');marker.setAttribute('class','violin-active-finger-marker');marker.setAttribute('r','13');marker.setAttribute('visibility','hidden');marker.setAttribute('aria-hidden','true');svg.append(marker);return marker});
    const stringYs=[225,241,258,275],toScreenX=semitones=>{if(semitones===0)return 130;const edge=n=>1-2**(-n/12);return 130+750*(.06+.94*(edge(semitones-1)+edge(semitones))/2)};
    const playModelString=(group,event)=>{
      const stringIndex=Number(group.dataset.stringIndex),[label,base]=notes.violin[stringIndex],root=Math.round(69+12*Math.log2(base/440));let localX=null;
      if(event&&Number.isFinite(event.clientX)&&svg.getScreenCTM()){try{const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;localX=point.matrixTransform(svg.getScreenCTM().inverse()).x}catch{}}
      let finger=0;if(localX!==null&&localX>=130&&localX<=665){const candidates=Array.from({length:5},(_,index)=>index);finger=candidates.reduce((best,candidate)=>{const semitones=candidate===0?0:violinPositionStarts[activePosition]+violinFingerOffsets[candidate-1];return Math.abs(toScreenX(semitones)-localX)<Math.abs(toScreenX(best===0?0:violinPositionStarts[activePosition]+violinFingerOffsets[best-1])-localX)?candidate:best},0)}
      const semitones=finger===0?0:violinPositionStarts[activePosition]+violinFingerOffsets[finger-1],midi=root+semitones,place=finger===0?'open string':`position ${roman[activePosition]}, finger ${finger}`;selectedViolinNotes.set(stringIndex,{midi,label,place,finger});bow.disabled=false;updateViolinReadout();
      buttonRows.filter(button=>Number(button.dataset.stringIndex)===stringIndex).forEach(button=>button.classList.remove('selected-position'));const matchingButton=buttonRows.find(button=>Number(button.dataset.stringIndex)===stringIndex&&Number(button.dataset.finger)===finger);matchingButton?.classList.add('selected-position');const marker=markers[stringIndex];marker.setAttribute('visibility','visible');marker.setAttribute('cx',String(localX!==null&&localX>=130&&localX<=665?localX:toScreenX(semitones)));marker.setAttribute('cy',String(stringYs[stringIndex]));
      return playInstrumentNote('violin',midi,.24,`${label} string · ${place}`);
    };
    svg.querySelectorAll('.violin-model-string').forEach(group=>wirePlay(group,event=>playModelString(group,event),{release:true,minHoldMs:420}));setHandPosition(0);
    const keyboardStrings=new Set(),keyboardFingers=new Map(),keyboardVoices=new Map(),stringCodes=Object.fromEntries(Object.entries(violinKeyboardMap).map(([code,index])=>[code,index])),easyNotes=violinEasyKeyboardMap;let violinKeyboardMode=currentViolinKeyboardMode;
    const advancedStringTags=Object.entries(violinKeyboardMap).map(([code,index])=>{const name=neck.querySelector(`.violin-string-row[data-string-index="${index}"] .neck-string-name`),tag=addComputerKeyLabel(name,code.replace(/^Key/,''));tag.classList.add('advanced-key-label');tag.hidden=true;return tag});
    const easyFingerTags=Object.entries(easyNotes).map(([code,[stringIndex,finger]])=>{const button=buttonRows.find(item=>Number(item.dataset.stringIndex)===stringIndex&&Number(item.dataset.finger)===finger),tag=addComputerKeyLabel(button,code.replace(/^Key/,''));tag.classList.add('easy-key-label');return tag});
    const currentKeyboardFinger=()=>{const active=[...keyboardFingers.values()];return active.length?active[active.length-1]:0};
    const syncKeyboardStrings=()=>{for(const stringIndex of keyboardStrings){const finger=currentKeyboardFinger(),old=keyboardVoices.get(stringIndex);if(old?.finger===finger)continue;if(old){stopVoice(old.voice,false,.025);old.button.classList.remove('keyboard-held','playing')};const button=buttonRows.find(item=>Number(item.dataset.stringIndex)===stringIndex&&Number(item.dataset.finger)===finger),string=neck.querySelector(`.violin-string-row[data-string-index="${stringIndex}"]`);if(!button||!string)continue;button.classList.add('keyboard-held');const voice=playViolinFinger(stringIndex,finger,button,string);keyboardVoices.set(stringIndex,{finger,button,voice,advanced:true})}};
    const releaseKeyboardString=stringIndex=>{const old=keyboardVoices.get(stringIndex);if(old){stopVoice(old.voice,false,.045);old.button.classList.remove('keyboard-held','playing');keyboardVoices.delete(stringIndex)}selectedViolinNotes.delete(stringIndex);markers[stringIndex].setAttribute('visibility','hidden');bow.disabled=selectedViolinNotes.size===0;updateViolinReadout()};
    const playEasyViolinNote=code=>{const [stringIndex,finger]=easyNotes[code],old=keyboardVoices.get(stringIndex);if(old)releaseKeyboardString(stringIndex);const button=buttonRows.find(item=>Number(item.dataset.stringIndex)===stringIndex&&Number(item.dataset.finger)===finger),string=neck.querySelector(`.violin-string-row[data-string-index="${stringIndex}"]`);if(!button||!string)return;button.classList.add('keyboard-held');const voice=playViolinFinger(stringIndex,finger,button,string);keyboardVoices.set(stringIndex,{finger,button,voice,code})};
    violinKeyboardKeydown=event=>{if(player.classList.contains('hidden')||player.dataset.instrument!=='violin'||isTypingTarget(event.target)||event.ctrlKey||event.altKey||event.metaKey||event.repeat)return;if(violinKeyboardMode==='easy'){if(!easyNotes[event.code]||[...keyboardVoices.values()].some(note=>note.code===event.code))return;event.preventDefault();void ensureAudioReady();playEasyViolinNote(event.code);return}const index=stringCodes[event.code],finger=violinFingerKeyboardMap[event.code];if(index===undefined&&finger===undefined)return;event.preventDefault();void ensureAudioReady();if(index!==undefined){if(keyboardStrings.has(index))return;keyboardStrings.add(index);syncKeyboardStrings()}else{keyboardFingers.set(event.code,finger);syncKeyboardStrings()}};
    violinKeyboardKeyup=event=>{if(player.dataset.instrument!=='violin')return;if(violinKeyboardMode==='easy'){const entry=[...keyboardVoices.entries()].find(([,note])=>note.code===event.code);if(entry){event.preventDefault();releaseKeyboardString(entry[0])}return}const index=stringCodes[event.code];if(index!==undefined&&keyboardStrings.delete(index)){event.preventDefault();releaseKeyboardString(index);return}if(keyboardFingers.delete(event.code)){event.preventDefault();syncKeyboardStrings()}};
    clearInstrumentKeyboard=()=>{for(const [index,note] of keyboardVoices){stopVoice(note.voice,true);note.button.classList.remove('keyboard-held','playing');selectedViolinNotes.delete(index);markers[index].setAttribute('visibility','hidden')}keyboardStrings.clear();keyboardFingers.clear();keyboardVoices.clear();bow.disabled=selectedViolinNotes.size===0;updateViolinReadout()};
    const guide=buildKeyboardGuide([]),guideList=guide.querySelector('.clarinet-keyboard-list'),modeButton=makeButton('Use advanced fingering keys','clarinet-practice-button');modeButton.setAttribute('aria-pressed','false');
    const updateViolinMode=()=>{modeButton.textContent=violinKeyboardMode==='easy'?'Use advanced fingering keys':'Use easy note keys C–B';modeButton.setAttribute('aria-pressed',String(violinKeyboardMode==='advanced'));advancedStringTags.forEach(tag=>tag.hidden=violinKeyboardMode!=='advanced');easyFingerTags.forEach(tag=>tag.hidden=violinKeyboardMode!=='easy');guideList.replaceChildren();const entries=violinKeyboardMode==='easy'?Object.entries(easyNotes).map(([code,[index,finger,note]])=>[code.replace(/^Key/,''),`${note} · ${notes.violin[index][0]} string, finger ${finger}`]).concat([['Space','Stop active sounds.']]):[['Q','G3 string'],['W','D4 string'],['E','A4 string'],['R','E5 string'],['1–4','Finger positions 1–4; hold with a string key.'],['0','Open string; release finger keys.'],['Space','Stop active sounds.']];entries.forEach(([keyName,description])=>{const row=document.createElement('div');row.className='clarinet-keyboard-row';const key=document.createElement('kbd'),textNode=document.createElement('span');key.textContent=keyName;textNode.textContent=description;row.append(key,textNode);guideList.append(row)});guide.querySelector('summary').textContent=violinKeyboardMode==='easy'?'Easy keyboard · natural notes':'Advanced keyboard · string and finger controls'};
    modeButton.addEventListener('click',()=>{clearInstrumentKeyboard();violinKeyboardMode=violinKeyboardMode==='easy'?'advanced':'easy';currentViolinKeyboardMode=violinKeyboardMode;playerProgress.settings.violinControlMode=violinKeyboardMode;savePlayerProgress();if(violinKeyboardMode==='easy')setHandPosition(0);updateViolinMode()});updateViolinMode();
    controls.append(modeButton,bow,hint,guide);return;
  }
  art.innerHTML=renderGuitarSvg();
  const board=document.createElement('div');board.className='string-board instrument-neck guitar-neck';
  const header=document.createElement('div');header.className='neck-labels';header.innerHTML='<span>LOW E · E2</span><span>TAP A STRING AT A FRET · OPEN OR 1–24</span><span>HIGH E · E4</span>';board.append(header);
  const neck=document.createElement('div');neck.className='neck guitar-fingerboard';
  const fretEdge=n=>1-2**(-n/12),fretCenter=fret=>fret===0?3:6+94*(fretEdge(fret-1)+fretEdge(fret))/2;
  const inlays=document.createElement('div');inlays.className='fret-inlays';[3,5,7,9,12,15,17,19,21,24].forEach(fret=>{const dot=document.createElement('i');dot.className=fret===12||fret===24?'double-inlay':'';dot.style.left=`${fretCenter(fret)}%`;inlays.append(dot)});neck.append(inlays);
  notes.guitar.forEach(([label,base],stringIndex)=>{
    const baseMidi=Math.round(69+12*Math.log2(base/440)),string=document.createElement('div');string.className='neck-string guitar-fret-string';string.dataset.stringIndex=String(stringIndex);string.style.top=`${100*stringIndex/notes.guitar.length}%`;string.style.height=`${100/notes.guitar.length}%`;string.setAttribute('role','button');string.tabIndex=0;
    const name=document.createElement('span');name.className='neck-string-name';name.textContent=label;string.append(name);addComputerKeyLabel(name,String(stringIndex+1));
    const path=document.createElement('div');path.className='string-path';path.style.setProperty('--string-weight',`${Math.max(1.5,4.3-stringIndex*.48)}px`);string.append(path);
    const marker=document.createElement('span');marker.className='guitar-selected-fret';marker.setAttribute('aria-hidden','true');string.append(marker);
    const playFret=(event)=>{
      const rect=string.getBoundingClientRect(),x=event&&Number.isFinite(event.clientX)?Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)):3;
      const fret=Array.from({length:25},(_,index)=>index).reduce((best,candidate)=>Math.abs(fretCenter(candidate)-x)<Math.abs(fretCenter(best)-x)?candidate:best,0),midi=baseMidi+fret,place=fret===0?'open string':`fret ${fret}`;
      selectedGuitarFrets.set(stringIndex,fret);neck.querySelectorAll('.guitar-fret-string.selected-position').forEach(el=>el.classList.remove('selected-position'));string.classList.add('selected-position');string.style.setProperty('--selected-fret',`${fretCenter(fret)}%`);string.setAttribute('aria-label',`Play ${label} string, ${place}, ${pitchName(midi)}`);string.title=`${label} string · ${place} · ${pitchName(midi)}`;
      return playInstrumentNote('guitar',midi,.24,`${label} string · ${place}`);
    };
    string.setAttribute('aria-label',`Play ${label} string at the selected fret, standard tuning ${label}`);wirePlay(string,playFret);neck.append(string);
  });
  const naturalNoteLabels=new Map();Object.entries(guitarNoteKeyboardMap).forEach(([code,note])=>{const badge=document.createElement('span');badge.className='guitar-note-key-label';badge.textContent=code.slice(3);badge.title=`${note.label} · B string · fret ${note.fret}`;badge.style.left=`${fretCenter(note.fret)}%`;badge.style.top=`${100*(note.stringIndex+.5)/notes.guitar.length}%`;naturalNoteLabels.set(code,badge);neck.append(badge)});
  const frets=document.createElement('div');frets.className='fret-wires';for(let fret=1;fret<=24;fret++){const wire=document.createElement('i');wire.style.left=`${6+94*fretEdge(fret)}%`;frets.append(wire)}neck.append(frets);board.append(neck);controls.appendChild(board);
  art.querySelectorAll('[data-guitar-string]').forEach(line=>{const strum=()=>{const index=Number(line.dataset.guitarString),fret=selectedGuitarFrets.get(index)||0,entry=notes.guitar[index],base=Math.round(69+12*Math.log2(entry[1]/440)),midi=base+fret;line.classList.add('strummed');window.setTimeout(()=>line.classList.remove('strummed'),180);playInstrumentNote('guitar',midi,.24,`${entry[0]} string · fret ${fret}`)};line.addEventListener('click',strum);line.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.repeat){event.preventDefault();strum()}})});
  const heldGuitarKeys=new Map();
  guitarKeyboardKeydown=event=>{if(player.classList.contains('hidden')||player.dataset.instrument!=='guitar'||isTypingTarget(event.target)||event.ctrlKey||event.altKey||event.metaKey||event.repeat||heldGuitarKeys.has(event.code))return;const note=guitarNoteKeyboardMap[event.code],index=note?.stringIndex??guitarKeyboardMap[event.code];if(index===undefined)return;event.preventDefault();void ensureAudioReady();const line=art.querySelector(`.guitar-svg-string[data-guitar-string="${index}"]`);if(!line)return;if(note){const voice=playInstrumentNote('guitar',note.midi,.24,`${note.label} · B string fret ${note.fret}`),noteLabel=naturalNoteLabels.get(event.code);heldGuitarKeys.set(event.code,{line,voice,noteLabel});noteLabel?.classList.add('active')}else{const fret=selectedGuitarFrets.get(index)||0,[label,base]=notes.guitar[index],midi=Math.round(69+12*Math.log2(base/440))+fret,voice=playInstrumentNote('guitar',midi,.24,`${label} string · fret ${fret} · keyboard`);heldGuitarKeys.set(event.code,{line,voice})}line.classList.add('strummed','keyboard-held')};
  guitarKeyboardKeyup=event=>{if(player.dataset.instrument!=='guitar')return;const held=heldGuitarKeys.get(event.code);if(!held)return;event.preventDefault();held.noteLabel?.classList.remove('active');heldGuitarKeys.delete(event.code);if(![...heldGuitarKeys.values()].some(item=>item.line===held.line))held.line.classList.remove('strummed','keyboard-held')};
  clearInstrumentKeyboard=()=>{heldGuitarKeys.forEach(({line,noteLabel})=>{line.classList.remove('strummed','keyboard-held');noteLabel?.classList.remove('active')});heldGuitarKeys.clear()};
  const guitarGuide=buildKeyboardGuide([...Object.entries(guitarNoteKeyboardMap).map(([code,note])=>[code.replace(/^Key/,''),`${note.label} · B string fret ${note.fret}`]),...Object.entries(guitarKeyboardMap).map(([code,index])=>[code.replace(/^Digit/,''),`${notes.guitar[index][0]} string · plays the selected fret`]),['Tap fretboard','Select a fret; a numbered string key uses that position.'],['Space','Stop active sounds.']]);controls.append(guitarGuide);
}
function buildDrums(){const kit=document.createElement('div');kit.className='drum-kit';const pads=[['Closed hi-hat','hat','hi-hat','A'],['Open hi-hat','hatOpen','open-hat','L'],['Crash','crash','crash','J'],['High tom','tomHigh','tomHigh','F'],['Mid tom','tomMid','tomMid','G'],['Ride','ride','ride','K'],['Snare','snare','snare','S'],['Snare snap','snareSnap','snare-snap',';'],['Floor tom','tomLow','tomLow','H'],['Bass drum','bass','bass','D']],heldDrumKeys=new Map();pads.forEach(([label,part,style,key])=>{const b=makeButton(label,`drum ${style}`);b.dataset.drumPart=part;addComputerKeyLabel(b,key);wirePlay(b,()=>hitDrum(part));kit.appendChild(b)});controls.appendChild(kit);
  drumKeyboardKeydown=event=>{if(player.classList.contains('hidden')||player.dataset.instrument!=='drums'||isTypingTarget(event.target)||event.ctrlKey||event.altKey||event.metaKey||event.repeat||heldDrumKeys.has(event.code))return;const part=drumKeyboardMap[event.code];if(!part)return;event.preventDefault();void ensureAudioReady();const button=kit.querySelector(`[data-drum-part="${part}"]`);hitDrum(part);if(button){heldDrumKeys.set(event.code,button);button.classList.add('playing','keyboard-hit')}};
  drumKeyboardKeyup=event=>{if(player.dataset.instrument!=='drums')return;const button=heldDrumKeys.get(event.code);if(!button)return;event.preventDefault();heldDrumKeys.delete(event.code);button.classList.remove('playing','keyboard-hit')};
  clearInstrumentKeyboard=()=>{heldDrumKeys.forEach(button=>button.classList.remove('playing','keyboard-hit'));heldDrumKeys.clear()};
  controls.append(buildKeyboardGuide([...Object.entries(drumKeyboardMap).map(([code,part])=>[code==='Semicolon'?';':code.replace(/^Key/,''),pads.find(([,key])=>key===part)?.[0]||part]),['Space','Stop active sounds.']]));
}
document.querySelectorAll('[data-instrument]').forEach(card=>card.addEventListener('click',()=>choose(card.dataset.instrument)));
document.querySelector('#back-button').addEventListener('click',()=>leaveInstrument());
document.querySelector('#stop-sound').addEventListener('click',()=>{stopPlayback();stopRhythmGame('Stopped');document.querySelector('#sound-caption').textContent='Playback stopped';});
document.querySelector('#volume-slider').addEventListener('input',event=>{if(master)master.gain.setTargetAtTime(Number(event.target.value)/100,audio.currentTime,.025)});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(rhythmState)setRhythmPaused(true);else stopPlayback()}});
window.addEventListener('pagehide',()=>{stopRhythmGame('Stopped');stopPlayback()});
document.addEventListener('keydown',rememberMappedKeyDown,true);
document.addEventListener('keyup',forgetMappedKeyUp,true);
document.addEventListener('keydown',event=>{
  if(rhythmState){rhythmInputKey(event);return}
  playFromComputerKey(event);
  clarinetKeyboardKeydown(event);
  fluteKeyboardKeydown(event);
  guitarKeyboardKeydown(event);
  drumKeyboardKeydown(event);
  violinKeyboardKeydown(event);
  stopActiveSoundsKey(event);
});
document.addEventListener('keyup',event=>{
  if(rhythmState){releaseRhythmKey(event);return}
  clarinetKeyboardKeyup(event);
  fluteKeyboardKeyup(event);
  guitarKeyboardKeyup(event);
  drumKeyboardKeyup(event);
  violinKeyboardKeyup(event);
  releasePianoComputerKey(event);
});
window.addEventListener('blur',()=>{if(player.dataset.instrument==='clarinet'||player.dataset.instrument==='flute')clearWindControls();releaseClarinetKeyboard();releaseFluteKeyboard();if(rhythmState)setRhythmPaused(true);for(const control of [...activeControls])releaseControl(control);for(const voice of heldPianoKeys.values())if(voice)stopVoice(voice);heldPianoKeys.clear();clearInstrumentKeyboard();clearKeyboardFeedback()});

// Original rhythm-game patterns. Notes are fixed lane numbers, never randomized.
const rhythmPicker=document.querySelector('#song-picker'),rhythmPanel=document.querySelector('#rhythm-game');
let selectedSong=null,rhythmState=null,rhythmRaf=0,rhythmStartToken=0;
const rhythmPitchLanes={
  piano:[60,62,64,65,67,69,71],guitar:[60,62,64,65,67,69,71],
  violin:[55,57,59,60,62,64,67],
  flute:[72,74,76,77,79,81,83],clarinet:[58,60,62,63,65,67,69]
};
// Original five practice songs. Each array entry is one fixed eighth-note slot;
// numbers are scale degrees in C major, and arrays of degrees are chords.
const musicLibrary=[
  {id:'first-light',name:'First Light',bpm:72,difficulty:'Easy',step:.5,pattern:[0,null,2,null,4,null,2,null,1,null,0,null,2,null,4,null,5,null,4,null,2,null,1,null,0,null,2,null,0,null,0,null],chords:[60,65,60,67],description:'A gentle C-major melody with plenty of room to find the beat.'},
  {id:'blue-window',name:'Blue Window',bpm:84,difficulty:'Easy',step:.5,pattern:[0,null,4,null,2,null,5,null,4,null,2,null,1,null,2,null,0,null,4,null,5,null,4,null,2,null,1,null,0,null,0,null],chords:[60,57,65,67],description:'A bright, original melody in an easy steady pulse.'},
  {id:'river-steps',name:'River Steps',bpm:98,difficulty:'Medium',step:.5,pattern:[0,2,null,4,2,null,5,4,null,2,1,null,0,2,null,4,5,null,4,2,null,1,2,null,4,2,null,0,1,null,0,null,0,null],chords:[60,67,57,65],description:'A flowing tune with more frequent note changes.'},
  {id:'lantern-waltz',name:'Lantern Waltz',bpm:108,difficulty:'Medium',step:.5,pattern:[[0,4],null,2,4,null,5,4,null,2,1,null,2,4,null,5,6,null,5,4,null,2,1,null,0,2,null,4,2,null,0,null,0,null],chords:[65,60,67,60],description:'An original lilting melody with a few wider leaps and one two-note chord.'},
  {id:'night-runner',name:'Night Runner',bpm:132,difficulty:'Hard',step:.5,pattern:[0,2,4,null,5,4,2,1,0,null,2,4,6,5,4,2,1,3,5,null,4,2,0,2,4,6,5,3,2,1,0,2,4,2,0,null,0,null,0,null],chords:[57,65,60,67],description:'A quick original C-major run for confident timing.'}
];
// Fixed drum arrangements use lane indexes: kick, snare, closed hat, open hat,
// snare snap, high tom, mid tom, floor tom, ride, and crash.
const drumSongCharts={
  'first-light':[0,null,2,null,1,null,2,null,0,null,2,null,1,null,2,null,0,null,2,null,1,null,2,null,0,null,2,null,1,null,2,null],
  'blue-window':[0,2,2,null,1,2,3,null,0,2,2,null,1,2,3,null,0,2,2,null,1,2,5,null,0,2,2,null,1,2,3,null],
  'river-steps':[0,2,8,2,1,2,8,5,0,2,8,2,1,2,9,6,0,2,8,2,1,5,8,7,0,2,8,2,1,2,9,6,0,2],
  'lantern-waltz':[0,null,2,2,null,8,2,null,1,2,null,4,0,null,2,2,null,8,2,null,1,5,null,6,0,null,2,2,null,9,2,null,1],
  'night-runner':[0,2,8,2,1,2,9,2,0,2,8,5,1,2,8,6,0,2,8,2,1,5,9,7,0,2,8,2,1,2,9,6,0,2,8,5,1,2,9,7]
};
const levelCatalog=[
  {song:'first-light',bpm:72,target:500,difficulty:'Easy'},
  {song:'blue-window',bpm:80,target:650,difficulty:'Easy'},
  {song:'first-light',bpm:88,target:800,difficulty:'Easy'},
  {song:'river-steps',bpm:96,target:1000,difficulty:'Medium'},
  {song:'lantern-waltz',bpm:104,target:1200,difficulty:'Medium'},
  {song:'blue-window',bpm:112,target:1400,difficulty:'Medium'},
  {song:'river-steps',bpm:118,target:1600,difficulty:'Medium'},
  {song:'night-runner',bpm:124,target:1800,difficulty:'Hard'},
  {song:'lantern-waltz',bpm:130,target:2000,difficulty:'Hard'},
  {song:'night-runner',bpm:136,target:2200,difficulty:'Hard'}
];
const achievementCatalog=[
  ['first-note','First Note','Play your first instrument note.'],['first-song','First Song','Finish a song.'],['perfect-start','Perfect Start','Earn 10 Perfect hits.'],['combo-master','Combo Master','Reach a 20-note combo.'],['music-beginner','Music Beginner','Complete 3 different levels.'],['rising-musician','Rising Musician','Complete 5 different levels.'],['music-expert','Music Expert','Complete all 10 levels.'],['three-star-player','Three-Star Player','Earn three stars on a song.'],['instrument-explorer','Instrument Explorer','Play 5 different instruments.'],['clarinet-master','Clarinet Master','Finish 5 songs on clarinet.'],['daily-streak','Daily Performer','Complete a daily challenge.']
].map(([id,name,description])=>({id,name,description}));
const progressStorageKey='instrument-testing-progress-v1';
const progressDefaults=()=>({unlockedLevels:[1],completedLevels:[],bestScores:{},songStars:{},achievements:{},dailyChallenge:{date:'',instrument:'piano',goal:10,progress:0,completed:false},stats:{totalPerfectHits:0,highestCombo:0,songsCompleted:0,clarinetSongs:0,challengePoints:0,instrumentsUsed:[]},settings:{practiceMode:false,practiceTempo:100,metronomeEnabled:false,advancedMode:false,volume:35,rhythmDifficulty:'easy',lastInstrument:'',tutorialSeen:false,clarinetControlMode:'notes',violinControlMode:'easy'}});
function loadPlayerProgress(){
  const defaults=progressDefaults();try{const saved=JSON.parse(localStorage.getItem(progressStorageKey)||'null');if(!saved||typeof saved!=='object')return defaults;const settings={...defaults.settings,...saved.settings};if(!Number.isFinite(Number(saved.settings?.practiceTempo)))settings.practiceTempo=saved.settings?.practiceMode?75:100;return {...defaults,...saved,stats:{...defaults.stats,...saved.stats,instrumentsUsed:Array.isArray(saved.stats?.instrumentsUsed)?saved.stats.instrumentsUsed:[]},settings,dailyChallenge:saved.dailyChallenge&&typeof saved.dailyChallenge==='object'?{...defaults.dailyChallenge,...saved.dailyChallenge}:defaults.dailyChallenge,unlockedLevels:Array.isArray(saved.unlockedLevels)&&saved.unlockedLevels.length?saved.unlockedLevels:[1],completedLevels:Array.isArray(saved.completedLevels)?saved.completedLevels:[],bestScores:saved.bestScores&&typeof saved.bestScores==='object'?saved.bestScores:{},songStars:saved.songStars&&typeof saved.songStars==='object'?saved.songStars:{},achievements:saved.achievements&&typeof saved.achievements==='object'?saved.achievements:{}}}catch{return defaults}
}
const playerProgress=loadPlayerProgress();
let appFlow='free',selectedLevelNumber=null,achievementToastTimer=0,selectedRhythmSongId=null;
function savePlayerProgress(){try{localStorage.setItem(progressStorageKey,JSON.stringify(playerProgress))}catch(error){console.warn('Progress could not be saved in this browser',error)}}
function unlockAchievement(id){
  if(playerProgress.achievements[id])return;const achievement=achievementCatalog.find(item=>item.id===id);if(!achievement)return;playerProgress.achievements[id]=Date.now();savePlayerProgress();renderAchievements();const toast=document.querySelector('#achievement-toast');toast.textContent=`Achievement unlocked · ${achievement.name}`;toast.classList.remove('hidden');window.clearTimeout(achievementToastTimer);achievementToastTimer=window.setTimeout(()=>toast.classList.add('hidden'),3200);
}
function recordPlayerAction(instrument){
  if(!playerProgress.stats.instrumentsUsed.includes(instrument))playerProgress.stats.instrumentsUsed.push(instrument);if(!playerProgress.settings.tutorialSeen){playerProgress.settings.tutorialSeen=true;document.querySelector('#first-play-tutorial')?.classList.add('hidden')}updateDailyChallengeProgress(instrument);savePlayerProgress();unlockAchievement('first-note');if(playerProgress.stats.instrumentsUsed.length>=5)unlockAchievement('instrument-explorer');
}
function rhythmSongTotalBeats(song){return song?.sheetNotes?(song.sheetEndBeat??Math.max(0,...song.sheetNotes.map(note=>note.beat+(note.durationBeats||0)))):song.pattern.length*song.step}
function niceLength(song){const seconds=Math.round(rhythmSongTotalBeats(song)*60/song.bpm);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`}
function renderAchievements(){
  const list=document.querySelector('#achievements-list');if(!list)return;list.replaceChildren();achievementCatalog.forEach(item=>{const unlocked=!!playerProgress.achievements[item.id],card=document.createElement('article');card.className=`achievement-card${unlocked?' unlocked':''}`;const mark=document.createElement('span');mark.className='achievement-mark';mark.textContent=unlocked?'♪':'○';const copy=document.createElement('div'),title=document.createElement('strong'),description=document.createElement('p');title.textContent=item.name;description.textContent=item.description;copy.append(title,description);const state=document.createElement('small');state.textContent=unlocked?'Unlocked':'Locked';card.append(mark,copy,state);list.append(card)})
}
function renderLevels(){
  const list=document.querySelector('#levels-list'),summary=document.querySelector('#level-summary');if(!list)return;list.replaceChildren();const unlocked=new Set(playerProgress.unlockedLevels);summary.textContent=`${playerProgress.completedLevels.length}/10 completed`;
  levelCatalog.forEach((level,index)=>{const number=index+1,available=unlocked.has(number),done=playerProgress.completedLevels.includes(number),button=document.createElement('button');button.type='button';button.className=`level-card${available?'':' locked'}${done?' completed':''}`;button.disabled=!available;const badge=document.createElement('span');badge.className='level-number';badge.textContent=String(number).padStart(2,'0');const body=document.createElement('span');body.className='level-copy';const name=document.createElement('strong'),detail=document.createElement('small'),best=document.createElement('small');const song=musicLibrary.find(item=>item.id===level.song);name.textContent=`Level ${number} · ${song?.name||'Practice'}`;detail.textContent=`${level.bpm} BPM · ${level.difficulty} · Target ${level.target.toLocaleString()} points`;best.textContent=done?`Completed · best ${Number(playerProgress.bestScores[`level-${number}`]||0).toLocaleString()}`:available?'Ready to play':'Unlock the previous level';body.append(name,detail,best);const status=document.createElement('span');status.className='level-status';status.textContent=done?'✓':available?'→':'🔒';button.append(badge,body,status);button.addEventListener('click',()=>{if(!available)return;selectedLevelNumber=number;openInstrumentChooser('level')});list.append(button)});
}
function updatePracticeTempo(value){const tempo=Math.max(50,Math.min(150,Math.round(Number(value)/5)*5));playerProgress.settings.practiceTempo=tempo;document.querySelector('#settings-practice-tempo').value=String(tempo);document.querySelector('#practice-tempo-picker').value=String(tempo);document.querySelector('#practice-tempo-value').textContent=`${tempo}%`;savePlayerProgress()}
function applySavedSettings(){
  const volume=Math.max(0,Math.min(100,Number(playerProgress.settings.volume)||0)),tempo=Math.max(50,Math.min(150,Number(playerProgress.settings.practiceTempo)||100)),advanced=!!playerProgress.settings.advancedMode||playerProgress.settings.clarinetControlMode==='physical'||playerProgress.settings.violinControlMode==='advanced';document.querySelector('#volume-slider').value=String(volume);document.querySelector('#settings-volume').value=String(volume);document.querySelector('#settings-practice-tempo').value=String(tempo);document.querySelector('#practice-tempo-picker').value=String(tempo);document.querySelector('#practice-tempo-value').textContent=`${tempo}%`;document.querySelector('#settings-metronome').checked=!!playerProgress.settings.metronomeEnabled;document.querySelector('#metronome-picker').checked=!!playerProgress.settings.metronomeEnabled;document.querySelector('#advanced-mode').checked=advanced;player.classList.toggle('advanced-mode',advanced);playerProgress.settings.advancedMode=advanced;document.querySelector('#rhythm-difficulty').value=playerProgress.settings.rhythmDifficulty==='advanced'?'advanced':'easy';currentClarinetKeyboardMode=playerProgress.settings.clarinetControlMode==='physical'?'physical':'notes';currentViolinKeyboardMode=playerProgress.settings.violinControlMode==='advanced'?'advanced':'easy';applyLastInstrumentPreference();ensureDailyChallenge();
}
function todayStamp(){const date=new Date();return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`}
function ensureDailyChallenge(){const challenge=playerProgress.dailyChallenge,today=todayStamp();if(challenge.date===today)return challenge;const instruments=Object.keys(info),dayNumber=Math.floor(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1,Number(today.slice(8,10)))/86400000);playerProgress.dailyChallenge={date:today,instrument:instruments[dayNumber%instruments.length],goal:10,progress:0,completed:false};savePlayerProgress();return playerProgress.dailyChallenge}
function renderDailyChallenge(){const challenge=ensureDailyChallenge(),item=info[challenge.instrument],date=new Date(`${challenge.date}T12:00:00`);document.querySelector('#daily-challenge-date').textContent=date.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});document.querySelector('#daily-challenge-title').textContent=`Play ${challenge.goal} notes on ${item.name}`;document.querySelector('#daily-challenge-copy').textContent=`Make ${challenge.goal} sounds in Free Play today. Finish to earn 100 Music Points.`;document.querySelector('#daily-challenge-progress').textContent=challenge.completed?`Complete · ${challenge.goal}/${challenge.goal} notes · reward earned`:`Progress · ${challenge.progress}/${challenge.goal} notes`;document.querySelector('#daily-challenge-progress-bar').style.width=`${Math.min(100,challenge.progress/challenge.goal*100)}%`;document.querySelector('#daily-challenge-start').disabled=challenge.completed;document.querySelector('#daily-challenge-start').textContent=challenge.completed?'Completed today':'Start challenge';document.querySelector('#daily-challenge-reward').textContent=`Music Points · ${playerProgress.stats.challengePoints||0} total`}
function updateDailyChallengeProgress(instrument){if(appFlow!=='daily-challenge')return;const challenge=ensureDailyChallenge();if(challenge.completed||instrument!==challenge.instrument)return;challenge.progress=Math.min(challenge.goal,challenge.progress+1);if(challenge.progress>=challenge.goal){challenge.completed=true;playerProgress.stats.challengePoints=(playerProgress.stats.challengePoints||0)+100;document.querySelector('#daily-challenge-banner-copy').textContent='Challenge complete · +100 Music Points';unlockAchievement('daily-streak')}else document.querySelector('#daily-challenge-banner-copy').textContent=`Daily challenge · ${challenge.progress}/${challenge.goal} notes · ${info[instrument].name}`;const progress=document.querySelector('#daily-challenge-banner-progress');progress.max=challenge.goal;progress.value=challenge.progress;renderDailyChallenge();savePlayerProgress()}
const compositionsStorageKey='instrument-testing-compositions-v1';
function loadCompositions(){try{const saved=JSON.parse(localStorage.getItem(compositionsStorageKey)||'[]');return Array.isArray(saved)?saved.filter(song=>song&&Array.isArray(song.events)&&info[song.instrument]):[]}catch{return []}}
function saveCompositions(songs){try{localStorage.setItem(compositionsStorageKey,JSON.stringify(songs.slice(0,30)));return true}catch(error){console.warn('Compositions could not be saved in this browser',error);return false}}
const sheetProjectsStorageKey='instrument-testing-sheet-projects-v1';
const sheetLetterOrder=['C','D','E','F','G','A','B'],sheetSemitones={C:0,D:2,E:4,F:5,G:7,A:9,B:11},sheetKeySignatureCounts={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7};
const sheetSharpOrder=[['F',5],['C',5],['G',5],['D',5],['A',4],['E',5],['B',4]],sheetFlatOrder=[['B',4],['E',5],['A',4],['D',5],['G',4],['C',5],['F',4]];
const sheetBassSharpOrder=[['F',3],['C',3],['G',3],['D',3],['A',2],['E',3],['B',2]],sheetBassFlatOrder=[['B',2],['E',3],['A',2],['D',3],['G',2],['C',3],['F',2]];
const sheetDurationLabels={4:'Whole',2:'Half',1:'Quarter',0.5:'Eighth',0.25:'Sixteenth',0.125:'Thirty-second'},sheetStaffStepHeight=10,sheetStaffLineSpacing=20;
const sheetDurationShortcuts=[4,2,1,.5,.25,.125];
const sheetMinEntryOctave=1,sheetMaxEntryOctave=7;
const sheetDotMultipliers=[1,1.5,1.75];
const sheetDynamicGains={pp:.42,p:.56,mp:.72,mf:1,f:1.22,ff:1.42};
let sheetNotes=[],selectedSheetNoteId=null,copiedSheetNote=null,sheetProjectId=null,sheetUndoStack=[],sheetRedoStack=[],sheetPlaybackSession=null,sheetPreviewClientPoint=null,sheetDragState=null;
let sheetLinkDraft=null;
let sheetRenderedClef='treble';
let sheetFocusedMeasure=null,sheetFocusedBeat=null;
let sheetEntryOctaveOverride=null;
let sheetPianoPreviewRequest=0,sheetPianoPreviewVoice=null;
let sheetReleaseClick=null;
function sheetClone(value){return JSON.parse(JSON.stringify(value))}
function sheetInstrument(){return document.querySelector('#sheet-instrument').value}
function sheetClef(){return document.querySelector('#sheet-clef').value}
function sheetTimeSignature(){return document.querySelector('#sheet-time-signature').value}
function sheetMeasureBeats(){const parts=sheetTimeSignature().split('/').map(Number);return parts[0]*4/parts[1]}
function sheetNoteValue(base,dots=0,triplet=false){
  const baseBeats=Object.hasOwn(sheetDurationLabels,base)?Number(base):1;
  const requestedDots=Number(dots);
  const dotCount=Number.isInteger(requestedDots)&&requestedDots>=0&&requestedDots<sheetDotMultipliers.length?requestedDots:0;
  const value={baseBeats,dots:dotCount,durationBeats:baseBeats*sheetDotMultipliers[dotCount]};
  if(triplet){value.triplet=true;value.durationBeats*=2/3}
  return value;
}
function sheetReadNoteValue(note){
  if(Object.hasOwn(sheetDurationLabels,note.baseBeats))return sheetNoteValue(note.baseBeats,note.dots,note.triplet);
  const dotOptions=[0,1,2];
  const storedDots=Number(note.dots);
  if(dotOptions.includes(storedDots))dotOptions.sort((a,b)=>Number(b===storedDots)-Number(a===storedDots));
  for(const base of Object.keys(sheetDurationLabels)){
    for(const dots of dotOptions){
      const value=sheetNoteValue(base,dots,note.triplet);
      if(sheetSameBeat(value.durationBeats,Number(note.durationBeats)))return value;
    }
  }
  return sheetNoteValue(1,0,note.triplet);
}
function sheetToolbarNoteValue(){
  return sheetNoteValue(document.querySelector('#sheet-duration').value,document.querySelector('#sheet-dots').value,document.querySelector('#sheet-triplet').checked);
}
function sheetNoteValueLabel(note){
  const {baseBeats,dots,triplet}=sheetReadNoteValue(note),base=sheetDurationLabels[baseBeats];
  const value=dots===2?'Double-dotted '+base.toLowerCase():dots===1?'Dotted '+base.toLowerCase():base;
  return triplet?value+' triplet':value;
}
function sheetFlagCount(baseBeats){
  return Math.max(0,Math.round(-Math.log2(baseBeats)));
}
function sheetSameBeat(a,b){
  return Math.abs(a-b)<1e-7;
}
function sheetMeasureIndex(beat,measureBeats){
  return Math.floor((beat+1e-7)/measureBeats);
}
function sheetMeasureUsage(notes,measure,measureBeats,voice){
  const first=measure*measureBeats,last=first+measureBeats;
  const spans=notes.filter(note=>(note.voice||1)===voice)
    .map(note=>[Math.max(first,note.beat),Math.min(last,note.beat+note.durationBeats)])
    .filter(([start,end])=>end>start).sort((a,b)=>a[0]-b[0]);
  let used=0,previousEnd=first;
  for(const [start,end] of spans){
    used+=Math.max(0,end-Math.max(start,previousEnd));
    previousEnd=Math.max(end,previousEnd);
  }
  return used;
}
function sheetFocusNoteBeat(beat){
  sheetFocusedBeat=beat;
  sheetFocusedMeasure=sheetMeasureIndex(beat,sheetMeasureBeats());
}
function sheetUpdateMeasureCounter(){
  const output=document.querySelector('#sheet-measure-count');
  if(!output)return;
  const measureBeats=sheetMeasureBeats();
  if(sheetFocusedBeat!==null)sheetFocusedMeasure=sheetMeasureIndex(sheetFocusedBeat,measureBeats);
  const measure=sheetFocusedMeasure??0;
  const denominator=Number(sheetTimeSignature().split('/')[1]);
  const unitsPerBeat=denominator/4;
  const unitLabel={2:'half notes',4:'beats',8:'eighth notes',16:'sixteenth notes'}[denominator]||'beat units';
  const display=value=>String(Number(value.toFixed(3)));
  const capacity=display(measureBeats*unitsPerBeat);
  const voices=[1,2].map(voice=>'Voice '+voice+' '+display(sheetMeasureUsage(sheetNotes,measure,measureBeats,voice)*unitsPerBeat)+'/'+capacity);
  output.textContent='Measure '+(measure+1)+' · '+voices.join(' · ')+' '+unitLabel;
  for(const button of document.querySelectorAll('#sheet-staff [data-sheet-measure]')){
    const selected=sheetFocusedMeasure!==null&&Number(button.getAttribute('data-sheet-measure'))===measure;
    button.classList.toggle('current-measure',selected);
    button.setAttribute('aria-pressed',String(selected));
  }
}
function sheetFocusMeasure(measure){
  sheetFocusedMeasure=measure;
  sheetFocusedBeat=null;
  sheetLinkDraft=null;
  selectedSheetNoteId=null;
  for(const group of document.querySelectorAll('#sheet-staff .sheet-note'))group.classList.remove('selected');
  updateSheetEditButtons();
}
function sheetDurationPieces(beats,triplet){
  const values=mode=>Object.keys(sheetDurationLabels).flatMap(base=>[0,1,2].map(dots=>sheetNoteValue(base,dots,mode)))
    .sort((a,b)=>b.durationBeats-a.durationBeats);
  const preferred=values(!!triplet),alternate=values(!triplet);
  const total=Math.round(beats*96);
  if(total>0&&sheetSameBeat(total/96,beats)){
    for(const choices of [preferred,[...preferred,...alternate]]){
      const exact=choices.find(value=>sheetSameBeat(value.durationBeats,beats));
      if(exact)return [exact];
      const ticks=choices.map(value=>Math.round(value.durationBeats*96));
      const counts=Array(total+1).fill(Infinity),picked=Array(total+1);
      counts[0]=0;
      for(let position=1;position<=total;position++){
        for(const [index,length] of ticks.entries()){
          if(length>position||counts[position-length]+1>=counts[position])continue;
          counts[position]=counts[position-length]+1;
          picked[position]=index;
        }
      }
      if(!picked[total]&&picked[total]!==0)continue;
      const result=[];
      for(let position=total;position>0;){
        const index=picked[position];
        result.push(choices[index]);
        position-=ticks[index];
      }
      return result;
    }
  }
  // Keep imported timing exact even when the editor has no matching note symbol.
  const nearest=preferred.reduce((best,value)=>Math.abs(value.durationBeats-beats)<Math.abs(best.durationBeats-beats)?value:best);
  return [{...nearest,durationBeats:beats}];
}
function sheetEngravedNotes(notes,measureBeats){
  return notes.flatMap(note=>{
    const end=note.beat+note.durationBeats;
    const firstBarline=(sheetMeasureIndex(note.beat,measureBeats)+1)*measureBeats;
    if(end<=firstBarline+1e-7)return [note];
    const pieces=[];
    let beat=note.beat;
    while(beat<end-1e-7){
      const barEnd=Math.min(end,(sheetMeasureIndex(beat,measureBeats)+1)*measureBeats);
      for(const value of sheetDurationPieces(barEnd-beat,note.triplet)){
        const first=!pieces.length;
        const piece={...note,...value,triplet:!!value.triplet,beat,
          id:first?note.id:note.id+':part:'+pieces.length,sourceId:note.id};
        if(!first){
          delete piece.slurTo;delete piece.articulation;delete piece.tempo;
          delete piece.dynamic;delete piece.hairpin;delete piece.beamMode;
          piece.accidental='none';
        }
        pieces.push(piece);
        beat+=value.durationBeats;
      }
      beat=barEnd;
    }
    if(!note.rest)for(let index=0;index<pieces.length-1;index++)pieces[index].tieTo=pieces[index+1].id;
    return pieces;
  }).sort((a,b)=>a.beat-b.beat||a.step-b.step);
}
function sheetImplicitRestPieces(start,end,measureStart,pulse,splitPulses){
  const positions=[start,end];
  const firstPulse=Math.ceil((start-measureStart-1e-7)/pulse);
  const lastPulse=Math.floor((end-measureStart+1e-7)/pulse);
  // Whole interior pulses can share a rest in simple meter. Partial beats and
  // compound beats keep their boundaries visible.
  for(let pulseIndex=firstPulse;pulseIndex<=lastPulse;pulseIndex++){
    if(!splitPulses&&pulseIndex!==firstPulse&&pulseIndex!==lastPulse)continue;
    const at=measureStart+pulseIndex*pulse;
    if(at>start+1e-7&&at<end-1e-7)positions.push(at);
  }
  positions.sort((a,b)=>a-b);
  const pieces=[];
  for(let index=1;index<positions.length;index++){
    let beat=positions[index-1];
    const duration=positions[index]-beat;
    for(const value of sheetDurationPieces(duration,false)){
      const written=sheetNoteValue(value.baseBeats,value.dots,value.triplet);
      // An imported off-grid gap may have no equivalent symbol in this editor.
      if(sheetSameBeat(written.durationBeats,value.durationBeats))pieces.push({...value,beat});
      beat+=value.durationBeats;
    }
  }
  return pieces;
}
function sheetImplicitRests(notes,timeSignature){
  const [count,denominator]=timeSignature.split('/').map(Number);
  const unit=4/denominator,measureBeats=count*unit;
  if(!(measureBeats>0)||!Number.isFinite(measureBeats))return [];
  const compound=denominator>=8&&count>=6&&count%3===0;
  const pulse=compound?unit*3:unit;
  const coverage=new Map(),usedVoices=new Set();
  let lastMeasure=-1;
  for(const note of notes){
    const beat=Number(note.beat),end=beat+Number(note.durationBeats);
    if(beat<0||!Number.isFinite(end)||end<=beat+1e-7)continue;
    const voice=Number(note.voice)===2?2:1;
    usedVoices.add(voice);
    const first=sheetMeasureIndex(beat,measureBeats),last=Math.ceil((end-1e-7)/measureBeats)-1;
    for(let measure=first;measure<=last;measure++){
      if(!coverage.has(measure))coverage.set(measure,new Map());
      const voices=coverage.get(measure);
      if(!voices.has(voice))voices.set(voice,[]);
      const measureStart=measure*measureBeats;
      voices.get(voice).push([Math.max(beat,measureStart),Math.min(end,measureStart+measureBeats)]);
    }
    lastMeasure=Math.max(lastMeasure,last);
  }
  const rests=[];
  const fill=(pieces,measure,voice,step)=>rests.push(...pieces.map(piece=>({
    ...piece,measure,voice,step,rest:true,id:`implicit:${measure}:${voice}:${piece.beat}`,
  })));
  for(let measure=0;measure<=lastMeasure;measure++){
    const first=measure*measureBeats,last=first+measureBeats,voices=coverage.get(measure);
    if(!voices){
      fill([{beat:first,baseBeats:4,dots:0,durationBeats:measureBeats,wholeMeasure:true}],measure,usedVoices.has(1)?1:2,4);
      continue;
    }
    for(const voice of [1,2]){
      const spans=voices.get(voice);
      if(!spans)continue;
      const step=voices.size===1?4:voice===1?6:2;
      const gap=(from,to)=>{
        if(to<=from+1e-7)return;
        fill(sheetImplicitRestPieces(from,to,first,pulse,compound||count===2),measure,voice,step);
      };
      let covered=first;
      for(const [start,end] of spans.sort((a,b)=>a[0]-b[0])){
        gap(covered,start);
        covered=Math.max(covered,end);
      }
      gap(covered,last);
    }
  }
  return rests;
}
function sheetCanTie(source,target){
  return !!(source&&target&&!source.rest&&!target.rest&&source.step===target.step
    &&target.beat>source.beat
    &&sheetSameBeat(source.beat+source.durationBeats,target.beat)
    &&(target.accidental==null||target.accidental==='none'||source.midi===target.midi));
}
function sheetBeamGroups(notes,timeSignature){
  const [count,denominator]=timeSignature.split('/').map(Number);
  const unit=4/denominator,measureBeats=count*unit;
  const groupBeats=denominator>=8&&count>=6&&count%3===0?unit*3:unit;
  const groups=[];
  let run=[];
  const close=()=>{
    if(run.length>1)groups.push(run);
    run=[];
  };
  for(const note of notes){
    const previous=run.at(-1);
    if(note.rest||!sheetFlagCount(sheetReadNoteValue(note).baseBeats)){
      close();
      continue;
    }
    const measure=Math.floor((note.beat+1e-7)/measureBeats);
    const previousMeasure=previous&&Math.floor((previous.beat+1e-7)/measureBeats);
    const bucket=beat=>Math.floor((beat-measure*measureBeats+1e-7)/groupBeats);
    if(previous&&(measure!==previousMeasure||note.beamMode==='break'
      ||!sheetSameBeat(previous.beat+previous.durationBeats,note.beat)
      ||(note.beamMode!=='join'&&bucket(previous.beat)!==bucket(note.beat))))close();
    run.push(note);
  }
  close();
  return groups;
}
function sheetPlaybackChains(notes){
  const incoming=new Map(),byId=new Map(notes.map(note=>[note.id,note]));
  for(const source of notes){
    const target=byId.get(source.tieTo);
    if(sheetCanTie(source,target)&&source.midi===target.midi&&!incoming.has(target.id))incoming.set(target.id,source.id);
  }
  return notes.filter(note=>!incoming.has(note.id)).map(note=>{
    const members=[note];
    let current=note;
    while(current.tieTo&&incoming.get(current.tieTo)===current.id){
      current=byId.get(current.tieTo);
      members.push(current);
    }
    return {members,start:note.beat,end:current.beat+current.durationBeats};
  });
}
function sheetTripletEvents(notes){
  const events=[];
  for(const note of notes){
    const previous=events.at(-1),first=previous?.[0];
    if(note.triplet&&!note.rest&&first?.triplet&&!first.rest
      &&(first.voice||1)===(note.voice||1)&&sheetSameBeat(first.beat,note.beat)
      &&sheetSameBeat(first.durationBeats,note.durationBeats))previous.push(note);
    else events.push([note]);
  }
  return events;
}
function sheetTripletGroups(notes){
  const groups=[],run=[];
  for(const event of sheetTripletEvents(notes)){
    const note=event[0],previous=run.at(-1)?.[0];
    if(!note.triplet||(previous&&(!sheetSameBeat(previous.beat+previous.durationBeats,note.beat)
      ||(previous.voice||1)!==(note.voice||1)
      ||!sheetSameBeat(previous.durationBeats,note.durationBeats))))run.length=0;
    if(!note.triplet)continue;
    run.push(event);
    if(run.length===3)groups.push(run.splice(0).flat());
  }
  return groups;
}
function sheetMeasureMarks(notes,measureBeats){
  const marks=new Map();
  for(const note of notes){
    const measure=Math.floor((note.beat+1e-7)/measureBeats);
    const mark=marks.get(measure)||{};
    if(note.repeatStart)mark.repeatStart=true;
    if(note.repeatEnd)mark.repeatEnd=true;
    if(note.ending)mark.ending=note.ending;
    marks.set(measure,mark);
  }
  return marks;
}
function sheetRenderRepeat(svg,x,top,bottom,direction){
  for(const [offset,weight] of [[0,4],[6,1.6]]){
    svg.append(sheetSvgElement('line',{x1:x+offset*direction,y1:top,x2:x+offset*direction,y2:bottom,class:'sheet-repeat-bar','stroke-width':weight}));
  }
  for(const dy of [30,50])svg.append(sheetSvgElement('circle',{cx:x+12*direction,cy:top+dy,r:2.8,class:'sheet-repeat-dot'}));
}
function sheetBuildClock(notes,initialBpm){
  const tempos=new Map([[0,initialBpm]]),holds=new Map();
  for(const note of notes)if(note.tempo)tempos.set(note.beat,note.tempo);
  const orderedTempos=[...tempos].sort((a,b)=>a[0]-b[0]);
  const writtenTime=beat=>{
    let start=0,bpm=initialBpm,ms=0;
    for(const [at,next] of orderedTempos){
      if(at>beat)break;
      ms+=(at-start)*60000/bpm;
      start=at;
      bpm=next;
    }
    return ms+(beat-start)*60000/bpm;
  };
  for(const note of notes){
    if(note.articulation!=='fermata')continue;
    const end=note.beat+note.durationBeats,hold=(writtenTime(end)-writtenTime(note.beat))*.5;
    holds.set(end,Math.max(holds.get(end)||0,hold));
  }
  const holdPoints=[...holds];
  return beat=>writtenTime(beat)+holdPoints.reduce((ms,[at,hold])=>ms+(at<=beat+1e-7?hold:0),0);
}
function sheetBuildGains(notes,measureBeats){
  const gains=new Map();
  let gain=1,ramp=null;
  for(const [index,note] of notes.entries()){
    if(ramp){
      const position=Math.max(0,Math.min(1,(note.beat-ramp.from)/(ramp.to-ramp.from)));
      gain=ramp.start+(ramp.end-ramp.start)*position;
      if(position===1)ramp=null;
    }
    if(Object.hasOwn(sheetDynamicGains,note.dynamic)){gain=sheetDynamicGains[note.dynamic];ramp=null}
    if(note.hairpin){
      const next=notes.slice(index+1).find(item=>item.beat>note.beat&&Object.hasOwn(sheetDynamicGains,item.dynamic));
      const endpoint=next?.beat??(Math.floor(note.beat/measureBeats)+1)*measureBeats;
      const end=next?sheetDynamicGains[next.dynamic]:Math.min(1.5,Math.max(.3,gain+(note.hairpin==='crescendo'?.3:-.3)));
      ramp={from:note.beat,to:endpoint,start:gain,end};
    }
    gains.set(note.id,gain);
  }
  return gains;
}
function sheetPitchAtStep(step,clef=sheetClef()){
  const baseLetterIndex=clef==='bass'?4:2,baseOctave=clef==='bass'?2:4,total=baseLetterIndex+step,letterIndex=((total%7)+7)%7,octave=baseOctave+Math.floor(total/7),letter=sheetLetterOrder[letterIndex];
  return {letter,octave,naturalMidi:12*(octave+1)+sheetSemitones[letter]};
}
function sheetStaffStepForPitch(letter,octave,clef=sheetClef()){
  const base=clef==='bass'?18:30;
  return octave*7+sheetLetterOrder.indexOf(letter)-base;
}
function sheetKeyAlterations(clef=sheetClef(),keySignature=document.querySelector('#sheet-key-signature').value){
  const count=sheetKeySignatureCounts[keySignature]||0,order=clef==='bass'?(count>0?sheetBassSharpOrder:sheetBassFlatOrder):(count>0?sheetSharpOrder:sheetFlatOrder),alterations={};
  order.slice(0,Math.abs(count)).forEach(([letter])=>alterations[letter]=count>0?1:-1);return alterations;
}
function sheetResolveNotes(notes=sheetNotes,settings={}){
  const clef=settings.clef||sheetClef();
  const keySignature=settings.keySignature||document.querySelector('#sheet-key-signature').value;
  const [beats,unit]=(settings.timeSignature||sheetTimeSignature()).split('/').map(Number);
  const measureBeats=beats*4/unit;
  const keyAlterations=sheetKeyAlterations(clef,keySignature),signs={sharp:1,flat:-1,natural:0};
  const accidentalCarry=new Map(),pendingAccidentals=new Map(),tieSources=new Map(),resolved=[];
  const byId=new Map(notes.map(note=>[note.id,note]));
  let currentMeasure=-1,onset=-Infinity;
  for(const note of [...notes].sort((a,b)=>a.beat-b.beat||a.step-b.step)){
    const measure=Math.floor((note.beat+1e-7)/measureBeats);
    if(measure!==currentMeasure){
      accidentalCarry.clear();
      pendingAccidentals.clear();
      currentMeasure=measure;
    }else if(!sheetSameBeat(onset,note.beat)){
      // Simultaneous notes read the same preceding accidental state.
      for(const [pitch,alteration] of pendingAccidentals){
        if(alteration===null)accidentalCarry.delete(pitch);
        else accidentalCarry.set(pitch,alteration);
      }
      pendingAccidentals.clear();
    }
    if(!sheetSameBeat(onset,note.beat))onset=note.beat;
    if(note.rest){resolved.push({...note,letter:null,octave:null,midi:null,label:'Rest'});continue}

    const pitch=sheetPitchAtStep(note.step,clef),carryKey=pitch.letter+pitch.octave;
    const explicit=Object.hasOwn(signs,note.accidental)?signs[note.accidental]:undefined;
    const source=tieSources.get(note.id);
    const inherited=sheetCanTie(source,note)?source.midi-pitch.naturalMidi:undefined;
    const alteration=explicit??inherited??accidentalCarry.get(carryKey)??keyAlterations[pitch.letter]??0;
    if(explicit!==undefined){
      const pending=pendingAccidentals.get(carryKey);
      pendingAccidentals.set(carryKey,pending===undefined||pending===explicit?explicit:null);
    }
    const symbol=alteration===1?'♯':alteration===-1?'♭':'',label=pitch.letter+symbol+pitch.octave;
    const result={...note,letter:pitch.letter,octave:pitch.octave,midi:pitch.naturalMidi+alteration,label};
    resolved.push(result);
    if(note.tieTo&&!tieSources.has(note.tieTo)&&sheetCanTie(result,byId.get(note.tieTo)))tieSources.set(note.tieTo,result);
  }
  return resolved;
}
let sheetRenderedLayout=null,sheetRenderedEngraving=[];
function sheetMeasureEngraving(notes,measureBeats,left,measuresPerSystem,measureWidth,measureCount){
  const onsets=new Map();
  for(const note of notes){
    const measure=sheetMeasureIndex(note.beat,measureBeats);
    if(!onsets.has(measure))onsets.set(measure,new Set());
    const local=note.beat-measure*measureBeats;
    if(local>1e-7&&local<measureBeats-1e-7)onsets.get(measure).add(Math.round(local*1e7)/1e7);
  }
  const boxes=[],systemRight=[];
  const padding=14,spacing=(measureWidth-padding*2)/measureBeats;
  for(let measure=0;measure<measureCount;measure++){
    const row=Math.floor(measure/measuresPerSystem);
    const x=systemRight[row]??left;
    const beats=[0,...[...(onsets.get(measure)||[])].sort((a,b)=>a-b),measureBeats];
    const offsets=[padding];
    for(let index=1;index<beats.length;index++){
      const gap=beats[index]-beats[index-1];
      // Leave room between written onsets without widening the empty parts of a dense bar.
      const minimum=index===beats.length-1?10:24;
      offsets.push(offsets.at(-1)+Math.max(minimum,gap*spacing));
    }
    const width=offsets.at(-1)+padding;
    boxes.push({x,width,beats,offsets});
    systemRight[row]=x+width;
  }
  return {boxes,systemRight,width:Math.max(left,...systemRight)+24};
}
function sheetStaffGeometry(notes=sheetNotes,previousLayout=null,engraved=notes){
  const steps=notes.filter(note=>!note.rest).map(note=>Number(note.step)||0);
  const minStep=Math.min(previousLayout?.minStep??-6,...steps),maxStep=Math.max(previousLayout?.maxStep??14,...steps);
  const top=116+(maxStep-14)*sheetStaffStepHeight,bottom=top+4*sheetStaffLineSpacing;
  const height=bottom+Math.max(64,-minStep*sheetStaffStepHeight+40);
  const keyCount=Math.abs(sheetKeySignatureCounts[document.querySelector('#sheet-key-signature')?.value]||0);
  const meter=sheetTimeSignature(),hasTwoDigits=meter.split('/').some(number=>number.length>1);
  const signatureX=70+keyCount*13+(hasTwoDigits?24:15);
  // Leave room after the time signature for a left-offset chord head and its accidental.
  const left=signatureX+46,measureBeats=sheetMeasureBeats(),measureWidth=28+measureBeats*48;
  const zoom=(Number(document.querySelector('#sheet-zoom')?.value)||100)/100;
  const viewport=document.querySelector('#sheet-staff')?.parentElement?.clientWidth||1440;
  const measuresPerSystem=Math.max(1,Math.min(4,Math.floor((viewport/zoom-left-24)/measureWidth)));
  const lastMeasure=notes.reduce((max,note)=>Math.max(max,Math.floor((note.beat+1e-7)/measureBeats),Math.ceil((note.beat+note.durationBeats-1e-7)/measureBeats)-1),0);
  const measureCount=Math.max(2,lastMeasure+2);
  const systemCount=Math.ceil(measureCount/measuresPerSystem);
  const horizontal=sheetMeasureEngraving(engraved,measureBeats,left,measuresPerSystem,measureWidth,measureCount);
  return {top,bottom,height,minStep,maxStep,stepHeight:sheetStaffStepHeight,lineSpacing:sheetStaffLineSpacing,left,signatureX,measureWidth,measureBeats,zoom,measuresPerSystem,systemCount,measureCount,
    ...horizontal};
}
function sheetDisplayLayout(){
  return sheetRenderedLayout||sheetStaffGeometry();
}
function sheetStepToY(step,layout=sheetStaffGeometry()){
  return layout.bottom-Number(step)*layout.stepHeight;
}
function sheetYToStep(y,layout=sheetStaffGeometry()){
  return Math.round((layout.bottom-Number(y))/layout.stepHeight);
}
function sheetLedgerSteps(step){
  const value=Number(step);if(!Number.isFinite(value)||value>=-1&&value<=9)return [];
  const first=value<0?-2:10,steps=[];
  for(let ledger=first;value<0?ledger>=value:ledger<=value;ledger+=value<0?-2:2)steps.push(ledger);
  return steps;
}
function sheetMeasureBox(measure,layout){
  const box=layout.boxes?.[measure];
  if(box)return box;
  const width=layout.measureWidth;
  return {x:layout.left+(measure%(layout.measuresPerSystem||Infinity))*width,width,beats:[0,layout.measureBeats],offsets:[10,width-10]};
}
function sheetSystemRight(row,layout){
  return layout.systemRight?.[row]??layout.width-24;
}
function sheetInterpolate(from,to,value){
  let index=1;
  while(index<from.length-1&&value>from[index])index++;
  const ratio=(value-from[index-1])/(from[index]-from[index-1]);
  return to[index-1]+ratio*(to[index]-to[index-1]);
}
function sheetBeatToX(beat,layout=sheetStaffGeometry()){
  const measure=sheetMeasureIndex(beat,layout.measureBeats),beatInMeasure=beat-measure*layout.measureBeats;
  const box=sheetMeasureBox(measure,layout);
  return box.x+sheetInterpolate(box.beats,box.offsets,beatInMeasure);
}
function sheetXToBeat(x,measure,layout){
  const box=sheetMeasureBox(measure,layout);
  return measure*layout.measureBeats+sheetInterpolate(box.offsets,box.beats,x-box.x);
}
function sheetBeatSystem(beat,layout){
  return Math.floor((beat+1e-7)/(layout.measureBeats*(layout.measuresPerSystem||Infinity)));
}
function sheetStaffPoint(event){
  const svg=document.querySelector('#sheet-staff'),matrix=svg?.getScreenCTM();if(!svg||!matrix)return null;
  try{const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    const local=point.matrixTransform(matrix.inverse());return Number.isFinite(local.x)&&Number.isFinite(local.y)?{x:local.x,y:local.y}:null
  }catch{return null}
}
function sheetVisibleViewport(viewport){
  const rect=viewport?.getBoundingClientRect?.();
  if(!rect||!viewport.clientWidth||!viewport.clientHeight)return null;
  const left=rect.left+(viewport.clientLeft||0),top=rect.top+(viewport.clientTop||0);
  return {left,top,width:viewport.clientWidth,height:viewport.clientHeight};
}

function sheetPointOnScreen(svg,matrix,x,y){
  if(!matrix)return null;
  const point=svg.createSVGPoint();
  point.x=x;point.y=y;
  const client=point.matrixTransform(matrix);
  return Number.isFinite(client.x)&&Number.isFinite(client.y)?client:null;
}

function sheetScrollScore(viewport,dx,dy,behavior){
  if(!viewport.scrollTo)return false;
  const left=Math.min(Math.max(0,viewport.scrollWidth-viewport.clientWidth),Math.max(0,viewport.scrollLeft+dx));
  const top=Math.min(Math.max(0,viewport.scrollHeight-viewport.clientHeight),Math.max(0,viewport.scrollTop+dy));
  if(Math.abs(left-viewport.scrollLeft)<1&&Math.abs(top-viewport.scrollTop)<1)return false;
  viewport.scrollTo({left,top,behavior});
  return true;
}

function sheetFindZoomAnchor(svg,layout){
  const frame=sheetVisibleViewport(svg.parentElement);
  if(!frame)return null;
  const point=sheetStaffPoint({clientX:frame.left+frame.width/2,clientY:frame.top+frame.height/2});
  if(!point)return null;
  const row=Math.min(layout.systemCount-1,Math.max(0,Math.floor(point.y/layout.height)));
  const first=row*layout.measuresPerSystem;
  const last=Math.min(layout.measureCount-1,first+layout.measuresPerSystem-1);
  let measure=first;
  while(measure<last){
    const box=sheetMeasureBox(measure,layout);
    if(point.x<box.x+box.width)break;
    measure++;
  }
  const start=measure*layout.measureBeats,end=start+layout.measureBeats-1e-6;
  const beat=Math.max(start,Math.min(end,sheetXToBeat(point.x,measure,layout)));
  return {beat,yRatio:Math.max(0,Math.min(1,(point.y-row*layout.height)/layout.height))};
}

function sheetRestoreZoomAnchor(svg,layout,anchor){
  const viewport=svg.parentElement,frame=sheetVisibleViewport(viewport),matrix=svg.getScreenCTM();
  if(!frame)return;
  const y=(sheetBeatSystem(anchor.beat,layout)+anchor.yRatio)*layout.height;
  const client=sheetPointOnScreen(svg,matrix,sheetBeatToX(anchor.beat,layout),y);
  if(client)sheetScrollScore(viewport,client.x-frame.left-frame.width/2,client.y-frame.top-frame.height/2,'instant');
}

function setupSheetZoom(svg){
  const input=document.querySelector('#sheet-zoom');
  const output=document.querySelector('#sheet-zoom-value');
  const decrease=document.querySelector('#sheet-zoom-out');
  const increase=document.querySelector('#sheet-zoom-in');
  const reset=document.querySelector('#sheet-zoom-reset');
  const min=Number(input.min),max=Number(input.max),step=Number(input.step);
  const initial=Number(input.defaultValue);
  let frame=null;

  function updateControls(){
    const value=Number(input.value);
    output.textContent=value+'%';
    input.setAttribute('aria-valuetext',value+' percent');
    decrease.disabled=value<=min;
    increase.disabled=value>=max;
    reset.disabled=value===initial;
  }

  function updateView(){
    updateControls();
    sheetMarkManualScroll();
    if(frame!==null)return;
    frame=requestAnimationFrame(()=>{
      frame=null;
      const anchor=sheetFindZoomAnchor(svg,sheetDisplayLayout());
      sheetDragState=null;
      renderSheetStaff();
      if(anchor)sheetRestoreZoomAnchor(svg,sheetDisplayLayout(),anchor);
      sheetRefreshHover();
    });
  }

  input.addEventListener('input',updateView);
  for(const [button,amount] of [[decrease,-step],[increase,step]]){
    button.addEventListener('click',()=>{
      const target=Math.max(min,Math.min(max,Number(input.value)+amount));
      input.value=String(target);
      updateView();
    });
  }
  reset.addEventListener('click',()=>{input.value=String(initial);updateView()});
  updateControls();
}

function sheetNoteHitTarget(target){
  const hit=target?.closest?.('.sheet-notehead,.sheet-note-label,.sheet-rest-glyph,.sheet-rest-block');
  return hit?.closest('[data-sheet-note-id]')||null;
}
function sheetSnapPoint(event,layout=sheetDisplayLayout()){
  return sheetSnapLocal(sheetStaffPoint(event),layout);
}
function sheetSnapLocal(local,layout,voice=Number(document.querySelector('#sheet-voice')?.value)||1,excludeId=null){
  if(!local||local.y<0||local.x<layout.left)return null;
  const row=Math.floor(local.y/layout.height),localY=local.y-row*layout.height;
  const step=sheetYToStep(localY,layout);
  if(row>=layout.systemCount||step<layout.minStep||step>layout.maxStep)return null;
  const first=row*layout.measuresPerSystem;
  const limit=Math.min(first+layout.measuresPerSystem,layout.measureCount??Infinity);
  let measure=first,box;
  for(;measure<limit;measure++){
    box=sheetMeasureBox(measure,layout);
    if(local.x>=box.x&&local.x<box.x+box.width)break;
  }
  if(measure>=limit)return null;
  const start=measure*layout.measureBeats,end=start+layout.measureBeats;
  const rawBeat=sheetXToBeat(local.x,measure,layout);
  const division=Number(document.querySelector('#sheet-grid')?.value)||(document.querySelector('#sheet-triplet')?.checked?12:8);
  const lastSlot=Math.ceil(layout.measureBeats*division-1e-7)-1;
  let beat=start+Math.max(0,Math.min(lastSlot,Math.round((rawBeat-start)*division)))/division;
  for(const note of sheetNotes){
    if(note.id===excludeId||(note.voice||1)!==voice)continue;
    const next=note.beat+note.durationBeats;
    if(next>=start&&next<end-1e-7&&Math.abs(rawBeat-next)<Math.abs(rawBeat-beat))beat=next;
  }
  return {x:sheetBeatToX(beat,layout),beat,step};
}
function sheetLabelPlacement(x,label,dots,width){
  const labelWidth=Math.max(24,label.length*6+8),rightX=x+12+dots*7;
  return {x:rightX+labelWidth<=width-6?rightX:Math.max(6,x-22-labelWidth),width:labelWidth};
}
function updateSheetPreview(position){
  const svg=document.querySelector('#sheet-staff'),group=svg?.querySelector('#sheet-note-preview');if(!group)return;
  if(!position){group.setAttribute('visibility','hidden');return}
  const displayed=sheetDisplayLayout(),moving=sheetNotes.find(note=>note.id===position.excludeId);
  const preview=moving?{...moving,...position}:sheetEntryAt(position);
  if(!moving&&sheetPlacementConflict(preview)){group.setAttribute('visibility','hidden');return}
  const previewId=moving?.id||'sheet-ghost';
  const notes=[...sheetNotes.filter(note=>!moving||note.id!==moving.id),{...preview,id:previewId}];
  const resolved=sheetResolveNotes(notes).find(note=>note.id===previewId);
  const pieces=sheetEngravedNotes([resolved],displayed.measureBeats);
  const [piece]=pieces;
  const engraving=sheetRenderedEngraving.filter(note=>!moving||(note.sourceId||note.id)!==moving.id).concat(pieces);
  const layout=sheetStaffGeometry(notes,displayed,engraving);
  const step=preview.rest?(preview.voice===2?2:4):preview.step;
  const row=sheetBeatSystem(preview.beat,layout),y=sheetStepToY(step,layout)+row*layout.height;
  const rowNotes=engraving.filter(note=>sheetBeatSystem(note.beat,layout)===row).sort((a,b)=>a.beat-b.beat||a.step-b.step);
  const {headOffsets,decorations}=sheetRowNotation(rowNotes,layout);
  const x=sheetBeatToX(preview.beat,layout)+(headOffsets.get(previewId)||0);
  const label=!resolved.rest&&sheetInstrument()==='drums'?sheetDrumLabel(sheetDrumPartForMidi(resolved.midi)):resolved.label;
  group.setAttribute('transform',`translate(${x} ${y})`);
  group.setAttribute('visibility','visible');
  group.replaceChildren();
  const decoration=decorations.get(previewId);
  sheetRenderNoteSymbols(group,piece,0,0,step,layout,decoration);
  const labelPosition=sheetLabelPlacement(x+(decoration?.dotDx??14)-14,label,sheetReadNoteValue(piece).dots,sheetSystemRight(row,layout)+24);
  group.append(sheetSvgElement('text',{x:labelPosition.x-x+4,y:3,class:'sheet-note-label'},label));
}
function sheetRenderNoteSymbols(group,note,x,y,step,layout,decoration){
  const {baseBeats,dots}=sheetReadNoteValue(note);
  if(note.rest){
    if(baseBeats>=2)group.append(sheetSvgElement('rect',{x:x-8,y:y+(baseBeats===4?-20:-8),width:16,height:8,rx:1,class:'sheet-rest-block'}));
    else group.append(sheetSvgElement('text',{x:x-7,y:y+11,class:'sheet-rest-glyph'},{1:'𝄽',0.5:'𝄾',0.25:'𝄿',0.125:'𝅀'}[baseBeats]));
  }else{
    for(const ledger of sheetLedgerSteps(step)){
      const lineY=y+(step-ledger)*layout.stepHeight;
      group.append(sheetSvgElement('line',{x1:x-14,x2:x+14,y1:lineY,y2:lineY,class:'sheet-ledger-line'}));
    }
    const accidental={sharp:'♯',flat:'♭',natural:'♮'}[note.accidental];
    if(accidental)group.append(sheetSvgElement('text',{x:x+(decoration?.accidentalDx??-12),y:y+5,'text-anchor':'end',class:'sheet-accidental-symbol'},accidental));
    group.append(sheetSvgElement('ellipse',{cx:x,cy:y,rx:9,ry:6,transform:`rotate(-18 ${x} ${y})`,class:'sheet-notehead'+(baseBeats>=2?' hollow':'')}));
  }
  for(let dot=0;dot<dots;dot++){
    const dotDy=decoration?.dotDy??(note.rest?-7:step%2===0?-layout.stepHeight:0);
    group.append(sheetSvgElement('circle',{cx:x+(decoration?.dotDx??14)+dot*7,cy:y+dotDy,r:2.3,class:'sheet-augmentation-dot'}));
  }
}
function sheetCanMoveTo(note,beat,step,notes=sheetNotes){
  return notes.every(other=>{
    if(other.id===note.id||(other.voice||1)!==(note.voice||1))return true;
    if(sheetSameBeat(other.beat,beat)&&!other.rest&&!note.rest&&other.step!==step&&sheetSameBeat(other.durationBeats,note.durationBeats))return true;
    return other.beat+other.durationBeats<=beat+1e-7||beat+note.durationBeats<=other.beat+1e-7;
  });
}
function sheetDragTarget(local,note,drag){
  const layout=sheetDisplayLayout(),row=sheetBeatSystem(note.beat,layout);
  const anchor={x:local.x-(drag.grabX||0),y:local.y-(drag.grabY||0)};
  const y=Math.max(0,Math.min(layout.height,anchor.y-row*layout.height));
  const pitch=note.rest?note.step:Math.max(layout.minStep,Math.min(layout.maxStep,sheetYToStep(y,layout)));
  const target=document.querySelector('#sheet-horizontal')?.checked&&sheetSnapLocal(anchor,layout,note.voice||1,note.id);
  const beat=target&&sheetCanMoveTo(note,target.beat,target.step)?target.beat:note.beat;
  let step=note.rest?note.step:beat!==note.beat?target.step:target&&sheetBeatSystem(target.beat,layout)!==row?note.step:pitch;
  if(sheetNotes.some(other=>other.id!==note.id&&(other.voice||1)===(note.voice||1)&&sheetSameBeat(other.beat,beat)&&!other.rest&&other.step===step))step=note.step;
  return {x:sheetBeatToX(beat,layout),beat,step,excludeId:note.id};
}
function sheetHandlePointerDown(event){
  if(sheetReleaseClick?.pointerId===event.pointerId)sheetReleaseClick=null;
  if(sheetLinkDraft||sheetDragState||event.isPrimary===false||event.button!==0||document.querySelector('#sheet-eraser').checked)return;
  const group=sheetNoteHitTarget(event.target);
  const note=group&&sheetNotes.find(item=>item.id===group.dataset.sheetNoteId);
  if(group?.getAttribute('data-sheet-continuation')==='true')return;
  const local=note&&sheetStaffPoint(event);
  if(!local)return;
  const layout=sheetDisplayLayout();
  const step=note.rest?(note.voice===2?2:4):note.step;
  const y=sheetStepToY(step,layout)+sheetBeatSystem(note.beat,layout)*layout.height;
  sheetDragState={id:note.id,pointerId:event.pointerId,startX:local.x,startY:local.y,moved:false,
    grabX:local.x-sheetBeatToX(note.beat,layout),grabY:local.y-y};
  try{event.currentTarget.setPointerCapture(event.pointerId)}catch{}
}
function sheetDragMoved(local,drag){
  return Math.abs(local.y-drag.startY)>3||(document.querySelector('#sheet-horizontal')?.checked&&Math.abs(local.x-drag.startX)>3);
}
function sheetHandlePointerMove(event){
  if(sheetLinkDraft||document.querySelector('#sheet-eraser')?.checked){updateSheetPreview(null);return}
  sheetPreviewClientPoint={x:event.clientX,y:event.clientY};
  const local=sheetStaffPoint(event);if(!local)return;
  if(sheetDragState){
    const note=sheetNotes.find(item=>item.id===sheetDragState.id);if(!note)return;
    if(event.pointerId!==sheetDragState.pointerId)return;
    if(sheetDragMoved(local,sheetDragState))sheetDragState.moved=true;
    updateSheetPreview(sheetDragState.moved?sheetDragTarget(local,note,sheetDragState):null);
    return;
  }
  updateSheetPreview(sheetNoteHitTarget(event.target)?null:sheetSnapPoint(event));
}
function sheetHandlePointerUp(event){
  if(!sheetDragState||event.pointerId!==sheetDragState.pointerId)return;
  const drag=sheetDragState,note=sheetNotes.find(item=>item.id===drag.id),local=sheetStaffPoint(event);
  if(note&&local&&sheetDragMoved(local,drag))drag.moved=true;
  const target=note&&local&&drag.moved?sheetDragTarget(local,note,drag):null;
  sheetDragState=null;
  // Pointer capture makes the browser's follow-up click land on the staff itself.
  sheetReleaseClick={pointerId:drag.pointerId};
  sheetPreviewClientPoint=null;
  updateSheetPreview(null);
  if(!note)return;
  if(target&&(target.step!==note.step||target.beat!==note.beat)){
    sheetPushUndo();
    if(sheetBeatMeasure(note.beat)!==sheetBeatMeasure(target.beat))sheetTransferMeasureMarks(note);
    note.step=target.step;
    note.beat=target.beat;
    renderSheetStaff();
    selectSheetNote(note.id,'Moved');
  }else if(!drag.moved)sheetSelectOrLink(note.id);
}
function sheetSvgElement(tag,attributes={},text=''){
  const element=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attributes).forEach(([name,value])=>element.setAttribute(name,String(value)));if(text!=='')element.textContent=text;return element;
}
function sheetBeamDirection(group,hasTwoVoices,chordStems){
  if(hasTwoVoices)return group[0].voice===2?-1:1;
  const chord=group.find(note=>chordStems.has(note.id));
  return chord?chordStems.get(chord.id).direction:group.reduce((sum,note)=>sum+note.step,0)/group.length<4?1:-1;
}
function sheetRenderBeams(svg,groups,layout,hasTwoVoices=false,chordStems=new Map()){
  const stems=new Map();
  for(const group of groups){
    const spans=group.map(note=>chordStems.get(note.id)??{minStep:note.step,maxStep:note.step});
    const direction=sheetBeamDirection(group,hasTwoVoices,chordStems);
    const ys=spans.map(span=>sheetStepToY(direction===1?span.maxStep:span.minStep,layout));
    const y=(direction===1?Math.min(...ys):Math.max(...ys))-direction*36;
    const positions=group.map((note,index)=>{
      const span=spans[index],startStep=direction===1?span.minStep:span.maxStep;
      const stem={x:sheetBeatToX(note.beat,layout)+direction*8,y,direction,startY:sheetStepToY(startStep,layout),level:sheetFlagCount(sheetReadNoteValue(note).baseBeats)};
      stems.set(note.id,stem);
      return stem;
    });
    for(let index=0;index<positions.length;index++){
      const stem=positions[index],previous=positions[index-1],next=positions[index+1];
      for(let level=1;level<=stem.level;level++){
        let endX;
        if(next?.level>=level)endX=next.x;
        else if(level>1&&!(previous?.level>=level))endX=stem.x+(next?1:-1)*9;
        else continue;
        const beamY=y+(level-1)*7*direction;
        svg.append(sheetSvgElement('line',{x1:stem.x,y1:beamY,x2:endX,y2:beamY,class:'sheet-beam'}));
      }
    }
  }
  return stems;
}
function sheetRenderLinks(svg,notes,layout,row=0,headOffsets=new Map()){
  const byId=new Map(notes.map(note=>[note.id,note]));
  for(const note of notes){
    if(note.rest)continue;
    for(const [mark,id] of [['tie',note.tieTo],['slur',note.slurTo]]){
      const target=byId.get(id);
      if(!target||target.rest||target.beat<=note.beat||(mark==='tie'&&(!sheetCanTie(note,target)||note.midi!==target.midi)))continue;
      const startRow=sheetBeatSystem(note.beat,layout),endRow=sheetBeatSystem(target.beat,layout);
      if(row<startRow||row>endRow)continue;
      const x1=row===startRow?sheetBeatToX(note.beat,layout)+(headOffsets.get(note.id)||0)+7:layout.left;
      const x2=row===endRow?sheetBeatToX(target.beat,layout)+(headOffsets.get(target.id)||0)-7:sheetSystemRight(row,layout);
      if(x2<=x1)continue;
      const direction=mark==='slur'?-1:note.step<4?1:-1;
      const y1=sheetStepToY(note.step,layout)+direction*(mark==='slur'?12:8);
      const y2=sheetStepToY(target.step,layout)+direction*(mark==='slur'?12:8);
      const lift=direction*(mark==='slur'?Math.min(42,18+(x2-x1)/6):11);
      const span=(x2-x1)/3;
      svg.append(sheetSvgElement('path',{d:`M ${x1} ${y1} C ${x1+span} ${y1+lift}, ${x2-span} ${y2+lift}, ${x2} ${y2}`,class:'sheet-'+mark}));
    }
  }
}
function sheetRenderExpression(svg,g,note,x,y,layout,stemDirection){
  const {top,bottom}=layout;
  const markY=note.rest?bottom+14:y+(stemDirection===1?13:-15);
  const articulation=SheetExpression.renderArticulation(sheetSvgElement,note.articulation,x,markY,-stemDirection);
  if(articulation)g.append(articulation);
  if(note.tempo)svg.append(sheetSvgElement('text',{x,y:top-25,class:'sheet-tempo-mark'},'♩ = '+note.tempo));
  if(note.dynamic)svg.append(sheetSvgElement('text',{x,y:bottom+43,class:'sheet-dynamic'},note.dynamic));
}
function sheetRenderTriplets(svg,notes,layout){
  const voices=[1,2].map(voice=>notes.filter(note=>(note.voice||1)===voice));
  const groups=voices.flatMap(sheetTripletGroups);
  const grouped=new Set(groups.flat().map(note=>note.id));
  for(const group of groups){
    const x1=sheetBeatToX(group[0].beat,layout),x2=sheetBeatToX(group.at(-1).beat,layout),center=(x1+x2)/2;
    const y=Math.min(layout.top,...group.map(note=>sheetStepToY(note.rest?4:note.step,layout)))-44;
    const d=`M ${x1} ${y+5} V ${y} H ${center-8} M ${center+8} ${y} H ${x2} V ${y+5}`;
    svg.append(sheetSvgElement('path',{d,class:'sheet-tuplet-bracket'}),sheetSvgElement('text',{x:center,y:y+4,class:'sheet-tuplet-number'},'3'));
  }
  for(const event of voices.flatMap(sheetTripletEvents)){
    const note=event[0];
    if(!note.triplet||grouped.has(note.id))continue;
    const x=sheetBeatToX(note.beat,layout),y=Math.min(layout.top,...event.map(({rest,step})=>sheetStepToY(rest?4:step,layout)))-40;
    svg.append(sheetSvgElement('text',{x,y,class:'sheet-tuplet-number'},'3'));
  }
}
function sheetChordKey(note){
  return `${note.beat}/${note.voice||1}/${note.durationBeats}`;
}
function sheetChordLayout(notes,layout,beamDirections=new Map()){
  const chordMembers=new Map();
  for(const note of notes){
    if(note.rest)continue;
    const key=sheetChordKey(note);
    if(!chordMembers.has(key))chordMembers.set(key,[]);
    chordMembers.get(key).push(note);
  }
  const headOffsets=new Map(),chordStems=new Map(),hasTwoVoices=notes.some(note=>note.voice===2);
  for(const [key,chord] of chordMembers){
    const defaultDirection=chord[0].voice===2?-1:hasTwoVoices?1:chord.reduce((sum,note)=>sum+note.step,0)/chord.length<4?1:-1;
    const direction=beamDirections.get(key)??defaultDirection;
    const ordered=[...chord].sort((a,b)=>direction*(a.step-b.step));
    const representative=direction===defaultDirection?ordered[0]:ordered.at(-1);
    let offset=0;
    for(const [index,note] of ordered.entries()){
      offset=index&&Math.abs(note.step-ordered[index-1].step)===1?(offset?0:direction*15):0;
      headOffsets.set(note.id,offset);
      if(chord.length>1){
        const low=Math.min(ordered[0].step,ordered.at(-1).step),high=Math.max(ordered[0].step,ordered.at(-1).step);
        chordStems.set(note.id,{direction,draw:note===representative,minStep:low,maxStep:high,end:sheetStepToY(ordered.at(-1).step,layout)-direction*36});
      }
    }
  }
  return {headOffsets,chordStems,hasTwoVoices};
}
function sheetNoteDecorations(notes,headOffsets,layout){
  const byOnset=new Map(),results=new Map();
  for(const note of notes){
    if(note.rest)continue;
    const key=Math.round(note.beat*1e7);
    if(!byOnset.has(key))byOnset.set(key,[]);
    byOnset.get(key).push(note);
  }
  const offset=note=>headOffsets.get(note.id)||0;
  for(const chord of byOnset.values()){
    const left=Math.min(...chord.map(offset)),right=Math.max(...chord.map(offset));
    const columns=[],dotSpaces=new Set();
    const topDown=[...chord].sort((a,b)=>b.step-a.step);
    for(const note of topDown){
      if(!['sharp','flat','natural'].includes(note.accidental))continue;
      let column=columns.findIndex(steps=>steps.every(step=>Math.abs(step-note.step)>=3));
      if(column<0){column=columns.length;columns.push([])}
      columns[column].push(note.step);
      results.set(note.id,{accidentalDx:left-offset(note)-12-column*11});
    }
    // A dot for a pitch already in a space takes priority over a neighboring line.
    const dotted=topDown.filter(note=>sheetReadNoteValue(note).dots)
      .sort((a,b)=>(a.step%2===0)-(b.step%2===0));
    for(const note of dotted){
      const preferred=note.step%2===0?note.step+1:note.step;
      let space=preferred;
      for(let distance=2;dotSpaces.has(space);distance+=2){
        space=preferred-distance;
        if(dotSpaces.has(space)&&!dotSpaces.has(preferred+distance))space=preferred+distance;
      }
      dotSpaces.add(space);
      results.set(note.id,{...results.get(note.id),dotDx:right-offset(note)+14,dotDy:(note.step-space)*layout.stepHeight});
    }
  }
  return results;
}
function sheetRowNotation(notes,layout,meter=sheetTimeSignature()){
  const initial=sheetChordLayout(notes,layout);
  const representatives=notes.filter(note=>initial.chordStems.get(note.id)?.draw!==false);
  const beams=[1,2].flatMap(voice=>sheetBeamGroups(representatives.filter(note=>(note.voice||1)===voice),meter));
  const directions=new Map();
  for(const group of beams){
    const direction=sheetBeamDirection(group,initial.hasTwoVoices,initial.chordStems);
    for(const note of group)if(initial.chordStems.has(note.id))directions.set(sheetChordKey(note),direction);
  }
  const arranged=directions.size?sheetChordLayout(notes,layout,directions):initial;
  return {...arranged,beams,decorations:sheetNoteDecorations(notes,arranged.headOffsets,layout)};
}
function sheetAppendHeading(svg,width){
  const title=document.querySelector('#sheet-title').value.trim()||'Untitled song';
  const composer=document.querySelector('#sheet-composer-name').value.trim();
  svg.append(sheetSvgElement('text',{x:width/2,y:22,'text-anchor':'middle',class:'sheet-svg-title'},title));
  if(composer)svg.append(sheetSvgElement('text',{x:width/2,y:42,'text-anchor':'middle',class:'sheet-svg-composer'},composer));
}
function sheetRenderImplicitRests(svg,rests,layout,row,interactive){
  const rowRests=rests.filter(rest=>sheetBeatSystem(rest.beat,layout)===row);
  for(const rest of rowRests){
    const box=sheetMeasureBox(rest.measure,layout);
    const x=rest.wholeMeasure?box.x+box.width/2:sheetBeatToX(rest.beat,layout);
    const group=sheetSvgElement('g',{class:'sheet-implicit-rest','pointer-events':'none','aria-hidden':'true',opacity:interactive?0.58:1});
    sheetRenderNoteSymbols(group,rest,x,sheetStepToY(rest.step,layout),rest.step,layout);
    svg.append(group);
  }
  return rowRests;
}
function sheetScoreForEngraving(){
  const resolved=sheetResolveNotes(),measureBeats=sheetMeasureBeats();
  return {
    engraved:sheetEngravedNotes(resolved,measureBeats),
    marks:sheetMeasureMarks(resolved,measureBeats),
    implicitRests:sheetImplicitRests(resolved,sheetTimeSignature()),
  };
}
function renderSheetStaff({resetPitchRange=false}={}){
  const svg=document.querySelector('#sheet-staff');if(!svg)return;
  sheetUpdateEntryOctaveControls();
  const focusedNoteId=document.activeElement?.closest?.('[data-sheet-note-id]')?.dataset.sheetNoteId;
  sheetRenderedClef=sheetClef();
  const {engraved,marks,implicitRests}=sheetScoreForEngraving();
  const layout=sheetStaffGeometry(sheetNotes,resetPitchRange?null:sheetRenderedLayout,engraved);
  sheetRenderedLayout=layout;
  sheetRenderedEngraving=engraved;
  const {width,height,systemCount,zoom}=layout;
  svg.replaceChildren();
  svg.setAttribute('viewBox',`0 0 ${width} ${height*systemCount}`);
  svg.setAttribute('width',width*zoom);
  svg.setAttribute('height',height*systemCount*zoom);
  svg.classList.toggle('hide-note-names',!document.querySelector('#sheet-note-names').checked);
  const title=document.querySelector('#sheet-title').value.trim()||'Untitled song';
  for(let row=0;row<systemCount;row++){
    const system=sheetSvgElement('g',{class:'sheet-system',transform:`translate(0 ${row*height})`});
    system.append(sheetSvgElement('rect',{width,height,class:'sheet-page-background'}));
    if(row===0)sheetAppendHeading(system,width);
    sheetRenderSystem(system,layout,engraved,row,marks,true,implicitRests);
    svg.append(system);
  }
  const cursor=sheetSvgElement('line',{id:'sheet-playhead',class:'sheet-playhead',visibility:'hidden'});
  svg.append(cursor);
  const preview=sheetSvgElement('g',{id:'sheet-note-preview',class:'sheet-note-preview','pointer-events':'none',visibility:'hidden'});
  preview.append(sheetSvgElement('ellipse',{cx:0,cy:0,rx:9,ry:6,transform:'rotate(-18 0 0)',class:'sheet-notehead'}),sheetSvgElement('text',{x:0,y:23,'text-anchor':'middle',class:'sheet-note-label'},''));
  svg.append(preview);
  sheetRefreshHover();
  sheetUpdateMeasureCounter();
  svg.setAttribute('aria-label',title+' sheet music staff · '+sheetClef()+' clef · '+sheetTimeSignature());
  if(focusedNoteId)[...svg.querySelectorAll('.sheet-note')].find(group=>group.dataset.sheetNoteId===focusedNoteId)?.focus({preventScroll:true});
}
function sheetRefreshHover(){
  if(sheetDragState)return;
  const point=sheetPreviewClientPoint;
  if(!point)return;
  const target=document.elementFromPoint?.(point.x,point.y);
  const svg=document.querySelector('#sheet-staff');
  const overStaff=!document.elementFromPoint||(target&&svg.contains(target));
  updateSheetPreview(overStaff&&!sheetLinkDraft&&!document.querySelector('#sheet-eraser').checked&&!sheetNoteHitTarget(target)
    ?sheetSnapPoint({clientX:point.x,clientY:point.y}):null);
}
function sheetRenderSystem(svg,layout,allNotes,row,marks,interactive=true,implicitRests=[]){
  const clef=sheetClef(),{top,bottom,measureBeats,signatureX,measuresPerSystem}=layout;
  const right=sheetSystemRight(row,layout),width=right+24;
  const firstMeasure=row*measuresPerSystem;
  const resolved=allNotes.filter(note=>sheetBeatSystem(note.beat,layout)===row);
  for(let index=0;index<5;index++){const y=top+index*layout.lineSpacing;svg.append(sheetSvgElement('line',{x1:18,y1:y,x2:right,y2:y,class:'sheet-staff-line'}))}
  const clefText=clef==='bass'?'𝄢':'𝄞';svg.append(sheetSvgElement('text',{x:23,y:top+74,class:'sheet-clef-glyph'},clefText));
  const keyCount=sheetKeySignatureCounts[document.querySelector('#sheet-key-signature').value]||0;
  if(keyCount){const list=clef==='bass'?(keyCount>0?sheetBassSharpOrder:sheetBassFlatOrder):(keyCount>0?sheetSharpOrder:sheetFlatOrder);list.slice(0,Math.abs(keyCount)).forEach((entry,index)=>{const step=sheetStaffStepForPitch(entry[0],entry[1],clef),y=sheetStepToY(step,layout);svg.append(sheetSvgElement('text',{x:70+index*13,y:y+5,class:'sheet-key-symbol'},keyCount>0?'♯':'♭'))})}
  const signature=sheetTimeSignature().split('/');
  for(const [index,number] of signature.entries()){
    const y=sheetStepToY(index===0?6:2,layout);
    const attributes={x:signatureX,y,'text-anchor':'middle','dominant-baseline':'central',class:'sheet-time-symbol'};
    if(number.length>1)Object.assign(attributes,{textLength:38,lengthAdjust:'spacingAndGlyphs'});
    svg.append(sheetSvgElement('text',attributes,number));
  }
  const measureLimit=Math.min(firstMeasure+measuresPerSystem,layout.measureCount);
  for(let number=firstMeasure;number<measureLimit;number++){
    const mark=marks.get(number);
    const {x,width:measureWidth}=sheetMeasureBox(number,layout);
    svg.append(sheetSvgElement('line',{x1:x,y1:top,x2:x,y2:bottom,class:'sheet-bar-line'}));
    const label=sheetSvgElement('text',{x:x+6,y:top-7,class:'sheet-measure-number'},String(number+1));
    if(interactive){
      const selected=sheetFocusedMeasure===number;
      const control=sheetSvgElement('g',{class:'sheet-measure-button'+(selected?' current-measure':''),'data-sheet-measure':number,
        tabindex:0,role:'button','aria-label':'Select measure '+(number+1),'aria-pressed':String(selected)});
      control.append(sheetSvgElement('rect',{x:x+2,y:top-23,width:30,height:21,rx:4}),label);
      control.addEventListener('click',event=>{event.stopPropagation();sheetFocusMeasure(number)});
      control.addEventListener('keydown',event=>{
        if(event.key!=='Enter'&&event.key!==' ')return;
        event.preventDefault();event.stopPropagation();sheetFocusMeasure(number);
      });
      svg.append(control);
    }else svg.append(label);
    if(mark?.repeatStart)sheetRenderRepeat(svg,x,top,bottom,1);
    if(mark?.repeatEnd)sheetRenderRepeat(svg,x+measureWidth,top,bottom,-1);
    if(mark?.ending){
      const y=top-42;
      svg.append(sheetSvgElement('path',{d:`M ${x+2} ${y+12} V ${y} H ${x+measureWidth-2}`,class:'sheet-volta'}));
      svg.append(sheetSvgElement('text',{x:x+8,y:y+13,class:'sheet-tempo-mark'},mark.ending+'.'));
    }
  }
  svg.append(sheetSvgElement('line',{x1:right,y1:top,x2:right,y2:bottom,class:'sheet-bar-line'}));
  const rowRests=sheetRenderImplicitRests(svg,implicitRests,layout,row,interactive);
  const {headOffsets,chordStems,hasTwoVoices,beams,decorations}=sheetRowNotation(resolved,layout);
  const beamStems=sheetRenderBeams(svg,beams,layout,hasTwoVoices,chordStems);
  resolved.forEach(note=>{
    const offset=headOffsets.get(note.id)||0;
    const x=sheetBeatToX(note.beat,layout)+offset,step=note.rest?(note.voice===2?2:4):note.step,y=sheetStepToY(step,layout);
    const {baseBeats,dots}=sheetReadNoteValue(note),valueLabel=sheetNoteValueLabel(note);
    const displayLabel=note.rest?'Rest':sheetInstrument()==='drums'?sheetDrumLabel(sheetDrumPartForMidi(note.midi)):note.label;
    const logicalId=note.sourceId||note.id,continuation=logicalId!==note.id;
    const playing=sheetIsNoteHighlighted(sheetPlaybackSession,logicalId,note.beat,note.beat+note.durationBeats,!!note.sourceId);
    const g=sheetSvgElement('g',{class:'sheet-note'+(logicalId===selectedSheetNoteId?' selected':'')+(playing?' playing':''),'data-sheet-note-id':logicalId,
      'data-sheet-fragment-beat':note.beat,'data-sheet-fragment-end':note.beat+note.durationBeats,'data-sheet-split':!!note.sourceId,'data-sheet-continuation':continuation,
      tabindex:0,role:'button','aria-label':'Select '+displayLabel+' · '+valueLabel+(continuation?' · continuation':'')});
    const titleElement=sheetSvgElement('title',{},displayLabel+' · '+valueLabel);
    g.append(titleElement);
    const decoration=decorations.get(note.id);
    sheetRenderNoteSymbols(g,note,x,y,step,layout,decoration);
    const chord=chordStems.get(note.id),beam=beamStems.get(note.id);
    const direction=beam?.direction??chord?.direction??(note.voice===2?-1:hasTwoVoices?1:step<4?1:-1);
    if(!note.rest){
      if(baseBeats<4&&(!chord||chord.draw)){
        const stemX=beam?.x??x-offset+direction*8,stemEnd=beam?.y??chord?.end??y-direction*36;
        g.append(sheetSvgElement('line',{x1:stemX,y1:(beam?.startY??y)-direction,x2:stemX,y2:stemEnd,class:'sheet-stem'}));
        for(let flag=0;!beam&&flag<sheetFlagCount(baseBeats);flag++){
          const flagY=stemEnd+flag*8*direction;
          const d=`M ${stemX} ${flagY} C ${stemX+direction*15} ${flagY+6*direction} ${stemX+direction*16} ${flagY+16*direction} ${stemX+direction*8} ${flagY+20*direction}`;
          g.append(sheetSvgElement('path',{d,class:'sheet-flag'}));
        }
      }
      const labelPosition=sheetLabelPlacement(x+(decoration?.dotDx??14)-14,displayLabel,dots,width);
      g.append(sheetSvgElement('rect',{x:labelPosition.x,y:y-8,width:labelPosition.width,height:15,rx:4,class:'sheet-note-label-bg'}),sheetSvgElement('text',{x:labelPosition.x+4,y:y+3,class:'sheet-note-label'},displayLabel));
    }
    sheetRenderExpression(svg,g,note,x,y,layout,direction);
    g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();sheetSelectOrLink(logicalId,note.beat)}});svg.append(g);
  });
  sheetRenderLinks(svg,allNotes,layout,row,headOffsets);
  const tuplets=[...resolved,...rowRests.filter(rest=>rest.triplet)].sort((a,b)=>a.beat-b.beat||a.step-b.step);
  sheetRenderTriplets(svg,tuplets,layout);
  for(const note of resolved)if(note.hairpin){
    const endpoint=allNotes.find(item=>item.beat>note.beat&&item.dynamic)?.beat??(Math.floor(note.beat/measureBeats)+1)*measureBeats;
    const x1=sheetBeatToX(note.beat,layout)+(note.dynamic?20:0),x2=sheetBeatSystem(endpoint,layout)===row?sheetBeatToX(endpoint,layout)-6:right,y=bottom+54;
    if(x2>x1){
      const [open,closed]=note.hairpin==='crescendo'?[x2,x1]:[x1,x2];
      svg.append(sheetSvgElement('path',{d:`M ${open} ${y-5} L ${closed} ${y} L ${open} ${y+5}`,class:'sheet-tuplet-bracket'}));
    }
  }
}
function selectSheetNote(id,action='Selected',fragmentBeat=null){
  selectedSheetNoteId=id;
  const note=sheetNotes.find(item=>item.id===id),resolved=sheetResolveNotes().find(item=>item.id===id);
  if(note){
    sheetFocusNoteBeat(fragmentBeat??note.beat);
    const {baseBeats,dots}=sheetReadNoteValue(note);
    document.querySelector('#sheet-duration').value=String(baseBeats);
    document.querySelector('#sheet-dots').value=String(dots);
    document.querySelector('#sheet-triplet').checked=!!note.triplet;
    document.querySelector('#sheet-voice').value=String(note.voice||1);
    document.querySelector('#sheet-accidental').value=note.accidental||'none';
    const label=note.rest?'rest':sheetInstrument()==='drums'?sheetDrumLabel(sheetDrumPartForMidi(resolved.midi)):resolved?.label;
    if(!sheetPlaybackSession||sheetPlaybackSession.paused)document.querySelector('#sheet-current-note').textContent=action+' '+label+' · '+sheetNoteValueLabel(note);
  }
  for(const group of document.querySelectorAll('#sheet-staff .sheet-note'))group.classList.toggle('selected',group.dataset.sheetNoteId===id);
  sheetPreviewClientPoint=null;
  updateSheetPreview(null);
  updateSheetEditButtons();
}
function sheetSnapshot(clef=sheetClef()){
  return {notes:sheetClone(sheetNotes),clef};
}
function sheetPushUndo(clef){
  sheetImportRequest++;
  sheetUndoStack.push(sheetSnapshot(clef));
  if(sheetUndoStack.length>80)sheetUndoStack.shift();
  sheetRedoStack=[];
  sheetUpdateHistoryButtons();
  if(sheetPlaybackSession)stopSheetPlayback();
}
function sheetUpdateHistoryButtons(){
  document.querySelector('#sheet-undo').disabled=!sheetUndoStack.length;
  document.querySelector('#sheet-redo').disabled=!sheetRedoStack.length;
}
function updateSheetEditButtons(){
  const note=sheetNotes.find(note=>note.id===selectedSheetNoteId),selected=!!note;
  sheetUpdateHistoryButtons();
  document.querySelector('#sheet-copy').disabled=!selected;document.querySelector('#sheet-delete-note').disabled=!selected;
  document.querySelector('#sheet-paste').disabled=!copiedSheetNote;
  document.querySelector('#sheet-apply-note').disabled=!selected;
  document.querySelector('#sheet-apply-expression').disabled=!selected;
  document.querySelector('#sheet-apply-measure').disabled=!selected;
  const measureBeats=sheetMeasureBeats();
  const marks=note&&sheetMeasureMarks(sheetNotes,measureBeats).get(Math.floor((note.beat+1e-7)/measureBeats));
  document.querySelector('#sheet-repeat-start').checked=!!marks?.repeatStart;
  document.querySelector('#sheet-repeat-end').checked=!!marks?.repeatEnd;
  document.querySelector('#sheet-ending').value=String(marks?.ending||0);
  for(const [id,property] of [['sheet-articulation','articulation'],['sheet-dynamic','dynamic'],['sheet-hairpin','hairpin'],['sheet-note-tempo','tempo']]){
    document.querySelector('#'+id).value=note?.[property]??'';
  }
  const beam=document.querySelector('#sheet-beam');
  beam.disabled=!note||note.rest||!sheetFlagCount(sheetReadNoteValue(note).baseBeats);
  beam.value=note?.beamMode||'auto';
  for(const id of ['sheet-tie','sheet-slur','sheet-remove-links'])document.querySelector('#'+id).disabled=(!note||note.rest)&&!sheetLinkDraft;
  for(const mark of ['tie','slur'])document.querySelector('#sheet-'+mark).setAttribute('aria-pressed',String(sheetLinkDraft?.mark===mark));
  const linkHint=document.querySelector('#sheet-link-hint');
  linkHint.hidden=!sheetLinkDraft;
  linkHint.textContent=sheetLinkDraft?'Choose the ending note or select Clear links to cancel.':'';
  updateSheetSymbolTools();
  sheetUpdateMeasureCounter();
  sheetUpdatePlaybackStartButtons();
}
function sheetSelectOrLink(id,fragmentBeat=null){
  if(document.querySelector('#sheet-eraser').checked){
    selectedSheetNoteId=id;
    sheetDeleteSelected();
    return;
  }
  if(!sheetLinkDraft){selectSheetNote(id,'Selected',fragmentBeat);return}
  const notes=sheetResolveNotes();
  const source=notes.find(note=>note.id===sheetLinkDraft.id),target=notes.find(note=>note.id===id);
  const isTie=sheetLinkDraft.mark==='tie';
  if(!source||!target||target.rest||target.beat<=source.beat||(isTie&&!sheetCanTie(source,target))){
    document.querySelector('#sheet-link-hint').textContent=isTie?'Choose the next note at the same pitch. A tie cannot cross a gap.':'Choose a later note to end the slur.';
    return;
  }
  sheetPushUndo();
  const property=isTie?'tieTo':'slurTo';
  if(isTie)for(const note of sheetNotes)if(note.tieTo===id)delete note.tieTo;
  sheetNotes.find(note=>note.id===source.id)[property]=id;
  sheetLinkDraft=null;
  renderSheetStaff();
  selectSheetNote(source.id);
}
function sheetRemoveLinks(){
  if(sheetLinkDraft){sheetLinkDraft=null;updateSheetEditButtons();return}
  const note=sheetNotes.find(note=>note.id===selectedSheetNoteId);
  if(!note)return;
  sheetPushUndo();
  for(const item of sheetNotes){
    for(const property of ['tieTo','slurTo'])if(item===note||item[property]===note.id)delete item[property];
  }
  renderSheetStaff();
}
function sheetFirstOpenBeat(beat,durationBeats,voice){
  const existing=sheetNotes.filter(note=>(note.voice||1)===voice).sort((a,b)=>a.beat-b.beat);
  for(const note of existing){
    const end=note.beat+note.durationBeats;
    if(end<=beat+1e-7)continue;
    if(beat+durationBeats<=note.beat+1e-7)break;
    beat=end;
  }
  return beat;
}
function sheetEntryAt(snapped,{sequential=false,rest=document.querySelector('#sheet-place-rest').checked}={}){
  const {step}=snapped;
  const chordNote=!rest&&document.querySelector('#sheet-chord').checked&&sheetNotes.find(item=>item.id===selectedSheetNoteId&&!item.rest);
  const value=chordNote?sheetReadNoteValue(chordNote):sheetToolbarNoteValue();
  const voice=chordNote?(chordNote.voice||1):Number(document.querySelector('#sheet-voice').value)||1;
  let beat=chordNote?chordNote.beat:snapped.beat;
  if(sequential&&!chordNote){
    const selected=sheetNotes.find(note=>note.id===selectedSheetNoteId&&(note.voice||1)===voice);
    const start=selected?selected.beat+selected.durationBeats:(sheetFocusedMeasure??0)*sheetMeasureBeats();
    beat=sheetFirstOpenBeat(start,value.durationBeats,voice);
  }
  return {beat,step,...value,voice,accidental:rest?'none':document.querySelector('#sheet-accidental').value,rest};
}
function sheetEntryOctave(){return sheetEntryOctaveOverride??(sheetClef()==='bass'?3:4)}
function sheetUpdateEntryOctaveControls(){
  const octave=sheetEntryOctave();
  const output=document.querySelector('#sheet-entry-octave');
  const label='Octave '+octave;
  if(output.textContent!==label)output.textContent=label;
  document.querySelector('#sheet-octave-down').disabled=octave<=sheetMinEntryOctave;
  document.querySelector('#sheet-octave-up').disabled=octave>=sheetMaxEntryOctave;
  if(document.querySelector('#sheet-entry-piano').open)renderSheetEntryPiano();
}
function sheetAdjustEntryOctave(change){
  sheetEntryOctaveOverride=Math.max(sheetMinEntryOctave,Math.min(sheetMaxEntryOctave,sheetEntryOctave()+change));
  sheetUpdateEntryOctaveControls();
}
function sheetHandleEntryKey(event){
  if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.target?.closest?.('input,select,textarea,[contenteditable],[role="textbox"]'))return;
  const letter=event.key?.toUpperCase();
  const duration=/^[1-6]$/.test(event.key)?sheetDurationShortcuts[Number(event.key)-1]:null;
  const octaveChange=event.key==='ArrowUp'?1:event.key==='ArrowDown'?-1:0;
  if(duration===null&&!octaveChange&&!sheetLetterOrder.includes(letter))return;
  event.preventDefault();
  if(event.repeat)return;
  if(duration!==null){
    document.querySelector('#sheet-duration').value=String(duration);
    updateSheetSymbolTools();
    sheetRefreshHover();
    return;
  }
  if(octaveChange){sheetAdjustEntryOctave(octaveChange);return}
  if(sheetDragState||sheetLinkDraft||document.querySelector('#sheet-eraser').checked)return;
  const step=sheetStaffStepForPitch(letter,sheetEntryOctave());
  sheetCommitPlacement(sheetEntryAt({step},{sequential:true}));
}
function sheetPianoPitch(octave,semitone,keySignature){
  const flats={1:'D',3:'E',6:'G',8:'A',10:'B'};
  const useFlat=sheetKeySignatureCounts[keySignature]<0&&Object.hasOwn(flats,semitone);
  const [letter,accidental]=useFlat?[flats[semitone],'flat']:sheetMidiSpelling[semitone];
  const sign=accidental==='flat'?'♭':accidental==='sharp'?'♯':'';
  return {letter,octave,accidental,midi:12*(octave+1)+semitone,label:letter+sign+octave};
}
function sheetSilenceEntryPiano(){
  sheetPianoPreviewRequest++;
  if(!sheetPianoPreviewVoice)return;
  stopVoice(sheetPianoPreviewVoice,false,.025);
  sheetPianoPreviewVoice=null;
}
async function sheetPreviewEntryPiano(midi){
  sheetSilenceEntryPiano();
  const request=sheetPianoPreviewRequest;
  if(!await ensureAudioReady()||request!==sheetPianoPreviewRequest||sheetPlaybackSession)return;
  if(!document.querySelector('#sheet-entry-piano').open||document.querySelector('#composer-page').classList.contains('hidden'))return;
  void loadInstrument('piano').catch(()=>{}); // A first tap can still play the built-in tone while samples load.
  const voice=playInstrumentNote('piano',midi,.2,'Sheet piano',false,{holdSeconds:.25});
  if(!voice)return;
  sheetPianoPreviewVoice=voice;
  setTimeout(()=>{if(sheetPianoPreviewVoice===voice)sheetSilenceEntryPiano()},250);
}
function sheetEnterPianoPitch(pitch){
  if(sheetDragState||sheetLinkDraft||document.querySelector('#sheet-eraser').checked){
    document.querySelector('#sheet-status').textContent='Finish editing the current mark before adding a piano note.';
    return;
  }
  const step=sheetStaffStepForPitch(pitch.letter,pitch.octave);
  const placement=sheetEntryAt({step},{sequential:true,rest:false});
  // Use an accidental only if the score would otherwise sound a different pitch.
  placement.accidental='none';
  const id=Symbol('piano entry');
  const resolved=sheetResolveNotes([...sheetNotes,{...placement,id}]).find(note=>note.id===id);
  if(resolved?.midi!==pitch.midi)placement.accidental=pitch.accidental==='none'?'natural':pitch.accidental;
  if(sheetCommitPlacement(placement))void sheetPreviewEntryPiano(pitch.midi);
}
function renderSheetEntryPiano(){
  const keyboard=document.querySelector('#sheet-piano-keys');
  const octave=sheetEntryOctave(),keySignature=document.querySelector('#sheet-key-signature').value;
  const key=octave+':'+keySignature;
  if(keyboard.getAttribute('data-sheet-piano-layout')===key)return;
  keyboard.setAttribute('data-sheet-piano-layout',key);
  keyboard.replaceChildren();
  const blackSlots={1:1,3:2,6:4,8:5,10:6};
  for(let semitone=0;semitone<12;semitone++){
    const pitch=sheetPianoPitch(octave,semitone,keySignature);
    const button=document.createElement('button');
    button.type='button';
    const black=blackSlots[semitone];
    button.className='sheet-piano-key'+(black?' sheet-piano-black':'');
    if(black)button.setAttribute('style','--sheet-key-position:'+(100*black/7)+'%');
    button.setAttribute('data-midi',String(pitch.midi));
    button.setAttribute('aria-label','Enter and play '+pitch.label);
    button.textContent=pitch.label;
    button.addEventListener('click',()=>sheetEnterPianoPitch(pitch));
    keyboard.append(button);
  }
}
function sheetPlacementConflict(note,notes=sheetNotes){
  return !sheetCanMoveTo(note,note.beat,note.step,notes);
}
function sheetPlaceAt(event){
  if(sheetDragState)return;
  if(sheetReleaseClick&&event.detail!==0&&(event.pointerId==null||sheetReleaseClick.pointerId===event.pointerId)){
    sheetReleaseClick=null;
    return;
  }
  const target=sheetNoteHitTarget(event.target);
  if(target){
    const fragment=target.getAttribute('data-sheet-fragment-beat');
    sheetSelectOrLink(target.getAttribute('data-sheet-note-id'),fragment==null?null:Number(fragment));
    return;
  }
  if(sheetLinkDraft||document.querySelector('#sheet-eraser').checked)return;
  const snapped=sheetSnapPoint(event);if(!snapped)return;
  sheetCommitPlacement(sheetEntryAt(snapped));
}
function sheetCommitPlacement(placement){
  const {rest}=placement;
  if(sheetPlacementConflict(placement)){
    document.querySelector('#sheet-status').textContent='That note overlaps another in this voice. Choose a free beat or another voice.';
    return null;
  }
  sheetPushUndo();const note={id:'sheet-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),...placement};sheetNotes.push(note);selectedSheetNoteId=note.id;sheetPreviewClientPoint=null;
  sheetFocusNoteBeat(note.beat);
  const placed=sheetResolveNotes().find(item=>item.id===note.id),placedLabel=rest?'rest':sheetInstrument()==='drums'?sheetDrumLabel(sheetDrumPartForMidi(placed.midi)):placed.label;document.querySelector('#sheet-current-note').textContent='Added '+placedLabel+' · '+sheetNoteValueLabel(note);updateSheetEditButtons();renderSheetStaff();
  return placed;
}
function sheetApplyHistory(from,to,message){
  if(!from.length)return;
  sheetImportRequest++;
  if(sheetPlaybackSession)stopSheetPlayback();
  sheetLinkDraft=null;
  to.push(sheetSnapshot());
  const snapshot=from.pop();
  sheetNotes=snapshot.notes;
  document.querySelector('#sheet-clef').value=snapshot.clef;
  selectedSheetNoteId=null;
  sheetFocusedBeat=null;
  updateSheetEditButtons();
  renderSheetStaff();
  document.querySelector('#sheet-status').textContent=message;
}
function sheetUndo(){sheetApplyHistory(sheetUndoStack,sheetRedoStack,'Undo complete.')}
function sheetRedo(){
  sheetApplyHistory(sheetRedoStack,sheetUndoStack,'Redo complete.');
}
function sheetChangeClef(){
  const previous=sheetRenderedClef,next=sheetClef();
  if(previous!==next){
    sheetPushUndo(previous);
    for(const note of sheetNotes){
      if(note.rest)continue;
      const {letter,octave}=sheetPitchAtStep(note.step,previous);
      note.step=sheetStaffStepForPitch(letter,octave,next);
    }
  }
  renderSheetStaff();
}
function sheetUpdateSelectedTool(){
  const note=sheetNotes.find(item=>item.id===selectedSheetNoteId);if(!note)return;
  const voice=Number(document.querySelector('#sheet-voice').value),value=sheetToolbarNoteValue();
  const chord=sheetNotes.filter(item=>item===note||(!item.rest&&!note.rest&&(item.voice||1)===voice&&(note.voice||1)===voice
    &&sheetSameBeat(item.beat,note.beat)&&sheetSameBeat(item.durationBeats,note.durationBeats)));
  const updated=chord.map(item=>({...item,...value,voice,triplet:!!value.triplet,
    accidental:item===note&&!note.rest?document.querySelector('#sheet-accidental').value:item.accidental}));
  const others=sheetNotes.filter(item=>!chord.includes(item));
  if(updated.some(item=>sheetPlacementConflict(item,others))){
    document.querySelector('#sheet-status').textContent='That length or voice would overlap another note. Choose a shorter length or another voice.';
    return;
  }
  sheetPushUndo();
  chord.forEach((item,index)=>Object.assign(item,updated[index]));
  renderSheetStaff();selectSheetNote(note.id,'Updated');document.querySelector('#sheet-status').textContent='Selected note updated.';
}
function sheetApplyExpression(){
  const note=sheetNotes.find(item=>item.id===selectedSheetNoteId);
  if(!note)return;
  const tempo=document.querySelector('#sheet-note-tempo'),bpm=Number(tempo.value);
  if(tempo.value&&(bpm<20||bpm>300||!Number.isFinite(bpm))){tempo.reportValidity();return}
  sheetPushUndo();
  for(const [id,property] of [['sheet-articulation','articulation'],['sheet-dynamic','dynamic'],['sheet-hairpin','hairpin']]){
    const value=document.querySelector('#'+id).value;
    if(value)note[property]=value;
    else delete note[property];
  }
  if(tempo.value)note.tempo=bpm;
  else delete note.tempo;
  renderSheetStaff();
}
function sheetApplyMeasure(){
  const selected=sheetNotes.find(note=>note.id===selectedSheetNoteId);
  if(!selected)return;
  const measureBeats=sheetMeasureBeats(),measure=Math.floor((selected.beat+1e-7)/measureBeats);
  const items=sheetNotes.filter(note=>Math.floor((note.beat+1e-7)/measureBeats)===measure);
  sheetPushUndo();
  for(const note of items)for(const key of ['repeatStart','repeatEnd','ending'])delete note[key];
  if(document.querySelector('#sheet-repeat-start').checked)selected.repeatStart=true;
  if(document.querySelector('#sheet-repeat-end').checked)selected.repeatEnd=true;
  const ending=Number(document.querySelector('#sheet-ending').value);
  if(ending)selected.ending=ending;
  renderSheetStaff();
  document.querySelector('#sheet-status').textContent='Updated measure '+(measure+1)+'.';
}
function sheetBeatMeasure(beat){return Math.floor((beat+1e-7)/sheetMeasureBeats())}
function sheetTransferMeasureMarks(note){
  const measure=sheetBeatMeasure(note.beat);
  const replacement=sheetNotes.find(item=>item.id!==note.id&&sheetBeatMeasure(item.beat)===measure);
  if(!replacement)return;
  for(const property of ['repeatStart','repeatEnd','ending']){
    if(note[property]!=null&&replacement[property]==null)replacement[property]=note[property];
    delete note[property];
  }
}
function sheetDeleteSelected(){
  const selected=sheetNotes.find(note=>note.id===selectedSheetNoteId);
  if(!selected)return;
  sheetPushUndo();
  sheetTransferMeasureMarks(selected);
  sheetNotes=sheetNotes.filter(note=>note.id!==selected.id);
  for(const note of sheetNotes)for(const property of ['tieTo','slurTo'])if(note[property]===selectedSheetNoteId)delete note[property];
  selectedSheetNoteId=null;sheetFocusedBeat=null;sheetLinkDraft=null;updateSheetEditButtons();renderSheetStaff();document.querySelector('#sheet-current-note').textContent='Note deleted.';
}
function sheetCopySelected(){
  const note=sheetNotes.find(item=>item.id===selectedSheetNoteId);if(!note)return;
  const {tieTo,slurTo,repeatStart,repeatEnd,ending,...copy}=note;
  const resolved=note.rest?null:sheetResolveNotes().find(item=>item.id===note.id);
  const pitch=resolved?{letter:resolved.letter,octave:resolved.octave,midi:resolved.midi}:null;
  copiedSheetNote={note:sheetClone(copy),pitch};
  updateSheetEditButtons();document.querySelector('#sheet-status').textContent='Note copied. Select Paste to add another.';
}
function sheetPaste(){
  if(!copiedSheetNote)return;
  const selected=sheetNotes.find(item=>item.id===selectedSheetNoteId);
  const nextBeat=selected?selected.beat+selected.durationBeats:sheetNotes.reduce((max,note)=>Math.max(max,note.beat+note.durationBeats),0);
  const {note:copied,pitch}=copiedSheetNote;
  const beat=sheetFirstOpenBeat(nextBeat,copied.durationBeats,copied.voice||1);
  const note={...sheetClone(copied),id:'sheet-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),beat};
  if(pitch){
    note.step=sheetStaffStepForPitch(pitch.letter,pitch.octave);
    const pasted=sheetResolveNotes([...sheetNotes,note]).find(item=>item.id===note.id);
    if(pasted.midi!==pitch.midi){
      const difference=pitch.midi-sheetPitchAtStep(note.step).naturalMidi;
      note.accidental=difference>0?'sharp':difference<0?'flat':'natural';
    }
  }
  sheetPushUndo();
  sheetNotes.push(note);
  renderSheetStaff();
  selectSheetNote(note.id,'Pasted');
  document.querySelector('#sheet-status').textContent='Note pasted.';
}
function isReadableSheetProject(project){
  return !!(project&&typeof project.id==='string'&&Array.isArray(project.notes)&&Object.hasOwn(info,project.instrument));
}
function sheetSavedMeter(value){
  return typeof value==='string'&&/^(?:[1-9]|1[0-2])\/(?:2|4|8|16)$/.test(value)?value:'4/4';
}
function readSheetProjectStore(){
  const saved=JSON.parse(localStorage.getItem(sheetProjectsStorageKey)??'[]');
  if(!Array.isArray(saved))throw new Error('Saved sheet data is not a list.');
  return saved;
}
function loadSheetProjects(){
  try{return readSheetProjectStore().filter(isReadableSheetProject)}catch{return []}
}
function saveSheetProjects(projects){
  try{
    const stored=readSheetProjectStore();
    const next=[...projects,...stored.filter(project=>!isReadableSheetProject(project))];
    if(next.length>50&&next.length>stored.length)return false;
    localStorage.setItem(sheetProjectsStorageKey,JSON.stringify(next));
    return true;
  }catch(error){console.warn('Sheet projects could not be saved in this browser',error);return false}
}
function sheetProjectFromForm(){
  const saved=loadSheetProjects().find(project=>project.id===sheetProjectId);
  return {...saved,id:sheetProjectId||'sheet-project-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),title:document.querySelector('#sheet-title').value.trim().slice(0,48)||'Untitled song',composer:document.querySelector('#sheet-composer-name').value.trim().slice(0,36),instrument:sheetInstrument(),bpm:Number(document.querySelector('#sheet-tempo').value)||100,clef:sheetClef(),keySignature:document.querySelector('#sheet-key-signature').value,timeSignature:sheetTimeSignature(),notes:sheetClone(sheetNotes),updatedAt:Date.now(),version:saved?.version??1};
}
function saveSheetProject(){
  sheetImportRequest++;
  try{readSheetProjectStore()}catch{
    document.querySelector('#sheet-status').textContent='Could not save because the existing sheet data could not be read. Your saved data was kept.';
    return false;
  }
  const project=sheetProjectFromForm(),projects=loadSheetProjects(),index=projects.findIndex(item=>item.id===project.id);if(index>=0)projects[index]=project;else projects.unshift(project);
  if(!saveSheetProjects(projects)){document.querySelector('#sheet-status').textContent='Could not save · browser storage is full or unavailable.';return false}
  sheetProjectId=project.id;renderSheetProjectList();document.querySelector('#sheet-status').textContent='Saved “'+project.title+'” on this device.';return true;
}
function applySheetProject(project){
  sheetImportRequest++;
  stopSheetPlayback();sheetProjectId=project.id;sheetNotes=sheetClone(project.notes);selectedSheetNoteId=null;sheetUndoStack=[];sheetRedoStack=[];
  sheetLinkDraft=null;
  sheetDragState=null;
  sheetReleaseClick=null;
  sheetFocusedMeasure=null;sheetFocusedBeat=null;
  sheetEntryOctaveOverride=null;
  document.querySelector('#sheet-title').value=project.title||'Untitled song';document.querySelector('#sheet-composer-name').value=project.composer||'';document.querySelector('#sheet-instrument').value=info[project.instrument]?project.instrument:'piano';document.querySelector('#sheet-tempo').value=String(Math.max(20,Math.min(300,Number(project.bpm)||100)));document.querySelector('#sheet-tempo-value').textContent=document.querySelector('#sheet-tempo').value+' BPM';document.querySelector('#sheet-clef').value=project.clef==='bass'?'bass':'treble';document.querySelector('#sheet-key-signature').value=sheetKeySignatureCounts[project.keySignature]!==undefined?project.keySignature:'C';document.querySelector('#sheet-place-rest').checked=false;document.querySelector('#sheet-accidental').disabled=false;
  const meter=document.querySelector('#sheet-time-signature');
  const signature=sheetSavedMeter(project.timeSignature);
  if(!Array.from(meter.options).some(option=>option.value===signature))meter.add(new Option(signature,signature));
  meter.value=signature;
  document.querySelector('#sheet-duration').value='1';document.querySelector('#sheet-dots').value='0';document.querySelector('#sheet-triplet').checked=false;
  document.querySelector('#sheet-voice').value='1';document.querySelector('#sheet-chord').checked=false;document.querySelector('#sheet-eraser').checked=false;
  document.querySelector('#sheet-staff').classList.remove('erasing');
  sheetPreviewClientPoint=null;
  renderSheetStaff({resetPitchRange:true});updateSheetEditButtons();document.querySelector('#sheet-status').textContent='Opened “'+project.title+'”.';
}
function sheetExportMusicXML(){
  const status=document.querySelector('#sheet-status');
  try{
    const project=sheetProjectFromForm();
    const xml=SheetMusicXML.exportProject(project);
    const url=URL.createObjectURL(new Blob([xml],{type:'application/vnd.recordare.musicxml+xml'}));
    const link=document.createElement('a');
    link.href=url;link.download=(project.title.replace(/[^\p{L}\p{N}._ -]/gu,'-')||'untitled')+'.musicxml';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status.textContent='MusicXML exported.';
  }catch(error){status.textContent=error.message}
}
let sheetImportRequest=0;
async function sheetImportMusicXML(file){
  if(!file)return;
  const request=++sheetImportRequest,status=document.querySelector('#sheet-status');
  try{
    if(file.size>2_000_000)throw new Error('Choose a MusicXML file smaller than 2 MB.');
    const text=await file.text();
    if(request!==sheetImportRequest)return;
    const parsed=SheetMusicXML.importProject(text);
    const project={...parsed,id:null};
    applySheetProject(project);
    status.textContent='Imported “'+project.title+'”. Choose Save sheet to save it as a new composition.';
  }catch(error){
    if(request===sheetImportRequest)status.textContent='Could not import MusicXML. '+(error?.message||'The selected file could not be read.');
  }
}
function sheetBuildPrintPages(){
  const base=sheetStaffGeometry();
  const {engraved,marks,implicitRests}=sheetScoreForEngraving();
  const measuresPerSystem=Math.max(1,Math.min(4,Math.floor((940-base.left-24)/base.measureWidth)));
  const scoreMeasures=Math.max(1,...sheetNotes.map(note=>Math.ceil((note.beat+note.durationBeats-1e-7)/base.measureBeats)));
  const systemLimit=Math.ceil(scoreMeasures/measuresPerSystem);
  const horizontal=sheetMeasureEngraving(engraved,base.measureBeats,base.left,measuresPerSystem,base.measureWidth,scoreMeasures);
  const layout={...base,measuresPerSystem,measureCount:scoreMeasures,...horizontal};
  const pages=document.createElement('section');
  pages.id='sheet-print-preview';
  for(let row=0;row<systemLimit;row++){
    const printed=sheetSvgElement('svg',{viewBox:`0 0 ${layout.width} ${layout.height}`,class:'sheet-printed-system'});
    printed.append(sheetSvgElement('rect',{width:layout.width,height:layout.height,class:'sheet-page-background'}));
    if(row===0)sheetAppendHeading(printed,layout.width);
    sheetRenderSystem(printed,layout,engraved,row,marks,false,implicitRests);
    pages.append(printed);
  }
  return pages;
}
function sheetPrint(){
  const status=document.querySelector('#sheet-status');
  if(typeof window==='undefined'||typeof window.print!=='function'){
    status.textContent='Printing is unavailable in this browser.';
    return;
  }
  let pages;
  try{
    document.querySelector('#sheet-print-preview')?.remove();
    pages=sheetBuildPrintPages();
    document.body.append(pages);
    window.addEventListener('afterprint',()=>pages.remove(),{once:true});
    window.print();
  }catch{
    pages?.remove();
    status.textContent='Could not open print preview.';
  }
}
function renderSheetProjectList(){
  const list=document.querySelector('#sheet-project-list');if(!list)return;list.replaceChildren();const projects=loadSheetProjects();
  if(!projects.length){const empty=document.createElement('p');empty.className='composer-empty';empty.textContent='No saved sheets yet. Add notes and choose Save sheet.';list.append(empty);return}
  projects.forEach(project=>{
    const card=document.createElement('article');card.className='composition-card';const details=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small'),actions=document.createElement('div');
    title.textContent=project.title;meta.textContent=(project.composer?project.composer+' · ':'')+info[project.instrument].name+' · '+project.bpm+' BPM · '+project.notes.length+' notes · '+project.timeSignature;details.append(title,meta);actions.className='composition-actions';
    const open=document.createElement('button');open.type='button';open.textContent='Open';open.addEventListener('click',()=>applySheetProject(project));
    const duplicate=document.createElement('button');duplicate.type='button';duplicate.textContent='Duplicate';duplicate.addEventListener('click',()=>{const copy=sheetClone(project);copy.id='sheet-project-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);copy.title=(copy.title+' copy').slice(0,48);copy.updatedAt=Date.now();if(saveSheetProjects([copy,...loadSheetProjects()])){renderSheetProjectList();document.querySelector('#sheet-status').textContent='Created a copy of “'+project.title+'”.'}else document.querySelector('#sheet-status').textContent='Could not duplicate · browser storage is unavailable.'});
    const remove=document.createElement('button');remove.type='button';remove.className='composition-delete';remove.textContent='Delete';remove.addEventListener('click',()=>{if(!window.confirm('Delete “'+project.title+'”? This removes the saved sheet from this device.'))return;const remaining=loadSheetProjects().filter(item=>item.id!==project.id);if(saveSheetProjects(remaining)){if(sheetProjectId===project.id)sheetProjectId=null;renderSheetProjectList();document.querySelector('#sheet-status').textContent='Deleted “'+project.title+'”.'}else document.querySelector('#sheet-status').textContent='Could not delete the saved sheet.'});
    actions.append(open,duplicate,remove);card.append(details,actions);list.append(card);
  });
}
const sheetDrumMidiParts={35:'bass',36:'bass',38:'snare',40:'snareSnap',42:'hat',44:'hat',46:'hatOpen',45:'tomLow',47:'tomMid',50:'tomHigh',49:'crash',51:'ride'};
function sheetDrumPartForMidi(midi){
  const choices=Object.keys(sheetDrumMidiParts).map(Number);let nearest=choices[0];for(const choice of choices)if(Math.abs(choice-midi)<Math.abs(nearest-midi))nearest=choice;return sheetDrumMidiParts[nearest];
}
function sheetDrumLabel(part){return ({bass:'Bass drum',snare:'Snare',snareSnap:'Snare snap',hat:'Closed hi-hat',hatOpen:'Open hi-hat',tomLow:'Low tom',tomMid:'Mid tom',tomHigh:'High tom',crash:'Crash cymbal',ride:'Ride cymbal'})[part]||part}
const sheetDrumMidiByPart={bass:36,snare:38,snareSnap:40,hat:42,hatOpen:46,tomLow:45,tomMid:47,tomHigh:50,crash:49,ride:51};
const sheetMidiSpelling=[['C','none'],['C','sharp'],['D','none'],['D','sharp'],['E','none'],['F','none'],['F','sharp'],['G','none'],['G','sharp'],['A','none'],['A','sharp'],['B','none']];
const sheetImportDurations=[.25,.5,1,2,4];
function sheetDurationForRecordedEvent(event,bpm){
  const hasBeats=event.durationBeats!==undefined&&Number.isFinite(Number(event.durationBeats)),beatMs=60000/(Number(bpm)||100),raw=hasBeats?Number(event.durationBeats):(Number(event.duration)>0?Number(event.duration)/beatMs:.7),clamped=Math.max(.25,Math.min(4,Number.isFinite(raw)?raw:.7));
  return sheetImportDurations.reduce((best,value)=>Math.abs(value-clamped)<Math.abs(best-clamped)?value:best,sheetImportDurations[0]);
}
function sheetNoteFromMidi(midi,beat,durationBeats,clef){
  const rounded=Math.max(12,Math.min(119,Math.round(Number(midi)))),pitchClass=((rounded%12)+12)%12,[letter,accidental]=sheetMidiSpelling[pitchClass],octave=Math.floor(rounded/12)-1;
  return {id:'sheet-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),beat:Math.max(0,Math.round(Number(beat)*4)/4),step:sheetStaffStepForPitch(letter,octave,clef),durationBeats,accidental,rest:false};
}
function sheetProjectFromRecording(song){
  const clef=song.instrument==='drums'?'bass':'treble',notes=[];
  song.events.forEach(event=>{
    const beat=Number.isFinite(Number(event.beat))?Number(event.beat):Math.max(0,(Number(event.at)||0)*Number(song.bpm||100)/60000),duration=event.kind==='drum'?.5:sheetDurationForRecordedEvent(event,song.bpm);
    if(event.kind==='drum'){
      const midi=sheetDrumMidiByPart[event.part];if(midi)notes.push(sheetNoteFromMidi(midi,beat,duration,clef));
    }else if(event.kind==='note'&&Number.isFinite(Number(event.midi))){const writtenMidi=Number(event.midi)+(song.instrument==='clarinet'?2:0);notes.push(sheetNoteFromMidi(writtenMidi,beat,duration,clef))}
  });
  return {id:'sheet-from-recording-'+song.id,title:song.title.slice(0,48),composer:'',instrument:song.instrument,bpm:Number(song.bpm)||100,clef,keySignature:'C',timeSignature:'4/4',notes,sourceRecordingId:song.id,updatedAt:Date.now(),version:1};
}
function openRecordingAsSheet(song){
  const projects=loadSheetProjects(),linked=projects.find(project=>project.id==='sheet-from-recording-'+song.id);let project=linked;
  if(!project){project=sheetProjectFromRecording(song);if(!project.notes.length){document.querySelector('#composer-status').textContent='This recording has no readable note events to place on a staff.';return}if(!saveSheetProjects([project,...projects])){document.querySelector('#composer-status').textContent='Could not create a sheet · browser storage is unavailable.';return}}
  applySheetProject(project);openComposerPage(linked?`Opened the sheet linked to “${song.title}”. The saved recording is unchanged.`:`Created an editable sheet from “${song.title}”. The saved recording is unchanged.`);
}
function sheetSelectedPlaybackBeat(mode){
  if(mode==='note'){
    const selected=sheetNotes.find(note=>note.id===selectedSheetNoteId);
    if(!selected)return null;
    return sheetFocusedBeat??selected.beat;
  }
  if(sheetFocusedMeasure===null)return null;
  const beat=sheetFocusedMeasure*sheetMeasureBeats();
  return sheetNotes.some(note=>note.beat+note.durationBeats>beat+1e-7)?beat:null;
}
function sheetUpdatePlaybackStartButtons(){
  for(const mode of ['note','measure']){
    const button=document.querySelector('#sheet-play-from-'+mode);
    button.disabled=!!sheetPlaybackSession?.preparing||sheetSelectedPlaybackBeat(mode)===null;
  }
}
function sheetPlayFromSelection(mode){
  const writtenBeat=sheetSelectedPlaybackBeat(mode);
  if(writtenBeat!==null)startSheetPlayback({writtenBeat});
}
function updateSheetTransport(){
  const active=!!sheetPlaybackSession,playing=active&&!sheetPlaybackSession.paused,preparing=active&&sheetPlaybackSession.preparing;
  const play=document.querySelector('#sheet-play');
  play.disabled=playing||preparing;
  play.textContent=active&&sheetPlaybackSession.paused?'▶ Resume sheet':'▶ Play sheet';
  document.querySelector('#sheet-pause').disabled=!playing||preparing;document.querySelector('#sheet-stop').disabled=!active;
  sheetUpdatePlaybackStartButtons();
}
function stopSheetPlayback(message='Stopped'){
  sheetSilenceEntryPiano();
  const session=sheetPlaybackSession;if(session){session.timers.forEach(timer=>clearTimeout(timer));session.timers.clear();session.voices.forEach(voice=>stopVoice(voice,true,.025));session.voices.clear();if(session.frame)cancelAnimationFrame(session.frame)}
  sheetPlaybackSession=null;updateSheetTransport();const output=document.querySelector('#sheet-current-note');if(output)output.textContent=message;
  document.querySelectorAll('#sheet-staff .sheet-note.playing').forEach(note=>note.classList.remove('playing'));
  document.querySelector('#sheet-playhead')?.setAttribute('visibility','hidden');
}
function sheetIsNoteHighlighted(session,id,start,end,split){
  if(!session?.highlighted?.has(id))return false;
  return !split||(session.writtenBeat>=start-1e-5&&session.writtenBeat<end-1e-5);
}
function sheetUpdateFragmentHighlights(session){
  for(const group of document.querySelectorAll('#sheet-staff .sheet-note[data-sheet-split="true"]')){
    if(group.getAttribute('data-sheet-split')!=='true')continue;
    const start=Number(group.getAttribute('data-sheet-fragment-beat'));
    const end=Number(group.getAttribute('data-sheet-fragment-end'));
    group.classList.toggle('playing',sheetIsNoteHighlighted(session,group.dataset.sheetNoteId,start,end,true));
  }
}
function sheetScoreScrollBehavior(){
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'auto':'smooth';
}

function sheetBringScoreIntoView(viewport){
  const frame=sheetVisibleViewport(viewport),windowHeight=globalThis.innerHeight;
  if(!frame||!windowHeight)return;
  const heightVisible=Math.min(frame.top+frame.height,windowHeight)-Math.max(frame.top,0);
  if(heightVisible<Math.min(frame.height,windowHeight/2,160)){
    viewport.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:sheetScoreScrollBehavior()});
  }
}

function sheetMarkManualScroll(){
  const session=sheetPlaybackSession;
  if(session&&!session.paused)session.followPausedUntil=performance.now()+1800;
}

function sheetRevealAxis(start,end,viewStart,viewSize,focus){
  const padding=Math.min(18,viewSize/10);
  const before=viewStart+padding,after=viewStart+viewSize-padding;
  if(end-start>after-before){
    return focus<before||focus>after?focus-(viewStart+viewSize*.3):0;
  }
  if(start<before)return start-before;
  return end>after?end-after:0;
}

function sheetFollowMeasure(session,svg,layout,writtenBeat,x,row){
  const viewport=svg.parentElement,now=performance.now();
  if(!viewport||now<(session.followPausedUntil||0))return;
  const measure=sheetMeasureIndex(writtenBeat,layout.measureBeats);
  const previous=session.measureFollow;
  const changed=!previous||previous.measure!==measure||previous.layout!==layout;
  if(!changed&&(!previous.wide||now<previous.nextCheck))return;
  const frame=sheetVisibleViewport(viewport),matrix=svg.getScreenCTM();
  if(!frame||!matrix)return;
  const box=sheetMeasureBox(measure,layout);
  const systemOffset=row*layout.height;
  const leading=sheetPointOnScreen(svg,matrix,box.x,systemOffset+layout.top-29);
  const trailing=sheetPointOnScreen(svg,matrix,box.x+box.width,systemOffset+layout.bottom+19);
  const cursor=sheetPointOnScreen(svg,matrix,x,systemOffset+(layout.top+layout.bottom)/2);
  if(!leading||!trailing||!cursor)return;
  const state={measure,layout,wide:trailing.x-leading.x>frame.width-Math.min(36,frame.width/5),nextCheck:now+55,
    programmaticUntil:previous?.programmaticUntil||0};
  session.measureFollow=state;
  if(!changed&&now<state.programmaticUntil)return;
  const dx=sheetRevealAxis(leading.x,trailing.x,frame.left,frame.width,cursor.x);
  const dy=sheetRevealAxis(leading.y,trailing.y,frame.top,frame.height,cursor.y);
  const behavior=sheetScoreScrollBehavior();
  const pendingUntil=state.programmaticUntil;
  state.programmaticUntil=now+(behavior==='smooth'?430:80);
  if(!sheetScrollScore(viewport,dx,dy,behavior))state.programmaticUntil=pendingUntil;
}

function setupSheetPlaybackFollow(viewport){
  for(const event of ['wheel','touchstart','touchmove','pointerdown'])viewport.addEventListener(event,sheetMarkManualScroll,{passive:true});
  viewport.addEventListener('keydown',event=>{
    if(!event.defaultPrevented&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))sheetMarkManualScroll();
  });
  viewport.addEventListener('scroll',()=>{
    const programmaticUntil=sheetPlaybackSession?.measureFollow?.programmaticUntil||0;
    if(performance.now()>programmaticUntil)sheetMarkManualScroll();
  },{passive:true});
}

function sheetAnimatePlayhead(session,measureOrder,measureBeats,time,endBeat){
  const svg=document.querySelector('#sheet-staff');
  sheetBringScoreIntoView(svg?.parentElement);
  const draw=()=>{
    if(sheetPlaybackSession!==session||session.paused)return;
    const elapsed=session.elapsedMs+performance.now()-session.startedAt;
    let low=0,high=endBeat;
    for(let index=0;index<20;index++){
      const middle=(low+high)/2;
      if(time(middle)<=elapsed)low=middle;else high=middle;
    }
    // Keep the cursor inside the written passage during the short end hold.
    const displayBeat=Math.min(low,Math.max(0,endBeat-1e-5));
    const measure=sheetMeasureIndex(displayBeat,measureBeats);
    const lastIndex=measureOrder.length-1;
    const sourceMeasure=measureOrder[measure]??(measureOrder[lastIndex]??0)+measure-Math.max(0,lastIndex);
    const writtenBeat=Math.max(0,displayBeat+(sourceMeasure-measure)*measureBeats);
    session.writtenBeat=writtenBeat;
    if(session.hasSplitNotes)sheetUpdateFragmentHighlights(session);
    const cursor=document.querySelector('#sheet-playhead'),currentLayout=sheetDisplayLayout();
    if(cursor){
      const x=sheetBeatToX(writtenBeat,currentLayout);
      const row=sheetBeatSystem(writtenBeat,currentLayout),offset=row*currentLayout.height;
      for(const [attr,value] of Object.entries({x1:x,x2:x,y1:offset+currentLayout.top-9,y2:offset+currentLayout.bottom+9,visibility:'visible'}))cursor.setAttribute(attr,value);
      sheetFollowMeasure(session,svg,currentLayout,writtenBeat,x,row);
    }
    session.frame=requestAnimationFrame(draw);
  };
  session.frame=requestAnimationFrame(draw);
}
function sheetRefreshPlaybackReadout(session){
  const active=[...session.activeLabels.values()];
  const pitches=[...new Set(active.filter(item=>!item.rest).map(item=>item.label))];
  document.querySelector('#sheet-current-note').textContent=pitches.length
    ?'Playing '+pitches.join(' + '):active.length?'Rest':'Playing sheet';
}
function sheetScheduleVoiceEnd(voice,holdSeconds,fade){
  const gain=voice.gain?.gain;
  if(!gain||!audio)return false;
  const end=audio.currentTime+holdSeconds;
  try{
    gain.cancelScheduledValues(end);
    gain.setTargetAtTime(0,end,Math.max(.001,fade/5));
    for(const source of voice.sources||[voice.source])source.stop(end+fade);
    return true;
  }catch{return false}
}
function scheduleSheetPlayback(session,writtenBeat=null){
  if(!session||session.paused)return;
  const score=sheetResolveNotes(),measureBeats=sheetMeasureBeats();
  const expanded=SheetExpression.expandRepeatMeasures(score,measureBeats,{completeFinalMeasure:true});
  const {notes:resolved,endBeat,measureOrder}=expanded;
  const time=sheetBuildClock(resolved,Number(document.querySelector('#sheet-tempo').value)||100);
  if(writtenBeat!==null){
    const startBeat=SheetExpression.playbackBeatForWrittenBeat(expanded,writtenBeat,measureBeats);
    if(startBeat===null){stopSheetPlayback('There is no music at that position.');return}
    session.elapsedMs=time(startBeat);
  }
  const gains=sheetBuildGains(resolved,measureBeats);
  const instrument=sheetInstrument();
  session.highlighted=new Set();
  session.activeLabels=new Map();
  session.hasSplitNotes=score.some(note=>note.beat+note.durationBeats>(sheetMeasureIndex(note.beat,measureBeats)+1)*measureBeats+1e-7);
  const elapsed=()=>session.elapsedMs+performance.now()-session.startedAt;
  const schedule=(time,callback)=>{
    const delay=Math.max(0,time-elapsed());
    const timer=setTimeout(()=>{
      session.timers.delete(timer);
      if(sheetPlaybackSession===session&&!session.paused)callback();
    },delay);
    session.timers.add(timer);
  };
  const findGroups=id=>[...document.querySelectorAll('#sheet-staff .sheet-note')].filter(item=>item.dataset.sheetNoteId===id);
  const chains=sheetPlaybackChains(resolved);
  const segments=SheetExpression.playbackSegments(chains,time,monophonicInstruments.has(instrument));
  sheetRefreshPlaybackReadout(session);
  for(const {chain,first,start,end,gate,gainFactor} of segments){
    if(gate<=session.elapsedMs)continue;
    const shouldAttack=!first.rest&&(instrument!=='drums'||start>=session.elapsedMs);
    let voice=null,releaseScheduled=false;
    const fade=Math.min(.03,(end-start)/3000);
    if(shouldAttack){
      schedule(start,()=>{
        const holdSeconds=(gate-elapsed())/1000;
        if(holdSeconds<=0)return;
        voice=instrument==='drums'?playDrum(sheetDrumPartForMidi(first.midi),false,gains.get(first.id)*gainFactor)
          :playInstrumentNote(instrument,first.midi-(instrument==='clarinet'?2:0),.24*gains.get(first.id)*gainFactor,'Sheet · '+first.label,false,{holdSeconds});
        if(voice){
          session.voices.add(voice);
          voice.source?.addEventListener('ended',()=>session.voices.delete(voice),{once:true});
          if(instrument!=='drums')releaseScheduled=sheetScheduleVoiceEnd(voice,holdSeconds,fade);
        }
      });
      if(instrument!=='drums')schedule(gate,()=>{
        if(!voice||releaseScheduled)return;
        stopVoice(voice,false,fade);
        session.voices.delete(voice);
      });
    }
    if(!first.rest&&!shouldAttack)continue;
    for(const note of chain.members){
      const id=note.sourceId||note.id;
      const noteStart=time(note.beat),noteEnd=Math.min(gate,time(note.beat+note.durationBeats));
      if(noteEnd<=Math.max(session.elapsedMs,noteStart))continue;
      schedule(noteStart,()=>{
        if(elapsed()>=noteEnd)return;
        const label=!note.rest&&instrument==='drums'?sheetDrumLabel(sheetDrumPartForMidi(note.midi)):note.label;
        session.activeLabels.set(note.id,{id,label,rest:note.rest});
        session.highlighted.add(id);
        for(const group of findGroups(id)){
          if(group.getAttribute('data-sheet-split')!=='true')group.classList.add('playing');
        }
        if(session.hasSplitNotes)sheetUpdateFragmentHighlights(session);
        sheetRefreshPlaybackReadout(session);
      });
      schedule(noteEnd,()=>{
        if(!session.activeLabels.delete(note.id))return;
        if(![...session.activeLabels.values()].some(item=>item.id===id)){
          session.highlighted.delete(id);
          for(const group of findGroups(id))group.classList.remove('playing');
        }
        sheetRefreshPlaybackReadout(session);
      });
    }
  }
  sheetAnimatePlayhead(session,measureOrder,measureBeats,time,endBeat);
  schedule(time(endBeat)+120,()=>stopSheetPlayback('Playback complete'));
}
function startSheetPlayback({restart=false,writtenBeat=null}={}){
  if(!sheetNotes.length){document.querySelector('#sheet-status').textContent='Add at least one note or rest before playing.';return}
  const requestedStart=restart||writtenBeat!==null;
  if(sheetPlaybackSession&&!sheetPlaybackSession.paused&&!requestedStart)return;
  const resumeFrom=requestedStart?0:(sheetPlaybackSession?.elapsedMs||0);
  const cursorBeat=writtenBeat??(restart?0:(sheetPlaybackSession?.writtenBeat??0));
  stopSheetPlayback('Preparing playback…');
  const session={paused:false,preparing:true,startedAt:performance.now(),elapsedMs:resumeFrom,writtenBeat:cursorBeat,timers:new Set(),voices:new Set()};
  sheetPlaybackSession=session;
  updateSheetTransport();
  void (async()=>{
    try{
      const ready=await ensureAudioReady();
      if(sheetPlaybackSession!==session)return;
      if(!ready){stopSheetPlayback('Audio is unavailable. Press Play sheet to try again.');return}
      let sampleDeadline;
      try{
        await Promise.race([
          loadInstrument(sheetInstrument()).catch(error=>console.warn('Sheet instrument samples did not load',error)),
          new Promise(resolve=>{sampleDeadline=setTimeout(resolve,650)}),
        ]);
      }finally{clearTimeout(sampleDeadline)}
      if(sheetPlaybackSession!==session)return;
      session.startedAt=performance.now();
      session.preparing=false;
      updateSheetTransport();
      scheduleSheetPlayback(session,writtenBeat);
    }catch(error){
      if(sheetPlaybackSession===session)stopSheetPlayback('Unable to start audio: '+error.message);
    }
  })();
}
function pauseSheetPlayback(){
  const session=sheetPlaybackSession;if(!session||session.paused||session.preparing)return;session.elapsedMs+=performance.now()-session.startedAt;session.paused=true;session.timers.forEach(timer=>clearTimeout(timer));session.timers.clear();session.voices.forEach(voice=>stopVoice(voice,true,.025));session.voices.clear();session.highlighted.clear();if(session.frame)cancelAnimationFrame(session.frame);document.querySelectorAll('#sheet-staff .sheet-note.playing').forEach(note=>note.classList.remove('playing'));updateSheetTransport();document.querySelector('#sheet-current-note').textContent='Paused';
}
function sheetNewProject(){stopSheetPlayback('Ready · click the staff to add notes');sheetNotes=[];sheetProjectId=null;selectedSheetNoteId=null;sheetUndoStack=[];sheetRedoStack=[];document.querySelector('#sheet-title').value='My first song';document.querySelector('#sheet-composer-name').value='';document.querySelector('#sheet-instrument').value='piano';document.querySelector('#sheet-clef').value='treble';document.querySelector('#sheet-key-signature').value='C';document.querySelector('#sheet-time-signature').value='4/4';document.querySelector('#sheet-duration').value='1';document.querySelector('#sheet-dots').value='0';document.querySelector('#sheet-accidental').value='none';document.querySelector('#sheet-place-rest').checked=false;document.querySelector('#sheet-accidental').disabled=false;updateSheetEditButtons();renderSheetStaff();document.querySelector('#sheet-status').textContent='New sheet ready.'}
const sheetSymbolButtons=[];
function sheetToolbarNote(base){
  const svg=sheetSvgElement('svg',{viewBox:'0 0 26 24','aria-hidden':'true'});
  svg.append(sheetSvgElement('ellipse',{
    cx:9,cy:17,rx:5.4,ry:3.3,transform:'rotate(-18 9 17)',
    fill:base>=2?'none':'currentColor',stroke:'currentColor','stroke-width':1.5,
  }));
  if(base<4){
    svg.append(sheetSvgElement('path',{d:'M14 17 V3',class:'sheet-symbol-stroke'}));
    for(let flag=0;flag<sheetFlagCount(base);flag++){
      const y=3+flag*4.25;
      svg.append(sheetSvgElement('path',{d:`M14 ${y} C15 ${y+3} 22 ${y+3} 20 ${y+7}`,class:'sheet-symbol-stroke'}));
    }
  }
  return svg;
}
function sheetToolbarRest(){
  const svg=sheetSvgElement('svg',{viewBox:'0 0 26 24','aria-hidden':'true'});
  svg.append(sheetSvgElement('path',{d:'M10 2 L16 8 L12 13 Q20 17 13 19 Q11 20 15 22',class:'sheet-symbol-stroke'}));
  return svg;
}
function updateSheetSymbolTools(){
  for(const {button,control,value} of sheetSymbolButtons){
    const active=value===null?control.checked:control.value===value;
    button.setAttribute('aria-pressed',String(!!active));
    button.disabled=!!control.disabled;
  }
}
function setupSheetSymbolTools(){
  const host=document.querySelector('#sheet-symbol-tools');
  if(!host)return;
  const toolGroups=[
    ['Note value','duration',sheetDurationShortcuts.map((base,index)=>[String(base),sheetDurationLabels[base]+' note',sheetToolbarNote(base),String(index+1)])],
    ['Dots','dots',[['0','No dots','–'],['1','Single dot','•'],['2','Double dots','••']]],
    ['Accidentals','accidental',[['none','Use key signature','Key'],['sharp','Sharp','♯'],['flat','Flat','♭'],['natural','Natural','♮']]],
    ['Rest','place-rest',[[null,'Place a rest',sheetToolbarRest()]]],
  ];
  sheetSymbolButtons.length=0;
  host.replaceChildren();
  for(const [label,id,tools] of toolGroups){
    const control=document.querySelector('#sheet-'+id);
    const group=document.createElement('div');
    group.className='sheet-symbol-set';
    group.setAttribute('role','group');
    group.setAttribute('aria-label',label);
    const caption=document.createElement('span');
    caption.className='sheet-symbol-caption';
    caption.textContent=label;
    const options=document.createElement('div');
    options.className='sheet-symbol-options';
    for(const [value,name,symbol,shortcut] of tools){
      const button=document.createElement('button');
      button.type='button';
      button.className='sheet-symbol-button';
      button.title=shortcut?name+' ('+shortcut+')':name;
      button.setAttribute('aria-label',name);
      if(shortcut)button.setAttribute('aria-keyshortcuts',shortcut);
      if(typeof symbol==='string')button.textContent=symbol;
      else button.append(symbol);
      button.addEventListener('click',()=>{
        if(value===null)control.checked=!control.checked;
        else control.value=value;
        control.dispatchEvent(new Event('input',{bubbles:true}));
        control.dispatchEvent(new Event('change',{bubbles:true}));
        updateSheetSymbolTools();
      });
      options.append(button);
      sheetSymbolButtons.push({button,control,value});
    }
    group.append(caption,options);
    host.append(group);
  }
  host.hidden=false;
  updateSheetSymbolTools();
}
function setupSheetPaperView(viewport){
  const toggle=document.querySelector('#sheet-paper-view');
  if(!toggle||!viewport)return;
  const storageKey='instrument-testing-sheet-paper-v1';
  try{toggle.checked=localStorage.getItem(storageKey)==='true'}catch{/* The view still works without storage. */}
  const apply=()=>viewport.classList.toggle('sheet-white-paper',toggle.checked);
  toggle.addEventListener('change',()=>{
    apply();
    try{localStorage.setItem(storageKey,String(toggle.checked))}catch{/* Keep the current view. */}
  });
  apply();
}
function setupSheetMusicEditor(){
  const svg=document.querySelector('#sheet-staff');
  const composer=document.querySelector('#composer-page');
  document.addEventListener('keydown',event=>{
    if(!composer.classList.contains('hidden'))sheetHandleEntryKey(event);
  });
  document.querySelector('#sheet-octave-down').addEventListener('click',()=>sheetAdjustEntryOctave(-1));
  document.querySelector('#sheet-octave-up').addEventListener('click',()=>sheetAdjustEntryOctave(1));
  const piano=document.querySelector('#sheet-entry-piano');
  piano.addEventListener('toggle',()=>{
    if(piano.open)renderSheetEntryPiano();
    else sheetSilenceEntryPiano();
  });
  setupSheetPaperView(svg.parentElement);
  svg.addEventListener('click',sheetPlaceAt);
  svg.addEventListener('pointerdown',sheetHandlePointerDown);
  svg.addEventListener('pointermove',sheetHandlePointerMove);
  svg.addEventListener('pointerup',sheetHandlePointerUp);
  for(const type of ['pointercancel','lostpointercapture'])svg.addEventListener(type,event=>{
    if(sheetDragState?.pointerId!==event.pointerId)return;
    sheetDragState=null;sheetPreviewClientPoint=null;updateSheetPreview(null);
  });
  svg.addEventListener('pointerleave',()=>{if(!sheetDragState){sheetPreviewClientPoint=null;updateSheetPreview(null)}});
  if(typeof window!=='undefined')window.addEventListener('scroll',sheetRefreshHover,{capture:true,passive:true});
  for(const id of ['sheet-duration','sheet-dots','sheet-accidental','sheet-place-rest','sheet-chord','sheet-voice','sheet-triplet','sheet-grid']){
    document.querySelector('#'+id).addEventListener('input',()=>{updateSheetSymbolTools();sheetRefreshHover()});
  }
  ['sheet-title','sheet-composer-name','sheet-key-signature','sheet-time-signature','sheet-note-names'].forEach(id=>document.querySelector('#'+id).addEventListener('input',()=>{
    if(id!=='sheet-note-names')sheetImportRequest++;
    if(sheetPlaybackSession&&['sheet-key-signature','sheet-time-signature'].includes(id))stopSheetPlayback();
    renderSheetStaff();
    if(id==='sheet-time-signature')updateSheetEditButtons();
  }));
  document.querySelector('#sheet-clef').addEventListener('input',sheetChangeClef);
  setupSheetZoom(svg);
  setupSheetPlaybackFollow(svg.parentElement);
  document.querySelector('#sheet-eraser').addEventListener('change',event=>{
    svg.classList.toggle('erasing',event.target.checked);
    sheetPreviewClientPoint=null;updateSheetPreview(null);
  });
  let viewportWidth=0;
  if(typeof ResizeObserver==='function')new ResizeObserver(entries=>{
    const width=entries[0].contentRect.width;
    if(width>0&&width!==viewportWidth){viewportWidth=width;renderSheetStaff()}
  }).observe(svg.parentElement);
  document.querySelector('#sheet-instrument').addEventListener('change',event=>{sheetImportRequest++;if(sheetPlaybackSession)stopSheetPlayback();if(event.target.value==='drums')document.querySelector('#sheet-clef').value='bass';sheetChangeClef()});
  document.querySelector('#sheet-tempo').addEventListener('input',event=>{sheetImportRequest++;if(sheetPlaybackSession)stopSheetPlayback();document.querySelector('#sheet-tempo-value').textContent=event.target.value+' BPM'});
  document.querySelector('#sheet-apply-note').addEventListener('click',sheetUpdateSelectedTool);
  document.querySelector('#sheet-apply-expression').addEventListener('click',sheetApplyExpression);
  document.querySelector('#sheet-apply-measure').addEventListener('click',sheetApplyMeasure);
  const importInput=document.querySelector('#sheet-import-file');
  document.querySelector('#sheet-import').addEventListener('click',()=>importInput.click());
  importInput.addEventListener('change',()=>{void sheetImportMusicXML(importInput.files[0]);importInput.value=''});
  document.querySelector('#sheet-export').addEventListener('click',sheetExportMusicXML);
  document.querySelector('#sheet-print').addEventListener('click',sheetPrint);
  composer.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.altKey||event.target.closest('input,select,textarea,[contenteditable]'))return;
    const key=event.key.toLowerCase();
    if(key==='escape'&&sheetLinkDraft){sheetLinkDraft=null;updateSheetEditButtons()}
    if(event.ctrlKey||event.metaKey){
      if(key==='z'){event.preventDefault();if(event.shiftKey)sheetRedo();else sheetUndo()}
      if(key==='y'){event.preventDefault();sheetRedo()}
    }else if(key==='delete'&&selectedSheetNoteId){event.preventDefault();sheetDeleteSelected()}
  });
  document.querySelector('#sheet-beam').addEventListener('change',event=>{
    const note=sheetNotes.find(note=>note.id===selectedSheetNoteId);if(!note)return;
    sheetPushUndo();note.beamMode=event.target.value;renderSheetStaff();
  });
  for(const mark of ['tie','slur'])document.querySelector('#sheet-'+mark).addEventListener('click',()=>{
    if(selectedSheetNoteId){sheetLinkDraft={id:selectedSheetNoteId,mark};updateSheetEditButtons()}
  });
  document.querySelector('#sheet-remove-links').addEventListener('click',sheetRemoveLinks);
  document.querySelector('#sheet-place-rest').addEventListener('change',event=>{
    document.querySelector('#sheet-accidental').disabled=event.target.checked;
    updateSheetSymbolTools();
  });
  document.querySelector('#sheet-undo').addEventListener('click',sheetUndo);document.querySelector('#sheet-redo').addEventListener('click',sheetRedo);document.querySelector('#sheet-copy').addEventListener('click',sheetCopySelected);document.querySelector('#sheet-paste').addEventListener('click',sheetPaste);document.querySelector('#sheet-delete-note').addEventListener('click',sheetDeleteSelected);
  document.querySelector('#sheet-play').addEventListener('click',()=>startSheetPlayback());document.querySelector('#sheet-pause').addEventListener('click',pauseSheetPlayback);document.querySelector('#sheet-stop').addEventListener('click',()=>stopSheetPlayback());document.querySelector('#sheet-restart').addEventListener('click',()=>startSheetPlayback({restart:true}));document.querySelector('#sheet-save').addEventListener('click',saveSheetProject);document.querySelector('#sheet-new').addEventListener('click',()=>{
    ++sheetImportRequest;
    sheetLinkDraft=null;
    for(const tool of ['sheet-triplet','sheet-chord','sheet-eraser'])document.querySelector('#'+tool).checked=false;
    svg.classList.remove('erasing');
    document.querySelector('#sheet-voice').value='1';
    sheetRenderedLayout=null;
    sheetPreviewClientPoint=null;
    sheetDragState=null;
    sheetReleaseClick=null;
    sheetFocusedMeasure=null;sheetFocusedBeat=null;
    sheetEntryOctaveOverride=null;
    sheetNewProject();
  });
  for(const mode of ['note','measure'])document.querySelector('#sheet-play-from-'+mode).addEventListener('click',()=>sheetPlayFromSelection(mode));
  setupSheetSymbolTools();
  renderSheetStaff();renderSheetProjectList();updateSheetEditButtons();updateSheetTransport();
}
function recordCompositionEvent(instrument,event){if(!composerSession?.recording||composerSession.instrument!==instrument||composerSession.events.length>=250)return null;const elapsed=Math.max(0,performance.now()-composerSession.startedAt),beat=Math.round(elapsed*composerSession.bpm/60000*4)/4,savedEvent={...event,at:Math.round(elapsed),beat,durationBeats:.7};composerSession.events.push(savedEvent);const count=composerSession.events.length;document.querySelector('#composer-toolbar-copy').textContent=`Recording “${composerSession.title}” · ${count} notes · ${Math.floor(elapsed/1000)}s`;return savedEvent}
function stopComposerPlayback(){for(const timer of composerPlaybackTimers)window.clearTimeout(timer);composerPlaybackTimers.clear();if(composerSession?.playing){composerSession.playing=false;composerSession=null;document.querySelector('#composer-toolbar').classList.add('hidden')}}
function showComposerToolbar(session){const toolbar=document.querySelector('#composer-toolbar'),save=document.querySelector('#composer-save'),cancel=document.querySelector('#composer-cancel');toolbar.classList.remove('hidden');if(session.recording){document.querySelector('#composer-toolbar-copy').textContent=`Recording “${session.title}” · 0 notes`;save.classList.remove('hidden');save.textContent='Save song';cancel.textContent='Cancel'}else{document.querySelector('#composer-toolbar-copy').textContent=`Playing “${session.title}”`;save.classList.add('hidden');cancel.textContent='Stop replay'}}
function renderComposerPage(message=''){const list=document.querySelector('#composer-song-list');list.replaceChildren();document.querySelector('#composer-status').textContent=message||'Songs are saved on this device.';renderSheetProjectList();renderSheetStaff();const songs=loadCompositions();if(!songs.length){const empty=document.createElement('p');empty.className='composer-empty';empty.textContent='No saved recordings yet. Record your first one above.';list.append(empty);return}songs.forEach(song=>{const card=document.createElement('article');card.className='composition-card';const details=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small'),actions=document.createElement('div');title.textContent=song.title;meta.textContent=`${info[song.instrument].name} · ${song.bpm} BPM · ${song.events.length} notes`;details.append(title,meta);actions.className='composition-actions';const play=document.createElement('button');play.type='button';play.className='composition-play';play.textContent='▶ Play';play.addEventListener('click',()=>playSavedComposition(song.id));const toSheet=document.createElement('button');toSheet.type='button';toSheet.textContent='Open as sheet';toSheet.title='Convert this saved performance into editable notation';toSheet.addEventListener('click',()=>openRecordingAsSheet(song));const remove=document.createElement('button');remove.type='button';remove.className='composition-delete';remove.textContent='Delete';remove.addEventListener('click',()=>{saveCompositions(loadCompositions().filter(item=>item.id!==song.id));renderComposerPage('Song deleted.')});actions.append(play,toSheet,remove);card.append(details,actions);list.append(card)})}
function openComposerPage(message=''){stopRhythmGame('');stopPlayback();appFlow='composer';player.classList.add('hidden');player.classList.remove('rhythm-playing');chooser.classList.add('hidden');welcome.classList.add('hidden');hideHomeSubpages();document.querySelector('#composer-page').classList.remove('hidden');setPrimaryTab('composer');renderComposerPage(message);window.scrollTo({top:0,behavior:'smooth'})}
function startCompositionRecording(){const instrument=document.querySelector('#composer-instrument').value,title=document.querySelector('#composer-title').value.trim().slice(0,32)||'My song',bpm=Number(document.querySelector('#composer-tempo').value)||100;appFlow='composer-recording';choose(instrument);composerSession={recording:true,title,instrument,bpm,startedAt:performance.now(),events:[]};showComposerToolbar(composerSession)}
function saveCompositionRecording(){const session=composerSession;if(!session?.recording)return;if(!session.events.length){document.querySelector('#composer-toolbar-copy').textContent='Play at least one note before saving.';return}session.recording=false;stopPlayback();const song={id:`${Date.now()}-${Math.random().toString(36).slice(2,8)}`,title:session.title,instrument:session.instrument,bpm:session.bpm,createdAt:todayStamp(),events:session.events.slice().sort((a,b)=>a.at-b.at)};const saved=saveCompositions([song,...loadCompositions()]);composerSession=null;openComposerPage(saved?`“${song.title}” saved · ${song.events.length} notes.`:'Could not save; check available browser storage.')}
function cancelComposition(){composerSession=null;stopPlayback();openComposerPage('Recording or playback canceled.')}
async function playSavedComposition(id){const song=loadCompositions().find(item=>item.id===id);if(!song)return;appFlow='free';choose(song.instrument);const session={playing:true,title:song.title,instrument:song.instrument};composerSession=session;showComposerToolbar(session);await ensureAudioReady();await loadInstrument(song.instrument);if(composerSession!==session||!session.playing)return;const noteMs=60000/song.bpm,delayFor=event=>Number.isFinite(Number(event.beat))?Number(event.beat)*noteMs:Number(event.at)||0,durationFor=event=>Number.isFinite(Number(event.durationBeats))?Math.max(80,Number(event.durationBeats)*noteMs):Math.max(220,Number(event.duration)||420),durationMs=song.events.reduce((max,event)=>Math.max(max,delayFor(event)+(event.kind==='note'?durationFor(event):0)),0);song.events.forEach(event=>{const timer=window.setTimeout(()=>{composerPlaybackTimers.delete(timer);if(composerSession!==session||!session.playing)return;const voice=event.kind==='drum'?playDrum(event.part,false):playInstrumentNote(song.instrument,Number(event.midi),.24,'Song Creator replay',false);if(event.kind==='note'&&voice){const releaseTimer=window.setTimeout(()=>{composerPlaybackTimers.delete(releaseTimer);stopVoice(voice,false,.07)},durationFor(event));composerPlaybackTimers.add(releaseTimer)}},Math.max(0,delayFor(event)));composerPlaybackTimers.add(timer)});const endTimer=window.setTimeout(()=>{composerPlaybackTimers.delete(endTimer);if(composerSession!==session)return;stopPlayback();openComposerPage(`Replay finished · “${song.title}”.`)},durationMs+500);composerPlaybackTimers.add(endTimer)}
function startDailyChallenge(){const challenge=ensureDailyChallenge();if(challenge.completed)return;appFlow='daily-challenge';choose(challenge.instrument)}
function openDailyChallengePage(){stopRhythmGame('');stopPlayback();appFlow='daily-page';player.classList.add('hidden');player.classList.remove('rhythm-playing');chooser.classList.add('hidden');welcome.classList.add('hidden');hideHomeSubpages();document.querySelector('#daily-challenge-page').classList.remove('hidden');setPrimaryTab('');renderDailyChallenge();window.scrollTo({top:0,behavior:'smooth'})}
function applyLastInstrumentPreference(){document.querySelectorAll('.instrument-card').forEach(card=>card.classList.toggle('last-used',card.dataset.instrument===playerProgress.settings.lastInstrument))}
function renderInstrumentSwitcher(currentId){const nav=document.querySelector('#instrument-switcher');nav.replaceChildren();Object.entries(info).forEach(([id,item])=>{const button=document.createElement('button');button.type='button';button.className=`instrument-switch-tab${id===currentId?' selected':''}`;button.setAttribute('aria-pressed',String(id===currentId));button.setAttribute('aria-label',`Switch to ${item.name}`);const icon=document.createElement('span');icon.textContent=item.icon;const name=document.createElement('span');name.textContent=item.name;button.append(icon,name);button.addEventListener('click',()=>choose(id));nav.append(button)})}
function setPrimaryTab(active){document.querySelectorAll('[data-topnav]').forEach(button=>{const selected=button.dataset.topnav===active;button.classList.toggle('selected',selected);if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current')})}
function hideHomeSubpages(){document.querySelectorAll('.home-page').forEach(page=>page.classList.add('hidden'))}
function openPlayModesPage(){stopRhythmGame('');stopPlayback();player.classList.add('hidden');player.classList.remove('rhythm-playing');player.removeAttribute('data-instrument');chooser.classList.add('hidden');welcome.classList.add('hidden');hideHomeSubpages();document.querySelector('#play-modes-page').classList.remove('hidden')}
function renderRhythmSongs(){
  const list=document.querySelector('#rhythm-songs-list');list.replaceChildren();selectedRhythmSongId=null;selectedSong=null;availableRhythmSongs().forEach(song=>{const card=document.createElement('button');card.type='button';card.className=`rhythm-song-card${song.sheetNotes?' custom-sheet-song':''}`;const title=document.createElement('strong'),meta=document.createElement('span'),length=document.createElement('span'),best=document.createElement('small'),action=document.createElement('span');title.textContent=song.name;meta.textContent=`${song.bpm} BPM · ${song.difficulty}`;length.textContent=`${niceLength(song)} · ${song.sheetNotes?'saved sheet composition':'original practice melody'}`;const scores=Object.entries(playerProgress.bestScores).filter(([key])=>key.endsWith(`:${song.id}`)).map(([,score])=>Number(score)||0);best.textContent=`Best score ${Math.max(0,...scores).toLocaleString()} · ${'★'.repeat(playerProgress.songStars[song.id]||0)}${'☆'.repeat(3-(playerProgress.songStars[song.id]||0))}`;action.className='rhythm-card-action';action.textContent='Choose song →';card.append(title,meta,length,best,action);card.addEventListener('click',()=>{selectedRhythmSongId=song.id;selectedSong=song;openInstrumentChooser('rhythm-picked')});list.append(card)})
}
function openSongSelectionPage(){
  if(composerSession?.recording){composerSession=null;document.querySelector('#composer-toolbar').classList.add('hidden')}stopRhythmGame('');stopPlayback();appFlow='rhythm';player.classList.add('hidden');player.classList.remove('rhythm-playing');chooser.classList.add('hidden');welcome.classList.add('hidden');hideHomeSubpages();document.querySelector('#rhythm-songs-page').classList.remove('hidden');setPrimaryTab('rhythm');
  document.querySelector('#rhythm-eyebrow').textContent='RHYTHM MODE';document.querySelector('#rhythm-songs-title').textContent='Choose a song';document.querySelector('#rhythm-songs-help').textContent='Choose a practice song, then pick an instrument for the rhythm game.';renderRhythmSongs();window.scrollTo({top:0,behavior:'smooth'});
}
function openRhythmPage(){openSongSelectionPage()}
function openLevelsPage(){if(composerSession?.recording){composerSession=null;document.querySelector('#composer-toolbar').classList.add('hidden')}stopRhythmGame('');stopPlayback();appFlow='level';selectedLevelNumber=null;selectedSong=null;player.classList.add('hidden');player.classList.remove('rhythm-playing');chooser.classList.add('hidden');welcome.classList.add('hidden');hideHomeSubpages();document.querySelector('#levels-page').classList.remove('hidden');renderLevels();setPrimaryTab('levels');window.scrollTo({top:0,behavior:'smooth'})}
function handleChooserBack(){if(appFlow==='rhythm-picked'){openRhythmPage();return}if(appFlow==='level'){openLevelsPage();return}showMainMenu()}
function showMainMenu(){if(composerSession?.recording){composerSession=null;document.querySelector('#composer-toolbar').classList.add('hidden')}stopRhythmGame('');stopPlayback();appFlow='free';selectedLevelNumber=null;selectedRhythmSongId=null;selectedSong=null;player.classList.add('hidden');player.classList.remove('rhythm-playing');player.removeAttribute('data-instrument');welcome.classList.add('hidden');hideHomeSubpages();document.querySelector('#song-picker').classList.add('hidden');rhythmPanel.classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');document.querySelector('#stage').classList.remove('rhythm-active');chooser.classList.remove('hidden');document.querySelector('#chooser-back').hidden=true;setPrimaryTab('play');window.scrollTo({top:0,behavior:'smooth'})}
function rhythmSongFromSheetProject(project){
  const timeSignature=sheetSavedMeter(project.timeSignature),clef=project.clef==='bass'?'bass':'treble';
  const keySignature=Object.hasOwn(sheetKeySignatureCounts,project.keySignature)?project.keySignature:'C';
  const sheetNotes=sheetResolveNotes(project.notes,{clef,keySignature,timeSignature});
  const [count,unit]=timeSignature.split('/').map(Number);
  const sheetEndBeat=SheetExpression.endOfWrittenBar(Math.max(0,...sheetNotes.map(note=>note.beat+note.durationBeats)),count*4/unit);
  return {id:'sheet:'+project.id,sheetProjectId:project.id,sheetInstrument:project.instrument,name:project.title,bpm:Number(project.bpm)||100,difficulty:'Custom',step:.25,pattern:[],chords:[],description:`Your sheet · ${info[project.instrument]?.name||'instrument'} · ${sheetNotes.filter(note=>!note.rest).length} playable notes`,sheetNotes,sheetEndBeat};
}
function rhythmSongForId(id){
  if(typeof id==='string'&&id.startsWith('sheet:')){const project=loadSheetProjects().find(item=>`sheet:${item.id}`===id);return project?rhythmSongFromSheetProject(project):null}
  return musicLibrary.find(song=>song.id===id)||null;
}
function availableRhythmSongs(){
  return [...musicLibrary,...loadSheetProjects().map(rhythmSongFromSheetProject).filter(song=>song.sheetNotes.some(note=>!note.rest))];
}
function openInstrumentChooser(flow='free'){
  stopRhythmGame('');stopPlayback();appFlow=flow;welcome.classList.add('hidden');hideHomeSubpages();player.classList.add('hidden');player.classList.remove('rhythm-playing');document.querySelector('#song-picker').classList.add('hidden');rhythmPanel.classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');chooser.classList.remove('hidden');
  const context=document.querySelector('#chooser-context'),copy=document.querySelector('#chooser-copy'),back=document.querySelector('#chooser-back');
  if(flow==='free'){context.textContent='FREE PLAY';copy.textContent='Choose an instrument and play immediately.';back.hidden=true;setPrimaryTab('play')}
  else if(flow==='rhythm-picked'){context.textContent='RHYTHM MODE · CHOOSE AN INSTRUMENT';copy.textContent='Your song is selected. Choose an instrument, then play the notes in time.';back.textContent='← Back to songs';back.hidden=false;setPrimaryTab('rhythm')}
  else if(flow==='level'){context.textContent=`LEVEL ${selectedLevelNumber||''} · CHOOSE AN INSTRUMENT`;copy.textContent='Choose an instrument to play this level.';back.textContent='← Back to levels';back.hidden=false;setPrimaryTab('levels')}
  else{context.textContent='CHOOSE AN INSTRUMENT';copy.textContent='Pick an instrument to continue to song selection.';back.textContent='← Back';back.hidden=false}
  window.scrollTo({top:0,behavior:'smooth'});
}
function openSongPicker(){
  const picker=document.querySelector('#song-picker');player.classList.remove('rhythm-playing');player.classList.toggle('rhythm-setup',['rhythm-picked','level'].includes(appFlow));rhythmPanel.classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');picker.classList.remove('hidden');document.querySelector('#stage').classList.add('rhythm-active');buildSongPicker();window.scrollTo({top:0,behavior:'smooth'});
}
function choose(id){
  const current=info[id];if(!current)return;if(composerSession?.recording){composerSession=null;document.querySelector('#composer-toolbar').classList.add('hidden')}if(id==='guitar')selectedGuitarFrets.clear();if(id==='violin')selectedViolinNotes.clear();const previous=player.dataset.instrument;if(previous&&previous!==id)delete pendingNotes[previous];if(id!=='drums')pendingDrums.length=0;stopRhythmGame('');stopPlayback();void ensureAudioReady();playerProgress.settings.lastInstrument=id;savePlayerProgress();applyLastInstrumentPreference();chooser.classList.add('hidden');welcome.classList.add('hidden');hideHomeSubpages();player.classList.remove('hidden','rhythm-setup');player.classList.toggle('advanced-mode',!!playerProgress.settings.advancedMode);player.dataset.instrument=id;refreshKeyboardFeedback();document.querySelector('#instrument-title').textContent=current.name;document.querySelector('#instrument-icon').textContent=current.icon;document.querySelector('#instrument-icon').style.background=colors[id];document.querySelector('#sound-caption').textContent='Loading instrument samples…';document.querySelector('#note-info').textContent='Choose a control to see its note and fingering.';art.className=`instrument-art ${id}-art instrument-fade-in`;art.replaceChildren();controls.replaceChildren();renderInstrumentSwitcher(id);
  const firstTip=document.querySelector('#first-play-tutorial');firstTip.classList.toggle('hidden',!!playerProgress.settings.tutorialSeen||appFlow!=='free');
  const challengeBanner=document.querySelector('#daily-challenge-banner'),challenge=appFlow==='daily-challenge'?ensureDailyChallenge():null;challengeBanner.classList.toggle('hidden',!challenge);if(challenge){document.querySelector('#daily-challenge-banner-copy').textContent=challenge.completed?'Challenge complete · +100 Music Points':`Daily challenge · ${challenge.progress}/${challenge.goal} notes · play ${info[challenge.instrument].name}`;const progress=document.querySelector('#daily-challenge-banner-progress');progress.max=challenge.goal;progress.value=challenge.progress}document.querySelector('#composer-toolbar').classList.add('hidden');player.classList.remove('rhythm-playing');document.querySelector('#song-picker').classList.add('hidden');rhythmPanel.classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');document.querySelector('#stage').classList.remove('rhythm-active');if(id==='drums')buildDrums();else if(id==='piano')buildPiano();else if(current.kind==='strings')buildStrings(id);else buildWind(id);loadInstrument(id);document.querySelector('#stage').scrollTop=0;document.querySelector('#stage').scrollLeft=0;window.scrollTo({top:0,behavior:'auto'});
  if(['rhythm-picked','level'].includes(appFlow))openSongPicker();
}
function recordInstrumentSelection(id){if(!playerProgress.stats.instrumentsUsed.includes(id))playerProgress.stats.instrumentsUsed.push(id);savePlayerProgress();if(playerProgress.stats.instrumentsUsed.length>=5)unlockAchievement('instrument-explorer')}
function leaveInstrument(){if(composerSession?.recording){composerSession=null;document.querySelector('#composer-toolbar').classList.add('hidden')}stopRhythmGame('');stopPlayback();player.classList.add('hidden');player.classList.remove('rhythm-playing');player.removeAttribute('data-instrument');document.querySelector('#song-picker').classList.add('hidden');rhythmPanel.classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');document.querySelector('#stage').classList.remove('rhythm-active');if(appFlow==='daily-challenge'){openDailyChallengePage();return}if(appFlow==='composer-recording'){openComposerPage('Recording canceled.');return}if(appFlow==='free'){chooser.classList.remove('hidden');welcome.classList.add('hidden')}else openInstrumentChooser(appFlow);window.scrollTo({top:0,behavior:'smooth'})}
function buildSongPicker(){
  const picker=document.querySelector('#song-picker'),list=document.querySelector('#song-list'),start=document.querySelector('#song-start'),instrument=player.dataset.instrument,previousSongId=appFlow==='level'?null:selectedSong?.id;picker.classList.toggle('preselected-rhythm',appFlow==='rhythm-picked'||appFlow==='level');list.replaceChildren();start.disabled=true;selectedSong=null;
  const songContext=document.querySelector('#song-context'),title=document.querySelector('#song-picker-title'),label=document.querySelector('#song-instrument-label');document.querySelector('#practice-tempo-picker').value=String(playerProgress.settings.practiceTempo||100);document.querySelector('#practice-tempo-value').textContent=`${playerProgress.settings.practiceTempo||100}%`;document.querySelector('#metronome-picker').checked=!!playerProgress.settings.metronomeEnabled;document.querySelector('#rhythm-difficulty').value=playerProgress.settings.rhythmDifficulty==='advanced'?'advanced':'easy';
  if(appFlow==='level'&&selectedLevelNumber){const level=levelCatalog[selectedLevelNumber-1],base=musicLibrary.find(song=>song.id===level.song);songContext.textContent=`LEVEL ${selectedLevelNumber} · TARGET ${level.target.toLocaleString()}`;title.textContent=`${base.name} · ${level.difficulty}`;selectedSong={...base,bpm:level.bpm,level:selectedLevelNumber,target:level.target};}
  else if(appFlow==='rhythm-picked'&&selectedRhythmSongId){selectedSong=rhythmSongForId(selectedRhythmSongId);songContext.textContent='RHYTHM MODE';title.textContent=selectedSong?.name||'Choose a song'}
  else{songContext.textContent='RHYTHM MODE';title.textContent='Choose a song';selectedSong=rhythmSongForId(previousSongId)}
  label.textContent=`Playing ${info[instrument]?.name||'instrument'} · follow the letter on each pad`;
  const songs=(appFlow==='level'&&selectedLevelNumber)||appFlow==='rhythm-picked'?[selectedSong]:availableRhythmSongs();
  songs.forEach(song=>{if(!song)return;const isSelected=selectedSong?.id===song.id;const card=document.createElement('button');card.type='button';card.className=`song-card${isSelected?' selected':''}`;const name=document.createElement('strong'),meta=document.createElement('span'),description=document.createElement('span'),record=document.createElement('span');name.textContent=song.name;meta.textContent=`${song.bpm} BPM · ${song.difficulty} · ${niceLength(song)}`;description.textContent=song.description;const key=`${instrument}:${song.id}`;record.textContent=`Best ${Number(playerProgress.bestScores[key]||0).toLocaleString()} · ${'★'.repeat(playerProgress.songStars[song.id]||0)}${'☆'.repeat(3-(playerProgress.songStars[song.id]||0))}`;card.append(name,meta,description,record);card.addEventListener('click',()=>{selectedSong=song;list.querySelectorAll('.song-card').forEach(item=>item.classList.toggle('selected',item===card));start.disabled=false});list.append(card)});
  if(selectedSong)start.disabled=false;
}
function visiblePlayableNotes(instrument){
  if(instrument==='piano')return notes.piano.map(row=>row[2]);if(instrument==='guitar')return notes.guitar.flatMap(([,base])=>Array.from({length:25},(_,fret)=>Math.round(69+12*Math.log2(base/440))+fret));if(instrument==='violin')return notes.violin.flatMap(([,base])=>{const root=Math.round(69+12*Math.log2(base/440));return [root,...violinPositionStarts.flatMap(start=>violinFingerOffsets.map(offset=>root+start+offset))]});if(instrument==='flute')return notes.flute.map(row=>row[1]);if(instrument==='clarinet')return notes.clarinet.map(row=>row[1]-2);return [];
}
function rhythmSheetMidi(song,note){return Number(note.midi)-(song.sheetInstrument==='clarinet'?2:0)}
function rhythmSheetDrumPart(song,note,index){
  if(song.sheetInstrument==='drums')return sheetDrumPartForMidi(note.midi);
  return ({C:'bass',D:'snare',E:'hat',F:'tomHigh',G:'tomMid',A:'tomLow',B:'crash'})[note.letter]||(['bass','snare','hat','tomHigh','tomMid','tomLow','crash','ride'][index%8]);
}
function lanePitches(instrument,song=null){
  if(song?.sheetNotes){const played=song.sheetNotes.filter(note=>!note.rest);if(instrument==='drums'){const parts=[...new Set(played.map((note,index)=>rhythmSheetDrumPart(song,note,index)))];return parts.map(part=>({part,label:part==='hat'?'Hi-hat':part==='hatOpen'?'Open hat':part==='snareSnap'?'Snare snap':part.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase())}))}return [...new Set(played.map(note=>rhythmSheetMidi(song,note)))].sort((a,b)=>a-b)}
  if(instrument==='drums')return Object.entries(drumUrls).map(([part])=>({part,label:part==='hat'?'Hi-hat':part==='hatOpen'?'Open hat':part==='snareSnap'?'Snare snap':part.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase())}));const preferred=rhythmPitchLanes[instrument]||[];const supported=new Set(visiblePlayableNotes(instrument));const lanes=preferred.filter(midi=>supported.has(midi));return lanes.length>=3?lanes:preferred
}
const rhythmWindowsFor=difficulty=>difficulty==='advanced'?{perfect:35,great:68,good:105}:{perfect:65,great:125,good:220};
function updateRhythmStats(){
  if(!rhythmState)return;const state=rhythmState;document.querySelector('#game-score').textContent=String(state.score);document.querySelector('#game-combo').textContent=String(state.combo);document.querySelector('#game-highest').textContent=String(state.highestCombo);document.querySelector('#game-perfect').textContent=String(state.perfect);document.querySelector('#game-great').textContent=String(state.great);document.querySelector('#game-good').textContent=String(state.good);document.querySelector('#game-misses').textContent=String(state.misses);document.querySelector('#game-accuracy').textContent=state.judged?`${Math.round(state.hits/state.judged*100)}%`:'—';
}
function rhythmShortcut(key,shift=false){
  return {key,shift,id:shift?'Shift+'+key:key,label:shift?'⇧ '+key:key};
}
function rhythmLaneShortcuts(instrument,lanes){
  const shortcuts=Array(lanes.length).fill(null);
  const used=new Set();
  const assign=(index,shortcut)=>{
    if(index<0||shortcuts[index]||used.has(shortcut.id))return;
    shortcuts[index]=shortcut;
    used.add(shortcut.id);
  };

  if(instrument==='drums'){
    const keysByPart=new Map(Object.entries(drumKeyboardMap).map(([code,part])=>[part,code==='Semicolon'?';':code.slice(3)]));
    lanes.forEach((lane,index)=>{
      const key=keysByPart.get(lane.part);
      if(key)assign(index,rhythmShortcut(key));
    });
  }else{
    const concertC=instrument==='clarinet'?58:instrument==='flute'?72:60;
    const steps=[0,2,4,5,7,9,11];
    for(const [offset,key] of [...'CDEFGAB'].entries()){
      const midi=concertC+steps[offset];
      const exact=lanes.indexOf(midi);
      const index=exact>=0?exact:lanes.findIndex(lane=>(lane-midi)%12===0);
      assign(index,rhythmShortcut(key));
    }
  }

  const letters=[...'ASDFGHJKLQWERTYUIOPZXCVBNM'];
  const fallback=[
    ...letters.map(key=>rhythmShortcut(key)),
    ...letters.map(key=>rhythmShortcut(key,true)),
    ...[...'1234567890;,.[]/=-'].map(key=>rhythmShortcut(key)),
  ].filter(shortcut=>!used.has(shortcut.id));
  for(let index=0;index<shortcuts.length;index++){
    if(!shortcuts[index])shortcuts[index]=fallback.shift()??null;
  }
  return shortcuts;
}
function flashRhythmPad(state,index,className,duration){
  const pad=state.pads[index];
  if(!pad)return;
  const id=className+':'+index;
  clearTimeout(state.padTimers.get(id));
  pad.classList.add(className);
  const timer=setTimeout(()=>{
    if(state.padTimers.get(id)!==timer)return;
    state.padTimers.delete(id);
    pad.classList.remove(className);
  },duration);
  state.padTimers.set(id,timer);
}
function clearRhythmPadState(state){
  state.heldKeys.clear();
  for(const timer of state.padTimers.values())clearTimeout(timer);
  state.padTimers.clear();
  for(const pad of state.pads){
    pad.classList.remove('rhythm-ready','rhythm-pressed','rhythm-key-held','rhythm-hit');
    pad.disabled=true;
  }
}
function playRhythmLane(state,index){
  if(rhythmState!==state||state.pausedAt!==null)return null;
  const lane=state.lanes[index];
  flashRhythmPad(state,index,'rhythm-pressed',145);
  void ensureAudioReady();
  return state.instrument==='drums'?playDrum(lane.part)
    :playInstrumentNote(state.instrument,lane,.24,'Rhythm lane');
}
function buildRhythmPads(state,laneBox){
  const {instrument,lanes,shortcuts}=state;
  laneBox.replaceChildren();
  state.pads=lanes.map((lane,index)=>{
    const shortcut=shortcuts[index];
    const note=instrument==='drums'?lane.label:pitchName(lane+(instrument==='clarinet'?2:0));
    const detail=instrument==='clarinet'?`written ${note}, concert ${pitchName(lane)}`:note;
    const button=document.createElement('button');
    button.type='button';
    button.className='game-lane';
    const key=document.createElement('kbd');
    key.className='rhythm-key-label';
    key.textContent=shortcut?.label||'Tap';
    const label=document.createElement('span');
    label.className='rhythm-pad-note';
    label.textContent=note;
    button.append(key,label);
    button.setAttribute('aria-label',shortcut?`Play ${detail}, keyboard ${shortcut.id}`:`Play ${detail}`);
    if(shortcut)button.setAttribute('aria-keyshortcuts',shortcut.id);
    button.title=shortcut?`${detail} · ${shortcut.id}`:detail;
    wirePlay(button,()=>[...state.heldKeys.values()].includes(index)?null:playRhythmLane(state,index));
    laneBox.append(button);
    return button;
  });
}
function rhythmInputKey(event){
  const state=rhythmState;
  if(!state||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey||isTypingTarget(event.target))return;
  if(event.code==='Space'){
    if(event.target instanceof Element&&event.target.closest('button'))return;
    event.preventDefault();
    if(!event.repeat)toggleRhythmPause();
    return;
  }
  const key=event.key.toUpperCase();
  const shifted=event.shiftKey&&/^[A-Z]$/.test(key);
  const shortcutId=shifted?'Shift+'+key:key;
  const index=state.shortcutToLane.get(shortcutId);
  if(index===undefined)return;
  event.preventDefault();
  if(event.repeat||state.pausedAt!==null||state.heldKeys.has(event.code))return;
  const pad=state.pads[index];
  state.heldKeys.set(event.code,index);
  pad.classList.add('rhythm-key-held');
  if(!controlHeld.has(pad))playRhythmLane(state,index);
}
function releaseRhythmKey(event){
  const state=rhythmState;
  const index=state?.heldKeys.get(event.code);
  if(index===undefined)return;
  state.heldKeys.delete(event.code);
  state.pads[index]?.classList.remove('rhythm-key-held');
}
function startRhythmGame(){
  if(!selectedSong){document.querySelector('#game-feedback').textContent='Choose a song first';return}stopRhythmGame('');stopPlayback();player.classList.remove('rhythm-setup');const instrument=player.dataset.instrument;if(!instrument){document.querySelector('#game-feedback').textContent='Choose an instrument first';return}const song=selectedSong,startButton=document.querySelector('#song-start');startButton.disabled=true;startButton.textContent='Starting…';document.querySelector('#sound-caption').textContent='Starting audio…';void loadInstrument(instrument).catch(error=>{console.warn('Instrument samples failed; built-in tones remain available',error);document.querySelector('#sound-caption').textContent=`Built-in ${instrument} sound active`});void ensureAudioReady().then(audioReady=>{if(!audioReady)setAudioStatus('error','Audio unavailable · check browser audio permissions')});const tempo=Math.max(50,Math.min(150,Number(playerProgress.settings.practiceTempo)||100)),effectiveBpm=song.bpm*tempo/100,lanes=lanePitches(instrument,song),events=[];let ordinal=0;
  if(song.sheetNotes){const usedBeats=new Set();song.sheetNotes.filter(note=>!note.rest).forEach((note,index)=>{const beat=Math.max(0,Number(note.beat)||0);if((monophonicInstruments.has(instrument)||instrument==='drums')&&usedBeats.has(beat))return;usedBeats.add(beat);const target=instrument==='drums'?rhythmSheetDrumPart(song,note,index):rhythmSheetMidi(song,note),lane=instrument==='drums'?lanes.findIndex(item=>item.part===target):lanes.indexOf(target);if(lane>=0)events.push({id:ordinal++,lane,beat,judged:false,el:null})})}
  else{const sequence=instrument==='drums'?drumSongCharts[song.id]:song.pattern;sequence.forEach((value,index)=>{if(value===null)return;const degrees=Array.isArray(value)?value:[value];(monophonicInstruments.has(instrument)||instrument==='drums'?degrees.slice(0,1):degrees).forEach(degree=>events.push({id:ordinal++,lane:instrument==='drums'?degree:((degree%lanes.length)+lanes.length)%lanes.length,beat:index*song.step,judged:false,el:null}))})}
  const totalBeats=rhythmSongTotalBeats(song),backingEvents=[];if(!song.sheetNotes&&instrument==='drums'){for(let beat=0;beat<totalBeats;beat++)backingEvents.push({beat,parts:beat%4===0?['hat','bass']:beat%4===2?['hat','snare']:['hat'],played:false})}else if(!song.sheetNotes&&instrument!=='drums')for(let beat=0;beat<totalBeats;beat+=4)backingEvents.push({beat,root:song.chords[Math.floor(beat/4)%song.chords.length],played:false});
  const difficulty=playerProgress.settings.rhythmDifficulty==='advanced'?'advanced':'easy',hitWindows=rhythmWindowsFor(difficulty),startAt=performance.now()+3100;
  const shortcuts=rhythmLaneShortcuts(instrument,lanes);
  const shortcutToLane=new Map();
  shortcuts.forEach((shortcut,index)=>{if(shortcut)shortcutToLane.set(shortcut.id,index)});
  rhythmState={instrument,lanes,events,backingEvents,totalBeats,startAt,leadInMs:900,pausedAt:null,score:0,combo:0,highestCombo:0,perfect:0,great:0,good:0,hits:0,misses:0,judged:0,bpm:effectiveBpm,stepBeats:song.sheetNotes?.length ? .25 : song.step,difficulty,hitWindows,metronomeEnabled:!!playerProgress.settings.metronomeEnabled,metronomeBeat:-1,
    shortcuts,shortcutToLane,pads:[],heldKeys:new Map(),padTimers:new Map()};
  document.querySelector('#game-great').textContent='0';
  document.querySelector('#game-song-title').textContent=song.name;document.querySelector('#game-tempo').textContent=`${Math.round(effectiveBpm)} BPM${tempo!==100?` · ${tempo}% practice tempo`:''}${rhythmState.metronomeEnabled?' · metronome on':''} · ${song.difficulty}`;document.querySelector('#game-score').textContent='0';document.querySelector('#game-combo').textContent='0';document.querySelector('#game-highest').textContent='0';document.querySelector('#game-perfect').textContent='0';document.querySelector('#game-good').textContent='0';document.querySelector('#game-misses').textContent='0';document.querySelector('#game-accuracy').textContent='—';document.querySelector('#game-feedback').textContent='Get ready';document.querySelector('#game-target').textContent=song.level?`Target ${song.target.toLocaleString()}`:'';document.querySelector('#game-pause').textContent='Pause';document.querySelector('#song-progress').value=0;document.querySelector('#progress-label').textContent='0%';document.querySelector('#countdown-overlay').classList.remove('hidden');
  const track=document.querySelector('#note-track'),laneBox=document.querySelector('#game-lanes');
  const board=document.querySelector('#rhythm-board');
  board.style.setProperty('--lane-count',Math.max(1,lanes.length));
  board.style.setProperty('--lane-size',shortcuts.some(shortcut=>shortcut?.shift)?'48px':'36px');
  board.parentElement.scrollLeft=0;
  track.style.setProperty('--lanes',lanes.length);
  laneBox.style.setProperty('--lanes',lanes.length);
  track.querySelectorAll('.falling-note').forEach(el=>el.remove());
  buildRhythmPads(rhythmState,laneBox);
  document.querySelector('#game-key-hint').textContent='Press the shown key or tap its pad when the note reaches the line. Space pauses or resumes.';
  startButton.disabled=false;startButton.textContent='Start song';document.querySelector('#song-picker').classList.add('hidden');player.classList.add('rhythm-playing');rhythmPanel.classList.remove('hidden');document.querySelector('#results-panel').classList.add('hidden');document.querySelector('#stage').classList.add('rhythm-active');
  events.forEach(event=>{
    const note=document.createElement('span');
    note.className=`falling-note${instrument==='drums'?' drum-note':''}`;
    note.textContent=shortcuts[event.lane]?.label||'Tap';
    note.style.left=`${(event.lane+.5)*100/lanes.length}%`;
    note.setAttribute('aria-hidden','true');
    event.el=note;
    track.append(note);
  });
  window.scrollTo({top:0,behavior:'smooth'});
  rhythmRaf=requestAnimationFrame(renderRhythmFrame);
}
function launchRhythmGame(){try{startRhythmGame()}catch(error){console.error('The rhythm song could not start',error);stopRhythmGame('Could not start · try again');player.classList.remove('rhythm-playing');rhythmPanel.classList.add('hidden');document.querySelector('#song-picker').classList.remove('hidden');const button=document.querySelector('#song-start');button.textContent='Start song';button.disabled=!selectedSong;document.querySelector('#sound-caption').textContent='Could not start song · tap Start song to retry';setAudioStatus('error','Game could not start')}}
function renderRhythmFrame(now){
  if(!rhythmState)return;try{const state=rhythmState,elapsed=now-state.startAt,track=document.querySelector('#note-track'),height=track.clientHeight,hitY=height-27,approach=1900,secondsPerBeat=60/state.bpm,totalBeats=state.totalBeats,songDuration=totalBeats*secondsPerBeat*1000,leadInMs=state.leadInMs||0,overlay=document.querySelector('#countdown-overlay');
  if(elapsed<0){const remaining=-elapsed;overlay.textContent=remaining>2000?'3':remaining>1000?'2':'1';overlay.classList.remove('hidden')}else if(elapsed<500){overlay.textContent='GO';overlay.classList.remove('hidden')}else overlay.classList.add('hidden');
  if(state.metronomeEnabled&&elapsed>=leadInMs){const beat=Math.floor((elapsed-leadInMs)/(secondsPerBeat*1000));if(beat>state.metronomeBeat){state.metronomeBeat=beat;playMetronomeClick(beat%4===0)}}
  for(const backing of state.backingEvents)if(!backing.played&&elapsed>=leadInMs+backing.beat*secondsPerBeat*1000){backing.played=true;playSongBacking(state,backing)}
  const readyLanes=new Set();
  for(const event of state.events){
    if(event.judged)continue;
    const hitAt=leadInMs+event.beat*secondsPerBeat*1000;
    if(elapsed>hitAt+state.hitWindows.good){event.judged=true;event.el?.remove();state.misses++;state.combo=0;state.judged++;document.querySelector('#game-feedback').textContent='Miss';updateRhythmStats();continue}
    const y=hitY-((hitAt-elapsed)/approach)*hitY;
    const distance=Math.abs(hitAt-elapsed);
    event.el.style.top=`${Math.max(-20,Math.min(height+20,y))}px`;
    event.el.style.opacity=(y< -10||y>height+10)?'0':'1';
    event.el.classList.toggle('near-hit',distance<=state.hitWindows.great);
    if(distance<=state.hitWindows.good)readyLanes.add(event.lane);
  }
  state.pads.forEach((pad,index)=>pad.classList.toggle('rhythm-ready',readyLanes.has(index)));
  const progress=Math.max(0,Math.min(100,(elapsed-leadInMs)/songDuration*100));document.querySelector('#song-progress').value=progress;document.querySelector('#progress-label').textContent=`${Math.round(progress)}%`;if(elapsed>leadInMs+songDuration+250){finishRhythmGame('Song complete');return}rhythmRaf=requestAnimationFrame(renderRhythmFrame)}catch(error){console.error('Rhythm game frame failed',error);document.querySelector('#countdown-overlay').classList.add('hidden');stopRhythmGame('Game paused · restart to continue')}
}
function judgeRhythmInput(instrument,midi,drumPart=null){
  const state=rhythmState;if(!state||state.instrument!==instrument||state.pausedAt!==null)return;const elapsed=performance.now()-state.startAt-(state.leadInMs||0),beatMs=60000/state.bpm,windowMs=state.hitWindows.good;const unresolved=state.events.filter(event=>!event.judged),nearest=unresolved.map(event=>({event,error:Math.abs(event.beat*beatMs-elapsed)})).filter(item=>item.error<=windowMs).sort((a,b)=>a.error-b.error);const correct=nearest.find(({event})=>instrument==='drums'?state.lanes[event.lane].part===drumPart:state.lanes[event.lane]===midi);
  if(!correct){if(nearest.length){const wrong=nearest[0].event;wrong.judged=true;wrong.el?.remove();state.misses++;state.judged++;state.combo=0;document.querySelector('#game-feedback').textContent='Miss';updateRhythmStats()}else{document.querySelector('#game-feedback').textContent='Try again';state.combo=0;updateRhythmStats()}return}
  const {event,error}=correct;event.judged=true;event.el?.remove();state.judged++;state.hits++;state.combo++;state.highestCombo=Math.max(state.highestCombo,state.combo);const rating=error<=state.hitWindows.perfect?'Perfect':error<=state.hitWindows.great?'Great':'Good';if(rating==='Perfect'){state.perfect++;state.score+=300+Math.min(state.combo,50)*5;playerProgress.stats.totalPerfectHits++;if(playerProgress.stats.totalPerfectHits>=10)unlockAchievement('perfect-start')}else if(rating==='Great'){state.great++;state.score+=200+Math.min(state.combo,50)*3}else{state.good++;state.score+=120+Math.min(state.combo,50)*2}playerProgress.stats.highestCombo=Math.max(playerProgress.stats.highestCombo,state.highestCombo);if(state.highestCombo>=20)unlockAchievement('combo-master');document.querySelector('#game-feedback').textContent=rating;
  flashRhythmPad(state,event.lane,'rhythm-hit',220);
  updateRhythmStats();savePlayerProgress();
}
function finishRhythmGame(message){
  if(!rhythmState)return;const finishedState=rhythmState;cancelAnimationFrame(rhythmRaf);rhythmRaf=0;rhythmState=null;clearRhythmPadState(finishedState);stopPlayback();document.querySelector('#game-feedback').textContent=message;document.querySelector('#game-pause').textContent='Pause';document.querySelector('#countdown-overlay').classList.add('hidden');
  if(message==='Song complete'){const judged=finishedState.hits+finishedState.misses,accuracy=judged?finishedState.hits/judged:0,stars=accuracy>=.95?3:accuracy>=.8?2:accuracy>=.6?1:0,key=`${finishedState.instrument}:${selectedSong.id}`,previous=Number(playerProgress.bestScores[key]||0);playerProgress.bestScores[key]=Math.max(previous,finishedState.score);playerProgress.songStars[selectedSong.id]=Math.max(Number(playerProgress.songStars[selectedSong.id]||0),stars);playerProgress.stats.songsCompleted++;if(finishedState.instrument==='clarinet')playerProgress.stats.clarinetSongs++;unlockAchievement('first-song');if(playerProgress.stats.clarinetSongs>=5)unlockAchievement('clarinet-master');if(stars===3)unlockAchievement('three-star-player');
    let reward='Score saved to your progress.';if(selectedSong.level){const levelNo=selectedSong.level;playerProgress.completedLevels=Array.from(new Set([...playerProgress.completedLevels,levelNo])).sort((a,b)=>a-b);playerProgress.bestScores[`level-${levelNo}`]=Math.max(Number(playerProgress.bestScores[`level-${levelNo}`]||0),finishedState.score);if(finishedState.score>=selectedSong.target){const next=levelNo+1;if(next<=10&&!playerProgress.unlockedLevels.includes(next))playerProgress.unlockedLevels.push(next);reward=levelNo===10?'All levels complete!':`Target reached · Level ${Math.min(10,next)} ${next<=10?'unlocked':'complete'}`}else reward=`Target ${selectedSong.target.toLocaleString()} not reached yet · replay this level to unlock the next`;
      const count=playerProgress.completedLevels.length;if(count>=3)unlockAchievement('music-beginner');if(count>=5)unlockAchievement('rising-musician');if(count>=10)unlockAchievement('music-expert');renderLevels()}
    playerProgress.recentPractice ??= {};
    playerProgress.recentPractice[finishedState.instrument] = {
      hits: finishedState.hits, misses: finishedState.misses, combo: finishedState.highestCombo
    };
    savePlayerProgress();renderResults({score:finishedState.score,combo:finishedState.highestCombo,perfect:finishedState.perfect,great:finishedState.great,good:finishedState.good,misses:finishedState.misses,accuracy,stars,reward});
  }
}
function renderResults(result){
  document.querySelector('#results-title').textContent=selectedSong?.name?`${selectedSong.name} · complete`:'Song complete';document.querySelector('#results-stars').textContent='★'.repeat(result.stars)+'☆'.repeat(3-result.stars);document.querySelector('#results-stats').innerHTML=`<span>Score <b>${result.score.toLocaleString()}</b></span><span>Highest combo <b>${result.combo}</b></span><span>Perfect <b>${result.perfect}</b></span><span>Great <b>${result.great}</b></span><span>Good <b>${result.good}</b></span><span>Misses <b>${result.misses}</b></span><span>Accuracy <b>${Math.round(result.accuracy*100)}%</b></span>`;document.querySelector('#results-reward').textContent=result.reward;document.querySelector('#results-panel').classList.remove('hidden');rhythmPanel.classList.add('hidden');
}
function stopRhythmGame(message='Stopped'){
  rhythmStartToken++;
  if(!rhythmState)return;
  clearRhythmPadState(rhythmState);
  cancelAnimationFrame(rhythmRaf);rhythmRaf=0;rhythmState=null;
  stopPlayback();document.querySelector('#game-feedback').textContent=message||'Ready';document.querySelector('#countdown-overlay').classList.add('hidden');document.querySelector('#game-pause').textContent='Pause';
}
function setRhythmPaused(shouldPause){
  if(!rhythmState)return;const state=rhythmState,alreadyPaused=state.pausedAt!==null;if(shouldPause===alreadyPaused)return;const now=performance.now();
  if(shouldPause){state.pausedAt=now;clearRhythmPadState(state);cancelAnimationFrame(rhythmRaf);rhythmRaf=0;stopPlayback();void audio?.suspend().catch(error=>console.warn('Audio pause failed',error));const overlay=document.querySelector('#countdown-overlay');overlay.textContent='Paused';overlay.classList.remove('hidden');document.querySelector('#game-pause').textContent='Resume';document.querySelector('#game-feedback').textContent='Paused'}
  else{state.startAt+=now-state.pausedAt;state.pausedAt=null;for(const pad of state.pads)pad.disabled=false;void audio?.resume().catch(error=>{setAudioStatus('error','Audio blocked · interact to retry');console.warn('Audio resume failed',error)});document.querySelector('#game-pause').textContent='Pause';document.querySelector('#game-feedback').textContent='Playing';rhythmRaf=requestAnimationFrame(renderRhythmFrame)}
}
function toggleRhythmPause(){if(rhythmState)setRhythmPaused(rhythmState.pausedAt===null)}
function exitRhythmGame(toSongs=true){
  stopRhythmGame('');player.classList.remove('rhythm-playing');player.classList.toggle('rhythm-setup',toSongs&&['rhythm-picked','level'].includes(appFlow));rhythmPanel.classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');document.querySelector('#stage').classList.remove('rhythm-active');if(toSongs){document.querySelector('#song-picker').classList.remove('hidden');buildSongPicker()}else document.querySelector('#song-picker').classList.add('hidden');window.scrollTo({top:0,behavior:'smooth'});
}
function backFromSongPicker(){
  stopRhythmGame('');player.classList.remove('rhythm-setup');document.querySelector('#song-picker').classList.add('hidden');document.querySelector('#results-panel').classList.add('hidden');document.querySelector('#stage').classList.remove('rhythm-active');leaveInstrument();
}
function setupMainNavigation(){
  setupSheetMusicEditor();
  document.querySelectorAll('[data-page]').forEach(button=>button.addEventListener('click',()=>{if(composerSession?.recording)composerSession=null;stopRhythmGame('');stopPlayback();welcome.classList.add('hidden');chooser.classList.add('hidden');player.classList.add('hidden');player.classList.remove('rhythm-playing');hideHomeSubpages();const page=document.getElementById(button.dataset.page);page.classList.remove('hidden');setPrimaryTab('');if(button.dataset.page==='achievements-page')renderAchievements();if(button.dataset.page==='daily-challenge-page'){appFlow='daily-page';renderDailyChallenge()}if(button.dataset.page==='composer-page'){appFlow='composer';renderComposerPage()}}));
  document.querySelectorAll('[data-topnav]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.topnav==='play')showMainMenu();else if(button.dataset.topnav==='rhythm')openRhythmPage();else if(button.dataset.topnav==='levels')openLevelsPage();else if(button.dataset.topnav==='composer')openComposerPage()}));
  document.querySelectorAll('[data-home]').forEach(button=>button.addEventListener('click',showMainMenu));document.querySelector('.brand').addEventListener('click',event=>{event.preventDefault();showMainMenu()});
  document.querySelector('#start-button').addEventListener('click',openPlayModesPage);
  document.querySelectorAll('[data-play-mode]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.playMode==='rhythm')openRhythmPage();else openInstrumentChooser('free')}));
  document.querySelector('#chooser-back').addEventListener('click',handleChooserBack);
  document.querySelector('#change-instrument').addEventListener('click',()=>{document.querySelector('#instrument-switcher').scrollIntoView({behavior:'smooth',block:'center'});document.querySelector('#instrument-switcher button')?.focus({preventScroll:true})});
  document.querySelector('#skip-first-tutorial').addEventListener('click',()=>{playerProgress.settings.tutorialSeen=true;savePlayerProgress();document.querySelector('#first-play-tutorial').classList.add('hidden')});
  document.querySelector('#daily-challenge-start').addEventListener('click',startDailyChallenge);document.querySelector('#daily-challenge-leave').addEventListener('click',openDailyChallengePage);
  document.querySelector('#composer-record').addEventListener('click',startCompositionRecording);document.querySelector('#composer-save').addEventListener('click',saveCompositionRecording);document.querySelector('#composer-cancel').addEventListener('click',cancelComposition);document.querySelector('#composer-tempo').addEventListener('input',event=>{document.querySelector('#composer-tempo-value').textContent=`${event.target.value} BPM`});
  document.querySelector('#song-start').addEventListener('click',launchRhythmGame);
  document.querySelector('#song-back').addEventListener('click',backFromSongPicker);document.querySelector('#results-replay').addEventListener('click',launchRhythmGame);document.querySelector('#results-choose-song').addEventListener('click',openRhythmPage);
  document.querySelector('#game-back').addEventListener('click',()=>exitRhythmGame(true));document.querySelector('#game-pause').addEventListener('click',toggleRhythmPause);document.querySelector('#game-restart').addEventListener('click',launchRhythmGame);document.querySelector('#game-stop').addEventListener('click',()=>{stopPlayback();setRhythmPaused(true);document.querySelector('#game-feedback').textContent='Stopped'});
  document.querySelector('#settings-practice-tempo').addEventListener('input',event=>updatePracticeTempo(event.target.value));document.querySelector('#practice-tempo-picker').addEventListener('input',event=>updatePracticeTempo(event.target.value));document.querySelector('#settings-metronome').addEventListener('change',event=>{playerProgress.settings.metronomeEnabled=event.target.checked;document.querySelector('#metronome-picker').checked=event.target.checked;savePlayerProgress()});document.querySelector('#metronome-picker').addEventListener('change',event=>{playerProgress.settings.metronomeEnabled=event.target.checked;document.querySelector('#settings-metronome').checked=event.target.checked;savePlayerProgress()});
  document.querySelector('#rhythm-difficulty').addEventListener('change',event=>{playerProgress.settings.rhythmDifficulty=event.target.value==='advanced'?'advanced':'easy';savePlayerProgress()});
  document.querySelector('#settings-volume').addEventListener('input',event=>{const volume=Number(event.target.value);playerProgress.settings.volume=volume;document.querySelector('#volume-slider').value=String(volume);if(master&&audio)master.gain.setTargetAtTime(volume/100,audio.currentTime,.025);savePlayerProgress()});
  document.querySelector('#advanced-mode').addEventListener('change',event=>{const enabled=event.target.checked;playerProgress.settings.advancedMode=enabled;player.classList.toggle('advanced-mode',enabled);if(!enabled&&player.dataset.instrument==='clarinet'&&currentClarinetKeyboardMode==='physical')[...document.querySelectorAll('#controls .clarinet-practice-button')].find(button=>button.textContent.startsWith('Easy notes'))?.click();if(!enabled&&player.dataset.instrument==='violin'&&currentViolinKeyboardMode==='advanced')document.querySelector('#controls>.clarinet-practice-button')?.click();savePlayerProgress()});
  document.querySelector('#volume-slider').addEventListener('input',event=>{const volume=Number(event.target.value);playerProgress.settings.volume=volume;document.querySelector('#settings-volume').value=String(volume);if(master&&audio)master.gain.setTargetAtTime(volume/100,audio.currentTime,.025);savePlayerProgress()});
  document.querySelector('#reset-progress').addEventListener('click',()=>{if(!window.confirm('Reset all saved levels, scores, achievements, and settings?'))return;Object.assign(playerProgress,progressDefaults());savePlayerProgress();applySavedSettings();renderLevels();renderAchievements();document.querySelector('#settings-status').textContent='Saved progress has been reset.'});
  document.addEventListener('keydown',event=>{if(event.code!=='Space'||event.repeat||document.querySelector('#song-picker').classList.contains('hidden')||!selectedSong)return;const target=event.target;if(target instanceof Element&&target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]'))return;if(target instanceof Element&&target.id==='song-start')return;event.preventDefault();launchRhythmGame()});
}
applySavedSettings();renderAchievements();renderLevels();buildSongPicker();setupMainNavigation();


function openGeneratedMelody(hash) {
  const params = new URLSearchParams(hash.slice(1));
  const melody = params.get('melody');
  const mood = params.get('mood');
  if (!melody || !['Calm','Playful','Dreamy','Dramatic'].includes(mood)) return;
  const legacy = /^[A-G]{8}$/.test(melody);
  const tokens = legacy ? Array.from(melody, letter => letter + '4:1') : melody.split(',');
  const instrument = legacy ? 'piano' : params.get('instrument');
  const bpm = legacy ? (mood === 'Calm' ? 109 : 188) : Number(params.get('bpm'));
  const key = legacy ? 'C' : params.get('key');
  if (!['piano','clarinet','flute','violin','guitar'].includes(instrument)
      || !['C','Am'].includes(key) || !Number.isInteger(bpm) || bpm < 50 || bpm > 188
      || tokens.length < 1 || tokens.length > 64) return;
  let beat = 0;
  const notes = [];
  for (const token of tokens) {
    const match = /^([A-G])([45]):(0\.5|1|1\.5|2)$/.exec(token);
    if (!match) return;
    const [,letter,octave,duration] = match;
    const beats = Number(duration);
    if (beat % 4 + beats > 4) return;
    notes.push({
      id:'melody-' + notes.length, beat,
      step:sheetStaffStepForPitch(letter, Number(octave), 'treble'),
      ...sheetNoteValue(beats === 1.5 ? 1 : beats, beats === 1.5 ? 1 : 0),
      accidental:'none', voice:1
    });
    beat += beats;
  }
  if (beat > 32 || beat % 4 !== 0) return;
  openComposerPage();
  applySheetProject({
    title:mood + ' melody' + (key === 'Am' ? ' in A minor' : ''), bpm, instrument, clef:'treble',
    keySignature:'C', timeSignature:'4/4', notes
  });
}

openGeneratedMelody(window.location.hash);
