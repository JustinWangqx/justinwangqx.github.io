'use strict';
const {modules,notes}=window.bank;
const el=id=>document.getElementById(id);
const icon=name=>'<svg aria-hidden="true" class="icon"><use href="#'+name+'"/></svg>';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const topicName=q=>modules[q.folder].topics[q.topic];
const states={all:'全部', skipped:'跳过', wrong:'做错'};
let scope='', statusFilter='all';
let order='priority', visible=[];
const picked=new Set();
const expanded=new Set(), cache=new Map();
function math(text){
  return text.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g).map((s,i)=>{
    if(i%2===0)return esc(s);
    if(window.bank.formulas)return window.bank.formulas[s]||esc(s);
    const displayMode=s.startsWith('$$'), n=displayMode?2:1;
    return katex.renderToString(s.slice(n,-n),{displayMode,throwOnError:false,trust:false});
  }).join('');
}
function plot(q){
  if(q.graph)return '<img class="graph" alt="'+esc(q.alt)+'" src="'+q.graph+'">';
  const [x,y,w,h]=q.diagram;
  return '<span class="plot" style="aspect-ratio:'+w+'/'+h+';--ratio:'+w/h+'"><img alt="'+esc(q.alt)+'" src="'+q.image+'" style="width:'+q.size[0]/w*100+'%;left:'+(-x/w*100)+'%;top:'+(-y/h*100)+'%"></span>';
}
function answerText(q){
  const choice=q.Options.find(([label])=>label===q.answer);
  const value=choice ? (q.graphOptions?'':choice[1]) : q.answer;
  return [value,q.extra].filter(Boolean).map(math).join(' · ')+
    (q.answerGraph?'<img class="answerGraph" src="'+q.answerGraph+'" alt="'+esc(q.answerDiagram)+'">':'');
}
function answerLabel(q){
  return q.Options.length?'　'+(q.numbered?'第 '+q.answer+' 行':q.answer):'';
}
function card(q){
  if(cache.has(q.id))return cache.get(q.id);
  const skipped=q.status==='skipped';
  const diagram=(q.graph||q.diagram)?'<button class="diagram" data-zoom="'+q.id+'" aria-label="放大配图">'+plot(q)+icon('zoom')+'</button>':'';
  const options=q.Options.map(([l,v])=>'<div class="choice" data-letter="'+l+'"><b>'+l+'</b><span>'+math(v)+'</span></div>').join('');
  const grid=options&&!q.graphOptions?'<div class="choices'+(q.wide?' wide':q.Options.length===5?' five':'')+'" lang="en">'+options+'</div>':'';
  const text='<div class="meta"><input type="checkbox" data-pick="'+q.id+'" aria-label="勾选 '+q.id+' 导出"><span class="badge '+q.status+'">'+icon(skipped?'skip':'wrong')+states[q.status]+'</span>'+
    '<a class="qid" href="#'+q.id+'">'+q.id+'</a>'+
    '<button class="topic" data-scope="'+q.folder+'/'+q.topic+'">'+q.topic+' · '+esc(topicName(q))+'</button>'+
    (q.inferred?'<span class="small">推定</span>':'')+
    '<span class="spacer"></span>'+(q.difficulty?'<span class="hard">'+esc(q.difficulty)+'</span>':'')+
    (q.seconds!=null?'<span class="time">'+icon('time')+q.seconds+' s</span>':'')+
    (q.image?'<button class="photo" data-original="'+q.id+'">'+icon('photo')+'原图</button>':'')+'</div>'+
    '<div class="question" lang="en">'+q.Question.map((s,i)=>'<p>'+math(s)+'</p>'+(i+1===(q.diagramAfter||1)?diagram:'')).join('')+'</div>'+grid+
    '<div class="cardfoot"><div class="source">'+[q.number,q.source].filter(Boolean).join(' · ')+(q.clipped?' <span>截图底部截断</span>':'')+'</div>'+
    '<button class="reveal" data-expand="'+q.id+'" aria-controls="answer-'+q.id+'"><span></span>'+icon('down')+'</button></div>'+
    '<section class="solution" id="answer-'+q.id+'"><div class="answer"><strong>正确答案'+answerLabel(q)+'</strong><span>'+answerText(q)+'</span>'+
    (q.graphOptions&&q.chosen?'<span class="incorrect">原选项 '+esc(q.chosen)+'</span>':'')+
    '</div></section>';
  cache.set(q.id,text);
  return text;
}
function showAnswer(article,q){
  const open=expanded.has(q.id);
  article.querySelector('.solution').hidden=!open;
  article.classList.toggle('open',open);
  const b=article.querySelector('.reveal');
  b.setAttribute('aria-expanded',open);
  b.querySelector('span').textContent=open?'收起答案':'查看答案';
  for(const c of article.querySelectorAll('.choice')){
    c.classList.toggle('correct',open && c.dataset.letter===q.answer);
    c.classList.toggle('incorrect',open && c.dataset.letter===q.chosen);
  }
}
const paths={'':'全部题目'};
function navigation(){
  const button=(value,label,count,cls)=>'<button data-scope="'+value+'" class="'+cls+'" aria-pressed="'+(scope===value)+'">'+label+'<small>'+count+'</small></button>';
  let html=button('',icon('layers')+'全部题目',notes.length,'module');
  for(const [name,mod] of Object.entries(modules)){
    const rows=notes.filter(q=>q.folder===name);
    paths[name]=mod.name;
    html+=button(name,icon('book')+mod.name,rows.length,'module');
    if(!rows.length)continue;
    html+='<div class="sub">';
    for(const [code,title] of Object.entries(mod.topics)){
      const count=rows.filter(q=>q.topic===code).length;
      if(!count)continue;
      const value=name+'/'+code;
      paths[value]=code+' · '+title;
      html+=button(value,'<span class="code">'+code+'</span><span>'+esc(title)+'</span>',count,'leaf');
    }
    html+='</div>';
  }
  el('tree').innerHTML=html;
  el('selectTopic').replaceChildren(...Object.entries(paths).map(([val,label])=>new Option(label,val,false,val===scope)));
}
function render(){
  const terms=el('query').value.toLowerCase().trim().split(/\s+/);
  const matches=notes.filter(q=>{
    if(scope && scope!==q.folder && scope!==q.folder+'/'+q.topic)return false;
    const s=[q.title,q.id,q.source,q.number,q.topic,topicName(q),modules[q.folder].name,...q.tags,...q.Question,q.added].join(' ').toLowerCase();
    return terms.every(t=>s.includes(t));
  });
  const rows=sorted(matches.filter(q=>statusFilter==='all'||q.status===statusFilter));
  visible=rows;
  for(const b of el('order').children)b.setAttribute('aria-pressed',b.dataset.order==='priority'?order==='priority':order!=='priority');
  el('direction').hidden=order==='priority';
  el('direction').textContent=order==='oldest'?'最早在前 ↑':'最新在前 ↓';
  el('heading').textContent=paths[scope];
  el('filters').innerHTML=Object.entries(states).map(([k,v])=>'<button data-status="'+k+'" aria-pressed="'+(statusFilter===k)+'">'+v+' <b>'+matches.filter(q=>k==='all'||q.status===k).length+'</b></button>').join('');
  el('jump').innerHTML=rows.map(q=>'<a href="#'+q.id+'" class="'+q.status+'" title="'+states[q.status]+' · '+esc(q.title)+'">'+q.id+'</a>').join('');
  document.querySelector('.jump').hidden=!rows.length;
  el('result').textContent=rows.length+' 道题';
  let lastHour='';
  el('list').replaceChildren(...rows.flatMap(q=>{
    const item=document.createElement('article');
    item.id=q.id;
    item.innerHTML=card(q);
    showAnswer(item,q);
    if(order==='priority'||lastHour===q.added)return [item];
    lastHour=q.added;
    const h=document.createElement('h2');
    h.className='date';
    h.textContent=q.added.slice(0,13)+' 时收录';
    return [h,item];
  }));
  syncPicks();
  if(!rows.length)el('list').innerHTML='<div class="empty">'+(notes.some(q=>q.folder===scope)?'没有匹配的题目':scope in modules?'该科目暂未收录题目':'没有匹配的题目')+'<button id="reset">返回全部题目</button></div>';
}
function refresh(){
  history.replaceState(null,'',location.href.split('#')[0]);
  render(); window.scrollTo(0,0);
}
function choose(value){
  scope=value; navigation(); refresh();
}
function view(q,zoom){
  el('caption').textContent=q.id+(zoom?' · 题图':' · 原始截图');
  el('original').hidden=!q.image;
  if(q.image)el('original').href=q.image;
  el('media').innerHTML=zoom?plot(q):'<img src="'+q.image+'" alt="原始截图">';
  el('viewer').showModal();
  el('media').scrollTop=0;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,dialog');
  if(!b)return;
  const d=b.dataset;
  if(d.scope!==undefined)choose(d.scope);
  else if(d.status){statusFilter=d.status;refresh()}
  else if(d.expand){
    const id=d.expand;
    if(expanded.has(id))expanded.delete(id);else expanded.add(id);
    showAnswer(el(id),notes.find(q=>q.id===id));
  }
  else if(d.order){order=d.order;refresh()}
  else if(b.id==='direction'){order=order==='oldest'?'newest':'oldest';refresh()}
  else if(b.id==='clear'){picked.clear();syncPicks()}
  else if(b.id==='cancel')el('export').close();
  else if(b.id==='confirm')printPicked();
  else if(d.original||d.zoom)view(notes.find(q=>q.id===(d.original||d.zoom)),!!d.zoom);
  else if(b.id==='printBtn')preview();
  else if(b.id==='closeBtn'||e.target===el('viewer'))el('viewer').close();
  else if(b.id==='reset'){el('query').value='';statusFilter='all';choose('')}
});
el('query').addEventListener('input',refresh);
el('selectTopic').onchange=e=>choose(e.target.value);
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
    e.preventDefault();el('query').focus();el('query').select();
  }
});
function sorted(rows){
  if(order==='priority')return rows;
  const direction=order==='oldest'?1:-1;
  return rows.sort((a,b)=>direction*(a.added.localeCompare(b.added)||a.sequence-b.sequence));
}
function syncPicks(){
  const n=visible.filter(q=>picked.has(q.id)).length;
  el('allRows').checked=n>0&&n===visible.length;
  el('allRows').indeterminate=n>0&&n<visible.length;
  el('allRows').disabled=!visible.length;
  for(const input of el('list').querySelectorAll('[data-pick]')){
    input.checked=picked.has(input.dataset.pick);
  }
  el('count').textContent=picked.size;
  el('clear').hidden=!picked.size;
  el('summary').textContent=picked.size?'已选 '+picked.size+' 题'+(picked.size>n?'（含其他筛选下的 '+(picked.size-n)+' 题）':''):'';
}
function selectId(id,on){if(on)picked.add(id);else picked.delete(id)}
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='allRows')visible.forEach(q=>selectId(q.id,t.checked));
  else if(t.dataset.pick)selectId(t.dataset.pick,t.checked);
  else return;
  syncPicks();
  if(el('export').open)updateCount();
});
function updateCount(){
  el('selectionInfo').textContent='已勾选 '+picked.size+' 题，勾选或取消以调整导出内容。';
  el('confirm').disabled=!picked.size;
}
function preview(){
  const candidates=sorted(notes.filter(q=>picked.has(q.id)||visible.includes(q)));
  el('exportItems').innerHTML=candidates.map(q=>'<label><input type="checkbox" data-pick="'+q.id+'" '+(picked.has(q.id)?'checked':'')+'><b>'+q.id+'</b>'+esc(q.title)+'</label>').join('');
  updateCount();
  el('export').showModal();
}
async function printPicked(){
  const rows=sorted(notes.filter(q=>picked.has(q.id)));
  if(!rows.length)return;
  const paper=el('paper');
  paper.innerHTML='<h1>ESAT · 练习题</h1>';
  rows.forEach((q,i)=>{
    const a=document.createElement('article');
    a.innerHTML=card(q);
    a.querySelector('.meta').replaceChildren((i+1)+'.  '+q.id+'   ·   '+q.topic+'   '+topicName(q));
    a.querySelector('.solution').remove();
    a.querySelector('.cardfoot').remove();
    a.removeAttribute('id');
    paper.append(a);
  });
  if(el('withKey').checked){
    const key=document.createElement('section');
    key.className='key';
    key.innerHTML='<h1>ESAT · 答案</h1>'+rows.map((q,i)=>'<div><b>'+(i+1)+'.　'+q.id+answerLabel(q)+'</b><span>'+answerText(q)+'</span></div>').join('');
    paper.append(key);
  }
  await Promise.all([...paper.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
  await document.fonts.ready;
  el('export').close();
  document.body.classList.add('exporting');
  window.print();
}
window.addEventListener('afterprint',()=>{
  document.body.classList.remove('exporting');
  el('paper').replaceChildren();
});

navigation();render();
el(location.hash.slice(1))?.scrollIntoView();
