// Powder Pink + Time: uses datetime-local, keeps features
document.addEventListener('DOMContentLoaded', ()=>{
  const get = k => { try{return JSON.parse(localStorage.getItem(k))}catch{return null} };
  const set = (k,v) => localStorage.setItem(k, JSON.stringify(v));

  let tasks = get('tasks') || [];
  let lists = get('lists') || [
  {id:'personal', name:'אישי', color:'#e9cbd6'},
  {id:'work', name:'עבודה', color:'#ead9c8'},
  {id:'hobbies', name:'חוגים', color:'#dbe7e2'}
];

  let filter='all', sortMode='none', q='', smart=null, currentList=null;
  // --- Deduplicate lists by name (case-insensitive), merge tasks into first occurrence ---
  (function dedupeLists(){
    if(!Array.isArray(lists)) return;
    const nameMap = new Map(); // lowercased name -> kept id
    const newLists = [];
    lists.forEach(ls=>{
      const key = (ls.name||'').trim().toLowerCase();
      if(key && !nameMap.has(key)){
        nameMap.set(key, ls.id);
        newLists.push(ls);
      }else if(key && nameMap.has(key)){
        const keepId = nameMap.get(key);
        tasks = tasks.map(t=> t.listId===ls.id ? {...t, listId: keepId} : t);
      }else{
        // no name: keep it, but map by id to avoid losing tasks
        newLists.push(ls);
      }
    });
    if(newLists.length !== lists.length){
      lists = newLists;
      localStorage.setItem('lists', JSON.stringify(lists));
      localStorage.setItem('tasks', JSON.stringify(tasks));
    }
  })();


  const el = {
    chips: document.getElementById('listsChips'),
    addListBtn: document.getElementById('addListBtn'),
    clearCompleted: document.getElementById('clearCompleted'),
    taskList: document.getElementById('taskList'),
    empty: document.getElementById('emptyState'),
    search: document.getElementById('searchBox'),
    sortBy: document.getElementById('sortBy'),
    segs: document.getElementById('filters'),
    title: document.getElementById('listTitle'),
    grid: document.getElementById('smartGrid'),
    form: document.getElementById('addForm'),
    text: document.getElementById('taskText'),
    due: document.getElementById('dueDate'),
    cat: document.getElementById('category'),
    urgent: document.getElementById('urgent'),
    fab: document.getElementById('fabAdd'),
    counts: {
      today: document.getElementById('countToday'),
      scheduled: document.getElementById('countScheduled'),
    },
    lang: document.getElementById('langToggle'),
    dark: document.getElementById('darkToggle'),
    listDialog: document.getElementById('listDialog'),
    listForm: document.getElementById('listForm'),
    listName: document.getElementById('listName'),
    listColor: document.getElementById('listColor'),
    listCreate: document.getElementById('listCreate'),
    listCancel: document.getElementById('listCancel'),
    footerNote: document.getElementById('footerNote')
  ,
    delDlg: document.getElementById('deleteListDialog'),
    delForm: document.getElementById('deleteListForm'),
    moveTarget: document.getElementById('moveTarget'),
    delCurrentBtn: document.getElementById('deleteCurrentList'),
    delConfirm: document.getElementById('delConfirm')
  };

  const uid = () => Math.random().toString(36).slice(2,9);

  // Helpers
  const todayISO = () => {
    const d = new Date(); const y=d.getFullYear(); const m=String(d.getMonth()+1).padStart(2,'0'); const day=String(d.getDate()).padStart(2,'0');
    return `${y}-${m}-${day}`;
  };
  const onlyDate = (dt) => (dt||'').slice(0,10);
  function formatDT(dtStr){
    if(!dtStr) return '';
    try{
      const d=new Date(dtStr);
      const date=d.toLocaleDateString(undefined,{day:'2-digit',month:'2-digit',year:'numeric'});
      const time=d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
      return `${date} ${time}`;
    }catch{ return dtStr; }
  }

  function renderListsChips(){
    el.chips.innerHTML='';
    lists.forEach(ls=>{
      const btn=document.createElement('button');
      btn.className='chip'; btn.type='button'; btn.dataset.id=ls.id;
      btn.innerHTML=`<span class="dot" style="background:${ls.color}"></span>${ls.name} <span class="count">${tasks.filter(t=>t.listId===ls.id && !t.completed).length}</span>`+
  `<button class="chip-del" title="מחק רשימה" type="button" aria-label="מחק">
     <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>
       <polyline points='3 6 5 6 21 6'/><path d='M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'/><path d='M10 11v6'/><path d='M14 11v6'/><path d='M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2'/>
     </svg>
   </button>`;
      if(currentList===ls.id) btn.classList.add('active');
      el.chips.appendChild(btn);
    });
    el.cat.innerHTML = lists.map(ls=>`<option value="${ls.id}">${ls.name}</option>`).join('');
  }

  function addListDialog(){
    document.getElementById('listName').value='';
    document.getElementById('listColor').value='#e8cfd8';
    document.getElementById('listDialog').showModal();
  }
  function createListFromDialog(e){
    e && e.preventDefault();
    const rawName=document.getElementById('listName').value;
    const name=rawName.trim();
    if(!name){ document.getElementById('listDialog').close(); return; }
    // prevent duplicate name
    const exists = lists.some(x=> (x.name||'').trim().toLowerCase() === name.toLowerCase());
    if(exists){ alert('כבר קיימת רשימה בשם הזה'); return; }
    const color=document.getElementById('listColor').value || '#e8cfd8';
    const id=name.toLowerCase().replace(/\s+/g,'_') + '_' + uid();
    lists.push({id,name,color});
    set('lists',lists);
    document.getElementById('listDialog').close();
    renderListsChips();
  }

  function renderCounts(){
    const t=todayISO();
    el.counts.today.textContent = tasks.filter(x=>onlyDate(x.dueDate)===t && !x.completed).length;
    el.counts.scheduled.textContent = tasks.filter(x=>!!x.dueDate && !x.completed).length;
    document.querySelectorAll('.chip').forEach(ch=>{
      const id=ch.dataset.id;
      const c=tasks.filter(t=>t.listId===id && !t.completed).length;
      const cEl=ch.querySelector('.count'); if(cEl) cEl.textContent=c;
    });
  }

  function viewTasks(){
    let v=tasks.slice();
    if(smart==='today'){ const t=todayISO(); v=v.filter(x=>onlyDate(x.dueDate)===t); }
    else if(smart==='scheduled'){ v=v.filter(x=>!!x.dueDate); }
    if(currentList){ v=v.filter(x=>x.listId===currentList); }
    if(filter==='completed') v=v.filter(x=>x.completed);
    if(filter==='active') v=v.filter(x=>!x.completed);
    if(filter==='urgent') v=v.filter(x=>x.urgent);
    if(q) v=v.filter(x=>x.text.toLowerCase().includes(q.toLowerCase()));
    if(sortMode==='dueDate'){
      v=v.sort((a,b)=> (a.dueDate||'').localeCompare(b.dueDate||''));
    }
    return v;
  }

  function renderList(){
    const v=viewTasks();
    el.taskList.innerHTML='';
    if(!v.length){ el.empty.style.display='block'; return; }
    el.empty.style.display='none';
    v.forEach(t=>{
      const li=document.createElement('li'); li.className='cell'+(t.completed?' done':'');
      li.dataset.id=t.id;
      const ls = lists.find(x=>x.id===t.listId);
      li.innerHTML = `
        <input type="checkbox" class="chk" ${t.completed?'checked':''}>
        <div class="title" tabindex="0">${t.text.replace(/</g,'&lt;')}</div>
        <div class="meta">
          ${t.urgent?'<span class="badge urgent">דחוף</span>':''}
          ${t.dueDate?`<span>${formatDT(t.dueDate)}</span>`:''}
          <span class="badge list">${ls?ls.name:''}</span>
          <button class="btn-ghost flag" title="סמן/בטל דחוף" type="button">⚑</button>
          <button class="btn-ghost del" title="מחק" type="button">🗑️</button>
        </div>
      `;
      el.taskList.appendChild(li);
    });
  }

  function render(){ renderListsChips(); renderCounts(); renderList(); }

  function addTask(e){
    e && e.preventDefault();
    const text = el.text.value.trim(); if(!text) return;
    tasks.push({ id:uid(), text, dueDate: el.due.value || null, listId: el.cat.value, urgent: !!el.urgent.checked, completed:false });
    set('tasks',tasks);
    el.text.value=''; el.due.value=''; el.urgent.checked=false;
    render();
  }

  // Editing
  function startEdit(titleEl){
    titleEl.contentEditable = 'true';
    titleEl.classList.add('editing');
    const range=document.createRange(); range.selectNodeContents(titleEl);
    const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    titleEl.focus();
  }
  function finishEdit(titleEl, save){
    titleEl.contentEditable='false';
    titleEl.classList.remove('editing');
    const row=titleEl.closest('.cell'); if(!row) return;
    const t=tasks.find(x=>x.id===row.dataset.id); if(!t) return;
    if(save){
      const newText=titleEl.textContent.trim();
      if(newText){ t.text=newText; set('tasks',tasks); }
      else { titleEl.textContent=t.text; }
    }else{
      titleEl.textContent = t.text;
    }
  }

  function clearCompleted(){
    tasks=tasks.filter(t=>!t.completed);
    set('tasks',tasks);
    render();
  }


  // Delete/Move list dialog handlers
  el.delForm.addEventListener('submit', (e)=>{
    // Guard: if deleting last remaining list, block
    if(lists.length<=1){
      alert('לא ניתן למחוק את הרשימה האחרונה. צרי עוד רשימה ואז מחקי.');
      el.delDlg.close();
      return;
    }

    e.preventDefault();
    const id = window.__pendingListId;
    const ls = lists.find(l=>l.id===id);
    if(!ls){ el.delDlg.close(); return; }
    const mode = new FormData(el.delForm).get('delMode') || 'move';
    if(mode==='move'){
      const target = el.moveTarget.value;
      if(target){
        tasks = tasks.map(t=> t.listId===id ? {...t, listId: target} : t);
      }
    }else{
      tasks = tasks.filter(t=> t.listId!==id);
    }
    lists = lists.filter(l=> l.id!==id);
    if(currentList===id) currentList=null;
    localStorage.setItem('lists', JSON.stringify(lists));
    localStorage.setItem('tasks', JSON.stringify(tasks));
    el.delDlg.close();
    render();
  });


  // Delete current list from header button
  el.delCurrentBtn.addEventListener('click', ()=>{
    if(!currentList){
      alert('בחרי רשימה כדי למחוק'); 
      return;
    }
    const ls = lists.find(l=>l.id===currentList);
    if(!ls){ alert('הרשימה לא נמצאה'); return; }
    // Populate dialog and open
    window.__pendingListId = currentList;
    el.moveTarget.innerHTML = lists.filter(x=>x.id!==currentList).map(x=>`<option value="${x.id}">${x.name}</option>`).join('');
    el.delDlg.showModal();
  });

  // Events
  el.addListBtn.addEventListener('click', addListDialog);
  document.getElementById('listForm').addEventListener('submit', createListFromDialog);
  document.getElementById('listCancel').addEventListener('click', ()=>document.getElementById('listDialog').close());

  el.chips.addEventListener('click', e=>{
    const chip=e.target.closest('.chip'); if(!chip) return;
    currentList = chip.dataset.id;
    document.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    const ls=lists.find(l=>l.id===currentList);
    el.title.textContent = ls?ls.name:'משימות';
    renderList();
  });

  el.grid.addEventListener('click', e=>{
    const card=e.target.closest('.smart'); if(!card) return;
    smart = card.dataset.smart; currentList=null;
    document.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
    const map={today:'היום',scheduled:'מתוכנן'};
    el.title.textContent = map[smart] || 'משימות';
    renderList();
  });

  el.form.addEventListener('submit', addTask);
  el.fab.addEventListener('click', addTask);

  el.taskList.addEventListener('dblclick', e=>{
    const title=e.target.closest('.title'); if(!title) return;
    startEdit(title);
  });
  el.taskList.addEventListener('keydown', e=>{
    const title=e.target.closest('.title'); if(!title) return;
    if(e.key==='Enter'){ e.preventDefault(); finishEdit(title,true); }
    if(e.key==='Escape'){ e.preventDefault(); finishEdit(title,false); }
  });
  el.taskList.addEventListener('blur', e=>{
    const title=e.target.closest('.title'); if(!title) return;
    finishEdit(title,true);
  }, true);

  el.taskList.addEventListener('click', e=>{
    const row=e.target.closest('.cell'); if(!row) return;
    const id=row.dataset.id;
    if(e.target.classList.contains('del')){
      tasks=tasks.filter(x=>x.id!==id); set('tasks',tasks); render();
    }else if(e.target.classList.contains('chk')){
      const t=tasks.find(x=>x.id===id); if(!t) return; t.completed=e.target.checked; set('tasks',tasks); renderCounts(); 
    }else if(e.target.classList.contains('flag')){
      const t=tasks.find(x=>x.id===id); if(!t) return; t.urgent=!t.urgent; set('tasks',tasks); renderList();
    }
  });

  el.search.addEventListener('input', e=>{ q=e.target.value; renderList(); });
  el.sortBy.addEventListener('change', e=>{ sortMode=e.target.value; renderList(); });
  el.segs.addEventListener('click', e=>{
    const b=e.target.closest('.seg'); if(!b) return;
    el.segs.querySelectorAll('.seg').forEach(s=>s.classList.remove('active'));
    b.classList.add('active'); filter=b.dataset.filter; renderList();
  });

  el.clearCompleted.addEventListener('click', clearCompleted);

  el.dark.addEventListener('click', ()=>document.body.classList.toggle('dark'));
  el.lang.addEventListener('click', ()=>{
    const he=document.documentElement.lang==='he'; document.documentElement.lang=he?'en':'he';
    document.getElementById('title').textContent=he?'Reminders':'תזכורות';
    document.getElementById('smartToday').textContent=he?'Today':'היום';
    document.getElementById('smartScheduled').textContent=he?'Scheduled':'מתוכנן';
    document.getElementById('segAll').textContent=he?'All':'הכל';
    document.getElementById('segActive').textContent=he?'Active':'פעילות';
    document.getElementById('segCompleted').textContent=he?'Completed':'הושלמו';
    document.getElementById('segUrgent').textContent=he?'Urgent':'דחוף';
    document.getElementById('sortLabel').textContent=he?'Sort':'מיון';
    document.getElementById('addLabel').textContent=he?'Add':'הוסף';
    document.getElementById('urgentLabel').textContent=he?'Urgent':'דחוף';
    document.getElementById('searchBox').placeholder=he?'Search':'חיפוש';
    document.getElementById('addListLabel').textContent=he?'New List':'רשימה חדשה';
    document.getElementById('listDlgTitle').textContent=he?'New List':'רשימה חדשה';
    document.getElementById('listNameLabel').textContent=he?'List name':'שם הרשימה';
    document.getElementById('listColorLabel').textContent=he?'Color':'צבע';
    document.getElementById('listCreate').textContent=he?'Create':'צור';
    document.getElementById('listCancel').textContent=he?'Cancel':'בטל';
    document.getElementById('footerNote').textContent='Clean Girl • Powder Pink • Custom Lists • Urgent • Edit • Clear Completed • Time';
    document.getElementById('delDlgTitle').textContent=he?'Delete List':'מחיקת רשימה';
    document.getElementById('delDlgText').textContent=he?'What should we do with this list\'s tasks?':'מה לעשות עם המשימות ברשימה הזו?';
    document.getElementById('delMoveLabel').textContent=he?'Move to list:':'העבר לרשימה:';
    document.getElementById('delDeleteLabel').textContent=he?'Delete all tasks':'מחק גם את כל המשימות';
    document.getElementById('delCancel').textContent=he?'Cancel':'בטל';
    document.getElementById('delConfirm').textContent=he?'Confirm':'אישור';
  });

  
// Seed demo tasks ONCE on very first run only (when 'tasks' key doesn't exist)
if(localStorage.getItem('tasks') === null){
  const now = new Date();
  const pad=n=>String(n).padStart(2,'0');
  const isoLocal = (d)=>{
    const y=d.getFullYear(), m=pad(d.getMonth()+1), day=pad(d.getDate()), h=pad(d.getHours()), min=pad(d.getMinutes());
    return `${y}-${m}-${day}T${h}:${min}`;
  };
  tasks=[
    {id:uid(), text:'ללמוד למבחן', dueDate: isoLocal(new Date(now.getTime()+60*60*1000)), listId: lists[0].id, urgent:true, completed:false},
    {id:uid(), text:'סידורים', dueDate: null, listId: lists[1].id, urgent:false, completed:false},
    {id:uid(), text:'חוג יוגה', dueDate: isoLocal(new Date(now.getTime()+24*60*60*1000)), listId: lists[2].id, urgent:false, completed:false},
  ];
  set('tasks', tasks);
}
// IMPORTANT: do NOT reseed when user clears everything.
render();

});
