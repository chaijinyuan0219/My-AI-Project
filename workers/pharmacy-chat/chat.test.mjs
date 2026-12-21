import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {existsSync,readFileSync} from "node:fs";
import worker from "./worker.mjs";

const origin="http://127.0.0.1:8787";
const inputFiles=["../../AI-project/pharmacy-ai/index.html","../../pharmacy-ai/index.html"];
const html=readFileSync(inputFiles.map(p=>new URL(p,import.meta.url)).find(p=>existsSync(p)),"utf8");
function app(){
  const dom=new Map(), calls=[];
  function element(id){
    if(!dom.has(id)) dom.set(id,{value:"",innerHTML:"",textContent:"",children:[],selectedIndex:0,
      classList:{toggle(){},add(){},remove(){}},style:{},setAttribute(){},remove(){this.removed=true},
      append(x){this.children.push(x)},showModal(){this.open=true},close(){this.open=false}});
    return dom.get(id);
  }
  const limit={limit:async()=>({success:true})};
  const env={ALLOWED_ORIGINS:origin,CHAT_LIMIT:limit,SITE_LIMIT:limit,OPENAI_MODEL:"test",OPENAI_API_KEY:"test-only"};
  const ctx=vm.createContext({console,setTimeout,clearTimeout,AbortController,URL,Blob,
    document:{body:element("body"),querySelector:element,querySelectorAll(){return []},createElement(){return element(Symbol())},addEventListener(){}},
    localStorage:{getItem(){return null},setItem(){}},
    window:{location:{hostname:"127.0.0.1",hash:"#/home"},scrollTo(){},addEventListener(){}},
    fetch(url,opts){
      assert.equal(url,origin+"/api/chat");
      calls.push(JSON.parse(opts.body));
      return worker.fetch(new Request(url,{...opts,headers:{...opts.headers,Origin:origin}}),env);
    }});
  const run=code=>vm.runInContext(code,ctx);
  run(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  return {run,element,calls,env};
}
const response=(answer)=>Response.json({status:"completed",output:[{type:"message",role:"assistant",content:[
  {type:"output_text",text:JSON.stringify({category:"general",answer})}
]}]});
test("home → worker → mocked Responses, escaped text, follow-up, reset, retry recovery",async t=>{
  const requests=[];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    requests.push(JSON.parse(options.body));
    return response("晨会先明确目标。<img src=x onerror=bad()>");
  });
  const {run,element,calls,env}=app();
  const chat=element("#chat");
  const first=run("ask('怎么开晨会？')");
  assert.match(chat.children.at(-1).innerHTML,/chat-wait/);
  await first;
  assert.match(chat.children.at(-1).innerHTML,/&lt;img/);
  await run("ask('接下来呢？')");
  assert.equal(requests[1].input.length,3);
  assert.deepEqual(Object.keys(calls[1]),["message","history"]);
  element("#store").onchange();
  await run("ask('咨询药师前要怎么准备？')");
  assert.equal(calls.at(-1).history.length,0);
  assert.match(chat.children.at(-1).innerHTML,/执业药师/);
  element("#newchat").onclick();
  env.OPENAI_API_KEY="";
  await run("ask('活动怎么复盘？')");
  const failed=chat.children.at(-1),count=chat.children.length;
  assert.match(failed.textContent,/暂不可用/);
  env.OPENAI_API_KEY="test-only";
  await failed.children.at(-1).onclick();
  assert.equal(chat.children.length,count);
  assert.equal(run("questionHistory.length"),4);
  assert.equal(run("chatTurns.length"),2);
  assert.equal(calls.at(-1).history.length,0);
});
test("new conversation ignores late responses, suppresses double sends and protects safety turns",async t=>{
  let release;
  const pending=new Promise(resolve=>{release=resolve});
  t.mock.method(globalThis,"fetch",()=>pending);
  const {run,calls,element}=app();
  const first=run("ask('上周怎么复盘？')");
  await run("ask('重复点击')");
  assert.equal(calls.length,1);
  element("#newchat").onclick();
  release(response("过期结果"));
  await first;
  assert.equal(run("chatTurns.length"),0);
  await run("ask('成人应该吃几片？')");
  assert.equal(run("chatTurns.length"),0);
  assert.match(element("#chat").children.at(-1).innerHTML,/执业药师/);
});
