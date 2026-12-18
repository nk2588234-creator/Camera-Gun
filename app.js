const $=id=>document.getElementById(id);
const video=$('camera'), startPanel=$('startPanel'), startBtn=$('start'), statusEl=$('status'), ammoEl=$('ammo'), message=$('message'), game=$('game'), cross=$('crosshair');
let stream=null, ammo=12, aiming=false, lastX=0, lastY=0, lastFire=0;
let audioCtx=null, master=null, reverbSend=null, shotBuffer=null;
let model=null, persons=[], detectOn=false;

/* ---------------- CAMERA ---------------- */
async function startCamera(){
 ensureAudio(); loadShotFile();           // audio must be unlocked by a tap
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  video.srcObject=stream; video.style.display='block'; await video.play();
  startPanel.style.display='none'; statusEl.textContent='CAMERA LIVE'; message.textContent='Target detection load ho raha hai…';
  loadDetector();
 }catch(e){
  message.textContent='Camera unavailable — use HTTPS or localhost'; statusEl.textContent='CAMERA BLOCKED';
  alert('Camera access nahi mila. Browser permission allow karein. Mobile par HTTPS zaroori hai.');
 }
}

/* ---------------- PERSON DETECTION (COCO-SSD) ---------------- */
async function loadDetector(){
 try{
  if(typeof cocoSsd==='undefined') throw new Error('library missing');
  model=await cocoSsd.load({base:'lite_mobilenet_v2'});
  detectOn=true; message.textContent='Target detection ON — nishana lagao'; detectLoop();
 }catch(e){
  console.warn('Detector failed',e);
  message.textContent='Detection load nahi hua (internet chahiye) — hit effect off';
 }
}
async function detectLoop(){
 if(!detectOn||!stream) return;
 try{
  if(video.readyState>=2){
   const r=await model.detect(video,8,0.45);
   persons=r.filter(d=>d.class==='person');
  }
 }catch(e){}
 cross.classList.toggle('lock',!!targetOnCrosshair());
 setTimeout(detectLoop,110);
}
// screen point -> video pixel (video uses object-fit: cover)
function screenToVideo(x,y){
 const r=game.getBoundingClientRect(), vw=video.videoWidth||1, vh=video.videoHeight||1;
 const s=Math.max(r.width/vw,r.height/vh), ox=(r.width-vw*s)/2, oy=(r.height-vh*s)/2;
 return {x:(x-r.left-ox)/s, y:(y-r.top-oy)/s};
}
function targetOnCrosshair(){
 if(!persons.length) return null;
 const c=cross.getBoundingClientRect(), p=screenToVideo(c.left+c.width/2,c.top+c.height/2);
 return persons.find(d=>{
  const [bx,by,bw,bh]=d.bbox, px=bw*.03, py=bh*.03;
  return p.x>=bx-px && p.x<=bx+bw+px && p.y>=by-py && p.y<=by+bh+py;
 })||null;
}

/* ---------------- SOUND ---------------- */
function ensureAudio(){
 try{
  if(!audioCtx){
   audioCtx=new (window.AudioContext||window.webkitAudioContext)();
   const comp=audioCtx.createDynamicsCompressor();
   comp.threshold.value=-14; comp.knee.value=10; comp.ratio.value=8; comp.attack.value=.001; comp.release.value=.2;
   master=audioCtx.createGain(); master.gain.value=1.0; master.connect(comp); comp.connect(audioCtx.destination);
   // generated room/outdoor reverb tail (the "bang... echo" of a real shot)
   const len=Math.floor(audioCtx.sampleRate*1.6), ir=audioCtx.createBuffer(2,len,audioCtx.sampleRate);
   for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.4);}
   const conv=audioCtx.createConvolver(); conv.buffer=ir;
   reverbSend=audioCtx.createGain(); reverbSend.gain.value=.55;
   const wet=audioCtx.createGain(); wet.gain.value=.5;
   reverbSend.connect(conv); conv.connect(wet); wet.connect(master);
  }
  if(audioCtx.state==='suspended') audioCtx.resume();
 }catch(e){console.warn('Audio unavailable',e);}
}
// If you drop a real recording at assets/gunshot.mp3 (or .wav/.ogg) it is used automatically.
async function loadShotFile(){
 for(const f of ['assets/gunshot.mp3','assets/gunshot.wav','assets/gunshot.ogg']){
  try{
   const res=await fetch(f); if(!res.ok) continue;
   shotBuffer=await audioCtx.decodeAudioData(await res.arrayBuffer()); return;
  }catch(e){}
 }
}
function noiseBuf(sec,pow){
 const n=Math.floor(audioCtx.sampleRate*sec), b=audioCtx.createBuffer(1,n,audioCtx.sampleRate), d=b.getChannelData(0);
 for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,pow); return b;
}
function node(type,freq,q){const f=audioCtx.createBiquadFilter();f.type=type;f.frequency.value=freq;if(q)f.Q.value=q;return f;}
function env(g,t,peak,dur){g.gain.setValueAtTime(peak,t);g.gain.exponentialRampToValueAtTime(.0005,t+dur);}
function shapeCurve(k){const n=1024,c=new Float32Array(n);for(let i=0;i<n;i++){const x=i*2/n-1;c[i]=(1+k)*x/(1+k*Math.abs(x));}return c;}

