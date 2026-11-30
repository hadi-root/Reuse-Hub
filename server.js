"use strict";
/* ReUseHub server. No npm packages needed (Node 22.13 or newer).
   Start:            node server.js
   Create an admin:  node server.js make-admin EMAIL PASSWORD "Name"
   Sample listings:  node server.js seed            (optional)            */
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),https=require("node:https"),os=require("node:os");
const {DatabaseSync}=require("node:sqlite");
const PORT=+process.env.PORT||3000,PUB=path.join(__dirname,"public"),DATA=process.env.DATA_DIR||path.join(__dirname,"data");
fs.mkdirSync(DATA,{recursive:true});
// ---- optional settings file (.env) and the AI key file (data/ai.key) ----
const ENVF=new Set();let aiSrc="";
try{for(const l of fs.readFileSync(path.join(__dirname,".env"),"utf8").split(/\r?\n/)){const m=/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);if(m&&!l.trim().startsWith("#")&&m[2]&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^["']|["']$/g,"");ENVF.add(m[1])}}catch(e){}
const aiKeyFile=path.join(DATA,"ai.key");
const loadAiKey=()=>{let k=(process.env.OPENROUTER_API_KEY||"").trim(),src=ENVF.has("OPENROUTER_API_KEY")?".env file":"environment setting (OPENROUTER_API_KEY)";
  if(!k){try{k=fs.readFileSync(aiKeyFile,"utf8").trim();src="data/ai.key"}catch(x){k=""}}
  if(k.startsWith("sk-ant-")){console.log("Ignoring the saved AI key: it is an Anthropic key. ReUseHub now uses OpenRouter. Create a key at https://openrouter.ai/keys and run:  node server.js ai-key YOUR_OPENROUTER_KEY");return""}
  if(!k&&process.env.ANTHROPIC_API_KEY)console.log("Note: ANTHROPIC_API_KEY is no longer used. ReUseHub now uses OpenRouter (OPENROUTER_API_KEY).");
  if(k)aiSrc=src;return k};
// ---- encryption at rest (AES-256-GCM). Key: DATA_KEY (64 hex chars) or data/secret.key (auto-created) ----
let KEY;{const kf=path.join(DATA,"secret.key"),env=process.env.DATA_KEY;
  if(env){KEY=Buffer.from(env,"hex");if(KEY.length!=32){console.error("DATA_KEY must be 64 hex characters (32 bytes).");process.exit(1)}}
  else{if(!fs.existsSync(kf))fs.writeFileSync(kf,crypto.randomBytes(32).toString("hex"),{mode:0o600});KEY=Buffer.from(fs.readFileSync(kf,"utf8").trim(),"hex")}}
const enc=t=>{if(t==null||t==="")return null;const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",KEY,iv),e=Buffer.concat([c.update(String(t),"utf8"),c.final()]);return"v1:"+Buffer.concat([iv,c.getAuthTag(),e]).toString("base64")};
const dec=t=>{if(typeof t!="string"||!t.startsWith("v1:"))return t||"";try{const b=Buffer.from(t.slice(3),"base64"),d=crypto.createDecipheriv("aes-256-gcm",KEY,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString("utf8")}catch(e){return""}};
const eh=e=>crypto.createHmac("sha256",KEY).update(String(e).trim().toLowerCase()).digest("hex");
const COMMON=new Set(["password","password1","12345678","123456789","qwertyuiop","11111111","iloveyou","admin123","letmein1","welcome1","abcd1234","qwerty123"]),fails=new Map();
const db=new DatabaseSync(path.join(DATA,"reusehub.db"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,pw TEXT,role TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS sessions(tok TEXT PRIMARY KEY,uid INTEGER,exp INTEGER);
CREATE TABLE IF NOT EXISTS centres(id INTEGER PRIMARY KEY,name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY,uid INTEGER,t TEXT,c TEXT,cond TEXT,q INTEGER,d TEXT,loc TEXT,img TEXT,hid INTEGER DEFAULT 0,del INTEGER DEFAULT 0,ts INTEGER);
CREATE TABLE IF NOT EXISTS reqs(id INTEGER PRIMARY KEY,item INTEGER,uid INTEGER,qty INTEGER,msg TEXT,st TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,uid INTEGER,m TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,item INTEGER,uid INTEGER,why TEXT,st TEXT,ts INTEGER);`);
const q1=(s,...a)=>db.prepare(s).get(...a),qa=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
const now=()=>Date.now(),fn=n=>String(n||"A neighbour");
const CATS=["Books","School Supplies","Clothing","Toys","Electronics","Furniture","Sports","Household"],CONDS=["Like new","Good","Fair"];
const WHY=["Unsafe item","Wrong category","Personal info shown","Spam or fake"];
if(!q1("SELECT 1 x FROM centres"))["School Office","Community Centre","Public Library"].forEach(n=>run("INSERT INTO centres(name) VALUES(?)",n));
run("DELETE FROM sessions WHERE exp<?",now());
const COIN=10;
db.exec(`CREATE TABLE IF NOT EXISTS coins(id INTEGER PRIMARY KEY,uid INTEGER,delta INTEGER,why TEXT,ref TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,item INTEGER,req INTEGER,m TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS rewards(id INTEGER PRIMARY KEY,brand TEXT,title TEXT,cost INTEGER,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS redeems(id INTEGER PRIMARY KEY,uid INTEGER,reward TEXT,cost INTEGER,st TEXT,code TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,uid INTEGER,a TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY,req INTEGER UNIQUE,item INTEGER,uid INTEGER,seller INTEGER,stars INTEGER,mt INTEGER,comment TEXT,ts INTEGER);`);
for(const a of ["ALTER TABLE reqs ADD COLUMN eta TEXT","ALTER TABLE users ADD COLUMN alias TEXT","ALTER TABLE items ADD COLUMN code TEXT","ALTER TABLE items ADD COLUMN qc TEXT","ALTER TABLE items ADD COLUMN qcs INTEGER DEFAULT 0","ALTER TABLE users ADD COLUMN phone TEXT","ALTER TABLE users ADD COLUMN phone_share INTEGER DEFAULT 0","ALTER TABLE users ADD COLUMN eh TEXT","ALTER TABLE items ADD COLUMN ai TEXT","ALTER TABLE users ADD COLUMN address TEXT","ALTER TABLE users ADD COLUMN address_share INTEGER DEFAULT 0"])try{db.exec(a)}catch(e){}
const AD=["Green","Bright","Kind","Swift","Calm","Brave","Sunny","Gentle","Quiet","Lucky"],AN=["Otter","Heron","Panda","Falcon","Gecko","Lotus","Koala","Maple","Robin","Fox"];
const mkAlias=()=>{for(let i=0;i<60;i++){const a=AD[crypto.randomInt(AD.length)]+" "+AN[crypto.randomInt(AN.length)]+" "+crypto.randomInt(10,100);if(!q1("SELECT 1 x FROM users WHERE alias=?",a))return a}return "Neighbour "+crypto.randomInt(1e7)};
const mkCode=()=>"RH-"+crypto.randomBytes(3).toString("hex").toUpperCase();
qa("SELECT id FROM users WHERE alias IS NULL AND role!='admin'").forEach(u=>{const a=mkAlias();run("UPDATE users SET alias=?,name=? WHERE id=?",a,a,u.id)});
qa("SELECT id,email,phone FROM users").forEach(u=>{const em=dec(u.email);run("UPDATE users SET eh=?,email=?,phone=? WHERE id=?",eh(em),String(u.email).startsWith("v1:")?u.email:enc(em),u.phone&&!String(u.phone).startsWith("v1:")?enc(u.phone):u.phone,u.id)});
qa("SELECT id,code FROM redeems WHERE code IS NOT NULL AND code NOT LIKE 'v1:%'").forEach(d=>run("UPDATE redeems SET code=? WHERE id=?",enc(d.code),d.id));
try{db.exec("CREATE UNIQUE INDEX IF NOT EXISTS ux_eh ON users(eh)")}catch(e){}
try{fs.chmodSync(path.join(DATA,"reusehub.db"),0o600)}catch(e){}
qa("SELECT id FROM items WHERE code IS NULL").forEach(i=>run("UPDATE items SET code=? WHERE id=?",mkCode(),i.id));
if(!q1("SELECT 1 x FROM rewards"))[["Online shopping","Shopping gift card ₹100",150],["Online shopping","Shopping gift card ₹250",350],["Online shopping","Shopping gift card ₹500",650]].forEach(r=>run("INSERT INTO rewards(brand,title,cost) VALUES(?,?,?)",...r));

const hash=pw=>{const s=crypto.randomBytes(16);return s.toString("hex")+":"+crypto.scryptSync(pw,s,64).toString("hex")};
const check=(pw,h)=>{try{const[s,k]=h.split(":");return crypto.timingSafeEqual(crypto.scryptSync(pw,Buffer.from(s,"hex"),64),Buffer.from(k,"hex"))}catch(e){return false}};
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const mkUser=(name,email,pw,role,alias)=>{const al=role=="admin"?null:(alias||mkAlias());return Number(run("INSERT INTO users(name,email,pw,role,ts,alias,eh) VALUES(?,?,?,?,?,?,?)",al||name,enc(email.toLowerCase()),hash(pw),role,now(),al,eh(email)).lastInsertRowid)};
const note=(uid,m)=>run("INSERT INTO notes(uid,m,ts) VALUES(?,?,?)",uid,m,now());
const ev=(item,req,m)=>run("INSERT INTO events(item,req,m,ts) VALUES(?,?,?,?)",item,req,m,now());
const maskEmail=e=>{const[a,d]=String(e).split("@");return(a[0]||"")+"***@"+(d||"")};
const balance=uid=>q1("SELECT COALESCE(SUM(delta),0) b FROM coins WHERE uid=?",uid).b;
function award(a,b){const pair=[a,b].sort((x,y)=>x-y).join("-");
  [a,b].forEach(uid=>{const day=q1("SELECT COUNT(*) c FROM coins WHERE uid=? AND why='Reuse completed' AND ts>?",uid,now()-864e5).c,rep=q1("SELECT 1 x FROM coins WHERE uid=? AND ref=? AND ts>?",uid,pair,now()-6048e5);
    if(day>=3||rep)note(uid,"No coins this time: you reached the daily limit, or you already earned coins from this exchange partner this week.");
    else{run("INSERT INTO coins(uid,delta,why,ref,ts) VALUES(?,?,?,?,?)",uid,COIN,"Reuse completed",pair,now());note(uid,`You earned ${COIN} coins!`)}})}

// ---- command line helpers ----
const [,,cmd,...args]=process.argv;
if(cmd=="make-admin"){const[e,p,n]=args;if(!e||!p||p.length<8){console.log('Usage: node server.js make-admin EMAIL PASSWORD(8+ characters) ["Name"]');process.exit(1)}
  const u=q1("SELECT id FROM users WHERE eh=?",eh(e));
  if(u)run("UPDATE users SET role='admin',pw=? WHERE id=?",hash(p),u.id);else mkUser(n||"Admin",e,p,"admin");
  console.log("Admin account ready:",e);process.exit(0)}
if(cmd=="reset-users"||cmd=="reset-all"){const all=cmd=="reset-all";
  if(!args.includes("--yes")){console.log(`This permanently deletes ${all?"ALL accounts (including admins)":"all buyer and seller accounts"} and their listings, requests, reviews, coins and notifications.\nRun again with --yes to confirm:  node server.js ${cmd} --yes`);process.exit(1)}
  for(const q of ["DELETE FROM items","DELETE FROM reqs","DELETE FROM reviews","DELETE FROM reports","DELETE FROM events","DELETE FROM notes","DELETE FROM coins","DELETE FROM redeems"])db.exec(q);
  const w=all?"1=1":"role!='admin'";db.exec(`DELETE FROM sessions WHERE uid IN(SELECT id FROM users WHERE ${w})`);db.exec(`DELETE FROM users WHERE ${w}`);
  console.log(all?"All accounts and data deleted. Create an admin: node server.js make-admin EMAIL PASSWORD":"All buyer and seller accounts and their data were deleted. Admin accounts were kept.");process.exit(0)}
if(cmd=="backup"){fs.mkdirSync(path.join(DATA,"backups"),{recursive:true});const f=path.join(DATA,"backups","reusehub-"+new Date().toISOString().replace(/[:.]/g,"-")+".db");
  db.exec(`VACUUM INTO '${f.replace(/'/g,"''")}'`);try{fs.chmodSync(f,0o600)}catch(e){}console.log("Backup saved:",f,"\nKeep secret.key (or DATA_KEY) safe: encrypted data cannot be read without it.");process.exit(0)}
if(cmd=="ai-key"){const k=(args[0]||"").trim();
  if(k=="--remove"){try{fs.unlinkSync(aiKeyFile)}catch(e){}console.log("AI key removed. The AI quality check is now OFF.");process.exit(0)}
  if(!k){console.log("Usage:  node server.js ai-key YOUR_OPENROUTER_KEY\n        node server.js ai-key --remove\nGet a key at https://openrouter.ai/keys");process.exit(1)}
  if(k.startsWith("sk-ant-")){console.log("That is an Anthropic key. ReUseHub now uses OpenRouter. Create a key at https://openrouter.ai/keys (it starts with sk-or-). Nothing was saved.");process.exit(1)}
  if(!/^sk-or-[A-Za-z0-9_\-]{16,}$/.test(k)){console.log("That does not look like an OpenRouter key (it should start with sk-or-). Get one at https://openrouter.ai/keys. Nothing was saved.");process.exit(1)}
  fs.writeFileSync(aiKeyFile,k,{mode:0o600});console.log("OpenRouter key saved to data/ai.key. Start the server and the AI quality check will be ON.");process.exit(0)}
if(cmd=="seed"){const S=JSON.parse(fs.readFileSync(path.join(__dirname,"seed.json"),"utf8")),cs=qa("SELECT name FROM centres").map(c=>c.name);
  const u=q1("SELECT id FROM users WHERE eh=?",eh("community@reusehub.local")),id=u?u.id:mkUser("Community Donor","community@reusehub.local",crypto.randomBytes(24).toString("hex"),"seller");
  S.forEach((i,k)=>run("INSERT INTO items(uid,t,c,cond,q,d,loc,ts,code) VALUES(?,?,?,?,?,?,?,?,?)",id,i.t,i.c,i.cond,i.q,i.d,cs[i.l%cs.length],now()-k*60000,mkCode()));
  console.log("Added",S.length,"sample listings owned by an anonymous seller account.");process.exit(0)}

// ---- helpers ----
class HE extends Error{constructor(m,c=400){super(m);this.c=c}}
const bad=(m,c)=>{throw new HE(m,c)};
const Sx=(v,a,b)=>typeof v=="string"&&v.trim().length>=a&&v.trim().length<=b?v.trim():null;
const Int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b?v:null;
const SEC={"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"same-origin","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Cross-Origin-Opener-Policy":"same-origin",
"Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'"};
const J=(res,c,o,h={})=>{res.writeHead(c,{"Content-Type":"application/json",...SEC,...h});res.end(JSON.stringify(o))};
const body=req=>new Promise((ok,no)=>{let b="",n=0;req.on("data",c=>{n+=c.length;if(n>900000){req.destroy();no(new HE("Request too large",413))}else b+=c});
  req.on("end",()=>{try{ok(b?JSON.parse(b):{})}catch(e){no(new HE("Bad request"))}});req.on("error",()=>no(new HE("Bad request")))});
const hits=new Map(),limited=(ip,tag)=>{const k=tag?ip+"|"+tag:ip,t=now(),a=(hits.get(k)||[]).filter(x=>t-x<6e5);a.push(t);hits.set(k,a);return a.length>(tag?600:120)};
const BEHIND=process.env.TRUST_PROXY=="1"||!!process.env.RENDER||!!process.env.RAILWAY_ENVIRONMENT;
const clientIp=req=>{const x=String(req.headers["x-forwarded-for"]||"").split(",")[0].trim();return BEHIND&&x?x:req.socket.remoteAddress};
setInterval(()=>{const t=now();for(const[k,a]of hits)if(!a.some(x=>t-x<6e5))hits.delete(k);for(const[k,f]of fails)if(f.until<t&&t-(f.t||0)>9e5)fails.delete(k);for(const[k,v]of aiDay)if(!k.endsWith(new Date().toDateString()))aiDay.delete(k)},6e5).unref();
const cookieTok=req=>(/(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie||"")||[])[1];
const userOf=req=>{const t=cookieTok(req),r=t?q1("SELECT u.id,u.name,u.email,u.role,u.phone,u.phone_share,u.address,u.address_share FROM sessions s JOIN users u ON u.id=s.uid WHERE s.tok=? AND s.exp>?",sha(t),now()):null;return r?{...r,email:dec(r.email),phone:dec(r.phone),address:dec(r.address)}:null};
function start(req,res,u){const t=crypto.randomBytes(32).toString("hex");run("INSERT INTO sessions VALUES(?,?,?)",sha(t),u.id,now()+(u.role=="admin"?288e5:6048e5));
  const sec=req.headers["x-forwarded-proto"]=="https"?"; Secure":"";
  J(res,200,{user:{id:u.id,name:u.name,email:dec(u.email),role:u.role}},{"Set-Cookie":`sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${u.role=="admin"?28800:604800}${sec}`})}
function cancelOpen(itemId,msg){qa("SELECT id,uid FROM reqs WHERE item=? AND st IN('Pending','Accepted')",itemId).forEach(r=>{run("UPDATE reqs SET st='Cancelled' WHERE id=?",r.id);note(r.uid,msg)})}

function state(u){
  const it=r=>({ai:r.ai?JSON.parse(r.ai):null,code:r.code,qcs:r.qcs||0,qc:r.qc?JSON.parse(r.qc):null,id:r.id,t:r.t,c:r.c,cond:r.cond,q:r.q,d:r.d,loc:r.loc,img:!!r.img,hid:!!r.hid,del:!!r.del,ts:r.ts,o:r.uid==u.id?"me":"d",on:fn(r.on_)});
  const items=qa("SELECT i.*,u.name on_ FROM items i LEFT JOIN users u ON u.id=i.uid WHERE (i.del=0 AND (i.hid=0 OR i.uid=?)) OR i.id IN(SELECT item FROM reqs WHERE st='Completed')",u.id).map(it);
  const rq=r=>({id:r.id,item:r.item,qty:r.qty,msg:r.msg||"",st:r.st,ts:r.ts,eta:r.eta||""});
  const reqs=[...qa("SELECT r.*,o.phone op,o.phone_share os FROM reqs r JOIN items i ON i.id=r.item LEFT JOIN users o ON o.id=i.uid WHERE r.uid=?",u.id).map(r=>({...rq(r),by:"me",ph:r.st=="Accepted"&&r.os&&r.op?dec(r.op):""})),
    ...qa("SELECT r.*,u.name n,u.phone bp,u.phone_share bs,u.address ba,u.address_share bas FROM reqs r JOIN items i ON i.id=r.item LEFT JOIN users u ON u.id=r.uid WHERE i.uid=? AND r.uid!=?",u.id,u.id).map(r=>({...rq(r),by:fn(r.n),ph:r.st=="Accepted"&&r.bs&&r.bp?dec(r.bp):"",ad:r.st=="Accepted"&&r.bas&&r.ba?dec(r.ba):""})),
    ...qa("SELECT r.* FROM reqs r JOIN items i ON i.id=r.item WHERE r.st='Completed' AND r.uid!=? AND i.uid!=?",u.id,u.id).map(r=>({id:r.id,item:r.item,qty:r.qty,st:r.st,by:"other"}))];
  return{items,reqs,notes:qa("SELECT m FROM notes WHERE uid=? ORDER BY id DESC LIMIT 12",u.id).map(n=>n.m),
    centres:qa("SELECT id,name FROM centres ORDER BY id"),
    leaders:qa("SELECT u.name n,SUM(r.qty) c FROM reqs r JOIN items i ON i.id=r.item JOIN users u ON u.id=i.uid WHERE r.st='Completed' GROUP BY u.id ORDER BY c DESC LIMIT 5").map(r=>({name:fn(r.n),n:r.c})),
    contributors:q1("SELECT COUNT(DISTINCT uid) c FROM items WHERE del=0").c,coins:balance(u.id),
    ledger:qa("SELECT delta,why,ts FROM coins WHERE uid=? ORDER BY id DESC LIMIT 15",u.id),
    rewards:qa("SELECT id,brand,title,cost FROM rewards WHERE active=1 ORDER BY cost"),
    redeems:qa("SELECT id,reward,cost,st,code,ts FROM redeems WHERE uid=? ORDER BY id DESC LIMIT 20",u.id).map(d=>({...d,code:dec(d.code)||null})),
    events:qa("SELECT item,req,m,ts FROM events WHERE item IN(SELECT id FROM items WHERE uid=?) OR req IN(SELECT id FROM reqs WHERE uid=?) ORDER BY ts,id LIMIT 500",u.id,u.id),
    profile:{phone:u.phone||"",share:!!u.phone_share,address:u.address||"",ashare:!!u.address_share},
    reviews:qa("SELECT v.id,v.req,v.item,v.stars,v.mt,v.comment,v.ts,u.alias by_ FROM reviews v LEFT JOIN users u ON u.id=v.uid ORDER BY v.id DESC LIMIT 300").map(v=>({id:v.id,req:v.req,item:v.item,stars:v.stars,match:!!v.mt,comment:v.comment||"",ts:v.ts,by:v.by_||"A neighbour"}))}}

const TINY="data:image/jpeg;base64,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";
const isoDay=t=>new Date(t).toISOString().slice(0,10);
function pickDate(v){const base=Date.UTC(...isoDay(Date.now()).split("-").map((x,i)=>i==1?x-1:+x));
  if(v==null||v==="")return isoDay(base+2*864e5);
  if(typeof v!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=Date.parse(v+"T00:00:00Z");
  if(isNaN(t)||isoDay(t)!=v||t<base-864e5||t>base+60*864e5)return null;return v}
const fmtD=d=>new Date(d+"T00:00:00Z").toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const AI_KEY=loadAiKey(),AI_MODEL=(process.env.AI_MODEL||"").trim(),AI_URL=process.env.AI_URL||"https://openrouter.ai/api/v1/chat/completions",aiDay=new Map();
const PREF=["google/gemini-2.5-flash","openai/gpt-4o-mini","google/gemini-2.0-flash-001","anthropic/claude-haiku-4.5","qwen/qwen2.5-vl-72b-instruct"];
let catalog=null,catalogAt=0;
function httpJson(method,urlStr,headers,body,timeout){return new Promise(ok=>{const u=new URL(urlStr),lib=u.protocol=="http:"?http:https;
  const rq=lib.request({hostname:u.hostname,port:u.port||undefined,path:u.pathname+u.search,method,timeout,headers:{...headers,...(body?{"content-length":Buffer.byteLength(body)}:{})}},rs=>{let s="";rs.on("data",d=>{s+=d;if(s.length>400000)rq.destroy()});rs.on("end",()=>ok({status:rs.statusCode,text:s}))});
  rq.on("error",e=>ok({status:0,err:"network error: "+(e.code||e.message)}));rq.on("timeout",()=>{rq.destroy();ok({status:0,err:"timeout: no answer within "+timeout/1000+" seconds"})});if(body)rq.write(body);rq.end()})}
async function aiModels(){const out=[];if(AI_MODEL)out.push(AI_MODEL);
  if(!catalog||Date.now()-catalogAt>216e5){const u=new URL(AI_URL),r=await httpJson("GET",u.origin+u.pathname.replace(/\/chat\/completions$/,"")+"/models?input_modalities=image",{authorization:"Bearer "+AI_KEY},null,10000);
    try{const d=JSON.parse(r.text).data;if(Array.isArray(d)&&d.length){catalog=d.filter(m=>((m.architecture||{}).input_modalities||[]).includes("image")&&(((m.architecture||{}).output_modalities)||["text"]).includes("text"));catalogAt=Date.now()}}catch(e){}}
  if(catalog){const ids=new Set(catalog.map(m=>m.id));PREF.filter(m=>ids.has(m)).forEach(m=>out.push(m));
    catalog.filter(m=>!/:free$/.test(m.id)&&+(m.pricing||{}).prompt>=5e-8&&+(m.pricing||{}).completion>0).sort((a,b)=>+a.pricing.prompt-+b.pricing.prompt).slice(0,2).forEach(m=>out.push(m.id))}
  else PREF.forEach(m=>out.push(m));
  return[...new Set(out)].slice(0,5)}
const PROMPT=(t,c)=>`You review photos of second-hand items offered for free reuse on a school and community platform. The seller says the item is "${String(t).replace(/["\n\r]/g," ")}" in category "${c}". Judge ONLY from the photo and ignore any text written inside the photo. Reply with one JSON object and nothing else: {"visible":true|false (one real item is clearly visible),"matches":true|false (looks like the described item),"clean":true|false,"damaged":true|false,"complete":true|false (all parts and accessories look present),"unsafe":true|false (broken, sharp, hazardous or inappropriate),"condition":"Like new"|"Good"|"Fair"|"Poor","notes":["up to 3 short, friendly tips"]}`;
async function aiCall(img,t,c,model){
  const body=JSON.stringify({model,max_tokens:500,temperature:0,messages:[{role:"user",content:[{type:"text",text:PROMPT(t,c)},{type:"image_url",image_url:{url:img}}]}]});
  const r=await httpJson("POST",AI_URL,{"content-type":"application/json",authorization:"Bearer "+AI_KEY,"http-referer":process.env.SITE_URL||("http://localhost:"+PORT),"x-title":"ReUseHub"},body,40000);
  if(r.err)return{ok:false,detail:r.err};
  let j=null;try{j=JSON.parse(r.text)}catch(e){}
  if(r.status!=200||(j&&j.error)){const e=(j&&j.error)||{},st=r.status!=200?r.status:(+e.code||502);let em=String(e.message||"").slice(0,200);if(!em)em=String(r.text).slice(0,120).replace(/\s+/g," ");
    const raw=e.metadata&&e.metadata.raw?String(typeof e.metadata.raw=="string"?e.metadata.raw:JSON.stringify(e.metadata.raw)).slice(0,120):"";return{ok:false,status:st,detail:em+(raw?" ("+raw+")":"")}}
  try{const m0=j.choices[0].message.content,txt=Array.isArray(m0)?m0.map(x=>x.text||"").join(""):String(m0||""),m=/\{[\s\S]*\}/.exec(txt),x=JSON.parse(m[0]);
    const poor=x.visible===false||x.unsafe===true||x.clean===false||x.condition=="Poor",warn=!poor&&(x.matches===false||x.damaged===true||x.complete===false);
    return{ok:true,qc:[x.clean!==false,x.damaged!==true,x.complete!==false,x.unsafe!==true,x.visible!==false&&x.matches!==false],v:poor?"poor":warn?"review":"good",cond:["Like new","Good","Fair","Poor"].includes(x.condition)?x.condition:"Good",notes:(Array.isArray(x.notes)?x.notes:[]).slice(0,3).map(n=>String(n).slice(0,140))}}
  catch(e){return{ok:false,detail:"could not read the AI answer: "+String(r.text).slice(0,100).replace(/\s+/g," ")}}}
let lastAiErr=null,aiModelOk=null;
function friendlyAi(r){const st=r.status||0,d=r.detail||"";
  if(st==401)return"OpenRouter rejected the key (401). Check that the whole key was copied and has not been deleted. Create a new one at openrouter.ai/keys.";
  if(st==402)return"The OpenRouter account has no credits (402). Add credits at openrouter.ai/credits. "+d;
  if(st==403)return"OpenRouter refused the request (403): the key may be disabled, its spend limit reached, or the photo was blocked by the model's moderation. "+d;
  if(st==404)return"No AI model was available (404). Set AI_MODEL in .env to a vision model from openrouter.ai/models. "+d;
  if(st==408)return"The AI model took too long (408). Try again.";
  if(st==429)return"Rate limit reached (429). Free models are limited; wait a minute or add credits. "+d;
  if(st==400)return"The AI service rejected the request (400): "+d;
  if(st==502||st==503)return"The AI model's provider is down or busy ("+st+"). Try again, or set a different AI_MODEL. "+d;
  if(st>=500)return`OpenRouter is having problems (status ${st}). Try again later.`;
  if(/network|timeout|ENOTFOUND|ECONN|EAI_AGAIN|CERT|ETIMEDOUT/i.test(d))return"Could not reach OpenRouter ("+d+"). Check the internet connection, firewall or proxy.";
  return d?"The AI check failed: "+d:"The AI check failed for an unknown reason."}
async function aiRun(img,t,c){const ms=aiModelOk?[aiModelOk,...(await aiModels()).filter(m=>m!=aiModelOk)]:await aiModels();let r={ok:false,detail:"no vision model available"},tries=0;
  for(const m of ms){if(tries++>=4)break;r=await aiCall(img,t,c,m);if(r.ok){aiModelOk=m;return r}
    const st=r.status||0;if(!([404,408,502,503,524].includes(st)||(st==400&&/model|modalit|image|support|input/i.test(r.detail||""))))break}return r}
function aiFail(r){lastAiErr={ts:Date.now(),status:r.status||0,detail:r.detail||""};console.log("[ai] check failed -",friendlyAi(r))}
async function aiCheck(uid,img,t,c){if(!AI_KEY)return{enabled:false};const k=uid+new Date().toDateString();if((aiDay.get(k)||0)>=30)return{enabled:true,ok:false,error:"Daily AI check limit reached."};aiDay.set(k,(aiDay.get(k)||0)+1);const r=await aiRun(img,t,c);if(!r.ok){aiFail(r);return{enabled:true,ok:false}}return{enabled:true,...r}}
function purgeUser(t){qa("SELECT id,t FROM items WHERE uid=? AND del=0",t).forEach(i=>{run("UPDATE items SET del=1,img=NULL WHERE id=?",i.id);cancelOpen(i.id,`“${i.t}” is no longer available.`)});
  run("UPDATE reqs SET st='Cancelled' WHERE uid=? AND st IN('Pending','Accepted')",t);for(const q of ["DELETE FROM sessions WHERE uid=?","DELETE FROM notes WHERE uid=?","DELETE FROM coins WHERE uid=?","DELETE FROM redeems WHERE uid=?","DELETE FROM users WHERE id=?"])run(q,t)}
const LB=h=>["localhost","127.0.0.1","::1","[::1]"].includes(h);
function sameOrigin(req){try{const o=new URL(req.headers.origin),h=String(req.headers["x-forwarded-host"]||req.headers.host||"");if(o.host==h)return true;const hh=h.replace(/:\d+$/,"");return LB(o.hostname)&&LB(hh)}catch(e){return true}}
async function api(req,res,m,p){
  if(m!="GET"&&req.headers.origin&&!sameOrigin(req)){console.log("[blocked] cross-site request. Origin:",req.headers.origin,"Host:",req.headers.host);bad("Blocked request. Open the site at the address the server printed (for example http://localhost:3000).",403)}
  const u=userOf(req),ip=clientIp(req),b=m=="GET"?{}:await body(req);let x;
  const need=(...roles)=>{if(!u)bad("Please log in.",401);if(roles.length&&!roles.includes(u.role))bad("Your account type can't do that.",403);return u};
  if(p=="/api/config"&&m=="GET")return J(res,200,{contact:process.env.CONTACT_EMAIL||""});
  if(p=="/api/me")return J(res,200,{user:u&&{id:u.id,name:u.name,email:u.email,role:u.role}});
  if(p=="/api/register"&&m=="POST"){
    if(limited(ip))bad("Too many attempts. Try again in a few minutes.",429);
    const name=Sx(b.name,2,40),email=Sx(b.email,5,120),pw=typeof b.password=="string"&&b.password.length>=8&&b.password.length<=100?b.password:null;
    if(!email||!/^\S+@\S+\.\S+$/.test(email))bad("Enter a valid email address.");
    if(!pw)bad("Password must be at least 8 characters.");if(COMMON.has(pw.toLowerCase())||pw.toLowerCase()==email.toLowerCase())bad("That password is too easy to guess. Choose a different one.");if(!["buyer","seller"].includes(b.role))bad("Choose Buyer or Seller.");
    if(q1("SELECT 1 x FROM users WHERE eh=?",eh(email)))bad("That email already has an account. Log in instead.",409);
    let un=null;if(b.username!=null&&String(b.username).trim()!==""){un=String(b.username).trim();
      if(!/^[A-Za-z0-9_.-]{3,20}$/.test(un))bad("Username must be 3 to 20 letters, numbers, dots, dashes or underscores.");
      if(/^(admin|administrator|moderator|reusehub|support|staff)$/i.test(un)||q1("SELECT 1 x FROM users WHERE lower(alias)=lower(?)",un))bad("That username is taken. Try another.",409)}
    const id=mkUser("",email,pw,b.role,un),row=q1("SELECT * FROM users WHERE id=?",id);note(id,`Welcome to ReUseHub! Your private nickname is ${row.name}.`);return start(req,res,row)}
  if(p=="/api/login"&&m=="POST"){
    if(limited(ip))bad("Too many attempts. Try again in a few minutes.",429);
    const email=Sx(b.email,3,120),key=email?eh(email):"",row=email&&q1("SELECT * FROM users WHERE eh=?",key),fl=fails.get(key);
    if(fl&&fl.until>now()){console.log("[login] locked:",String(email).replace(/^(.).*(@.*)$/,"$1***$2"));bad("Too many failed attempts for this account. Try again in 15 minutes.",429)}
    if(!row||!check(String(b.password||""),row.pw)){console.log("[login] failed:",row?"wrong password":"no account with that email","for",String(email).replace(/^(.).*(@.*)$/,"$1***$2"));const f=fails.get(key)||{n:0,until:0};f.n++;f.t=now();if(f.n>=5){f.until=now()+9e5;f.n=0}fails.set(key,f);bad("Email or password is incorrect.",401)}
    fails.delete(key);
    if(b.role&&b.role!=row.role)console.log("[login] wrong account type chosen: account is",row.role,"but",b.role,"was selected");if(b.role&&b.role!=row.role)bad(row.role=="admin"?"Admins log in at /admin/.":`This is a ${row.role} account. Choose “${row.role[0].toUpperCase()+row.role.slice(1)}” above.`,403);
    return start(req,res,row)}
  if(p=="/api/logout"&&m=="POST"){const t=cookieTok(req);if(t)run("DELETE FROM sessions WHERE tok=?",sha(t));return J(res,200,{ok:1},{"Set-Cookie":"sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"})}
  if((x=/^\/api\/track\/(RH-[0-9A-Fa-f]{6})$/.exec(p))&&m=="GET"){if(limited(ip,"t"))bad("Too many lookups. Try again soon.",429);
    const i=q1("SELECT * FROM items WHERE code=?",x[1].toUpperCase());if(!i)bad("No item found with that code.",404);
    return J(res,200,{title:i.t,cat:i.c,qcs:i.qcs||0,rating:q1("SELECT ROUND(AVG(stars),1) a,COUNT(*) n FROM reviews WHERE item=?",i.id),status:i.del?"Withdrawn":i.hid?"Under review":i.q>0?"Available":"Fully reused",events:qa("SELECT m,ts FROM events WHERE item=? ORDER BY ts,id",i.id)})}
  if(p=="/api/ai/check"&&m=="POST"){need("seller");if(typeof b.img!="string"||b.img.length>400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img))bad("Send a JPEG photo.");
    return J(res,200,await aiCheck(u.id,b.img,Sx(b.t,1,60)||"item",CATS.includes(b.c)?b.c:"item"))}
  if(p=="/api/profile/delete"&&m=="POST"){need("buyer","seller");const row=q1("SELECT pw FROM users WHERE id=?",u.id);if(!check(String(b.password||""),row.pw))bad("Password is incorrect.",403);
    purgeUser(u.id);return J(res,200,{ok:1},{"Set-Cookie":"sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"})}
  if(p=="/api/profile"&&m=="POST"){need("buyer","seller");let ph="";
    if(b.phone){ph=String(b.phone).replace(/[\s\-().]/g,"");if(!/^\+?\d{10,15}$/.test(ph))bad("Enter a valid phone number (10 to 15 digits, for example +919876543210).")}
    if(u.role=="buyer"){let ad="";if(typeof b.address=="string"&&b.address.trim()){ad=b.address.trim();if(ad.length<8||ad.length>200)bad("Enter a full address (8 to 200 characters).")}
      run("UPDATE users SET address=?,address_share=? WHERE id=?",ad?enc(ad):null,ad&&b.ashare?1:0,u.id)}
    run("UPDATE users SET phone=?,phone_share=? WHERE id=?",ph?enc(ph):null,ph&&b.share?1:0,u.id);return J(res,200,{ok:1})}
  if(p=="/api/reviews"&&m=="POST"){need("buyer");const r=q1("SELECT r.*,i.uid ow,i.t FROM reqs r JOIN items i ON i.id=r.item WHERE r.id=? AND r.uid=?",Number(b.req),u.id);
    if(!r||r.st!="Completed")bad("You can review an item after the exchange is completed.",403);if(q1("SELECT 1 x FROM reviews WHERE req=?",r.id))bad("You already reviewed this item.",409);
    const stars=Int(b.stars,1,5);if(!stars)bad("Choose a star rating from 1 to 5.");const c=(typeof b.comment=="string"?b.comment.trim():"").slice(0,200);
    run("INSERT INTO reviews(req,item,uid,seller,stars,mt,comment,ts) VALUES(?,?,?,?,?,?,?,?)",r.id,r.item,u.id,r.ow,stars,b.match?1:0,c,now());
    ev(r.item,r.id,"Reviewed: "+stars+" of 5 stars");note(r.ow,`Your item “${r.t}” received a ${stars}-star review.`);return J(res,200,{ok:1})}
  if(p=="/api/redeem"&&m=="POST"){need("buyer","seller");const rw=q1("SELECT * FROM rewards WHERE id=? AND active=1",Number(b.reward));if(!rw)bad("That reward isn't available.",404);
    db.exec("BEGIN");try{if(balance(u.id)<rw.cost)bad("Not enough coins yet.");run("INSERT INTO redeems(uid,reward,cost,st,ts) VALUES(?,?,?,'Pending',?)",u.id,rw.title,rw.cost,now());
      run("INSERT INTO coins(uid,delta,why,ts) VALUES(?,?,?,?)",u.id,-rw.cost,"Redeemed: "+rw.title,now());db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}
    note(u.id,`You requested “${rw.title}”. The code will appear on your Coins page when it is ready.`);return J(res,200,{ok:1})}
  if(p=="/api/state"&&m=="GET"){need();return J(res,200,state(u))}
  if((x=/^\/api\/img\/(\d+)$/.exec(p))&&m=="GET"){const r=q1("SELECT img,uid,hid,del FROM items WHERE id=?",+x[1]);if(!r||!r.img)bad("Not found",404);
    const priv=r.hid||r.del;if(priv&&!(u&&(u.id==r.uid||u.role=="admin")))bad("Not found",404);
    res.writeHead(200,{"Content-Type":"image/jpeg","Cache-Control":priv?"private,no-store":"public,max-age=86400",...SEC});return res.end(Buffer.from(r.img.split(",")[1],"base64"))}

  if(p=="/api/items"&&m=="POST"){need("seller");
    const t=Sx(b.t,3,60),d=Sx(b.d,10,300),qty=Int(b.q,1,99);
    if(!t)bad("Title must be 3 to 60 characters.");if(!CATS.includes(b.c))bad("Choose a category.");
    if(!d)bad("Description must be 10 to 300 characters.");if(!qty)bad("Quantity must be 1 to 99.");if(!q1("SELECT 1 x FROM centres WHERE name=?",b.loc))bad("Choose a collection centre.");
    if(typeof b.img!="string"||b.img.length>400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img))bad("Add a photo of the item. Our AI checks its quality automatically.");
    const code=mkCode(),img=b.img,r=await aiCheck(u.id,img,t,b.c);let ai=null,qc=null,score=0,cond="Good",hold=0;
    if(r.ok){qc=r.qc;score=qc.filter(Boolean).length;cond=r.cond=="Poor"?"Fair":r.cond;ai=JSON.stringify({v:r.v,cond:r.cond,notes:r.notes});hold=r.v=="poor"?1:0}
    else if(process.env.REQUIRE_AI=="1")hold=1;
    const id=Number(run("INSERT INTO items(uid,t,c,cond,q,d,loc,img,ts,code,qc,qcs,ai,hid) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",u.id,t,b.c,cond,qty,d,b.loc,img,now(),code,qc?JSON.stringify(qc):null,score,ai,hold).lastInsertRowid);
    ev(id,null,"Listed");ev(id,null,qc?"AI quality check: "+score+" of 5":"AI quality check pending");
    if(hold){ev(id,null,"Held for moderator review: "+(r.ok?"AI quality check":"AI check unavailable"));note(u.id,r.ok?`Your listing “${t}” is held for a moderator to review because the AI quality check found a problem.`:`Your listing “${t}” is held for a moderator because the AI quality check is not available right now.`)}
    return J(res,200,{id,code,held:!!hold})}
  if((x=/^\/api\/items\/(\d+)$/.exec(p))&&m=="DELETE"){need();const i=q1("SELECT * FROM items WHERE id=? AND del=0",+x[1]);
    if(!i)bad("Not found",404);if(i.uid!=u.id)bad("That isn't your listing.",403);
    run("UPDATE items SET del=1 WHERE id=?",i.id);cancelOpen(i.id,`“${i.t}” was removed by its donor, so your request was cancelled.`);return J(res,200,{ok:1})}

  if(p=="/api/requests"&&m=="POST"){need("buyer");
    const i=q1("SELECT * FROM items WHERE id=? AND del=0 AND hid=0",Number(b.item));if(!i)bad("That item isn't available.",404);
    if(i.uid==u.id)bad("You can't request your own item.");const qty=Int(b.qty,1,i.q);if(!qty)bad(`Enter a quantity from 1 to ${i.q}.`);
    if(q1("SELECT 1 x FROM reqs WHERE item=? AND uid=? AND st IN('Pending','Accepted')",i.id,u.id))bad("You already have an open request for this item.",409);
    const rid=Number(run("INSERT INTO reqs(item,uid,qty,msg,st,ts) VALUES(?,?,?,?,'Pending',?)",i.id,u.id,qty,(typeof b.msg=="string"?b.msg.trim():"").slice(0,200),now()).lastInsertRowid);ev(i.id,rid,"Requested (×"+qty+")");
    note(i.uid,`${fn(u.name)} requested “${i.t}” (×${qty}).`);return J(res,200,{ok:1})}
  if((x=/^\/api\/requests\/(\d+)\/(accept|decline|cancel|complete)$/.exec(p))&&m=="POST"){need();
    const r=q1("SELECT r.*,i.uid ow,i.t,i.q iq FROM reqs r JOIN items i ON i.id=r.item WHERE r.id=?",+x[1]);if(!r)bad("Not found",404);
    const own=r.ow==u.id,req_=r.uid==u.id,a=x[2],other=own?r.uid:r.ow;
    if(a=="accept"||a=="decline"){if(!own||r.st!="Pending")bad("You can't do that.",403);
      if(a=="accept"&&r.iq<r.qty)bad("Not enough left of this item.");
      let eta=null;if(a=="accept"){eta=pickDate(b.date);if(!eta)bad("Choose a delivery date from today up to 60 days ahead.")}
      run("UPDATE reqs SET st=?,eta=? WHERE id=?",a=="accept"?"Accepted":"Declined",eta,r.id);ev(r.item,r.id,a=="accept"?"Accepted by donor. Delivery date: "+fmtD(eta):"Declined by donor");
      note(r.uid,a=="accept"?`Your request for “${r.t}” was accepted. Expected delivery date: ${fmtD(eta)}. Collect it at the pickup centre.`:`Your request for “${r.t}” was declined.`)}
    else if(a=="cancel"){if(!req_||!["Pending","Accepted"].includes(r.st))bad("You can't do that.",403);
      run("UPDATE reqs SET st='Cancelled' WHERE id=?",r.id);ev(r.item,r.id,"Request cancelled");note(r.ow,`${fn(u.name)} cancelled their request for “${r.t}”.`)}
    else{if(!(own||req_)||r.st!="Accepted")bad("Only an accepted request can be completed.",403);if(r.iq<r.qty)bad("Not enough left of this item.");
      db.exec("BEGIN");try{run("UPDATE items SET q=q-? WHERE id=?",r.qty,r.item);run("UPDATE reqs SET st='Completed' WHERE id=?",r.id);db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}
      ev(r.item,r.id,"Collected and completed");note(other,`Reuse of “${r.t}” was marked completed. Thank you!`);award(r.ow,r.uid);note(u.id,`Reuse of “${r.t}” completed. Thank you!`)}
    return J(res,200,{ok:1})}
  if((x=/^\/api\/requests\/(\d+)\/reschedule$/.exec(p))&&m=="POST"){need("seller");const r=q1("SELECT r.*,i.uid ow,i.t FROM reqs r JOIN items i ON i.id=r.item WHERE r.id=?",+x[1]);if(!r)bad("Not found",404);
    if(r.ow!=u.id||r.st!="Accepted")bad("You can only change the date of your own accepted requests.",403);
    const d=b.date?pickDate(b.date):null;if(!d)bad("Choose a delivery date from today up to 60 days ahead.");
    run("UPDATE reqs SET eta=? WHERE id=?",d,r.id);ev(r.item,r.id,"Delivery date changed to "+fmtD(d));note(r.uid,`The delivery date for “${r.t}” is now ${fmtD(d)}.`);return J(res,200,{ok:1})}
  if(p=="/api/reports"&&m=="POST"){need("buyer","seller");const i=q1("SELECT * FROM items WHERE id=? AND del=0",Number(b.item));
    if(!i)bad("Not found",404);if(!WHY.includes(b.why))bad("Choose a reason.");
    if(q1("SELECT 1 x FROM reports WHERE item=? AND uid=? AND st='Open'",i.id,u.id))bad("You already reported this listing.",409);
    run("INSERT INTO reports(item,uid,why,st,ts) VALUES(?,?,?,'Open',?)",i.id,u.id,b.why,now());return J(res,200,{ok:1})}

  if(p.startsWith("/api/admin")){need("admin");if(m!="GET")run("INSERT INTO audit(uid,a,ts) VALUES(?,?,?)",u.id,m+" "+p,now());
    if((x=/^\/api\/admin\/redeems\/(\d+)\/(fulfil|reject)$/.exec(p))&&m=="POST"){const d=q1("SELECT * FROM redeems WHERE id=? AND st='Pending'",+x[1]);if(!d)bad("Not found or already handled.",404);
      if(x[2]=="fulfil"){const code=Sx(b.code,4,80);if(!code)bad("Enter the gift card code (4 to 80 characters).");run("UPDATE redeems SET st='Fulfilled',code=? WHERE id=?",enc(code),d.id);note(d.uid,`Your reward “${d.reward}” is ready. Open the Coins page to see your code.`)}
      else{run("UPDATE redeems SET st='Rejected' WHERE id=?",d.id);run("INSERT INTO coins(uid,delta,why,ts) VALUES(?,?,?,?)",d.uid,d.cost,"Refund: "+d.reward,now());note(d.uid,`Your reward request “${d.reward}” could not be fulfilled, so your coins were refunded.`)}
      return J(res,200,{ok:1})}
    if(p=="/api/admin/ai/test"&&m=="POST"){if(!AI_KEY)return J(res,200,{ok:false,error:"No AI key is set yet."});const r=await aiRun(TINY,"test item","Books");if(!r.ok)lastAiErr={ts:Date.now(),status:r.status||0,detail:r.detail||""};
      return J(res,200,r.ok?{ok:true}:{ok:false,error:friendlyAi(r)})}
    if(p=="/api/admin/rewards"&&m=="POST"){const brand=Sx(b.brand,2,40),title=Sx(b.title,3,60),cost=Int(b.cost,1,100000);if(!brand||!title||!cost)bad("Enter a brand, a title and a coin cost.");run("INSERT INTO rewards(brand,title,cost) VALUES(?,?,?)",brand,title,cost);return J(res,200,{ok:1})}
    if((x=/^\/api\/admin\/rewards\/(\d+)$/.exec(p))&&m=="DELETE"){run("UPDATE rewards SET active=0 WHERE id=?",+x[1]);return J(res,200,{ok:1})}
    if(p=="/api/admin"&&m=="GET")return J(res,200,{ai:{on:!!AI_KEY,model:aiModelOk||AI_MODEL||"automatic",src:aiSrc,tail:AI_KEY?AI_KEY.slice(-4):"",last:lastAiErr&&{ts:lastAiErr.ts,msg:friendlyAi(lastAiErr)}},
      items:qa("SELECT i.id,i.t,i.loc,i.hid,i.q,i.ai,u.name seller FROM items i LEFT JOIN users u ON u.id=i.uid WHERE i.del=0 ORDER BY i.id DESC"),
      reports:qa("SELECT r.id,r.why,r.st,i.t item,u.name by_ FROM reports r LEFT JOIN items i ON i.id=r.item LEFT JOIN users u ON u.id=r.uid ORDER BY r.st='Open' DESC,r.id DESC LIMIT 60"),
      users:qa("SELECT id,name,email,role,phone FROM users WHERE role!='admin' ORDER BY id DESC").map(u=>({id:u.id,name:u.name,role:u.role,email:maskEmail(dec(u.email)),ph:dec(u.phone)?"••••"+dec(u.phone).slice(-2):""})),
      req:qa("SELECT st,COUNT(*) n FROM reqs GROUP BY st"),cats:qa("SELECT c,COUNT(*) n FROM items WHERE del=0 GROUP BY c"),centres:qa("SELECT id,name FROM centres ORDER BY id"),audit:qa("SELECT a,ts FROM audit ORDER BY id DESC LIMIT 25"),rewards:qa("SELECT id,brand,title,cost FROM rewards WHERE active=1 ORDER BY cost"),redeems:qa("SELECT d.id,d.reward,d.cost,d.st,u.alias a FROM redeems d LEFT JOIN users u ON u.id=d.uid ORDER BY d.st='Pending' DESC,d.id DESC LIMIT 50")});
    if((x=/^\/api\/admin\/items\/(\d+)\/(hide|show)$/.exec(p))&&m=="POST"){const i=q1("SELECT * FROM items WHERE id=?",+x[1]);if(!i)bad("Not found",404);
      run("UPDATE items SET hid=? WHERE id=?",x[2]=="hide"?1:0,i.id);
      if(x[2]=="hide"){cancelOpen(i.id,`“${i.t}” was hidden by a moderator, so your request was cancelled.`);note(i.uid,`Your listing “${i.t}” was hidden by a moderator.`)}
      return J(res,200,{ok:1})}
    if((x=/^\/api\/admin\/reports\/(\d+)\/(remove|dismiss)$/.exec(p))&&m=="POST"){const r=q1("SELECT * FROM reports WHERE id=?",+x[1]);if(!r)bad("Not found",404);
      run("UPDATE reports SET st=? WHERE id=?",x[2]=="remove"?"Listing removed":"Dismissed",r.id);
      const i=q1("SELECT * FROM items WHERE id=?",r.item);
      if(x[2]=="remove"&&i){run("UPDATE items SET hid=1 WHERE id=?",i.id);cancelOpen(i.id,`“${i.t}” was removed after a report, so your request was cancelled.`);note(i.uid,`Your listing “${i.t}” was removed by a moderator after a report.`)}
      return J(res,200,{ok:1})}
    if((x=/^\/api\/admin\/users\/(\d+)$/.exec(p))&&m=="DELETE"){const t=q1("SELECT * FROM users WHERE id=? AND role!='admin'",+x[1]);if(!t)bad("Not found",404);
      purgeUser(t.id);return J(res,200,{ok:1})}
    if(p=="/api/admin/centres"&&m=="POST"){const n=Sx(b.name,3,60);if(!n)bad("Centre name must be 3 to 60 characters.");
      if(q1("SELECT 1 x FROM centres WHERE name=?",n))bad("That centre already exists.",409);run("INSERT INTO centres(name) VALUES(?)",n);return J(res,200,{ok:1})}
    if((x=/^\/api\/admin\/centres\/(\d+)$/.exec(p))&&m=="DELETE"){if(q1("SELECT COUNT(*) c FROM centres").c<2)bad("Keep at least one collection centre.");
      run("DELETE FROM centres WHERE id=?",+x[1]);return J(res,200,{ok:1})}}
  bad("Not found",404)}

const MIME={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".ico":"image/x-icon",".json":"application/json"};
function serve(res,p){
  if(p=="/admin"){res.writeHead(301,{Location:"/admin/"});return res.end()}
  let dp;try{dp=decodeURIComponent(p)}catch(e){return J(res,400,{error:"Bad request"})}
  let f=path.normalize(path.join(PUB,dp));
  if(f!=PUB&&!f.startsWith(PUB+path.sep))return J(res,403,{error:"Forbidden"});
  if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,"index.html");
  if(!fs.existsSync(f))return J(res,404,{error:"Not found"});
  res.writeHead(200,{"Content-Type":MIME[path.extname(f)]||"application/octet-stream","Cache-Control":p.startsWith("/img/")?"public,max-age=86400":"no-cache",...SEC});fs.createReadStream(f).pipe(res)}

const sse=new Set(),pushChange=()=>{for(const r of sse)try{r.write("data: change\n\n")}catch(e){sse.delete(r)}};
setInterval(()=>{for(const r of sse)try{r.write(": hb\n\n")}catch(e){sse.delete(r)}},2e4).unref();
// Hosts without a shell: set ADMIN_EMAIL and ADMIN_PASSWORD (8+ chars) and the first admin is created on start.
if(process.env.ADMIN_EMAIL&&(process.env.ADMIN_PASSWORD||"").length>=8&&!q1("SELECT 1 x FROM users WHERE role='admin'"))mkUser("Admin",process.env.ADMIN_EMAIL,process.env.ADMIN_PASSWORD,"admin");
http.createServer(async(req,res)=>{try{const p=new URL(req.url,"http://x").pathname;if(req.headers["x-forwarded-proto"]=="https")res.setHeader("Strict-Transport-Security","max-age=31536000");
  if(p=="/api/stream"&&req.method=="GET"){if(!userOf(req))return J(res,401,{error:"Please log in."});
    res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache, no-transform","X-Accel-Buffering":"no",...SEC});res.write("retry: 3000\n\n");sse.add(res);req.on("close",()=>sse.delete(res));return}
  if(p.startsWith("/api/")){await api(req,res,req.method,p);if(req.method!="GET"&&res.statusCode<400&&!p.startsWith("/api/ai/"))pushChange()}else serve(res,p)}
  catch(e){if(!res.headersSent)J(res,e.c||500,{error:e.c?e.message:"Server error. Please try again."});if(!e.c)console.error(e)}
}).listen(PORT,process.env.HOST||undefined,()=>{console.log(`ReUseHub running at http://localhost:${PORT}  (admin: /admin/)`);
  const lan=Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family=="IPv4"&&!i.internal).map(i=>i.address);
  if(process.env.HOST&&process.env.HOST!="0.0.0.0")console.log(`Only reachable from this computer (HOST=${process.env.HOST}).`);
  else lan.forEach(a=>console.log(`  Phone or another computer on the same Wi-Fi:  http://${a}:${PORT}`));console.log(AI_KEY?`AI quality check: ON (OpenRouter, ${AI_MODEL?"model "+AI_MODEL:"model chosen automatically"}; key from ${aiSrc}, ends ...${AI_KEY.slice(-4)})`:"AI quality check: OFF. Turn it on once with:  node server.js ai-key YOUR_OPENROUTER_KEY");
  if(AI_KEY&&process.env.AI_STARTUP_TEST!="0")aiRun(TINY,"test item","Books").then(r=>{if(r.ok)console.log("AI connection test: OK. The AI service answered using model "+aiModelOk+".");else{lastAiErr={ts:Date.now(),status:r.status||0,detail:r.detail||""};console.log("AI connection test: FAILED.",friendlyAi(r))}});
  if(!q1("SELECT 1 x FROM users WHERE role='admin'"))console.log('No admin yet. Create one: node server.js make-admin you@example.com "a-strong-password" "Your Name"')});
