/* Extra motion for ReUseHub. Uses only transform and opacity, passive listeners
   and requestAnimationFrame, and respects "reduce motion". */
(()=>{
const RM=matchMedia("(prefers-reduced-motion:reduce)").matches,$=s=>document.querySelector(s);

// Scroll progress bar and header shadow (one rAF-throttled listener)
const pb=document.createElement("div");pb.id="pbar";document.body.prepend(pb);
let tick=false;
const upd=()=>{tick=false;const m=document.documentElement.scrollHeight-innerHeight;
  pb.style.transform="scaleX("+(m>0?Math.min(1,scrollY/m):0)+")";
  const h=$("header");if(h)h.classList.toggle("sc",scrollY>8)};
addEventListener("scroll",()=>{if(!tick){tick=true;requestAnimationFrame(upd)}},{passive:true});

// Runs after each page render. (The stat count-up lives in app.js FX(); a second copy here made the two
// animations fight and left wrong numbers on screen.)
function enhance(){
  const h1=$(".hero h1");
  if(h1&&!h1.dataset.w&&!RM){
    h1.dataset.w=1;h1.setAttribute("aria-label",h1.textContent);
    h1.innerHTML=h1.textContent.split(" ").map((w,i)=>`<span class="wd" style="--d:${i*90}ms;--s:${performance.now()<2800?2000:0}ms" aria-hidden="true">${w}</span>`).join(" ");
  }
  const fx=$(".hv");
  if(fx&&!fx.dataset.o){fx.dataset.o=1;
    new IntersectionObserver(e=>fx.classList.toggle("off",!e[0].isIntersecting)).observe(fx.parentElement)}
}
let t;
new MutationObserver(()=>{clearTimeout(t);t=setTimeout(enhance,30)}).observe($("#app"),{childList:true});
enhance();

// Small celebration on success messages (14 light elements, removed after 1.2 s)
function burst(){
  if(RM)return;
  const b=document.createElement("div");b.className="burst";b.setAttribute("aria-hidden","true");
  const E=["🌱","♻️","✨","🍃"];
  for(let i=0;i<14;i++){
    const s=document.createElement("span"),a=Math.PI*(1+i/13);
    s.textContent=E[i%4];
    s.style.cssText=`--x:${Math.cos(a)*(90+Math.random()*90)|0}px;--y:${Math.sin(a)*(90+Math.random()*110)|0}px;--r:${(Math.random()*160-80)|0}deg`;
    b.appendChild(s);
  }
  document.body.appendChild(b);setTimeout(()=>b.remove(),1250);
}
new MutationObserver(()=>{
  if(/completed|request sent|published|accepted|received/i.test($("#toast").textContent))burst();
}).observe($("#toast"),{childList:true,characterData:true,subtree:true});
})();

// Logo splash: CSS hides it by itself after 2.6 s; this lets people skip it early.
(()=>{const sp=document.querySelector("#splash");if(!sp)return;
const gone=document.documentElement.classList.contains("nosplash")||matchMedia("(prefers-reduced-motion:reduce)").matches;
if(gone){sp.remove();return}
const end=()=>{if(sp.classList.contains("out"))return;sp.classList.add("out");setTimeout(()=>sp.remove(),600)};
setTimeout(end,2300);sp.addEventListener("click",end);addEventListener("keydown",end,{once:true});})();
