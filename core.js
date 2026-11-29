/* iSport core: اتصال به Supabase، ورود و نقش‌ها */
(function(){
const C=window.ISPORT_CONFIG||{};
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
 if(error)throw new Error(/confirm/i.test(error.message)?'NOCONFIRM':/fetch|network/i.test(error.message)?'NET':'BADLOGIN');
 I.user=data.user;return I.loadProfile()};
I.logout=async()=>{try{await I.sb.auth.signOut()}catch(e){}I.user=null;I.profile=null};
})();
