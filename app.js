import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, getDocs, runTransaction, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig, ADMIN_WHATSAPP, emailFromUsername } from "./config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rs = n => "Rs. " + Number(n || 0).toLocaleString("en-PK");

let me = null;
let myDoc = null;
let settings = { websitePct: 20, tradebullPct: 20 };
let availLeads = [];
let myLeads = [];
let section = "website";
let loc = { cat: null, country: null, city: null, area: null, ch: null };

const ICONS = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.6" fill="currentColor"/></svg>',
  empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8.5 11h5"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
};
function emptyState(title, text){
  return `<div class="empty">${ICONS.empty}<p class="t">${esc(title)}</p><p>${esc(text)}</p></div>`;
}
function initial(name){
  const c = String(name || "?").trim().charAt(0).toUpperCase();
  return esc(c || "?");
}

function showErr(m){ const b=$("errBox"); b.textContent=m; b.style.display=m?"block":"none"; if(m) window.scrollTo({top:0,behavior:"smooth"}); }
function showOk(m){ const b=$("okBox"); b.textContent=m; b.style.display=m?"block":"none"; }
function cleanErr(e){
  const c = e?.code || "";
  if (c.includes("email-already-in-use")) return "This username is already taken. Log in instead, or choose a different username.";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "Incorrect username or password.";
  if (c.includes("weak-password")) return "Password must be at least 6 characters long.";
  if (c.includes("permission-denied")) return "Access denied. Please confirm with the admin that your account has been approved.";
  if (c.includes("network")) return "Network problem. Please check your connection and try again.";
  return "Something went wrong: " + (e?.message || e);
}
function waNum(p){
  let d = String(p||"").replace(/\D/g,"");
  if (d.startsWith("0")) d = "92" + d.slice(1);
  return d;
}
function channelBadge(ch){
  const map = {whatsapp:["b-wa","WhatsApp"],facebook:["b-fb","Facebook"],instagram:["b-ig","Instagram"],threads:["b-th","Threads"],x:["b-x","X"],twitter:["b-x","X"]};
  const m = map[(ch||"").toLowerCase()] || ["b-th", ch||"Lead"];
  return `<span class="badge ${m[0]}">${esc(m[1])}</span>`;
}
function categoryOf(lead){
  const t = ((lead.type||"")+" "+(lead.name||"")).toLowerCase();
  const has = (...ks) => ks.some(k => t.includes(k));
  if (has("pizza","burger","fast food","fries")) return "Pizza & Fast Food";
  if (has("salon","barber","beauty","spa","hair")) return "Salon & Beauty";
  if (has("mobile phone","mobile shop","mobile store","mobiles","mobile accessories","mobile dealer","iphone","samsung phone","phone shop","phone store","accessories shop")) return "Mobile & Accessories";
  if (has("cctv","security camera","surveillance")) return "Security & CCTV";
  if (has("electronic","electric","appliance","tv ","fridge","ac repair")) return "Electronics";
  if (has("tile","sanitary","marble","ceramic","bathroom fitting")) return "Tiles, Sanitary & Marble";
  if (has("jewel","gold","silver")) return "Jewellery";
  if (has("garment","fabric","cloth","tailor","boutique","fashion","abaya","kurta")) return "Garments & Fabric";
  if (has("pharmacy","medical","clinic","dental","hospital","surgical")) return "Medical & Pharmacy";
  if (has("auto","bike","scooty","scooter","motor","car ","tyre","tire")) return "Auto, Bike & Scooty";
  if (has("furniture","sofa","bed ","wardrobe","interior")) return "Furniture & Interior";
  if (has("hotel","guest house","resort","lodge")) return "Hotel & Stay";
  if (has("academy","school","college","institute","coaching","education","tuition")) return "Education & Academy";
  if (has("cafe","coffee","bakery","cake","sweets","mithai","sheermal")) return "Cafe & Bakery";
  if (has("restaurant","food","bbq","biryani","kitchen","dhaba","seafood","meat","chicken")) return "Restaurant & Food";
  if (has("store","mart","shop","general","grocery","kirana","super")) return "General Store & Mart";
  return "Other Business";
}
function guidanceFor(cat){
  const g = {
    "Pizza & Fast Food": "website par poora menu, deals aur prices honge, customer seedha WhatsApp par order karega",
    "Restaurant & Food": "website par poora menu aur prices honge, customer seedha WhatsApp par order ya table booking karega",
    "Cafe & Bakery": "website par cakes aur items ki photos prices ke saath hongi, customer seedha WhatsApp par order karega",
    "Salon & Beauty": "website par services aur rates honge, customer seedha WhatsApp par appointment book karega",
    "Mobile & Accessories": "website par mobiles aur accessories ki photos prices ke saath hongi, customer seedha WhatsApp par order karega",
    "Electronics": "website par products ki photos aur prices hongi, customer seedha WhatsApp par enquiry aur order karega",
    "Security & CCTV": "website par camera packages aur rates honge, customer seedha WhatsApp par quotation mangega",
    "Tiles, Sanitary & Marble": "website par designs ka catalog aur rates honge, customer seedha WhatsApp par enquiry karega",
    "Garments & Fabric": "website par designs ka catalog prices ke saath hoga, customer seedha WhatsApp par order karega",
    "Jewellery": "website par designs ki photos hongi, customer seedha WhatsApp par rate aur order ki baat karega",
    "Medical & Pharmacy": "website par services aur timing hogi, customer seedha WhatsApp par dawai ka order ya appointment karega",
    "Auto, Bike & Scooty": "website par models aur parts ki photos prices ke saath hongi, customer seedha WhatsApp par enquiry karega",
    "Furniture & Interior": "website par furniture designs ki photos aur prices hongi, customer seedha WhatsApp par order karega",
    "Hotel & Stay": "website par rooms ki photos aur rates honge, guest seedha WhatsApp par booking karega",
    "Education & Academy": "website par courses aur fees ki maloomat hogi, student seedha WhatsApp par admission ki baat karega",
    "General Store & Mart": "website par products aur prices honge, customer seedha WhatsApp par order karega"
  };
  return g[cat] || "website par aap ke business ki maloomat, products aur prices honge, customer seedha WhatsApp par rabta karega";
}
function guidanceForEn(cat){
  const g = {
    "Pizza & Fast Food": "the website will have your full menu, deals and prices, and customers can order directly on WhatsApp",
    "Restaurant & Food": "the website will have your full menu and prices, and customers can order or book a table directly on WhatsApp",
    "Cafe & Bakery": "the website will show your cakes and items with photos and prices, and customers can order directly on WhatsApp",
    "Salon & Beauty": "the website will show your services and rates, and customers can book an appointment directly on WhatsApp",
    "Mobile & Accessories": "the website will show mobiles and accessories with photos and prices, and customers can order directly on WhatsApp",
    "Electronics": "the website will show your products with photos and prices, and customers can enquire and order directly on WhatsApp",
    "Security & CCTV": "the website will show camera packages and rates, and customers can ask for a quotation directly on WhatsApp",
    "Tiles, Sanitary & Marble": "the website will have a designs catalog with rates, and customers can enquire directly on WhatsApp",
    "Garments & Fabric": "the website will have a designs catalog with prices, and customers can order directly on WhatsApp",
    "Jewellery": "the website will show your designs with photos, and customers can ask rates and order directly on WhatsApp",
    "Medical & Pharmacy": "the website will show your services and timings, and customers can order medicine or book an appointment on WhatsApp",
    "Auto, Bike & Scooty": "the website will show models and parts with photos and prices, and customers can enquire directly on WhatsApp",
    "Furniture & Interior": "the website will show furniture designs with photos and prices, and customers can order directly on WhatsApp",
    "Hotel & Stay": "the website will show rooms with photos and rates, and guests can book directly on WhatsApp",
    "Education & Academy": "the website will have course and fee information, and students can ask about admission directly on WhatsApp",
    "General Store & Mart": "the website will show products and prices, and customers can order directly on WhatsApp"
  };
  return g[cat] || "the website will have your business information, products and prices, and customers can contact you directly on WhatsApp";
}
function pitchFor(lead){
  const pakistan = String(lead.country || "").trim().toLowerCase() === "pakistan";
  if (lead.section === "tradebull") {
    if (pakistan)
      return "Assalam o Alaikum. Ek tool hai TradeBull (trade-bull.vercel.app) jo Forex, Deriv aur Binance Futures market ko analyse karke UP/DOWN % chances, confidence aur reasons batata hai. Signup par 10 credits free milte hain, pehle free mein khud use karke dekhein, result pasand aaye to aage bhi use kar sakte hain.";
    return "Assalam o Alaikum. There is a tool called TradeBull (trade-bull.vercel.app) that analyses the Forex, Deriv and Binance Futures market and shows UP/DOWN % chances, confidence and reasons. You get 10 free credits on signup, try it free first and if you like the result you can keep using it.";
  }
  const st = String(lead.status || "").toUpperCase();
  if (pakistan) {
    const guide = guidanceFor(categoryOf(lead));
    if (st === "IMPROVE")
      return `Assalam o Alaikum. Maine dekha ke ${lead.name} ki website pehle se hai. Hum usay aur behtar bana sakte hain — ${guide}. Agar aap chahein to main details bhej deta hun.`;
    if (st === "CREATE")
      return `Assalam o Alaikum. Maine dekha ke ${lead.name} ki abhi website nahi hai. Hum aap ke business ke liye professional website bana sakte hain — ${guide}. Agar aap chahein to main details bhej deta hun.`;
    return `Assalam o Alaikum. Hum ${lead.name} ke liye professional website bana sakte hain — ${guide}. Agar aap chahein to main details bhej deta hun.`;
  }
  const guide = guidanceForEn(categoryOf(lead));
  if (st === "IMPROVE")
    return `Assalam o Alaikum. I saw that ${lead.name} already has a website. We can make it better — ${guide}. If you like, I can send you the details.`;
  if (st === "CREATE")
    return `Assalam o Alaikum. I saw that ${lead.name} does not have a website yet. We can build a professional website for your business — ${guide}. If you like, I can send you the details.`;
  return `Assalam o Alaikum. We can build a professional website for ${lead.name} — ${guide}. If you like, I can send you the details.`;
}
function sourceLine(lead){
  const src = lead.source || lead.postLink || lead.profileUrl || "";
  const label = "Lead source: " + (lead.channel || "online") + (src ? " — " + src : "");
  return `<div class="src">${ICONS.info}<span>${esc(label)}</span></div>`;
}

