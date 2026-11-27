(() => {
  'use strict';
  const D = window.StartedDB;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let state = { area: 'HOME', project: null, projectsOpen: false, projectSearch: '', expandedWeek: null };
  let projects = [], tasks = [];
  const areaLabel = () => state.area[0] + state.area.slice(1).toLowerCase();
  const projName = (id) => !id ? 'Unassigned' : (projects.find((p) => p.id === id)?.name || 'Archived Project');
  const currentFilter = (x) => state.project === null || (state.project === 'UNASSIGNED' ? x.projectId === null : x.projectId === state.project);

  async function load() { projects = await D.all('projects'); tasks = await D.all('tasks'); render(); }
  function render() { renderAreas(); renderProjects(); renderNow(); renderWeek(); }

  function renderAreas() {
    const e = $('#areas'); e.className = 'areas';
    e.innerHTML = D.AREAS.map((a) => '<button class="area ' + (a === state.area ? 'active' : '') + '" data-area="' + a + '" aria-selected="' + (a === state.area) + '">' + a + '</button>').join('');
    e.querySelectorAll('button').forEach((b) => b.onclick = async () => { state.area = b.dataset.area; state.project = null; state.projectsOpen = false; state.expandedWeek = null; await D.setSelectedArea(state.area); render(); });
  }
  const activeProjects = () => projects.filter((p) => !p.archived && p.area === state.area).sort((a,b) => a.name.localeCompare(b.name));

  function renderProjects() {
    const e = $('#projectSection'), aps = activeProjects();
    if (state.project && state.project !== 'UNASSIGNED' && !aps.some((p) => p.id === state.project)) state.project = null;
    let html = '';
    if (state.project) {
      const label = state.project === 'UNASSIGNED' ? 'UNASSIGNED' : esc(projName(state.project)).toUpperCase();
      html += '<div class="filter-head"><span>PROJECT · ' + label + '</span><button id="clearProject" aria-label="Clear project filter">×</button></div>';
    } else {
      html += '<button class="project-head" id="projToggle"><span>PROJECTS · ' + aps.length + '</span><span>' + (state.projectsOpen ? '⌄' : '›') + '</span></button>';
    }
    if (state.projectsOpen && !state.project) {
      const q = state.projectSearch.toLowerCase(), filtered = aps.filter((p) => p.name.toLowerCase().includes(q));
      html += '<div class="project-list"><input class="search" id="projectSearch" placeholder="Find project..." value="' + esc(state.projectSearch) + '">';
      html += '<div class="projrow"><button data-filter="ALL">All ' + areaLabel() + '</button></div><div class="projrow"><button data-filter="UNASSIGNED">Unassigned</button></div>';
      html += filtered.map((p) => '<div class="projrow"><button data-filter="' + p.id + '">' + esc(p.name) + '</button><button class="dots" data-pmenu="' + p.id + '" aria-label="Project menu">⋮</button></div>').join('');
      html += '<button class="newproj" id="newProject">+ New Project</button></div>';
    }
    e.className = 'section'; e.innerHTML = html;
    e.querySelector('#clearProject')?.addEventListener('click', () => { state.project = null; render(); });
    e.querySelector('#projToggle')?.addEventListener('click', () => { state.projectsOpen = !state.projectsOpen; renderProjects(); });
    const si = e.querySelector('#projectSearch');
    if (si) si.oninput = () => { state.projectSearch = si.value; renderProjects(); const n = $('#projectSearch'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); };
    e.querySelectorAll('[data-filter]').forEach((b) => b.onclick = () => { state.project = b.dataset.filter === 'ALL' ? null : b.dataset.filter; state.projectsOpen = false; state.projectSearch = ''; render(); });
    e.querySelector('#newProject')?.addEventListener('click', projectDialog);
    e.querySelectorAll('[data-pmenu]').forEach((b) => b.onclick = () => projectMenu(b.dataset.pmenu));
  }

  function nowTasks() { return tasks.filter((x) => x.area === state.area && (x.state === 'OPEN' || x.state === 'STARTED') && currentFilter(x)).sort((a,b) => a.state === 'STARTED' ? -1 : b.state === 'STARTED' ? 1 : new Date(b.createdAt) - new Date(a.createdAt)); }
  function renderNow() {
    const e = $('#nowSection'), xs = nowTasks(); e.className = 'section';
    let html = '<div class="section-head"><span>NOW · ' + xs.length + '</span></div>';
    html += xs.length ? xs.map((x) => '<div class="row ' + (x.state === 'STARTED' ? 'started' : '') + '"><div><div class="title">' + (x.state === 'STARTED' ? '● ' : '○ ') + esc(x.title) + '</div><div class="meta">' + esc(projName(x.projectId)) + '</div></div><button class="action" data-start="' + x.id + '">' + (x.state === 'STARTED' ? 'STARTED' : 'START') + '</button><button class="dots" data-menu="' + x.id + '" aria-label="Task menu">⋮</button></div>').join('') : '<div class="empty">Nothing waiting.</div>';
    e.innerHTML = html;
    e.querySelectorAll('[data-start]').forEach((b) => b.onclick = async () => { try { const x = tasks.find((t) => t.id === b.dataset.start); if (x.state === 'STARTED') await D.returnOpen(x.id); else await D.startTask(x.id); await load(); } catch (err) { error(err); } });
    e.querySelectorAll('[data-menu]').forEach((b) => b.onclick = () => taskMenu(b.dataset.menu));
  }

  function monday(d) { const x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay()+6)%7)); return x; }
  const weekKey = (d) => { const x=monday(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); };
  function fmtWeek(m) { const s=new Date(m), e=new Date(s); e.setDate(e.getDate()+6); const mon=(x)=>x.toLocaleString(undefined,{month:'short'}).toUpperCase(); if(mon(s)===mon(e)) return s.getDate()+'–'+e.getDate()+' '+mon(e); return s.getDate()+' '+mon(s)+' – '+e.getDate()+' '+mon(e)+(s.getFullYear()!==e.getFullYear()?' '+e.getFullYear():''); }
  function completed() { return tasks.filter((x) => x.area === state.area && x.state === 'COMPLETED' && currentFilter(x)).sort((a,b) => new Date(b.completedAt)-new Date(a.completedAt)); }
  function groupedRows(xs) { let last='', out=''; for(const x of xs){ const d=new Date(x.completedAt), key=d.toDateString(); if(key!==last){ out+='<div class="day">'+d.toLocaleDateString(undefined,{weekday:'short',day:'numeric'}).toUpperCase()+'</div>'; last=key; } out+='<div class="hist-row" data-completed="'+x.id+'"><span>✓</span><div><div class="title">'+esc(x.title)+'</div><div class="meta">'+esc(projName(x.projectId))+'</div></div></div>'; } return out; }
  function renderWeek() {
    const all=completed(), cur=monday(new Date()), ck=weekKey(cur), now=all.filter((x)=>weekKey(new Date(x.completedAt))===ck), old=new Map();
    for(const x of all){ const k=weekKey(new Date(x.completedAt)); if(k===ck) continue; if(!old.has(k)) old.set(k,[]); old.get(k).push(x); }
    const w=$('#weekSection'); w.className='section'; w.innerHTML='<div class="section-head"><span>THIS WEEK · '+fmtWeek(cur)+'</span><span>'+now.length+' DONE</span></div>'+(now.length?groupedRows(now):'<div class="empty">Nothing completed yet.</div>');
    w.querySelectorAll('[data-completed]').forEach((r)=>r.onclick=()=>completedMenu(r.dataset.completed));
    const h=$('#historySection'); h.className='section'; let out='';
    for(const [k,xs] of [...old.entries()].sort((a,b)=>b[0].localeCompare(a[0]))){ const m=new Date(k+'T00:00:00'), expanded=state.expandedWeek===k; out+='<button class="weekrow" data-week="'+k+'"><span>'+fmtWeek(m)+'</span><span>'+xs.length+' DONE&nbsp;&nbsp;'+(expanded?'⌄':'›')+'</span></button>'+(expanded?groupedRows(xs):''); }
    h.innerHTML=out; h.querySelectorAll('[data-week]').forEach((b)=>b.onclick=()=>{state.expandedWeek=state.expandedWeek===b.dataset.week?null:b.dataset.week;renderWeek();}); h.querySelectorAll('[data-completed]').forEach((r)=>r.onclick=()=>completedMenu(r.dataset.completed));
  }

  function showDialog(html, bind) { const o=$('#overlay'); o.innerHTML='<div class="dialog">'+html+'</div>'; o.classList.remove('hidden'); if(bind) bind(o.querySelector('.dialog')); o.onclick=(e)=>{if(e.target===o) closeDialog();}; }
  function closeDialog(){ $('#overlay').classList.add('hidden'); $('#overlay').innerHTML=''; }
  function projectOptions(area, selected=null){ return '<option value="">Unassigned</option>'+projects.filter((p)=>!p.archived&&p.area===area).sort((a,b)=>a.name.localeCompare(b.name)).map((p)=>'<option value="'+p.id+'" '+(p.id===selected?'selected':'')+'>'+esc(p.name)+'</option>').join(''); }
  function quickDialog(task=null){ const selected=task?task.projectId:(state.project&&state.project!=='UNASSIGNED'?state.project:null); showDialog('<h2>'+(task?'Edit task':'Add task')+'</h2><label>Task</label><input id="taskTitle" maxlength="240" value="'+esc(task?.title||'')+'"><label>Project</label><select id="taskProject">'+projectOptions(task?.area||state.area,selected)+'</select><div class="buttons"><button id="cancel">Cancel</button><button class="primary" id="save">'+(task?'Save':'Add')+'</button></div>', (d)=>{ d.querySelector('#taskTitle').focus(); d.querySelector('#cancel').onclick=closeDialog; d.querySelector('#save').onclick=async()=>{try{const title=d.querySelector('#taskTitle').value,projectId=d.querySelector('#taskProject').value||null;if(task)await D.editTask(task.id,{title,projectId});else await D.createTask({area:state.area,projectId,title});closeDialog();await load();}catch(e){error(e);}}; }); }
  function projectDialog(){ showDialog('<h2>New Project</h2><label>Project name</label><input id="pname" maxlength="120"><div class="buttons"><button id="cancel">Cancel</button><button class="primary" id="save">Create</button></div>',(d)=>{d.querySelector('#pname').focus();d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#save').onclick=async()=>{try{await D.createProject({area:state.area,name:d.querySelector('#pname').value});closeDialog();await load();}catch(e){error(e);}};}); }
  function taskMenu(id){ const x=tasks.find((t)=>t.id===id); showDialog('<h2>'+esc(x.title)+'</h2><div class="menu"><button id="complete">Complete</button>'+(x.state==='STARTED'?'<button id="open">Return to Open</button>':'')+'<button id="edit">Edit</button><button id="move">Move to another Area</button><button class="danger" id="delete">Delete</button><button id="cancel">Cancel</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#edit').onclick=()=>{closeDialog();quickDialog(x);};d.querySelector('#move').onclick=()=>{closeDialog();moveDialog(x);};d.querySelector('#open')?.addEventListener('click',async()=>{await D.returnOpen(id);closeDialog();await load();});d.querySelector('#complete').onclick=async()=>{try{const r=await D.completeTask(id);closeDialog();await load();showUndo(id,r.previousState);}catch(e){error(e);}};d.querySelector('#delete').onclick=()=>confirmDelete(x);}); }
  function moveDialog(x){showDialog('<h2>Move task</h2><label>Area</label><select id="moveArea"><option value="HOME">HOME</option><option value="WORK">WORK</option><option value="PERSONAL">PERSONAL</option></select><label>Project</label><select id="moveProject"></select><div class="buttons"><button id="cancel">Cancel</button><button class="primary" id="save">Move</button></div>',(d)=>{const a=d.querySelector('#moveArea'),p=d.querySelector('#moveProject'),fill=()=>{p.innerHTML=projectOptions(a.value,null)};a.value=x.area;fill();d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#save').onclick=async()=>{try{await D.moveTask(x.id,{area:a.value,projectId:p.value||null});closeDialog();await load();}catch(e){error(e);}};a.onchange=fill;});}
  function confirmDelete(x){ showDialog('<h2>Delete “'+esc(x.title)+'”?</h2><p class="about">This permanently removes the task.</p><div class="buttons"><button id="cancel">Cancel</button><button class="danger" id="delete">Delete</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#delete').onclick=async()=>{await D.deleteTask(x.id);closeDialog();await load();};}); }
  function completedMenu(id){ const x=tasks.find((t)=>t.id===id); showDialog('<h2>'+esc(x.title)+'</h2><div class="meta">'+esc(projName(x.projectId))+'</div><div class="buttons"><button id="cancel">Cancel</button><button class="primary" id="reopen">Reopen</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#reopen').onclick=async()=>{await D.reopenTask(id);closeDialog();await load();};}); }
  function projectMenu(id){ const p=projects.find((x)=>x.id===id); showDialog('<h2>'+esc(p.name)+'</h2><div class="menu"><button id="rename">Rename</button><button id="archive">Archive</button><button id="cancel">Cancel</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#rename').onclick=()=>renameProjectDialog(p);d.querySelector('#archive').onclick=async()=>{try{await D.archiveProject(id);closeDialog();await load();}catch(e){error(e);}};}); }
  function renameProjectDialog(p){ showDialog('<h2>Rename Project</h2><input id="pname" maxlength="120" value="'+esc(p.name)+'"><div class="buttons"><button id="cancel">Cancel</button><button class="primary" id="save">Save</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#save').onclick=async()=>{try{await D.renameProject(p.id,d.querySelector('#pname').value);closeDialog();await load();}catch(e){error(e);}};}); }
  function showUndo(id,prev){const t=$('#toast');t.innerHTML='✓ Task completed <button>UNDO</button>';t.classList.remove('hidden');const timer=setTimeout(()=>t.classList.add('hidden'),5000);t.querySelector('button').onclick=async()=>{clearTimeout(timer);await D.undoComplete(id,prev);t.classList.add('hidden');await load();};}
  function error(e){const msg={DUPLICATE_PROJECT:'A Project with that name already exists in this Area.',PROJECT_HAS_OPEN_TASKS:'This Project still has open tasks. Complete or move them before archiving.',AREA_PROJECT_MISMATCH:'That Project does not belong to this Area.',BACKUP_INVALID:'The backup is invalid and was not restored.'}[e.message]||'The operation could not be completed.';showDialog('<h2>Could not complete operation</h2><p class="about">'+esc(msg)+'</p><div class="buttons"><button id="ok">OK</button></div>',(d)=>d.querySelector('#ok').onclick=closeDialog);}

  function mainMenu(){showDialog('<h2>STARTED MINI</h2><div class="menu"><button id="backup">Backup</button><button id="restore">Restore</button><button id="archived">Archived Projects</button><button id="about">About</button><button id="cancel">Cancel</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelector('#backup').onclick=backup;d.querySelector('#restore').onclick=()=>$('#restoreInput').click();d.querySelector('#archived').onclick=archivedDialog;d.querySelector('#about').onclick=()=>showDialog('<h2>About</h2><p class="about">STARTED MINI V1.0<br>One screen. Three areas. One current focus.<br><br>No timers or time recording. Data is stored locally in this browser using IndexedDB.</p><div class="buttons"><button id="ok">OK</button></div>',(x)=>x.querySelector('#ok').onclick=closeDialog);});}
  async function backup(){try{const b=await D.createBackup(),blob=new Blob([JSON.stringify(b,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='started-mini-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);closeDialog();}catch(e){error(e);}}
  async function restore(file){try{const b=JSON.parse(await file.text());await D.restoreBackup(b);state.area=await D.selectedArea();state.project=null;state.projectsOpen=false;state.expandedWeek=null;closeDialog();await load();toast('Restore completed');}catch(e){error(e);}}
  function archivedDialog(){const ps=projects.filter((p)=>p.archived).sort((a,b)=>a.area.localeCompare(b.area)||a.name.localeCompare(b.name));showDialog('<h2>Archived Projects</h2>'+(ps.length?ps.map((p)=>'<div class="arch"><div><strong>'+esc(p.name)+'</strong><div class="meta">'+p.area+'</div></div><button data-restorep="'+p.id+'">Restore</button></div>').join(''):'<p class="about">No archived Projects.</p>')+'<div class="buttons"><button id="cancel">Close</button></div>',(d)=>{d.querySelector('#cancel').onclick=closeDialog;d.querySelectorAll('[data-restorep]').forEach((b)=>b.onclick=async()=>{try{await D.restoreProject(b.dataset.restorep);closeDialog();await load();}catch(e){error(e);}});});}
  function toast(s){const t=$('#toast');t.textContent=s;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),2500);}

  async function init(){try{await D.open();state.area=await D.selectedArea();await load();$('#quickAdd').onclick=()=>quickDialog();$('#menuBtn').onclick=mainMenu;$('#restoreInput').onchange=(e)=>{const f=e.target.files[0];if(f)restore(f);e.target.value='';};if('serviceWorker'in navigator)navigator.serviceWorker.register('service-worker.js').catch(()=>{});}catch(e){document.body.innerHTML='<div style="padding:24px;font-family:system-ui"><h2>STARTED MINI could not start.</h2><p>Please reload the app. Existing browser data has not intentionally been changed.</p></div>';}}
  init();
})();
