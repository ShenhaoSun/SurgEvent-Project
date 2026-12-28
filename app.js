'use strict';
const $ = s=>document.querySelector(s), $$ = s=>[...document.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const root=document.documentElement;
function theme(dark){
 root.classList.toggle('dark',dark);
 $('.theme use').setAttribute('href',dark?'#sun':'#moon');
 $('.theme').setAttribute('aria-label',dark?'Use light theme':'Use dark theme');
}
try{theme(localStorage.getItem('surgevent-theme')==='dark')}catch{}
$('.theme').onclick=()=>{theme(!root.classList.contains('dark'));try{localStorage.setItem('surgevent-theme',root.classList.contains('dark')?'dark':'light')}catch{}};

const cases=[
 {id:'fold',name:'Tissue fold',title:'Bleeding · Tissue fold',target:1.84,tip:'Watch the slit as the right instrument withdraws. A narrow trail of blood follows the fold in SurgEvent.'},
 {id:'leakage',name:'Bile leakage',title:'Bile leakage · Opening',target:2.56,tip:'Watch for the first visible outflow of bile near the tissue opening as the instrument moves.'},
 {id:'contact',name:'Tool contact',title:'Bleeding · Tool contact',target:1.58,tip:'Compare the area just below the instrument tip. Localized bleeding remains visible as the instrument moves.'},
 {id:'grasper',name:'Lower grasper',title:'Bleeding · Grasper',target:2.16,tip:'Follow the lower grasper. Compare when blood first gathers near its tip and how it spreads.'},
 {id:'suture',name:'Suture line',title:'Bleeding · Suture line',target:2.04,tip:'Follow the lower suture and compare how the blood trail changes as the instrument moves.'}
];
const v=$('#comparison'),screenEl=$('#screen'),player=$('#player'),seek=$('#seek'),picker=$('#case'),fullDemo=$('#fullDemo');
const fps=16,last=92, stacked=matchMedia('(max-width:580px) and (orientation:portrait)');
let index=0,toastTimer,previousPosition=0,wasPlaying=false,offscreen=true,autoResume=false;
const canvas=document.createElement('canvas');
canvas.id='rightView';canvas.width=828;canvas.height=476;canvas.setAttribute('aria-hidden','true');v.after(canvas);
const ctx=canvas.getContext('2d');
function tick(){
 const t=v.currentTime||0,frame=Math.min(last,Math.floor(t*fps+0.0001));
 if(+seek.value!==frame) seek.value=frame;
 $('#counter').firstChild.nodeValue=t.toFixed(2)+' ';
 $('.track').style.setProperty('--percent',(frame/last*100)+'%');
 seek.setAttribute('aria-valuetext','Frame '+(frame+1)+' of 93, '+t.toFixed(2)+' seconds');
 if(player.classList.contains('expanded')&&stacked.matches&&v.readyState>=2)
  ctx.drawImage(v,828,0,828,476,0,0,828,476);
}
function playback(){
 const label=v.paused?'Play':'Pause';
 for(const button of [$('#toggle'),$('.overlay')]){
  button.querySelector('use').setAttribute('href','#'+label.toLowerCase());
  button.setAttribute('aria-label',label+' comparison');
 }
}
function toast(message){
 clearTimeout(toastTimer);$('#toast').textContent=message;toastTimer=setTimeout(()=>$('#toast').textContent='',3000)
}
function play(){v.play().catch(()=>playback())}
function toggle(){autoResume=false;if(v.paused)play();else v.pause()}
$('#toggle').onclick=$('.overlay').onclick=toggle;
function setFrame(frame){
 autoResume=false;v.pause();v.currentTime=(Math.max(0,Math.min(last,frame))+.001)/fps;tick();
}
$('#frameBack').onclick=()=>setFrame(+seek.value-1);
$('#frameNext').onclick=()=>setFrame(+seek.value+1);
seek.oninput=()=>setFrame(+seek.value);
$('#rate').onchange=()=>v.playbackRate=+$('#rate').value;
$('#jump').onclick=$('#marker').onclick=()=>{
 autoResume=false;v.pause();v.currentTime=cases[index].target;tick()
};
v.onloadedmetadata=()=>{v.playbackRate=+$('#rate').value;tick()};
v.onseeked=v.onloadeddata=v.ontimeupdate=tick;
v.onplay=playback;v.onpause=playback;
v.onerror=()=>toast('Could not open this clip. Keep the assets folder beside index.html.');
if(v.requestVideoFrameCallback){
 function onFrame(){tick();v.requestVideoFrameCallback(onFrame)}
 v.requestVideoFrameCallback(onFrame)
}else{
 const raf=()=>{if(!v.paused)tick();requestAnimationFrame(raf)};raf();
}
function revealCase(){
 const list=$('.caseList'),item=list.children[index];
 if(item&&list.scrollWidth>list.clientWidth)list.scrollLeft=item.offsetLeft+(item.offsetWidth-list.clientWidth)/2;
}
addEventListener('resize',revealCase);
function change(i,updateURL=false){
 const shouldPlay=updateURL?(!v.paused||autoResume):!reduce;
 index=(i+cases.length)%cases.length;
 const c=cases[index],time=(index?'≈ ':'')+c.target.toFixed(2)+' s';
 picker.value=c.id;
 v.pause();
 // A gallery thumbnail may come from a later frame. Always start the player at time zero.
 ctx.clearRect(0,0,canvas.width,canvas.height);
 v.src='assets/'+c.id+'.mp4';v.load();
 $('#lookText').textContent=c.tip;
 $('#jump span').textContent='Target '+time;
 $('.track').style.setProperty('--point',100*c.target*fps/last+'%');
 $('#marker').title=$('#jump').title='Jump to target '+time+(index?' (estimated from demo marker)':'');
 $('#marker').setAttribute('aria-label',$('#marker').title);
 $$('.caseList button').forEach((b,j)=>b.setAttribute('aria-pressed',index===j));
 if(updateURL){
  try{history.replaceState(null,'','#case='+c.id)}catch{location.hash='case='+c.id}
 }
 revealCase();
 autoResume=shouldPlay&&offscreen;
 if(shouldPlay&&!offscreen)play();
 tick();
}
cases.forEach((c,i)=>{
 picker.add(new Option(c.title,c.id));
 const b=document.createElement('button');b.innerHTML='<span class="thumb" style="background-image:url(assets/'+c.id+'.jpg)"></span><span>'+c.name+'</span>';
 b.onclick=()=>{
  change(i,true);
  if(player.getBoundingClientRect().bottom>innerHeight)player.scrollIntoView({block:'center'});
 };$('.caseList').appendChild(b)
});
picker.onchange=()=>change(picker.selectedIndex,true);
$('#previous').onclick=()=>change(index-1,true);$('#next').onclick=()=>change(index+1,true);
function loadHash(){
 if(location.hash==='#teaser')$('#teaser').open=true;
 const i=cases.findIndex(c=>location.hash==='#case='+c.id);
 if(i>=0){
  change(i);
  requestAnimationFrame(()=>{revealCase();player.scrollIntoView({block:'center',behavior:'instant'})})
 }
 else if(!v.getAttribute('src'))change(0)
}
loadHash();addEventListener('hashchange',loadHash);
$('#share').onclick=async()=>{
 const link=location.href.split('#')[0]+'#case='+cases[index].id;
 try{await navigator.clipboard.writeText(link);toast(location.protocol==='file:'||['127.0.0.1','localhost'].includes(location.hostname)?'Local case link copied · Works on this device only':'Case link copied')}
 catch{window.prompt('Copy case link',link)}
};
function expand(){
 const on=player.classList.toggle('expanded');
 if(on)previousPosition=scrollY;else scrollTo({top:previousPosition,behavior:'instant'});
 $('#expandBtn use').setAttribute('href',on?'#close':'#expand');
 $('#expandBtn').setAttribute('aria-label',on?'Close enlarged comparison':'Enlarge comparison');
 $('.caseList').inert=on;
 if(!on)requestAnimationFrame(revealCase);
 for(const el of $$('header,.hero,.institutions,.story,footer'))el.inert=on;
 tick();
}
$('#expandBtn').onclick=expand;stacked.addEventListener('change',tick);
addEventListener('keydown',e=>{
 if($('dialog[open]'))return;
 if(e.key==='Escape'&&player.classList.contains('expanded')){expand();return}
 if(!player.contains(document.activeElement)||e.target.matches('select,input')||e.ctrlKey||e.altKey||e.metaKey)return;
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setFrame(+seek.value+(e.key==='ArrowRight'?1:-1))}
});
new IntersectionObserver(([info])=>{
 offscreen=!info.isIntersecting;
 if(offscreen&&!v.paused){autoResume=true;v.pause()}
 if(!offscreen&&autoResume&&!$('dialog[open]')&&fullDemo.paused){play();autoResume=false}
}).observe(screenEl);
const links=$$('header nav a'),header=$('header');
function nav(){
 const current=scrollY+innerHeight>=document.documentElement.scrollHeight-3 ? links.at(-1) : links.filter(a=>$(a.hash).getBoundingClientRect().top<Math.max(135,innerHeight*.22)).at(-1);
 for(const link of links){
  link.classList.toggle('active',link===current);
  if(link===current)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
 }
}
addEventListener('scroll',nav,{passive:true});addEventListener('resize',nav);nav();
function openDialog(dialog){wasPlaying=!v.paused;v.pause();fullDemo.pause();dialog.showModal()}
const figureViewer=$('#figureViewer'), viewport=$('.figureViewport'), zoom=$('#figureZoom');
function setFigureZoom(enabled){
 viewport.classList.toggle('zoomed',enabled);
 zoom.textContent=enabled?'Fit to screen':'Zoom in';
 viewport.scrollTo(0,0);
}
zoom.onclick=()=>setFigureZoom(!viewport.classList.contains('zoomed'));
$$('.figureArt').forEach(button=>button.onclick=event=>{
 const source=button.querySelector('img'), image=viewport.querySelector('img');
 image.width=source.naturalWidth;
 image.height=source.naturalHeight;
 image.src=source.src;
 image.alt=source.alt;
 $('#figureTitle').textContent=button.closest('figure').querySelector('figcaption strong').textContent;
 openDialog(figureViewer);
 setFigureZoom(viewport.clientWidth<950);
 // On small screens the lower panel is the right half of the printed figure.
 if(event.target.matches('img') && button.querySelector('img+img').offsetWidth){
  const panel=event.target.getBoundingClientRect();
  const fraction=(event.clientX-panel.left)/panel.width;
  const panelWidth=image.clientHeight*panel.width/panel.height;
  const left=event.target===source?0:image.clientWidth-panelWidth;
  viewport.scrollLeft=left+fraction*panelWidth-viewport.clientWidth/2;
 }
});
$('button[data-resource="model"]').onclick=()=>openDialog($('#access'));
const chapters=$$('[data-time]'),startFilm=$('#startFilm');
function playDemo(time){
 v.pause();
 fullDemo.controls=true;startFilm.hidden=true;
 if(typeof time==='number')fullDemo.currentTime=time;
 fullDemo.play().catch(()=>{if(fullDemo.paused&&fullDemo.currentTime===0)startFilm.hidden=false});
}
function updateChapters(){
 const active=fullDemo.ended?chapters[0]:chapters.filter(b=>+b.dataset.time<=fullDemo.currentTime).at(-1);
 chapters.forEach(b=>b.setAttribute('aria-pressed',b===active))
}
function revealFilm(){
 const film=$('.film'),bounds=film.getBoundingClientRect();
 if(bounds.top<header.offsetHeight || bounds.bottom>innerHeight){
  const panel=$('#demo');
  if(panel.offsetHeight+header.offsetHeight<=innerHeight)panel.scrollIntoView();
  else film.scrollIntoView({block:'center'});
 }
}
$('[data-demo]').onclick=e=>{
 e.preventDefault();
 if(location.hash!=='#demo') {
  try{history.pushState(null,'','#demo')}catch{location.hash='demo'}
 }
 playDemo();
 revealFilm();
};
startFilm.onclick=()=>{playDemo(0);revealFilm()};
chapters.forEach(b=>b.onclick=()=>{
 playDemo(+b.dataset.time);
 revealFilm();
});
fullDemo.ontimeupdate=updateChapters;
fullDemo.onended=()=>{startFilm.hidden=false;fullDemo.controls=false;updateChapters()};
fullDemo.onplay=()=>{v.pause();startFilm.hidden=true;updateChapters()};
fullDemo.onerror=()=>toast('The presentation could not load. Check the assets folder.');
v.addEventListener('play',()=>fullDemo.pause());
new IntersectionObserver(([entry])=>{
 if(!entry.isIntersecting&&!fullDemo.paused && !document.fullscreenElement && !document.pictureInPictureElement)fullDemo.pause()
}).observe(fullDemo);
$$('dialog').forEach(d=>{
 d.querySelector('.dismiss').onclick=()=>d.close();
 d.onclick=e=>{
 if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}};
 d.onclose=()=>{if(wasPlaying&&!offscreen)play()};
});
// The walkthrough owns its player and never changes the comparison case.
{
 const panel=$('.walkthrough'), film=$('#foldFilm'), range=$('#foldSeek');
 const fold=cases.find(c=>c.id==='fold'), target=fold.target;
 const notes=[
  'The left instrument holds a raised fold of tissue while the right instrument touches the slit.',
  'The right instrument opens its jaws and lifts away from the fold.',
  'The right tip releases the slit margin while the left instrument maintains its grip.',
  'The prompt requests bleeding at 1.84 s. The countdown reaches zero at that target, then turns negative.'
 ];
 const levels=panel.querySelectorAll('[data-level]');
 function selectLevel(button){
  levels.forEach(el=>el.setAttribute('aria-pressed',el===button));
  panel.querySelector('#levelNote').textContent=notes[button.dataset.level];
 }
 levels.forEach(b=>b.onclick=()=>selectLevel(b));
 selectLevel(levels[3]);
 const clock=$('#foldTime'), delta=$('#foldTTE'), toggle=$('#foldPlay');
 let frame;
 function sync(){
  const t=film.currentTime, remaining=Math.round((target-t)*100);
  range.value=t;
  range.style.setProperty('--percent',100*t/range.max+'%');
  clock.textContent=t.toFixed(2);
  delta.textContent=(remaining>0?'+':remaining<0?'−':'')+(Math.abs(remaining)/100).toFixed(2)+' s';
  // Let the slider thumb receive drags when it overlaps the target marker.
  $('#foldMark').style.pointerEvents=Math.abs(remaining)<18?'none':'auto';
  range.setAttribute('aria-valuetext',clock.textContent+' seconds');
 }
 function refresh(){
  sync();
  if(!film.paused)frame=requestAnimationFrame(refresh);
 }
 function playbackState(){
  cancelAnimationFrame(frame);
  const paused=film.paused;
  toggle.setAttribute('aria-label',(paused?'Play':'Pause')+' tissue fold example');
  toggle.querySelector('use').setAttribute('href',paused?'#play':'#pause');
  refresh();
 }
 panel.addEventListener('toggle',()=>{
  if(!panel.open){film.pause();return}
  if(!film.hasAttribute('src')){
   film.src='assets/'+fold.id+'.mp4';
   film.load();
  }
 });
 film.onloadedmetadata=()=>{
  range.max=film.duration;
  $('#foldDuration').textContent=film.duration.toFixed(2);
  range.parentElement.style.setProperty('--target',target/film.duration);
  sync();
 };
 film.onseeked=sync;
 film.onplay=film.onpause=film.onended=playbackState;
 function seekTo(t){film.pause();film.currentTime=t;sync()}
 range.oninput=()=>seekTo(+range.value);
 $('#foldMark').onclick=$('#foldTarget').onclick=()=>{
  selectLevel(levels[3]);
  seekTo(target);
 };
 toggle.onclick=film.onclick=()=>{
  if(film.paused)film.play().catch(()=>{if(film.error)playbackState()});
  else film.pause();
 };
 film.onerror=()=>{panel.querySelector('.foldScreen span').textContent='Clip unavailable'};
 new IntersectionObserver(([e])=>{if(!e.isIntersecting)film.pause()}).observe(film);
}
const records=[['SurgEvent',25,31,37,39],['Cosmos-H-Surgical',22,25,27,28],['Wan-2.2',15,24,33,35],['HunyuanVideo',11,26,28,29],['OpenSora-2.0',10,18,19,19]];
const measures=$$('.choices button'),pct=n=>(n/46*100).toFixed(2)+'%';
records.forEach(([model])=>$('#bars').insertAdjacentHTML('beforeend','<div class="bar"><span>'+model+'</span><div><i></i></div><strong></strong><small></small></div>'));
function chart(i){
 measures.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 $('#metric').textContent=i===3?'Bleeding presence':'Onset accuracy';
 $$('.bar').forEach((bar,k)=>{
  const count=records[k][i+1];bar.querySelector('i').style.width=pct(count);
  bar.querySelector('strong').textContent=pct(count);bar.querySelector('small').textContent=count+'/46'
 });
 const a=records[0][i+1],b=records[1][i+1];
 $('#finding').textContent=(i===3?'SurgEvent produced visible bleeding in ':'SurgEvent matched the '+measures[i].textContent+' window in ')+a+' of 46 clips, compared with '+b+' for Cosmos-H-Surgical.';
}
measures.forEach((b,i)=>b.onclick=()=>chart(i));chart(1);
