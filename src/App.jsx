import React, { useState, useMemo, useEffect } from "react";
import { initializeApp } from "firebase/app";
import {
  getFirestore, collection, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc
} from "firebase/firestore";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from "recharts";

// ── Firebase ──────────────────────────────────────────────
const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
};
const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);

// ── Constantes ────────────────────────────────────────────
const AREAS    = ["Taller","Cultivo","Costos","CT&A","Maquinaria","Aplicaciones","Semilleros","Drenajes","Vías","Administración","Gerencia"];
const ESTADOS  = ["No iniciada","En proceso","En espera","Atrasada","Finalizada","Cancelada"];
const FINCAS   = ["Finca A","Finca B","Finca C","Distrito Norte","Distrito Sur","General"];
const URGENCIAS= ["Crítica","Alta","Media","Baja"];

const today = new Date(); today.setHours(0,0,0,0);
const getDias     = fl => fl ? Math.ceil((new Date(fl) - today) / 86400000) : 99;
const getUrgencia = (dias, estado) => {
  if (["Finalizada","Cancelada"].includes(estado)) return "—";
  if (dias < 0) return "Crítica"; if (dias <= 2) return "Crítica";
  if (dias <= 5) return "Alta";   if (dias <= 10) return "Media"; return "Baja";
};
const getEC = t => {
  if (["Finalizada","Cancelada"].includes(t.estado)) return t.estado;
  if (t.fechaLimite && getDias(t.fechaLimite) < 0) return "Atrasada";
  return t.estado;
};
const proc = t => { const d=getDias(t.fechaLimite), ec=getEC(t); return {...t,diasRestantes:d,estadoCalc:ec,urgencia:getUrgencia(d,ec)}; };

// ── Colores ───────────────────────────────────────────────
const C = { bg:"#0d1117",card:"#161b22",border:"#21262d",green:"#3fb950",greenDim:"#196c2e",text:"#e6edf3",muted:"#8b949e",red:"#f85149",amber:"#d29922",blue:"#58a6ff",purple:"#bc8cff" };
const EC_C = {"No iniciada":"#8b949e","En proceso":"#d29922","En espera":"#58a6ff","Atrasada":"#f85149","Finalizada":"#3fb950","Cancelada":"#444c56"};
const UC   = {"Crítica":"#f85149","Alta":"#f97316","Media":"#eab308","Baja":"#3fb950","—":"#8b949e"};
const RBG  = {"Atrasada":"rgba(248,81,73,0.07)","Finalizada":"rgba(63,185,80,0.07)","En proceso":"rgba(210,153,34,0.07)","En espera":"rgba(88,166,255,0.07)"};

const blank = () => ({id:"",area:"Taller",nombre:"",descripcion:"",responsable:"",solicitante:"",finca:"General",fechaCreacion:new Date().toISOString().slice(0,10),fechaLimite:"",avance:0,importancia:"Media",impacto:"",observaciones:"",proximoPaso:"",fechaCierre:"",evidencia:"",comentarios:"",estado:"No iniciada"});

// ── Sub-componentes ───────────────────────────────────────
const Bdg = ({label,color}) => <span style={{background:`${color}22`,color,border:`1px solid ${color}44`,borderRadius:4,padding:"2px 8px",fontSize:11,fontWeight:500,whiteSpace:"nowrap"}}>{label}</span>;
const Prg = ({pct}) => <div style={{width:72}}><div style={{height:5,background:"#21262d",borderRadius:3,overflow:"hidden"}}><div style={{width:`${pct}%`,height:"100%",background:pct>=80?C.green:pct>=40?C.amber:C.red,transition:"width 0.3s"}}/></div><div style={{color:C.muted,fontSize:10,marginTop:2,textAlign:"right"}}>{pct}%</div></div>;
const TT  = (p) => <Tooltip contentStyle={{background:C.card,border:`1px solid ${C.border}`,color:C.text,fontSize:11}} {...p}/>;

