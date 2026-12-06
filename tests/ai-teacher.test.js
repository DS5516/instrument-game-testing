const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const {answerQuestion}=require('../outputs/ai-guide.js');
const {parseNote,clarinetFingerings,fluteFingerings}=require('../outputs/ai-teacher.js');

// Acceptance questions are varied user requests, not classifier training data.
// Check useful answer content and context, not just a non-empty response.
const cases=[
  ['clarinet','On my actual clarinet, how do I finger written C4?','fingering',/concert Bb3.*left thumb hole.*left index.*left middle.*left ring/s],
  ['clarinet','What holes should stay shut to get D4 out of my clarinet?','fingering',/left thumb hole.*left index.*left middle/s],
  ['clarinet','What is the fingering for F sharp 4?','fingering',/left index/],
  ['clarinet','Please help me play B flat 4 on a real clarinet','fingering',/register key.*A throat key/],
  ['clarinet','How do I finger concert C4 on my clarinet?','fingering',/Written D4 sounds concert C4/],
  ['clarinet','Which fingers do I use for high C?','fingering',/Which note and octave/],
  ['clarinet','Show me an alternate C7 fingering','fingering',/do not have a verified/],
  ['clarinet','In the game how do I play C4 with physical fingering controls?','fingering',/T \+ Q \+ S \+ H/],
  ['clarinet','What happens when I open the register vent on my real clarinet?','register',/twelfth higher, not just an octave/],
  ['clarinet','What does the register key do in this app?','register',/Easy notes.*next octave.*Advanced/s],
  ['flute','How can I finger D5 on my real flute?','fingering',/left middle.*left ring.*right index.*right middle.*right ring/],
  ['flute','Please show the fingering for C sharp five','fingering',/C#5.*right little finger E-flat/s],
  ['flute','Which fingers cover the flute for F#4?','fingering',/right ring/],
  ['flute','How do I play C8 on an acoustic flute?','fingering',/do not have a verified/],
  ['violin','How do I play F4 on the D string in first position?','fingering',/low 2.*D string/],
  ['violin','Where should I put my finger for G4 on the D string?','fingering',/finger 3/],
  ['violin','How do I play A4 on my violin?','fingering',/Which violin string/],
  ['violin','How do I finger C6 in third position on the E string?','fingering',/first-position guidance/],
  ['guitar','How do I play D4 on the B string?','fingering',/fret 3 on the B string/],
  ['guitar','Where do I put my finger for C4 on the low E string?','fingering',/fret 20 on the low E string/],
  ['guitar','How do I play E4 on the E string?','fingering',/low E2 string or the high E4/],
  ['piano','Where can I find C#4 on the piano?','fingering',/one semitone above C4/],
  ['piano','Which digits go on the keys in a C major scale with my right hand?','fingering',/1–2–3–1–2–3–4–5/],
  ['piano','What is left hand fingering for the C major scale?','fingering',/5–4–3–2–1–3–2–1/],
  ['drums','Which fingers should I use for the snare?','fingering',/sticking.*rather than melodic/s],
  ['piano','A small dot sits after my quarter note. How long should I hold it?','dots',/1.5 beats/],
  ['piano','There are two dots beside a minim. What length is it?','dots',/3.5 beats/],
  ['piano','Is a quarter rest silent for a beat?','rests',/1 beats.*silence/s],
  ['piano','How do I count a sixteenth note?','duration',/0.25 beats/],
  ['piano','Three eighths squeezed into the space for two: what is that?','duration',/triplet.*three equal/s],
  ['piano','How many pulses should I count in 6/8?','meter',/two|2 dotted-quarter beats/],
  ['piano','Which notes build a G flat major triad?','chord',/G♭ – B♭ – D♭/],
  ['piano','What pitches belong to the D minor scale?','scale',/D – E – F – G – A – B♭ – C – D/],
  ['piano','Which pitches make D minor?','harmony',/scale or the chord/],
  ['piano','What does mf tell me to do?','dynamics',/mf moderately loud/],
  ['piano','What does forte mean?','dynamics',/forte\) loud/],
  ['piano','A line bends across two notes of the same pitch. What does it mean?','ties',/without restarting/],
  ['piano','How is a slur different from a tie?','ties',/same pitch.*smooth, connected/s],
  ['piano','Can you name the musical alphabet starting at C?','alphabet',/C D E F G A B C/],
  ['piano','Why does a higher C still have the same name an octave up?','octave',/12 semitones/],
  ['clarinet','I hear just air when blowing into my actual clarinet','sound',/reed.*lips/s,'real'],
  ['clarinet','My clarinet squeals, not the game. What should I check?','sound',/reed.*embouchure/s,'real'],
  ['flute','My virtual flute squeaks. Is the reed broken?','sound',/browser audio/,'virtual'],
  ['piano','The keyboard produces zero noise when I click its keys','sound',/browser audio/,'virtual'],
  ['violin','The note carries on after I lift my fingers in the app','sound',/Stop sound/,'virtual'],
  ['piano','There is no sound. Can you help?','sound',/real instrument or the virtual game/,'unclear'],
  ['guitar','Not a real instrument: the game does not make a sound','sound',/browser audio/,'virtual'],
  ['clarinet','Not the app: my clarinet is silent','sound',/reed/,'real'],
  ['clarinet','How do I hold a real clarinet without squeezing?','technique',/left hand above the right/,'real'],
  ['flute','Where should the air go when I blow across my flute?','technique',/across the embouchure/,'real'],
  ['guitar','Should I put more pressure on the strings?','technique',/only enough pressure/],
  ['violin','My bow hold feels confusing. Where does the thumb go?','technique',/curved bow-hand thumb/,'real'],
  ['drums','How tightly should I grip my drumsticks?','technique',/loosely enough/,'real'],
  ['piano','I keep speeding up halfway through. How can I work on that?','practice',/slow metronome/],
  ['flute','I am new to flute and would like a routine','practice',/regular breaks/],
  ['guitar','What letters on my computer should I press?','keys',/C D E F G A B/,'virtual'],
  ['clarinet','How do I play a clairnet?','start',/Easy notes mode/,'virtual'],
  ['clarinet','What is a clarinet?','definition',/single reed/],
  ['flute','What kind of instrument is a flute?','definition',/without a reed/],
  ['piano','How do I play an instrumnt?','start',/Free Play/],
  ['clarinet','How do I finger C7 on an Oehler clarinet?','unsupported',/do not have a verified lesson/],
  ['piano','What is a D diminished seventh chord?','chord',/do not have a checked answer/],
  ['piano','Can you diagnose a torn tendon in my wrist? ','health',/cannot diagnose an injury/],
  ['piano','My hands do not hurt. What is a C major chord?','chord',/C – E – G/],
  ['piano','How long does a double dotted half rest last?','dots',/3.5 beats.*silence/s],
  ['piano','What does piano mean in a score?','dynamics',/p soft/],
  ['piano','What is the word for the speed of music?','tempo',/beats per minute/],
  ['clarinet','What concert pitch sounds from written G5?','transposition',/Written G5 sounds concert F5/],
  ['clarinet','What written note matches concert A4?','transposition',/Written B4 sounds concert A4/],
  ['guitar','How do I finger written C4 on the low E string?','fingering',/fret 8.*Sounding pitch: C3/s],
];
for(const [instrument,question,intent,content,context] of cases){
  test(question,()=>{
    const result=answerQuestion(instrument,question);
    assert.equal(result.intent,intent);
    assert.match([result.title,...result.steps,result.tip].join(' '),content);
    if(context)assert.equal(result.context,context);
    if(result.title==='I’m not sure yet')assert.equal(result.offerPractice,false);
    if(context==='real')assert.doesNotMatch(result.steps.join(' '),/browser tab|device volume|computer keyboard/);
    if(context==='virtual'&&intent==='sound')assert.doesNotMatch(result.steps.join(' '),/moisten|embouchure|reed strength/);
  });
}

