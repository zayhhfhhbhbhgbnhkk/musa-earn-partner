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

const ICONS = {
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.6" fill="currentColor"/></svg>',
  empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8.5 11h5"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>'
};
function emptyState(title, text){
  return `<div class="empty">${ICONS.empty}<p class="t">${esc(title)}</p><p>${esc(text)}</p></div>`;
}
function initial(name){
  const c = String(name || "?").trim().charAt(0).toUpperCase();
  return esc(c || "?");
}
const LEAD_STATUS = {available:"Available",claimed:"Lead claimed",message_bheja:"Message sent",message_sent:"Message sent",reply_aaya:"Reply received",reply_received:"Reply received",interested:"Customer interested",admin_contact:"Connected with admin",deal_pending:"Deal pending",deal_done:"Deal completed",not_interested:"Not interested"};

function showErr(m){ const b=$("errBox"); b.textContent=m; b.style.display=m?"block":"none"; if(m) window.scrollTo({top:0,behavior:"smooth"}); }
function showOk(m){ const b=$("okBox"); b.textContent=m; b.style.display=m?"block":"none"; }

/* PIN login */
const pins = [...document.querySelectorAll(".pin")];
pins.forEach((p,i) => {
  p.oninput = () => { p.value = p.value.replace(/\D/g,""); if (p.value && i < 5) pins[i+1].focus(); };
  p.onkeydown = e => { if (e.key === "Backspace" && !p.value && i > 0) pins[i-1].focus(); };
});
$("pinBtn").onclick = async () => {
  const pin = pins.map(p => p.value).join("");
  if (pin.length !== 6) return showErr("Please enter the complete 6-digit PIN.");
  $("pinBtn").disabled = true; showErr("");
  try { await signInWithEmailAndPassword(auth, ADMIN_EMAIL, adminPasswordFromPin(pin)); }
  catch(e){ showErr("Incorrect PIN. Please try again."); pins.forEach(p=>p.value=""); pins[0].focus(); }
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
  } catch(e){ showErr("Could not load data: " + e.message); }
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
  const wa = `https://wa.me/${waNum(u.whatsapp)}?text=${encodeURIComponent("Assalam o Alaikum " + u.username + ". This is Musa Earn Partner. You created a partner account, let me explain how the work and commission system works.")}`;
  return `<div class="lead">
    <div class="lead-head">
      <div class="avatar blue">${initial(u.username)}</div>
      <div style="min-width:0"><div class="name">${esc(u.username)}</div>
      <div class="sub">Partner Code: ${esc(u.partnerCode||"-")}</div></div>
      <div style="margin-left:auto"><span class="badge ${st[0]}">${st[1]}</span></div>
    </div>
    <div class="kv">
      <div><div class="k">WhatsApp</div><div class="v">${esc(u.whatsapp)}</div></div>
      <div><div class="k">Balance</div><div class="v">${rs(u.balance)}</div></div>
      <div><div class="k">Claimed Leads</div><div class="v">${leads.filter(l=>l.claimedBy===u.id).length}</div></div>
      <div><div class="k">Deals</div><div class="v">${deals.filter(d=>d.uid===u.id).length}</div></div>
    </div>
    <div class="row">
      <a class="btn ghost" target="_blank" rel="noopener" href="${wa}">${ICONS.chat} WhatsApp</a>
      ${u.status!=="approved" ? `<button class="btn" data-ustatus="approved" data-uid="${u.id}">${ICONS.check} Approve</button>` : ""}
      ${pending ? `<button class="btn red" data-ustatus="rejected" data-uid="${u.id}">Reject</button>` : ""}
      ${u.status!=="blocked" ? `<button class="btn red" data-ustatus="blocked" data-uid="${u.id}">Block</button>` : ""}
    </div>
  </div>`;
}
function renderUsers(){
  const pend = users.filter(u=>u.status==="pending");
  $("pendingUsers").innerHTML = pend.length ? pend.map(u=>userCard(u,true)).join("")
    : emptyState("No pending users", "New partner registrations will appear here for approval.");
  $("allUsers").innerHTML = users.length ? users.map(u=>userCard(u,false)).join("")
    : emptyState("No users yet", "No partner has registered yet.");
  document.querySelectorAll("[data-ustatus]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      await updateDoc(doc(db,"mep_users",b.dataset.uid), { status: b.dataset.ustatus });
      showOk("User status updated to " + b.dataset.ustatus + ".");
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
}

/* Leads */
function leadAdminCard(l){
  const owner = l.claimedBy ? (users.find(u=>u.id===l.claimedBy)?.username || l.claimedByName || "partner") : null;
  const place = [l.area,l.city,l.country].filter(Boolean).join(", ");
  return `<div class="lead">
    <div class="lead-head">
      <div class="avatar ${l.section==="tradebull"?"blue":""}">${initial(l.name)}</div>
      <div style="min-width:0"><div class="name">${esc(l.name)}</div>
      <div class="sub">${esc(place)}</div></div>
      <div style="margin-left:auto"><span class="badge ${l.section==="tradebull"?"b-fb":"b-wa"}">${l.section==="tradebull"?"TradeBull":"Website"}</span></div>
    </div>
    <div class="kv">
      ${l.type?`<div><div class="k">Business</div><div class="v">${esc(l.type)}</div></div>`:""}
      <div><div class="k">Channel</div><div class="v">${esc(l.channel||"-")}</div></div>
      ${l.phone?`<div><div class="k">Phone</div><div class="v">${esc(l.phone)}</div></div>`:""}
      <div><div class="k">Owner</div><div class="v">${owner ? esc(owner) : "Available"}</div></div>
      ${owner?`<div><div class="k">Lead Status</div><div class="v">${esc(LEAD_STATUS[l.leadStatus] || l.leadStatus || "Claimed")}</div></div>`:""}
    </div>
    <div class="src">${ICONS.info}<span>Lead source: ${esc(l.source||l.postLink||l.profileUrl||"Not recorded")}</span></div>
    <div class="row"><button class="btn red sm" data-dellead="${l.id}">${ICONS.trash} Delete Lead</button></div>
  </div>`;
}
function renderLeads(){
  $("recentLeads").innerHTML = leads.length ? leads.slice(-30).reverse().map(leadAdminCard).join("")
    : emptyState("No leads yet", "Add a lead above or import leads in bulk to get started.");
  bindDeleteLead($("recentLeads"));
}
function bindDeleteLead(root){
  root.querySelectorAll("[data-dellead]").forEach(b => b.onclick = async () => {
    if (!confirm("Delete this lead permanently?")) return;
    try { await deleteDoc(doc(db,"mep_leads",b.dataset.dellead)); showOk("Lead deleted."); await loadAll(); }
    catch(e){ showErr(e.message); }
  });
}
$("searchBtn").onclick = () => {
  const q = $("searchInput").value.trim().toLowerCase();
  if (!q) return;
  const digits = q.replace(/\D/g,"");
  const found = leads.filter(l =>
    (digits && (l.phone||"").replace(/\D/g,"").includes(digits)) ||
    (l.name||"").toLowerCase().includes(q));
  $("searchResult").innerHTML = found.length ? found.slice(0,20).map(leadAdminCard).join("")
    : emptyState("No matching lead", "No lead matches this number or name.");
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
  if (!name) return showErr("Please enter the business or customer name.");
  if (phone && leads.some(l => waNum(l.phone) === waNum(phone))) return showErr("A lead with this phone number already exists.");
  $("addLeadBtn").disabled = true;
  try {
    await addDoc(collection(db,"mep_leads"), leadDoc({
      section:$("nlSection").value, name, phone, channel:$("nlChannel").value,
      country:$("nlCountry").value.trim(), city:$("nlCity").value.trim(), area:$("nlArea").value.trim(),
      type:$("nlType").value.trim(), source:$("nlSource").value.trim(), pitch:$("nlPitch").value.trim()
    }));
    showOk("Lead added successfully.");
    ["nlName","nlPhone","nlType","nlSource","nlPitch"].forEach(id=>$(id).value="");
    await loadAll();
  } catch(e){ showErr(e.message); }
  $("addLeadBtn").disabled = false;
};
$("bulkBtn").onclick = async () => {
  let arr;
  try { arr = JSON.parse($("bulkJson").value); } catch(e){ return showErr("Invalid JSON. Please check the format and try again."); }
  if (!Array.isArray(arr)) return showErr("The JSON must be an array of leads.");
  $("bulkBtn").disabled = true;
  const existing = new Set(leads.map(l => waNum(l.phone)).filter(Boolean));
  let added = 0, skipped = 0;
  for (const x of arr) {
    const num = waNum(x.phone);
    if (!x.name || (num && existing.has(num))) { skipped++; continue; }
    try { await addDoc(collection(db,"mep_leads"), leadDoc(x)); added++; if (num) existing.add(num); }
    catch(e){ skipped++; }
  }
  $("bulkResult").textContent = added + " leads imported, " + skipped + " skipped (duplicate or invalid).";
  showOk("Bulk import completed.");
  $("bulkBtn").disabled = false;
  await loadAll();
};

/* Deals */
function dealCard(d, mode){
  const st = {requested:["b-pend","Deal Request"],pending_commission:["b-pend","Commission Pending"],approved:["b-ok","Approved"],rejected:["b-bad","Rejected"]}[d.status] || ["b-th",d.status];
  return `<div class="lead">
    <div class="lead-head">
      <div class="avatar gold">${initial(d.customerName)}</div>
      <div style="min-width:0"><div class="name">${esc(d.customerName)}</div>
      <div class="sub">${esc(d.section === "tradebull" ? "TradeBull Deal" : "Website Deal")}</div></div>
      <div style="margin-left:auto"><span class="badge ${st[0]}">${st[1]}</span></div>
    </div>
    <div class="kv">
      <div><div class="k">Partner</div><div class="v">${esc(d.username)}${d.partnerCode?" ("+esc(d.partnerCode)+")":""}</div></div>
      ${d.customerPhone?`<div><div class="k">Customer</div><div class="v">${esc(d.customerPhone)}</div></div>`:""}
      ${d.dealAmount?`<div><div class="k">Deal Amount</div><div class="v">${rs(d.dealAmount)}</div></div>
      <div><div class="k">Commission (${d.commissionPct}%)</div><div class="v">${rs(d.commission)}</div></div>`:""}
    </div>
    ${d.rejectReason?`<p class="meta">Reason: ${esc(d.rejectReason)}</p>`:""}
    ${mode==="request" ? `<label>Final Deal Amount (Rs.)</label>
      <input inputmode="numeric" id="amt-${d.id}" placeholder="Enter the final deal amount">
      <div class="row">
        <button class="btn" data-dealconfirm="${d.id}">${ICONS.check} Confirm Deal</button>
        <button class="btn red" data-dealreject="${d.id}">Reject</button>
      </div>` : ""}
    ${mode==="pending" ? `<div class="row">
        <button class="btn" data-commissionapprove="${d.id}">${ICONS.check} Approve Commission</button>
        <button class="btn red" data-dealreject="${d.id}">Reject</button>
      </div>` : ""}
  </div>`;
}
function renderDeals(){
  const req = deals.filter(d=>d.status==="requested");
  const pend = deals.filter(d=>d.status==="pending_commission");
  $("dealRequests").innerHTML = req.length ? req.map(d=>dealCard(d,"request")).join("")
    : emptyState("No deal requests", "When a partner closes a deal, the request will appear here.");
  $("pendingDeals").innerHTML = pend.length ? pend.map(d=>dealCard(d,"pending")).join("")
    : emptyState("No pending commission", "Confirmed deals waiting for commission approval will appear here.");
  $("allDeals").innerHTML = deals.length ? deals.map(d=>dealCard(d,"view")).join("")
    : emptyState("No deals yet", "Completed and submitted deals will appear here.");

  document.querySelectorAll("[data-dealconfirm]").forEach(b => b.onclick = async () => {
    const d = deals.find(x=>x.id===b.dataset.dealconfirm);
    const amount = Number($("amt-"+d.id).value);
    if (!amount || amount <= 0) return showErr("Please enter the final deal amount.");
    const pct = d.section === "tradebull" ? Number(settings.tradebullPct) : Number(settings.websitePct);
    const commission = Math.round(amount * pct / 100);
    b.disabled = true;
    try {
      await updateDoc(doc(db,"mep_deals",d.id), {
        dealAmount: amount, commissionPct: pct, commission, status: "pending_commission",
        confirmedAt: serverTimestamp()
      });
      showOk("Deal confirmed. Commission of " + rs(commission) + " for " + d.username + " is now pending approval.");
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
        if (dsnap.data().status !== "pending_commission") throw new Error("This deal has already been processed.");
        tx.update(dref, { status: "approved", approvedAt: serverTimestamp() });
        tx.update(doc(db,"mep_users",d.uid), { balance: increment(Number(d.commission||0)) });
        tx.update(doc(db,"mep_leads",d.leadId), { leadStatus: "deal_done" });
      });
      showOk("Commission approved. " + rs(d.commission) + " has been added to the balance of " + d.username + ".");
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
  document.querySelectorAll("[data-dealreject]").forEach(b => b.onclick = async () => {
    const reason = prompt("Enter the reason for rejection:");
    if (reason === null) return;
    try {
      await updateDoc(doc(db,"mep_deals",b.dataset.dealreject), { status:"rejected", rejectReason: reason });
      showOk("Deal rejected.");
      await loadAll();
    } catch(e){ showErr(e.message); }
  });
}

/* Withdrawals */
function wdCard(w, pending){
  const st = {pending:["b-pend","Pending"],paid:["b-ok","Paid"],rejected:["b-bad","Rejected"]}[w.status] || ["b-th",w.status];
  return `<div class="lead">
    <div class="lead-head">
      <div class="avatar">${initial(w.username)}</div>
      <div style="min-width:0"><div class="name">${rs(w.amount)} — ${esc(w.username)}</div>
      <div class="sub">${esc(w.method)}</div></div>
      <div style="margin-left:auto"><span class="badge ${st[0]}">${st[1]}</span></div>
    </div>
    <div class="kv">
      <div><div class="k">Account Number</div><div class="v">${esc(w.account)}</div></div>
      <div><div class="k">Account Title</div><div class="v">${esc(w.title)}</div></div>
      ${w.transactionId?`<div><div class="k">Transaction ID</div><div class="v">${esc(w.transactionId)}</div></div>`:""}
    </div>
    ${w.rejectReason?`<p class="meta">Reason: ${esc(w.rejectReason)}</p>`:""}
    ${w.proofImage?`<img class="proof" src="${w.proofImage}" alt="Payment proof">`:""}
    ${pending ? `<label>Transaction ID</label>
      <input id="tid-${w.id}" placeholder="Enter the payment transaction ID">
      <label>Payment Screenshot</label>
      <input type="file" accept="image/*" id="proof-${w.id}">
      <div class="row">
        <button class="btn" data-wdpaid="${w.id}">${ICONS.check} Mark as Paid</button>
        <button class="btn red" data-wdreject="${w.id}">Reject</button>
      </div>` : ""}
  </div>`;
}
function renderWithdrawals(){
  const pend = withdrawals.filter(w=>w.status==="pending");
  $("pendingWd").innerHTML = pend.length ? pend.map(w=>wdCard(w,true)).join("")
    : emptyState("No pending withdrawals", "Partner withdrawal requests will appear here.");
  $("allWd").innerHTML = withdrawals.length ? withdrawals.map(w=>wdCard(w,false)).join("")
    : emptyState("No withdrawals yet", "All withdrawal requests and payment proofs will appear here.");

  document.querySelectorAll("[data-wdpaid]").forEach(b => b.onclick = async () => {
    const w = withdrawals.find(x=>x.id===b.dataset.wdpaid);
    const tid = $("tid-"+w.id).value.trim();
    if (!tid) return showErr("Please enter the transaction ID.");
    b.disabled = true;
    try {
      let proofImage = "";
      const file = $("proof-"+w.id).files[0];
      if (file) proofImage = await compressImage(file);
      await updateDoc(doc(db,"mep_withdrawals",w.id), {
        status: "paid", transactionId: tid, proofImage, paidAt: serverTimestamp()
      });
      showOk("Withdrawal marked as paid. The partner can now see the payment proof.");
      await loadAll();
    } catch(e){ showErr(e.message); b.disabled = false; }
  });
  document.querySelectorAll("[data-wdreject]").forEach(b => b.onclick = async () => {
    const w = withdrawals.find(x=>x.id===b.dataset.wdreject);
    const reason = prompt("Enter the reason for rejection:");
    if (reason === null) return;
    b.disabled = true;
    try {
      await runTransaction(db, async tx => {
        const wref = doc(db,"mep_withdrawals",w.id);
        const wsnap = await tx.get(wref);
        if (wsnap.data().status !== "pending") throw new Error("This withdrawal has already been processed.");
        tx.update(wref, { status:"rejected", rejectReason: reason });
        tx.update(doc(db,"mep_users",w.uid), { balance: increment(Number(w.amount||0)) });
      });
      showOk("Withdrawal rejected. The amount has been returned to the partner balance.");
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
    return showErr("Commission percentage must be between 0 and 100.");
  try {
    await setDoc(doc(db,"mep_settings","commission"), { websitePct, tradebullPct });
    settings = { websitePct, tradebullPct };
    showOk("Commission settings saved.");
  } catch(e){ showErr(e.message); }
};
