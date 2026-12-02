/* iSport core: اتصال به Supabase، ورود و نقش‌ها */
(function(){
const C=window.ISPORT_CONFIG||{};
const nu=u=>{u=String(u||'').trim();if(u&&!/^https?:\/\//i.test(u))u='https://'+u;try{return new URL(u).origin}catch(e){return u}};
C.url=nu(C.url);C.key=String(C.key||'').trim();   // فقط بخش اصلی آدرس (https://xxxx.supabase.co) نگه داشته می‌شود
const I=window.ISport={enabled:!!(C.url&&C.key),sb:null,user:null,profile:null};
const ROLE={super:'مدیر ارشد',manager:'مدیر',user:'کاربر (کاپیتان)'};
I.roleLabel=()=>ROLE[I.profile&&I.profile.role]||'';
I.sports=()=>!I.profile?[]:I.profile.role==='super'?['volleyball','football']:[I.profile.sport];
I.mail=u=>String(u||'').trim().toLowerCase()+'@isport.app';
I.validUser=u=>/^[a-z0-9._-]{3,30}$/i.test(String(u||'').trim());
const lib=()=>window.supabase?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';s.onload=ok;s.onerror=()=>no(new Error('NET'));document.head.appendChild(s)});
I.init=async()=>{
 if(!I.enabled)return null;
 if(!I.sb){await lib();I.sb=window.supabase.createClient(C.url,C.key)}
 const{data}=await I.sb.auth.getSession();I.user=data.session?data.session.user:null;
 return I.user?I.loadProfile():null};
I.loadProfile=async()=>{
 const{data,error}=await I.sb.from('profiles').select('*').eq('id',I.user.id).maybeSingle();
 if(error)throw error;
 if(!data||!data.active){await I.logout();throw new Error('NOPROFILE')}
 return I.profile=data};
I.login=async(u,p)=>{
 if(!I.validUser(u))throw new Error('BADUSER');
 const{data,error}=await I.sb.auth.signInWithPassword({email:I.mail(u),password:p});
 if(error){const m=error.message||'',e=new Error(/confirm/i.test(m)?'NOCONFIRM':/fetch|network|failed/i.test(m)?'NET':/invalid login/i.test(m)?'BADLOGIN':'OTHER');e.detail=m;throw e}
 I.user=data.user;return I.loadProfile()};
I.logout=async()=>{try{await I.sb.auth.signOut()}catch(e){}I.user=null;I.profile=null};
})();

/* ===== همگام‌سازی اپ‌ها با سرور و محدودیت نقش‌ها ===== */
(function(){
const I=window.ISport,J=JSON.stringify;
I.isUser=()=>!!I.profile&&I.profile.role==='user';
I.locked=false;
I.canWrite=(kind,id)=>{const p=I.profile;if(!p)return false;return p.role!=='user'||(!I.locked&&(kind==='team'||kind==='roster')&&id===p.team_id)};
I.canTeam=id=>!I.enabled||!I.profile||I.profile.role!=='user'||id===I.profile.team_id;
const emptyRoster=d=>!(d.players&&d.players.length)&&!d.cap&&!d.kit&&!d.file;
I.attach=async o=>{
 if(!I.enabled)return;
 const S0=o.get();o.set(o.empty());                      // تا ورود و دریافت اطلاعات، چیزی از حافظه‌ی دستگاه نمایش داده نشود
 let snap={},busy=false,dirty=false,timer=null;const sp=o.sport,toast=m=>o.toast&&o.toast(m);
 const recs=S=>{const m={};o.to(S).forEach(r=>{m[r.kind+'|'+r.id]=r});return m};
 const mkSnap=S=>{const m={},c=recs(S);for(const k in c)m[k]=J(c[k].data);return m};
 const pull=async()=>{const{data,error}=await I.sb.from('records').select('kind,id,data').eq('sport',sp);if(error)throw error;return data||[]};
 async function push(){
  if(busy){dirty=true;return}busy=true;dirty=false;
  try{
   const cur=recs(o.get()),now=new Date().toISOString(),ups=[],dels=[];
   for(const k in cur){const r=cur[k];if(!I.canWrite(r.kind,r.id))continue;const j=J(r.data);
     if(!(k in snap)){if(r.kind==='roster'&&emptyRoster(r.data))continue;ups.push({r,j,k,isNew:true})}
     else if(snap[k]!==j)ups.push({r,j,k,isNew:false})}
   for(const k in snap){if(k in cur)continue;const i=k.indexOf('|'),kind=k.slice(0,i),id=k.slice(i+1);if(I.canWrite(kind,id))dels.push({kind,id,k})}
   const T=()=>I.sb.from('records');
   for(const u of ups){const m={sport:sp,kind:u.r.kind,id:u.r.id};let q;
     if(!u.isNew){q=await T().update({data:u.r.data,updated_at:now}).match(m).select('id');if(q.error)throw q.error}
     if(u.isNew||!q.data||!q.data.length){q=await T().insert({...m,data:u.r.data,updated_at:now});
       if(q.error&&q.error.code==='23505'){q=await T().update({data:u.r.data,updated_at:now}).match(m).select('id')}
       if(q.error)throw q.error;if(q.data&&!q.data.length&&u.isNew)throw new Error('DENIED')}
     snap[u.k]=u.j}
   for(const d of dels){const q=await T().delete().match({sport:sp,kind:d.kind,id:d.id});if(q.error)throw q.error;delete snap[d.k]}
  }catch(e){console.error(e);toast('ذخیره روی سرور انجام نشد؛ دوباره تلاش می‌شود')}
  busy=false;if(dirty)push()}
 I.changed=()=>{clearTimeout(timer);timer=setTimeout(()=>{timer=null;push()},700)};
 addEventListener('online',()=>push());
 try{
  const p=await I.init();
  if(!p||!I.sports().includes(sp)){location.replace('../');return}
  document.body.classList.toggle('ru',I.isUser());
  const hb=document.getElementById('hb');
  if(hb)hb.insertAdjacentHTML('beforebegin',`<span style="margin-inline-start:auto;font-size:12px;font-weight:400">${(p.full_name||p.username).replace(/[<&]/g,'')}</span><button id="lgo" style="background:none;border:1px solid currentColor;border-radius:8px;padding:2px 8px;font:inherit;font-size:12px;color:inherit">خروج</button>`);
  if(hb)hb.style.marginInlineStart='0';
  const lg=document.getElementById('lgo');if(lg)lg.onclick=async()=>{await I.logout();location.replace('../')};
  const loadLock=async()=>{try{const{data}=await I.sb.from('sport_settings').select('locked').eq('sport',sp).maybeSingle();I.locked=!!(data&&data.locked)}catch(e){I.locked=false}
   const on=I.locked&&I.isUser();document.body.classList.toggle('locked',on);let b=document.getElementById('lockbar');
   if(on&&!b){const h=document.querySelector('header');if(h)h.insertAdjacentHTML('afterend','<div id="lockbar" style="background:#fff3cd;color:#664d03;padding:8px 14px;font-size:13px;text-align:center">ویرایش توسط مدیر بسته شده است؛ فقط می‌توانید اطلاعات را ببینید.</div>')}else if(!on&&b)b.remove()};
  await loadLock();
  const rows=await pull();
  if(!rows.length&&o.has(S0)&&p.role!=='user'&&confirm('اطلاعات سرور خالی است. اطلاعات ذخیره‌شده روی این دستگاه به سرور منتقل شود؟')){o.set(S0);snap={};await push()}
  else{if(rows.length&&o.has(S0)){try{if(!localStorage.getItem(o.key+'-backup'))localStorage.setItem(o.key+'-backup',J(S0))}catch(e){}}
       o.set(o.from(rows));snap=mkSnap(o.get())}
  o.render();
  (async()=>{if(I.isUser())return;let ch=false;for(const t of(o.get().teams||[])){const f=t.file;if(f&&f.d&&I.canWrite('roster',t.id)){try{t.file=await I.uploadBlob(sp,t.id,await(await fetch(f.d)).blob(),f.n);ch=true}catch(e){console.error(e)}}}if(ch){I.changed();o.render()}})();   // انتقال فایل‌های قدیمی داخل دیتابیس به Storage
  document.addEventListener('visibilitychange',async()=>{
   if(document.visibilityState!=='visible'||busy||dirty||timer||(o.busy&&o.busy()))return;
   try{await loadLock();const r=await pull();o.set(o.from(r));snap=mkSnap(o.get());o.render()}catch(e){}});
 }catch(e){console.error(e);toast('اتصال به سرور برقرار نشد؛ صفحه را دوباره باز کنید')}
};
})();

/* ===== فایل‌ها روی Supabase Storage ===== */
(function(){
const I=window.ISport,BK='team-files',EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
const shrink=f=>new Promise((ok,no)=>{const im=new Image(),u=URL.createObjectURL(f);im.onload=()=>{const k=Math.min(1,1600/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?ok(b):no(new Error('IMG')),'image/jpeg',.8)};im.onerror=()=>no(new Error('IMG'));im.src=u});
I.uploadBlob=async(sport,team,blob,name)=>{const type=blob.type||'',ext=EXT[type];if(!ext)throw new Error('TYPE');if(blob.size>5*1024*1024)throw new Error('SIZE');
 const path=sport+'/'+team+'/'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)+'.'+ext;
 const{error}=await I.sb.storage.from(BK).upload(path,blob,{contentType:type,upsert:false});if(error)throw error;return{n:name,p:path,t:type}};
I.uploadFile=async(sport,team,file)=>{let b=file;if(/^image\//.test(file.type))b=await shrink(file);else if(file.type!=='application/pdf')throw new Error('TYPE');return I.uploadBlob(sport,team,b,file.name)};
I.fileUrl=async p=>{const{data,error}=await I.sb.storage.from(BK).createSignedUrl(p,3600);if(error)throw error;return data.signedUrl};
I.openFile=async p=>{try{window.open(await I.fileUrl(p),'_blank')}catch(e){alert('باز کردن فایل ممکن نشد')}};
I.removeFile=async p=>{try{await I.sb.storage.from(BK).remove([p])}catch(e){}};
I.hydrate=root=>{if(!root||!root.querySelectorAll)return;root.querySelectorAll('img[data-path]').forEach(async im=>{try{im.src=await I.fileUrl(im.dataset.path)}catch(e){}})};
})();

/* ===== گزارش چاپی تیم‌ها (بازیکنان، سایزها و عکس لباس) ===== */
(function(){
const I=window.ISport,ORD=['S','M','L','XL','2XL','3XL'];
const esc=t=>String(t==null?'':t).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
const szLine=m=>ORD.concat(Object.keys(m).filter(k=>!ORD.includes(k))).filter(k=>m[k]).map(k=>k+' × '+m[k]).join('، ');
I.reportHtml=o=>{
 const tot={};let np=0;
 const teams=(o.teams||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 const blocks=teams.map(t=>{
  const pl=t.players||[],cp=pl.find(p=>p.id===t.cap),sz={},f=t.file;
  pl.forEach(p=>{np++;if(p.sz){sz[p.sz]=(sz[p.sz]||0)+1;tot[p.sz]=(tot[p.sz]||0)+1}});
  const img=!f?'<div class="rep-noimg">فایل لباس ثبت نشده</div>':f.p?(/^image/.test(f.t||'')?'<img data-path="'+esc(f.p)+'">':'<div class="rep-noimg">فایل «'+esc(f.n)+'» (PDF) روی سرور ثبت شده است</div>'):(/^data:image/.test(f.d||'')?'<img src="'+f.d+'">':'<div class="rep-noimg">فایل «'+esc(f.n)+'» پیوست شده است</div>');
  const rows=pl.map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(p.no)+'</td><td>'+esc(p.name)+(p.id===t.cap?' ★':'')+'</td><td>'+esc(p.sz||'')+'</td></tr>').join('')||'<tr><td colspan="4">بازیکنی ثبت نشده</td></tr>';
  const meta=[t.level?'سطح: '+esc(t.level):'',cp?'کاپیتان: '+esc(cp.name):'',t.kit?'لباس انتخابی: '+esc(t.kit):'',pl.length+' بازیکن'].filter(Boolean).join(' · ');
  return '<div class="rep-team"><h2>'+esc(t.name)+'</h2><div class="rep-meta">'+meta+'</div><div class="rep-flex"><table><thead><tr><th>#</th><th>شماره</th><th>نام بازیکن</th><th>سایز</th></tr></thead><tbody>'+rows+'</tbody></table><div class="rep-img">'+img+'</div></div>'+(szLine(sz)?'<div class="rep-sz">سایزها: '+szLine(sz)+'</div>':'')+'</div>'}).join('');
 const sum=Object.keys(tot).length?'<div class="rep-team rep-tot"><h2>جمع کل سایزها (برای سفارش لباس)</h2><table><thead><tr>'+ORD.concat(Object.keys(tot).filter(k=>!ORD.includes(k))).filter(k=>tot[k]).map(k=>'<th>'+esc(k)+'</th>').join('')+'<th>جمع</th></tr></thead><tbody><tr>'+ORD.concat(Object.keys(tot).filter(k=>!ORD.includes(k))).filter(k=>tot[k]).map(k=>'<td>'+tot[k]+'</td>').join('')+'<td>'+Object.values(tot).reduce((a,b)=>a+b,0)+'</td></tr></tbody></table></div>':'';
 return '<h1 class="rep-title">گزارش تیم‌ها — '+esc(o.title||'')+(o.date?' <small>('+esc(o.date)+')</small>':'')+'<br><small>'+teams.length+' تیم · '+np+' بازیکن</small></h1>'+blocks+sum};
const CSS='#rep{position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;background:#fff;color:#111;overflow:auto;padding:16px;font-family:Vazirmatn,Tahoma,sans-serif;font-size:14px;direction:rtl}.rep-bar{position:sticky;top:0;background:#fff;padding:6px 0 10px;display:flex;gap:8px;align-items:center}.rep-bar button{font:inherit;padding:8px 14px;border:1px solid #999;border-radius:8px;background:#fdd23c;color:#111}.rep-title{text-align:center;margin:6px 0 14px;font-size:20px}.rep-title small{font-weight:400;font-size:13px;color:#555}.rep-team{border:1px solid #ccc;border-radius:8px;padding:12px;margin-bottom:14px;break-inside:avoid;page-break-inside:avoid}.rep-team h2{margin:0 0 4px;font-size:18px}.rep-meta{color:#555;margin-bottom:8px;font-size:13px}.rep-flex{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap}.rep-team table{border-collapse:collapse;flex:1;min-width:240px}.rep-team th,.rep-team td{border:1px solid #bbb;padding:4px 8px;text-align:center;color:#111!important;white-space:normal!important;background:#fff!important}.rep-team th{background:#f3f3f3!important;font-weight:700}.rep-img{flex:0 0 220px;max-width:100%}.rep-img img{width:100%;border:1px solid #ccc;border-radius:6px}.rep-noimg{border:1px dashed #aaa;padding:20px 8px;text-align:center;color:#777;font-size:12px}.rep-sz{margin-top:8px;font-weight:700}@media print{body>*:not(#rep){display:none!important}#rep{position:static;overflow:visible;padding:0}.rep-bar{display:none}}';
I.report=async o=>{
 if(!document.getElementById('rep-css')){const st=document.createElement('style');st.id='rep-css';st.textContent=CSS;document.head.appendChild(st)}
 const old=document.getElementById('rep');if(old)old.remove();
 const h=document.createElement('div');h.id='rep';
 h.innerHTML='<div class="rep-bar"><button id="rep-print">چاپ / ذخیره PDF</button><button id="rep-close">بستن</button><span id="rep-st">در حال بارگذاری تصاویر...</span></div>'+I.reportHtml(o);
 document.body.appendChild(h);
 h.querySelector('#rep-close').onclick=()=>h.remove();
 h.querySelector('#rep-print').onclick=()=>window.print();
 await Promise.all([...h.querySelectorAll('img')].map(async im=>{try{if(im.dataset.path)im.src=await I.fileUrl(im.dataset.path);await new Promise(r=>{if(im.complete&&im.src)r();else{im.onload=im.onerror=r}})}catch(e){}}));
 const st=h.querySelector('#rep-st');if(st)st.textContent='';
};
})();
