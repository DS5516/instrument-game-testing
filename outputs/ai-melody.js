// Train a small n-gram model on original phrases and measure-length rhythms.
const melodyExamples = {
  Calm: { phrases: ['CDEGFEDEC','EFGABAGFE','CDEDCDEDC','GABCBAGFE','EDEFGEDC','AGFEDCDE'], rhythms: [[1,1,2],[2,1,1],[1,1,1,1],[1.5,.5,2]] },
  Playful: { phrases: ['CEGECDEG','DFADFAGE','GBDGBAGC','AFDFAGEC','EGCEGBGC','CDEGAGCE'], rhythms: [[.5,.5,1,.5,.5,1],[1,.5,.5,1,1],[.5,.5,.5,.5,2],[1,1,1,1]] },
  Dreamy: { phrases: ['CEGABAGC','ACEDCBAG','EGABAGEC','DFAGFEDC','ABGEDECA','CBAGEGAC'], rhythms: [[2,2],[1.5,.5,1,1],[1,2,1],[2,1,1]] },
  Dramatic: { phrases: ['ACEGFEDE','GBAGFEDC','ACBGAGEA','DFEDCBAE','CEGAECGA','ABCDCEBA'], rhythms: [[.5,.5,1,2],[1,1,.5,.5,1],[1.5,.5,2],[2,.5,.5,1]] }
};
const letters = 'CDEFGAB';
const instruments = {
  piano: { label:'Piano', octave:4, harmonics:[1,.35,.16,.08], decay:true },
  clarinet: { label:'B-flat clarinet', octave:4, harmonics:[1,0,.35,0,.12], transpose:-2 },
  flute: { label:'Flute', octave:5, harmonics:[1,.08,.03] },
  violin: { label:'Violin', octave:4, harmonics:[1,.55,.32,.22,.12] },
  guitar: { label:'Acoustic guitar', octave:4, harmonics:[1,.3,.2,.1,.08], decay:true }
};
const choose = (items, random) => items[Math.floor(random()*items.length)];
function generateMelody(settings, random = Math.random) {
  const {mood,key,seed,bars,instrument} = settings;
  const {phrases,rhythms} = melodyExamples[mood];
  const transitions = new Map();
  for (const phrase of phrases) {
    for (let i=1;i<phrase.length;i++) {
      for (const previous of [phrase[i-1],phrase.slice(Math.max(0,i-2),i)]) {
        if (!transitions.has(previous)) transitions.set(previous,[]);
        transitions.get(previous).push(phrase[i]);
      }
    }
  }
  const tonic = key === 'Am' ? 'A' : 'C';
  const octave = instruments[instrument].octave;
  const result = [];
  for (let bar=0;bar<bars;bar++) {
    const rhythm = bar===bars-1 ? [1,1,2] : choose(rhythms,random);
    for (const [index,duration] of rhythm.entries()) {
      const previous = result.slice(-2).map(note=>note.letter).join('');
      const letter = result.length===0 ? (seed==='auto'?tonic:seed) :
        bar===bars-1 && index===rhythm.length-1 ? tonic :
        choose(transitions.get(previous) || transitions.get(previous.slice(-1)) || [...letters],random);
      result.push({letter,octave,duration,bar});
    }
  }
  return result;
}
function editorLink(settings, notes) {
  const payload = new URLSearchParams({melody:notes.map(n=>n.letter+n.octave+':'+n.duration).join(','),mood:settings.mood,key:settings.key,instrument:settings.instrument,bpm:settings.bpm});
  return 'index.html?studio=3#'+payload;
}
if (typeof module !== 'undefined' && module.exports) module.exports={generateMelody,editorLink,melodyExamples,instruments};
if (typeof document !== 'undefined') {
  const get = id => document.getElementById(id);
  let melody = [], settings, context = null, frame = 0, active = -1;
  let canvases = [], chips = [];
  function drawScore() {
    const dpr = Math.min(window.devicePixelRatio||1,2);
    canvases.forEach((canvas,bar)=>{
      const width=280,height=148;
      canvas.width=width*dpr;canvas.height=height*dpr;
      const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
      ctx.fillStyle='#607084';ctx.font='11px system-ui';ctx.fillText(String(bar+1),12,15);
      ctx.strokeStyle='#5a6575';ctx.lineWidth=1;
      for(let line=0;line<5;line++){const y=42+line*10;ctx.beginPath();ctx.moveTo(10,y);ctx.lineTo(270,y);ctx.stroke()}
      ctx.beginPath();ctx.moveTo(270,42);ctx.lineTo(270,82);ctx.stroke();
      if (bar===0){ctx.fillStyle='#24334a';ctx.font='46px serif';ctx.fillText('𝄞',12,81);ctx.font='bold 14px serif';ctx.fillText('4',43,56);ctx.fillText('4',43,73)}
      let beat=0;
      melody.forEach((note,index)=>{
        if(note.bar!==bar)return;
        const x=62+beat*49, step=(note.octave-4)*7+letters.indexOf(note.letter)-2, y=82-step*5;
        const color=index===active?'#00866a':'#24334a';
        ctx.strokeStyle=color;ctx.fillStyle=color;
        for(let ledger=-2;ledger>=step;ledger-=2){ctx.beginPath();ctx.moveTo(x-10,82-ledger*5);ctx.lineTo(x+10,82-ledger*5);ctx.stroke()}
        for(let ledger=10;ledger<=step;ledger+=2){ctx.beginPath();ctx.moveTo(x-10,82-ledger*5);ctx.lineTo(x+10,82-ledger*5);ctx.stroke()}
        ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x,y,6,4,-.25,0,Math.PI*2);if(note.duration===2)ctx.stroke();else ctx.fill();
        const up=step<4, stemX=x+(up?5:-5), stemY=y+(up?-29:29);
        ctx.beginPath();ctx.moveTo(stemX,y);ctx.lineTo(stemX,stemY);ctx.stroke();
        if(note.duration===.5){ctx.beginPath();ctx.moveTo(stemX,stemY);ctx.quadraticCurveTo(stemX+11,stemY+(up?7:-7),stemX+7,stemY+(up?16:-16));ctx.stroke()}
        if(note.duration===1.5){ctx.beginPath();ctx.arc(x+11,y+(step%2===0?-3:0),1.7,0,Math.PI*2);ctx.fill()}
        ctx.font='11px system-ui';ctx.textAlign='center';ctx.fillText(note.letter+note.octave,x,132);ctx.textAlign='left';
        beat+=note.duration;
      });
    });
  }
  function highlight(index) {
    if(index===active)return;
    active=index;chips.forEach((chip,i)=>chip.classList.toggle('active',i===index));drawScore();
  }
  function stop(message='Ready to play.') {
    const old=context;context=null;
    if(old)old.close().catch(()=>{});
    cancelAnimationFrame(frame);highlight(-1);
    get('stop').disabled=true;get('listen').disabled=!melody.length;
    get('status').textContent=message;
  }
  function render() {
    get('score').replaceChildren();get('result').replaceChildren();
    canvases=Array.from({length:settings.bars},(_,bar)=>{
      const canvas=document.createElement('canvas');canvas.className='measure';canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label','Measure '+(bar+1)+': '+melody.filter(n=>n.bar===bar).map(n=>n.letter+n.octave+' '+n.duration+' beats').join(', '));
      get('score').append(canvas);return canvas;
    });
    chips=melody.map(note=>{const chip=document.createElement('span');chip.textContent=note.letter+note.octave;get('result').append(chip);return chip});
    drawScore();
    get('title').textContent=settings.mood+' melody';
    get('description').textContent=instruments[settings.instrument].label+' · '+settings.bars+' measures · '+melody.length+' notes';
    get('notation-meta').textContent=(settings.key==='C'?'C major':'A minor')+' · 4/4 · '+settings.bpm+' BPM';
    get('edit').href=editorLink(settings,melody);get('edit').hidden=false;
    get('listen').disabled=false;
  }
  get('generate').onclick=()=>{
    stop();
    settings={mood:get('mood').value,key:get('key').value,seed:get('seed').value,bars:Number(get('bars').value),instrument:get('instrument').value,bpm:Number(get('tempo').value)};
    melody=generateMelody(settings);render();get('status').textContent='Melody created. Listen to a synthesized preview or edit the full score.';
  };
  get('tempo').oninput=()=>{get('tempo-value').textContent=get('tempo').value+' BPM'};
  get('mood').onchange=()=>{get('tempo').value={Calm:88,Playful:132,Dreamy:72,Dramatic:112}[get('mood').value];get('tempo').oninput()};
  for(const id of ['mood','key','seed','bars','instrument','tempo'])get(id).addEventListener('change',()=>{if(melody.length)get('status').textContent='Settings changed. Generate again to apply them.'});
  get('listen').onclick=async()=>{
    if(context||!melody.length)return;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio){get('status').textContent='Audio is unavailable on this device. Try the sheet editor.';return}
    try{
      const audio=new Audio();context=audio;get('listen').disabled=true;get('stop').disabled=false;
      await audio.resume();if(context!==audio)return;
      const voice=instruments[settings.instrument],beatLength=60/settings.bpm,start=audio.currentTime+.08;
      const wave=audio.createPeriodicWave(new Float32Array(voice.harmonics.length+1),new Float32Array([0,...voice.harmonics]));
      const pitches=[0,2,4,5,7,9,11];let beat=0;
      const timings=melody.map(note=>{
        const time=start+beat*beatLength, length=note.duration*beatLength,end=time+length*.94;
        const tone=audio.createOscillator(),gain=audio.createGain();
        const midi=12*(note.octave+1)+pitches[letters.indexOf(note.letter)]+(voice.transpose||0);
        tone.setPeriodicWave(wave);tone.frequency.value=440*2**((midi-69)/12);
        gain.gain.setValueAtTime(.0001,time);gain.gain.linearRampToValueAtTime(.15,time+.02);
        if(voice.decay)gain.gain.exponentialRampToValueAtTime(.035,time+length*.6);
        gain.gain.exponentialRampToValueAtTime(.0001,end);
        tone.connect(gain).connect(audio.destination);tone.start(time);tone.stop(end);
        beat+=note.duration;return {time,end};
      });
      get('status').textContent='Playing synthesized '+voice.label.toLowerCase()+' preview…';
      const tick=()=>{
        if(context!==audio)return;
        const now=audio.currentTime;
        if(now>=start+beat*beatLength){stop('Playback finished.');return}
        highlight(timings.findIndex(n=>now>=n.time&&now<n.end));frame=requestAnimationFrame(tick);
      };
      tick();
    }catch(error){stop('Audio could not start. Press Play to retry.')}
  };
  get('stop').onclick=()=>stop('Playback stopped.');
  window.addEventListener('pagehide',()=>stop());
  get('generate').click();
}