function sound(){
 if(!audioCtx) ensureAudio(); if(!audioCtx) return;
 const t=audioCtx.currentTime+.003, v=.94+Math.random()*.12;
 if(shotBuffer){                               // real recording path
  const s=audioCtx.createBufferSource(); s.buffer=shotBuffer; s.playbackRate.value=v;
  const g=audioCtx.createGain(); g.gain.value=1; s.connect(g); g.connect(master); g.connect(reverbSend); s.start(t); return;
 }
 const out=audioCtx.createGain(); out.connect(master); out.connect(reverbSend);

 // 1) supersonic crack: ultra-short, hard-clipped broadband burst
 const crack=audioCtx.createBufferSource(); crack.buffer=noiseBuf(.03,2.2);
 const ws=audioCtx.createWaveShaper(); ws.curve=shapeCurve(40);
 const cg=audioCtx.createGain(); env(cg,t,1.6,.03);
 crack.connect(node('highpass',1200)); crack.connect(ws); ws.connect(cg); cg.connect(out); crack.start(t);

 // 2) muzzle blast: mid-band noise body
 const blast=audioCtx.createBufferSource(); blast.buffer=noiseBuf(.22,3.2);
 const bf=node('bandpass',700*v,.6), bg=audioCtx.createGain(); env(bg,t,1.5,.2);
 blast.connect(bf); bf.connect(bg); bg.connect(out); blast.start(t);

 // 3) chest-thump: pitch-dropping sine
 const th=audioCtx.createOscillator(), tg=audioCtx.createGain();
 th.type='sine'; th.frequency.setValueAtTime(190*v,t); th.frequency.exponentialRampToValueAtTime(48,t+.17); env(tg,t,1.35,.22);
 th.connect(tg); tg.connect(out); th.start(t); th.stop(t+.25);

 // 4) sub rumble
 const sb=audioCtx.createOscillator(), sg=audioCtx.createGain();
 sb.type='sine'; sb.frequency.setValueAtTime(80,t); sb.frequency.exponentialRampToValueAtTime(30,t+.35); env(sg,t,.8,.38);
 sb.connect(sg); sg.connect(out); sb.start(t); sb.stop(t+.4);

 // 5) low-passed tail
 const tail=audioCtx.createBufferSource(); tail.buffer=noiseBuf(.5,2.4);
 const tg2=audioCtx.createGain(); env(tg2,t+.02,.35,.5);
 tail.connect(node('lowpass',900)); tail.connect(tg2); tg2.connect(reverbSend); tail.start(t+.02);

 // 6) brass shell casing "tink" hitting the floor
 const ct=t+.26+Math.random()*.06, base=3300+Math.random()*700;
 [1,1.52,2.1].forEach((m,i)=>{
  const o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type='sine'; o.frequency.value=base*m; env(g,ct,.07/(i+1),.11+i*.02); o.connect(g); g.connect(out); o.start(ct); o.stop(ct+.2);
 });
}
function hitTick(){ // small "thwack" marker when you hit a person on screen
 if(!audioCtx) return; const t=audioCtx.currentTime+.04;
 const o=audioCtx.createOscillator(), g=audioCtx.createGain();
 o.type='square'; o.frequency.setValueAtTime(900,t); o.frequency.exponentialRampToValueAtTime(380,t+.07); env(g,t,.22,.09);
 o.connect(g); g.connect(master); o.start(t); o.stop(t+.1);
}

/* ---------------- FIRE / HIT ---------------- */
function showHit(){
 game.classList.remove('hit'); void game.offsetWidth; game.classList.add('hit');
 setTimeout(()=>game.classList.remove('hit'),800);
 hitTick(); if(navigator.vibrate) navigator.vibrate([30,30,70]);
}
function fire(){
 const now=performance.now(); if(now-lastFire<110) return; lastFire=now;
 if(!stream){message.textContent='Start camera first';return}
 if(ammo<=0){message.textContent='Empty — reload karo';return}
 ammo--; ammoEl.textContent=ammo+' / 12';
 sound();
 game.classList.remove('recoil'); void game.offsetWidth; game.classList.add('recoil');
 setTimeout(()=>game.classList.remove('recoil'),140);
 if(navigator.vibrate) navigator.vibrate(25);
 if(targetOnCrosshair()){ showHit(); message.textContent='TARGET HIT'; }
 else message.textContent=detectOn?'Miss':'Shot fired';
}
function reload(){ammo=12;ammoEl.textContent='12 / 12';message.textContent='Magazine reloaded';}

startBtn.addEventListener('click',startCamera);
$('fire').addEventListener('click',fire);
$('reload').addEventListener('click',reload);

/* optional: real gun photo/PNG with transparent background -> assets/gun.png replaces the drawn pistol */
(()=>{const im=new Image();im.onload=()=>{const svg=document.querySelector('#weapon svg');if(svg){svg.style.display='none';im.style.cssText='width:100%;height:100%;object-fit:contain;object-position:bottom';$('weapon').insertBefore(im,svg);}};im.src='assets/gun.png';})();

/* drag to move the aiming point */
game.addEventListener('pointerdown',e=>{if(e.target.closest('button')||startPanel.style.display!=='none')return;aiming=true;lastX=e.clientX;lastY=e.clientY;});
game.addEventListener('pointermove',e=>{
 if(!aiming)return; const dx=e.clientX-lastX, dy=e.clientY-lastY; lastX=e.clientX; lastY=e.clientY;
 const r=cross.getBoundingClientRect();
 cross.style.left=Math.max(24,Math.min(innerWidth-24,r.left+r.width/2+dx))+'px';
 cross.style.top=Math.max(24,Math.min(innerHeight-24,r.top+r.height/2+dy))+'px';
});
window.addEventListener('pointerup',()=>aiming=false);
window.addEventListener('pagehide',()=>{if(stream)stream.getTracks().forEach(t=>t.stop())});
