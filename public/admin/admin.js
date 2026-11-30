/* ReUseHub admin console. Every action is checked on the server (admin role required). */
const $=s=>document.querySelector(s),esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function api(m,u,b){const r=await fetch(u,{method:m,credentials:"same-origin",headers:b?{"Content-Type":"application/json"}:{},body:b?JSON.stringify(b):undefined});
  let d={};try{d=await r.json()}catch(e){}if(!r.ok){const er=new Error(d.error||"Something went wrong.");er.status=r.status;throw er}return d}
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove("on"),2600)}
function login(){
  $("#ob").style.display="none";
  $("#app").innerHTML=`<div class="w"><div class="lg box"><h1>Admin login</h1><p class="mu">For ReUseHub moderators only.</p>
  <form id="lf" novalidate><label for="le">Email</label><input id="le" name="email" type="email" autocomplete="username">
  <label for="lp">Password</label><div class="pw"><input id="lp" name="pw" type="password" autocomplete="current-password"><button type="button" class="pwb" data-pw aria-pressed="false" aria-label="Show password">Show</button></div>
  <div class="err" id="lerr" role="alert"></div><button class="btn" style="width:100%">Log in</button></form></div></div>`;
}
async function load(){
  try{const me=await api("GET","/api/me");if(!me.user||me.user.role!="admin")return login();dash(await api("GET","/api/admin"))}catch(e){login()}
}
function dash(D){
  $("#ob").style.display="";
  const open=D.reports.filter(r=>r.st=="Open"),st=Object.fromEntries(D.req.map(r=>[r.st,r.n])),cn=Object.fromEntries(D.cats.map(r=>[r.c,r.n]));
  const CATS=["Books","School Supplies","Clothing","Toys","Electronics","Furniture","Sports","Household"];
  $("#app").innerHTML=`<div class="w sec"><h1 style="font-size:2.2rem">Admin dashboard</h1>
  ${D.ai?`<div class="qcb" style="margin:14px 0"><b>🤖 AI quality check: ${D.ai.on?"ON":"OFF"}</b>${D.ai.on?` <span class="mu">(${esc(D.ai.model)}; key from ${esc(D.ai.src)}, ends ...${esc(D.ai.tail)})</span> <button class="btn g s" data-act="aitest">Test connection</button> <span id="aitr" class="mu" role="status"></span>${D.ai.last?`<div class="mu" style="margin-top:6px">⚠️ Last problem (${new Date(D.ai.last.ts).toLocaleString()}): ${esc(D.ai.last.msg)}</div>`:""}`:`<div class="mu">Switch it on once: stop the server, run <code>node server.js ai-key YOUR_OPENROUTER_KEY</code>, then start the server again.</div>`}</div>`:""}
  <div class="stats"><div class="st"><b>${D.items.length}</b>listings</div><div class="st"><b>${D.items.filter(i=>i.hid).length}</b>hidden</div><div class="st"><b>${open.length}</b>open reports</div><div class="st"><b>${st.Completed||0}</b>completed donations</div><div class="st"><b>${D.users.length}</b>accounts</div></div>
  <div class="two" style="margin-top:24px"><div class="box"><h2>Reports</h2>${D.reports.length?D.reports.map(r=>`<div class="row"><div class="m"><b>${esc(r.item||"Deleted listing")}</b><div class="mu">${esc(r.why)} · reported by ${esc((r.by_||"someone"))}</div><span class="tag ${r.st=="Open"?"x":""}">${esc(r.st)}</span></div>${r.st=="Open"?`<button class="btn d s" data-act="rrem" data-id="${r.id}">Remove listing</button> <button class="btn g s" data-act="rdis" data-id="${r.id}">Dismiss</button>`:""}</div>`).join(""):`<p class="mu">No reports yet.</p>`}</div>
  <div class="box"><h2>Requests and categories</h2><p class="mu">${Object.keys(st).length?Object.entries(st).map(([k,v])=>`${esc(k)}: ${v}`).join(" · "):"No requests yet."}</p>${CATS.map(c=>`<div class="br"><span>${c}</span><div class="bar" style="width:${Math.min(100,(cn[c]||0)*6)}%"></div><b>${cn[c]||0}</b></div>`).join("")}</div></div>
  <div class="two" style="margin-top:24px"><div class="box"><h2>All listings</h2>${D.items.length?D.items.map(i=>`<div class="row"><span class="m"><b>${esc(i.t)}</b> <span class="mu">${esc(i.loc)} · ${esc((i.seller||""))}</span> ${i.hid?`<span class="tag x">Hidden</span>`:""}${(()=>{try{const q=JSON.parse(i.ai);return q?` <span class="tag ${q.v=="poor"?"x":""}">AI: ${esc(q.v)}</span>`:` <span class="tag w">AI: pending</span>`}catch(e){return""}})()}</span><button class="btn g s" data-act="${i.hid?"show":"hide"}" data-id="${i.id}">${i.hid?"Restore":"Hide"}</button></div>`).join(""):`<p class="mu">No listings yet.</p>`}</div>
  <div class="box"><h2>Accounts</h2>${D.users.length?D.users.map(u=>`<div class="row"><span class="m"><b>${esc(u.name)}</b> <span class="tag">${esc(u.role)}</span><div class="mu">${esc(u.email)}${u.ph?` · phone ${esc(u.ph)}`:""}</div></span><button class="btn d s" data-act="ru" data-id="${u.id}">Remove</button></div>`).join(""):`<p class="mu">No accounts yet.</p>`}</div></div>
  <div class="two" style="margin-top:24px"><div class="box"><h2>Gift card requests</h2><p class="mu">Buy or issue the gift card yourself, paste its code, and press Deliver. The user sees it on their Coins page.</p>${(D.redeems||[]).length?D.redeems.map(d=>`<div class="row"><div class="m"><b>${esc(d.reward)}</b><div class="mu">${esc(d.a||"user")} · ${d.cost} coins · ${esc(d.st)}</div>${d.st=="Pending"?`<input id="rc${d.id}" placeholder="Gift card code" maxlength="80" aria-label="Gift card code" style="margin-top:6px">`:""}</div>${d.st=="Pending"?`<button class="btn s" data-act="rf" data-id="${d.id}">Deliver</button> <button class="btn g s" data-act="rj" data-id="${d.id}">Refund</button>`:""}</div>`).join(""):`<p class="mu">No requests yet.</p>`}</div>
<div class="box"><h2>Rewards catalogue</h2>${(D.rewards||[]).map(r=>`<div class="row"><span class="m"><b>${esc(r.title)}</b> <span class="mu">${esc(r.brand)} · ${r.cost} coins</span></span><button class="btn g s" data-act="rwdel" data-id="${r.id}">Remove</button></div>`).join("")}
<form id="rwf" class="fl" style="margin-top:12px"><input name="brand" placeholder="Brand" maxlength="40" aria-label="Brand"><input name="title" placeholder="Gift card title" maxlength="60" aria-label="Title"><input name="cost" type="number" min="1" placeholder="Coins" aria-label="Coin cost"><button class="btn s">Add reward</button></form></div></div>
<div class="box" style="margin-top:24px"><h2>Activity log</h2><p class="mu">Your most recent admin actions.</p>${(D.audit||[]).map(x=>`<div class="row"><span class="m mu">${new Date(x.ts).toLocaleString()} · ${esc(x.a)}</span></div>`).join("")||`<p class="mu">No actions yet.</p>`}</div>
<div class="box" style="margin-top:24px"><h2>Collection centres</h2><p class="mu">Sellers choose from these pickup points. Use schools, community centres or libraries.</p>
  ${D.centres.map(c=>`<div class="row"><span class="m">${esc(c.name)}</span><button class="btn g s" data-act="cdel" data-id="${c.id}">Remove</button></div>`).join("")}
  <form id="cf" class="sf" style="margin-top:14px;max-width:none"><input name="name" maxlength="60" placeholder="New centre name" aria-label="New centre name"><button class="btn">Add centre</button></form></div></div>`;
}
document.addEventListener("submit",async e=>{
  e.preventDefault();const f=new FormData(e.target);
  if(e.target.id=="lf"){try{await api("POST","/api/login",{email:(f.get("email")||"").trim(),password:f.get("pw")||"",role:"admin"});load()}catch(x){$("#lerr").textContent=x.message}}
  if(e.target.id=="rwf"){try{await api("POST","/api/admin/rewards",{brand:f.get("brand"),title:f.get("title"),cost:+f.get("cost")});toast("Reward added");load()}catch(x){toast(x.message)}}
  if(e.target.id=="cf"){try{await api("POST","/api/admin/centres",{name:f.get("name")});toast("Centre added");load()}catch(x){toast(x.message)}}
});
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-act]");if(!b)return;const a=b.dataset.act,id=b.dataset.id;
  try{
    if(a=="aitest"){const o=$("#aitr");o.textContent="Testing…";try{const r=await api("POST","/api/admin/ai/test",{});o.textContent=r.ok?"✅ The AI service answered. It is working.":"⚠️ "+r.error}catch(x){o.textContent="⚠️ "+x.message}return}
    if(a=="out"){await api("POST","/api/logout",{});return login()}
    if(a=="ru"&&!confirm("Remove this account and its listings?"))return;
    if(a=="rf"){await api("POST",`/api/admin/redeems/${id}/fulfil`,{code:$("#rc"+id).value});toast("Delivered");load();return}
    const R={hide:["POST",`/api/admin/items/${id}/hide`],show:["POST",`/api/admin/items/${id}/show`],rrem:["POST",`/api/admin/reports/${id}/remove`],rdis:["POST",`/api/admin/reports/${id}/dismiss`],ru:["DELETE",`/api/admin/users/${id}`],cdel:["DELETE",`/api/admin/centres/${id}`],rj:["POST",`/api/admin/redeems/${id}/reject`],rwdel:["DELETE",`/api/admin/rewards/${id}`]}[a];
    if(!R)return;await api(R[0],R[1],R[0]=="POST"?{}:undefined);toast("Done");load();
  }catch(x){toast(x.message)}
});
load();
document.addEventListener("click",e=>{const p=e.target.closest("[data-pw]");if(!p)return;const i=p.previousElementSibling,h=i.type=="password";i.type=h?"text":"password";p.textContent=h?"Hide":"Show";p.setAttribute("aria-pressed",h);p.setAttribute("aria-label",h?"Hide password":"Show password")});
