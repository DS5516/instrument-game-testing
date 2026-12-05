(() => {
  const examples = {
    Calm: ['CDEDC', 'EFGFE', 'GABAG', 'CDEFGFEDC', 'BAGFE', 'AGFDC'],
    Playful: ['CEGEC', 'DFADF', 'GBDGB', 'AFDFA', 'EGCEG', 'BGBDG']
  };
  const get = id => document.getElementById(id);
  let melody, beat, context;
  function stop() {
    if (context) context.close();
    context = null;
    get('stop').disabled = true;
    get('listen').disabled = !melody;
  }
  get('generate').onclick = () => {
    stop();
    const mood = get('mood').value;
    const transitions = {};
    for (const phrase of examples[mood]) {
      for (let i = 1; i < phrase.length; i++) {
        (transitions[phrase[i - 1]] ??= []).push(phrase[i]);
      }
    }
    melody = [get('seed').value];
    while (melody.length < 8) {
      const choices = transitions[melody.at(-1)];
      melody.push(choices[Math.floor(Math.random() * choices.length)]);
    }
    beat = mood === 'Calm' ? 0.55 : 0.32;
    const edit = get('edit');
    edit.href = 'index.html#melody=' + melody.join('') + '&mood=' + mood;
    edit.hidden = false;
    get('result').textContent = melody.join(' · ');
    get('listen').disabled = false;
  };
  get('listen').onclick = async () => {
    if (context || !melody) return;
    const audio = new AudioContext();
    context = audio;
    get('listen').disabled = true;
    get('stop').disabled = false;
    await audio.resume();
    if (context !== audio) return;
    const start = audio.currentTime + 0.03;
    const pitches = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
    melody.forEach((note, index) => {
      const tone = audio.createOscillator(), gain = audio.createGain();
      const time = start + index * beat, end = time + beat * 0.9;
      tone.frequency.value = 261.6256 * 2 ** (pitches[note] / 12);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(0.18, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      tone.connect(gain).connect(audio.destination);
      if (index === melody.length - 1) tone.onended = () => { if (context === audio) stop(); };
      tone.start(time);
      tone.stop(end);
    });
  };
  get('stop').onclick = stop;
  window.addEventListener('pagehide', stop);
})();
