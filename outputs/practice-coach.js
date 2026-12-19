(function(root) {
  const instruments = ['piano','guitar','drums','violin','flute','clarinet'];
  const goals = ['Steady rhythm','Technique','Music theory'];
  const levels = ['Beginner','Intermediate','Advanced'];
  const drills = {
    piano:'Play C–D–E–F–G and back with your right hand. Keep each note equally long.',
    guitar:'Alternate downstrokes and upstrokes on the open D string. Keep the pick close to the string.',
    drums:'Play hi-hat on every beat, kick on 1 and 3, and snare on 2 and 4.',
    violin:'Alternate open D and A with slow bow strokes. Keep the bow parallel to the bridge.',
    flute:'Alternate G4 and A4. Lift only the left ring finger as you move up.',
    clarinet:'Alternate written C4 and D4. Lift the left ring finger for D and keep the thumb hole covered.'
  };
  function validProfile(profile) {
    return instruments.includes(profile?.instrument) && goals.includes(profile.goal) && levels.includes(profile.level);
  }
  function validPractice(stats) {
    return ['hits','misses','combo'].every(key=>Number.isSafeInteger(stats?.[key]) && stats[key]>=0 && stats[key]<=1000000)
      && stats.combo<=stats.hits && stats.hits + stats.misses > 0;
  }
  function safety(instrument, text, answerQuestion) {
    const answer = answerQuestion(instrument, text);
    if (answer?.intent === 'health' || answer?.title === 'Let’s keep this about music') {
      return [answer.title,...answer.steps,answer.tip].join('\n');
    }
    if (/\b(hurts?|painful|pain|numb|injured|sore|cramping)\b/i.test(text)) {
      return 'Stop playing and rest. Take regular breaks. Tell a parent or teacher, and seek professional help if discomfort continues.';
    }
    if (/@|\b(?:address|phone number|password|api key|my name is)\b|\d[\d ()-]{7,}\d/i.test(text)) {
      return 'Keep personal details private. Ask about the music without names, contact details or passwords.';
    }
    return '';
  }
  function feedback(profile, stats) {
    const drill = drills[profile.instrument];
    const task = profile.goal === 'Music theory' ? 'Count the beats aloud and name the notes or kit parts before you play.' :
      profile.goal === 'Technique' ? 'Isolate one movement and keep it relaxed.' : 'Count a steady pulse before starting.';
    const difficulty = ['Use one note or hit per beat.', 'Try two even notes or hits per beat.', 'Shift the accents to the offbeats.'][levels.indexOf(profile.level)];
    let advice = 'Finish a Rhythm Mode song on this instrument for feedback on your timing.';
    if (validPractice(stats)) {
      const total = stats.hits + stats.misses;
      const rate = stats.hits / total;
      advice = 'Last song · '+stats.hits+' of '+total+' hits · Best combo '+stats.combo+'. '+
        (rate < .7 ? 'Try 60% speed and clap the pulse before replaying.' :
          rate < .9 ? 'Repeat at the same speed. Aim for one fewer miss.' :
          'Try increasing speed by 5% if comfortable, keeping your hit rate above 90%.');
    }
    return [advice,task,drill,difficulty].join(' ');
  }
  function lesson(profile, text, history, stats, answerQuestion) {
    const q = text.toLowerCase();
    const followUp = /^(and |why\b|how about|what about|can you|explain (?:it|that)|give me|another|make it|show me|more\b)|\b(that|this|it)\b/.test(q);
    const topic = followUp ? [...history,q].join(' ').toLowerCase() : q;
    if (/\b(practice|practice plan|feedback|my score|my timing)\b/.test(q)) return feedback(profile,stats);
    if (/\b(inversions?|voice leading)\b/.test(topic)) {
      return /minor/.test(topic) ? 'Try A minor. Root position is A–C–E, first inversion is C–E–A, and second inversion is E–A–C. Listen for the changing bass note.' :
        'In C major, play C–E–G, then E–G–C, then G–C–E. Each inversion moves the lowest note up an octave. For smooth voice leading to F major, move C–E–G to C–F–A, keeping C in place.';
    }
    if (/\b(syncopation|syncopated|offbeat)\b/.test(topic)) {
      return 'Count “1 and 2 and 3 and 4 and.” Tap your foot on the numbers and clap on each “and.” Then play those offbeats on your '+profile.instrument+'.';
    }
    if (/\b(polyrhythm|3 against 2|3:2)\b/.test(topic)) {
      return 'For three against two, count six equal pulses. Tap your right hand on 1, 3, 5 and your left on 1, 4. Both hands meet again on the next 1.';
    }
    const answer = answerQuestion(profile.instrument,text,'real');
    return answer?.steps.length ? [...answer.steps,answer.tip].join('\n') :
      'I don’t have a checked answer for that offline. Try asking about chord inversions, syncopation, or three against two.';
  }
  const api = {instruments, goals, levels, validProfile, validPractice, feedback, safety, lesson};
  if (typeof module !== 'undefined') module.exports = api;
  else root.PracticeCoach = api;
})(globalThis);
