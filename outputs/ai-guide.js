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
function answerQuestion(selected, question) {
  const trimmed = question.trim();
  if (!trimmed) return null;
  const mentioned = tokenize(trimmed).find(word=>Object.hasOwn(lessons,word));
  const instrument = mentioned || selected;
  const lesson = lessons[instrument];
  if (!lesson) return null;
  const topic = scoreTopic(trimmed);
  if (!topic) return {instrument,title:'Ask a question about '+lesson.name,steps:[],tip:'Try asking how to get started, which keys to press, how to practice, or how to fix sound.'};
  const sound = ['Make sure the browser tab and device are not muted.','Open Free Play, select '+lesson.name+' and click a note to enable audio. Turn up the in-game volume.','If a note is stuck, release your keys and use the Stop sound control or Space. Then try one note again.'];
  const titles = {start:'First steps',keys:'Keyboard controls',practice:'Practice routine',sound:'Sound troubleshooting'};
  return {instrument,title:lesson.name+' · '+titles[topic],steps:topic==='sound'?sound:lesson[topic],tip:instrument==='clarinet'?'Clarinet note names are written pitches. A B-flat clarinet sounds two semitones lower.':'Try these steps slowly in Free Play at your own pace.'};
}
if (typeof module!=='undefined' && module.exports) module.exports={answerQuestion,scoreTopic};
if (typeof document!=='undefined') {
  const get=id=>document.getElementById(id);
  const form=get('guide-form'), question=get('question'), instrument=get('guide-instrument');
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
    get('try-instrument').hidden=!result.steps.length;
  });
  document.querySelectorAll('[data-question]').forEach(button=>button.addEventListener('click',()=>{
    question.value=button.dataset.question;
    form.requestSubmit();
  }));
}