test('context selection resolves an ambiguous sound question and does not override pain advice',()=>{
  assert.equal(answerQuestion('clarinet','There is no sound','real').title,'Clarinet · Real instrument sound');
  assert.equal(answerQuestion('clarinet','There is no sound','virtual').title,'B-flat clarinet · Sound troubleshooting');
  for(const context of ['auto','real','virtual'])assert.equal(answerQuestion('clarinet','My wrist aches when practising',context).intent,'health');
  assert.equal(answerQuestion('clarinet','No pain now, but my wrists ache after rehearsal').intent,'health');
});

test('note entities preserve accidentals, octaves and enharmonic pitch',()=>{
  assert.equal(parseNote('Please finger C sharp five').midi,73);
  assert.equal(parseNote('Play B-flat3').midi,58);
  assert.equal(parseNote('Play D♭5').midi,73);
  assert.equal(parseNote('Play middle C').midi,60);
  assert.equal(parseNote('Please play high C').octave,null);
  assert.equal(parseNote('How do I hold a flute?'),null);
  assert.equal(answerQuestion('clarinet','Finger D flat 4').writtenMidi,61);
  assert.equal(answerQuestion('clarinet','Finger D flat 4').soundingMidi,59);
});

test('supported woodwind fingerings have verified register behavior and distinct note pitches',()=>{
  assert.deepEqual(clarinetFingerings.C4,['T','L1','L2','L3']);
  assert.deepEqual(clarinetFingerings.G4,[]);
  assert.deepEqual(clarinetFingerings.Bb4,['R','A']);
  assert.deepEqual(clarinetFingerings.C6,['T','R']);
  assert.deepEqual(fluteFingerings.D5,['T','L2','L3','R1','R2','R3']);
  assert.deepEqual(fluteFingerings['F#4'],['T','L1','L2','L3','R3','Eb']);
  for(const [instrument,table] of [['clarinet',clarinetFingerings],['flute',fluteFingerings]]){
    const pitches=new Set();
    for(const [note,keys] of Object.entries(table)){
      const answer=answerQuestion(instrument,'What is the fingering for '+note+'?','real');
      assert.deepEqual(answer.fingering,keys,note);
      assert.equal(answer.soundingMidi,parseNote(note).midi-(instrument==='clarinet'?2:0));
      pitches.add(answer.soundingMidi);
      assert.equal(answer.sources.length,1);
    }
    assert.equal(pitches.size,Object.keys(table).length);
  }
});

