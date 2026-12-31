"use strict";
const APP_VERSION="20261231-3";
const AREAS=["Kharadi","Keshav Nagar","Wagholi","Mundhwa","Hadapsar","Chandan Nagar","Vadgaon Sheri","Viman Nagar"];
const AREA_COORDS={"Kharadi":[18.5516,73.9436],"Keshav Nagar":[18.5353,73.9397],"Wagholi":[18.5793,73.9787],"Mundhwa":[18.5362,73.9258],"Hadapsar":[18.5089,73.9260],"Chandan Nagar":[18.5620,73.9080],"Vadgaon Sheri":[18.5520,73.9140],"Viman Nagar":[18.5679,73.9143]};
const LANDMARKS=[["EON IT Park",18.5550,73.9510],["World Trade Center",18.5480,73.9410],["Phoenix Marketcity",18.5622,73.9167],["Kharadi Bypass",18.5455,73.9530]];
const $=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem("pf_"+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem("pf_"+k,JSON.stringify(v))}catch(e){}}};
let listings=[],tab="all",view="list",map=null,markers=[],updatedLabel="";
let state=store.get("state",{});
let userFb=store.get("userFb",[]);
const DEFAULT_F={areas:["Kharadi","Keshav Nagar"],sources:[],budget:20000,maintIncl:false,furn:[],gated:false,amen:[],bachelors:false,hideFamily:false,move:"2027-02-01",deposit:"",noBrokerage:false,sort:"fit",q:""};
const FILTER_KEY="filters_v2";
function sanitizeFilters(raw){
  const f=Object.assign({},DEFAULT_F,(raw&&typeof raw==="object")?raw:{});
  f.areas=Array.isArray(f.areas)?f.areas.filter(a=>AREAS.includes(a)):[];
  if(!f.areas.length)f.areas=[...DEFAULT_F.areas];
  f.sources=Array.isArray(f.sources)?f.sources.filter(s=>["NoBroker","Magicbricks","99acres","Facebook"].includes(s)):[];
  f.furn=Array.isArray(f.furn)?f.furn.filter(s=>["Unfurnished","Semi-furnished","Furnished"].includes(s)):[];
  f.amen=Array.isArray(f.amen)?f.amen.filter(s=>typeof s==="string"):[];
  f.budget=Math.min(23000,Math.max(8000,Number(f.budget)||DEFAULT_F.budget));
  for(const k of["maintIncl","gated","bachelors","hideFamily","noBrokerage"])f[k]=!!f[k];
  if(!["now","2027-01-31","2027-02-01",""].includes(f.move))f.move=DEFAULT_F.move;
  f.deposit=f.deposit?String(f.deposit):"";
  if(!["fit","rentAsc","rentDesc","new","depositAsc"].includes(f.sort))f.sort="fit";
  f.q=typeof f.q==="string"?f.q:"";
  return f;
}
let F=sanitizeFilters(store.get(FILTER_KEY,{}));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const inr=n=>n?"₹"+Number(n).toLocaleString("en-IN"):"—";
function total(l){return (l.rent||0)+(l.maintenance||0)}
function tenantFit(l){const t=(l.tenant||"").toLowerCase();if(/bachelor|single|all|couple|anyone/.test(t))return"bachelors";if(/family|families/.test(t))return"family";return"unknown"}
function availDate(l){if(!l.availableFrom||/immediate|now/i.test(l.availableFrom))return"2026-01-01";const d=new Date(l.availableFrom);return isNaN(d)?"2026-01-01":d.toISOString().slice(0,10)}
function depositNum(l){return typeof l.deposit==="number"?l.deposit:null}
function amenText(l){return ((l.amenities||"")+" "+(l.notes||"")+" "+(l.title||"")).toLowerCase()}
function amenMatch(l,pat){
  const t=amenText(l);
  if(pat==="power backup")return /power backup|generator|electric backup|inverter|backup/.test(t);
  if(pat==="security")return /security|watchman|cctv|guard|gated/.test(t)||l.gated==="yes";
  return new RegExp(pat).test(t);
}
function saveF(){store.set(FILTER_KEY,F)}
function activeFilterCount(){
  let n=0;
  if(F.areas.length!==2||!F.areas.includes("Kharadi")||!F.areas.includes("Keshav Nagar"))n++;
  n+=F.sources.length+F.furn.length+F.amen.length;
  if(F.budget!==20000)n++;
  if(F.maintIncl)n++;if(F.gated)n++;if(F.bachelors)n++;if(F.hideFamily)n++;
  if(F.move!=="2027-02-01")n++;if(F.deposit)n++;if(F.noBrokerage)n++;if(F.q)n++;
  return n;
}
function visible(){
  let arr=listings.concat(userFb);
  arr=arr.filter(l=>{
    const st=state[l.id]?.s;
    if(tab==="shortlisted"&&st!=="short")return false;
    if(tab==="rejected"&&st!=="rej")return false;
    if(tab==="facebook"&&l.source!=="Facebook")return false;
    if(tab!=="rejected"&&st==="rej")return false;
    const scoped=tab==="all"||tab==="facebook";
    if(scoped&&F.areas.length&&!F.areas.includes(l.area))return false;
    if(F.sources.length&&!F.sources.includes(l.source))return false;
    if(scoped&&total(l)>F.budget)return false;
    if(F.maintIncl&&l.maintenance!==0)return false;
    if(F.furn.length&&!F.furn.includes(l.furnishing))return false;
    if(F.gated&&l.gated!=="yes")return false;
    if(F.amen.length&&!F.amen.every(a=>amenMatch(l,a)))return false;
    if(F.bachelors&&tenantFit(l)!=="bachelors")return false;
    if(F.hideFamily&&tenantFit(l)==="family")return false;
    if(scoped&&F.move==="now"&&availDate(l)>"2026-12-31")return false;
    if(scoped&&F.move&&F.move!=="now"&&availDate(l)>F.move)return false;
    if(F.deposit){const d=depositNum(l);if(d===null||d>+F.deposit)return false}
    if(F.noBrokerage&&l.brokerage)return false;
    if(F.q&&!(l.title+" "+l.area+" "+(l.society||"")+" "+(l.address||"")).toLowerCase().includes(F.q))return false;
    return true;
  });
  const fitScore=l=>tenantFit(l)==="bachelors"?0:tenantFit(l)==="unknown"?1:2;
  if(F.sort==="rentAsc")arr.sort((a,b)=>total(a)-total(b));
  else if(F.sort==="rentDesc")arr.sort((a,b)=>total(b)-total(a));
  else if(F.sort==="new")arr.sort((a,b)=>String(b.posted||"").localeCompare(String(a.posted||""))||total(a)-total(b));
  else if(F.sort==="depositAsc")arr.sort((a,b)=>(depositNum(a)??1e9)-(depositNum(b)??1e9));
  else arr.sort((a,b)=>fitScore(a)-fitScore(b)||(total(a)>20000)-(total(b)>20000)||total(a)-total(b));
  return arr;
}
function mapsBtn(l){
  if(!l.society||/standalone|independent|building|house|villa/i.test(l.society))return"";
  const q=encodeURIComponent(l.society+" "+l.area+" Pune");
  return `<a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${q}">Google Maps</a>`;
}
function card(l){
  const st=state[l.id]?.s,fit=tenantFit(l),over=total(l)>20000;
  const tags=[
    `<span class="tag src">${esc(l.source)}</span>`,
    fit==="bachelors"?`<span class="tag good">Bachelors welcome</span>`:fit==="family"?`<span class="tag bad">Family only</span>`:"",
    l.gated==="yes"?`<span class="tag good">Gated</span>`:l.gated==="no"?`<span class="tag warn">Not gated</span>`:`<span class="tag">Gating not stated</span>`,
    over?`<span class="tag warn">Over budget, close</span>`:"",
    l.brokerage?`<span class="tag warn">Brokerage</span>`:""
  ].join("");
  const maint=l.maintenance===0?"maintenance included":l.maintenance?`+ ${inr(l.maintenance)} maintenance`:"maintenance not stated (rent only)";
  const dep=l.deposit?`Deposit ${typeof l.deposit==="number"?inr(l.deposit):esc(l.deposit)}`:"Deposit not stated";
  const avail=l.availableFrom?`Available: ${esc(l.availableFrom)}`:"Availability not stated";
  return `<article class="card flat" id="card-${esc(l.id)}">
    <h3>${esc(l.title)}</h3>
    <div class="rent">${inr(l.rent)}<small>/month · ${maint}</small></div>
    <div class="meta">${esc(l.area)}${l.address?" · "+esc(l.address):""}<br>${esc(l.furnishing||"Furnishing not stated")} · ${dep} · ${avail}${l.posted?" · Posted "+esc(l.posted):""}</div>
    <div class="tags">${tags}</div>
    ${l.amenities?`<p class="details">${esc(l.amenities)}</p>`:""}
    ${l.notes?`<p class="details">${esc(l.notes)}</p>`:""}
    <div class="actions">
      <button class="btn short ${st==="short"?"on":""}" data-act="short" data-id="${esc(l.id)}">${st==="short"?"★ Shortlisted":"☆ Shortlist"}</button>
      <button class="btn reject" data-act="rej" data-id="${esc(l.id)}">${st==="rej"?"Restore":"Reject"}</button>
      <a class="btn primary" target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">Listing</a>
      ${mapsBtn(l)}
      ${contactIds.has(l.id)?`<button class="btn" data-contact="${esc(l.id)}">🔒 Show contact</button>`:""}
    </div></article>`;
}
function renderStats(){
  const all=listings.concat(userFb).filter(l=>state[l.id]?.s!=="rej");
  const bySrc={},byArea={};
  for(const l of all){bySrc[l.source]=(bySrc[l.source]||0)+1;byArea[l.area]=(byArea[l.area]||0)+1}
  $("stats").innerHTML=`<strong>${all.length} flats</strong> · `+
    Object.entries(bySrc).map(([k,v])=>`${esc(k)} ${v}`).join(" · ")+
    `<br>`+AREAS.filter(a=>byArea[a]).map(a=>`${esc(a)} ${byArea[a]}`).join(" · ")+
    (updatedLabel?`<br>Last updated: ${esc(updatedLabel)}`:"");
}
function syncFilterUI(){
  $("search").value=F.q;
  $("fBudgetRange").value=F.budget;$("budgetOut").textContent=inr(F.budget);
  document.querySelectorAll("#budgetPresets .chip").forEach(c=>c.classList.toggle("on",+c.dataset.budget===F.budget));
  document.querySelectorAll("#sourceChips .chip").forEach(c=>c.classList.toggle("on",F.sources.includes(c.dataset.source)));
  document.querySelectorAll("#furnChips .chip").forEach(c=>c.classList.toggle("on",F.furn.includes(c.dataset.furn)));
  document.querySelectorAll("#amenChips .chip").forEach(c=>c.classList.toggle("on",F.amen.includes(c.dataset.amen)));
  document.querySelectorAll("#moveChips .chip").forEach(c=>c.classList.toggle("on",c.dataset.move===F.move));
  $("fMaintIncl").checked=F.maintIncl;$("fGated").checked=F.gated;
  $("fBachelors").checked=F.bachelors;$("fHideFamily").checked=F.hideFamily;
  $("fNoBrokerage").checked=F.noBrokerage;$("fDeposit").value=F.deposit;$("fSort").value=F.sort;
  renderChips();
}
function render(){
  const arr=visible();
  const all=listings.concat(userFb);
  $("countAll").textContent="("+all.filter(l=>state[l.id]?.s!=="rej").length+")";
  $("countShort").textContent="("+all.filter(l=>state[l.id]?.s==="short").length+")";
  $("countRej").textContent="("+all.filter(l=>state[l.id]?.s==="rej").length+")";
  $("countFb").textContent="("+all.filter(l=>l.source==="Facebook"&&state[l.id]?.s!=="rej").length+")";
  $("fbExtra").classList.toggle("hidden",tab!=="facebook");
  $("compareWrap").classList.toggle("hidden",tab!=="compare");
  const showMap=view==="map"&&tab!=="compare";
  $("mapWrap").classList.toggle("hidden",!showMap);
  $("list").classList.toggle("hidden",showMap||tab==="compare");
  const fc=activeFilterCount();
  $("filterCount").textContent=fc;$("filterCount").classList.toggle("hidden",!fc);
  $("filterApply").textContent="Show "+arr.length+" flat"+(arr.length===1?"":"s");
  renderStats();
  if(tab==="compare"){renderCompare();$("summary").textContent="";return}
  $("summary").textContent=arr.length+" flat"+(arr.length===1?"":"s")+" shown · areas: "+F.areas.join(", ")+" · up to "+inr(F.budget)+(fc?" · "+fc+" filter"+(fc>1?"s":"")+" active":"");
  if(showMap){renderMap(arr);return}
  if(!arr.length){$("list").innerHTML=`<div class="card empty">No flats match these filters.<br><button class="btn primary" id="clearFiltersEmpty" style="margin-top:12px">Clear all filters</button></div>`;
    $("clearFiltersEmpty").onclick=clearFilters;return}
  let html="",overStarted=false;
  for(const l of arr){
    if(total(l)>20000&&!overStarted&&(tab==="all"||tab==="facebook")){html+=`<h2 class="section-title">Over budget but close (₹20,001–₹23,000)</h2>`;overStarted=true}
    html+=card(l);
  }
  $("list").innerHTML=html;
}
function clearFilters(){F=JSON.parse(JSON.stringify(DEFAULT_F));saveF();syncFilterUI();render()}
function renderCompare(){
  const arr=listings.concat(userFb).filter(l=>state[l.id]?.s==="short");
  if(!arr.length){$("compareWrap").innerHTML=`<div class="card empty">Shortlist a few flats first, then compare them here side by side.</div>`;return}
  const rows=[["Flat",l=>esc(l.title)],["Rent",l=>inr(l.rent)+"/mo"],["Maintenance",l=>l.maintenance===0?"Included":l.maintenance?inr(l.maintenance):"Not stated"],["Total",l=>inr(total(l))+"/mo"],["Deposit",l=>typeof l.deposit==="number"?inr(l.deposit):esc(l.deposit||"Not stated")],["Area",l=>esc(l.area)],["Furnishing",l=>esc(l.furnishing||"—")],["Gated",l=>esc(l.gated||"unknown")],["Available",l=>esc(l.availableFrom||"Not stated")],["Tenant fit",l=>tenantFit(l)],["Brokerage",l=>l.brokerage?"Yes":"No / not stated"],["Source",l=>esc(l.source)],["Listing",l=>`<a target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">Listing</a>`]];
  $("compareWrap").innerHTML=`<div style="overflow-x:auto"><table class="compare"><tr><th></th>${arr.map(l=>`<th>${esc(l.society||l.title)}</th>`).join("")}</tr>${rows.map(([k,fn])=>`<tr><th>${k}</th>${arr.map(l=>`<td>${fn(l)}</td>`).join("")}</tr>`).join("")}</table></div>`;
}
function jitter(id){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))%10000;return[((h%100)-50)/4000,(((h/100|0)%100)-50)/4000]}
function renderMap(arr){
  if(!window.L){$("map").innerHTML="<p style='padding:16px'>Map could not load. Use List view.</p>";return}
  if(!map){map=L.map("map").setView([18.545,73.935],12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap contributors",maxZoom:18}).addTo(map);
    for(const [n,la,lo] of LANDMARKS)L.marker([la,lo]).addTo(map).bindTooltip(n,{permanent:false});
  }
  markers.forEach(m=>m.remove());markers=[];
  const pts=[];
  for(const l of arr){
    const base=AREA_COORDS[l.area]||[18.545,73.935];const j=jitter(l.id);
    const lat=l.lat||base[0]+j[0],lng=l.lng||base[1]+j[1];pts.push([lat,lng]);
    const cls=state[l.id]?.s==="short"?"pin short":total(l)>20000?"pin over":"pin";
    const icon=L.divIcon({className:"",html:`<div class="${cls}">${state[l.id]?.s==="short"?"★ ":""}₹${Math.round(l.rent/100)/10}k</div>`,iconSize:null});
    const m=L.marker([lat,lng],{icon}).addTo(map);
    m.on("click",()=>{$("mapCard").innerHTML=card(l);$("mapCard").scrollIntoView({behavior:"smooth",block:"nearest"})});
    markers.push(m);
  }
  setTimeout(()=>{map.invalidateSize();if(pts.length)map.fitBounds(pts,{padding:[30,30],maxZoom:14})},60);
}
let toastTimer=null;
function toast(msg,undoFn){
  const t=$("toast");t.innerHTML=esc(msg)+(undoFn?` <button id="undoBtn">Undo</button>`:"");
  t.classList.remove("hidden");clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.add("hidden"),5000);
  if(undoFn)$("undoBtn").onclick=()=>{undoFn();t.classList.add("hidden");render()};
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");if(!b)return;
  const id=b.dataset.id,prev=state[id]?{...state[id]}:null;
  if(b.dataset.act==="short"){
    if(state[id]?.s==="short")delete state[id];else state[id]={s:"short"};
    store.set("state",state);render();
    toast(state[id]?"Shortlisted ★":"Removed from shortlist",()=>{prev?state[id]=prev:delete state[id];store.set("state",state)});
  }else{
    if(state[id]?.s==="rej")delete state[id];else state[id]={s:"rej"};
    store.set("state",state);render();
    toast(state[id]?"Rejected — hidden from list & map":"Restored",()=>{prev?state[id]=prev:delete state[id];store.set("state",state)});
  }
});
$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(!b)return;tab=b.dataset.tab;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));render()});
$("viewList").onclick=()=>{view="list";$("viewList").classList.add("active");$("viewMap").classList.remove("active");render()};
$("viewMap").onclick=()=>{view="map";$("viewMap").classList.add("active");$("viewList").classList.remove("active");render()};
$("search").addEventListener("input",e=>{F.q=e.target.value.trim().toLowerCase();saveF();render()});
function areaChipHTML(a){
  const n=listings.concat(userFb).filter(l=>l.area===a&&state[l.id]?.s!=="rej").length;
  return `<button class="chip ${F.areas.includes(a)?"on":""}" data-area="${esc(a)}">${esc(a)} · ${n}</button>`;
}
function renderChips(){
  $("areaChips").innerHTML=AREAS.map(areaChipHTML).join("");
  $("sheetAreas").innerHTML=AREAS.map(areaChipHTML).join("");
}
function toggleArea(a){
  F.areas=F.areas.includes(a)?F.areas.filter(x=>x!==a):[...F.areas,a];
  if(!F.areas.length)F.areas=["Kharadi"];
  saveF();syncFilterUI();render();
}
$("areaChips").addEventListener("click",e=>{const b=e.target.closest("[data-area]");if(b)toggleArea(b.dataset.area)});
$("sheetAreas").addEventListener("click",e=>{const b=e.target.closest("[data-area]");if(b)toggleArea(b.dataset.area)});
function chipToggle(containerId,attr,key){
  $(containerId).addEventListener("click",e=>{
    const b=e.target.closest("[data-"+attr+"]");if(!b)return;
    const v=b.dataset[attr];
    F[key]=F[key].includes(v)?F[key].filter(x=>x!==v):[...F[key],v];
    saveF();syncFilterUI();render();
  });
}
chipToggle("sourceChips","source","sources");
chipToggle("furnChips","furn","furn");
chipToggle("amenChips","amen","amen");
$("budgetPresets").addEventListener("click",e=>{const b=e.target.closest("[data-budget]");if(!b)return;F.budget=+b.dataset.budget;saveF();syncFilterUI();render()});
$("fBudgetRange").addEventListener("input",e=>{F.budget=+e.target.value;$("budgetOut").textContent=inr(F.budget);
  document.querySelectorAll("#budgetPresets .chip").forEach(c=>c.classList.toggle("on",+c.dataset.budget===F.budget));saveF();render()});
