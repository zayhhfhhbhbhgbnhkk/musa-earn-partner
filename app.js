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

let me = null;          // auth user
let myDoc = null;       // mep_users doc
let settings = { websitePct: 20, tradebullPct: 20 };
let availLeads = [];    // claimedBy == null
let myLeads = [];
let section = "website";
let loc = { country: null, city: null, area: null };

function showErr(m){ const b=$("errBox"); b.textContent=m; b.style.display=m?"block":"none"; window.scrollTo({top:0,behavior:"smooth"}); }
function showOk(m){ const b=$("okBox"); b.textContent=m; b.style.display=m?"block":"none"; }
function cleanErr(e){
  const c = e?.code || "";
  if (c.includes("email-already-in-use")) return "Ye username pehle se bana hua hai. Login karo ya doosra username rakho.";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "Username ya password ghalat hai.";
  if (c.includes("weak-password")) return "Password kam az kam 6 characters ka rakho.";
  if (c.includes("permission-denied")) return "Permission nahi mili. Account approve hua hai ya nahi, admin se confirm karo.";
  if (c.includes("network")) return "Internet ka masla hai, dobara try karo.";
  return "Masla aa gaya: " + (e?.message || e);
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
function pitchFor(lead){
  if (lead.pitch) return lead.pitch;
  if (lead.section === "tradebull")
    return `Assalam o Alaikum, agar aap Forex, Deriv ya Binance par trade karte hain to aap TradeBull ka analysis tool free credits se try kar sakte hain. Ye tool market ki direction aur confidence batata hai. Profit ki koi guarantee nahi hoti, pehle credits se check karein.`;
  return `Assalam o Alaikum, maine dekha aap ke business ${lead.name} ki website nahi hai. Hum aap ke business ke liye professional website bana sakte hain jahan customer seedha WhatsApp par order karega. Agar aap chahein to main aap ko demo bhej dun?`;
}
function sourceLine(lead){
  const src = lead.source || lead.postLink || lead.profileUrl || "";
  return `Lead kahan se mili: ${esc(lead.channel||"")} ${src ? "— " + esc(src) : ""}`;
}

/* ---------- Auth tabs ---------- */
$("tabLogin").onclick = () => { $("tabLogin").classList.add("on"); $("tabRegister").classList.remove("on"); $("loginCard").classList.remove("hidden"); $("registerCard").classList.add("hidden"); };
$("tabRegister").onclick = () => { $("tabRegister").classList.add("on"); $("tabLogin").classList.remove("on"); $("registerCard").classList.remove("hidden"); $("loginCard").classList.add("hidden"); };

$("registerBtn").onclick = async () => {
  showErr(""); showOk("");
  const username = $("rgUser").value.trim().toLowerCase();
  const wa = $("rgWa").value.trim();
  const p1 = $("rgPass").value, p2 = $("rgPass2").value;
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return showErr("Username 3-20 characters ka ho, sirf english letters, numbers aur _ use karo.");
  if (waNum(wa).length < 10) return showErr("Sahi WhatsApp number likho.");
  if (p1.length < 6) return showErr("Password kam az kam 6 characters ka rakho.");
  if (p1 !== p2) return showErr("Password aur confirm password ek jaisay nahi hain.");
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
    showOk("Account ban gaya. Admin WhatsApp par baat karke approve karega.");
  } catch(e){ showErr(cleanErr(e)); }
  $("registerBtn").disabled = false;
};