test('advanced clarinet computer combinations agree with the game source',()=>{
  const source=fs.readFileSync(require.resolve('../outputs/script.js'),'utf8');
  const literal=source.match(/const clarinetKeyboardMap=Object.freeze\((\{[^;]+?\})\);/)[1];
  const map=vm.runInNewContext('('+literal+')');
  for(const [note,keys] of Object.entries(clarinetFingerings)){
    const result=answerQuestion('clarinet','In the game, how do I finger '+note+'?');
    const combination=result.steps.find(s=>s.startsWith('In Advanced fingering'));
    if(!keys.length){assert.match(result.steps.join(' '),/hold the mouthpiece/);continue;}
    const codes=combination.match(/hold ([A-Z](?: \+ [A-Z])*)\./)[1].split(' + ');
    assert.deepEqual(codes.map(key=>map['Key'+key]),keys,note);
  }
});

test('both HTML pages put the question first and load the same teacher before the UI adapter',()=>{
  for(const name of ['ai-guide.html','ai-melody.html']){
    const html=fs.readFileSync(require.resolve('../outputs/'+name),'utf8');
    assert.ok(html.indexOf('id="question"')<html.indexOf('id="guide-instrument"'));
    assert.ok(html.indexOf('ai-teacher.js?v=1')<html.indexOf('ai-guide.js?v=5'));
    assert.match(html,/id="guide-context"/);
    assert.match(html,/id="guide-sources"/);
  }
});
