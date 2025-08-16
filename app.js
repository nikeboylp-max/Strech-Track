/* StretchTrack – vanilla JS, localStorage */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

const STORAGE_KEY = "stretchtrack.v1";
const todayISO = () => new Date().toISOString().slice(0,10);

const defaultState = () => ({
  users: [], // [{name: "Jana", id: "u1"}, {name: "Petr", id:"u2"}]
  logs: {}   // { "2025-08-16": { u1: {morning:true, evening:false}, u2:{...} } }
});

let state = load();

function load(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {...defaultState(), ...parsed};
  }catch(e){
    console.warn("Load failed, resetting", e);
    return defaultState();
  }
}
function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

/* UI RENDER */
function render(){
  $("#todayLabel").textContent = new Date().toLocaleDateString('cs-CZ', {weekday:'short', day:'2-digit', month:'2-digit'});
  renderUserCards();
  renderCalendar();
}
function renderUserCards(){
  const wrap = $("#userCards");
  wrap.innerHTML = "";
  if(state.users.length === 0){
    const c = document.createElement("div");
    c.className = "card";
    c.innerHTML = `<p class="muted">Nejprve přidej jména uživatelů.</p>
                   <button class="btn" id="primaryAdd">Přidat uživatele</button>`;
    wrap.appendChild(c);
    $("#primaryAdd").addEventListener("click", openUserDialog);
    return;
  }
  state.users.forEach(u => {
    const log = (state.logs[todayISO()] && state.logs[todayISO()][u.id]) || {morning:false, evening:false};
    const div = document.createElement("div");
    div.className = "card";
    div.innerHTML = `
      <div class="user-row">
        <div class="avatar" aria-hidden="true">👤</div>
        <div>
          <div style="font-weight:700">${u.name}</div>
          <div class="muted" id="streak-${u.id}"></div>
        </div>
      </div>
      <div class="toggle">
        <div class="tick" data-user="${u.id}" data-field="morning" data-done="${log.morning}">☀️ <small>ráno</small></div>
        <div class="tick" data-user="${u.id}" data-field="evening" data-done="${log.evening}">🌙 <small>večer</small></div>
      </div>
    `;
    wrap.appendChild(div);
  });
  $$(".tick").forEach(el => el.addEventListener("click", onTick));
  // update streaks
  state.users.forEach(u => {
    $("#streak-"+u.id).textContent = "Streak: " + computeStreak(u.id) + " dní";
  });
}
function onTick(e){
  const el = e.currentTarget;
  const uid = el.dataset.user;
  const field = el.dataset.field;
  const logDay = state.logs[todayISO()] || (state.logs[todayISO()] = {});
  const userLog = logDay[uid] || (logDay[uid] = {morning:false, evening:false});
  userLog[field] = !userLog[field];
  save();
  render();
}
function computeStreak(uid){
  // count consecutive days backwards where at least one check is true
  let d = new Date();
  let streak = 0;
  for(let i=0;i<365;i++){
    const iso = d.toISOString().slice(0,10);
    const day = state.logs[iso] && state.logs[iso][uid];
    if(day && (day.morning || day.evening)){ streak++; } else { break; }
    d.setDate(d.getDate()-1);
  }
  return streak;
}

function renderCalendar(){
  const cal = $("#calendar");
  cal.innerHTML = "";
  const days = [];
  const d = new Date();
  for(let i=0;i<30;i++){
    const iso = d.toISOString().slice(0,10);
    days.push(iso);
    d.setDate(d.getDate()-1);
  }
  days.forEach(iso => {
    const cell = document.createElement("div");
    cell.className = "dot";
    let status = "none";
    if(state.users.length){
      // aggregate over users: if anyone has both -> both; else if anyone has one -> one; else none
      let both=false, one=false;
      state.users.forEach(u => {
        const log = state.logs[iso] && state.logs[iso][u.id];
        if(!log) return;
        if(log.morning && log.evening) both = true;
        else if(log.morning || log.evening) one = true;
      });
      status = both ? "both" : (one ? "one" : "none");
    }
    cell.dataset.status = status;
    cell.title = iso + " – " + (status==="both"?"obě splněno":status==="one"?"1/2":"nic");
    cal.appendChild(cell);
  });
}

/* Users dialog */
function openUserDialog(){
  const dlg = $("#dlg-users");
  $("#u1").value = state.users[0]?.name || "";
  $("#u2").value = state.users[1]?.name || "";
  dlg.showModal();
}
$("#btn-edit-users").addEventListener("click", openUserDialog);
$("#saveUsers").addEventListener("click", (e)=>{
  e.preventDefault();
  const n1 = $("#u1").value.trim();
  const n2 = $("#u2").value.trim();
  const users = [];
  if(n1) users.push({name:n1, id:"u1"});
  if(n2) users.push({name:n2, id:"u2"});
  state.users = users.slice(0,2);
  save();
  $("#dlg-users").close();
  render();
});

/* Export */
$("#btn-export").addEventListener("click", ()=>{
  const blob = new Blob([JSON.stringify(state,null,2)], {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "stretchtrack-export.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

/* Plans + timer */
const PLAN_DURATIONS = { morning: 5*60, evening: 10*60, full: 15*60 };
let timerId = null, remaining = 0;
function openTimer(title, seconds){
  $("#timerTitle").textContent = title;
  remaining = seconds;
  updateTimerDisplay();
  $("#dlg-timer").showModal();
}
function updateTimerDisplay(){
  const m = String(Math.floor(remaining/60)).padStart(2,"0");
  const s = String(remaining%60).padStart(2,"0");
  $("#timerDisplay").textContent = `${m}:${s}`;
}
$("#btn-start-timer").addEventListener("click", ()=> openTimer("Časovač", 5*60));
$$(".plan .btn.ghost").forEach(b=>{
  b.addEventListener("click", (e)=>{
    const plan = e.currentTarget.dataset.plan;
    const seconds = PLAN_DURATIONS[plan] || 300;
    openTimer(e.currentTarget.parentElement.querySelector("h3").textContent, seconds);
  });
});
$("#btnTimerStart").addEventListener("click", (e)=>{
  e.preventDefault();
  if(timerId) return;
  timerId = setInterval(()=>{
    remaining--;
    if(remaining<=0){
      clearInterval(timerId); timerId=null; remaining=0;
      updateTimerDisplay();
      // simple chime
      try { new AudioContext().resume().then(()=>{
        const a = new AudioContext();
        const o = a.createOscillator(); const g = a.createGain();
        o.type="sine"; o.frequency.value=880; o.connect(g); g.connect(a.destination);
        g.gain.value=0.001; o.start();
        g.gain.exponentialRampToValueAtTime(0.4, a.currentTime+0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime+0.6);
        o.stop(a.currentTime+0.6);
      }); } catch {}
      alert("Hotovo! 👍");
    }
    updateTimerDisplay();
  }, 1000);
});
$("#btnTimerStop").addEventListener("click", (e)=>{
  e.preventDefault();
  if(timerId){ clearInterval(timerId); timerId=null; }
});

/* Badges: display inline next to header if streak thresholds crossed */
function checkBadges(){
  const header = document.querySelector("header .brand");
  const old = header.querySelector(".badge");
  if(old) old.remove();
  if(state.users.length){
    const best = Math.max(...state.users.map(u=>computeStreak(u.id)));
    if(best>=7){
      const b = document.createElement("span");
      b.className="badge";
      b.textContent = best>=30 ? "🎖️ 30+" : "🏅 7+ dní";
      header.appendChild(b);
    }
  }
}

/* Kickoff */
render();
checkBadges();
