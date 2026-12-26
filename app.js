import * as THREE from 'three';

/* VERTEX — lightweight browser-native 3D exploration game.
   No build step or API key required. Three.js is loaded from jsDelivr. */

const $ = (id) => document.getElementById(id);
const ui = {
  loading:$('loading'), loadbar:$('loadbar'), loadStatus:$('load-status'),
  hud:$('hud'), start:$('start-screen'), pause:$('pause-screen'), complete:$('complete-screen'),
  startBtn:$('start-btn'), pauseBtn:$('pause-btn'), resumeBtn:$('resume-btn'),
  restartBtn:$('restart-btn'), continueBtn:$('continue-btn'),
  score:$('score'), speed:$('speed'), best:$('best-time'), clock:$('world-clock'),
  objectiveTitle:$('objective-title'), objectiveDesc:$('objective-desc'),
  objectiveProgress:$('objective-progress'), objectiveCount:$('objective-count'),
  toast:$('toast'), challenge:$('challenge-card'), challengeName:$('challenge-name'),
  challengeTimer:$('challenge-timer'), resultTime:$('result-time'), resultCopy:$('result-copy'),
  interaction:$('interaction-hint'), settings:$('settings-screen'), settingsBtn:$('settings-btn'), settingsDone:$('settings-done'), fov:$('fov-setting'), sens:$('sens-setting'), bright:$('bright-setting'), cameraSetting:$('camera-setting'), invert:$('invert-setting'), fovValue:$('fov-value'), sensValue:$('sens-value'), brightValue:$('bright-value'), boostLevel:$('boost-level'), boostFill:$('boost-fill'), boostStatus:$('boost-status')
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x92d7fb);
scene.fog = new THREE.FogExp2(0x92d7fb, 0.00115);

const camera = new THREE.PerspectiveCamera(76, innerWidth/innerHeight, 0.1, 650);
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
$('game').prepend(renderer.domElement);

const clock = new THREE.Clock();
const world = { dayTime:0.5, day:1, score:0, collected:0, view:0, started:false, paused:true, toastTimer:0, brightness:1, sensitivity:1, invertLook:false };
const player = {
  pos:new THREE.Vector3(0,0.95,18), vel:new THREE.Vector3(), yaw:Math.PI,
  pitch:0, grounded:false, coyote:0, jumpBuffer:0, sliding:0, stamina:100,
  radius:0.38, height:1.8, cameraHeight:1.58, viewBlend:0, slideCharge:0, slideCombo:0, slideHeld:false
};
const keys = Object.create(null);
const solids = [];
const collectibles = [];
const checkpoints = [];
const interactables = [];
let challenge = null;
let pointerLocked = false;
let lastHud = 0;
let currentCheckpoint = new THREE.Vector3(0,0.95,18);

const mat = (color, roughness=.82, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const materials = {
  ground:mat(0x91a978), asphalt:mat(0x59636a), sidewalk:mat(0xd0d2c7),
  concrete:mat(0xc4cecb), dark:mat(0x52636a), glass:new THREE.MeshStandardMaterial({color:0x6b9aa9,roughness:.24,metalness:.35}),
  white:mat(0xe3e5dc), lime:mat(0xc8f36b,.45), orange:mat(0xf28b48), red:mat(0xc95748),
  blue:mat(0x4f8194), wood:mat(0x876c4e), leaf:mat(0x55934d), leaf2:mat(0x82a95b),
  water:new THREE.MeshStandardMaterial({color:0x367f9a,roughness:.2,metalness:.22})
};

function box(name, x,y,z, sx,sy,sz, material, solid=true, cast=true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz), material);
  mesh.name=name; mesh.position.set(x,y,z); mesh.castShadow=cast; mesh.receiveShadow=true; scene.add(mesh);
  if(solid) solids.push({min:new THREE.Vector3(x-sx/2,y-sy/2,z-sz/2),max:new THREE.Vector3(x+sx/2,y+sy/2,z+sz/2),mesh});
  return mesh;
}
function cylinder(x,y,z,r1,r2,h,material,segments=12) {
  const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),material);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;
}
function addTextMarker(text, x,y,z, color='#c8f36b') {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d');c.fillStyle='rgba(6,16,22,.82)';c.fillRect(0,0,512,128);
  c.strokeStyle=color;c.lineWidth=4;c.strokeRect(3,3,506,122);
  c.font='bold 46px Arial';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,65);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));
  sprite.position.set(x,y,z);sprite.scale.set(5.6,1.4,1);scene.add(sprite);return sprite;
}