// ── Componente principal ──────────────────────────────────
export default function App() {
  const [raw,     setRaw]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState("table");
  const [modal,   setModal]   = useState(false);
  const [editId,  setEditId]  = useState(null); // Firestore doc ID
  const [form,    setForm]    = useState(blank());
  const [formErr, setFormErr] = useState("");
  const [exp,     setExp]     = useState(null);
  const [fil,     setFil]     = useState({area:"",estado:"",urgencia:"",finca:"",q:""});
  const [sortBy,  setSort]    = useState("fechaLimite");

  // ── Escucha en tiempo real ──────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "tareas"), snap => {
      setRaw(snap.docs.map(d => ({ ...d.data(), _docId: d.id })));
      setLoading(false);
    }, err => { console.error(err); setLoading(false); });
    return unsub;
  }, []);

  // ── Datos procesados ────────────────────────────────────
  const tasks = useMemo(() => raw.map(proc), [raw]);

  const filtered = useMemo(() => {
    let r = tasks;
    if (fil.area)    r = r.filter(t => t.area === fil.area);
    if (fil.estado)  r = r.filter(t => t.estadoCalc === fil.estado);
    if (fil.urgencia)r = r.filter(t => t.urgencia === fil.urgencia);
    if (fil.finca)   r = r.filter(t => t.finca === fil.finca);
    if (fil.q)       r = r.filter(t => `${t.nombre} ${t.descripcion} ${t.responsable}`.toLowerCase().includes(fil.q.toLowerCase()));
    return [...r].sort((a,b) => {
      if (sortBy==="fechaLimite") return new Date(a.fechaLimite||"9999")-new Date(b.fechaLimite||"9999");
      if (sortBy==="urgencia")   return ["Crítica","Alta","Media","Baja","—"].indexOf(a.urgencia)-["Crítica","Alta","Media","Baja","—"].indexOf(b.urgencia);
      if (sortBy==="avance")     return a.avance-b.avance;
      return 0;
    });
  }, [tasks, fil, sortBy]);

  const kpis = useMemo(() => {
    const open = tasks.filter(t => !["Finalizada","Cancelada"].includes(t.estadoCalc));
    const aC={}, rC={};
    open.forEach(t => { aC[t.area]=(aC[t.area]||0)+1; rC[t.responsable]=(rC[t.responsable]||0)+1; });
    const topArea = Object.entries(aC).sort((a,b)=>b[1]-a[1])[0]?.[0]||"N/A";
    const topResp = Object.entries(rC).sort((a,b)=>b[1]-a[1])[0]?.[0]||"N/A";
    const fin = tasks.filter(t => t.estadoCalc==="Finalizada").length;
    return { total:tasks.length, fin, criticas:tasks.filter(t=>t.urgencia==="Crítica"&&!["Finalizada","Cancelada"].includes(t.estadoCalc)).length, atrasadas:tasks.filter(t=>t.estadoCalc==="Atrasada").length, enProceso:tasks.filter(t=>t.estadoCalc==="En proceso").length, cumplimiento:tasks.length?Math.round(fin/tasks.length*100):0, topArea, topResp };
  }, [tasks]);

  const charts = useMemo(() => {
    const aC={},sC={},uC={},aSum={},aCnt={},rC={};
    tasks.forEach(t => {
      aC[t.area]=(aC[t.area]||0)+1; sC[t.estadoCalc]=(sC[t.estadoCalc]||0)+1;
      if (!["Finalizada","Cancelada"].includes(t.estadoCalc)) uC[t.urgencia]=(uC[t.urgencia]||0)+1;
      aSum[t.area]=(aSum[t.area]||0)+t.avance; aCnt[t.area]=(aCnt[t.area]||0)+1;
    });
    tasks.filter(t=>!["Finalizada","Cancelada"].includes(t.estadoCalc)).forEach(t => rC[t.responsable]=(rC[t.responsable]||0)+1);
    return {
      area:    Object.entries(aC).map(([n,v])=>({n,v})),
      status:  Object.entries(sC).map(([n,v])=>({n,v,c:EC_C[n]})),
      urg:     Object.entries(uC).map(([n,v])=>({n,v,c:UC[n]})),
      avance:  Object.entries(aSum).map(([n,s])=>({n,avg:Math.round(s/aCnt[n])})),
      venc:    [{n:"Atrasadas",v:tasks.filter(t=>t.estadoCalc==="Atrasada").length,c:C.red},{n:"En tiempo",v:tasks.filter(t=>!["Atrasada","Finalizada","Cancelada"].includes(t.estadoCalc)).length,c:C.amber},{n:"Finalizadas",v:tasks.filter(t=>t.estadoCalc==="Finalizada").length,c:C.green}],
      ranking: Object.entries(rC).sort((a,b)=>b[1]-a[1]).map(([name,count])=>({name,count})),
    };
  }, [tasks]);

  const kanban = useMemo(() => {
    const g={}; ESTADOS.forEach(e=>g[e]=[]); filtered.forEach(t=>{if(g[t.estadoCalc])g[t.estadoCalc].push(t);}); return g;
  }, [filtered]);

  // ── CRUD con Firestore ───────────────────────────────────
  const saveTask = async () => {
    if (!form.nombre.trim() || !form.fechaLimite) { setFormErr("⚠️ Nombre y fecha límite son requeridos."); return; }
    setFormErr("");
    const { _docId, ...data } = form;
    try {
      if (editId) {
        await updateDoc(doc(db, "tareas", editId), data);
      } else {
        await addDoc(collection(db, "tareas"), { ...data, id: `T${String(Date.now()).slice(-4)}` });
      }
      closeModal();
    } catch (e) { setFormErr("❌ Error al guardar. Revisa la conexión."); }
  };

  const closeModal = () => { setModal(false); setEditId(null); setForm(blank()); setFormErr(""); };
  const openEdit   = t  => { setForm({...t}); setEditId(t._docId); setModal(true); };

  const delTask = async docId => {
    if (window.confirm("¿Eliminar esta tarea?")) {
      await deleteDoc(doc(db, "tareas", docId));
    }
  };

  const exportCSV = () => {
    const h = ["ID","Área","Nombre","Responsable","Finca","F.Límite","Días","Urgencia","Estado","Avance%"];
    const rows = tasks.map(t=>[t.id,t.area,`"${t.nombre}"`,t.responsable,t.finca,t.fechaLimite,t.diasRestantes,t.urgencia,t.estadoCalc,t.avance]);
    const a = document.createElement("a"); a.href="data:text/csv;charset=utf-8,"+encodeURIComponent([h,...rows].map(r=>r.join(",")).join("\n")); a.download="tareas.csv"; a.click();
  };

  const fF = (k,v) => setFil(p=>({...p,[k]:v}));

  // ── Estilos ───────────────────────────────────────────────
  const inp = {background:"#010409",border:`1px solid ${C.border}`,color:C.text,borderRadius:6,padding:"7px 10px",fontSize:12,width:"100%",boxSizing:"border-box"};
  const sel = {background:"#010409",border:`1px solid ${C.border}`,color:C.text,borderRadius:6,padding:"6px 10px",fontSize:12};
  const btn = (bg,p="7px 14px") => ({background:bg,color:"#fff",border:"none",borderRadius:6,padding:p,cursor:"pointer",fontSize:12,fontWeight:500});
  const crd = {background:C.card,border:`1px solid ${C.border}`,borderRadius:8,padding:"14px 16px"};
  const TH  = {background:"#010409",color:C.muted,padding:"8px 10px",textAlign:"left",borderBottom:`1px solid ${C.border}`,fontSize:11,fontWeight:600,whiteSpace:"nowrap"};
  const TD  = {padding:"8px 10px",borderBottom:`1px solid ${C.border}`,fontSize:12,verticalAlign:"middle"};

  if (loading) return (
    <div style={{background:C.bg,minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",color:C.green,fontSize:16,fontFamily:"system-ui,sans-serif"}}>
      🌿 Cargando tareas...
    </div>
  );

  return (
    <div style={{background:C.bg,minHeight:"100vh",color:C.text,fontFamily:"system-ui,sans-serif",fontSize:13}}>

      {/* HEADER */}
      <div style={{background:C.card,borderBottom:`1px solid ${C.border}`,padding:"14px 20px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10}}>
          <div>
            <div style={{fontSize:17,fontWeight:700,color:C.green}}>🌿 Programador Integral de Tareas Agrícolas</div>
            <div style={{color:C.muted,fontSize:11,marginTop:2}}>Taller · Cultivo · Costos · CT&A · Maquinaria</div>
          </div>
          <div style={{display:"flex",gap:8}}>
            <button style={btn(C.greenDim)} onClick={()=>setModal(true)}>+ Nueva tarea</button>
            <button style={btn("#1c2128")} onClick={exportCSV}>↓ CSV</button>
          </div>
        </div>
      </div>

      {/* NAV */}
      <div style={{display:"flex",gap:4,padding:"10px 20px",background:C.card,borderBottom:`1px solid ${C.border}`}}>
        {[["table","📋 Tabla"],["kanban","🗂 Kanban"],["charts","📊 Gráficas"],["analysis","🔍 Análisis"]].map(([v,l])=>(
          <button key={v} onClick={()=>setTab(v)} style={{background:tab===v?C.greenDim:"transparent",color:tab===v?C.text:C.muted,border:`1px solid ${tab===v?C.green:C.border}`,borderRadius:6,padding:"6px 14px",cursor:"pointer",fontSize:12,fontWeight:tab===v?600:400}}>{l}</button>
        ))}
      </div>

      {/* KPIs */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(135px,1fr))",gap:10,padding:"14px 20px"}}>
        {[["📌","Total",kpis.total,C.border],["🔴","Críticas",kpis.criticas,kpis.criticas>0?C.red:C.border],["⚠️","Atrasadas",kpis.atrasadas,kpis.atrasadas>0?C.red:C.border],["🔄","En proceso",kpis.enProceso,C.amber],["✅","Finalizadas",kpis.fin,C.green],["🎯","Cumplimiento",`${kpis.cumplimiento}%`,kpis.cumplimiento>=70?C.green:C.red],["🏭","Área + carga",kpis.topArea,C.blue],["👤","Resp. + carga",kpis.topResp.split(" ")[0],C.amber]].map(([ico,lbl,val,col])=>(
          <div key={lbl} style={{...crd,border:`1px solid ${col===C.border?C.border:col+"44"}`}}>
            <div>{ico}</div>
            <div style={{fontSize:20,fontWeight:700,color:col===C.border?C.text:col,marginTop:2,lineHeight:1.1}}>{val}</div>
            <div style={{color:C.muted,fontSize:10,marginTop:4}}>{lbl}</div>
          </div>
        ))}
      </div>

      {/* ALERT */}
      {(kpis.criticas>0||kpis.atrasadas>0)&&<div style={{margin:"0 20px 10px",background:"rgba(248,81,73,0.1)",border:`1px solid rgba(248,81,73,0.3)`,borderRadius:8,padding:"9px 14px",fontSize:12,color:C.red}}>⚡ {kpis.criticas>0&&`${kpis.criticas} tarea(s) crítica(s) requieren atención inmediata. `}{kpis.atrasadas>0&&`${kpis.atrasadas} tarea(s) vencida(s) sin cerrar.`}</div>}

      {/* FILTROS */}
      <div style={{padding:"0 20px 14px"}}>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
          <input style={{...sel,flex:1,minWidth:140}} placeholder="🔍 Buscar tarea, responsable..." value={fil.q} onChange={e=>fF("q",e.target.value)}/>
          <select style={sel} value={fil.area}    onChange={e=>fF("area",e.target.value)}><option value="">Todas las áreas</option>{AREAS.map(a=><option key={a}>{a}</option>)}</select>
          <select style={sel} value={fil.estado}  onChange={e=>fF("estado",e.target.value)}><option value="">Todos los estados</option>{ESTADOS.map(a=><option key={a}>{a}</option>)}</select>
          <select style={sel} value={fil.urgencia}onChange={e=>fF("urgencia",e.target.value)}><option value="">Toda urgencia</option>{URGENCIAS.map(a=><option key={a}>{a}</option>)}</select>
          <select style={sel} value={fil.finca}   onChange={e=>fF("finca",e.target.value)}><option value="">Todas las fincas</option>{[...new Set(raw.map(t=>t.finca))].map(a=><option key={a}>{a}</option>)}</select>
          <select style={sel} value={sortBy} onChange={e=>setSort(e.target.value)}><option value="fechaLimite">↑ Fecha</option><option value="urgencia">↑ Urgencia</option><option value="avance">↑ Avance</option></select>
          <button style={btn("#21262d","6px 12px")} onClick={()=>setFil({area:"",estado:"",urgencia:"",finca:"",q:""})}>✕ Limpiar</button>
        </div>
      </div>

      <div style={{padding:"0 20px 30px"}}>

        {/* TABLA */}
        {tab==="table"&&<div style={{overflowX:"auto",borderRadius:8,border:`1px solid ${C.border}`}}>
          <table style={{width:"100%",borderCollapse:"collapse"}}>
            <thead><tr>{["ID","Área","Tarea","Responsable","Finca","Vence","Días","Urgencia","Estado","Avance","Acciones"].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {filtered.length===0&&<tr><td colSpan={11} style={{...TD,textAlign:"center",color:C.muted,padding:30}}>No hay tareas. Crea la primera con "+ Nueva tarea".</td></tr>}
              {filtered.map(t=>(
                <React.Fragment key={t._docId||t.id}>
                  <tr style={{background:RBG[t.estadoCalc]||"transparent",cursor:"pointer"}} onClick={()=>setExp(exp===t._docId?null:t._docId)}>
                    <td style={TD}><span style={{color:C.muted,fontFamily:"monospace",fontSize:10}}>{t.id}</span></td>
                    <td style={TD}><Bdg label={t.area} color={C.green}/></td>
                    <td style={{...TD,maxWidth:180}}>
                      <div style={{fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.nombre}</div>
                      {t.urgencia==="Crítica"&&!["Finalizada","Cancelada"].includes(t.estadoCalc)&&<span style={{color:C.red,fontSize:10}}>⚡ CRÍTICA</span>}
                    </td>
                    <td style={TD}>{t.responsable}</td>
                    <td style={TD}><span style={{color:C.muted,fontSize:11}}>{t.finca}</span></td>
                    <td style={TD}><span style={{color:C.muted,fontSize:11}}>{t.fechaLimite}</span></td>
                    <td style={{...TD,color:t.diasRestantes<0?C.red:t.diasRestantes<=5?C.amber:C.text,fontWeight:600}}>{t.diasRestantes<0?`${Math.abs(t.diasRestantes)}d atrás`:t.diasRestantes===0?"Hoy":`${t.diasRestantes}d`}</td>
                    <td style={TD}><Bdg label={t.urgencia} color={UC[t.urgencia]}/></td>
                    <td style={TD}><Bdg label={t.estadoCalc} color={EC_C[t.estadoCalc]}/></td>
                    <td style={TD}><Prg pct={t.avance}/></td>
                    <td style={TD} onClick={e=>e.stopPropagation()}>
                      <div style={{display:"flex",gap:4}}>
                        <button style={btn(C.greenDim,"4px 8px")} onClick={()=>openEdit(t)}>✏️</button>
                        <button style={btn("#6e1c1c","4px 8px")} onClick={()=>delTask(t._docId)}>🗑</button>
                      </div>
                    </td>
                  </tr>
                  {exp===t._docId&&<tr key={`${t._docId}x`}><td colSpan={11} style={{...TD,padding:"12px 20px",background:"#010409"}}>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:12}}>
                      {[["Descripción",t.descripcion],["Impacto esperado",t.impacto],["Observaciones",t.observaciones],["Próximo paso",t.proximoPaso],["Comentarios",t.comentarios],["Evidencia",t.evidencia],["Solicitante",t.solicitante],["Importancia",t.importancia]].filter(([,v])=>v).map(([l,v])=>(
                        <div key={l}><div style={{color:C.muted,fontSize:10,marginBottom:3}}>{l}</div><div style={{fontSize:12,lineHeight:1.5}}>{v}</div></div>
                      ))}
                    </div>
                  </td></tr>}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>}

        {/* KANBAN */}
        {tab==="kanban"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(185px,1fr))",gap:12}}>
          {ESTADOS.map(est=>(
            <div key={est} style={{...crd,minHeight:180}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                <Bdg label={est} color={EC_C[est]}/><span style={{color:C.muted,fontSize:11}}>{kanban[est]?.length||0}</span>
              </div>
              {(kanban[est]||[]).map(t=>(
                <div key={t._docId} onClick={()=>openEdit(t)} style={{background:`${EC_C[t.estadoCalc]}12`,border:`1px solid ${EC_C[t.estadoCalc]}33`,borderRadius:6,padding:"9px 10px",marginBottom:8,cursor:"pointer"}}>
                  <div style={{fontWeight:500,fontSize:12,marginBottom:4,lineHeight:1.3}}>{t.nombre}</div>
                  <div style={{color:C.muted,fontSize:11,marginBottom:6}}>{t.area} · {t.responsable.split(" ")[0]}</div>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <Bdg label={t.urgencia} color={UC[t.urgencia]}/><span style={{color:C.muted,fontSize:10}}>{t.avance}%</span>
                  </div>
                  <div style={{height:4,background:"#21262d",borderRadius:2,marginTop:6,overflow:"hidden"}}><div style={{width:`${t.avance}%`,height:"100%",background:t.avance>=80?C.green:t.avance>=40?C.amber:C.red}}/></div>
                </div>
              ))}
            </div>
          ))}
        </div>}

        {/* GRÁFICAS */}
        {tab==="charts"&&<div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14}}>
            <div style={crd}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:10}}>Tareas por área</div>
              <ResponsiveContainer width="100%" height={200}><BarChart data={charts.area} margin={{left:-15,bottom:28}}><CartesianGrid strokeDasharray="3 3" stroke={C.border}/><XAxis dataKey="n" tick={{fill:C.muted,fontSize:9}} angle={-35} textAnchor="end"/><YAxis tick={{fill:C.muted,fontSize:10}}/><TT/><Bar dataKey="v" name="Tareas" fill={C.green} radius={[3,3,0,0]}/></BarChart></ResponsiveContainer>
            </div>
            <div style={crd}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:10}}>Tareas por estado</div>
              <ResponsiveContainer width="100%" height={200}><PieChart><Pie data={charts.status} dataKey="v" nameKey="n" cx="50%" cy="50%" outerRadius={70} label={({n,v})=>`${n}:${v}`} labelLine={{stroke:C.muted,strokeWidth:0.5}} fontSize={9}>{charts.status.map((e,i)=><Cell key={i} fill={e.c}/>)}</Pie><TT formatter={(v,n,p)=>[v,p.payload.n]}/></PieChart></ResponsiveContainer>
            </div>
            <div style={crd}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:10}}>Urgencia — tareas abiertas</div>
              <ResponsiveContainer width="100%" height={200}><PieChart><Pie data={charts.urg} dataKey="v" nameKey="n" cx="50%" cy="50%" outerRadius={70} label={({n,v})=>`${n}:${v}`} labelLine={{stroke:C.muted,strokeWidth:0.5}} fontSize={9}>{charts.urg.map((e,i)=><Cell key={i} fill={e.c}/>)}</Pie><TT formatter={(v,n,p)=>[v,p.payload.n]}/></PieChart></ResponsiveContainer>
            </div>
            <div style={crd}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:10}}>Avance promedio por área (%)</div>
              <ResponsiveContainer width="100%" height={200}><BarChart data={charts.avance} margin={{left:-15,bottom:28}}><CartesianGrid strokeDasharray="3 3" stroke={C.border}/><XAxis dataKey="n" tick={{fill:C.muted,fontSize:9}} angle={-35} textAnchor="end"/><YAxis tick={{fill:C.muted,fontSize:10}} domain={[0,100]}/><TT formatter={v=>`${v}%`}/><Bar dataKey="avg" name="Avance" fill={C.blue} radius={[3,3,0,0]}/></BarChart></ResponsiveContainer>
            </div>
          </div>
          <div style={{...crd,marginBottom:14}}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:10}}>Atrasadas vs en tiempo vs finalizadas</div>
            <ResponsiveContainer width="100%" height={130}><BarChart data={charts.venc} layout="vertical" margin={{left:10,right:20}}><CartesianGrid strokeDasharray="3 3" stroke={C.border}/><XAxis type="number" tick={{fill:C.muted,fontSize:10}}/><YAxis type="category" dataKey="n" tick={{fill:C.muted,fontSize:11}} width={72}/><TT/><Bar dataKey="v" name="Tareas" radius={[0,3,3,0]}>{charts.venc.map((e,i)=><Cell key={i} fill={e.c}/>)}</Bar></BarChart></ResponsiveContainer>
          </div>
          <div style={crd}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:14}}>Ranking — responsables con más tareas abiertas</div>
            {charts.ranking.map((r,i)=>(
              <div key={r.name} style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
                <span style={{color:C.muted,width:16,fontSize:11}}>{i+1}</span>
                <span style={{fontSize:12,width:130,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{r.name}</span>
                <div style={{flex:1,background:"#21262d",borderRadius:3,height:14,overflow:"hidden"}}><div style={{width:`${r.count/(charts.ranking[0]?.count||1)*100}%`,height:"100%",background:[C.red,C.amber,C.blue,C.green,C.purple][i%5]}}/></div>
                <span style={{color:C.muted,fontSize:11,width:12,textAlign:"right"}}>{r.count}</span>
              </div>
            ))}
          </div>
        </div>}

        {/* ANÁLISIS */}
        {tab==="analysis"&&<div>
          <div style={{...crd,borderColor:C.green,marginBottom:14}}>
            <div style={{fontSize:14,fontWeight:700,color:C.green,marginBottom:16}}>🔍 Análisis Ejecutivo Automático</div>
            {[
              ["📊 Cumplimiento general",`El cumplimiento actual es del ${kpis.cumplimiento}%. ${kpis.cumplimiento>=70?"Rendimiento aceptable. Mantener el ritmo de cierre.":"Se necesita acelerar el cierre de tareas para mejorar el indicador."}`],
              ["🏭 Área con mayor carga",`El área con mayor número de tareas pendientes es ${kpis.topArea}. Se recomienda revisar capacidad operativa.`],
              ["👤 Responsable con mayor carga",`${kpis.topResp} tiene el mayor número de tareas abiertas. Considerar redistribuir carga.`],
              ["⚡ Tareas críticas",kpis.criticas>0?`Hay ${kpis.criticas} tarea(s) crítica(s) que requieren atención inmediata.`:"No se registran tareas críticas en este momento. ✅"],
              ["🚨 Tareas vencidas",kpis.atrasadas>0?`Se detectan ${kpis.atrasadas} tarea(s) vencida(s). Renegociar fechas o escalar a gerencia.`:"No hay tareas vencidas. ✅"],
              ["📌 Recomendación","Priorizar intervención en tareas atrasadas y críticas. Revisar semanalmente el avance por área y ajustar recursos."],
            ].map(([t,v])=>(
              <div key={t} style={{borderLeft:`3px solid ${C.green}`,paddingLeft:14,marginBottom:14}}>
                <div style={{fontWeight:600,fontSize:12,marginBottom:4}}>{t}</div>
                <div style={{color:C.muted,fontSize:12,lineHeight:1.6}}>{v}</div>
              </div>
            ))}
          </div>
          <div style={crd}><div style={{color:C.muted,fontSize:11,fontWeight:600,marginBottom:14}}>📈 Indicadores de desempeño</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",gap:10}}>
              {[["Cumplimiento",`${kpis.cumplimiento}%`,kpis.cumplimiento>=70?C.green:C.red],["Tareas cerradas",`${kpis.fin} / ${kpis.total}`,C.text],["Tasa de retraso",`${kpis.total?Math.round(kpis.atrasadas/kpis.total*100):0}%`,kpis.atrasadas>0?C.red:C.green],["Críticas abiertas",`${kpis.criticas}`,kpis.criticas>0?C.red:C.green],["En proceso",`${kpis.enProceso}`,C.amber],["Áreas activas",`${new Set(tasks.filter(t=>t.estadoCalc!=="Cancelada").map(t=>t.area)).size}`,C.blue]].map(([l,v,col])=>(
                <div key={l} style={{background:"#010409",border:`1px solid ${C.border}`,borderRadius:6,padding:"10px 12px"}}>
                  <div style={{color:C.muted,fontSize:10,marginBottom:4}}>{l}</div>
                  <div style={{fontSize:22,fontWeight:700,color:col}}>{v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>}
      </div>

      {/* MODAL */}
      {modal&&<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.78)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:200,padding:16}} onClick={e=>{if(e.target===e.currentTarget)closeModal();}}>
        <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:10,width:"100%",maxWidth:680,maxHeight:"90vh",overflowY:"auto",padding:24}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
            <div style={{fontSize:15,fontWeight:700,color:C.green}}>{editId?"✏️ Editar tarea":"➕ Nueva tarea"}</div>
            <button onClick={closeModal} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:18,lineHeight:1}}>✕</button>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
            {[["Nombre de la tarea *","nombre","text"],["Área","area","select",AREAS],["Responsable directo","responsable","text"],["Persona que solicita","solicitante","text"],["Finca / Distrito","finca","select",FINCAS],["Estado","estado","select",ESTADOS],["Importancia","importancia","select",["Alta","Media","Baja"]],["Fecha límite *","fechaLimite","date"],["Avance (%)","avance","number"],["Fecha de creación","fechaCreacion","date"]].map(([label,key,type,opts])=>(
              <div key={key}>
                <div style={{color:C.muted,fontSize:10,marginBottom:4}}>{label}</div>
                {type==="select"
                  ? <select style={inp} value={form[key]} onChange={e=>setForm(p=>({...p,[key]:e.target.value}))}>{opts.map(o=><option key={o}>{o}</option>)}</select>
                  : <input style={inp} type={type} value={form[key]} min={type==="number"?0:undefined} max={type==="number"?100:undefined} onChange={e=>setForm(p=>({...p,[key]:type==="number"?+e.target.value:e.target.value}))}/>
                }
              </div>
            ))}
          </div>
          {[["Descripción","descripcion"],["Impacto esperado","impacto"],["Próximo paso","proximoPaso"],["Observaciones","observaciones"],["Comentarios de seguimiento","comentarios"],["Evidencia / Soporte","evidencia"]].map(([l,k])=>(
            <div key={k} style={{marginBottom:10}}>
              <div style={{color:C.muted,fontSize:10,marginBottom:4}}>{l}</div>
              <textarea style={{...inp,height:52,resize:"vertical"}} value={form[k]} onChange={e=>setForm(p=>({...p,[k]:e.target.value}))}/>
            </div>
          ))}
          <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:16,alignItems:"center"}}>
            {formErr&&<span style={{color:C.red,fontSize:12,flex:1}}>{formErr}</span>}
            <button style={btn("#21262d")} onClick={closeModal}>Cancelar</button>
            <button style={btn(C.greenDim)} onClick={saveTask}>💾 Guardar tarea</button>
          </div>
        </div>
      </div>}
    </div>
  );
}