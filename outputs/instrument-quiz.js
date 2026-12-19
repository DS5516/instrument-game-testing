(() => {
  const questions = [
    {
      title: 'Which sound catches your ear?',
      options: [
        ['A strong beat with a crisp snap', 'drums'],
        ['Bright notes that ring out', 'piano', 'guitar'],
        ['A smooth, warm melody', 'clarinet', 'violin'],
        ['A light, airy tune', 'flute']
      ]
    },
    {
      title: 'What would you like to try with your hands?',
      options: [
        ['Play patterns on a keyboard', 'piano'],
        ['Strum or pick strings', 'guitar'],
        ['Draw a bow across strings', 'violin'],
        ['Tap out beats with both hands', 'drums'],
        ['Press keys while I blow', 'flute', 'clarinet']
      ]
    },
    {
      title: 'What sounds most fun to play?',
      options: [
        ['Chords to sing along with', 'piano', 'guitar'],
        ['A groove that keeps everyone in time', 'drums'],
        ['A soaring high melody', 'flute', 'violin'],
        ['A mellow solo with deep low notes', 'clarinet']
      ]
    }
  ];
  const descriptions = {
    piano: 'Play a tune with one hand and add chords with the other.',
    guitar: 'Strum a chord, then pick out the notes one string at a time.',
    drums: 'Build a groove by alternating the kick and snare.',
    violin: 'Use the bow to turn a single note into a long, singing sound.',
    flute: 'Try a bright, airy melody that rises into the high notes.',
    clarinet: 'Explore warm low notes and a brighter upper register.'
  };

  function matches(answers) {
    const scores = Object.keys(descriptions).map(id => ({
      id, score: answers.filter(choice => choice.includes(id)).length
    }));
    const best = Math.max(...scores.map(entry => entry.score));
    const leaders = scores.filter(entry => entry.score === best).map(entry => entry.id);
    // If preferences point in different directions, favor the action they want to try.
    const hands = leaders.filter(id => answers[1].includes(id));
    return hands.length ? hands : leaders;
  }

  if (typeof module !== 'undefined') module.exports = {questions, matches};
  if (typeof document === 'undefined') return;
  const dialog = document.getElementById('instrument-quiz');
  const title = document.getElementById('quiz-title');
  const progress = document.getElementById('quiz-progress');
  const options = document.getElementById('quiz-options');
  const back = document.getElementById('quiz-back');
  const answers = [];

  function addOption(label, action, detail) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (detail) {
      const description = document.createElement('span');
      description.textContent = detail;
      button.append(description);
    }
    button.addEventListener('click', action);
    options.append(button);
  }

  function render() {
    const question = questions[answers.length];
    options.replaceChildren();
    back.hidden = !answers.length;
    if (question) {
      progress.textContent = 'Question ' + (answers.length + 1) + ' of ' + questions.length;
      title.textContent = question.title;
      for (const [label, ...ids] of question.options) {
        addOption(label, () => {
          answers.push(ids);
          render();
        });
      }
    } else {
      const results = matches(answers);
      progress.textContent = 'Your instrument match';
      title.textContent = results.length === 1 ? 'Try this one first' : 'These tied for first';
      for (const id of results) {
        const card = document.querySelector('.instrument-card[data-instrument="' + id + '"]');
        addOption('Play ' + card.querySelector('.card-name').textContent + ' →', () => {
          dialog.close();
          card.click();
        }, descriptions[id]);
      }
      addOption('Retake quiz', reset);
    }
    dialog.scrollTop = 0;
    title.focus();
  }

  function reset() {
    answers.length = 0;
    render();
  }
  document.getElementById('quiz-open').addEventListener('click', () => {
    dialog.showModal();
    reset();
  });
  document.getElementById('quiz-close').addEventListener('click', () => dialog.close());
  back.addEventListener('click', () => {
    answers.pop();
    render();
  });
})();