function createWorld(){
  // Broad ground plane and road network.
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(420,420),materials.ground);
  ground.rotation.x=-Math.PI/2;ground.position.y=-.08;ground.receiveShadow=true;scene.add(ground);
  box('main road',0,.005,0,18,.03,190,materials.asphalt,false,false);
  box('cross road',0,.008,0,190,.03,18,materials.asphalt,false,false);
  for(let i=-85;i<=85;i+=10){
    box('lane marking',0,.03,i,0.18,.02,4.2,materials.white,false,false);
    box('cross marking',i,.035,0,4.2,.02,.18,materials.white,false,false);
  }
  // Sidewalk strips.
  for(const side of [-1,1]){
    box('sidewalk',side*10,.13,0,2.1,.25,190,materials.sidewalk,false);
    box('sidewalk',0,.13,side*10,190,.25,2.1,materials.sidewalk,false);
  }

  // Procedural city blocks. Building collision boxes are simple, stable AABBs.
  const palettes=[0xb8c0bc,0x9daeb0,0x7f969f,0xc7c4b9,0x8d9c9b,0x6d828a];
  for(let gx=-3;gx<=3;gx++) for(let gz=-8;gz<=8;gz++){
    if(Math.abs(gx)<=1 && Math.abs(gz)<=1) continue;
    if(Math.abs(gx)===1 && Math.abs(gz)<5) continue;
    const x=gx*25+(Math.sin(gz*3+gx)*2), z=gz*24+(Math.cos(gx*4+gz)*2);
    const w=10+Math.abs(Math.sin(gx*12+gz))*7, d=10+Math.abs(Math.cos(gz*9+gx))*7;
    const h=8+Math.abs(Math.sin(gx*4+gz*2))*24;
    const color=palettes[Math.abs((gx*7+gz*11))%palettes.length];
    box('city building',x,h/2,z,w,h,d,mat(color,.65),true);
    // Windows as thin facade panels.
    const windowMat=new THREE.MeshStandardMaterial({color:0x5d7f8a,roughness:.28,metalness:.25,emissive:0x182b32});
    for(let yy=2.4;yy<h-1.2;yy+=2.5){
      for(let xx=-w/2+1.3;xx<w/2-1;xx+=2.4){
        const win=new THREE.Mesh(new THREE.BoxGeometry(1.35,1.25,.07),windowMat);
        win.position.set(x+xx,yy,z-d/2-.045);scene.add(win);
        const win2=win.clone();win2.position.z=z+d/2+.045;scene.add(win2);
      }
    }
    // rooftop parapet
    if(h>17){
      box('roof parapet',x,h+.35,z,w,.7,d,materials.concrete,false);
      box('roof access',x+w*.22,h+1.2,z,2.4,1.7,2.4,materials.dark,true);
    }
  }

  // A recognizable central plaza with fountain, benches, lamps and trees.
  const plaza=new THREE.Mesh(new THREE.CircleGeometry(16,48),materials.sidewalk);
  plaza.rotation.x=-Math.PI/2;plaza.position.set(0,.04,-3);plaza.receiveShadow=true;scene.add(plaza);
  cylinder(0,.5,-3,4.4,4.8,.9,materials.concrete,32);
  cylinder(0,1.05,-3,3.1,3.8,.25,materials.water,32);
  const fountainJet=cylinder(0,1.75,-3,.12,.2,1.25,materials.water,12);
  const waterTop=new THREE.Mesh(new THREE.CircleGeometry(2.7,32),new THREE.MeshStandardMaterial({color:0x68b5c7,transparent:true,opacity:.62,roughness:.12}));
  waterTop.rotation.x=-Math.PI/2;waterTop.position.set(0,1.22,-3);scene.add(waterTop);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,x=Math.cos(a)*12,z=-3+Math.sin(a)*12;
    // trees
    cylinder(x,1.45,z,.24,.34,2.8,materials.wood,8);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.65,1),i%2?materials.leaf:materials.leaf2);
    crown.position.set(x,3.6,z);crown.castShadow=true;scene.add(crown);
    // benches
    if(i%2===0){
      box('bench seat',x+Math.cos(a)*2,.65,z+Math.sin(a)*2,2,.18,.55,materials.wood,false);
      box('bench back',x+Math.cos(a)*2,1.05,z+Math.sin(a)*2-.22,2,.8,.15,materials.wood,false);
    }
  }
  // Streetlights
  for(let i=-8;i<=8;i+=2) for(const side of [-1,1]){
    const x=side*11.3,z=i*9;
    cylinder(x,2.4,z,.08,.11,4.8,materials.dark,8);
    const arm=box('lamp arm',x+side*.45,4.7,z,.9,.08,.08,materials.dark,false);
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),new THREE.MeshBasicMaterial({color:0xffe6ae}));
    bulb.position.set(x+side*.83,4.62,z);scene.add(bulb);
  }
  // Water canal and promenade to the east.
  box('canal',43,-.03,0,16,.1,190,materials.water,false,false);
  box('promenade',34,.12,0,3,.25,190,materials.sidewalk,false,false);
  for(let z=-85;z<90;z+=12){
    box('canal rail',35.7,.65,z, .14,1.1,10,materials.dark,false);
    box('canal rail',50.8,.65,z, .14,1.1,10,materials.dark,false);
  }
  // Parkour district: platforms, ramps, elevated bridges, landing pads.
  box('parkour start platform',-19,1.0,13,8,1.4,8,materials.blue,true);
  box('jump platform A',-28,2.8,4,5,1,5,materials.concrete,true);
  box('jump platform B',-36,4.3,-5,5,1,5,materials.orange,true);
  box('jump platform C',-26,6.2,-15,6,1,6,materials.concrete,true);
  box('high landing',-13,8.2,-23,8,1,8,materials.blue,true);
  box('bridge',-1,8.2,-23,17,.6,3,materials.dark,true);
  box('final platform',11,9.3,-23,7,1,7,materials.orange,true);
  // Ramps using rotated boxes; visual ramps are intentionally non-solid to avoid unstable slope collision.
  const ramp=new THREE.Mesh(new THREE.BoxGeometry(7,.5,11),materials.orange);
  ramp.position.set(-20,4.4,-8);ramp.rotation.x=-.38;ramp.castShadow=true;ramp.receiveShadow=true;scene.add(ramp);
  // ground-level obstacle course.
  box('low vault',-13,.65,22,3,1.3,1.2,materials.orange,true);
  box('vault block',-7,1.2,28,2,2.4,2,materials.concrete,true);
  box('long balance beam',-20,.8,34,2,.8,13,materials.blue,true);
  box('precision pad 1',-28,1.8,43,4,.8,4,materials.orange,true);
  box('precision pad 2',-36,2.8,51,4,.8,4,materials.orange,true);
  box('precision pad 3',-28,3.8,59,4,.8,4,materials.orange,true);

  // Decorative cars and pedestrians (simple stylized low-poly life).
  const carColors=[0x526f80,0xc4c5bb,0xb85e4b,0x39434b,0xd4a64e];
  for(let i=0;i<9;i++){
    const x=(i%3-1)*5.5,z=-72+Math.floor(i/3)*55;
    const body=box('parked car',x,.65,z,2.2,.85,4.1,mat(carColors[i%carColors.length],.38,.25),false);
    box('car roof',x,1.25,z-.2,1.65,.55,2.1,materials.dark,false);
    for(const wx of [-.9,.9]) for(const wz of [-1.35,1.35]){
      const wheel=cylinder(x+wx,.35,z+wz,.35,.35,.18,materials.dark,12);wheel.rotation.z=Math.PI/2;
    }
  }
  // Distant hills.
  for(let i=0;i<18;i++){
    const hill=new THREE.Mesh(new THREE.ConeGeometry(22+Math.random()*15,28+Math.random()*30,8),mat(i%2?0x718b78:0x839987));
    hill.position.set(-160+i*19,-9,-170-Math.random()*30);hill.rotation.y=i;hill.receiveShadow=true;scene.add(hill);
  }

  // Parkour route markers and checkpoint beacons.
  addTextMarker('ROOFTOP RUSH',-19,5,13);
  addTextMarker('CITY TIME TRIAL',-14,3,22,'#f28b48');
  createCheckpoint(-19,1.8,13,'START');
  createCheckpoint(-28,3.7,4,'01');
  createCheckpoint(-36,5.2,-5,'02');
  createCheckpoint(-26,7.1,-15,'03');
  createCheckpoint(-13,9.1,-23,'04');
  createCheckpoint(11,10.2,-23,'FINISH',true);
  createChallengePad(-10,0.2,39,'CANAL DASH','canal');
  createChallengePad(24,0.2,30,'SHARD HUNT','shards');
  createChallengePad(16,0.2,-38,'PRECISION RUN','precision');

  // Glowing collectible shards spread across explorable routes.
  const spots=[[-5,1,8],[14,1,15],[23,1,2],[-18,2.5,34],[-28,3.3,43],[-36,4.3,51],[-28,5.3,59],[-13,9.1,-23],[11,10.2,-23],[30,1,26],[33,1,58]];
  spots.forEach((p,i)=>createCollectible(...p,i));
}

