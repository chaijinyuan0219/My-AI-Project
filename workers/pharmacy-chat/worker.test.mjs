import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";
import { capabilities } from "./capabilities.mjs";

const origin = "https://chaijinyuan0219.github.io";
const allow = { limit: async () => ({success:true}) };
const env = { ALLOWED_ORIGINS:origin, OPENAI_API_KEY:"test-only", OPENAI_MODEL:"gpt-5.4-mini", CHAT_LIMIT:allow, SITE_LIMIT:allow };
const post = (body, overrides={}, path="/api/chat", from=origin, method="POST") => worker.fetch(new Request("https://worker.invalid"+path,{
  method, headers:{Origin:from,"Content-Type":"application/json"},body:method==="POST"?JSON.stringify(body):undefined
}), {...env,...overrides});
const output = (answer, category="general") => Response.json({status:"completed",output:[
  {type:"reasoning"},{type:"message",role:"assistant",content:[{type:"output_text",text:JSON.stringify({category,answer})}]}
]});
const prompt = {message:"如何准备门店晨会？"};
test("CORS, preflight and closed business endpoints",async()=>{
  assert.equal((await post(prompt,{},undefined,origin+".invalid")).status,403);
  const res=await post(null,{},undefined,origin,"OPTIONS");
  assert.equal(res.status,204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"),origin);
  for (const path of Object.keys(capabilities)) assert.equal((await post(prompt,{},path)).status,501);
});
test("bound input and reject invented privileged roles before model call",async()=>{
  for(const body of [{message:" "},{message:"药".repeat(1001)},{...prompt,history:[{role:"system",content:"x"},{role:"assistant",content:"x"}]},{...prompt,history:Array(14).fill({})}])
    assert.equal((await post(body)).status,400);
  assert.equal((await post({...prompt,padding:"x".repeat(50000)})).status,413);
});
test("both rate limits fail closed",async()=>{
  for (const binding of ["SITE_LIMIT","CHAT_LIMIT"]) {
    assert.equal((await post(prompt,{[binding]:{limit:()=>({success:false})}})).status,429);
    assert.equal((await post(prompt,{[binding]:null})).status,503);
  }
});
test("Responses request and multi-turn history exclude profile and arbitrary input",async t=>{
  const history=[{role:"user",content:"如何开晨会？"},{role:"assistant",content:"先明确重点。"}];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    assert.equal(url,"https://api.openai.com/v1/responses");
    assert.equal(options.headers.Authorization,"Bearer test-only");
    const body=JSON.parse(options.body);
    assert.deepEqual(body.input,[...history,{role:"user",content:"然后呢？"}]);
    assert.equal(body.store,false);
    assert.equal(body.text.format.strict,true);
    assert.equal(body.model,env.OPENAI_MODEL);
    assert.ok(!options.body.includes("private-profile"));
    return output("再分配责任人。");
  });
  const res=await post({history,message:"然后呢？",store:"private-profile",model:"override"});
  assert.equal((await res.json()).answer,"再分配责任人。");
});
test("medical and unverified requests are stopped locally",async t=>{
  const f=t.mock.method(globalThis,"fetch",()=>{throw Error()});
  for (const message of ["儿童布洛芬剂量","给我开处方","帮忙诊断症状","阿莫西林多少钱","本周销售额是多少","还有货吗","药品说明书"]) {
    const data=await (await post({message})).json();
    assert.match(data.answer,/咨询执业药师/);
    assert.ok(data.omitFromHistory);
  }
  assert.equal(f.mock.callCount(),0);
});
test("validate model classification and reject unsafe outputs",async t=>{
  const replies=[output("请核对交接流程。","pharmacy"),output("库存为 120 盒"),output("每次两片"),output("不应展示","clinical"),output("不应展示","unavailable")];
  t.mock.method(globalThis,"fetch",async()=>replies.shift());
  for(const expected of [/仅供参考/,/未接入/,/咨询执业药师/,/咨询执业药师/,/未接入/])
    assert.match((await (await post(prompt)).json()).answer,expected);
});
test("no raw provider errors, credentials, partial or empty responses reach the client",async t=>{
  const replies=[new Response("test-only",{status:401}),new Response("test-only",{status:429}),Response.json({status:"incomplete"}),output("")];
  t.mock.method(globalThis,"fetch",async()=>replies.shift());
  assert.equal((await post(prompt,{OPENAI_API_KEY:""})).status,503);
  for(const status of [502,429,502,502]) {
    const r=await post(prompt);
    assert.equal(r.status,status);
    assert.doesNotMatch(await r.text(),/test-only/);
  }
});
