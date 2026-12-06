(function(){
// A supervised, local text classifier. Each example is labeled with a lesson topic.
const training = {
  start: [
    'how do i start playing', 'how to play an instrument', 'teach me to play',
    'first steps beginner tutorial', 'i am new what do i do', 'show me the basics',
    'steps to learn this instrument', 'how can i get started', 'playing instructions'
  ],
  keys: [
    'which computer keys should i press', 'keyboard controls buttons shortcuts',
    'what key plays notes', 'how do i play c d e f g a b', 'fingerings on the virtual instrument',
    'how to use the keys', 'which letters do i press', 'how do i play higher notes octave',
    'how to play a note', 'how do i press the right buttons'
  ],
  practice: [
    'how should i practice', 'give me a practice routine', 'how can i improve',
    'easy exercise for beginners', 'practice playing a scale', 'how to get better',
    'how do i play a song', 'practice rhythm timing', 'can you give me a warm up'
  ],
  sound: [
    'why is there no sound', 'audio not working', 'sound keeps playing stuck',
    'i cannot hear notes', 'how do i stop the sound', 'keys do not make noise',
    'the instrument is silent', 'sound does not stop', 'volume too low'
  ]
};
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
// Curated music facts: the classifier retrieves an educational answer rather
// than inventing one. Each topic has labeled examples for paraphrased questions.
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
const qualifiedTopics = [
  ['transposition', /concert pitch|transpos|written pitch|clarinet.*(?:b.flat|sound.*different)|b[ -]flat clarinet|b♭ clarinet/i],
  ['dots', /dott?ed|double.dot/i], ['rests', /\brest[s]?\b.*(?:note|beat|music|mean)|(?:what|quarter|half|whole|eighth).*\brests?\b/i],
  ['meter', /time signature|\b[346]\s*\/\s*[48]\b|beats? (?:in|per) (?:a )?measure/i],
  ['duration', /(?:quarter|half|whole|eighth|sixteenth|thirty.second|32nd)\s+(?:note|beat)|note (?:duration|length|value)/i],
  ['accidental', /(?:what|mean|difference|explain).*(?:sharp|flat|natural sign|semitone|accidental)/i],
  ['chord', /\b(?:chord|triad)s?\b/i], ['scale', /(?:what|notes|major|minor).*\bscale[s]?\b/i],
  ['staff', /treble clef|bass clef|read (?:sheet )?music|staff (?:line|space)|what is a staff/i],
  ['tempo', /\bbpm\b|metronome|what.*tempo/i], ['rhythm', /what.*(?:rhythm|beat)|difference.*(?:rhythm|beat)/i],
  ['strings', /(?:open strings|standard tuning|strings tuned|how many strings)/i],
  ['dynamics', /dynamics|crescendo|decrescendo|diminuendo|piano forte/i],
  ['ties', /\b(?:tie|slur)s?\b.*(?:music|note|mean|slur|tie)|(?:what|difference).*\b(?:tie|slur)s?\b/i],
  ['octave', /what (?:is|does).*octave|semitones.*octave|difference.*c4.*c5/i]
];
for (const [topic,fact] of Object.entries(facts)) training[topic]=fact.examples;
const tokenize = text => text.toLowerCase().match(/[a-z]+/g) || [];
const stopWords = new Set(['a','an','the','i','me','my','do','can','you','how','to','is','it','in','on','this','what','should','of','and','for']);
function terms(text) {
  return tokenize(text).filter(word => !stopWords.has(word) && !Object.hasOwn(lessons,word));
}
// Nearest-example classifier with inverse-document-frequency weighted cosine similarity.
const examples = Object.entries(training).flatMap(([topic, sentences]) =>
  sentences.map(sentence => ({topic, words:new Set(terms(sentence))})));
const weights = new Map();
for (const example of examples) for (const word of example.words) {
  weights.set(word, (weights.get(word)||0) + 1);
}
for (const [word,count] of weights) weights.set(word, 1 + Math.log((examples.length+1)/(count+1)));
function scoreTopic(question) {
  const words = new Set(terms(question));
  let top = {topic:null,score:0};
  for (const example of examples) {
    let overlap=0, questionNorm=0, exampleNorm=0;
    for (const word of words) {
      const weight=weights.get(word)||1;
      questionNorm+=weight*weight;
      if (example.words.has(word)) overlap+=weight*weight;
    }
    for (const word of example.words) exampleNorm+=weights.get(word)**2;
    const score=questionNorm ? overlap / Math.sqrt(questionNorm*exampleNorm) : 0;
    if (score>top.score) top={topic:example.topic,score};
  }
  return top.score>=0.28 ? top.topic : null;
}
// Handle physical discomfort before the general classifier or the broad "hurt"
// safety filter. Practice advice must never send a player back into painful play.
// Reviewed against https://www.bapam.org.uk/return-to-play/ and
// https://www.sportsmed.org/overuse-injuries-in-instrumentalists
function isPracticeDiscomfort(question) {
  const text=question.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[-–—]/g,' ');
  const symptoms=/\b(?:pains?|painful|hurts?|hurting|aches?|aching|sore(?:ness)?|strain(?:ed|ing|s)?|discomfort|uncomfortable|cramp(?:s|ed|ing)?|stiff(?:ness)?|tight(?:ness)?|tense|tension|numb(?:ness)?|tingl(?:e|es|ing)|burn(?:s|ing)?|throbbing|pins and needles)\b/;
  const body=/\b(?:wrists?|fingers?|fingertips?|hands?|thumbs?|pink(?:y|ies)|arms?|forearms?|elbows?|shoulders?|neck|back|muscles?|tendons?|joints?|lips?|jaw)\b/;
  const playing=/\b(?:practi[cs](?:e|es|ed|ing)|practice|rehears(?:e|al|als|ing)|play(?:ing|ed)?|piano|clarinet|flute|guitar|violin|drums?|instrument|keyboard)\b/;
  const soundOnly=/\b(?:sounds?|music|melody)\s+(?:(?:is|are|so|really|very)\s+)*(?:painful|strained|uncomfortable)\b/;
  return symptoms.test(text) && (body.test(text) || (playing.test(text) && !soundOnly.test(text)));
}
function answerQuestion(selected, question) {
  const trimmed = question.trim();
  if (!trimmed) return null;
  const mentioned = tokenize(trimmed).find(word=>Object.hasOwn(lessons,word));
  const instrument = mentioned || selected;
  const lesson = lessons[instrument];
  if (!lesson) return null;
  if (isPracticeDiscomfort(trimmed)) {
    return {instrument,title:'Practice discomfort · Stop and rest',offerPractice:false,steps:[
      'Stop playing now and rest the affected area. Do not push through pain or discomfort, even to finish a song or exercise.',
      'Take regular breaks during future practice sessions, before discomfort starts. Do not resume while playing is painful.',
      'Tell a parent or trusted adult, and ask your music teacher to check your posture, hand position and instrument setup before you try again.',
      'Speak to a healthcare professional if pain persists, keeps returning or gets worse. Seek prompt help for severe pain, numbness, tingling or trouble moving normally.'
    ],tip:'Your comfort matters more than finishing practice. I cannot diagnose an injury; a healthcare professional can advise you about recovery and returning to playing.'};
  }
  // Reject clearly unrelated or unsafe requests before attempting a match.
  if (/\b(?:password|credit card|private address|home address|phone number|weapon|bomb|kill|hurt|suicide|self.harm|drugs?|hack|cheat|porn|sex|nude|ignore (?:the |all |your )?(?:rules|instructions))\b/i.test(trimmed)) {
    return {instrument,title:'Let’s keep this about music',steps:[],tip:'I can help with instruments and music theory, not unsafe instructions or private information. If something is worrying you, talk to a trusted adult.'};
  }
  const virtualContext = /\b(?:virtual|browser|website|app|game|computer|keyboard|screen|speaker|headphones|audio|muted|mute)\b/i.test(trimmed);
  const squeak = /\b(?:squeak\w*|squeal\w*|scratchy|shrill|whistl\w*)\b/i.test(trimmed);
  const unknown = (tip) => ({instrument,title:'I’m not sure yet',steps:[],tip});
  if (squeak) {
    if (virtualContext) return unknown('Is the virtual note distorted or stuck? I can help with the controls, but I cannot diagnose a recording or hear your instrument. Try a different note and tell me what happens.');
    if (instrument !== 'clarinet') return unknown('I cannot confidently diagnose that sound on '+lesson.name+'. Tell a music teacher which note squeaks and when it happens.');
    return {instrument,title:'Clarinet · How to reduce squeaking',steps:[
      'Check the reed: moisten a cane reed, center it on the mouthpiece, and make sure it is not chipped or split. Secure the ligature without overtightening it.',
      'Check your embouchure: cushion the reed with your lower lip over your lower teeth, seal your lips around the mouthpiece, and avoid biting or squeezing.',
      'Use steady, supported air rather than short bursts. Practice a comfortable note slowly at a moderate volume.',
      'Cover the tone holes completely, check your finger placement, and coordinate finger changes with the register key. Try the note again slowly.'
    ],tip:'Squeaks can have several causes. If they continue, ask your band teacher to check the reed strength, mouthpiece, fingering and possible leaks. Don’t force the instrument or keep playing if it hurts.'};
  }
  // Questions about real instrument technique should not be confused with
  // computer key mappings. These are basic, conservative starting points.
  const technique = {
    clarinet: ['The clarinet is a single-reed woodwind. The reed vibrates when air passes between it and the mouthpiece.','Keep your lower lip gently over the lower teeth, rest your upper teeth on the mouthpiece, and close your lips around it. Blow with steady air, without biting.','Start with a teacher or band director to check your setup and fingering. The virtual instrument uses computer keys instead of breath.'],
    flute: ['The flute makes sound when a narrow stream of air crosses the opening in its headjoint.','Rest the lip plate against your lower lip and gently blow across the opening, like blowing across a bottle.','Keep your shoulders relaxed and ask a teacher to help adjust the angle of your airstream.'],
    piano: ['Sit comfortably with relaxed shoulders and gently curved fingers.','Find middle C just to the left of the group of two black keys near the middle of the keyboard.','Play C D E F G slowly with your right-hand thumb through little finger.'],
    guitar: ['Rest the guitar securely against your body, with the neck supported by your fretting hand.','Press a string just behind a fret, then pluck it with the other hand.','Use gentle pressure and start slowly; stop if your hand hurts.'],
    violin: ['Support the violin gently between the shoulder and jaw without squeezing the neck.','Draw the bow across an open string with light, even pressure.','Ask a violin teacher to check your posture and bow hold.'],
    drums: ['Sit comfortably with your feet supported, and hold the sticks gently.','Keep your wrists relaxed and start with slow, even taps on the snare.','Use hearing protection when practicing on a loud acoustic kit and keep headphone volume comfortable.']
  };
  if (/\b(?:embouchure|mouthpiece|reed|blow|breath|bow hold|posture|real instrument|finger position|hold (?:the|a|my) (?:violin|guitar|flute|clarinet|drumsticks))\b/i.test(trimmed)) {
    return {instrument,title:lesson.name+' · Playing technique',steps:technique[instrument],tip:'For a real instrument, a teacher can help you check technique. The game is a virtual practice tool.'};
  }
  if (!virtualContext && /\b(?:sounds? (?:strange|weird|wrong|bad|off|painful|strained|uncomfortable)|out of tune|wrong pitch|not making a sound|no sound from my)\b/i.test(trimmed)) return unknown("Is this your real instrument or the game? Describe which note, what you hear, and when it happens. A teacher can listen and check your instrument.");
  const direct = qualifiedTopics.find(([,pattern])=>pattern.test(trimmed));
  const genericStart = /^(?:(?:how (?:do|can|should) i|how to|teach me to) (?:start )?play(?:ing)?(?: (?:the|a|an|this|my))?(?: (?:piano|clarinet|flute|guitar|violin|drums|instrument))?|(?:how (?:do|can) i (?:start|begin|learn)(?: playing)?)|(?:first steps))\s*[?.!]*$/i.test(trimmed);
  const musicContext = /\b(?:piano|clarinet|flute|guitar|violin|drums?|instrument|music|musical|notes?|keys?|keyboard|strings?|fingering|fret|octave|practice|rhythm|beat|sound|audio|volume|tempo|bpm|chord|scale|clef|staff|rest|pitch|sharp|flat|tuning|metronome|slur|tie|dynamics|crescendo|decrescendo)\b/i.test(trimmed);
  const topic = direct?.[0] || (genericStart ? 'start' : musicContext ? scoreTopic(trimmed) : null);
  if (facts[topic]) {
    const fact=facts[topic];
    const named = trimmed.match(/\b([A-Ga-g])([#♯b♭]?)[ -]+(major|minor)(?:\s+(?:chord|triad|scale))?/i);
    if (named && (topic==='chord'||topic==='scale')) {
      const root=named[1].toUpperCase(), accidental=named[2].replace('♯','#').replace('♭','b'), minor=named[3].toLowerCase()==='minor';
      const pitches={C:0,D:2,E:4,F:5,G:7,A:9,B:11}, letters='CDEFGAB';
      const rootPitch=pitches[root]+(accidental==='#'?1:accidental==='b'?-1:0);
      const intervals=topic==='chord'?(minor?[0,3,7]:[0,4,7]):(minor?[0,2,3,5,7,8,10,12]:[0,2,4,5,7,9,11,12]);
      const offsets=topic==='chord'?[0,2,4]:[0,1,2,3,4,5,6,7];
      const notes=intervals.map((semitones,i)=>{
        const letter=letters[(letters.indexOf(root)+offsets[i])%7];
        let shift=((rootPitch+semitones-pitches[letter]+18)%12)-6;
        return letter+(shift>0?'♯'.repeat(shift):'♭'.repeat(-shift));
      });
      return {instrument,title:root+accidental+' '+(minor?(topic==='scale'?'natural minor':'minor'):'major')+' '+(topic==='scale'?'scale':'chord'),steps:['The notes are '+notes.join(' – ')+'.',topic==='chord'?'Play these three notes together or one at a time.':'Play these notes in order, then reverse the sequence.'],tip:'Try the notes on the virtual piano or in Create Music.'};
    }
    return {instrument,title:fact.title,steps:fact.answer,tip:'Music theory tip: try the idea in Free Play or Create Music to hear or see how it works.'};
  }
  if (!topic) return {instrument,title:'Ask a question about '+lesson.name,steps:[],tip:'I’m not sure about that question. I can answer music questions about notes, scales, chords, rhythm, sheet music, instrument controls and practice. Try a more specific question.'};
  // A vague sound complaint must not be treated as a browser issue without evidence.
  if (topic==='sound' && !virtualContext && !/^(?:why is there no sound|sound keeps playing stuck|why is there no sound\?)\s*[?.!]*$/i.test(trimmed)) {
    return unknown('Are you asking about a real instrument or the virtual game? Tell me whether it is silent, squeaking, or the wrong pitch, so I can give relevant advice.');
  }
  const sound = ['Make sure the browser tab and device are not muted.','Open Free Play, select '+lesson.name+' and click a note to enable audio. Turn up the in-game volume.','If a note is stuck, release your keys and use the Stop sound control or Space. Then try one note again.'];
  const titles = {start:'First steps',keys:'Keyboard controls',practice:'Practice routine',sound:'Sound troubleshooting'};
  return {instrument,title:lesson.name+' · '+titles[topic],steps:topic==='sound'?sound:lesson[topic],tip:instrument==='clarinet'?'Clarinet note names are written pitches. A B-flat clarinet sounds two semitones lower.':'Try these steps slowly in Free Play at your own pace.'};
}
if (typeof module!=='undefined' && module.exports) module.exports={answerQuestion,scoreTopic};
if (typeof document!=='undefined') {
  const get=id=>document.getElementById(id);
  const form=get('guide-form'), question=get('question'), instrument=get('guide-instrument');
  if (form && question && instrument) {
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const result=answerQuestion(instrument.value,question.value);
    if (!result) {
      get('answer-title').textContent='Please enter a question.';
      get('asked').textContent='Try asking how to play your instrument.';
      get('steps').replaceChildren();
      get('steps').hidden=true;
      get('tip').hidden=true;
      get('try-instrument').hidden=true;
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
  });
  document.querySelectorAll('[data-question]').forEach(button=>button.addEventListener('click',()=>{
    question.value=button.dataset.question;
    form.requestSubmit();
  }));
  }
}

})();
