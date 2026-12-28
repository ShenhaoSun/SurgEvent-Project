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
 {id:'fold',name:'Tissue fold',title:'Bleeding · Tissue fold',target:1.84,tip:'Watch the slit as the right instrument withdraws.'},
 {id:'leakage',name:'Bile leakage',title:'Bile leakage · Opening',target:2.56,tip:'Watch the opening as the white tip lifts away.'},
 {id:'contact',name:'Tool contact',title:'Bleeding · Tool contact',target:1.58,tip:'Compare the tissue just below the instrument tip.'},
 {id:'grasper',name:'Lower grasper',title:'Bleeding · Grasper',target:2.16,tip:'Follow the contact point at the lower grasper tip.'},
 {id:'suture',name:'Suture line',title:'Bleeding · Suture line',target:2.04,tip:'Compare the blood trails along the lower suture.'}
];
const v=$('#comparison'),screenEl=$('#screen'),player=$('#player'),seek=$('#seek'),picker=$('#case'),fullDemo=$('#fullDemo');
const fps=16,last=92, stacked=matchMedia('(max-width:580px) and (orientation:portrait)');
let index=0,toastTimer,previousPosition=0,wasPlaying=false,offscreen=true,autoResume=false;
const canvas=document.createElement('canvas');
canvas.id='rightView';canvas.width=828;canvas.height=476;canvas.setAttribute('aria-hidden','true');v.after(canvas);
const ctx=canvas.getContext('2d');
// Zero-based frame, left centre x/y, right centre x/y, shared width/height.
// Coordinates are local to each 828 x 476 crop. These are viewing guides,
// independent of the requested onset and the models' predictions.
const guideTracks={
 fold:[
 [0,432,222,432,222,126,120],
 [4,432,202,434,205,126,120],
 [8,429,193,435,192,126,120],
 [12,425,190,436,190,126,120],
 [16,423,189,435,190,126,120],
 [20,424,195,434,195,126,124],
 [24,427,203,427,207,126,130],
 [28,428,215,424,220,126,145],
 [30,430,225,424,229,126,160],
 [32,439,247,422,239,126,186],
 [36,442,258,422,251,126,204],
 [40,444,264,422,257,126,212],
 [44,445,267,421,262,126,220],
 [48,444,268,418,265,126,222],
 [52,445,272,416,266,126,226],
 [56,449,274,412,265,126,228],
 [60,447,272,407,261,126,228],
 [64,448,270,401,259,126,228],
 [68,445,266,396,257,126,228],
 [72,441,262,395,252,126,228],
 [76,441,257,393,247,126,226],
 [80,446,253,392,243,126,222],
 [84,446,249,392,240,126,220],
 [86,440,244,391,239,126,220],
 [87,432,242,391,239,126,220],
 [88,402,232,391,239,126,220],
 [89,374,225,391,239,126,220],
 [90,340,220,391,239,126,220],
 [91,311,219,391,239,126,220],
 [92,287,218,391,239,126,220]
 ],
 leakage:[
  [0,393,222,393,222,166,140],
  [8,382,222,385,221,166,140],
  [16,377,222,376,214,166,140],
  [24,382,220,380,211,166,140],
  [32,384,218,384,214,166,140],
  [40,382,219,381,222,170,146],
  [48,374,220,376,223,176,150],
  [56,362,224,372,222,182,164],
  [60,358,228,368,227,192,178],
  [64,355,238,361,240,206,194],
  [68,353,248,357,250,222,208],
  [72,350,255,353,255,236,224],
  [76,350,260,350,265,244,232],
  [80,350,273,349,277,254,240],
  [84,345,271,339,285,260,246],
  [86,341,271,336,284,262,248],
  [88,339,310,335,312,262,250],
  [89,350,325,343,325,262,250],
  [90,370,345,357,335,262,250],
  [91,383,358,378,352,262,250],
  [92,399,374,401,373,262,250]
 ],
 contact:[
  [0,396,311,396,311,192,146],
  [4,409,299,403,304,192,146],
  [8,419,289,406,301,192,146],
  [12,413,297,410,296,194,150],
  [16,396,314,404,295,196,152],
  [20,386,312,392,290,198,156],
  [24,386,304,392,285,202,160],
  [28,394,306,392,291,210,166],
  [32,403,319,398,311,222,174],
  [36,420,307,402,320,229,180],
  [40,438,308,405,322,232,186],
  [44,451,307,405,321,236,188],
  [48,463,326,409,325,240,190],
  [54,473,334,414,335,246,192],
  [60,484,333,413,340,250,192],
  [64,493,322,405,344,250,192],
  [72,497,312,404,341,252,194],
  [76,495,308,403,339,252,194],
  [80,493,305,401,334,252,194],
  [81,472,314,401,334,252,194],
  [82,444,333,401,334,252,194],
  [84,431,345,400,334,248,188],
  [86,434,325,398,333,240,182],
  [88,434,309,397,332,236,178],
  [92,425,323,395,330,236,178]
 ],
 grasper:[
  [0,385,299,385,299,160,146],
  [8,413,297,402,299,160,146],
  [16,423,305,408,304,160,146],
  [24,423,318,411,308,160,146],
  [32,417,323,404,306,164,148],
  [36,417,320,402,308,168,152],
  [40,417,317,400,308,172,156],
  [48,405,305,397,306,180,164],
  [56,403,325,393,298,188,166],
  [60,385,312,394,286,196,170],
  [64,362,288,396,277,200,172],
  [68,356,271,397,262,204,172],
  [70,357,272,398,257,204,172],
  [71,385,300,399,254,204,172],
  [72,434,350,399,250,204,172],
  [74,468,394,398,245,204,172],
  [76,461,405,397,242,204,172],
  [80,466,403,395,240,204,172],
  [82,438,427,395,243,204,172],
  [84,369,452,394,250,204,172],
  [86,337,466,391,260,204,172],
  [88,325,469,388,268,204,172],
  [89,316,477,387,271,204,172],
  [90,300,497,387,273,204,172],
  [91,284,534,387,275,204,172],
  [92,270,566,387,278,204,172]
 ],
 suture:[
  [0,325,291,325,291,162,158],
  [6,316,287,319,289,162,158],
  [12,307,282,309,286,164,166],
  [16,313,288,309,298,166,176],
  [20,312,293,314,303,170,184],
  [24,320,295,329,301,174,194],
  [28,334,314,343,303,176,202],
  [32,342,344,349,307,178,208],
  [36,350,353,354,313,182,208],
  [40,341,348,356,316,184,212],
  [44,331,333,355,310,184,214],
  [48,321,310,344,286,184,214],
  [52,331,322,336,279,184,214],
  [56,340,344,333,287,184,216],
  [60,343,346,333,296,182,218],
  [64,339,345,332,303,180,220],
  [68,328,340,327,308,178,222],
  [72,321,328,320,310,174,226],
  [76,318,316,314,311,170,228],
  [80,319,318,312,312,170,230],
  [84,327,323,313,315,170,232],
  [88,329,335,313,318,170,236],
  [92,334,337,314,319,170,236]
 ]
};
const guideSwitch=$('#highlight'),regions=$('.regions'),boxes=$$('.regions i');
let lastGuideFrame=-1;
function drawGuides(frame){
 if(regions.hidden||frame===lastGuideFrame)return;
 lastGuideFrame=frame;
 const track=guideTracks[cases[index].id];
 const k=Math.max(1,track.findIndex(row=>row[0]>=frame));
 const a=track[k-1],b=track[k],f=(frame-a[0])/(b[0]-a[0]);
 const at=i=>a[i]+(b[i]-a[i])*f;
 boxes.forEach((box,side)=>{
  // The contact site can leave the field of view on one side only.
  const y=at(2+2*side),top=Math.max(0,y-at(6)/2),bottom=Math.min(476,y+at(6)/2);
  box.hidden=bottom-top<40;
  box.style.left=at(1+2*side)/828*100+'%';
  box.style.top=(top+bottom)/2/476*100+'%';
  box.style.width=at(5)/828*100+'%';
  box.style.height=Math.max(0,bottom-top)/476*100+'%';
 });
}
function syncGuides(){
 guideSwitch.hidden=!guideTracks[cases[index].id];
 regions.hidden=guideSwitch.hidden||guideSwitch.getAttribute('aria-checked')!=='true';
 lastGuideFrame=-1;
 $('#lookText').textContent=cases[index].tip+(regions.hidden?'':' The yellow boxes are manual guides.');
}
guideSwitch.onclick=()=>{
 guideSwitch.setAttribute('aria-checked',String(guideSwitch.getAttribute('aria-checked')!=='true'));
 syncGuides();tick();
};
function tick(mediaTime){
 const t=v.currentTime||0,stamp=typeof mediaTime==='number'&&!v.paused?mediaTime:t;
 const frame=Math.min(last,Math.floor(stamp*fps+0.0001));
 drawGuides(frame);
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
 function onFrame(now,metadata){tick(metadata.mediaTime);v.requestVideoFrameCallback(onFrame)}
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
 syncGuides();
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
