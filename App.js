import { useState, useMemo, useEffect } from "react";
import { db } from "./firebase";
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc } from "firebase/firestore";

const MEMBERS = ["Benni", "Fabi", "Alex"];
const MEMBER_COLORS = { Benni: "#c8f03c", Fabi: "#3cd4f0", Alex: "#f03ca0" };
const CATEGORIES = {
  income:  ["Client Payment", "Retainer", "One-Time Project", "Other Income"],
  expense: ["Equipment", "Software/Tools", "Travel", "Accommodation", "Food", "Marketing", "Legal/Admin", "Other Expense"],
};
const formatEUR = (n) => `€${Number(n).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function calcSettlements(entries) {
  const balance = { Benni: 0, Fabi: 0, Alex: 0 };
  entries.filter(e => e.type === "expense").forEach(e => {
    const sw = e.splitWith || [];
    if (!sw.length) return;
    const share = Number(e.amount) / sw.length;
    balance[e.paidBy] = (balance[e.paidBy] || 0) + Number(e.amount);
    sw.forEach(p => { balance[p] = (balance[p] || 0) - share; });
  });
  const creditors = [], debtors = [];
  Object.entries(balance).forEach(([name, bal]) => {
    if (bal > 0.01) creditors.push({ name, amount: bal });
    else if (bal < -0.01) debtors.push({ name, amount: -bal });
  });
  const settlements = [];
  const c = creditors.map(x => ({ ...x })), d = debtors.map(x => ({ ...x }));
  let ci = 0, di = 0;
  while (ci < c.length && di < d.length) {
    const amount = Math.min(c[ci].amount, d[di].amount);
    if (amount > 0.01) settlements.push({ from: d[di].name, to: c[ci].name, amount });
    c[ci].amount -= amount; d[di].amount -= amount;
    if (c[ci].amount < 0.01) ci++;
    if (d[di].amount < 0.01) di++;
  }
  return { settlements, balance };
}

const EMPTY_FORM = {
  type: "expense", category: "Equipment", description: "",
  amount: "", date: new Date().toISOString().slice(0, 10),
  paidBy: "Benni", splitWith: ["Benni", "Fabi", "Alex"]
};

export default function App() {
  const [entries, setEntries]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [filter, setFilter]       = useState("all");
  const [showForm, setShowForm]   = useState(false);
  const [editId, setEditId]       = useState(null);
  const [activeTab, setActiveTab] = useState("transactions");
  const [saving, setSaving]       = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "entries"), (snap) => {
      setEntries(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const totals = useMemo(() => {
    const income  = entries.filter(e => e.type === "income").reduce((s, e) => s + Number(e.amount), 0);
    const expense = entries.filter(e => e.type === "expense").reduce((s, e) => s + Number(e.amount), 0);
    return { income, expense, net: income - expense };
  }, [entries]);

  const memberStats = useMemo(() => MEMBERS.map(m => {
    const paid  = entries.filter(e => e.type === "expense" && e.paidBy === m).reduce((s, e) => s + Number(e.amount), 0);
    const share = entries.filter(e => e.type === "expense" && (e.splitWith||[]).includes(m)).reduce((s, e) => s + Number(e.amount) / ((e.splitWith||[m]).length), 0);
    return { name: m, paid, share, net: paid - share };
  }), [entries]);

  const { settlements, balance } = useMemo(() => calcSettlements(entries), [entries]);

  const filtered = useMemo(() => {
    const list = filter === "all" ? [...entries] : entries.filter(e => e.type === filter);
    return list.sort((a, b) => (b.date||"").localeCompare(a.date||""));
  }, [entries, filter]);

  const handleSubmit = async () => {
    if (!form.description || !form.amount || !form.date) return;
    setSaving(true);
    const payload = { ...form, amount: Number(form.amount) };
    if (editId) {
      await updateDoc(doc(db, "entries", editId), payload);
      setEditId(null);
    } else {
      await addDoc(collection(db, "entries"), payload);
    }
    setForm(EMPTY_FORM);
    setShowForm(false);
    setSaving(false);
  };

  const handleEdit   = (entry) => { setForm({ ...entry, amount: String(entry.amount) }); setEditId(entry.id); setShowForm(true); };
  const handleDelete = async (id) => { await deleteDoc(doc(db, "entries", id)); };
  const handleTypeChange = (type) => setForm(f => ({ ...f, type, category: CATEGORIES[type][0] }));
  const toggleSplit  = (m) => setForm(f => ({ ...f, splitWith: f.splitWith.includes(m) ? f.splitWith.filter(x => x !== m) : [...f.splitWith, m] }));

  return (
    <div style={{ fontFamily:"'DM Mono','Courier New',monospace", background:"#0a0a0a", minHeight:"100vh", color:"#e8e8e0" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Bebas+Neue&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#111}::-webkit-scrollbar-thumb{background:#333}
        .btn{cursor:pointer;border:none;font-family:'DM Mono',monospace;transition:all .15s;}
        .btn-primary{background:#c8f03c;color:#0a0a0a;padding:10px 22px;font-size:12px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;}
        .btn-primary:hover{background:#d9ff4a;} .btn-primary:disabled{opacity:.5;cursor:not-allowed;}
        .btn-ghost{background:transparent;color:#888;padding:8px 16px;font-size:11px;border:1px solid #222;letter-spacing:.06em;}
        .btn-ghost:hover{border-color:#555;color:#ccc;} .btn-ghost.active{border-color:#c8f03c;color:#c8f03c;}
        .btn-tab{background:transparent;color:#555;padding:10px 20px;font-size:11px;border:none;border-bottom:2px solid transparent;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;font-family:'DM Mono',monospace;transition:all .15s;}
        .btn-tab.active{color:#c8f03c;border-bottom-color:#c8f03c;} .btn-tab:hover{color:#aaa;}
        .btn-danger{background:transparent;color:#e05555;padding:4px 10px;font-size:10px;border:1px solid #3a1a1a;cursor:pointer;font-family:'DM Mono',monospace;}
        .btn-danger:hover{background:#2a0a0a;border-color:#e05555;}
        .btn-edit{background:transparent;color:#888;padding:4px 10px;font-size:10px;border:1px solid #222;cursor:pointer;font-family:'DM Mono',monospace;}
        .btn-edit:hover{border-color:#555;color:#ccc;}
        input,select{background:#111;border:1px solid #222;color:#e8e8e0;padding:10px 12px;font-family:'DM Mono',monospace;font-size:12px;width:100%;outline:none;}
        input:focus,select:focus{border-color:#c8f03c;} select option{background:#111;}
        .row-income{border-left:2px solid #c8f03c;} .row-expense{border-left:2px solid #e05555;}
        .tag-income{background:#1a2200;color:#c8f03c;padding:2px 8px;font-size:10px;}
        .tag-expense{background:#220a0a;color:#e05555;padding:2px 8px;font-size:10px;}
        .card{background:#111;border:1px solid #1e1e1e;padding:24px;}
        .fade-in{animation:fadeIn .3s ease;}
        .pulse{animation:pulse 1.5s infinite;}
        @keyframes fadeIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
      `}</style>

      <div style={{ background:"#0d0d0d", borderBottom:"1px solid #1e1e1e", padding:"20px 32px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
        <div style={{ display:"flex", alignItems:"baseline", gap:"12px" }}>
          <span style={{ fontFamily:"'Bebas Neue',sans-serif", fontSize:"28px", letterSpacing:"0.12em", color:"#c8f03c" }}>FRAMEDOC</span>
          <span style={{ fontSize:"10px", color:"#555", letterSpacing:"0.15em", textTransform:"uppercase" }}>Budget Tracker</span>
          {loading
            ? <span className="pulse" style={{ fontSize:"10px", color:"#555" }}>● syncing...</span>
            : <span style={{ fontSize:"10px", color:"#2a5500" }}>● live</span>}
        </div>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); setEditId(null); setForm(EMPTY_FORM); }}>
          {showForm ? "✕ Cancel" : "+ Add Entry"}
        </button>
      </div>

      <div style={{ padding:"32px", maxWidth:"1040px", margin:"0 auto" }}>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:"12px", marginBottom:"24px" }}>
          {[
            { label:"Total Income",   value:totals.income,  color:"#c8f03c", bg:"#1a2200" },
            { label:"Total Expenses", value:totals.expense, color:"#e05555", bg:"#220a0a" },
            { label:"Net Balance",    value:totals.net,     color:totals.net>=0?"#c8f03c":"#e05555", bg:totals.net>=0?"#1a2200":"#220a0a" },
          ].map(c => (
            <div key={c.label} className="card" style={{ background:c.bg, borderColor:c.color+"33" }}>
              <div style={{ fontSize:"10px", color:"#888", letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:"10px" }}>{c.label}</div>
              <div style={{ fontFamily:"'Bebas Neue',sans-serif", fontSize:"32px", color:c.color }}>{formatEUR(c.value)}</div>
            </div>
          ))}
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:"12px", marginBottom:"24px" }}>
          {memberStats.map(m => (
            <div key={m.name} className="card" style={{ borderColor:MEMBER_COLORS[m.name]+"44" }}>
              <div style={{ display:"flex", alignItems:"center", gap:"8px", marginBottom:"14px" }}>
                <div style={{ width:"8px", height:"8px", borderRadius:"50%", background:MEMBER_COLORS[m.name] }} />
                <span style={{ fontSize:"13px", color:MEMBER_COLORS[m.name], fontWeight:"500" }}>{m.name}</span>
              </div>
              {[["Paid",m.paid,"#c8f03c"],["Fair Share",m.share,"#e05555"]].map(([l,v,col])=>(
                <div key={l} style={{ display:"flex", justifyContent:"space-between", fontSize:"11px", marginBottom:"6px" }}>
                  <span style={{ color:"#555" }}>{l}</span><span style={{ color:col }}>{formatEUR(v)}</span>
                </div>
              ))}
              <div style={{ borderTop:"1px solid #1e1e1e", paddingTop:"6px", display:"flex", justifyContent:"space-between", fontSize:"12px" }}>
                <span style={{ color:"#888" }}>Balance</span>
                <span style={{ color:m.net>=0?"#c8f03c":"#e05555", fontWeight:"500" }}>{m.net>=0?"+":""}{formatEUR(m.net)}</span>
              </div>
            </div>
          ))}
        </div>

        {showForm && (
          <div className="card fade-in" style={{ marginBottom:"24px", border:"1px solid #c8f03c33" }}>
            <div style={{ fontSize:"11px", color:"#888", letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:"20px" }}>{editId?"Edit Entry":"New Entry"}</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"12px", marginBottom:"16px" }}>
              <div>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"6px" }}>TYPE</div>
                <div style={{ display:"flex", gap:"8px" }}>
                  {["income","expense"].map(t=>(
                    <button key={t} className={`btn btn-ghost ${form.type===t?"active":""}`} style={{ flex:1 }} onClick={()=>handleTypeChange(t)}>{t.charAt(0).toUpperCase()+t.slice(1)}</button>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"6px" }}>CATEGORY</div>
                <select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}>
                  {CATEGORIES[form.type].map(c=><option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"6px" }}>DESCRIPTION</div>
                <input placeholder="z.B. Kamera-Akku, Airbnb Malta..." value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} />
              </div>
              <div>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"6px" }}>AMOUNT (€)</div>
                <input type="number" placeholder="0.00" value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} />
              </div>
              <div>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"6px" }}>DATE</div>
                <input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} />
              </div>
              <div>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"6px" }}>PAID BY</div>
                <select value={form.paidBy} onChange={e=>setForm(f=>({...f,paidBy:e.target.value}))}>
                  {MEMBERS.map(p=><option key={p}>{p}</option>)}
                </select>
              </div>
            </div>
            {form.type==="expense" && (
              <div style={{ marginBottom:"16px" }}>
                <div style={{ fontSize:"10px", color:"#555", marginBottom:"8px" }}>SPLIT WITH</div>
                <div style={{ display:"flex", gap:"8px" }}>
                  {MEMBERS.map(m=>(
                    <button key={m} className="btn btn-ghost" style={{ borderColor:form.splitWith.includes(m)?MEMBER_COLORS[m]:"#222", color:form.splitWith.includes(m)?MEMBER_COLORS[m]:"#555", padding:"8px 20px" }} onClick={()=>toggleSplit(m)}>{m}</button>
                  ))}
                </div>
                {form.splitWith.length>0 && form.amount && (
                  <div style={{ marginTop:"8px", fontSize:"10px", color:"#555" }}>→ {formatEUR(Number(form.amount)/form.splitWith.length)} pro Person</div>
                )}
              </div>
            )}
            <button className="btn btn-primary" disabled={saving} onClick={handleSubmit}>{saving?"Saving...":editId?"Update":"Add Entry"}</button>
          </div>
        )}

        <div style={{ borderBottom:"1px solid #1e1e1e", display:"flex" }}>
          {[["transactions","Transactions"],["settlements","Settlements 💸"]].map(([k,l])=>(
            <button key={k} className={`btn-tab ${activeTab===k?"active":""}`} onClick={()=>setActiveTab(k)}>{l}</button>
          ))}
        </div>

        {activeTab==="transactions" && (
          <div className="card" style={{ borderTop:"none" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"20px" }}>
              <div style={{ fontSize:"11px", color:"#888", letterSpacing:"0.12em", textTransform:"uppercase" }}>{filtered.length} Entries</div>
              <div style={{ display:"flex", gap:"8px" }}>
                {["all","income","expense"].map(f=>(
                  <button key={f} className={`btn btn-ghost ${filter===f?"active":""}`} onClick={()=>setFilter(f)}>{f.charAt(0).toUpperCase()+f.slice(1)}</button>
                ))}
              </div>
            </div>
            {loading ? (
              <div className="pulse" style={{ textAlign:"center", color:"#444", padding:"40px", fontSize:"12px" }}>CONNECTING TO DATABASE...</div>
            ) : filtered.length===0 ? (
              <div style={{ textAlign:"center", color:"#444", padding:"40px", fontSize:"12px" }}>NO ENTRIES YET — ADD YOUR FIRST TRANSACTION</div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:"8px" }}>
                <div style={{ display:"grid", gridTemplateColumns:"90px 1fr 110px 80px 70px 90px", gap:"12px", padding:"0 12px 8px", borderBottom:"1px solid #1e1e1e" }}>
                  {["Date","Description","Category","Paid By","Type","Amount"].map(h=>(
                    <div key={h} style={{ fontSize:"9px", color:"#444", letterSpacing:"0.14em", textTransform:"uppercase" }}>{h}</div>
                  ))}
                </div>
                {filtered.map(entry=>(
                  <div key={entry.id} className={`row-${entry.type}`} style={{ display:"grid", gridTemplateColumns:"90px 1fr 110px 80px 70px 90px", gap:"12px", padding:"12px", background:"#0d0d0d", alignItems:"center" }}>
                    <div style={{ fontSize:"11px", color:"#666" }}>{entry.date}</div>
                    <div>
                      <div style={{ fontSize:"12px", marginBottom:"4px" }}>{entry.description}</div>
                      {entry.type==="expense" && <div style={{ fontSize:"10px", color:"#444", marginBottom:"4px" }}>Split: {(entry.splitWith||[]).join(", ")}</div>}
                      <div style={{ display:"flex", gap:"6px" }}>
                        <button className="btn btn-edit" onClick={()=>handleEdit(entry)}>edit</button>
                        <button className="btn btn-danger" onClick={()=>handleDelete(entry.id)}>delete</button>
                      </div>
                    </div>
                    <div style={{ fontSize:"11px", color:"#666" }}>{entry.category}</div>
                    <div><span style={{ fontSize:"11px", color:MEMBER_COLORS[entry.paidBy]||"#888" }}>{entry.paidBy}</span></div>
                    <div><span className={`tag-${entry.type}`}>{entry.type}</span></div>
                    <div style={{ fontSize:"13px", fontWeight:"500", color:entry.type==="income"?"#c8f03c":"#e05555", textAlign:"right" }}>
                      {entry.type==="income"?"+":"-"}{formatEUR(entry.amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab==="settlements" && (
          <div className="card fade-in" style={{ borderTop:"none" }}>
            <div style={{ fontSize:"11px", color:"#888", letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:"24px" }}>Wer zahlt wem was?</div>
            {settlements.length===0 ? (
              <div style={{ textAlign:"center", color:"#444", padding:"40px", fontSize:"12px" }}>ALLE QUITT — KEINE OFFENEN SCHULDEN 🎉</div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:"12px", marginBottom:"32px" }}>
                {settlements.map((s,i)=>(
                  <div key={i} style={{ display:"flex", alignItems:"center", gap:"16px", padding:"16px 20px", background:"#0d0d0d", border:"1px solid #1e1e1e" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:"8px" }}>
                      <div style={{ width:"8px", height:"8px", borderRadius:"50%", background:MEMBER_COLORS[s.from] }} />
                      <span style={{ fontSize:"14px", color:MEMBER_COLORS[s.from], fontWeight:"500" }}>{s.from}</span>
                    </div>
                    <span style={{ color:"#444", fontSize:"18px" }}>→</span>
                    <div style={{ display:"flex", alignItems:"center", gap:"8px" }}>
                      <div style={{ width:"8px", height:"8px", borderRadius:"50%", background:MEMBER_COLORS[s.to] }} />
                      <span style={{ fontSize:"14px", color:MEMBER_COLORS[s.to], fontWeight:"500" }}>{s.to}</span>
                    </div>
                    <div style={{ marginLeft:"auto", fontFamily:"'Bebas Neue',sans-serif", fontSize:"22px", color:"#e05555" }}>{formatEUR(s.amount)}</div>
                  </div>
                ))}
              </div>
            )}
            <div style={{ borderTop:"1px solid #1e1e1e", paddingTop:"20px" }}>
              <div style={{ fontSize:"10px", color:"#444", letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:"12px" }}>Detailed Balance</div>
              {MEMBERS.map(m=>(
                <div key={m} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 16px", background:"#0d0d0d", marginBottom:"8px" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:"8px" }}>
                    <div style={{ width:"6px", height:"6px", borderRadius:"50%", background:MEMBER_COLORS[m] }} />
                    <span style={{ fontSize:"12px", color:MEMBER_COLORS[m] }}>{m}</span>
                  </div>
                  <span style={{ fontSize:"12px", color:(balance[m]||0)>=0?"#c8f03c":"#e05555" }}>
                    {(balance[m]||0)>=0?"bekommt ":"schuldet "}<strong>{formatEUR(Math.abs(balance[m]||0))}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop:"24px", textAlign:"center", fontSize:"10px", color:"#333", letterSpacing:"0.1em" }}>
          FRAMEDOC © 2025 — MALTA OPERATIONS — BENNI · FABI · ALEX
        </div>
      </div>
    </div>
  );
}
