import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, getDocs, runTransaction, serverTimestamp, increment }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig, ADMIN_EMAIL, adminPasswordFromPin } from "./config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rs = n => "Rs. " + Number(n || 0).toLocaleString("en-PK");
const waNum = p => { let d = String(p||"").replace(/\D/g,""); if (d.startsWith("0")) d = "92" + d.slice(1); return d; };

let users = [], leads = [], deals = [], withdrawals = [];
let settings = { websitePct: 20, tradebullPct: 20 };

function showErr(m){ const b=$("errBox"); b.textContent=m; b.style.display=m?"block":"none"; window.scrollTo({top:0,behavior:"smooth"}); }
function showOk(m){ const b=$("okBox"); b.textContent=m; b.style.display=m?"block":"none"; }

/* PIN */
const pins = [...document.querySelectorAll(".pin")];
pins.forEach((p,i) => {
  p.oninput = () => { p.value = p.value.replace(/\D/g,""); if (p.value && i < 5) pins[i+1].focus(); };
  p.onkeydown = e => { if (e.key === "Backspace" && !p.value && i > 0) pins[i-1].focus(); };
});
$("pinBtn").onclick = async () => {
  const pin = pins.map(p => p.value).join("");
  if (pin.length !== 6) return showErr("Poora 6 digit PIN likho.");
  $("pinBtn").disabled = true; showErr("");
  try { await signInWithEmailAndPassword(auth, ADMIN_EMAIL, adminPasswordFromPin(pin)); }
  catch(e){ showErr("PIN ghalat hai."); pins.forEach(p=>p.value=""); pins[0].focus(); }
  $("pinBtn").disabled = false;
};
$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  const isAdmin = user && user.email === ADMIN_EMAIL;
  $("pinView").classList.toggle("hidden", !!isAdmin);
  $("adminView").classList.toggle("hidden", !isAdmin);
  $("logoutBtn").classList.toggle("hidden", !isAdmin);
  if (isAdmin) await loadAll();
});

document.querySelectorAll("#adminTabs .tab").forEach(t => t.onclick = () => {
  document.querySelectorAll("#adminTabs .tab").forEach(x => x.classList.remove("on"));
  t.classList.add("on");
  document.querySelectorAll(".atab").forEach(p => p.classList.add("hidden"));
  $("tab-" + t.dataset.tab).classList.remove("hidden");
  showErr(""); showOk("");
});
$("refreshBtn").onclick = loadAll;

async function loadAll(){
  try {
    const [u, l, d, w, s] = await Promise.all([
      getDocs(collection(db,"mep_users")),
      getDocs(collection(db,"mep_leads")),
      getDocs(collection(db,"mep_deals")),
      getDocs(collection(db,"mep_withdrawals")),
      getDoc(doc(db,"mep_settings","commission"))
    ]);
    users = u.docs.map(x => ({ id:x.id, ...x.data() }));
    leads = l.docs.map(x => ({ id:x.id, ...x.data() }));
    deals = d.docs.map(x => ({ id:x.id, ...x.data() })).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    withdrawals = w.docs.map(x => ({ id:x.id, ...x.data() })).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    if (s.exists()) settings = s.data();
    renderAll();
  } catch(e){ showErr("Data load nahi hua: " + e.message); }
}
function renderAll(){
  $("dUsers").textContent = users.length;
  $("dPendingUsers").textContent = users.filter(u=>u.status==="pending").length;
  $("dLeads").textContent = leads.length;
  $("dClaimed").textContent = leads.filter(l=>l.claimedBy).length;
  $("dDeals").textContent = deals.length;
  $("dDealReq").textContent = deals.filter(d=>d.status==="requested").length;
  $("dCommission").textContent = rs(deals.filter(d=>d.status==="approved").reduce((s,d)=>s+Number(d.commission||0),0));
  $("dPendingWd").textContent = withdrawals.filter(w=>w.status==="pending").length;
  $("setWebsite").value = settings.websitePct;
  $("setTradebull").value = settings.tradebullPct;
  renderUsers(); renderLeads(); renderDeals(); renderWithdrawals();
}

