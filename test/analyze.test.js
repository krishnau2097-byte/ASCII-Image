import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler,{parseStyle} from '../api/analyze.js';

test('style schema clamps values and rejects unknown palettes',()=>{
  assert.deepEqual(parseStyle('{"palette":"amber","detail":400,"contrast":0.1}'),{palette:'amber',detail:232,contrast:.7});
  assert.throws(()=>parseStyle('{"palette":"unknown","detail":180,"contrast":1.2}'));
  assert.throws(()=>parseStyle('{"palette":"silver","detail":"180","contrast":1.2}'));
});

test('API validates request and maps a Groq result to public style values',async t=>{
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
    const input=JSON.parse(options.body);
    assert.equal(input.messages[1].content[1].image_url.url,'data:image/jpeg;base64,/9j/AA==');
    return Response.json({choices:[{message:{content:'{"palette":"lilac","detail":168,"contrast":1.25,"ignored":true}'}}]});
  });
  const original=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY='unit-test-placeholder';
  let status,body;
  const res={setHeader(){},status(code){status=code;return this},json(value){body=value;return this}};
  const req={method:'POST',headers:{'content-type':'application/json','host':'example.test'},socket:{remoteAddress:'unit-test'},body:{image:'invalid'}};
  try{
    await handler(req,res);
    assert.equal(status,400);
    await handler({...req,headers:{...req.headers,origin:'https://other.test'}},res);
    assert.equal(status,403);
    await handler({...req,body:{image:'data:image/jpeg;base64,/9j/AA=='}},res);
    assert.equal(status,200);
    assert.deepEqual(body,{palette:'lilac',detail:168,contrast:1.25});
  }finally{
    if(original===undefined)delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY=original;
  }
});

test('blocked vision model falls back to Groq with measurements only',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    requests.push(JSON.parse(options.body));
    if(requests.length===1)return Response.json({error:{code:'model_permission_blocked_org'}},{status:403});
    return Response.json({choices:[{message:{content:'{"palette":"silver","detail":170,"contrast":1.2}'}}]});
  });
  const original=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY='unit-test-placeholder';
  const req={method:'POST',headers:{'content-type':'application/json'},socket:{remoteAddress:'fallback-test'},
    body:{image:'data:image/jpeg;base64,/9j/AA==',metrics:{brightness:.46,tonalSpread:.25,warmth:.1,hasFace:true}}};
  let status,payload;
  const res={setHeader(){},status(code){status=code;return this},json(value){payload=value;return this}};
  try{
    await handler(req,res);
    assert.equal(status,200);
    assert.deepEqual(payload,{palette:'silver',detail:170,contrast:1.2});
    assert.match(requests[1].messages[1].content,/tonalSpread/);
    assert.doesNotMatch(JSON.stringify(requests[1]),/base64|image_url/);
  }finally{
    if(original===undefined)delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY=original;
  }
});