function createCheckpoint(x,y,z,label,finish=false){
  const group=new THREE.Group();group.position.set(x,y,z);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.1,.09,8,28),new THREE.MeshStandardMaterial({color:finish?0xffa45b:0xc8f36b,emissive:finish?0x7c3214:0x536c20,emissiveIntensity:1.4}));
  ring.rotation.x=Math.PI/2;ring.position.y=1.3;group.add(ring);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,2.5,8),new THREE.MeshBasicMaterial({color:finish?0xffa45b:0xc8f36b,transparent:true,opacity:.4}));
  beam.position.y=1.3;group.add(beam);scene.add(group);
  const cp={x,y,z,label,finish,group,active:false};checkpoints.push(cp);
  interactables.push({position:new THREE.Vector3(x,y,z),type:'checkpoint',data:cp});
}
function createChallengePad(x,y,z,title,type){
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.55,1.7,.24,28),new THREE.MeshStandardMaterial({color:0x3f6870,emissive:0x1c5960,emissiveIntensity:.8,metalness:.25}));
  base.position.set(x,y,z);base.castShadow=true;base.receiveShadow=true;scene.add(base);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.25,.075,8,28),new THREE.MeshStandardMaterial({color:0xc8f36b,emissive:0x779a2e,emissiveIntensity:1.4}));
  ring.rotation.x=Math.PI/2;ring.position.set(x,y+.18,z);scene.add(ring);
  addTextMarker(title,x,y+2.3,z);
  interactables.push({position:new THREE.Vector3(x,y+.6,z),type:'challengePad',data:{title,type}});
}
function createCollectible(x,y,z,index){
  const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.48,0),new THREE.MeshStandardMaterial({color:0xc8f36b,emissive:0x789c32,emissiveIntensity:1.6,metalness:.25,roughness:.25}));
  mesh.position.set(x,y+.8,z);mesh.castShadow=true;scene.add(mesh);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.68,.035,6,24),new THREE.MeshBasicMaterial({color:0xc8f36b,transparent:true,opacity:.65}));
  halo.position.copy(mesh.position);halo.rotation.x=Math.PI/2;scene.add(halo);
  collectibles.push({mesh,halo,baseY:y+.8,active:true,index});
}
function lights(){
  scene.add(new THREE.HemisphereLight(0xeaf8ff,0x8ca46d,2.15));
  const sun=new THREE.DirectionalLight(0xfff4d8,3.5);sun.position.set(-70,110,55);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=100;sun.shadow.camera.bottom=-100;sun.shadow.bias=-.00025;
  scene.add(sun);scene.add(sun.target);
  const fill=new THREE.DirectionalLight(0xb6e2ff,.85);fill.position.set(70,35,-80);scene.add(fill);
  return sun;
}
const sun=lights();

