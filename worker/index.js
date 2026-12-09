const HF='https://huggingface.co/datasets/BAAI-Agents/SWITCH/resolve/main/';
const SOURCES=[['generation','data2generate_query/queries.json','data2generate_query/'],['mcq','mcq_hf_1500/data.jsonl','mcq_hf_1500/'],['openqa','openqa_hf_500/data.jsonl','openqa_hf_500/']];
const SCENES=[['elevator',/elevator|lift|floor button|电梯/i],['kitchen',/kitchen|range hood|microwave|oven|stove|cook|rice cooker|厨房|微波|烤箱/i],['bathroom',/bath|toilet|shower|faucet|sink|sanitary|浴室|淋浴/i],['beverage',/water|coffee|drink|dispenser|kettle|饮水|咖啡/i],['cleaning',/washing|laundry|vacuum|clean|洗衣|清洁/i],['office',/printer|office|copier|打印|办公/i],['building',/door|gate|access|air con|thermostat|门禁|空调/i],['lighting',/light|lamp|switch|bedside|照明|灯光/i]];
let caseCache,caseCacheAt=0;
const json=(v,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store'}});
const clean=(v,max=5000)=>String(v??'').trim().slice(0,max);
const isAdmin=(req,env)=>!!env.ADMIN_USER_ID&&req.headers.get('oai-authenticated-user-id')===env.ADMIN_USER_ID;
function sceneOf(row){
  const family=clean(row.device_family,50).toLowerCase();
  const direct={light:'lighting',drink:'beverage',kitchen:'kitchen',cleaning:'cleaning',office:'office',sanitaryware:'bathroom',bathroom:'bathroom',elevator:'elevator'}[family];
  if(direct)return direct;
  const primary=[row.goal_text,clean(row.question).split(/\n[A-D]\.\s/)[0],row.next_action].filter(Boolean).join(' ');
  const match=SCENES.find(([,re])=>re.test(primary));if(match)return match[0];
  const options=(row.choices||[]).map(c=>c.text||'').join(' ');
  return SCENES.find(([,re])=>re.test(options))?.[0]||(family==='building'?'building':'other');
}
function videoOf(row,kind){
  if(kind==='generation')return row.review_video_path?{path:row.review_video_path,role:'generation'}:null;
  if(row.query_video_path)return{path:row.query_video_path,role:'query'};
  const option=(row.choices||[]).flatMap(c=>c.media||[]).find(x=>x.type==='video')||(row.media||[]).find(x=>x.type==='video');
  return option?.path?{path:option.path,role:'option'}:null;
}
async function getCases(){
  if(caseCache&&Date.now()-caseCacheAt<900000)return caseCache;
  const outcomes=await Promise.allSettled(SOURCES.map(async([kind,file,root])=>{const res=await fetch(HF+file);if(!res.ok)throw Error(String(res.status));const raw=await res.text();const parsed=file.endsWith('.jsonl')?raw.split(/\r?\n/).filter(Boolean).map(JSON.parse):JSON.parse(raw);const rows=Array.isArray(parsed)?parsed:(parsed.queries||parsed.data||[]);return rows.map(row=>{const video=videoOf(row,kind);if(!video)return null;const poster=kind==='generation'?row.anchor_frame_path:row.query_img_path;const scene=sceneOf(row);const original=clean(row.goal_text||row.question||row.next_action||'Real-world interaction').split(/\n[A-D]\.\s/)[0];const quoted=original.match(/^Overall task:\s*[\"“]([^\"”]+)/i);const generic=/^What visible device or environment state/i.test(original);const labels={elevator:'Elevator interface state',kitchen:'Kitchen control state',bathroom:'Bathroom device state',beverage:'Beverage machine state',cleaning:'Cleaning device state',office:'Office interface state',building:'Building control state',lighting:'Lighting interface state',other:'Real-world interface state'};const title=generic?labels[scene]:(quoted?.[1]||original);return{id:clean(row.id||row.record_id||row.sample_id,100),scene,title:clean(title,180),detail:clean(row.next_action||original,260),kind,clipRole:video.role,video:`/media/${kind}/${video.path.split('/').map(encodeURIComponent).join('/')}`,poster:poster?`/media/${kind}/${poster.split('/').map(encodeURIComponent).join('/')}`:null,source:`https://huggingface.co/datasets/BAAI-Agents/SWITCH/tree/main/${root}`}}).filter(Boolean)}));
  const all=outcomes.flatMap(x=>x.status==='fulfilled'?x.value:[]);if(!all.length)throw Error('Dataset unavailable');
  const selected=[];for(const[scene]of SCENES){const group=all.filter(x=>x.scene===scene).sort((a,b)=>{const rank=x=>x.kind==='generation'?0:x.clipRole==='query'?1:2;return rank(a)-rank(b)});selected.push(...group.slice(0,scene==='kitchen'||scene==='lighting'?3:2))}selected.push(...all.filter(x=>x.scene==='other').slice(0,3));
  caseCache={cases:selected,totalVideoExamples:all.length,source:'BAAI-Agents/SWITCH'};caseCacheAt=Date.now();return caseCache;
}
async function serveMedia(req,path){const m=path.match(/^\/media\/(generation|mcq|openqa)\/(.+)$/);if(!m)return new Response('Not found',{status:404});const root=SOURCES.find(x=>x[0]===m[1])[2];const parts=m[2].split('/').map(decodeURIComponent);if(parts.some(x=>!x||x==='.'||x==='..'||x.includes('\\')))return new Response('Invalid path',{status:400});const headers=new Headers();if(req.headers.has('range'))headers.set('range',req.headers.get('range'));const up=await fetch(HF+root+parts.map(encodeURIComponent).join('/'),{headers});const out=new Headers();for(const key of ['content-type','content-length','content-range','accept-ranges','etag'])if(up.headers.has(key))out.set(key,up.headers.get(key));out.set('cache-control','public, max-age=86400');return new Response(up.body,{status:up.status,headers:out})}
async function submit(req,env){
  if(!env.DB||!env.BUCKET)return json({error:'Submissions are unavailable.'},503);
  if(Number(req.headers.get('content-length')||0)>65*1024*1024)return json({error:'Upload exceeds 65 MB.'},413);
  let form;try{form=await req.formData()}catch{return json({error:'Invalid form data.'},400)}
  if(form.get('website'))return json({ok:true,id:'received'});
  const kind=clean(form.get('kind'),16),title=clean(form.get('title'),160),description=clean(form.get('description'),5000),name=clean(form.get('name'),120),email=clean(form.get('email'),254).toLowerCase();
  if(!['data','idea'].includes(kind)||title.length<4||description.length<20||name.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'Complete the contribution type, title, description, name and email.'},400);
  if(form.get('rights')!=='yes')return json({error:'Please confirm your right to share this material.'},400);
  const files=form.getAll('files').filter(x=>x&&typeof x==='object'&&'size'in x&&x.size);
  if(files.length>3||files.some(x=>x.size>30*1024*1024)||files.reduce((n,x)=>n+x.size,0)>60*1024*1024)return json({error:'Use up to three files, 30 MB each, 60 MB total.'},413);
  if(files.some(x=>!/^(image\/(jpeg|png|webp)|video\/(mp4|quicktime|webm))$/.test(x.type)))return json({error:'Use JPG, PNG, WebP, MP4, MOV or WebM.'},400);
  const id=crypto.randomUUID(),fields=['scene','country','device','goal','steps','ui_feedback','world_feedback','outcome','links'].map(k=>clean(form.get(k),k==='steps'?3000:1000)),allowPublic=form.get('allow_public')==='yes'?1:0,stored=[];
  try{
    await env.DB.prepare('INSERT INTO submissions (id,kind,title,description,scene,country,device,goal,steps,ui_feedback,world_feedback,outcome,links,name,email,allow_public) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,kind,title,description,...fields,name,email,allowPublic).run();
    for(const file of files){const aid=crypto.randomUUID(),key=`submissions/${id}/${aid}`;await env.BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type}});stored.push(key);await env.DB.prepare('INSERT INTO attachments (id,submission_id,object_key,file_name,mime_type,size_bytes) VALUES (?,?,?,?,?,?)').bind(aid,id,key,clean(file.name,240),file.type,file.size).run()}
    return json({ok:true,id,status:'pending'},201);
  }catch{for(const key of stored)await env.BUCKET.delete(key).catch(()=>{});await env.DB.prepare('DELETE FROM attachments WHERE submission_id=?').bind(id).run().catch(()=>{});await env.DB.prepare('DELETE FROM submissions WHERE id=?').bind(id).run().catch(()=>{});return json({error:'Could not save your contribution. Please retry.'},503)}
}
async function community(env){if(!env.DB)return json({items:[]});const rows=await env.DB.prepare("SELECT id,kind,title,description,scene,country,device,links,name,created_at FROM submissions WHERE status='approved' AND allow_public=1 ORDER BY created_at DESC LIMIT 24").all();return json({items:rows.results})}
async function metrics(req,env,path){
  if(!env.DB)return json({error:'Metrics are unavailable.'},503);
  const visitor=clean(req.headers.get('x-switch-visitor'),36);
  const validVisitor=/^[a-f0-9-]{36}$/i.test(visitor);
  if(path==='/api/metrics/view'&&req.method==='POST')await env.DB.prepare("UPDATE site_metrics SET value=value+1 WHERE key='views'").run();
  else if(path==='/api/metrics/like'&&req.method==='POST'){
    if(!validVisitor)return json({error:'Invalid visitor ID.'},400);
    const body=await req.json().catch(()=>({}));
    if(typeof body.liked!=='boolean')return json({error:'Invalid like state.'},400);
    if(body.liked)await env.DB.prepare('INSERT OR IGNORE INTO site_likes (visitor_id) VALUES (?)').bind(visitor).run();
    else await env.DB.prepare('DELETE FROM site_likes WHERE visitor_id=?').bind(visitor).run();
  }else if(path!=='/api/metrics'||req.method!=='GET')return json({error:'Not found'},404);
  const [views,likes,liked]=await Promise.all([
    env.DB.prepare("SELECT value FROM site_metrics WHERE key='views'").first(),
    env.DB.prepare('SELECT COUNT(*) AS total FROM site_likes').first(),
    validVisitor?env.DB.prepare('SELECT visitor_id FROM site_likes WHERE visitor_id=?').bind(visitor).first():Promise.resolve(null)
  ]);
  return json({views:views?.value||0,likes:likes?.total||0,liked:!!liked});
}
async function adminApi(req,env,path){if(!isAdmin(req,env))return json({error:'Unauthorized'},403);if(!env.DB)return json({error:'Database unavailable'},503);if(path==='/api/admin/submissions'&&req.method==='GET'){const rows=await env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 100').all();const items=rows.results||[];if(items.length){const ids=items.map(x=>x.id);const attachments=await env.DB.prepare(`SELECT id,submission_id,file_name,mime_type,size_bytes FROM attachments WHERE submission_id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all();for(const item of items)item.attachments=(attachments.results||[]).filter(x=>x.submission_id===item.id)}return json({items})}const attachment=path.match(/^\/api\/admin\/attachments\/([a-f0-9-]+)$/);if(attachment&&req.method==='GET'){if(!env.BUCKET)return json({error:'Storage unavailable'},503);const row=await env.DB.prepare('SELECT object_key,file_name,mime_type FROM attachments WHERE id=?').bind(attachment[1]).first();if(!row)return json({error:'Not found'},404);const file=await env.BUCKET.get(row.object_key);if(!file)return json({error:'File unavailable'},404);return new Response(file.body,{headers:{'content-type':row.mime_type||'application/octet-stream','content-disposition':`attachment; filename*=UTF-8''${encodeURIComponent(row.file_name)}`,'x-content-type-options':'nosniff','cache-control':'private, no-store'}})}const m=path.match(/^\/api\/admin\/submissions\/([a-f0-9-]+)$/);if(m&&req.method==='PATCH'){const body=await req.json().catch(()=>({}));if(!['approved','rejected','pending'].includes(body.status))return json({error:'Invalid status'},400);const row=await env.DB.prepare('SELECT allow_public FROM submissions WHERE id=?').bind(m[1]).first();if(!row)return json({error:'Not found'},404);if(body.status==='approved'&&!row.allow_public)return json({error:'Contributor did not permit public display.'},400);await env.DB.prepare('UPDATE submissions SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(body.status,m[1]).run();return json({ok:true})}return json({error:'Not found'},404)}
export default{async fetch(req,env){const path=new URL(req.url).pathname;try{if(path==='/'||path==='/admin')return new Response(PAGE,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'public, max-age=300'}});if(path==='/api/cases'&&req.method==='GET')return json(await getCases());if(path.startsWith('/api/metrics'))return metrics(req,env,path);if(path==='/api/community'&&req.method==='GET')return community(env);if(path==='/api/submissions'&&req.method==='POST')return submit(req,env);if(path==='/api/admin/session')return json({admin:isAdmin(req,env)});if(path.startsWith('/api/admin/'))return adminApi(req,env,path);if(path.startsWith('/media/'))return serveMedia(req,path);return new Response('Not found',{status:404})}catch{return json({error:'Service temporarily unavailable.'},503)}}};