$("moveChips").addEventListener("click",e=>{const b=e.target.closest("[data-move]");if(!b)return;F.move=b.dataset.move;saveF();syncFilterUI();render()});
for(const [id,key] of [["fMaintIncl","maintIncl"],["fGated","gated"],["fBachelors","bachelors"],["fHideFamily","hideFamily"],["fNoBrokerage","noBrokerage"]])
  $(id).addEventListener("change",e=>{F[key]=e.target.checked;saveF();render()});
$("fDeposit").addEventListener("change",e=>{F.deposit=e.target.value;saveF();render()});
$("fSort").addEventListener("change",e=>{F.sort=e.target.value;saveF();render()});
const sheet=$("filterSheet"),backdrop=$("sheetBackdrop");
function openSheet(o){sheet.classList.toggle("hidden",!o);backdrop.classList.toggle("hidden",!o);if(o)syncFilterUI()}
$("filtersBtn").onclick=()=>openSheet(true);
$("sheetClose").onclick=()=>openSheet(false);
backdrop.onclick=()=>openSheet(false);
$("filterApply").onclick=()=>openSheet(false);
$("filterReset").onclick=clearFilters;
$("refreshInfoBtn").onclick=()=>toast("Listings from NoBroker, Magicbricks, 99acres & Facebook groups. Last updated: "+(updatedLabel||"31 Dec 2026")+". Confirm rent/availability on the exact listing.");
$("fbAdd").onclick=()=>{
  const url=$("fbLink").value.trim();
  if(!/^https?:\/\/(www\.)?facebook\.com\//.test(url)){$("fbMsg").textContent="Paste a valid Facebook post link.";return}
  if(listings.concat(userFb).some(l=>l.url===url)){$("fbMsg").textContent="That post is already in the list.";return}
  userFb.unshift({id:"fb-user-"+Date.now(),source:"Facebook",title:($("fbSociety").value.trim()||"Facebook group post")+" — 1 BHK",society:$("fbSociety").value.trim(),area:$("fbArea").value.trim()||"Kharadi",rent:+$("fbRent").value||0,maintenance:null,deposit:null,furnishing:$("fbFurn").value,gated:"unknown",tenant:"",availableFrom:"",url,posted:new Date().toISOString().slice(0,10)});
  store.set("userFb",userFb);$("fbMsg").textContent="Added ✓";syncFilterUI();render();
};
fetch("data/listings.json?v="+APP_VERSION).then(r=>r.json()).then(d=>{
  listings=d.listings||d;updatedLabel=d.updated||"";
  $("updated").textContent="Listings gathered: "+(updatedLabel||"31 Dec 2026")+" · "+listings.length+" flats. Shortlist/Reject and filters are saved on this device.";
  if(listings.length&&tab==="all"&&!visible().length){F=sanitizeFilters({});saveF()}
  syncFilterUI();render();
}).catch(()=>{$("list").innerHTML=`<div class="card empty">Could not load listings data. Please refresh.</div>`});

// ---- Password-protected contacts (AES-GCM, PBKDF2; ciphertext only in repo) ----
let contactIds=new Set(), unlockedContacts=null;
try{const c=sessionStorage.getItem("pf_contacts");if(c)unlockedContacts=JSON.parse(c)}catch(e){}
fetch("data/contacts.enc.json?v="+APP_VERSION).then(r=>r.json()).then(b=>{window._encBlob=b;contactIds=new Set(b.ids||[]);render()}).catch(()=>{});
async function unlockContacts(){
  if(unlockedContacts)return unlockedContacts;
  const pass=prompt("Enter the contacts passphrase:");
  if(!pass)return null;
  const b=window._encBlob;if(!b){alert("Contacts not loaded yet.");return null}
  const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  try{
    const km=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:b64(b.salt),iterations:b.iterations,hash:"SHA-256"},km,{name:"AES-GCM",length:256},false,["decrypt"]);
    const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(b.iv)},key,b64(b.ciphertext));
    unlockedContacts=JSON.parse(new TextDecoder().decode(pt));
    try{sessionStorage.setItem("pf_contacts",JSON.stringify(unlockedContacts))}catch(e){}
    return unlockedContacts;
  }catch(e){alert("Wrong passphrase.");return null}
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-contact]");if(!b)return;
  const contacts=await unlockContacts();if(!contacts)return;
  const c=contacts[b.dataset.contact];if(!c)return;
  const phones=(c.phones||[]).map(n=>`<a class="btn" href="tel:+91${n}">📞 ${n}</a> <a class="btn" target="_blank" rel="noopener noreferrer" href="https://wa.me/91${n}">WhatsApp</a>`).join(" ");
  b.outerHTML=`<span class="contact-box">${c.name?esc(c.name)+" · ":""}${phones||"No number in post — message via the listing"}</span>`;
});
