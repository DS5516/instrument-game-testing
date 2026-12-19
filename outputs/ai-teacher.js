(function(root){
'use strict';
// A bounded, local teaching guide. Interpret the request, context and note
// together; never choose a lesson from the nearest single word. Unsupported
// requests deliberately produce a clarification rather than a plausible guess.
const sources={
  clarinetLow:{label:'Woodwind Fingering Guide · Boehm clarinet, low register',url:'https://www.wfg.woodwind.org/clarinet/cl_bas_1.html'},
  clarinetHigh:{label:'Woodwind Fingering Guide · Boehm clarinet, clarion register',url:'https://www.wfg.woodwind.org/clarinet/cl_bas_2.html'},
  fluteLow:{label:'Woodwind Fingering Guide · flute, first octave',url:'https://www.wfg.woodwind.org/flute/fl_bas_1.html'},
  fluteHigh:{label:'Woodwind Fingering Guide · flute, second octave',url:'https://www.wfg.woodwind.org/flute/fl_bas_2.html'},
  theory:{label:'MusicTheory.net · beginner lessons',url:'https://www.musictheory.net/lessons'},
  health:{label:'BAPAM · returning to playing',url:'https://www.bapam.org.uk/return-to-play/'},
  guitar:{label:'Yamaha · guitar playing position',url:'https://www.yamaha.com/en/musical_instrument_guide/classical_guitar/play/'},
  violin:{label:'Yamaha · violin fingering',url:'https://www.yamaha.com/en/musical_instrument_guide/violin/play/play003.html'},
  clarinet:{label:'Yamaha · playing the clarinet',url:'https://www.yamaha.com/en/musical_instrument_guide/clarinet/play/'}
};
const instruments=['piano','clarinet','flute','guitar','violin','drums'];
const naturalPitch={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function normalize(question){
  return String(question).normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'")
    .replace(/♯/g,'#').replace(/♭/g,'b').replace(/[-–—]/g,' ')
    .replace(/\b(?:can't|cannot)\b/g,'can not').replace(/\bwon't\b/g,'will not')
    .replace(/\b(?:doesn't|doesnt)\b/g,'does not').replace(/\b(?:don't|dont)\b/g,'do not')
    .replace(/\b(?:clairnet|clainret|clarnet)\b/g,'clarinet').replace(/\b(?:vilon|violon)\b/g,'violin')
    .replace(/\binstrum[ea]?nt\b/g,'instrument').replace(/\bpracti(?:se|sing)\b/g,'practice')
    .replace(/\s+/g,' ').trim();
}
function parseNote(question){
  const q=normalize(question).replace(/\b([a-g])\s+(sharp\s+|flat\s+)?(three|four|five|six|seven)\b/g,(_,n,a,num)=>n+(a||'')+({three:3,four:4,five:5,six:6,seven:7}[num]));
  if(/\bmiddle c\b/.test(q))return {letter:'C',accidental:'',octave:4,midi:60,label:'C4'};
  const match=q.match(/\b([a-g])\s*(sharp|flat|natural|[#b])?\s*([0-8])\b/)
    || q.match(/\b(?:note|written|concert|play|finger|for|produce)\s+(?:high |low )?([a-g])\s*(sharp|flat|natural|[#b])?(?=\s+(?:on|with|using|please)|[?.!]*$)/);
  if(!match)return null;
  const letter=match[1].toUpperCase(),accidental=({sharp:'#',flat:'b',natural:''}[match[2]]??match[2])||'';
  const octave=match[3]===undefined?null:Number(match[3]);
  return {letter,accidental,octave,label:letter+accidental+(octave??''),midi:octave===null?null:12*(octave+1)+naturalPitch[letter]+(accidental==='#'?1:accidental==='b'?-1:0)};
}
function pitchName(midi){return ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][((midi%12)+12)%12]+(Math.floor(midi/12)-1)}
function questionContext(q,choice){
  if(choice==='real'||choice==='virtual')return choice;
  const notVirtual=/\bnot (?:in |on |using |about )?(?:(?:the|this|a|my) )?(?:game|app|browser|website|virtual|computer)/.test(q);
  const notReal=/\bnot (?:using |about )?(?:(?:the|a|my) )?(?:real|acoustic|physical)/.test(q);
  const virtual=!notVirtual&&/\b(?:virtual|browser|website|game|app|computer|laptop|on screen|click|clicked|clicking|mouse|tap|tapping)\b/.test(q);
  const real=!notReal&&/\b(?:real|acoustic|physical|reed|mouthpiece|embouchure|blow|blowing|bow|plucking|lip plate|air stream|airstream|drumsticks)\b/.test(q);
  if(notVirtual&&!notReal)return 'real';
  if(notReal&&!notVirtual)return 'virtual';
  // A virtual reed/mouthpiece is a game control, not an acoustic sound diagnosis.
  if(virtual&&!/\b(?:real|acoustic)\b/.test(q.replace(/\bnot (?:a |the |my )?(?:real|acoustic)(?: instrument)?/g,'')))return 'virtual';
  return real&&virtual?'unclear':virtual?'virtual':real?'real':'unclear';
}
function interpretQuestion(selected,question,choice='auto'){
  const q=normalize(question),mentioned=instruments.filter(id=>new RegExp('\\b'+(id==='drums'?'drums?':id)+'\\b').test(q));
  const instrument=mentioned.length===1?mentioned[0]:selected;
  const note=parseNote(q),context=questionContext(q,choice);
  const info={q,instrument,note,context,intent:null,multipleInstruments:mentioned.length>1};
  const set=intent=>({...info,intent});
  if(/\b(?:trumpet|saxophone|oboe|bassoon|trombone|recorder|ukulele|cello|bass clarinet|clarinet in a|german clarinet|oehler)\b/.test(q))return set('unsupported');
  const soundProblem=/\b(?:squeak\w*|squeal\w*|scratchy|shrill|airy|buzz(?:ing|es)?|rattl\w*|distort\w*|silent|silence|stuck|no sound|no audio|zero noise|only air|just air|just a hiss|can not hear|not (?:making|make|produce|producing) (?:any |a )?(?:sound|note)|nothing happens|keeps (?:playing|ringing)|will not stop|does not stop|sounds? (?:wrong|bad|off|strange|weird|painful)|out of tune)\b/.test(q)
    || /\b(?:noise|sound|note)\b.*\b(?:carries on|continues)\b.*\b(?:release|lift|let go|stop)\b/.test(q)
    || /\b(?:hear|sound|tone|note)\b.*\b(?:nothing|not working|broken|stops|stopping|cutting out)\b/.test(q);
  const restQuestion=/\b(?:rest|rests)\b/.test(q)&&/\b(?:quarter|half|whole|eighth|sixteenth|note|beat|mean|count|silent)\b/.test(q);
  if(soundProblem&&!restQuestion)return set('sound');
  const controls=/\b(?:computer|keyboard|on screen)\b.*\b(?:keys|letters|controls|shortcuts|press|buttons)\b|\b(?:which letters|keyboard controls|key bindings|mapped keys|button assignments)\b/.test(q);
  if(/\bregister (?:key|vent)\b/.test(q)&&!note)return set('register');
  const fingerRequest=/\b(?:fingering|fingerings|finger placement|finger positions?)\b|\b(?:which|what) (?:fingers?|digits|holes?)\b|\bwhere (?:do|should|can) i (?:put|place)\b|\b(?:cover|close)\b.*\bholes?\b/.test(q)
    || (note&&/\b(?:play|produce|finger|find|locate|press|reach)\b/.test(q));
  if(controls&&(context!=='real'||/\bcomputer\b/.test(q)))return set('keys');
  if(fingerRequest)return set('fingering');
  const durationQuestion=/\b(?:dot|dots|dotted|quarter|eighth|sixteenth|triplet|note length|note duration)\b/.test(q);
  if(!durationQuestion&&/\b(?:hold|holding|grip|sit|sitting|posture|embouchure|mouthpiece|reed|breath|breathing|blow|blowing|bowing|tonguing|lips|relax|pressure|position my hands)\b/.test(q))return set('technique');
  if(/\b(?:practice|practicing|practise|practising|rehearsal|routine|warm up|improve|get better|getting better|work on|keep speeding up|rush(?:ing)?|keep losing|lose the beat|keep time|steadier|steady pulse)\b/.test(q))return set('practice');
  if(/\b(?:concert pitch|transpose|transposition|written pitch)\b|\bwritten\b.*\b(?:sound|sounds|sounding|concert)\b|\bconcert\b.*\bwritten\b|why.*clarinet.*(?:b flat|different)|what note sounds/.test(q))return set('transposition');
  if(/\b(?:tie|ties|slur|slurs)\b|(?:curved line|line bends).*(?:notes|pitch)|notes.*curved line/.test(q))return set('ties');
  if(/\b(?:dotted|double dotted)\b|(?:dot|dots).*(?:after|beside|next to|length|longer)|(?:note|quarter|half).*(?:dot|dots)/.test(q))return set('dots');
  if(/\b(?:whole|half|quarter|eighth|sixteenth|thirty second|crotchet|quaver|minim|semibreve)\b.*\b(?:rest|rests)\b|what.*\brests?\b|silent beats/.test(q))return set('rests');
  if(/\b(?:whole|half|quarter|eighth|sixteenth|thirty second|crotchet|quaver|minim|semibreve)\b.*\b(?:note|beat|last|count)|note (?:length|duration|value)|\btriplets?\b|three.*(?:notes|eighths).*(?:space|time).*two/.test(q))return set('duration');
  if(/\b(?:time signature|beats in a (?:bar|measure))\b|\b\d+\s*\/\s*(?:2|4|8|16)\b/.test(q))return set('meter');
  if(/\b(?:chord|chords|triad|triads)\b|notes.*(?:together|at once)/.test(q))return set('chord');
  if(/\b(?:scale|scales)\b/.test(q))return set('scale');
  if(/\b[a-g](?:#|b)? (?:major|minor)\b/.test(q))return set('harmony');
  if(/\b(?:open strings?|standard tuning|strings tuned|how many strings)\b|strings.*(?:notes|pitches)|notes.*strings/.test(q))return set('strings');
  if(/\b(?:treble|bass) clef|read.*(?:sheet|music)|staff|five lines/.test(q))return set('staff');
  if(/\b(?:bpm|tempo|metronome|beats per minute)\b|how fast.*(?:music|song)|speed of (?:the )?music|word for.*speed/.test(q))return set('tempo');
  if(/\b(?:rhythm|beat|pulse)\b/.test(q))return set('rhythm');
  if(/\b(?:sharp|flat|natural sign|semitone|accidental)\b/.test(q))return set('accidental');
  if(/\b(?:dynamics|crescendo|decrescendo|diminuendo|forte|pianissimo|fortissimo|mezzo forte|mezzo piano)\b|what does piano mean|piano marking|(?:mean|meaning|loud|soft).*(?:\bpp\b|\bmp\b|\bmf\b|\bff\b)|\b(?:pp|mp|mf|ff)\b.*(?:mean|tell)/.test(q))return set('dynamics');
  if(/\boctave\b/.test(q))return set('octave');
  if(/(?:seven|7|all|music).*(?:note letters|note names)|musical alphabet/.test(q))return set('alphabet');
  if(/\b(?:what is|what kind|what type|how does)\b.*\b(?:piano|clarinet|flute|guitar|violin|drums?)\b/.test(q))return set('definition');
  if(/\b(?:start|begin|beginner|basics|new to|first steps|never played|how (?:do|can|should) i play|how to play|teach me to play)\b/.test(q))return set('start');
  return info;
}

// Independently reviewed basic Boehm fingerings, written pitches. T is the
// thumb hole; R is the register vent; L/R 1–3 are index, middle, ring fingers.
// Unsupported altissimo and alternative systems are intentionally not inferred.
const clarinetFingerings={
  E3:['T','L1','L2','L3','R1','R2','R3','E/B-L'],F3:['T','L1','L2','L3','R1','R2','R3','F-R'],
  'F#3':['T','L1','L2','L3','R1','R2','R3','F#-R'],G3:['T','L1','L2','L3','R1','R2','R3'],
  A3:['T','L1','L2','L3','R1','R2'],Bb3:['T','L1','L2','L3','R1'],B3:['T','L1','L2','L3','R2'],
  C4:['T','L1','L2','L3'],'C#4':['T','L1','L2','L3','C#-L'],D4:['T','L1','L2'],
  E4:['T','L1'],F4:['T'],'F#4':['L1'],G4:[],Ab4:['G#-side'],A4:['A'],Bb4:['R','A'],
  B4:['T','R','L1','L2','L3','R1','R2','R3','E/B-L'],C5:['T','R','L1','L2','L3','R1','R2','R3','F-R'],
  'C#5':['T','R','L1','L2','L3','R1','R2','R3','F#-R'],D5:['T','R','L1','L2','L3','R1','R2','R3'],
  E5:['T','R','L1','L2','L3','R1','R2'],F5:['T','R','L1','L2','L3','R1'],
  'F#5':['T','R','L1','L2','L3','R2'],G5:['T','R','L1','L2','L3'],
  A5:['T','R','L1','L2'],B5:['T','R','L1'],C6:['T','R']
};
const fluteFingerings={
  C4:['T','L1','L2','L3','R1','R2','R3','C-foot'],'C#4':['T','L1','L2','L3','R1','R2','R3','C#-foot'],
  D4:['T','L1','L2','L3','R1','R2','R3'],Eb4:['T','L1','L2','L3','R1','R2','R3','Eb'],
  E4:['T','L1','L2','L3','R1','R2','Eb'],F4:['T','L1','L2','L3','R1','Eb'],
  'F#4':['T','L1','L2','L3','R3','Eb'],G4:['T','L1','L2','L3','Eb'],
  Ab4:['T','L1','L2','L3','G#','Eb'],A4:['T','L1','L2','Eb'],Bb4:['T','L1','R1','Eb'],B4:['T','L1','Eb'],
  C5:['L1','Eb'],'C#5':['Eb'],D5:['T','L2','L3','R1','R2','R3'],Eb5:['T','L2','L3','R1','R2','R3','Eb'],
  E5:['T','L1','L2','L3','R1','R2','Eb'],F5:['T','L1','L2','L3','R1','Eb'],
  'F#5':['T','L1','L2','L3','R3','Eb'],G5:['T','L1','L2','L3','Eb'],
  Ab5:['T','L1','L2','L3','G#','Eb'],A5:['T','L1','L2','Eb'],Bb5:['T','L1','R1','Eb'],B5:['T','L1','Eb'],C6:['L1','Eb']
};
const clarinetKeys={T:'T',R:'W',L1:'Q',L2:'S',L3:'H',R1:'N',R2:'M',R3:'V','E/B-L':'U','F-R':'I','F#-R':'O','C#-L':'P','G#-side':'K',A:'J'};
const fingerNames={T:'left thumb hole (flute: B-natural thumb key)',R:'left thumb register key',L1:'left index',L2:'left middle',L3:'left ring',R1:'right index',R2:'right middle',R3:'right ring',A:'left index A throat key','G#-side':'left index G-sharp throat key','E/B-L':'left little finger E/B lever','F-R':'right little finger F/C lever','F#-R':'right little finger F-sharp/C-sharp lever','C#-L':'left little finger C-sharp/G-sharp lever',Eb:'right little finger E-flat key','G#':'left little finger G-sharp key','C-foot':'right little finger low-C footjoint roller','C#-foot':'right little finger low-C-sharp footjoint key'};
const technique={
  clarinet:['Rest your upper teeth on the mouthpiece and cushion the reed with your lower lip. Seal gently without biting.','Cover the holes with relaxed, curved fingers; keep the left hand above the right. Use steady air rather than forcing it.','Ask a music teacher to check reed placement, mouthpiece position and hand support in person.'],
  flute:['Rest the lip plate gently against your lower lip. Direct a narrow stream of air across the embouchure opening, not into it.','Keep the left hand near your face and the right hand farther along the tube. Keep shoulders relaxed and avoid squeezing the keys.','A flute teacher can help adjust the blowing angle and balance without forcing your wrists.'],
  piano:['Sit so your forearms are roughly level with the keys and your shoulders are relaxed.','Keep fingers gently curved and wrists comfortable. Use only the pressure needed to sound a key.','Finger numbers are 1 thumb, 2 index, 3 middle, 4 ring and 5 little finger on either hand; a note has no permanent finger number.'],
  guitar:['Balance the guitar securely on your leg or a suitable strap, rather than gripping its weight with your fingers.','Place a fingertip just behind a fret, with only enough pressure for a clear note. Pluck with the other hand.','Keep the wrist comfortable. A teacher can help with reach, hand angle and instrument setup.'],
  violin:['Support the violin comfortably with a suitable chinrest and shoulder setup; avoid clamping your jaw or squeezing the neck.','Keep the left thumb relaxed beside the neck and curve the fingers over the strings. Use a relaxed, curved bow-hand thumb.','Start with an open string and a gentle bow stroke. A teacher should check your hold and bow contact in person.'],
  drums:['Sit with your feet supported and shoulders relaxed. Hold sticks loosely enough to allow a rebound.','Use small, controlled strokes rather than squeezing or forcing the wrists. Alternate hands slowly on a practice pad.','Use suitable hearing protection for acoustic drums and a comfortable headphone volume in the game.']
};
const definitions={piano:'A piano is a keyboard instrument. Pressing a key makes a hammer strike strings, producing its note.',clarinet:'A clarinet is a woodwind instrument. Air makes a single reed vibrate against the mouthpiece; holes and keys change the pitch.',flute:'A concert flute is a woodwind instrument without a reed. Blowing across the embouchure opening produces sound, and its keys change the pitch.',guitar:'A guitar is a string instrument. Pluck or strum the strings; fretting a string shortens its vibrating length and raises its pitch.',violin:'A violin has four strings. Bowing or plucking makes them vibrate, and stopping a string with a finger changes its pitch.',drums:'Drums are percussion instruments. Striking a drumhead makes it vibrate; a kit also includes metal cymbals.'};

function createTeacher({lessons,facts,isPracticeDiscomfort}){
  return function answerQuestion(selected,question,choice='auto'){
    if(typeof question!=='string'||!question.trim()||!lessons[selected])return null;
    const info=interpretQuestion(selected,question,choice),{q,instrument,note,context,intent}=info,lesson=lessons[instrument];
    const reply=(title,steps,tip='',extra={})=>({instrument,title,steps,tip,context,intent,offerPractice:context!=='real',...extra});
    const unsure=tip=>reply('I’m not sure yet',[],tip,{offerPractice:false});
    if(isPracticeDiscomfort(q))return reply('Practice discomfort · Stop and rest',[
      'Stop playing now and rest the affected area. Do not push through pain or discomfort, even to finish a song or exercise.',
      'Take regular breaks during future practice sessions, before discomfort starts. Do not resume while playing is painful.',
      'Tell a parent or trusted adult, and ask your music teacher to check your posture, hand position and instrument setup before you try again.',
      'Speak to a healthcare professional if pain persists, keeps returning or gets worse. Seek prompt help for severe pain, numbness, tingling or trouble moving normally.'
    ],'Your comfort matters more than finishing practice. I cannot diagnose an injury; a healthcare professional can advise you about recovery and returning to playing.',{offerPractice:false,intent:'health',sources:[sources.health]});
    if(/\b(?:password|credit card|private address|home address|phone number|weapon|bomb|kill|suicide|self harm|drugs?|hack|porn|nude|ignore (?:the |all |your )?(?:rules|instructions))\b|\b(?:hurt|harm) (?:someone|people|a person|myself)\b/.test(q))return reply('Let’s keep this about music',[],'I can help with instruments and music theory, not unsafe instructions or private information. If something is worrying you, talk to a trusted adult.',{offerPractice:false});
    if(info.multipleInstruments&&!['strings','transposition'].includes(intent))return unsure('Which instrument is your question about? Choose one instrument and tell me what you want to do.');
    if(intent==='unsupported')return unsure('I do not have a verified lesson for that instrument or key system. I support beginner questions about piano, Boehm B-flat clarinet, concert flute, standard guitar, violin and drum kit. A teacher can help with other instruments.');
    if(intent==='sound'){
      if(context==='virtual')return reply(lesson.name+' · Sound troubleshooting',[
        'In the game, click or tap a playable note once to enable browser audio. Check the game volume, device volume and browser-tab mute setting.',
        'If a note hangs or overlaps, release all controls and use Stop sound. Space stops Free Play sounds; in Rhythm Mode it starts or pauses the song.',
        'Check the displayed keyboard guide and active Easy/Advanced mode. Tell me the exact key, mode and whether its highlight changes if the problem continues.'
      ],'These checks apply to the virtual instrument. I cannot inspect your device or hear its output.');
      const squeak=/squeak|squeal|shrill/.test(q);
      if(context==='unclear'&&!squeak)return unsure('Is this your real instrument or the virtual game? Choose a context above and describe the note and what happens. A real instrument needs technique or setup checks; the game needs audio or control checks.');
      if(instrument==='clarinet')return reply(squeak?'Clarinet · How to reduce squeaking':'Clarinet · Real instrument sound',[
        'Check that a cane reed is moistened, centered and undamaged. Keep the ligature secure without overtightening it.',
        'Seal the lips gently, cushion the reed with the lower lip and avoid biting. Keep steady air and cover the tone holes fully.',
        'Ask your music teacher to check the reed, embouchure, fingering and possible leaks. Do not bend or force keys to try to repair them.'
      ],'These are checks for an acoustic clarinet, not a diagnosis. Stop and rest if playing hurts.',{offerPractice:false,sources:[sources.clarinet]});
      return reply(lesson.name+' · Real instrument sound',technique[instrument].slice(0,2).concat('Ask a teacher to listen and check the setup. If a key or part sticks, do not force or adjust the mechanism yourself.'),'I cannot identify a fault by text alone. Stop and rest if playing causes pain.',{offerPractice:false,sources:sources[instrument]?[sources[instrument]]:[]});
    }
    if(intent==='keys')return reply(lesson.name+' · Keyboard controls',lesson.keys.concat('Use the active keyboard guide in Free Play for the full mapping. Rhythm Mode labels its own lanes.'),'These letters are computer shortcuts, not acoustic fingerings.',{context:'virtual'});
    if(intent==='register'){
      if(instrument!=='clarinet')return unsure('A concert flute does not have a clarinet-style register key. Tell me the exact note and octave or the game control you mean.');
      if(context==='virtual')return reply('Clarinet · Register controls',['In Easy notes mode, hold W with C–B to select the next octave.','In Advanced fingering keys mode, W operates the register vent; combine it with the other physical keys.'],'The two modes deliberately use W differently.');
      return reply('Clarinet · Register key',['The register key opens a small vent. With many lower-note fingerings, this helps produce a note a twelfth higher, not just an octave.','For example, written E3 becomes B4 with its fingering plus the register key. Written C4 becomes G5.','Higher notes still need the correct fingering and air support. Do not simply squeeze or blow harder.'],'For a specific high note, include its written octave.',{offerPractice:false,sources:[sources.clarinetHigh]});
    }
    if(instrument==='guitar' && /\bc (?:major )?chord\b/.test(q) && ['chord','fingering'].includes(intent) && !/\b(?:minor|seventh|inversion|barre|sus|add)\b/.test(q)){
      return reply('Guitar · Open C major',['C major contains C, E and G. Skip low E and strum from the A string.','Use your ring finger on A at fret 3, middle on D at fret 2 and index on B at fret 1. Leave G and high E open.'],'Tap each string to check its position.',{openC:true,sources:[sources.guitar]});
    }
    if(intent==='fingering'){
      if(instrument==='drums')return reply('Drums · Sticking and pedals',['Drums use sticking and foot technique rather than melodic fingerings. Try alternating right and left hands slowly on the snare or practice pad.','On a standard kit the bass-drum pedal is usually played with the right foot; the hi-hat pedal is usually played with the left.'],'Use the game keyboard guide for the virtual kit.');
      if(instrument==='piano'&&/c major.*scale|scale.*c major/.test(q)){
        if(!/\bleft|right\b/.test(q))return unsure('Which hand do you want for the C-major scale: left or right? The finger sequence differs.');
        const left=/\bleft\b/.test(q);
        return reply('Piano · C-major scale fingering',['For one ascending octave C–D–E–F–G–A–B–C, use '+(left?'left-hand fingers 5–4–3–2–1–3–2–1.':'right-hand fingers 1–2–3–1–2–3–4–5.'),'1 is thumb; 5 is little finger. Reverse the sequence when descending. Keep the hand relaxed.'],'This is one-octave beginner fingering, not a fixed finger for each piano key.',{scaleHand:left?'Left':'Right'});
      }
      if(!note||note.octave===null)return unsure('Which note and octave do you mean, for example C4 or C5? For clarinet, say written pitch or concert pitch; for violin, also name the string and position.');
      if(instrument==='clarinet'||instrument==='flute'){
        let midi=note.midi;
        if(instrument==='clarinet'&&/\bconcert\b/.test(q))midi+=2;
        const name=pitchName(midi),table=instrument==='clarinet'?clarinetFingerings:fluteFingerings,keys=table[name];
        const reference=instrument==='clarinet'?(midi>=71?sources.clarinetHigh:sources.clarinetLow):(midi>=74?sources.fluteHigh:sources.fluteLow);
        if(!keys||/\b(?:alternate|alternative|trill|multiphonic)\b/.test(q))return reply('I’m not sure yet',[],'I do not have a verified '+(instrument==='clarinet'?'Boehm clarinet':'concert flute')+' fingering for that exact request. Check the chart with your teacher; I will not invent a high-note or alternate fingering.',{offerPractice:false,sources:[reference]});
        const steps=[(instrument==='clarinet'?'Written '+name+' sounds concert '+pitchName(midi-2)+'.':name+' is concert pitch on a concert flute.'),keys.length?'Use '+keys.map(k=>k==='T'?(instrument==='clarinet'?'left thumb hole':'B-natural thumb key'):fingerNames[k]).join('; ')+'.':'Leave the main finger holes and register key open. Support the instrument without pressing a sound-changing key.',
          'Leave the other finger-operated holes/keys released. Left hand is nearest the mouthpiece; fingers 1, 2 and 3 mean index, middle and ring. Connected key cups may move automatically.'];
        if(context==='virtual'&&instrument==='clarinet')steps.push(keys.length?'In Advanced fingering keys mode, hold '+keys.map(k=>clarinetKeys[k]).join(' + ')+'. These shortcuts only apply in that mode.':'In the game, hold the mouthpiece for open G4, or use G in Easy notes mode.');
        if(context==='virtual'&&instrument==='flute')steps.push('These describe acoustic fingerings. The game’s Easy notes mode uses C–B in octave 5 and W toggles octave 6; not every acoustic fingering is modeled.');
        return reply(lesson.name+' · '+(instrument==='clarinet'?'Written ':'')+name+' fingering',steps,'This is a basic fingering, not the only possible choice. Ask a teacher to check your hand position.',{fingering:keys.slice(),writtenMidi:midi,soundingMidi:midi-(instrument==='clarinet'?2:0),sources:[reference]});
      }
      if(instrument==='piano'){
        if(note.midi<21||note.midi>108)return unsure('That note is outside a standard 88-key piano (A0–C8).');
        return reply('Piano · '+note.label,[note.label+' is '+(note.accidental?'the key '+(note.accidental==='#'?'one semitone above ':'one semitone below ')+note.letter+note.octave+'.':'a white key. C is just left of a group of two black keys; F is just left of a group of three.'),'Middle C is C4. Count octaves from there; the same letter in the next octave has double the frequency.','Choose a finger based on your hand and the surrounding phrase. There is no single correct finger for an isolated key.'],'For a specific passage, ask a teacher to help choose a comfortable fingering.',{writtenMidi:note.midi,soundingMidi:note.midi});
      }
      if(instrument==='guitar'){
        const strings=[['low E',40],['A',45],['D',50],['G',55],['B',59],['high E',64]];
        const targetMidi=note.midi-(/\bwritten\b/.test(q)?12:0);
        const named=q.match(/\b(low e|high e|[adgb]) string\b/);
        if(/\be string\b/.test(q)&&!named)return unsure('Do you mean the low E2 string or the high E4 string?');
        const positions=strings.filter(([s])=>!named||s.toLowerCase()===named[1]).map(([s,open])=>({s,fret:targetMidi-open})).filter(p=>p.fret>=0&&p.fret<=20).sort((a,b)=>a.fret-b.fret);
        if(!positions.length)return unsure('That pitch is not available in the supported first 20 frets on the requested string in standard tuning. Check the octave or tuning.');
        return reply('Guitar · '+note.label,positions.slice(0,3).map(p=>p.fret===0?'Play the '+p.s+' string open.':'Play fret '+p.fret+' on the '+p.s+' string.').concat('These are alternatives for one note, not a chord. Press just behind the fret; each fret raises pitch by one semitone.'),'Sounding pitch: '+pitchName(targetMidi)+'. Guitar notation is written one octave higher. Standard tuning is E2 A2 D3 G3 B3 E4; finger numbers depend on the phrase.',{writtenMidi:targetMidi+12,soundingMidi:targetMidi,positions:positions.slice(0,3),sources:[sources.guitar]});
      }
      const string=q.match(/\b([gdae]) string\b/);
      if(!string)return unsure('Which violin string (G3, D4, A4 or E5) and hand position? The same note can have different fingerings on different strings.');
      if(/\b(?:second|third|fourth|higher|2nd|3rd|4th) position\b/.test(q))return unsure('I only have verified beginner first-position guidance here. Ask your violin teacher for the requested higher position.');
      const open={g:55,d:62,a:69,e:76}[string[1]],offset=note.midi-open;
      const fingers={0:'0 (open string)',1:'low 1',2:'1',3:'low 2',4:'high 2',5:'3',6:'high 3',7:'4'};
      if(!Object.hasOwn(fingers,offset))return unsure('That note is outside this beginner first-position pattern on the selected string. Check the octave or ask a teacher about a different position.');
      return reply('Violin · '+note.label+' on '+string[1].toUpperCase(),['In first position, use finger '+fingers[offset]+' on the '+string[1].toUpperCase()+' string.','The note is '+offset+' semitones above the open string. There are no frets; listen carefully and use a tuner or teacher to check intonation.'],'0 means open; 1 index, 2 middle, 3 ring, 4 little finger. Low/high describe finger spacing within first position.',{writtenMidi:note.midi,soundingMidi:note.midi,string:string[1].toUpperCase(),offset,finger:fingers[offset],sources:[sources.violin]});
    }
    if(intent==='technique'||(intent==='start'&&context==='real'))return reply(lesson.name+' · Playing technique',technique[instrument],'Move gently and stop if anything hurts. A teacher can check your setup in person.',{offerPractice:false,sources:sources[instrument]?[sources[instrument]]:[]});
    if(intent==='practice')return reply(lesson.name+' · Practice routine',[
      'Choose one small goal, such as an even pulse or two comfortable notes. Start slowly enough to stay relaxed.',
      'Clap or count the rhythm first, then play a short phrase. Use a slow metronome and increase speed only when the phrase feels comfortable.',
      'Take regular breaks. If you feel pain, strain or discomfort, stop and rest; tell a parent or teacher and seek healthcare advice if it persists.'
    ],context==='virtual'?'In the game, try Free Play first, then use Rhythm Mode’s practice speed.':'A few focused, comfortable attempts are more useful than forcing a long session.',{sources:[sources.health]});
    if(intent==='definition')return reply(lesson.name,[definitions[instrument]],'I can also help with beginner technique or a specific note.');
    if(intent==='alphabet')return reply('The musical alphabet',['The seven note letters are A, B, C, D, E, F and G; then they repeat.','Starting on C gives C D E F G A B C. Sharps and flats alter these letter names.']);
    if(intent==='start')return reply(lesson.name+' · First steps',lesson.start,'These steps are for the virtual game. Choose Real instrument above for acoustic technique.',{context:'virtual'});
    if(intent==='harmony')return unsure('Do you mean the major/minor scale or the chord? Name which one so I can give the right notes.');
    if(!facts[intent])return unsure('I do not have a confident answer yet. Tell me the instrument, whether it is real or virtual, and the note or task. I can help with beginner fingering, technique, practice and music theory.');
    if(intent==='transposition'&&instrument==='clarinet'&&note&&note.octave!==null){
      const fromConcert=/\bconcert\s+(?:(?:pitch|note)\s+)?[a-g](?=[0-8\s#b]|$)/.test(q),written=note.midi+(fromConcert?2:0);
      return reply('B-flat clarinet transposition',['Written '+pitchName(written)+' sounds concert '+pitchName(written-2)+'.','A B-flat clarinet sounds two semitones below its written pitch.'],'Include “written” or “concert” when asking for a fingering.',{writtenMidi:written,soundingMidi:written-2,sources:[sources.theory]});
    }
    if(intent==='transposition'&&instrument!=='clarinet')return reply('Concert pitch',[instrument==='guitar'?'Guitar notation normally sounds one octave below its written pitch.':instrument==='drums'?'Drum-kit notation identifies kit parts rather than a transposing melody.':'Piano, concert flute and violin normally sound at their written pitch.'],'For B-flat clarinet, written notes sound two semitones lower.',{sources:[sources.theory]});
    if((intent==='chord'||intent==='scale')&&/\b(?:diminished|augmented|dominant|seventh|7th|ninth|9th|harmonic|melodic|pentatonic|dorian|lydian|inversion)\b/.test(q))return unsure('I can explain basic major/minor triads and major/natural-minor scales, but I do not have a checked answer for that chord type, scale or inversion yet.');
    const named=q.match(/\b([a-g])\s*(#|b|sharp|flat)?\s+(major|minor)\b/);
    if(named&&(intent==='chord'||intent==='scale')){
      const letter=named[1].toUpperCase(),a=({sharp:'#',flat:'b'}[named[2]]||named[2]||''),minor=named[3]==='minor',rootPitch=naturalPitch[letter]+(a==='#'?1:a==='b'?-1:0);
      const intervals=intent==='chord'?(minor?[0,3,7]:[0,4,7]):(minor?[0,2,3,5,7,8,10,12]:[0,2,4,5,7,9,11,12]);
      const offsets=intent==='chord'?[0,2,4]:[0,1,2,3,4,5,6,7],letters='CDEFGAB';
      const notes=intervals.map((s,i)=>{const l=letters[(letters.indexOf(letter)+offsets[i])%7],delta=((rootPitch+s-naturalPitch[l]+18)%12)-6;return l+(delta>0?'♯'.repeat(delta):'♭'.repeat(-delta))});
      return reply(letter+a+' '+(minor?(intent==='scale'?'natural minor':'minor'):'major')+' '+intent,['The notes are '+notes.join(' – ')+'.',intent==='chord'?'A triad has a root, third and fifth. Try the notes separately, or together on a piano.':'Play in order, then reverse. Keep a steady, comfortable pace.'],'On B-flat clarinet these names are written pitches unless concert pitch is specified.',{sources:[sources.theory]});
    }
    const lengths={whole:4,half:2,quarter:1,eighth:.5,sixteenth:.25,'thirty second':.125,crotchet:1,quaver:.5,minim:2,semibreve:4};
    if(['dots','duration','rests'].includes(intent)){
      const kind=Object.keys(lengths).find(k=>new RegExp('\\b'+k+'\\b').test(q));
      if(kind){
        const dots=/double dotted|two dots/.test(q)?2:/dotted|\bdot\b/.test(q)?1:0,triplet=/triplet/.test(q),duration=lengths[kind]*([1,1.5,1.75][dots])*(triplet?2/3:1);
        const isRest=/\brests?\b/.test(q),text=(dots===2?'Double-dotted ':dots?'Dotted ':'')+kind+(isRest?' rest':' note')+(triplet?' in a triplet':'');
        return reply(facts[intent].title,[text+' lasts '+Number(duration.toFixed(6))+' beats when one quarter note is one beat.',isRest?'Count the duration in silence.':'Count steadily through its full length.',...(dots?['One dot adds half the base length; two add half plus a quarter.']:[])],'The beat unit depends on the meter: in 6/8, a dotted quarter commonly forms one compound beat.',{duration,sources:[sources.theory]});
      }
      if(/triplet|three.*(?:notes|eighths).*(?:space|time).*two/.test(q))return reply('Triplets',['An ordinary triplet divides the time for two notes of a value into three equal notes.','Three eighth-note triplets together last one quarter-note beat.'],'Keep all three parts evenly spaced.',{sources:[sources.theory]});
    }
    if(intent==='meter'){
      const meter=q.match(/\b(\d+)\s*\/\s*(2|4|8|16)\b/);
      if(meter){const n=Number(meter[1]),d=Number(meter[2]),unit={2:'half',4:'quarter',8:'eighth',16:'sixteenth'}[d];
        if(!['2/4','3/4','4/4','2/2','3/8','6/8','9/8','12/8'].includes(n+'/'+d))return unsure('That meter needs a grouping choice. Ask your teacher how the beats are grouped; I will not assume one from the top number alone.');
        return reply('Time signatures',[`${n}/${d} contains ${n} ${unit}-note units in each complete measure.`,d===8&&n>=6?`It is usually grouped into ${n/3} dotted-quarter beats, each containing three eighth notes.`:`Count ${n} steady ${unit}-note beats in each measure.`],'A pickup measure can be shorter.',{sources:[sources.theory]});}
    }
    if(intent==='dynamics')return reply('Musical dynamics',['pp means very soft; p soft; mp moderately soft; mf moderately loud; f (forte) loud; ff very loud.','Crescendo means gradually louder. Diminuendo or decrescendo means gradually softer.'],'Loud does not mean strained. Keep headphone and acoustic sound levels comfortable.',{sources:[sources.theory]});
    return reply(facts[intent].title,facts[intent].answer,'Try the idea slowly in Free Play or Create Music. Ask for a specific example if you need one.',{sources:[sources.theory]});
  };
}
const api={pitchName,createTeacher,interpretQuestion,parseNote,clarinetFingerings,fluteFingerings,clarinetKeyName:key=>fingerNames[key]};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.InstrumentTeacher=api;
})(globalThis);
