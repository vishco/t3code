#!/usr/bin/env node
// Stand-in codex app-server, no model, no account. Logs every prompt. The first turn of a thread stays open until it is stopped;
// ctl/mode "drop": its prompt was never read. After a stop it ends when ctl/end exists (at once if ctl/auto exists). ctl/die ends the process.
import readline from 'node:readline';import fs from 'node:fs';import {randomUUID} from 'node:crypto';
if(process.argv.includes('--version')){console.log('codex-cli 0.200.0');process.exit(0)}if(!process.argv.includes('app-server')){console.log('[]');process.exit(0)}
const C=process.env.E2E_CTL,has=f=>fs.existsSync(C+'/'+f),send=m=>process.stdout.write(JSON.stringify(m)+'\n'),now=()=>Math.floor(Date.now()/1000);
const log=o=>fs.appendFileSync(C+'/wire',JSON.stringify({at:Date.now(),...o})+'\n');
const thread=(id,cwd)=>({id,sessionId:id,cliVersion:'0.200.0',ephemeral:false,modelProvider:'openai',projectId:null,source:'appServer',status:{type:'idle'},preview:'',cwd,createdAt:1,updatedAt:1,turns:[]});
const opened=(id,cwd)=>({thread:thread(id,cwd),model:'gpt-5.4',modelProvider:'openai',cwd,approvalPolicy:'on-request',approvalsReviewer:'user',sandbox:{type:'workspaceWrite'}});
const turn=(id,status)=>({id,items:[],itemsView:'notLoaded',status,error:null,startedAt:now(),completedAt:status==='inProgress'?null:now(),durationMs:null});
const live=new Map(),seen=new Set();
const item=(threadId,turnId,it)=>{send({method:'item/started',params:{threadId,turnId,startedAtMs:Date.now(),item:it}});send({method:'item/completed',params:{threadId,turnId,completedAtMs:Date.now(),item:it}})};
const end=(id,status)=>{const l=live.get(id);if(!l)return;live.delete(id);log({ended:status,dropped:!!l.drop,thread:l.T});send({method:'turn/completed',params:{threadId:l.T,turn:turn(id,status)}})};
setInterval(()=>{if(has('die')&&live.size){log({died:true});process.exit(1)}},40);
readline.createInterface({input:process.stdin}).on('line',line=>{const m=JSON.parse(line);if(!m.method||m.id===undefined)return;const p=m.params??{},ok=result=>send({id:m.id,result});
 switch(m.method){
 case 'initialize':return ok({userAgent:'T3 Code/0.200.0 (Linux; x86_64) test (T3 Code; 0.1.0)',codexHome:'/tmp',platformFamily:'unix',platformOs:'linux'});
 case 'account/read':return ok({account:{type:'apiKey'},requiresOpenaiAuth:false});
 case 'config/read':return ok({config:{},origins:{}});
 case 'model/list':return ok({data:[{id:'gpt-5.4',model:'gpt-5.4',displayName:'GPT-5.4',description:'',hidden:false,isDefault:true,supportedReasoningEfforts:[{reasoningEffort:'medium',description:''}],defaultReasoningEffort:'medium'}],nextCursor:null});
 case 'skills/list':return ok({data:[]});
 case 'mcpServerStatus/list':case 'thread/list':case 'thread/turns/list':case 'thread/backgroundTerminals/list':return ok({data:[],nextCursor:null});
 case 'thread/start':return ok(opened(randomUUID(),p.cwd));
 case 'thread/resume':return ok(opened(p.threadId,p.cwd??process.cwd()));
 case 'thread/read':return ok({thread:thread(p.threadId,process.cwd())});
 case 'thread/rollback':log({rollback:p});return ok({thread:thread(p.threadId,process.cwd())});
 case 'thread/unsubscribe':return ok({status:'notLoaded'});
 case 'thread/goal/get':case 'thread/goal/set':return ok({goal:null});
 case 'turn/steer':log({steer:(p.input??[]).map(i=>i.text??'').join('\n')});return ok({turnId:p.expectedTurnId});
 case 'turn/start':{const id=randomUUID(),text=(p.input??[]).map(i=>i.text??'').join('\n'),T=p.threadId,first=/open the list/.test(text)&&!has('ran'),drop=first&&has('drop');
  if(/Rename the notes/.test(text)){log({prompt:text,thread:T});live.set(id,{T});send({method:'turn/started',params:{threadId:T,turn:turn(id,'inProgress')}});const k=setInterval(()=>{if(!live.has(id))return clearInterval(k);fs.appendFileSync(C+'/notes.log','note '+Date.now()+'\n');item(T,id,{type:'agentMessage',id:randomUUID(),text:'Renamed note '+fs.readFileSync(C+'/notes.log','utf8').trim().split('\n').length+'.'})},1000);setTimeout(()=>{log({startFailed:true});send({id:m.id,error:{code:-32603,message:'failed to persist the turn'}})},3000);return}
  if(first)fs.writeFileSync(C+'/ran','');log({prompt:text,thread:T});live.set(id,{T,drop});ok({turn:turn(id,'inProgress')});send({method:'turn/started',params:{threadId:T,turn:turn(id,'inProgress')}});
  if(!drop)item(T,id,{type:'userMessage',id:'u-'+id,content:[{type:'text',text,text_elements:[]}]});
  if(!first&&!has('hold'))setTimeout(()=>{if(live.has(id)){item(T,id,{type:'agentMessage',id:'a-'+id,text:'Done.'});end(id,'completed')}},700);return}
 case 'turn/interrupt':{log({stop:p.turnId});ok({});const w=setInterval(()=>{if(has('auto')||has('end')){clearInterval(w);end(p.turnId,'interrupted')}},20);return}
 default:return ok({})}
});process.stdin.on('end',()=>process.exit(0));