$("loginBtn").onclick = async () => {
  showErr(""); showOk("");
  const username = $("liUser").value.trim().toLowerCase();
  const pass = $("liPass").value;
  if (!username || !pass) return showErr("Username aur password likho.");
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
    if (!snap.exists()) { showErr("Account record nahi mila. Admin se rabta karo."); return; }
    myDoc = snap.data();
    if (myDoc.status !== "approved") {
      $("appView").classList.add("hidden");
      $("bottomNav").classList.add("hidden");
      $("pendingView").classList.remove("hidden");
      if (myDoc.status === "blocked") { $("pendingTitle").textContent = "Account Block Hai"; $("pendingText").textContent = "Tumhara account block kar diya gaya hai. Admin se WhatsApp par baat karo."; }
      if (myDoc.status === "rejected") { $("pendingTitle").textContent = "Account Reject Ho Gaya"; $("pendingText").textContent = "Tumhara account approve nahi hua. Admin se WhatsApp par baat karo."; }
      $("pendingWa").href = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent("Assalam o Alaikum, main " + myDoc.username + " hun. Maine Musa Earn Partner par account banaya hai, approval ke liye message kar raha hun.")}`;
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
  $("helloName").textContent = "Assalam o Alaikum, " + myDoc.username;
  $("partnerCodeLine").textContent = "Tumhara Partner Code: " + (myDoc.partnerCode || "-");
  $("ratesLine").innerHTML =
    `Website deal par commission: <b>${settings.websitePct}%</b><br>` +
    `TradeBull credit deposit par commission: <b>${settings.tradebullPct}%</b><br>` +
    `Masalan Rs. 15,000 ki website deal par tumhein ${rs(15000*settings.websitePct/100)} milenge.`;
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
$("secWebsite").onclick = () => { section="website"; loc={country:null,city:null,area:null}; $("secWebsite").classList.add("on"); $("secTradebull").classList.remove("on"); renderLoc(); };
$("secTradebull").onclick = () => { section="tradebull"; loc={country:null,city:null,area:null}; $("secTradebull").classList.add("on"); $("secWebsite").classList.remove("on"); renderLoc(); };

function sectionLeads(){ return availLeads.filter(l => (l.section||"website") === section); }
function renderLoc(){
  const leads = sectionLeads();
  const area = $("locArea"); const list = $("leadList");
  list.innerHTML = "";
  const backBtn = loc.country ? `<button class="btn ghost sm" id="locBack">Back</button>` : "";
  const crumb = [section==="website"?"Website Leads":"TradeBull Leads", loc.country, loc.city, loc.area].filter(Boolean).join(" / ");
  let html = `<p class="mut" style="margin:8px 0">${esc(crumb)} — ${leads.length} leads available</p>${backBtn}`;
  if (!loc.country) {
    const counts = {};
    leads.forEach(l => counts[l.country||"Other"] = (counts[l.country||"Other"]||0)+1);
    html += Object.entries(counts).sort((a,b)=>b[1]-a[1])
      .map(([c,n]) => `<button class="locbtn" data-loc="country" data-val="${esc(c)}">${esc(c)}<span>${n} leads</span></button>`).join("");
    if (!leads.length) html += `<div class="card"><p class="mut">Abhi is section mein koi lead available nahi. Nayi leads jald upload hongi.</p></div>`;
  } else if (!loc.city) {
    const counts = {};
    leads.filter(l=>(l.country||"Other")===loc.country).forEach(l => counts[l.city||"Other"] = (counts[l.city||"Other"]||0)+1);
    html += Object.entries(counts).sort((a,b)=>b[1]-a[1])
      .map(([c,n]) => `<button class="locbtn" data-loc="city" data-val="${esc(c)}">${esc(c)}<span>${n} leads</span></button>`).join("");
  } else if (!loc.area) {
    const counts = {};
    leads.filter(l=>(l.country||"Other")===loc.country && (l.city||"Other")===loc.city)
      .forEach(l => counts[l.area||"Other"] = (counts[l.area||"Other"]||0)+1);
    html += Object.entries(counts).sort((a,b)=>b[1]-a[1])
      .map(([c,n]) => `<button class="locbtn" data-loc="area" data-val="${esc(c)}">${esc(c)}<span>${n} leads</span></button>`).join("");
  }
  area.innerHTML = html;
  const back = $("locBack");
  if (back) back.onclick = () => {
    if (loc.area) loc.area = null; else if (loc.city) loc.city = null; else loc.country = null;
    renderLoc();
  };
  area.querySelectorAll("[data-loc]").forEach(b => b.onclick = () => { loc[b.dataset.loc] = b.dataset.val; renderLoc(); });
  if (loc.country && loc.city && loc.area) {
    const sel = leads.filter(l => (l.country||"Other")===loc.country && (l.city||"Other")===loc.city && (l.area||"Other")===loc.area);
    list.innerHTML = sel.slice(0,60).map(l => leadCard(l,false)).join("") ||
      `<div class="card"><p class="mut">Yahan koi lead nahi.</p></div>`;
    bindLeadButtons(list);
  }
}
function leadCard(l, mine){
  const phone = l.phone || "";
  const waLink = phone ? `https://wa.me/${waNum(phone)}?text=${encodeURIComponent(pitchFor(l))}` : (l.profileUrl || l.postLink || "#");
  const statuses = ["claimed","message_bheja","reply_aaya","interested","admin_contact","deal_pending","not_interested"];
  const statusNames = {claimed:"Lead li hai",message_bheja:"Message bheja",reply_aaya:"Reply aaya",interested:"Interested hai",admin_contact:"Admin se contact karwaya",deal_pending:"Deal pending",deal_done:"Deal done",not_interested:"Not interested"};
  return `<div class="lead">
    <div class="name">${esc(l.name)} ${channelBadge(l.channel)}</div>
    <div class="meta">${esc(l.type||"")}<br>${esc([l.area,l.city,l.country].filter(Boolean).join(", "))}${l.status?` • Website: ${esc(l.status)}`:""}${phone?`<br>Number: ${esc(phone)}`:""}${l.handle && l.handle!=="None"?`<br>Handle: ${esc(l.handle)}`:""}</div>
    <div class="src">${sourceLine(l)}</div>
    ${mine ? `<div class="pitch">${esc(pitchFor(l))}</div>
    <label>Status</label>
    <select data-status="${l.id}">${statuses.map(s=>`<option value="${s}" ${l.leadStatus===s?"selected":""}>${statusNames[s]}</option>`).join("")}</select>
    <div class="row">
      <a class="btn" target="_blank" rel="noopener" href="${esc(waLink)}">WhatsApp Par Deal Karo</a>
    </div>
    <div class="row">
      <button class="btn gold" data-deal="${l.id}">Deal Final — Admin Ko Bhejo</button>
    </div>` : `<div class="row"><button class="btn" data-claim="${l.id}">Lead Lo</button></div>`}
  </div>`;
}
function bindLeadButtons(root){
  root.querySelectorAll("[data-claim]").forEach(b => b.onclick = () => claimLead(b.dataset.claim, b));
  root.querySelectorAll("[data-deal]").forEach(b => b.onclick = () => sendDeal(b.dataset.deal, b));
  root.querySelectorAll("[data-status]").forEach(s => s.onchange = async () => {
    try { await updateDoc(doc(db,"mep_leads",s.dataset.status), { leadStatus: s.value, statusAt: serverTimestamp() }); showOk("Status update ho gaya."); }
    catch(e){ showErr(cleanErr(e)); }
  });
}
async function claimLead(id, btn){
  btn.disabled = true; showErr("");
  try {
    await runTransaction(db, async tx => {
      const ref = doc(db,"mep_leads",id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("Lead nahi mili.");
      if (snap.data().claimedBy) throw new Error("Ye lead koi aur le gaya hai.");
      tx.update(ref, { claimedBy: me.uid, claimedByName: myDoc.username, claimedAt: serverTimestamp(), leadStatus: "claimed" });
    });
    showOk("Lead tumhari ho gayi. Ab Meri Leads mein ja kar customer ko WhatsApp karo.");
    await loadLeads(); renderHome();
  } catch(e){ showErr(e.message || cleanErr(e)); btn.disabled = false; }
}
function renderMyLeads(){
  const el = $("myLeadList");
  el.innerHTML = myLeads.length ? myLeads.map(l => leadCard(l,true)).join("")
    : `<div class="card"><p class="mut">Abhi tum ne koi lead nahi li. Leads section se lead lo.</p></div>`;
  bindLeadButtons(el);
}
async function sendDeal(leadId, btn){
  const lead = myLeads.find(l => l.id === leadId);
  if (!lead) return;
  if (!confirm(`"${lead.name}" ki deal final hai? Admin ko deal request bheji jayegi.`)) return;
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
    showOk("Deal request admin ko bhej di gayi. Admin deal amount likhega to commission pending mein dikhega.");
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
  const stBadge = {requested:["b-pend","Admin ke paas hai"],pending_commission:["b-pend","Commission Pending"],approved:["b-ok","Commission Approved"],rejected:["b-bad","Rejected"]};
  $("dealList").innerHTML = deals.length ? deals.map(d => {
    const b = stBadge[d.status] || ["b-th", d.status];
    return `<div class="lead">
      <div class="name">${esc(d.customerName)} <span class="badge ${b[0]}">${b[1]}</span></div>
      <div class="meta">Section: ${esc(d.section)}${d.customerPhone?`<br>Customer: ${esc(d.customerPhone)}`:""}
      ${d.dealAmount?`<br>Deal Amount: <b>${rs(d.dealAmount)}</b> • Commission ${d.commissionPct}% = <b>${rs(d.commission)}</b>`:"<br>Admin deal amount likhega to commission dikhega."}
      ${d.rejectReason?`<br>Wajah: ${esc(d.rejectReason)}`:""}</div>
    </div>`;
  }).join("") : `<div class="card"><p class="mut">Abhi koi deal nahi. Lead lo, customer ko deal karo, phir "Deal Final" dabao.</p></div>`;
}

/* ---------- Withdrawal ---------- */
$("wdBtn").onclick = async () => {
  showErr(""); showOk("");
  const amount = Number($("wdAmount").value);
  const method = $("wdMethod").value;
  const account = $("wdAccount").value.trim();
  const title = $("wdTitle").value.trim();
  if (!amount || amount <= 0) return showErr("Sahi amount likho.");
  if (amount > Number(myDoc.balance||0)) return showErr("Amount tumhare balance se zyada hai. Balance: " + rs(myDoc.balance));
  if (!account || !title) return showErr("Account number aur account title likho.");
  $("wdBtn").disabled = true;
  try {
    let wid = null;
    await runTransaction(db, async tx => {
      const uref = doc(db,"mep_users",me.uid);
      const usnap = await tx.get(uref);
      const bal = Number(usnap.data().balance || 0);
      if (amount > bal) throw new Error("Balance kam hai.");
      tx.update(uref, { balance: bal - amount });
      const wref = doc(collection(db,"mep_withdrawals"));
      wid = wref.id;
      tx.set(wref, {
        uid: me.uid, username: myDoc.username, amount, method, account, title,
        status: "pending", createdAt: serverTimestamp()
      });
    });
    myDoc.balance = Number(myDoc.balance) - amount;
    renderHome();
    showOk("Withdrawal submit ho gaya. Amount balance se cut ho gaya hai, ab pending hai.");
    const msg = `Assalam o Alaikum, main ${myDoc.username} hun. Maine Musa Earn Partner par withdrawal lagaya hai.\nAmount: ${rs(amount)}\nMethod: ${method}\nAccount: ${account}\nTitle: ${title}`;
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
      <div class="name">${rs(w.amount)} <span class="badge ${b[0]}">${b[1]}</span></div>
      <div class="meta">${esc(w.method)} • ${esc(w.account)} • ${esc(w.title)}
      ${w.transactionId?`<br>Transaction ID: <b>${esc(w.transactionId)}</b>`:""}
      ${w.rejectReason?`<br>Wajah: ${esc(w.rejectReason)} — amount wapas balance mein aa gaya hai.`:""}</div>
      ${w.proofImage?`<img class="proof" src="${w.proofImage}" alt="Payment proof">`:""}
    </div>`;
  }).join("") : `<div class="card"><p class="mut">Abhi koi withdrawal nahi.</p></div>`;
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
