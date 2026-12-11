import {voiceEndpoint} from "./voice-endpoint.mjs";
import http from "node:http";
import {DatabaseSync} from "node:sqlite";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {Assistant} from "./static/assistant.mjs";
import {MemoryRepository,Tools,seed} from "./static/tools.mjs";
const model=JSON.parse(readFileSync(new URL("./checkpoint.json",import.meta.url)));
const files=new Map([["/whisper.mjs",["whisper.mjs","text/javascript"]],["/speech.mjs",["speech.mjs","text/javascript"]],["/speech-model.mjs",["speech-model.mjs","text/javascript"]],["/",["index.html","text/html"]],["/widget.js",["widget.js","text/javascript"]],["/widget.css",["widget.css","text/css"]]]);
export function createServer(dbPath){
 const db=new DatabaseSync(dbPath);
 db.exec(`CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, record TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY, session TEXT NOT NULL,event TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS audit_session ON audit(session,seq);
 CREATE TRIGGER IF NOT EXISTS audit_lock_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'append only'); END;
 CREATE TRIGGER IF NOT EXISTS audit_lock_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'append only'); END;`);
 const voice=voiceEndpoint(db);
 const server=http.createServer(async(req,res)=>{
  function send(status,data,type="application/json"){
    res.writeHead(status,{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; connect-src 'self'; frame-ancestors 'none'"});
    res.end(type==="application/json"?JSON.stringify(data):data);
  }
  if(req.url==="/api/copilot/voice/transcribe")return voice.handle(req,res,send);
  const file=files.get(req.url);
  if(file && req.method==="GET")return send(200,readFileSync(new URL("./static/"+file[0],import.meta.url)),file[1]);
  const path=req.url?.replace(/^\/api\/copilot/,"");
  if(!req.url.startsWith("/api/copilot/") || !["/state","/message","/confirm"].includes(path))return send(404,{error:"Unknown route."});
  if(req.method!==(path==="/state"?"GET":"POST"))return send(405,{error:"Invalid method."});
  let body={};
  if(req.method==="POST"){
   if(req.headers["content-type"]?.split(";")[0]!=="application/json")return send(415,{error:"JSON required."});
   let size=0,chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>32768)return send(413,{error:"Request too large."});chunks.push(chunk);}
   try{body=JSON.parse(Buffer.concat(chunks));if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}catch{return send(400,{error:"Invalid request."});}
  }
  db.exec("BEGIN IMMEDIATE");
  try{
   let id=/(?:^|;\s*)cb_demo=([\da-f-]{36})(?:;|$)/.exec(req.headers.cookie||"")?.[1];
   const existing=id && db.prepare("SELECT record FROM sessions WHERE id=?").get(id);
   if(!existing){id=randomUUID();res.setHeader("Set-Cookie","cb_demo="+id+"; HttpOnly; SameSite=Strict; Path=/");}
   const r=existing?JSON.parse(existing.record):seed("demo-"+randomUUID(),"business-"+randomUUID());
   r.events=db.prepare("SELECT event FROM audit WHERE session=? ORDER BY seq").all(id).map(x=>JSON.parse(x.event));
   const start=r.events.length;
   const assistant=new Assistant(new Tools(new MemoryRepository(r)),{user_id:r.user_id,business_id:r.business_id,role:r.role},model);
   const result=assistant.handle(path,body);
   for(const e of r.events.slice(start))db.prepare("INSERT INTO audit(session,event) VALUES(?,?)").run(id,JSON.stringify(e));
   db.prepare("INSERT OR REPLACE INTO sessions VALUES(?,?)").run(id,JSON.stringify({...r,events:[]}));
   db.exec("COMMIT");send(200,result);
  }catch{db.exec("ROLLBACK");send(500,{error:"Local operation failed."});}
 });
 server.on("close",()=>{voice.close();db.close();});return server;
}
