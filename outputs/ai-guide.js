(function(){
const lessons = {
  piano: {
    name:'Piano',
    start:['Open Free Play and select Piano.','Click the middle white keys, one at a time.','Try C, D, E, F and G using your computer keyboard or the on-screen keys.','Release each key to end the note. Try the same notes in reverse.'],
    keys:['Use C, D, E, F, G, A and B on your computer to play the natural notes in octave 4.','For sharps and other octaves, open Computer keyboard guide under the piano.','You can press more than one piano key together to hear a chord.'],
    practice:['Play C–D–E–F–G slowly, one note per beat.','Play G–F–E–D–C at the same steady speed.','Repeat without looking at the keyboard. Then try C–E–G together.']
  },
  clarinet: {
    name:'B-flat clarinet',
    start:['Open Free Play and choose Clarinet.','Use Easy notes mode to begin. Press and release G to hear written G4.','Try E, F and G slowly. Each computer letter plays its written note.','Open the fingering chart to see the matching keys on the clarinet.'],
    keys:['In Easy notes mode, C D E F G A B play written C4 through B4.','Hold W while pressing a note letter to play in the next octave.','Open the fingering chart for a specific written note. In physical-key mode, follow the displayed computer keyboard guide.'],
    practice:['Use Easy notes mode. Play E–F–G–F–E, holding each note for one beat.','Play C–D–E–F–G–A–B slowly and evenly.','Choose one note in the fingering chart and compare its diagram with the corresponding virtual keys.']
  },
  flute: {
    name:'Flute',
    start:['Open Free Play and select Flute.','Press C to hear C5. Release it before playing D.','Try E, F and G using the displayed note controls.','Open the computer keyboard guide for the higher octave.'],
    keys:['Press C D E F G A B for notes in octave 5.','Press W once to switch to octave 6, then play a note letter. Press W again to return to octave 5.','Use the on-screen keys or the keyboard guide to explore additional controls.'],
    practice:['Play C–D–E–F–G in octave 5, one beat per note.','Play the notes in reverse while keeping an even rhythm.','Repeat a short pattern such as C–E–G–E–C.']
  },
  guitar: {
    name:'Guitar',
    start:['Open Free Play and select Guitar.','Click a string to hear its sound.','Select a fret on the fretboard and play that string again.','Try C, D, E and F on your computer keyboard to hear a short melody.'],
    keys:['Press C D E F G A B for notes on the B string.','Use the numbered string shortcuts shown in Computer keyboard guide to play the selected fret.','Click a different fret to change the pitch, then play the string.'],
    practice:['Play C–D–E–F–G slowly using the note shortcuts.','Try alternating between two guitar strings with the numbered keys.','Keep a steady pulse and repeat the pattern four times.']
  },
  violin: {
    name:'Violin',
    start:['Open Free Play and select Violin.','Start in Easy notes mode and press C, D and E one at a time.','Select a string or position on the virtual fingerboard.','Hold the bow control to hear the selected note, then release it.'],
    keys:['In Easy notes mode, press C D E F G A B to play natural notes.','In advanced mode, Q W E R select strings.','Use 0 for an open string and 1–4 for fingering controls in advanced mode. Check the guide for the current position.'],
    practice:['Play C–D–E–F–G using Easy notes mode.','Try one note per beat, then hold each for two beats.','Explore a string position and repeat a note with a smooth bow control.']
  },
  drums: {
    name:'Drums',
    start:['Open Free Play and choose Drums.','Tap the kick (bass drum) and snare on the kit.','Press D for kick and S for snare on your computer.','Add A for hi-hat to make a simple beat.'],
    keys:['Press D for kick, S for snare and A for closed hi-hat.','Use F G H for toms and J K for crash and ride cymbals.','Try L for open hi-hat and check the keyboard guide for the full kit.'],
    practice:['Count four beats out loud: 1, 2, 3, 4.','Play kick (D) on beats 1 and 3 and snare (S) on beats 2 and 4.','Add hi-hat (A) on every beat. Start slowly and repeat the pattern.']
  }
};
// Curated facts are reused by the bounded teaching guide. Examples document
// the subject matter; they are not used for nearest-keyword classification.
const facts = {
  tempo: {title:'Tempo and BPM', examples:['what is tempo','what does bpm mean','how fast is 120 bpm','beats per minute','how can i count beats','what is a metronome'], answer:['Tempo is the speed of the music. BPM means beats per minute.','At 60 BPM one beat lasts one second. At 120 BPM one beat lasts half a second.','Try setting the tempo in Create Music to 60 BPM and counting four steady beats.']},
  rhythm: {title:'Rhythm and beat', examples:['what is rhythm','difference between beat and rhythm','how do i keep time','how to count rhythm','what is a beat'], answer:['The beat is the steady pulse of music. Rhythm is the pattern of long and short sounds and silences over that pulse.','Count 1–2–3–4 evenly, then clap twice on each beat to practice eighth notes.']},
  duration: {title:'Note lengths', examples:['what is a quarter note','how many beats is a half note','how long is a whole note','what is an eighth note','how many beats is a sixteenth note','explain note values'], answer:['When a quarter note gets one beat, a whole note lasts 4 beats, a half note 2, a quarter note 1, an eighth note 1/2, and a sixteenth note 1/4.','These lengths are relative to each other. In some time signatures a different note value receives the beat.']},
  dots: {title:'Dotted notes', examples:['what is a dotted note','how long is a dotted quarter note','what does a dot after a note mean','how many beats is a dotted half note','double dotted notes'], answer:['A dot after a note adds half of its original length. Two dots add one half plus one quarter.','If a quarter note gets one beat, a dotted quarter lasts 1.5 beats and a dotted half lasts 3 beats.','Use the Dots setting in Create Music to try it.']},
  rests: {title:'Rests', examples:['what is a rest','what does a rest mean in music','how long is a quarter rest','silent beats'], answer:['A rest is a written period of silence. Count its beats without playing a note.','When a quarter note gets one beat, a quarter rest lasts one beat and a half rest lasts two beats.','Select Place a rest in Create Music to add one to your score.']},
  scale: {title:'Major and minor scales', examples:['what is a scale','what notes are in c major scale','how to play a major scale','what is a minor scale','what are the notes in a minor'], answer:['The C major scale is C D E F G A B C, all natural notes.','A natural minor is A B C D E F G A.','A major scale uses whole, whole, half, whole, whole, whole, half steps. A natural minor scale uses whole, half, whole, whole, half, whole, whole.']},
  chord: {title:'Chords', examples:['what is a chord','what notes are in a c major chord','how to play a c chord','what is an a minor chord','what are triads','how to make a chord'], answer:['A chord combines pitches. The C major triad contains C, E and G; the A minor triad contains A, C and E.','A major triad has a root, major third and perfect fifth; a minor triad has a root, minor third and perfect fifth.','Try playing C, E and G together on the virtual piano.']},
  staff: {title:'Reading sheet music', examples:['how do i read sheet music','what are the notes on the treble clef','what are the notes on the bass clef','what is a staff','how to read music notes'], answer:['A staff has five lines and four spaces. Higher noteheads usually indicate higher pitches.','Treble-clef lines from bottom to top: E G B D F; spaces: F A C E.','Bass-clef lines from bottom to top: G B D F A; spaces: A C E G.']},
  accidental: {title:'Sharps, flats and naturals', examples:['what is a sharp','what does a flat mean','what is an accidental','what is a natural sign','what is a semitone','what does sharp or flat mean'], answer:['A sharp raises a written pitch by one semitone; a flat lowers it by one semitone. A natural cancels a sharp or flat.','A semitone is the distance between adjacent piano keys, including black keys. E–F and B–C are also semitones.']},
  meter: {title:'Time signatures', examples:['what is a time signature','what does 4/4 mean','what is 3/4 time','how many beats in a measure','what does 6/8 mean'], answer:['A time signature tells you how beats are organized. In 4/4, there are four quarter-note beats in a measure; in 3/4, three.','6/8 contains six eighth notes per measure, commonly grouped as two dotted-quarter beats.']},
  transposition: {title:'B-flat clarinet transposition', examples:['why is clarinet in b flat','why does clarinet sound different','what is concert pitch on clarinet','what note sounds when clarinet plays c','does clarinet transpose','written pitch versus concert pitch'], answer:['A B-flat clarinet sounds a whole step (two semitones) below its written pitch. Written C sounds concert B-flat.','To play concert C on a B-flat clarinet, play written D.','The game labels clarinet notes by written pitch.']},
  strings: {title:'Open strings', examples:['what are guitar strings tuned to','what are violin string notes','what are the open strings','standard tuning','how many strings does guitar have','how many strings does violin have'], answer:['A standard six-string guitar is tuned E2 A2 D3 G3 B3 E4, from lowest to highest.','A standard four-string violin is tuned G3 D4 A4 E5, from lowest to highest.','An open string means playing without stopping it at a fret or finger position.']},
  dynamics: {title:'Musical dynamics', examples:['what does piano forte mean','what is dynamics','what is crescendo','what is decrescendo','what does mf mean in music'], answer:['Dynamics describe how loudly or softly music is played. p means soft, f means loud, and mf means moderately loud.','A crescendo gradually gets louder; a diminuendo or decrescendo gradually gets softer.']},
  ties: {title:'Ties and slurs', examples:['what is a tie in music','what is a slur','difference between tie and slur','what does a curved line over notes mean'], answer:['A tie joins notes of the same pitch into one longer sound, without restarting the note.','A slur connects notes to indicate a smooth, connected musical phrase; the notes can have different pitches.']},
  octave: {title:'Octaves', examples:['what is an octave','how many semitones in an octave','why is a high c still c','what is the difference between c4 and c5'], answer:['An octave is the distance between pitches with the same note name that are 12 semitones apart.','Going up one octave doubles the frequency; C5 is one octave above C4.']}
};
// Handle physical discomfort before ordinary lessons. Explicitly negated
// symptoms do not trigger an injury response; a later positive symptom still can.
// Reviewed against https://www.bapam.org.uk/return-to-play/ and
// https://www.sportsmed.org/overuse-injuries-in-instrumentalists
function isPracticeDiscomfort(question) {
  const text=question.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[-–—]/g,' ')
    .replace(/\bno (?:pain|discomfort|strain|soreness|numbness|tingling)\b/g,'')
    .replace(/\b(?:do not|does not|don't|doesn't) (?:hurt|ache)\b/g,'')
    .replace(/\b(?:not|never) (?:hurting|aching|sore|painful|uncomfortable)\b/g,'');
  const symptoms=/\b(?:pains?|painful|hurts?|hurting|aches?|aching|sore(?:ness)?|strain(?:ed|ing|s)?|discomfort|uncomfortable|cramp(?:s|ed|ing)?|stiff(?:ness)?|tight(?:ness)?|tense|tension|numb(?:ness)?|tingl(?:e|es|ing)|burn(?:s|ing)?|throbbing|pins and needles|injur(?:y|ies|ed)|swollen|swelling|sprain(?:ed)?|torn)\b/;
  const body=/\b(?:wrists?|fingers?|fingertips?|hands?|thumbs?|pink(?:y|ies)|arms?|forearms?|elbows?|shoulders?|neck|back|muscles?|tendons?|joints?|lips?|jaw)\b/;
  const playing=/\b(?:practi[cs](?:e|es|ed|ing)|practice|rehears(?:e|al|als|ing)|play(?:ing|ed)?|piano|clarinet|flute|guitar|violin|drums?|instrument|keyboard)\b/;
  const soundOnly=/\b(?:sounds?|music|melody)\s+(?:(?:is|are|so|really|very)\s+)*(?:painful|strained|uncomfortable)\b/;
  return symptoms.test(text) && (body.test(text) || (playing.test(text) && !soundOnly.test(text)));
}
const teacher=typeof module!=='undefined' && module.exports ? require('./ai-teacher.js') : globalThis.InstrumentTeacher;
const answerQuestion=teacher.createTeacher({lessons,facts,isPracticeDiscomfort});
const scoreTopic=question=>teacher.interpretQuestion('piano',question).intent;
if (typeof module!=='undefined' && module.exports) module.exports={answerQuestion,scoreTopic};
else globalThis.instrumentAnswer = answerQuestion;
if (typeof document!=='undefined') {
  const get=id=>document.getElementById(id);
  const form=get('guide-form'), question=get('question'), instrument=get('guide-instrument');
  const examples={
    piano:'Right hand fingering for the C major scale?',
    clarinet:'How do I finger written C4?',
    flute:'How do I finger G4?',
    guitar:'How do I play a C major chord on guitar?',
    violin:'How do I finger B4 on the A string?',
    drums:'Which fingers should I use for the snare?'
  };
  function explore(prompt) {
    question.value=prompt;
    form.requestSubmit();
    get('fingering-diagram').scrollIntoView?.({block:'nearest'});
  }
  function control(label,action) {
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.addEventListener('click',action);
    return button;
  }
  function explain(label,description,active=false) {
    const button=control(label,()=>{
      get('position-help').textContent=description;
    });
    button.ariaLabel=description;
    button.className=active?'target':'';
    return button;
  }
  function windChart(result) {
    const clarinet=result.instrument==='clarinet';
    const pressed=new Set(result.fingering);
    const select=document.createElement('select');
    select.ariaLabel=clarinet?'Written note':'Concert note';
    const names=Object.keys(clarinet?teacher.clarinetFingerings:teacher.fluteFingerings);
    select.replaceChildren(...names.map(name=>{
      const option=document.createElement('option');
      option.value=name;
      option.textContent=(clarinet?'Written ':'Concert ')+name;
      return option;
    }));
    select.value=teacher.pitchName(result.writtenMidi);
    select.addEventListener('change',()=>{
      explore('How do I finger '+(clarinet?'written ':'')+select.value+'?');
      get('chart-options').firstElementChild.focus({preventScroll:true});
    });
    get('chart-options').replaceChildren(select);
    get('wind-chart').hidden=false;
    function hole(key,label) {
      const down=pressed.delete(key);
      return explain((down?'● ':'○ ')+label,label+(down?' — press':' — leave open'),down);
    }
    get('thumb-holes').replaceChildren(...(clarinet?[hole('R','Register'),hole('T','Thumb')]:[hole('T','B-natural thumb')]));
    get('front-holes').replaceChildren(...['Left','Right'].flatMap(hand=>
      ['index','middle','ring'].map((finger,i)=>hole(hand[0]+(i+1),hand+' '+finger))));
    get('extra-keys').textContent=pressed.size?'Also press '+[...pressed].map(key=>teacher.clarinetKeyName(key)).join(', '):'';
    get('position-help').textContent='● Press   ○ Leave open · Tap a position to check it.';
  }
  function pianoChart(result,board) {
    const scale=result.scaleHand;
    const fingers=scale==='Left'?[5,4,3,2,1,3,2,1]:[1,2,3,1,2,3,4,5];
    const start=scale==='Left'?48:scale?60:Math.min(96,Math.floor(result.writtenMidi/12)*12);
    const keys=[];
    let whites=0;
    for(let midi=Math.max(21,start);midi<=Math.min(108,start+12);midi++){
      const name=teacher.pitchName(midi);
      const black=name.length===3;
      const number=scale&&!black?fingers[whites]:null;
      const info=number?scale+' hand · '+name+' · '+['','thumb','index','middle','ring','little finger'][number]:name;
      const key=explain(name+(number?'\n'+number:''),info,midi===result.writtenMidi);
      key.className+=black?' accidental':' natural';
      if(black)key.style.left=(whites*12.5)+'%';
      else whites++;
      keys.push(key);
    }
    board.className='mini-piano';
    board.replaceChildren(...keys);
    get('position-help').textContent=scale?scale+' hand · Tap a white key to see which finger to use.':teacher.pitchName(result.writtenMidi)+' · Highlighted key';
    get('chart-options').replaceChildren(...['Left','Right'].map(hand=>control(hand+' hand',()=>explore(hand+' hand fingering for the C major scale?'))));
  }
  function stringChart(result,board) {
    const violin=result.instrument==='violin';
    const strings=violin?['E','A','D','G']:['high E','B','G','D','A','low E'];
    const chord=[0,1,0,2,3,-1];
    function draw(position) {
      const first=Math.max(1,(position?.fret||0)-2);
      const count=violin?7:Math.min(5,21-first);
      board.className=violin?'strings violin':'strings';
      const rows=strings.map((name,i)=>{
        const stop=result.openC?chord[i]:violin?(name===result.string?result.offset:null):(name===position.s?position.fret:null);
        const finger=violin?result.finger:stop;
        const action=stop===null?'Skip this string':stop===-1?'Mute this string':stop===0?'Play open':
          violin?'Use finger '+finger:'Fret '+stop+(result.openC?' · '+['','index','middle','ring'][stop]:'');
        const row=explain('',name+' · '+action,stop!==null&&stop>=0);
        const label=document.createElement('span');
        label.textContent=name;
        const line=document.createElement('span');
        line.className='string-line';
        line.style.gridTemplateColumns='repeat('+count+',1fr)';
        const cells=Array.from({length:count},(_,j)=>{
          const cell=document.createElement('span');
          if(stop===first+j){
            cell.className='contact';
            cell.textContent=violin||result.openC?finger:'●';
          }
          return cell;
        });
        line.replaceChildren(...cells);
        const open=document.createElement('span');
        open.textContent=stop===0?'○':stop===-1?'×':'';
        row.replaceChildren(label,open,line);
        return row;
      });
      board.replaceChildren(...rows);
      get('position-help').textContent=result.openC?'× Skip · ○ Open · 1 index, 2 middle, 3 ring':violin?
        result.string+' string · Finger '+result.finger+' · First position':
        position.s+' · '+(position.fret?'Fret '+position.fret:'Open')+' · Showing frets '+first+'–'+(first+count-1);
    }
    draw(result.positions?.[0]);
    if(result.positions) get('chart-options').replaceChildren(...result.positions.map(p=>control(p.s+' · '+(p.fret||'open'),()=>draw(p))));
    if(violin) get('chart-options').replaceChildren(...['G','D','A','E'].map((s,i)=>control(s+' string',()=>explore('How do I finger '+['A3','E4','B4','F#5'][i]+' on the '+s+' string?'))));
  }
  function showFingering(result) {
    const diagram=get('fingering-diagram'),board=get('position-board');
    diagram.hidden=true;
    if(!result?.steps.length)return;
    get('wind-chart').hidden=true;
    get('chart-options').replaceChildren();
    board.replaceChildren();
    board.className='';
    get('chart-title').textContent=result.title;
    if(result.fingering)windChart(result);
    else if(result.instrument==='piano'&&(result.scaleHand||result.writtenMidi))pianoChart(result,board);
    else if(result.positions||result.string||result.openC)stringChart(result,board);
    else if(result.instrument==='drums'&&result.intent==='fingering'){
      board.className='sticking';
      board.replaceChildren(...[['Hi-hat','Right hand on closed hi-hat'],['Rack tom','Either hand · alternate strokes'],['Ride','Right hand on ride'],['Hi-hat pedal','Left foot closes the hi-hat'],['Snare','Left hand on backbeats'],['Kick','Right foot on bass pedal']].map(([name,help])=>explain(name,help)));
      get('position-help').textContent='Right-handed kit · Tap a part for a playing suggestion.';
    }else return;
    diagram.hidden=false;
  }
  if (form && question && instrument) {
  get('show-positions').addEventListener('click',()=>explore(examples[instrument.value]));
  instrument.addEventListener('change',()=>{
    get('fingering-diagram').hidden=true;
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const result=answerQuestion(instrument.value,question.value,get('guide-context')?.value || 'auto');
    showFingering(result);
    if (!result) {
      get('answer-title').textContent='Please enter a question.';
      get('asked').textContent='Try asking how to play your instrument.';
      get('steps').replaceChildren();
      get('steps').hidden=true;
      get('tip').hidden=true;
      get('try-instrument').hidden=true;
      get('guide-sources')?.replaceChildren();
      question.focus();
      return;
    }
    instrument.value=result.instrument;
    get('answer-title').textContent=result.title;
    get('asked').textContent=question.value.trim();
    get('steps').replaceChildren(...result.steps.map(step=>{
      const li=document.createElement('li');li.textContent=step;return li;
    }));
    get('steps').hidden=!result.steps.length;
    get('tip').textContent=result.tip;get('tip').hidden=false;
    get('try-instrument').hidden=!result.steps.length || result.offerPractice===false;
    const references=get('guide-sources');
    if(references){
      references.replaceChildren(...(result.sources||[]).map(source=>{
        const link=document.createElement('a');link.textContent=source.label;link.href=source.url;
        link.target='_blank';link.rel='noopener noreferrer';return link;
      }));
    }
  });
  document.querySelectorAll('[data-question]').forEach(button=>button.addEventListener('click',()=>{
    question.value=button.dataset.question;
    form.requestSubmit();
  }));
  }
}

})();