function showToast(message){
  ui.toast.textContent=message;ui.toast.classList.add('show');world.toastTimer=2.2;
}
function formatTime(t){const m=Math.floor(t/60),s=Math.floor(t%60),d=Math.floor((t%1)*10);return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${d}`;}
function setObjective(title,desc,count,total){
  ui.objectiveTitle.textContent=title;ui.objectiveDesc.textContent=desc;
  ui.objectiveCount.textContent=`${count} / ${total}`;
  ui.objectiveProgress.style.width=`${total?count/total*100:0}%`;
}
function addScore(points){world.score+=points;ui.score.textContent=String(world.score).padStart(6,'0');}
const challengeProfiles={
  rooftop:{name:'Rooftop Rush',start:[-19,1.95,13],route:[[-28,3.7,4],[-36,5.2,-5],[-26,7.1,-15],[-13,9.1,-23],[11,10.2,-23]],reward:1500},
  canal:{name:'Canal Dash',start:[-10,.95,39],route:[[0,1,39],[13,1,39],[25,1,39],[34,1,15],[34,1,-10]],reward:1100},
  precision:{name:'Precision Run',start:[-20,1.8,34],route:[[-28,2.7,43],[-36,3.7,51],[-28,4.7,59],[-20,1.8,34]],reward:1300},
  shards:{name:'Shard Hunt',start:[24,.95,30],route:[],reward:900}
};
function startChallenge(type='rooftop'){
  if(challenge)return;
  const profile=challengeProfiles[type]||challengeProfiles.rooftop;
  challenge={type,name:profile.name,start:performance.now(),elapsed:0,next:0,total:type==='shards'?5:profile.route.length,finished:false,route:profile.route,reward:profile.reward,baseCollected:world.collected,beacons:[]};
  if(type==='rooftop'){checkpoints.forEach(c=>{c.active=false;c.group.visible=true;});checkpoints[0].active=true;}
  profile.route.forEach((pt)=>{const gate=new THREE.Mesh(new THREE.TorusGeometry(1.05,.08,8,28),new THREE.MeshStandardMaterial({color:0xffa45b,emissive:0x8a3d16,emissiveIntensity:1.5}));gate.rotation.x=Math.PI/2;gate.position.set(pt[0],pt[1]+1.2,pt[2]);scene.add(gate);challenge.beacons.push(gate);});
  ui.challenge.classList.remove('hidden');ui.challengeName.textContent=challenge.name;
  setObjective(challenge.name,type==='shards'?'Collect five glowing shards.':'Pass through every glowing gate.',0,challenge.total);
  showToast(`${challenge.name.toUpperCase()} — GO!`);
}
function completeChallenge(){
  if(!challenge||challenge.finished)return;
  challenge.finished=true;const t=challenge.elapsed;challenge.beacons?.forEach(g=>scene.remove(g));
  const key='vertex-best-rooftop';const old=Number(localStorage.getItem(key)||0);
  const isBest=!old||t<old;if(isBest)localStorage.setItem(key,String(t));
  ui.resultTime.textContent=formatTime(t);
  ui.resultCopy.textContent=isBest?'NEW PERSONAL BEST. The skyline is yours.':`Personal best: ${formatTime(old)}. Try again to beat it.`;
  ui.best.textContent=formatTime(isBest?t:old);
  ui.complete.classList.remove('hidden');pauseGame();
  addScore(challenge?.reward||1500);
}
function resetChallenge(){
  challenge?.beacons?.forEach(g=>scene.remove(g));
  challenge=null;ui.challenge.classList.add('hidden');
  checkpoints.forEach((c,i)=>{c.active=false;c.group.visible=true;});
  setObjective('Find your footing','Explore the city and discover your first challenge.',world.collected,3);
}

function setPlayerPosition(x,y,z){
  player.pos.set(x,y,z);player.vel.set(0,0,0);player.grounded=false;
}
function resolveAxis(axis,delta){
  if(Math.abs(delta)<1e-8)return;
  player.pos[axis]+=delta;
  const r=player.radius, bottom=player.pos.y-.95, top=player.pos.y+.85;
  for(const s of solids){
    if(player.pos.x+r<=s.min.x||player.pos.x-r>=s.max.x||player.pos.z+r<=s.min.z||player.pos.z-r>=s.max.z)continue;
    if(top<=s.min.y||bottom>=s.max.y)continue;
    if(axis==='x'){
      if(delta>0)player.pos.x=s.min.x-r;else player.pos.x=s.max.x+r;
      player.vel.x=0;
    }else if(axis==='z'){
      if(delta>0)player.pos.z=s.min.z-r;else player.pos.z=s.max.z+r;
      player.vel.z=0;
    }else if(axis==='y'){
      if(delta>0){player.pos.y=s.min.y-.85;player.vel.y=0;}
      else{player.pos.y=s.max.y+.95;player.vel.y=0;player.grounded=true;player.coyote=.12;}
    }
  }
}
function groundSnap(previousY){
  const x=player.pos.x,z=player.pos.z,r=player.radius;
  let best=-100;
  for(const s of solids){
    if(x+r<=s.min.x||x-r>=s.max.x||z+r<=s.min.z||z-r>=s.max.z)continue;
    if(s.max.y<=previousY+.14 && s.max.y>best)best=s.max.y;
  }
  if(player.pos.y-.95<=best && player.vel.y<=0){
    player.pos.y=best+.95;player.vel.y=0;player.grounded=true;player.coyote=.12;
  }
  if(player.pos.y<.95 && player.vel.y<=0){
    player.pos.y=.95;player.vel.y=0;player.grounded=true;player.coyote=.12;
  }
}
function updatePhysics(dt){
  const forward=(keys.KeyW?1:0)-(keys.KeyS?1:0);
  const strafe=(keys.KeyD?1:0)-(keys.KeyA?1:0);
  const input=new THREE.Vector3(strafe,0,forward); if(input.lengthSq()>1)input.normalize();
  const slideHeld=!!(keys.ShiftLeft||keys.ShiftRight), sprint=!!(keys.ControlLeft||keys.ControlRight);
  const wasGrounded=player.grounded, speedNow=Math.hypot(player.vel.x,player.vel.z);
  const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw);
  // W follows camera forward; air steering remains responsive by design.
  const wishX=input.x*cos+input.z*sin, wishZ=-input.x*sin+input.z*cos;
  const hasInput=input.lengthSq()>.001, baseSpeed=sprint&&player.stamina>0?16:9.5;
  const maxSpeed=slideHeld&&player.grounded?Math.max(baseSpeed,speedNow):baseSpeed;
  const accel=player.grounded?31:10.5;
  if(hasInput){player.vel.x=THREE.MathUtils.damp(player.vel.x,wishX*maxSpeed,accel,dt);player.vel.z=THREE.MathUtils.damp(player.vel.z,wishZ*maxSpeed,accel,dt);}
  else{const friction=player.grounded?(slideHeld?1.1:9.5):.35;player.vel.x=THREE.MathUtils.damp(player.vel.x,0,friction,dt);player.vel.z=THREE.MathUtils.damp(player.vel.z,0,friction,dt);}
  player.slideHeld=slideHeld;
  if(slideHeld&&hasInput){player.slideCharge=Math.min(1,player.slideCharge+dt*1.35);if(player.grounded){player.sliding=Math.min(.9,player.sliding+dt*2.2);player.vel.x*=Math.pow(.997,dt*60);player.vel.z*=Math.pow(.997,dt*60);}}
  else player.sliding=Math.max(0,player.sliding-dt*3.2);
  if(sprint&&hasInput&&player.stamina>0)player.stamina=Math.max(0,player.stamina-18*dt);else player.stamina=Math.min(100,player.stamina+20*dt);
  player.jumpBuffer=Math.max(0,player.jumpBuffer-dt);if(player.grounded)player.coyote=.14;else player.coyote=Math.max(0,player.coyote-dt);
  if(player.jumpBuffer>0&&player.coyote>0){
    const charged=player.slideCharge;
    if(charged>.15&&!slideHeld){const boost=1+Math.min(1.85,charged*1.85);const v=Math.hypot(player.vel.x,player.vel.z);if(v>.1){player.vel.x*=boost;player.vel.z*=boost;}else if(hasInput){player.vel.x=wishX*baseSpeed*boost;player.vel.z=wishZ*baseSpeed*boost;}player.slideCombo=Math.min(12,player.slideCombo+1);showToast(`SLIDEHOP ×${boost.toFixed(2)} · COMBO ${player.slideCombo}`);}else player.slideCombo=Math.max(0,player.slideCombo-1);
    player.vel.y=slideHeld?9.2:10.8;player.grounded=false;player.coyote=0;player.jumpBuffer=0;player.sliding=0;player.slideCharge=0;
  }
  player.vel.y-=24.5*dt;player.vel.y=Math.max(player.vel.y,-55);player.grounded=false;const prevY=player.pos.y;
  resolveAxis('x',player.vel.x*dt);resolveAxis('z',player.vel.z*dt);resolveAxis('y',player.vel.y*dt);if(!player.grounded)groundSnap(prevY);
  if(!wasGrounded&&player.grounded&&slideHeld){player.slideCharge=Math.min(1,player.slideCharge+.35);showToast('LANDING CHARGED — RELEASE SHIFT + JUMP');}
  if(player.pos.y < -18){setPlayerPosition(currentCheckpoint.x,currentCheckpoint.y,currentCheckpoint.z);player.slideCombo=0;player.slideCharge=0;showToast('CHECKPOINT RECOVERED');if(challenge){challenge=null;ui.challenge.classList.add('hidden');setObjective('Try again','You fell. The course is waiting.',0,3);}}
  player.pos.x=THREE.MathUtils.clamp(player.pos.x,-105,105);player.pos.z=THREE.MathUtils.clamp(player.pos.z,-105,105);
}
function updateCamera(dt){
  const target=new THREE.Vector3(player.pos.x,player.pos.y+player.cameraHeight,player.pos.z);
  const lookDir=new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch),Math.sin(player.pitch),Math.cos(player.yaw)*Math.cos(player.pitch));
  if(world.view===0){
    camera.position.copy(target);
    camera.lookAt(target.clone().add(lookDir));
  }else{
    const behind=new THREE.Vector3(-Math.sin(player.yaw)*5,2.2,-Math.cos(player.yaw)*5);
    const desired=target.clone().add(behind);
    camera.position.lerp(desired,1-Math.exp(-8*dt));
    camera.lookAt(player.pos.x,player.pos.y+1.1,player.pos.z);
  }
}
function updateWorld(dt,elapsed){
  world.dayTime=.5;sun.position.set(-55,115,45);sun.intensity=3.5*world.brightness;scene.background.set(0x92d7fb);scene.fog.color.set(0x92d7fb);scene.fog.density=.00115;ui.clock.textContent=`DAY ${String(world.day).padStart(2,'0')} · 12:00`;
  for(const c of collectibles){
    if(!c.active)continue;
    c.mesh.rotation.y+=dt*1.3;c.mesh.rotation.x+=dt*.45;
    c.mesh.position.y=c.baseY+Math.sin(elapsed*2+c.index)*.16;
    c.halo.position.copy(c.mesh.position);c.halo.rotation.z+=dt*.6;
    if(player.pos.distanceTo(c.mesh.position)<1.35){
      c.active=false;c.mesh.visible=false;c.halo.visible=false;world.collected++;addScore(250);
      showToast('SHARD COLLECTED  +250');
      if(!challenge)setObjective('Explore the city','Collect glowing shards and find hidden routes.',world.collected,collectibles.length);
    }
  }
  for(const cp of checkpoints){
    cp.group.rotation.y+=dt*.4;
    if(!challenge&&player.pos.distanceTo(new THREE.Vector3(cp.x,cp.y,cp.z))<2.4 && cp.label==='START'){
      if(!cp.visited){cp.visited=true;showToast('PRESS E TO START ROOFTOP RUSH');}
    }
  }
  if(challenge&&!challenge.finished){
    challenge.elapsed=(performance.now()-challenge.start)/1000;
    ui.challengeTimer.textContent=formatTime(challenge.elapsed);
  }
  if(world.toastTimer>0){world.toastTimer-=dt;if(world.toastTimer<=0)ui.toast.classList.remove('show');}
}

function checkCheckpoints(){
  if(!challenge)return;
  if(challenge.type==='shards'){
    const found=world.collected-challenge.baseCollected;
    setObjective(challenge.name,'Collect five glowing shards before the timer runs out.',Math.min(found,challenge.total),challenge.total);
    if(found>=challenge.total)completeChallenge();
    return;
  }
  const target=challenge.route[challenge.next];if(!target)return;
  const d=Math.hypot(player.pos.x-target[0],player.pos.y-target[1],player.pos.z-target[2]);
  if(d<2.7){challenge.next++;addScore(250);setObjective(challenge.name,'Gate cleared — keep your momentum.',challenge.next,challenge.total);showToast(`GATE ${challenge.next} / ${challenge.total}`);if(challenge.next>=challenge.total)completeChallenge();}
}
function nearestInteractable(){
  let best=null,dist=3.2;
  for(const item of interactables){
    const d=player.pos.distanceTo(item.position);
    if(d<dist){dist=d;best=item;}
  }
  return best;
}
function interact(){
  const item=nearestInteractable();
  if(item?.type==='checkpoint'&&item.data.label==='START'&&!challenge){
    startChallenge('rooftop');currentCheckpoint.set(-19,1.95,13);setPlayerPosition(-19,1.95,13);
  }else if(item?.type==='challengePad'&&!challenge){
    const profile=challengeProfiles[item.data.type];startChallenge(item.data.type);currentCheckpoint.set(...profile.start);setPlayerPosition(...profile.start);
  }else if(!item){
    showToast('NOTHING TO INTERACT WITH');
  }
}

function startGame(){
  ui.start.classList.add('hidden');ui.hud.classList.remove('hidden');world.started=true;world.paused=false;
  renderer.domElement.requestPointerLock?.();
  showToast('WELCOME TO THE CITY — EXPLORE FREELY');
}
function pauseGame(){
  ui.settings?.classList.add('hidden');
  world.paused=true;
  if(document.pointerLockElement)document.exitPointerLock();
  ui.pause.classList.remove('hidden');
}
function resumeGame(){
  ui.pause.classList.add('hidden');world.paused=false;
  renderer.domElement.requestPointerLock?.();
}
function restartWorld(){
  world.score=0;world.collected=0;ui.score.textContent='000000';
  collectibles.forEach(c=>{c.active=true;c.mesh.visible=true;c.halo.visible=true;});
  setPlayerPosition(0,.95,18);player.yaw=Math.PI;player.pitch=0;
  currentCheckpoint.set(0,.95,18);resetChallenge();
  ui.complete.classList.add('hidden');ui.pause.classList.add('hidden');
  world.paused=false;renderer.domElement.requestPointerLock?.();
  showToast('WORLD RESET');
}

function onKeyDown(e){
  keys[e.code]=true;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(e.code==='Space'&&!e.repeat)player.jumpBuffer=.16;
  if(e.code==='KeyE'&&!e.repeat)interact();
  if(e.code==='KeyV'&&!e.repeat){world.view=1-world.view;showToast(world.view?'THIRD-PERSON VIEW':'FIRST-PERSON VIEW');}
  if(e.code==='Escape'&&world.started&&!world.paused)pauseGame();
}
function onKeyUp(e){keys[e.code]=false;}
function onMouseMove(e){
  if(!pointerLocked||world.paused)return;
  player.yaw-=e.movementX*.0022*world.sensitivity;
  player.pitch=THREE.MathUtils.clamp(player.pitch+(world.invertLook?1:-1)*e.movementY*.0018*world.sensitivity,-1.25,1.25);
}
document.addEventListener('keydown',onKeyDown);document.addEventListener('keyup',onKeyUp);
document.addEventListener('mousemove',onMouseMove);
document.addEventListener('pointerlockchange',()=>{
  pointerLocked=document.pointerLockElement===renderer.domElement;
  if(world.started&&!world.paused&&!pointerLocked){ui.interaction.textContent='CLICK TO CAPTURE MOUSE';}
  else ui.interaction.textContent='';
});
renderer.domElement.addEventListener('click',()=>{
  if(world.started&&!world.paused&&!pointerLocked)renderer.domElement.requestPointerLock?.();
});
ui.startBtn.addEventListener('click',startGame);
ui.pauseBtn.addEventListener('click',()=>{if(!world.paused)pauseGame();});
ui.resumeBtn.addEventListener('click',resumeGame);
ui.restartBtn.addEventListener('click',restartWorld);
ui.continueBtn.addEventListener('click',()=>{ui.complete.classList.add('hidden');resetChallenge();resumeGame();});
$('game').addEventListener('contextmenu',e=>e.preventDefault());


function syncSettings(){ui.fov.value=String(camera.fov);ui.fovValue.textContent=`${camera.fov}°`;ui.sens.value=String(Math.round(world.sensitivity*100));ui.sensValue.textContent=`${world.sensitivity.toFixed(1)}×`;ui.bright.value=String(Math.round(world.brightness*100));ui.brightValue.textContent=`${Math.round(world.brightness*100)}%`;ui.cameraSetting.value=String(world.view);ui.invert.checked=world.invertLook;}
ui.settingsBtn?.addEventListener('click',()=>{syncSettings();ui.settings.classList.remove('hidden');ui.pause.classList.add('hidden');});
ui.settingsDone?.addEventListener('click',()=>{ui.settings.classList.add('hidden');ui.pause.classList.remove('hidden');showToast('SETTINGS SAVED');});
ui.fov?.addEventListener('input',()=>{camera.fov=Number(ui.fov.value);camera.updateProjectionMatrix();ui.fovValue.textContent=`${camera.fov}°`;});
ui.sens?.addEventListener('input',()=>{world.sensitivity=Number(ui.sens.value)/100;ui.sensValue.textContent=`${world.sensitivity.toFixed(1)}×`;});
ui.bright?.addEventListener('input',()=>{world.brightness=Number(ui.bright.value)/100;ui.brightValue.textContent=`${Math.round(world.brightness*100)}%`;});
ui.cameraSetting?.addEventListener('change',()=>{world.view=Number(ui.cameraSetting.value);});
ui.invert?.addEventListener('change',()=>{world.invertLook=ui.invert.checked;});

function resize(){
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
}
addEventListener('resize',resize);

function updateHUD(){
  const speed=Math.hypot(player.vel.x,player.vel.z)*3.6;
  ui.speed.textContent=Math.round(speed);
  const best=Number(localStorage.getItem('vertex-best-rooftop')||0);
  ui.best.textContent=best?formatTime(best):'—';
  ui.boostLevel.textContent=`${(1+player.slideCharge*1.85).toFixed(2)}×`;ui.boostFill.style.width=`${player.slideCharge*100}%`;ui.boostStatus.textContent=player.slideHeld?'HOLD THROUGH LANDING':'RELEASE + JUMP TO BOOST';
}
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.033),elapsed=clock.elapsedTime;
  if(!world.paused&&world.started){
    updatePhysics(dt);updateWorld(dt,elapsed);checkCheckpoints();updateCamera(dt);
    if(performance.now()-lastHud>100){updateHUD();lastHud=performance.now();}
  }else{
    updateWorld(dt,elapsed);
    camera.position.set(0,28,58);camera.lookAt(0,3,0);
  }
  renderer.render(scene,camera);
}

// Initialize world and present title screen.
createWorld();
const loadSteps=['Laying out the city…','Building parkour routes…','Adding the atmosphere…','Almost ready…'];
let step=0;
const loader=setInterval(()=>{
  step++;ui.loadbar.style.width=`${Math.min(100,step*25)}%`;
  ui.loadStatus.textContent=loadSteps[Math.min(step-1,loadSteps.length-1)];
  if(step>=4){
    clearInterval(loader);ui.loading.classList.add('hidden');ui.start.classList.remove('hidden');
    const best=Number(localStorage.getItem('vertex-best-rooftop')||0);ui.best.textContent=best?formatTime(best):'—';
  }
},180);
animate();
