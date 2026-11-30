/* About, Safety and Privacy pop-up. Works on the main site and the admin page.
   Open it from any element with data-info="about" | "safety" | "privacy". */
(()=>{
let contact="",loaded=false,cur="about",opener=null;
const mail=()=>contact?`<a href="mailto:${contact.replace(/[<>"&]/g,"")}">${contact.replace(/[<>"&]/g,"")}</a>`:"the ReUseHub organiser at your school or community";
const T={
about:["About ReUseHub",()=>`
<p><b>ReUseHub</b> helps people pass on things they no longer need to people who can use them. <i>Don’t waste it. Pass it on.</i> Books, school supplies, clothing, toys, electronics, furniture, sports gear and household items all get a second life instead of the bin.</p>
<h3>How it works</h3>
<ol><li><b>List</b>: a seller adds an item with a photo. An AI quality check reviews it (when the organiser has switched it on).</li>
<li><b>Discover</b>: buyers search, filter, or describe what they need and let Smart Match suggest items.</li>
<li><b>Request</b>: a buyer asks for an item. The seller accepts and sets a delivery date.</li>
<li><b>Deliver</b>: the item is handed over on that date, ideally at a school or community centre.</li>
<li><b>Review and track</b>: buyers rate the item, and everyone can follow an item’s journey and the community’s impact.</li></ol>
<h3>Who uses it</h3>
<p><b>Sellers</b> list items they want to give away. <b>Buyers</b> request what they need. <b>Admins</b> keep the platform safe by reviewing reports and listings. Everything on ReUseHub is free: nobody pays for items.</p>
<h3>Coins</h3>
<p>Both the seller and the buyer earn coins when an exchange is completed. Coins can be redeemed for gift cards that the organisers provide. Coins reward completed reuse, not just listing items.</p>
<p class="mu">ReUseHub is a community and school project. Contact: ${mail()}.</p>`],
safety:["Safety",()=>`
<h3>Meet and collect safely</h3>
<ul><li>Hand over and collect items at the school, community centre or other pickup point shown on the listing.</li>
<li>If you are under 18, bring a responsible adult or ask your teacher.</li>
<li>Check the <b>delivery date</b> on your request, and keep to it. If plans change, the seller can update the date.</li></ul>
<h3>Protect your personal details</h3>
<ul><li>Everyone appears under a private nickname or username. Please don’t use your real name.</li>
<li>Your phone number and a buyer’s address are optional. They are shown only to the person you are exchanging with, only while your request is accepted, and only if you ticked the share box.</li>
<li>Never share passwords, bank details or one-time codes with anyone.</li></ul>
<h3>What is not allowed</h3>
<p>Dangerous, illegal, recalled or unhygienic items, weapons, medicines, chemicals, and electrical items that are broken or unsafe. Please don’t list anything you wouldn’t be comfortable giving to a friend.</p>
<h3>Quality and reports</h3>
<ul><li>An AI quality check looks at each listing’s photo for cleanliness, damage and safety. Listings with a problem are held for a moderator.</li>
<li>Look closely at an item before you accept it. If it is not as described, say so in your review.</li>
<li>See something wrong? Use <b>Report listing</b> on the item page. Admins review every report and can hide listings or remove accounts.</li></ul>
<p><b>If you ever feel unsafe,</b> stop the exchange, leave, and tell a trusted adult. In an emergency call your local emergency number.</p>`],
privacy:["Privacy",()=>`
<h3>What we store</h3>
<ul><li>Your <b>email</b> (used only to sign in) and <b>password</b>. The email is encrypted and the password is stored as a one-way hash, so nobody can read it.</li>
<li>Your <b>nickname or username</b> and account type (buyer or seller).</li>
<li><b>Optional:</b> a phone number and, for buyers, an address. Both are encrypted.</li>
<li>Your <b>listings</b> (title, description, category, photo, quantity, pickup centre), <b>requests</b> and delivery dates, <b>reviews</b>, <b>coins</b> and gift card requests, and your <b>notifications</b>.</li>
<li>The result of the AI quality check for each listing. Admin actions are written to an activity log.</li></ul>
<h3>Who can see it</h3>
<ul><li><b>Everyone</b> sees your nickname, your listings and your reviews, never your real name or email.</li>
<li>Your <b>exchange partner</b> sees your phone or address only if you chose to share it, and only while your request is accepted.</li>
<li><b>Admins</b> see a masked email (like a***@mail.com) and only the last 2 digits of a phone number, never passwords.</li></ul>
<h3>Cookies and other services</h3>
<ul><li>We use one cookie to keep you signed in. There are no advertising, analytics or tracking cookies, and we do not sell your data.</li>
<li>The pages load the Manrope font from <b>Google Fonts</b>, so your browser contacts Google to fetch it.</li>
<li>If the organiser has switched on the <b>AI quality check</b>, the listing photo, title and category are sent through <b>OpenRouter</b> to an AI model provider to review the photo. Please read OpenRouter’s and the model provider’s privacy policies.</li></ul>
<h3>Your choices</h3>
<ul><li>Change or remove your phone number and address any time in <b>Profile</b>.</li>
<li>Delete your account and data in <b>Profile</b>. This removes your account, listings, coins and notifications. Some anonymised records, such as completed-exchange counts and reviews, are kept so community statistics stay accurate.</li>
<li>Questions? Contact ${mail()}.</li></ul>
<p class="mu">This page explains how this app works. If you run ReUseHub publicly, have this text checked against your local data-protection rules.</p>`]};
const d=document.createElement("dialog");d.id="info";d.setAttribute("aria-labelledby","info-t");
d.innerHTML=`<div class="idl"><div class="ih"><h2 id="info-t"></h2><button type="button" class="ix" data-close aria-label="Close">✕</button></div>
<div class="itabs" role="tablist">${Object.keys(T).map(k=>`<button type="button" role="tab" class="dt" data-infotab="${k}">${T[k][0]}</button>`).join("")}</div><div class="ib" id="info-b" tabindex="0"></div></div>`;
document.body.appendChild(d);
function paint(){d.querySelector("#info-t").textContent=T[cur][0];d.querySelector("#info-b").innerHTML=T[cur][1]();d.querySelector("#info-b").scrollTop=0;
  d.querySelectorAll("[data-infotab]").forEach(b=>{const on=b.dataset.infotab==cur;b.classList.toggle("on",on);b.setAttribute("aria-selected",on)})}
function open(k){cur=T[k]?k:"about";opener=document.activeElement;paint();if(!d.open)d.showModal();
  if(!loaded){loaded=true;fetch("/api/config").then(r=>r.json()).then(j=>{contact=(j&&j.contact)||"";if(d.open)paint()}).catch(()=>{})}}
document.addEventListener("click",e=>{
  const o=e.target.closest("[data-info]");if(o){e.preventDefault();open(o.dataset.info);return}
  const t=e.target.closest("[data-infotab]");if(t&&d.contains(t)){cur=t.dataset.infotab;paint();return}
  if(e.target===d||e.target.closest("[data-close]"))d.close()});
d.addEventListener("close",()=>{if(opener&&opener.focus&&document.contains(opener))opener.focus()});
})();