/* ---------- Auth tabs ---------- */
$("tabLogin").onclick = () => { $("tabLogin").classList.add("on"); $("tabRegister").classList.remove("on"); $("loginCard").classList.remove("hidden"); $("registerCard").classList.add("hidden"); };
$("tabRegister").onclick = () => { $("tabRegister").classList.add("on"); $("tabLogin").classList.remove("on"); $("registerCard").classList.remove("hidden"); $("loginCard").classList.add("hidden"); };

$("registerBtn").onclick = async () => {
  showErr(""); showOk("");
  const username = $("rgUser").value.trim().toLowerCase();
  const wa = $("rgWa").value.trim();
  const p1 = $("rgPass").value, p2 = $("rgPass2").value;
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return showErr("Username must be 3-20 characters and may contain only letters, numbers and underscore.");
  if (waNum(wa).length < 10) return showErr("Please enter a valid WhatsApp number.");
  if (p1.length < 6) return showErr("Password must be at least 6 characters long.");
  if (p1 !== p2) return showErr("Password and confirm password do not match.");
  $("registerBtn").disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, emailFromUsername(username), p1);
    const uid = cred.user.uid;
    const code = username.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,8) + "-" + uid.slice(0,4).toUpperCase();
    await setDoc(doc(db,"mep_usernames",username), { uid, createdAt: serverTimestamp() });
    await setDoc(doc(db,"mep_users",uid), {
      username, whatsapp: wa, partnerCode: code, status: "pending", balance: 0,
      createdAt: serverTimestamp()
    });
    showOk("Your account has been created. The admin will contact you on WhatsApp and approve it.");
  } catch(e){ showErr(cleanErr(e)); }
  $("registerBtn").disabled = false;
};

