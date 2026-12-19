(() => {
  const get = id => document.getElementById(id);
  const coach = window.PracticeCoach;
  const planKey = 'instrument-demo-pro';
  const profileKey = 'instrument-profile-v1';
  const status = message => { get('status').textContent = message; };
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); }
    catch { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { status('Allow browser storage to save changes on this device.'); return false; }
  }
  const game = read('instrument-testing-progress-v1');
  const saved = read(profileKey);
  const last = game?.settings?.lastInstrument;
  const profile = coach.validProfile(saved) ? saved : {
    instrument:coach.instruments.includes(last) ? last : 'piano',
    level:coach.levels[0], goal:coach.goals[0]
  };
  const name = value => value[0].toUpperCase() + value.slice(1);
  const recent = game?.recentPractice?.[profile.instrument];
  const practice = coach.validPractice(recent) ?
    {hits:recent.hits, misses:recent.misses, combo:recent.combo} : null;

  async function request(body, signal) {
    const response = await fetch('/api/teacher', {
      method:body ? 'POST' : 'GET', cache:'no-store', redirect:'error',
      headers:body ? {'Content-Type':'application/json'} : {},
      body:body ? JSON.stringify(body) : undefined, signal
    });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  async function membership() {
    if (location.protocol !== 'file:') {
      try {
        const plan = await request(null, AbortSignal.timeout(5000));
        if (plan.configured) return plan;
      } catch (error) {
        if (error.message !== '404') status('Membership service unavailable. Showing this browser’s local demo.');
      }
    }
    return {configured:false, live:false, pro:read(planKey) === true};
  }

  function setupProfile() {
    for (const [id, values] of Object.entries({instrument:coach.instruments, level:coach.levels, goal:coach.goals})) {
      const select = get(id);
      for (const value of values) select.add(new Option(name(value),value));
      select.value = profile[id];
    }
    get('profile').onsubmit = event => {
      event.preventDefault();
      const updated = {instrument:get('instrument').value, level:get('level').value, goal:get('goal').value};
      if (save(profileKey,updated)) status('Practice preferences saved.');
    };
  }

  function setupSwitch(plan) {
    const button = get('switch-plan');
    get('plan-description').textContent = plan.pro ?
      'Your simulated Pro plan is active in this browser.' : 'Free includes every instrument, beginner lessons and the music guide.';
    button.textContent = plan.pro ? 'Switch to Free' : 'Activate simulated Pro';
    button.classList.toggle('secondary',plan.pro);
    button.disabled = false;
    button.onclick = async () => {
      button.disabled = true;
      try {
        const pro = !plan.pro;
        if (plan.configured) {
          await request({action:'plan',pro}, AbortSignal.timeout(8000));
          const confirmed = await request(null, AbortSignal.timeout(5000));
          if (confirmed.pro !== pro) throw new Error('cookie');
          // Keep the local demo separate from server authorization.
          try { localStorage.removeItem(planKey); } catch {}
        } else if (!save(planKey,pro)) return;
        location.reload();
      } catch {
        status('Could not confirm the plan. Check your connection and allow cookies, then retry.');
      } finally {
        button.disabled = false;
      }
    };
  }

  function setupLesson(plan) {
    get('locked').hidden = plan.pro;
    if (!plan.pro) return;
    get('studio').hidden = false;
    get('focus').textContent = [name(profile.instrument),profile.level,profile.goal].join(' · ');
    get('feedback').textContent = coach.feedback(profile,practice);
    get('privacy').textContent = plan.live ?
      'Your question, up to three earlier exchanges, practice preferences and latest score go to OpenAI. Leave out personal details.' :
      'Built-in coaching runs in this browser. Try “What is syncopation?”';
    const conversation = get('conversation');
    const prompt = get('prompt');
    const history = [];
    let pending;
    function message(label, text) {
      const line = document.createElement('p');
      const heading = document.createElement('strong');
      heading.textContent = label;
      if (label === 'You') line.className = 'student';
      line.append(heading,text);
      conversation.append(line);
      conversation.scrollTop = conversation.scrollHeight;
    }
    get('clear').onclick = () => {
      pending?.abort();
      pending = null;
      history.length = 0;
      conversation.replaceChildren();
      prompt.value = '';
      get('send').disabled = false;
      status('');
      prompt.focus();
    };
    get('ask').onsubmit = async event => {
      event.preventDefault();
      const question = prompt.value.trim();
      if (!question || pending) return;
      prompt.value = '';
      status('');
      const safe = coach.safety(profile.instrument,question,window.instrumentAnswer);
      if (safe) {
        message('Safety guide',safe);
        return;
      }
      message('You',question);
      let reply;
      if (plan.live) {
        const controller = new AbortController();
        pending = controller;
        get('send').disabled = true;
        status('Preparing your answer…');
        const timer = setTimeout(()=>controller.abort(),22000);
        try {
          reply = await request({action:'ask',instrument:profile.instrument,level:profile.level,
            goal:profile.goal,practice,question,history},controller.signal);
          if (pending !== controller) return;
          status('');
        } catch (error) {
          if (pending !== controller) return;
          if (error.message === '403') {
            location.replace('membership.html');
            return;
          }
          status(error.message === '429' ? 'Please wait a minute before asking online again.' :
            'Online teacher unavailable. Using the built-in coach for this question.');
        } finally {
          clearTimeout(timer);
          if (pending === controller) {
            pending = null;
            get('send').disabled = false;
          }
        }
      }
      const answer = reply?.answer || coach.lesson(profile,question,history.map(turn=>turn.question),practice,window.instrumentAnswer);
      message(reply?.source || 'Built-in coach',answer);
      history.push({question,answer:answer.slice(0,1600)});
      if (history.length > 3) history.shift();
      prompt.focus();
    };
  }

  if (get('profile')) setupProfile();
  window.addEventListener('pageshow',event=>{ if (event.persisted) location.reload(); });
  membership().then(plan=>{
    if (get('availability')) get('availability').textContent = plan.live ?
      'Online AI available. Pro access lasts 30 days on this browser.' :
      'Built-in practice coach available. Online AI is currently offline.';
    if (get('plan-label')) get('plan-label').textContent = plan.pro ? 'Pro · Simulated' : 'Free plan';
    if (get('coach-link')) get('coach-link').hidden = !plan.pro;
    if (get('pro-link') && plan.pro) {
      get('pro-link').textContent = 'Open Pro Teacher';
      get('pro-link').href = 'teacher.html';
    }
    if (get('switch-plan')) setupSwitch(plan);
    if (get('studio')) setupLesson(plan);
  });
})();
