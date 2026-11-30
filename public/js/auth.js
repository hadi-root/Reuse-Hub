/* ReUseHub login for buyers and sellers. Passwords are hashed and checked on the server. */
const AUTH=(()=>{
const q=s=>document.querySelector(s);
const ROLES={buyer:["Buyer","Request items"],seller:["Seller","List items"]};
let cur=null,role="buyer",reg=false;
async function call(u,b){
  const r=await fetch(u,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(b||{})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(d.error||"Something went wrong. Please try again.");return d}
async function init(){
  try{const r=await fetch("/api/me",{credentials:"same-origin"}),d=await r.json();cur=d.user&&d.user.role!="admin"?d.user:null}catch(e){cur=null}}
function show(){
  const kept={e:(q("#le")||{}).value||"",p:(q("#lp")||{}).value||"",u:(q("#lu")||{}).value||""};
  q("#app").innerHTML=`<div class="w"><div class="lg box">
  <h1>Welcome to ReUseHub</h1><p class="mu">Choose your account type, then log in or create an account.</p>
  <div class="rts" role="group" aria-label="Account type">${Object.keys(ROLES).map(k=>`<button type="button" class="rt ${k==role?"on":""}" data-r="${k}" aria-pressed="${k==role}"><b>${ROLES[k][0]}</b><span>${ROLES[k][1]}</span></button>`).join("")}</div>
  <form id="lf" novalidate>
  ${reg?`<label for="lu">Username (optional)</label><input id="lu" name="username" autocomplete="username" maxlength="20" placeholder="e.g. green_otter"><p class="mu" style="margin:4px 0 0;font-size:.85rem">3 to 20 letters, numbers, dots, dashes or underscores. Others will see it, so please don’t use your real name. Leave it blank and we’ll give you a random nickname.</p>`:""}
  <label for="le">Email</label><input id="le" name="email" type="email" autocomplete="email">
  <label for="lp">Password${reg?" (at least 8 characters)":""}</label><div class="pw"><input id="lp" name="pw" type="password" autocomplete="${reg?"new-password":"current-password"}"><button type="button" class="pwb" data-pw aria-pressed="false" aria-label="Show password">Show</button></div>
  <div class="err" id="lerr" role="alert"></div>
  <button class="btn" style="width:100%">${reg?"Create "+ROLES[role][0]+" account":"Log in as "+ROLES[role][0]}</button></form>
  <p style="text-align:center"><button type="button" class="lk" data-t="1">${reg?"Already have an account? Log in":"New here? Create an account"}</button></p>
  <p class="mu" style="text-align:center;font-size:.85rem">Moderator? <a href="/admin/" style="text-decoration:underline">Admin login</a></p>
  </div></div>`;
  if(kept.e)q("#le").value=kept.e;if(kept.p)q("#lp").value=kept.p;if(kept.u&&q("#lu"))q("#lu").value=kept.u;
}
async function logout(){
  try{await call("/api/logout")}catch(e){}
  closeLive();cur=null;reg=false;S=EMPTY();
  location.hash="";route();
}
document.addEventListener("click",e=>{
  const pw=e.target.closest("[data-pw]");
  if(pw){const i=pw.previousElementSibling,s=i.type=="password";i.type=s?"text":"password";pw.textContent=s?"Hide":"Show";pw.setAttribute("aria-pressed",s);pw.setAttribute("aria-label",s?"Hide password":"Show password");return}
  const b=e.target.closest("[data-r],[data-t]");
  if(!b||!q("#lf"))return;
  if(b.dataset.r){role=b.dataset.r;show()}else{reg=!reg;show()}
});
document.addEventListener("submit",async e=>{
  if(e.target.id!="lf")return;
  const f=new FormData(e.target),err=m=>{q("#lerr").textContent=m};
  const email=(f.get("email")||"").trim(),password=f.get("pw")||"",username=(f.get("username")||"").trim();
  if(!/^\S+@\S+\.\S+$/.test(email))return err("Enter a valid email address.");
  if(!password)return err("Enter your password.");
  if(reg&&password.length<8)return err("Password must be at least 8 characters.");
  if(reg&&username&&!/^[A-Za-z0-9_.-]{3,20}$/.test(username))return err("Username must be 3 to 20 letters, numbers, dots, dashes or underscores.");
  const btn=e.target.querySelector("button.btn");btn.disabled=true;
  try{
    const d=await call(reg?"/api/register":"/api/login",{username,email,password,role});
    cur=d.user;try{await refresh()}catch(e){cur=null;throw new Error(e.status==401?"You were signed in, but this browser did not keep the sign-in cookie. Open http://localhost:3000 in Chrome or Edge instead of the VS Code preview, and try again.":e.message)}location.hash="home";route();live();
  }catch(x){err(x.message);btn.disabled=false}
});
return{user:()=>cur,show,logout,init};
})();
