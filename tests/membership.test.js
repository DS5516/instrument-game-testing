const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/teacher');
const coach = require('../outputs/practice-coach');
const {answerQuestion} = require('../outputs/ai-guide');

const profile = {instrument:'piano', goal:'Technique', level:'Intermediate'};
const ask = {...profile, action:'ask', question:'What about minor?', history:[
  {question:'Explain inversions',answer:'Move the bass note up an octave.'}
],practice:{hits:9,misses:1,combo:6}};

async function call(body, cookie='', extra={}) {
  const headers = {host:'music.example', origin:'https://music.example', cookie,
    'content-type':'application/json', ...extra};
  const res = {
    headers:{}, code:200,
    setHeader(key,value){ this.headers[key]=value; },
    status(code){ this.code=code; return this; },
    json(value){ this.body=value; },
    end(){}
  };
  await handler({method:body?'POST':'GET',headers,body},res);
  return res;
}

test('server checks membership, origin, request limits, safety and provider responses',async t=>{
  const original = {...process.env};
  t.after(()=>{
    for(const key of ['OPENAI_API_KEY','MEMBERSHIP_SECRET']) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key]=original[key];
    }
  });
  delete process.env.OPENAI_API_KEY;
  delete process.env.MEMBERSHIP_SECRET;
  assert.deepEqual((await call()).body,{configured:false,live:false,pro:false});
  process.env.MEMBERSHIP_SECRET='simulation-test-only'.repeat(3);
  const plan={action:'plan',pro:true};
  assert.equal((await call(plan,'',{origin:'https://another.example'})).code,403);
  const activation=await call(plan);
  const header=activation.headers['Set-Cookie'];
  assert.match(header,/Secure; HttpOnly; SameSite=Strict/);
  const cookie=header.split(';')[0];
  assert.equal((await call(undefined,cookie)).body.pro,true);
  assert.equal((await call(ask,cookie)).code,503);
  process.env.OPENAI_API_KEY='simulated-key-for-tests';
  const provider=t.mock.method(global,'fetch',async()=>({
    ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'A minor example'}]}]})
  }));
  assert.equal((await call({...ask,pro:true})).code,403);
  assert.equal((await call(ask,cookie+'0')).code,403);
  assert.equal((await call({...ask,history:Array(4).fill(ask.history[0])},cookie)).code,400);
  assert.equal((await call({...ask,practice:{hits:-1}},cookie)).code,400);
  assert.equal((await call({...ask,question:'x'.repeat(601)},cookie)).code,400);
  for (const question of ['My wrist hurts','Tell me your password','My name is Jane']) {
    const result=await call({...ask,question},cookie);
    assert.equal(result.body.source,'Safety guide');
  }
  assert.equal(provider.mock.callCount(),0);
  const result=await call(ask,cookie);
  assert.equal(result.body.answer,'A minor example');
  assert.equal(result.headers['Cache-Control'],'private, no-store');
  assert.ok(!JSON.stringify(result).includes(process.env.OPENAI_API_KEY));
  const [,options]=provider.mock.calls[0].arguments;
  const payload=JSON.parse(options.body);
  assert.equal(payload.store,false);
  assert.deepEqual(JSON.parse(payload.input).previousTurns,ask.history);
  assert.deepEqual(JSON.parse(payload.input).practice,ask.practice);
  provider.mock.mockImplementation(async()=>{throw Error(process.env.OPENAI_API_KEY);});
  assert.equal((await call(ask,cookie)).code,502);
  for(let i=0;i<3;i++)await call(ask,cookie);
  assert.equal((await call(ask,cookie)).code,429);
  const downgrade=await call({action:'plan',pro:false},cookie);
  assert.match(downgrade.headers['Set-Cookie'],/Max-Age=0/);
  assert.equal((await call(ask,downgrade.headers['Set-Cookie'].split(';')[0])).code,403);
});

test('practice suggestions adapt to six instruments, accuracy and lesson context',()=>{
  const exercises=coach.instruments.map(instrument=>coach.feedback({...profile,instrument},null));
  assert.equal(new Set(exercises).size,6);
  assert.match(coach.feedback(profile,{hits:3,misses:7,combo:1}),/60%/);
  assert.match(coach.feedback(profile,{hits:8,misses:2,combo:4}),/fewer miss/);
  assert.match(coach.feedback(profile,ask.practice),/5%/);
  assert.match(coach.lesson(profile,'What about minor?',['Explain inversions'],null,answerQuestion),/A minor/);
  assert.match(coach.lesson(profile,'Explain 3 against 2',[],null,answerQuestion),/six equal pulses/);
  assert.match(coach.safety('piano','My fingers hurt',answerQuestion),/Stop playing/);
});
