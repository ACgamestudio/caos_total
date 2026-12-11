(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game');
let scene, camera, renderer, clock, worldReady=false, animId=0;
let state='home', score=0, best=Number(localStorage.getItem('caosTotalBest')||0), hits=0, combo=1, bestCombo=1, coins=Number(localStorage.getItem('caosTotalCoins')||0);
let timeLeft=60, elapsed=0, objects=[], particles=[], debris=[], character=null, aim=null, launchVel=new THREE.Vector3(), soundOn=true, audioCtx=null, lastImpact=0, stopTimer=0, roundSeed=1, challengeCode='';
const gravity=-15, floorY=0;
$('best').textContent=best.toLocaleString('pt-BR');
function init3D(){
 if(worldReady)return;
 scene=new THREE.Scene(); scene.background=new THREE.Color('#292054'); scene.fog=new THREE.Fog('#292054',28,90);
 camera=new THREE.PerspectiveCamera(53,innerWidth/innerHeight,.1,160); camera.position.set(0,7,18); camera.lookAt(0,2,0);
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false}); renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15;
 scene.add(new THREE.HemisphereLight(0xc4d8ff,0x35234c,2.0));
 const sun=new THREE.DirectionalLight(0xffe5bc,3.3);sun.position.set(-6,12,8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
 const fill=new THREE.PointLight(0x6b54ff,22,35);fill.position.set(5,6,-5);scene.add(fill);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(140,140),new THREE.MeshStandardMaterial({color:0x252044,roughness:.82}));floor.rotation.x=-Math.PI/2;floor.position.y=-.22;floor.receiveShadow=true;scene.add(floor);
 const grid=new THREE.GridHelper(140,70,0x554d8a,0x38305f);grid.position.y=-.2;scene.add(grid);
 // arena rails
 for(const z of [-5.2,5.2]){const rail=new THREE.Mesh(new THREE.BoxGeometry(34,.35,.25),new THREE.MeshStandardMaterial({color:0x6c57cb,metalness:.3,roughness:.45}));rail.position.set(0,.1,z);rail.castShadow=true;scene.add(rail)}
 makeArena();
 worldReady=true;clock=new THREE.Clock();
 window.addEventListener('resize',resize);
 animate();
}
function mat(color,roughness=.55,metalness=.05){return new THREE.MeshStandardMaterial({color,roughness,metalness})}
function makeArena(){
 const colors=[0xff8a3d,0x4ddce2,0xffd84a,0x8d75ff,0xf35d91];
 // launch pedestal
 const pad=new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.65,.55,24),mat(0x7660ff,.4,.25));pad.position.set(-8,.15,0);pad.castShadow=true;pad.receiveShadow=true;scene.add(pad);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1.1,.07,8,32),mat(0xffd84a,.35,.2));ring.rotation.x=Math.PI/2;ring.position.set(-8,.45,0);scene.add(ring);
 // towers / stacks, varied layouts
 const layouts=[
  {x:0,z:0,n:3,rows:4},{x:4,z:-1.2,n:3,rows:3},{x:7,z:1.4,n:2,rows:4},{x:11,z:0,n:3,rows:3}
 ];
 layouts.forEach((L,li)=>{for(let r=0;r<L.rows;r++){for(let c=0;c<L.n;c++){if((r===L.rows-1&&c===1&&li===0)||(li===2&&r===1&&c===0))continue;
 const w=.92+(li%2)*.12,h=.78,d=.85;const x=L.x+(c-(L.n-1)/2)*(w+.04)+(r%2)*.13;const y=.43+r*(h+.04);
 addBody('box',new THREE.Vector3(x,y,L.z),new THREE.Vector3(w,h,d),colors[(r+c+li)%colors.length],.7);
 }}})
 // rolling barrels and special targets
 for(let i=0;i<4;i++) addBody('barrel',new THREE.Vector3(2+i*2.7,.65,(i%2?2.5:-2.5)),new THREE.Vector3(.58,.95,.58),i%2?0xff8a3d:0x4ddce2,.85);
 for(let i=0;i<3;i++) addBody('target',new THREE.Vector3(5+i*3,.55,-3.8),new THREE.Vector3(.52,.52,.52),0xffd84a,1);
 // background decorative pylons
 for(let i=0;i<12;i++){let x=-13+i*2.6;let p=new THREE.Mesh(new THREE.CylinderGeometry(.07,.22,1.4+(i%3)*.4,8),mat(i%2?0x6d5bd0:0x2cbbca));p.position.set(x,.55,-7.2);scene.add(p)}
}
function addBody(type,pos,size,color,mass=1){
 let mesh;
 if(type==='barrel'){mesh=new THREE.Mesh(new THREE.CylinderGeometry(size.x,size.x,size.y,12),mat(color,.5,.1));mesh.rotation.z=Math.PI/2;}
 else if(type==='target'){mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(size.x,1),mat(color,.3,.15))}
 else {mesh=new THREE.Mesh(new THREE.BoxGeometry(size.x,size.y,size.z),mat(color,.65,.05));}
 mesh.position.copy(pos);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
 const b={mesh,type,size:size.clone(),vel:new THREE.Vector3(),mass,active:true,hit:false,rotVel:new THREE.Vector3((Math.random()-.5)*2,(Math.random()-.5)*2,(Math.random()-.5)*2),baseColor:color};
 objects.push(b);return b;
}
function makeCharacter(){
 const group=new THREE.Group();
 const body=new THREE.Mesh(new THREE.SphereGeometry(.58,24,18),mat(0x8064ff,.38,.08));body.scale.set(.88,1.08,.72);body.castShadow=true;group.add(body);
 const belly=new THREE.Mesh(new THREE.SphereGeometry(.34,18,12),mat(0xb7a9ff));belly.position.set(0,-.1,.43);belly.scale.set(1,.8,.35);group.add(belly);
 const eyeMat=mat(0xffffff,.3);const pupilMat=mat(0x21183f,.25);
 for(const x of [-.2,.2]){const e=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),eyeMat);e.position.set(x,.16,.49);group.add(e);const p=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),pupilMat);p.position.set(x+.015,.15,.58);group.add(p)}
 const mouth=new THREE.Mesh(new THREE.TorusGeometry(.12,.035,8,16,Math.PI),mat(0x21183f));mouth.position.set(0,-.12,.56);mouth.rotation.z=Math.PI;group.add(mouth);
 const limbs=[];
 for(const x of [-.5,.5]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.42,4,8),mat(0xff8d4c));arm.position.set(x,-.03,0);arm.rotation.z=x<0?-.65:.65;group.add(arm);limbs.push(arm);
 const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.13,.38,4,8),mat(0xffa04b));leg.position.set(x*.55,-.67,0);leg.rotation.z=x<0?-.15:.15;group.add(leg);limbs.push(leg)}
 group.position.set(-8,1.5,0);scene.add(group);character={mesh:group,vel:new THREE.Vector3(),radius:.58,launched:false,landed:false,limbs,flight:0};
}
function clearRound(){
 objects.forEach(o=>scene.remove(o.mesh));objects=[];particles.forEach(p=>scene.remove(p.mesh));particles=[];debris.forEach(d=>scene.remove(d));debris=[];
 if(character){scene.remove(character.mesh);character=null}
 if(aim){scene.remove(aim.line);aim=null}
}
function startGame(){
 init3D();clearRound();makeArena();makeCharacter();
 score=0;hits=0;combo=1;bestCombo=1;timeLeft=60;elapsed=0;stopTimer=0;lastImpact=0;roundSeed=Math.floor(Math.random()*999999);
 state='playing';$('home').classList.add('hidden');$('how').classList.add('hidden');$('pause').classList.add('hidden');$('results').classList.add('hidden');
 $('hud').classList.remove('hidden');$('gameFooter').classList.remove('hidden');$('aimHint').classList.remove('hidden');$('pauseBtn').disabled=false;
 updateHUD();camera.position.set(-1,7,18);camera.lookAt(1,1,0);toast('VAI DAR RUIM!');sfx('start');
}
function updateHUD(){
 $('score').textContent=Math.floor(score).toLocaleString('pt-BR');$('best').textContent=best.toLocaleString('pt-BR');$('multiplier').textContent='×'+combo;
 $('timer').textContent=Math.ceil(timeLeft);$('timerBar').style.width=Math.max(0,timeLeft/60*100)+'%';
}
function toast(t){const el=$('toast');el.textContent=t;el.classList.remove('show');void el.offsetWidth;el.classList.add('show')}
function sfx(type){
 if(!soundOn)return;
 try{audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.connect(g);g.connect(audioCtx.destination);
 const now=audioCtx.currentTime;let f=type==='impact'?100:type==='combo'?540:type==='launch'?190:type==='win'?420:260; o.type=type==='impact'?'triangle':'sine';o.frequency.setValueAtTime(f,now);o.frequency.exponentialRampToValueAtTime(Math.max(45,f*(type==='impact'?.45:1.7)),now+.13);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(type==='impact'?.13:.07,now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+.22);o.start(now);o.stop(now+.23);
 }catch(e){}
}
function createBurst(pos,color=0xffd84a,count=12){
 for(let i=0;i<count;i++){const m=new THREE.Mesh(new THREE.IcosahedronGeometry(.045+Math.random()*.07,0),mat(color,.4));m.position.copy(pos);scene.add(m);particles.push({mesh:m,vel:new THREE.Vector3((Math.random()-.5)*7,Math.random()*6,(Math.random()-.5)*6),life:.6+Math.random()*.65})}
}
function award(n,pos,phrase){
 score+=n;hits++;combo=Math.min(8,combo+1);bestCombo=Math.max(bestCombo,combo);updateHUD();if(phrase)toast(phrase);if(pos)createBurst(pos,Math.random()>.5?0xffd84a:0x4fe2e7,10);
 sfx(combo>=3?'combo':'impact');if(navigator.vibrate&&$('soundBtn').dataset.vibrate==='yes')navigator.vibrate(18);
}
function launch(dx,dy){
 if(!character||character.launched||state!=='playing')return;
 const power=Math.min(1.6,Math.max(.25,Math.hypot(dx,dy)/140));
 character.launched=true;character.flight=0;
 character.vel.set(Math.max(3,(-dx)*.095),Math.max(3.8,(-dy)*.075)+power*2.2,((pointerStartX-innerWidth/2)/innerWidth)*3);
 character.vel.x=Math.min(17,Math.max(5,character.vel.x+power*4));
 launchVel.copy(character.vel);$('aimHint').classList.add('hidden');sfx('launch');toast(power>1.1?'LANÇAMENTO INSANO!':'LÁ VAI O BONECO!');
 if(aim){scene.remove(aim.line);aim=null}
}
let pointerDown=false,pointerStartX=0,pointerStartY=0,pointerX=0,pointerY=0;
function drawAim(x,y){
 if(!character||character.launched)return;
 const dx=pointerStartX-x,dy=pointerStartY-y;
 const start=character.mesh.position.clone();
 const end=start.clone().add(new THREE.Vector3(Math.max(-4,Math.min(13,dx*.045)),Math.max(1,dy*.035),0));
 if(aim)scene.remove(aim.line);
 const pts=[start,end];aim={line:new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xffd84a,linewidth:3}))};scene.add(aim.line);
}
function onDown(e){if(state!=='playing'||!character||character.launched)return;pointerDown=true;pointerStartX=e.clientX;pointerStartY=e.clientY;pointerX=e.clientX;pointerY=e.clientY;canvas.setPointerCapture?.(e.pointerId);drawAim(e.clientX,e.clientY)}
function onMove(e){if(pointerDown){pointerX=e.clientX;pointerY=e.clientY;drawAim(e.clientX,e.clientY)}}
function onUp(e){if(!pointerDown)return;pointerDown=false;if(state==='playing'&&character&&!character.launched){let dx=pointerStartX-e.clientX,dy=pointerStartY-e.clientY;if(Math.hypot(dx,dy)<18){dx=90;dy=30}launch(dx,dy)}}
canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);
function collideCharacterBody(){
 if(!character||!character.launched)return;
 const p=character.mesh.position;
 for(const o of objects){if(!o.active)continue;
 const op=o.mesh.position;const r=o.type==='barrel'?.78:o.type==='target'?.65:.78;
 const dx=p.x-op.x,dy=p.y-op.y,dz=p.z-op.z;const dist=Math.sqrt(dx*dx+dy*dy+dz*dz);
 if(dist<character.radius+r*.75&&character.vel.length()>.9){
  const normal=new THREE.Vector3(dx,dy,dz).normalize();if(!normal.length())normal.set(0,1,0);
  const impulse=Math.min(9,character.vel.length()*.6);
  o.vel.addScaledVector(normal,impulse/o.mass);o.vel.y+=2.4;o.rotVel.add(new THREE.Vector3(Math.random()*3,Math.random()*4,Math.random()*3));
  character.vel.addScaledVector(normal,-1.6);character.vel.multiplyScalar(.76);
  if(!o.hit){o.hit=true;award(o.type==='target'?250:o.type==='barrel'?140:100,op,o.type==='target'?'ALVO PERFEITO!':combo>=3?'COMBO ABSURDO!':'POW! +'+(o.type==='barrel'?140:100));if(o.type==='target'){o.active=false;scene.remove(o.mesh);score+=150}}
  lastImpact=elapsed;stopTimer=0;
 }
 }
}
function physics(dt){
 if(!character)return;
 // bodies tumble with a little damping and floor/arena collisions
 for(const o of objects){if(!o.active)continue;const m=o.mesh;
 if(o.vel.lengthSq()>.001){o.vel.y+=gravity*dt;m.position.addScaledVector(o.vel,dt);m.rotation.x+=o.rotVel.x*dt;o.rotVel.x*=.995;m.rotation.y+=o.rotVel.y*dt;o.rotVel.y*=.995;m.rotation.z+=o.rotVel.z*dt;o.rotVel.z*=.995;
 const bottom=o.type==='barrel'?.5:o.size.y/2;
 if(m.position.y<bottom){m.position.y=bottom;if(o.vel.y< -1){o.vel.y=-o.vel.y*.25;o.vel.x*=.8;o.vel.z*=.8;if(Math.abs(o.vel.y)>2){createBurst(m.position,0xffa044,3);}}else{o.vel.y=0;o.vel.x*=.97;o.vel.z*=.97}}
 if(Math.abs(m.position.x)>17){m.position.x=Math.sign(m.position.x)*17;o.vel.x*=-.5}
 if(Math.abs(m.position.z)>4.7){m.position.z=Math.sign(m.position.z)*4.7;o.vel.z*=-.5}
 if(o.vel.length()<.25)o.vel.set(0,0,0);
 }else if(m.position.y>(o.type==='barrel'?.5:o.size.y/2)+.02){o.vel.y=-.1}
 }
 if(character.launched){
 character.flight+=dt;const p=character.mesh.position;
 character.vel.y+=gravity*dt;p.addScaledVector(character.vel,dt);
 // slight ragdoll spin and bouncy floor
 character.mesh.rotation.z+=character.vel.x*dt*.22;character.mesh.rotation.x+=character.vel.z*dt*.15;
 if(p.y<.58){p.y=.58;if(character.vel.y< -2){character.vel.y=-character.vel.y*.48;character.vel.x*=.82;character.vel.z*=.82;createBurst(p,0xffa04b,8);if(character.vel.y>3){award(40,p,'RICochete! +40')}}else{character.vel.y=0;character.vel.x*=.97;character.vel.z*=.97}}
 if(p.z>4.5||p.z< -4.5){p.z=Math.max(-4.5,Math.min(4.5,p.z));character.vel.z*=-.65}
 collideCharacterBody();
 score+=Math.max(0,character.vel.length()*.14);updateHUD();
 if(character.vel.length()<.65){stopTimer+=dt}else stopTimer=0;
 if(p.x>16||p.y<-.8||character.flight>14||stopTimer>2.7){endGame(p.x>14?'QUASE LENDA!':'A FÍSICA VENCEU.');}
 }
 // modest chain reactions when moving objects hit each other
 for(let i=0;i<objects.length;i++){const a=objects[i];if(!a.active||a.vel.length()<1)continue;for(let j=i+1;j<objects.length;j++){const b=objects[j];if(!b.active)continue;const d=a.mesh.position.distanceTo(b.mesh.position);if(d<.95&&a.vel.length()>1.2){b.vel.addScaledVector(a.vel,.42);b.vel.y+=1.2;if(!b.hit&&Math.random()<.25){b.hit=true;score+=45;hits++;combo=Math.min(8,combo+1);bestCombo=Math.max(bestCombo,combo);toast('REAÇÃO EM CADEIA!');createBurst(b.mesh.position,0x4fe2e7,7);sfx('combo')}}}}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.vel.y-=9*dt;p.mesh.position.addScaledVector(p.vel,dt);p.mesh.scale.multiplyScalar(.985);if(p.life<=0){scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();particles.splice(i,1)}}
}
function animate(){
 animId=requestAnimationFrame(animate);if(!renderer||!worldReady)return;
 const dt=Math.min(clock.getDelta(),.035);
 if(state==='playing'){
 elapsed+=dt;timeLeft-=dt;
 if(timeLeft<=0){timeLeft=0;endGame('TEMPO ESGOTADO!')}
 if(character&&character.launched){physics(dt);if(elapsed-lastImpact>3.8&&character.vel.length()<2.5)combo=1}
 else { // idle physics lets towers settle
  for(const o of objects){if(o.vel.lengthSq()>.001){o.vel.y+=gravity*dt;o.mesh.position.addScaledVector(o.vel,dt);if(o.mesh.position.y<o.size.y/2){o.mesh.position.y=o.size.y/2;o.vel.y=Math.max(0,-o.vel.y*.18);o.vel.x*=.8;o.vel.z*=.8}}}
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.vel.y-=9*dt;p.mesh.position.addScaledVector(p.vel,dt);if(p.life<=0){scene.remove(p.mesh);particles.splice(i,1)}}
 }
 updateHUD();
 }
 if(character){const targetX=character.launched?Math.max(-1,Math.min(8,character.mesh.position.x*.35)):0;camera.position.x+=(targetX-camera.position.x)*Math.min(1,dt*1.7);camera.lookAt(camera.position.x*.45,1.6,0)}
 renderer.render(scene,camera);
}
function endGame(reason){
 if(state!=='playing')return;state='results';$('pauseBtn').disabled=true;$('aimHint').classList.add('hidden');$('hud').classList.add('hidden');$('gameFooter').classList.add('hidden');
 score=Math.floor(score);const isRecord=score>best;if(isRecord){best=score;localStorage.setItem('caosTotalBest',String(best))}
 const earned=Math.max(3,Math.floor(score/180)+Math.floor(hits/3));coins+=earned;localStorage.setItem('caosTotalCoins',String(coins));
 $('finalScore').textContent=score.toLocaleString('pt-BR');$('finalHits').textContent=hits;$('finalCombo').textContent='×'+bestCombo;$('finalCoins').textContent='+'+earned;
 $('newRecord').classList.toggle('hidden',!isRecord);$('resultTitle').textContent=score>1800?'CAOS ABSOLUTO!':score>700?'QUE DESTRUIÇÃO!':reason;$('resultSubtitle').textContent=score>1800?'A equipe de limpeza pediu demissão.':score>700?'Você deixou tudo pior. Parabéns!':'A dignidade caiu primeiro. Tente de novo.';
 $('results').classList.remove('hidden');sfx('win');
 challengeCode=(score.toString(36).toUpperCase()+'-'+roundSeed.toString(36).toUpperCase()).slice(0,10);
}
function resize(){if(!renderer||!camera)return;camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?62:53;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8))}
function pause(){if(state!=='playing')return;state='paused';$('pause').classList.remove('hidden')}
function resume(){if(state!=='paused')return;state='playing';clock.getDelta();$('pause').classList.add('hidden')}
async function shareResult(){
 const text=`🎮 CAOS TOTAL\nFiz ${score.toLocaleString('pt-BR')} pontos e consegui um combo ×${bestCombo}!\n${score>1200?'A física pediu demissão.':'Minha dignidade ficou pelo caminho.'}\nDesafio: ${challengeCode}\nVocê consegue superar?`;
 try{if(navigator.share){await navigator.share({title:'CAOS TOTAL',text});$('shareNote').textContent='Desafio compartilhado!';}
 else if(navigator.clipboard){await navigator.clipboard.writeText(text);$('shareNote').textContent='Texto copiado! Cole para desafiar seus amigos.'}
 else{$('shareNote').textContent=text}
 }catch(e){if(e.name!=='AbortError'){$('shareNote').textContent='Não foi possível compartilhar agora.'}}
}
$('playBtn').addEventListener('click',startGame);$('againBtn').addEventListener('click',startGame);$('gotItBtn').addEventListener('click',startGame);
$('howBtn').addEventListener('click',()=>$('how').classList.remove('hidden'));document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$('how').classList.add('hidden')));
$('pauseBtn').addEventListener('click',pause);$('resumeBtn').addEventListener('click',resume);$('restartPauseBtn').addEventListener('click',startGame);$('shareBtn').addEventListener('click',shareResult);
$('soundBtn').addEventListener('click',()=>{soundOn=!soundOn;$('soundBtn').textContent=soundOn?'♫':'♪̸';$('soundBtn').style.opacity=soundOn?'1':'.55';if(soundOn)sfx('combo')});
window.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key.toLowerCase()==='p'){if(state==='playing')pause();else if(state==='paused')resume()}if((e.key===' '||e.key==='Enter')&&state==='home')startGame()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause()});
// A light 3D preview is available immediately; start the full scene only on first play.
init3D();
})();