/* Users */
function userCard(u, pending){
  const st = {pending:["b-pend","Pending"],approved:["b-ok","Approved"],rejected:["b-bad","Rejected"],blocked:["b-bad","Blocked"]}[u.status] || ["b-th",u.status];
  const wa = `https://wa.me/${waNum(u.whatsapp)}?text=${encodeURIComponent("Assalam o Alaikum " + u.username + ", main Musa Earn Partner se baat kar raha hun. Tum ne account banaya tha, kaam samjha deta hun.")}`;
  return `<div class="lead">
    <div class="name">${esc(u.username)} <span class="badge ${st[0]}">${st[1]}</span></div>
    <div class="meta">WhatsApp: ${esc(u.whatsapp)} • Partner Code: ${esc(u.partnerCode||"-")}<br>
    Balance: <b>${rs(u.balance)}</b> • Leads: ${leads.filter(l=>l.claimedBy===u.id).length} • Deals: ${deals.filter(d=>d.uid===u.id).length}</div>
    <div class="row">
      <a class="btn ghost" target="_blank" rel="noopener" href="${wa}">WhatsApp Karo</a>
      ${u.status!=="approved" ? `<button class="btn" data-ustatus="approved" data-uid="${u.id}">Approve</button>` : ""}
      ${pending ? `<button class="btn red" data-ustatus="rejected" data-uid="${u.id}">Reject</button>` : ""}
      ${u.status!=="blocked" ? `<button class="btn red" data-ustatus="blocked" data-uid="${u.id}">Block</button>` : ""}
    </div>
  </div>`;
}
function renderUsers(){
  const pend = users.filter(u=>u.status==="pending");
  $("pendingUsers").innerHTML = pend.length ? pend.map(u=>userCard(u,true)).join("")
    : `<div class="card"><p class="mut">Koi pending user nahi.</p></div>`;
  $("allUsers").innerHTML = users.length ? users.map(u=>userCard(u,false)).join("")
    : `<div class="card"><p class="mut">Abhi koi user nahi.</p></div>`;
  document.querySelectorAll("[data-ustatus]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      await updateDoc(doc(db,"mep_users",b.dataset.uid), { status: b.dataset.ustatus });
      showOk("User " + b.dataset.ustatus + " ho gaya.");
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
}

/* Leads */
function leadAdminCard(l){
  const owner = l.claimedBy ? (users.find(u=>u.id===l.claimedBy)?.username || l.claimedByName || "user") : null;
  return `<div class="lead">
    <div class="name">${esc(l.name)} <span class="badge ${l.section==="tradebull"?"b-fb":"b-wa"}">${esc(l.section||"website")}</span></div>
    <div class="meta">${esc(l.type||"")}<br>${esc([l.area,l.city,l.country].filter(Boolean).join(", "))} • ${esc(l.channel||"")}${l.phone?`<br>Number: ${esc(l.phone)}`:""}
    <br>${owner ? `Lead <b>${esc(owner)}</b> ke paas hai • Status: ${esc(l.leadStatus||"claimed")}` : "Available hai"}</div>
    <div class="src">Lead kahan se mili: ${esc(l.source||l.postLink||l.profileUrl||"-")}</div>
    <div class="row"><button class="btn red sm" data-dellead="${l.id}">Lead Delete Karo</button></div>
  </div>`;
}
function renderLeads(){
  $("recentLeads").innerHTML = leads.slice(-30).reverse().map(leadAdminCard).join("") ||
    `<div class="card"><p class="mut">Abhi koi lead nahi.</p></div>`;
  bindDeleteLead($("recentLeads"));
}
function bindDeleteLead(root){
  root.querySelectorAll("[data-dellead]").forEach(b => b.onclick = async () => {
    if (!confirm("Ye lead delete kar dun?")) return;
    try { await deleteDoc(doc(db,"mep_leads",b.dataset.dellead)); showOk("Lead delete ho gayi."); await loadAll(); }
    catch(e){ showErr(e.message); }
  });
}
$("searchBtn").onclick = () => {
  const q = $("searchInput").value.trim().toLowerCase();
  if (!q) return;
  const found = leads.filter(l =>
    (l.phone||"").replace(/\D/g,"").includes(q.replace(/\D/g,"") || "###") ||
    (l.name||"").toLowerCase().includes(q));
  $("searchResult").innerHTML = found.length ? found.slice(0,20).map(leadAdminCard).join("")
    : `<p class="mut" style="margin-top:10px">Koi lead nahi mili.</p>`;
  bindDeleteLead($("searchResult"));
};
function leadDoc(x){
  return {
    section: x.section || "website", name: x.name || "", phone: x.phone || "",
    channel: (x.channel || "whatsapp").toLowerCase(), country: x.country || "Other",
    city: x.city || "Other", area: x.area || "Other", type: x.type || "",
    status: x.status || "", source: x.source || x.post_link || x.postLink || "",
    postLink: x.post_link || x.postLink || "", profileUrl: x.profile_url || x.profileUrl || "",
    handle: x.handle || "", pitch: x.pitch || "", claimedBy: null, leadStatus: "available",
    createdAt: serverTimestamp()
  };
}
$("addLeadBtn").onclick = async () => {
  const name = $("nlName").value.trim(), phone = $("nlPhone").value.trim();
  if (!name) return showErr("Customer/business name likho.");
  if (phone && leads.some(l => waNum(l.phone) === waNum(phone))) return showErr("Is number ki lead pehle se hai.");
  $("addLeadBtn").disabled = true;
  try {
    await addDoc(collection(db,"mep_leads"), leadDoc({
      section:$("nlSection").value, name, phone, channel:$("nlChannel").value,
      country:$("nlCountry").value.trim(), city:$("nlCity").value.trim(), area:$("nlArea").value.trim(),
      type:$("nlType").value.trim(), source:$("nlSource").value.trim(), pitch:$("nlPitch").value.trim()
    }));
    showOk("Lead add ho gayi.");
    ["nlName","nlPhone","nlType","nlSource","nlPitch"].forEach(id=>$(id).value="");
    await loadAll();
  } catch(e){ showErr(e.message); }
  $("addLeadBtn").disabled = false;
};
$("bulkBtn").onclick = async () => {
  let arr;
  try { arr = JSON.parse($("bulkJson").value); } catch(e){ return showErr("JSON sahi nahi hai."); }
  if (!Array.isArray(arr)) return showErr("JSON array hona chahiye.");
  $("bulkBtn").disabled = true;
  const existing = new Set(leads.map(l => waNum(l.phone)).filter(Boolean));
  let added = 0, skipped = 0;
  for (const x of arr) {
    const num = waNum(x.phone);
    if (!x.name || (num && existing.has(num))) { skipped++; continue; }
    try { await addDoc(collection(db,"mep_leads"), leadDoc(x)); added++; if (num) existing.add(num); }
    catch(e){ skipped++; }
  }
  $("bulkResult").textContent = `${added} leads import huin, ${skipped} skip huin (duplicate ya ghalat).`;
  showOk("Bulk import ho gaya.");
  $("bulkBtn").disabled = false;
  await loadAll();
};

/* Deals */
function dealCard(d, mode){
  const st = {requested:["b-pend","Deal Request"],pending_commission:["b-pend","Commission Pending"],approved:["b-ok","Approved"],rejected:["b-bad","Rejected"]}[d.status] || ["b-th",d.status];
  return `<div class="lead">
    <div class="name">${esc(d.customerName)} <span class="badge ${st[0]}">${st[1]}</span></div>
    <div class="meta">User: <b>${esc(d.username)}</b> (${esc(d.partnerCode||"")}) • Section: ${esc(d.section)}${d.customerPhone?`<br>Customer: ${esc(d.customerPhone)}`:""}
    ${d.dealAmount?`<br>Deal: <b>${rs(d.dealAmount)}</b> • Commission ${d.commissionPct}% = <b>${rs(d.commission)}</b>`:""}
    ${d.rejectReason?`<br>Wajah: ${esc(d.rejectReason)}`:""}</div>
    ${mode==="request" ? `<label>Deal Amount (Rs.)</label>
      <input inputmode="numeric" id="amt-${d.id}" placeholder="masalan 15000">
      <div class="row">
        <button class="btn" data-dealconfirm="${d.id}">Deal Confirm Karo</button>
        <button class="btn red" data-dealreject="${d.id}">Reject</button>
      </div>` : ""}
    ${mode==="pending" ? `<div class="row">
        <button class="btn" data-commissionapprove="${d.id}">Commission Approve Karo</button>
        <button class="btn red" data-dealreject="${d.id}">Reject</button>
      </div>` : ""}
  </div>`;
}
function renderDeals(){
  const req = deals.filter(d=>d.status==="requested");
  const pend = deals.filter(d=>d.status==="pending_commission");
  $("dealRequests").innerHTML = req.length ? req.map(d=>dealCard(d,"request")).join("")
    : `<div class="card"><p class="mut">Koi deal request nahi.</p></div>`;
  $("pendingDeals").innerHTML = pend.length ? pend.map(d=>dealCard(d,"pending")).join("")
    : `<div class="card"><p class="mut">Koi pending commission nahi.</p></div>`;
  $("allDeals").innerHTML = deals.length ? deals.map(d=>dealCard(d,"view")).join("")
    : `<div class="card"><p class="mut">Abhi koi deal nahi.</p></div>`;

  document.querySelectorAll("[data-dealconfirm]").forEach(b => b.onclick = async () => {
    const d = deals.find(x=>x.id===b.dataset.dealconfirm);
    const amount = Number($("amt-"+d.id).value);
    if (!amount || amount <= 0) return showErr("Deal amount likho.");
    const pct = d.section === "tradebull" ? Number(settings.tradebullPct) : Number(settings.websitePct);
    const commission = Math.round(amount * pct / 100);
    b.disabled = true;
    try {
      await updateDoc(doc(db,"mep_deals",d.id), {
        dealAmount: amount, commissionPct: pct, commission, status: "pending_commission",
        confirmedAt: serverTimestamp()
      });
      showOk(`Deal confirm. ${d.username} ka commission ${rs(commission)} pending mein chala gaya.`);
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
  document.querySelectorAll("[data-commissionapprove]").forEach(b => b.onclick = async () => {
    const d = deals.find(x=>x.id===b.dataset.commissionapprove);
    b.disabled = true;
    try {
      await runTransaction(db, async tx => {
        const dref = doc(db,"mep_deals",d.id);
        const dsnap = await tx.get(dref);
        if (dsnap.data().status !== "pending_commission") throw new Error("Deal pehle hi process ho chuki hai.");
        tx.update(dref, { status: "approved", approvedAt: serverTimestamp() });
        tx.update(doc(db,"mep_users",d.uid), { balance: increment(Number(d.commission||0)) });
        tx.update(doc(db,"mep_leads",d.leadId), { leadStatus: "deal_done" });
      });
      showOk(`Commission approve. ${rs(d.commission)} ${d.username} ke balance mein aa gaya.`);
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
  document.querySelectorAll("[data-dealreject]").forEach(b => b.onclick = async () => {
    const reason = prompt("Reject ki wajah likho:");
    if (reason === null) return;
    try {
      await updateDoc(doc(db,"mep_deals",b.dataset.dealreject), { status:"rejected", rejectReason: reason });
      showOk("Deal reject ho gayi.");
      await loadAll();
    } catch(e){ showErr(e.message); }
  });
}

/* Withdrawals */
function wdCard(w, pending){
  const st = {pending:["b-pend","Pending"],paid:["b-ok","Paid"],rejected:["b-bad","Rejected"]}[w.status] || ["b-th",w.status];
  return `<div class="lead">
    <div class="name">${rs(w.amount)} — ${esc(w.username)} <span class="badge ${st[0]}">${st[1]}</span></div>
    <div class="meta">${esc(w.method)} • Account: <b>${esc(w.account)}</b> • Title: ${esc(w.title)}
    ${w.transactionId?`<br>Transaction ID: <b>${esc(w.transactionId)}</b>`:""}
    ${w.rejectReason?`<br>Wajah: ${esc(w.rejectReason)}`:""}</div>
    ${w.proofImage?`<img class="proof" src="${w.proofImage}" alt="Payment proof">`:""}
    ${pending ? `<label>Transaction ID</label>
      <input id="tid-${w.id}" placeholder="payment ki transaction ID">
      <label>Payment Screenshot</label>
      <input type="file" accept="image/*" id="proof-${w.id}">
      <div class="row">
        <button class="btn" data-wdpaid="${w.id}">Paid Mark Karo</button>
        <button class="btn red" data-wdreject="${w.id}">Reject</button>
      </div>` : ""}
  </div>`;
}
function renderWithdrawals(){
  const pend = withdrawals.filter(w=>w.status==="pending");
  $("pendingWd").innerHTML = pend.length ? pend.map(w=>wdCard(w,true)).join("")
    : `<div class="card"><p class="mut">Koi pending withdrawal nahi.</p></div>`;
  $("allWd").innerHTML = withdrawals.length ? withdrawals.map(w=>wdCard(w,false)).join("")
    : `<div class="card"><p class="mut">Abhi koi withdrawal nahi.</p></div>`;

  document.querySelectorAll("[data-wdpaid]").forEach(b => b.onclick = async () => {
    const w = withdrawals.find(x=>x.id===b.dataset.wdpaid);
    const tid = $("tid-"+w.id).value.trim();
    if (!tid) return showErr("Transaction ID likho.");
    b.disabled = true;
    try {
      let proofImage = "";
      const file = $("proof-"+w.id).files[0];
      if (file) proofImage = await compressImage(file);
      await updateDoc(doc(db,"mep_withdrawals",w.id), {
        status: "paid", transactionId: tid, proofImage, paidAt: serverTimestamp()
      });
      showOk("Withdrawal paid mark ho gaya. User ko proof dikhega.");
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
  document.querySelectorAll("[data-wdreject]").forEach(b => b.onclick = async () => {
    const w = withdrawals.find(x=>x.id===b.dataset.wdreject);
    const reason = prompt("Reject ki wajah likho:");
    if (reason === null) return;
    b.disabled = true;
    try {
      await runTransaction(db, async tx => {
        const wref = doc(db,"mep_withdrawals",w.id);
        const wsnap = await tx.get(wref);
        if (wsnap.data().status !== "pending") throw new Error("Withdrawal pehle hi process ho chuki hai.");
        tx.update(wref, { status:"rejected", rejectReason: reason });
        tx.update(doc(db,"mep_users",w.uid), { balance: increment(Number(w.amount||0)) });
      });
      showOk("Withdrawal reject. Amount user ke balance mein wapas aa gaya.");
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
}
function compressImage(file){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 900;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

/* Settings */
$("saveSettingsBtn").onclick = async () => {
  const websitePct = Number($("setWebsite").value);
  const tradebullPct = Number($("setTradebull").value);
  if (!(websitePct >= 0 && websitePct <= 100) || !(tradebullPct >= 0 && tradebullPct <= 100))
    return showErr("Commission 0 se 100 ke darmiyan rakho.");
  try {
    await setDoc(doc(db,"mep_settings","commission"), { websitePct, tradebullPct });
    settings = { websitePct, tradebullPct };
    showOk("Commission settings save ho gayin.");
  } catch(e){ showErr(e.message); }
};