$("loginBtn").onclick = async () => {
  showErr(""); showOk("");
  const username = $("liUser").value.trim().toLowerCase();
  const pass = $("liPass").value;
  if (!username || !pass) return showErr("Please enter your username and password.");
  $("loginBtn").disabled = true;
  try { await signInWithEmailAndPassword(auth, emailFromUsername(username), pass); }
  catch(e){ showErr(cleanErr(e)); }
  $("loginBtn").disabled = false;
};
$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  me = user;
  $("authView").classList.toggle("hidden", !!user);
  $("logoutBtn").classList.toggle("hidden", !user);
  if (!user) {
    $("pendingView").classList.add("hidden");
    $("appView").classList.add("hidden");
    $("bottomNav").classList.add("hidden");
    return;
  }
  try {
    const snap = await getDoc(doc(db,"mep_users",user.uid));
    if (!snap.exists()) { showErr("Account record not found. Please contact the admin."); return; }
    myDoc = snap.data();
    if (myDoc.status !== "approved") {
      $("appView").classList.add("hidden");
      $("bottomNav").classList.add("hidden");
      $("pendingView").classList.remove("hidden");
      if (myDoc.status === "blocked") { $("pendingTitle").textContent = "Account Blocked"; $("pendingText").textContent = "Your account has been blocked. Please contact the admin on WhatsApp."; }
      if (myDoc.status === "rejected") { $("pendingTitle").textContent = "Account Not Approved"; $("pendingText").textContent = "Your account was not approved. Please contact the admin on WhatsApp."; }
      $("pendingWa").href = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent("Assalam o Alaikum. I am " + myDoc.username + ". I have created an account on Musa Earn Partner and I am writing for account approval.")}`;
      return;
    }
    $("pendingView").classList.add("hidden");
    $("appView").classList.remove("hidden");
    $("bottomNav").classList.remove("hidden");
    await loadAll();
  } catch(e){ showErr(cleanErr(e)); }
});

/* ---------- Data ---------- */
async function loadAll(){
  const s = await getDoc(doc(db,"mep_settings","commission"));
  if (s.exists()) settings = s.data();
  $("helloName").textContent = "Welcome, " + myDoc.username;
  $("partnerCodeLine").textContent = "Your Partner Code: " + (myDoc.partnerCode || "-");
  $("ratesLine").innerHTML =
    `Website deal commission: <b>${settings.websitePct}%</b><br>` +
    `TradeBull credit deposit commission: <b>${settings.tradebullPct}%</b><br>` +
    `For example, on a Rs. 15,000 website deal you earn <b>${rs(15000*settings.websitePct/100)}</b>.`;
  await Promise.all([loadLeads(), loadDeals(), loadWithdrawals()]);
  renderHome();
}
async function loadLeads(){
  const [a, b] = await Promise.all([
    getDocs(query(collection(db,"mep_leads"), where("claimedBy","==",null))),
    getDocs(query(collection(db,"mep_leads"), where("claimedBy","==",me.uid)))
  ]);
  availLeads = a.docs.map(d => ({ id:d.id, ...d.data() }));
  myLeads = b.docs.map(d => ({ id:d.id, ...d.data() }));
  const chOrder = {whatsapp:0,instagram:1,facebook:2,threads:3,x:4,twitter:4};
  const sortFn = (x,y) => (chOrder[(x.channel||"").toLowerCase()]??9) - (chOrder[(y.channel||"").toLowerCase()]??9);
  availLeads.sort(sortFn); myLeads.sort(sortFn);
  renderLoc(); renderMyLeads();
}
function renderHome(){
  $("stBalance").textContent = rs(myDoc.balance);
  $("walletBalance").textContent = rs(myDoc.balance);
  $("stMyLeads").textContent = myLeads.length;
  $("stAvail").textContent = availLeads.length;
}

/* ---------- Leads location filter ---------- */
$("secWebsite").onclick = () => { section="website"; loc={cat:null,country:null,city:null,area:null,ch:null}; $("secWebsite").classList.add("on"); $("secTradebull").classList.remove("on"); renderLoc(); };
$("secTradebull").onclick = () => { section="tradebull"; loc={cat:null,country:null,city:null,area:null,ch:null}; $("secTradebull").classList.add("on"); $("secWebsite").classList.remove("on"); renderLoc(); };

function sectionLeads(){ return availLeads.filter(l => (l.section||"website") === section); }
function renderLoc(){
  const leads = sectionLeads();
  const area = $("locArea"); const list = $("leadList");
  list.innerHTML = "";
  const chNames = {whatsapp:"WhatsApp Leads",facebook:"Facebook Leads",instagram:"Instagram Leads",threads:"Threads Leads",x:"X Leads",twitter:"X Leads",youtube:"YouTube Leads"};
  const crumbs = [section==="website"?"Website Leads":"TradeBull Leads", loc.ch ? (chNames[String(loc.ch).toLowerCase()] || loc.ch+" Leads") : null, loc.cat, loc.country, loc.city, loc.area].filter(Boolean);
  let html = `<div class="crumbs">` +
    crumbs.map((c,i) => `${i?'<span class="sep">/</span>':""}<span class="crumb ${i===crumbs.length-1?"on":""}">${esc(c)}</span>`).join("") +
    `<span class="crumb">${leads.length} available</span></div>`;
  if (loc.ch || loc.cat || loc.country) html += `<button class="btn ghost sm" id="locBack">${ICONS.back} Back</button>`;

  const locButtons = counts => Object.entries(counts).sort((a,b)=>b[1]-a[1])
    .map(([c,n]) => `<button class="locbtn" data-loc-val="${esc(c)}"><span class="loc-l">${ICONS.pin}${esc(c)}</span><span style="display:flex;align-items:center;gap:10px"><span class="cnt">${n} leads</span><span class="chev">${ICONS.chev}</span></span></button>`).join("");

  let level = null;
  const chLeads = loc.ch ? leads.filter(l => String(l.channel||"other").toLowerCase()===loc.ch) : leads;
  const catLeads = (section==="website" && loc.cat) ? chLeads.filter(l => categoryOf(l)===loc.cat) : chLeads;
  if (!loc.ch) {
    level = "ch";
    const counts = {};
    leads.forEach(l => { const c = String(l.channel||"other").toLowerCase(); counts[c] = (counts[c]||0)+1; });
    html += leads.length ? Object.entries(counts).sort((a,b)=>b[1]-a[1])
      .map(([c,n]) => `<button class="locbtn" data-loc-val="${esc(c)}"><span class="loc-l">${ICONS.pin}${esc(chNames[c] || c+" Leads")}</span><span style="display:flex;align-items:center;gap:10px"><span class="cnt">${n} leads</span><span class="chev">${ICONS.chev}</span></span></button>`).join("")
      : emptyState("No leads available yet", "There are no leads in this section right now. New leads are added regularly, please check back soon.");
  } else if (section==="website" && !loc.cat) {
    level = "cat";
    const counts = {};
    chLeads.forEach(l => { const c = categoryOf(l); counts[c] = (counts[c]||0)+1; });
    html += chLeads.length ? locButtons(counts)
      : emptyState("No leads available yet", "There are no leads in this channel right now. New leads are added regularly, please check back soon.");
  } else if (!loc.country) {
    level = "country";
    const counts = {};
    catLeads.forEach(l => counts[l.country||"Other"] = (counts[l.country||"Other"]||0)+1);
    html += catLeads.length ? locButtons(counts)
      : emptyState("No leads available yet", "There are no leads in this category right now. New leads are added regularly, please check back soon.");
  } else if (!loc.city) {
    level = "city";
    const counts = {};
    catLeads.filter(l=>(l.country||"Other")===loc.country).forEach(l => counts[l.city||"Other"] = (counts[l.city||"Other"]||0)+1);
    html += locButtons(counts);
  } else if (!loc.area) {
    level = "area";
    const counts = {};
    catLeads.filter(l=>(l.country||"Other")===loc.country && (l.city||"Other")===loc.city)
      .forEach(l => counts[l.area||"Other"] = (counts[l.area||"Other"]||0)+1);
    html += locButtons(counts);
  }
  area.innerHTML = html;
  const back = $("locBack");
  if (back) back.onclick = () => {
    if (loc.area) loc.area = null; else if (loc.city) loc.city = null; else if (loc.country) loc.country = null; else if (loc.cat) loc.cat = null; else loc.ch = null;
    renderLoc();
  };
  if (level) area.querySelectorAll("[data-loc-val]").forEach(b => b.onclick = () => { loc[level] = b.dataset.locVal; renderLoc(); });
  if (loc.country && loc.city && loc.area && loc.ch) {
    const sel = catLeads.filter(l => (l.country||"Other")===loc.country && (l.city||"Other")===loc.city && (l.area||"Other")===loc.area && String(l.channel||"other").toLowerCase()===loc.ch);
    list.innerHTML = sel.length ? sel.slice(0,60).map(l => leadCard(l,false)).join("")
      : emptyState("No leads in this area", "All leads in this area have been claimed. Please choose another area.");
    bindLeadButtons(list);
  }
}
function leadCard(l, mine){
  const phone = l.phone || "";
  const waLink = phone ? `https://wa.me/${waNum(phone)}?text=${encodeURIComponent(pitchFor(l))}` : (l.profileUrl || l.postLink || "#");
  const statuses = ["claimed","message_sent","reply_received","interested","admin_contact","deal_pending","not_interested"];
  const statusNames = {claimed:"Lead claimed",message_bheja:"Message sent",message_sent:"Message sent",reply_aaya:"Reply received",reply_received:"Reply received",interested:"Customer interested",admin_contact:"Connected with admin",deal_pending:"Deal pending",deal_done:"Deal completed",not_interested:"Not interested"};
  const place = [l.area,l.city,l.country].filter(Boolean).join(", ");
  return `<div class="lead">
    <div class="lead-head">
      <div class="avatar ${l.section==="tradebull"?"blue":""}">${initial(l.name)}</div>
      <div style="min-width:0">
        <div class="name">${esc(l.name)}</div>
        <div class="sub">${esc(place)}</div>
      </div>
      <div style="margin-left:auto">${channelBadge(l.channel)}</div>
    </div>
    <div class="kv">
      ${l.type?`<div><div class="k">Business</div><div class="v">${esc(l.type)}</div></div>`:""}
      ${l.status?`<div><div class="k">Website Status</div><div class="v">${esc(l.status)}</div></div>`:""}
      ${phone?`<div><div class="k">Phone</div><div class="v">${esc(phone)}</div></div>`:""}
      ${l.handle && l.handle!=="None"?`<div><div class="k">Handle</div><div class="v">${esc(l.handle)}</div></div>`:""}
    </div>
    ${sourceLine(l)}
    ${mine ? `<div class="pitch"><span class="pitch-t">Ready-Made Pitch</span>${esc(pitchFor(l))}</div>
    <label>Lead Status</label>
    <select data-status="${l.id}">${statuses.map(s=>`<option value="${s}" ${l.leadStatus===s?"selected":""}>${statusNames[s]}</option>`).join("")}</select>
    <div class="row">
      <a class="btn" target="_blank" rel="noopener" href="${esc(waLink)}">${ICONS.chat} Message on WhatsApp</a>
    </div>
    <div class="row">
      <button class="btn gold" data-deal="${l.id}">${ICONS.check} Deal Closed — Send to Admin</button>
    </div>` : `<div class="row"><button class="btn" data-claim="${l.id}">${ICONS.check} Claim This Lead</button></div>`}
  </div>`;
}
function bindLeadButtons(root){
  root.querySelectorAll("[data-claim]").forEach(b => b.onclick = () => claimLead(b.dataset.claim, b));
  root.querySelectorAll("[data-deal]").forEach(b => b.onclick = () => sendDeal(b.dataset.deal, b));
  root.querySelectorAll("[data-status]").forEach(s => s.onchange = async () => {
    try { await updateDoc(doc(db,"mep_leads",s.dataset.status), { leadStatus: s.value, statusAt: serverTimestamp() }); showOk("Lead status updated."); }
    catch(e){ showErr(cleanErr(e)); }
  });
}
async function claimLead(id, btn){
  btn.disabled = true; showErr("");
  try {
    await runTransaction(db, async tx => {
      const ref = doc(db,"mep_leads",id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("This lead no longer exists.");
      if (snap.data().claimedBy) throw new Error("This lead has already been claimed by another partner.");
      tx.update(ref, { claimedBy: me.uid, claimedByName: myDoc.username, claimedAt: serverTimestamp(), leadStatus: "claimed" });
    });
    showOk("Lead claimed successfully. Open My Leads to message the customer on WhatsApp.");
    await loadLeads(); renderHome();
  } catch(e){ showErr(e.message || cleanErr(e)); btn.disabled = false; }
}
function renderMyLeads(){
  const el = $("myLeadList");
  el.innerHTML = myLeads.length ? myLeads.map(l => leadCard(l,true)).join("")
    : emptyState("No claimed leads yet", "You have not claimed any lead yet. Open the Leads section and claim your first lead.");
  bindLeadButtons(el);
}
async function sendDeal(leadId, btn){
  const lead = myLeads.find(l => l.id === leadId);
  if (!lead) return;
  if (!confirm(`Is the deal with "${lead.name}" final? A deal request will be sent to the admin.`)) return;
  btn.disabled = true; showErr("");
  try {
    await addDoc(collection(db,"mep_deals"), {
      leadId, uid: me.uid, username: myDoc.username, partnerCode: myDoc.partnerCode || "",
      customerName: lead.name, customerPhone: lead.phone || "",
      section: lead.section || "website", status: "requested",
      dealAmount: 0, commissionPct: 0, commission: 0,
      createdAt: serverTimestamp()
    });
    await updateDoc(doc(db,"mep_leads",leadId), { leadStatus: "deal_pending", statusAt: serverTimestamp() });
    showOk("Deal request sent to the admin. Your commission will appear as pending once the admin confirms the deal amount.");
    await loadDeals();
  } catch(e){ showErr(cleanErr(e)); }
  btn.disabled = false;
}

/* ---------- Deals ---------- */
async function loadDeals(){
  const q = query(collection(db,"mep_deals"), where("uid","==",me.uid));
  const snap = await getDocs(q);
  const deals = snap.docs.map(d => ({ id:d.id, ...d.data() }))
    .sort((a,b) => (b.createdAt?.seconds||0) - (a.createdAt?.seconds||0));
  const pending = deals.filter(d => d.status === "pending_commission")
    .reduce((s,d) => s + Number(d.commission||0), 0);
  $("stPending").textContent = rs(pending);
  const stBadge = {requested:["b-pend","With Admin"],pending_commission:["b-pend","Commission Pending"],approved:["b-ok","Commission Approved"],rejected:["b-bad","Rejected"]};
  $("dealList").innerHTML = deals.length ? deals.map(d => {
    const b = stBadge[d.status] || ["b-th", d.status];
    return `<div class="lead">
      <div class="lead-head">
        <div class="avatar gold">${initial(d.customerName)}</div>
        <div style="min-width:0"><div class="name">${esc(d.customerName)}</div>
        <div class="sub">${esc(d.section === "tradebull" ? "TradeBull Deal" : "Website Deal")}</div></div>
        <div style="margin-left:auto"><span class="badge ${b[0]}">${b[1]}</span></div>
      </div>
      <div class="kv">
        ${d.customerPhone?`<div><div class="k">Customer</div><div class="v">${esc(d.customerPhone)}</div></div>`:""}
        ${d.dealAmount?`<div><div class="k">Deal Amount</div><div class="v">${rs(d.dealAmount)}</div></div>
        <div><div class="k">Commission (${d.commissionPct}%)</div><div class="v">${rs(d.commission)}</div></div>`:""}
      </div>
      ${d.dealAmount?"":`<p class="meta">The commission will appear here once the admin confirms the deal amount.</p>`}
      ${d.rejectReason?`<p class="meta">Reason: ${esc(d.rejectReason)}</p>`:""}
    </div>`;
  }).join("") : emptyState("No deals yet", "Claim a lead, message the customer, and press Deal Closed once the order is final.");
}

/* ---------- Withdrawal ---------- */
$("wdBtn").onclick = async () => {
  showErr(""); showOk("");
  const amount = Number($("wdAmount").value);
  const method = $("wdMethod").value;
  const account = $("wdAccount").value.trim();
  const title = $("wdTitle").value.trim();
  if (!amount || amount <= 0) return showErr("Please enter a valid amount.");
  if (amount > Number(myDoc.balance||0)) return showErr("The amount is higher than your balance. Your balance is " + rs(myDoc.balance) + ".");
  if (!account || !title) return showErr("Please enter the account number and account title.");
  $("wdBtn").disabled = true;
  try {
    await runTransaction(db, async tx => {
      const uref = doc(db,"mep_users",me.uid);
      const usnap = await tx.get(uref);
      const bal = Number(usnap.data().balance || 0);
      if (amount > bal) throw new Error("Insufficient balance.");
      tx.update(uref, { balance: bal - amount });
      const wref = doc(collection(db,"mep_withdrawals"));
      tx.set(wref, {
        uid: me.uid, username: myDoc.username, amount, method, account, title,
        status: "pending", createdAt: serverTimestamp()
      });
    });
    myDoc.balance = Number(myDoc.balance) - amount;
    renderHome();
    showOk("Withdrawal submitted. The amount has been deducted from your balance and is now pending.");
    const msg = `Assalam o Alaikum. I am ${myDoc.username}. I have requested a withdrawal on Musa Earn Partner.\nAmount: ${rs(amount)}\nMethod: ${method}\nAccount: ${account}\nTitle: ${title}`;
    const waBtn = $("wdWaBtn");
    waBtn.href = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(msg)}`;
    waBtn.classList.remove("hidden");
    await loadWithdrawals();
  } catch(e){ showErr(e.message || cleanErr(e)); }
  $("wdBtn").disabled = false;
};
async function loadWithdrawals(){
  const q = query(collection(db,"mep_withdrawals"), where("uid","==",me.uid));
  const snap = await getDocs(q);
  const list = snap.docs.map(d => ({ id:d.id, ...d.data() }))
    .sort((a,b) => (b.createdAt?.seconds||0) - (a.createdAt?.seconds||0));
  const stBadge = {pending:["b-pend","Pending"],paid:["b-ok","Paid"],rejected:["b-bad","Rejected"]};
  $("wdList").innerHTML = list.length ? list.map(w => {
    const b = stBadge[w.status] || ["b-th", w.status];
    return `<div class="lead">
      <div class="lead-head">
        <div class="avatar">${initial(w.method)}</div>
        <div style="min-width:0"><div class="name">${rs(w.amount)}</div>
        <div class="sub">${esc(w.method)}</div></div>
        <div style="margin-left:auto"><span class="badge ${b[0]}">${b[1]}</span></div>
      </div>
      <div class="kv">
        <div><div class="k">Account Number</div><div class="v">${esc(w.account)}</div></div>
        <div><div class="k">Account Title</div><div class="v">${esc(w.title)}</div></div>
        ${w.transactionId?`<div><div class="k">Transaction ID</div><div class="v">${esc(w.transactionId)}</div></div>`:""}
      </div>
      ${w.rejectReason?`<p class="meta">Reason: ${esc(w.rejectReason)} — the amount has been returned to your balance.</p>`:""}
      ${w.proofImage?`<img class="proof" src="${w.proofImage}" alt="Payment proof">`:""}
    </div>`;
  }).join("") : emptyState("No withdrawals yet", "Your withdrawal requests and payment proofs will appear here.");
}

/* ---------- Nav ---------- */
document.querySelectorAll(".navbtn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".navbtn").forEach(x => x.classList.remove("on"));
  b.classList.add("on");
  document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
  $("page-" + b.dataset.page).classList.remove("hidden");
  showErr(""); showOk("");
  window.scrollTo(0,0);
});
