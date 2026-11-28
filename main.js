import * as THREE from "https://esm.sh/three@0.181.1";
import RAPIER from "https://esm.sh/@dimforge/rapier3d-compat@0.19.3";
import * as H from "./hockey.js?v=20261127-hockey-v5";
import * as RI from "./robotimport.js";
import * as RIUI from "./robotimport-ui.js?v=20261127-import-v1";
await RAPIER.init();
const phone=matchMedia('(pointer:coarse)').matches||/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);document.body.classList.toggle('phone',phone);
// Hockey : adhérence latérale des roues (rigidité du frottement latéral Rapier). La valeur par défaut (1) laisse le robot glisser comme sur de la glace ;
// `grip` ne la modifie pas. Mesuré : à 15, un robot lancé de côté à 0,5 m/s s'arrête en 0,25 s (0,04 m) ; à 60, le dérapage en virage tombe de 19–42° à 5–12°,
// sans retournement en conduite aléatoire (30 essais).
const HOCKEY_SIDE_GRIP=60;
// Hockey : la rotation demandée diminue avec la vitesse (roue extérieure limitée par le moteur, comme un robot à deux roues) : x1 à l'arrêt, ~0,3 à vitesse max.
// Sans cela le robot tourne à 4–8 rad/s à pleine vitesse et dérape de 20–40°. Combiné à HOCKEY_SIDE_GRIP = 60 : dérapage 3–12°.
const HOCKEY_TURN_SPEED_LIMIT=1.5;
const SETTINGS_DEF={

hookLength:{label:'Longueur des crochets avant',unit:'m',min:0.35,max:2.75,step:.05,value:1.55},


baseLength:{label:'Longueur de la base bleue',unit:'m',min:0.4,max:3.4,step:.05,value:1.9},
baseWidth:{label:'Largeur de la base bleue',unit:'m',min:0.9,max:3.7,step:.05,value:2.3},
puckDiameter:{label:'Diamètre des palets',unit:'m',min:0.2,max:1.6,step:.05,value:0.9},



puckCount:{label:'Nombre de palets',unit:'',min:2,max:14,step:1,value:8},
mass:{label:'Poids du châssis',unit:'kg',min:2,max:10,step:1,value:4},

linearDamping:{label:'Amortissement linéaire',unit:'',min:0.02,max:0.14,step:.01,value:0.08},
angularDamping:{label:'Amortissement rotation',unit:'',min:0.05,max:0.39,step:.01,value:0.22},
friction:{label:'Friction du châssis',unit:'',min:0.15,max:1.35,step:.05,value:0.75},



damping:{label:'Amortissement de la suspension',unit:'',min:2,max:10,step:.5,value:6},stiffness:{label:'Raideur suspension',unit:'',min:15,max:125,step:5,value:70},


grip:{label:'Adhérence des roues',unit:'',min:1.4,max:11.8,step:.1,value:6.6},

maxSpeed:{label:'Vitesse maximale',unit:'m/s',min:20.5,max:59.5,step:.5,value:40},
acceleration:{label:'Accélération maximale',unit:'m/s²',min:20.5,max:59.5,step:.5,value:55},


playerSpin:{label:'Force rotation joueur',unit:'N',min:140,max:1260,step:20,value:400},






centerOfMassY:{label:'Centre de gravité hauteur (− bas, + haut)',unit:'m',min:-0.52,max:0.08,step:.01,value:-0.22},

};
const HOCKEY_DEF={
fieldWidth:{label:'Largeur du terrain',unit:'m',min:19,max:41,step:1,value:30},fieldLength:{label:'Longueur du terrain',unit:'m',min:21,max:39,step:1,value:30},goalWidth:{label:'Largeur des buts',unit:'m',min:1,max:9,step:.25,value:5},teamSize:{label:'Format : robots par équipe (1 = 1v1, 2 = 2v2)',unit:'',min:1,max:2,step:1,value:1},solo:{label:'Mode solo (1v0) : joueur 1 seul, sans adversaire (1 = oui)',unit:'',min:0,max:1,step:1,value:0},humanPlayers:{label:'Joueurs humains (clavier / manettes ; le reste = IA)',unit:'',min:0,max:4,step:1,value:1},aiLevel:{label:'Difficulté de l’IA (1 = débutant, 10 = expert)',unit:'',min:1,max:10,step:1,value:5},periodDuration:{label:'Durée du match (règlement : 5 min, sans périodes, temps effectif)',unit:'s',min:60,max:600,step:10,value:300},puckReset:{label:'Palet remis au centre après un but (1 = oui, 0 = non : il reste en place)',unit:'',min:0,max:1,step:1,value:1},winningScore:{label:'Score pour gagner (0 = aucun : le règlement ne fixe que la durée)',unit:'',min:0,max:9,step:1,value:0},goalResetDelay:{label:'Délai remise en jeu',unit:'s',min:0.4,max:2.4,step:.2,value:1.4},hockeyPuckDiameter:{label:'Diamètre du palet',unit:'m',min:0.2,max:1.6,step:.05,value:0.9},hockeyPuckMass:{label:'Masse du palet',unit:'kg',min:0,max:5,step:0.001,value:0.2},hockeyPuckBounce:{label:'Rebond du palet',unit:'',min:0.05,max:0.45,step:.05,value:0.25},hockeyPuckSlide:{label:'Friction/glissement du palet',unit:'',min:0.05,max:0.15,step:.05,value:0.1},
};
Object.assign(SETTINGS_DEF,HOCKEY_DEF);
const CONFIG_V6_DEFAULTS={"hookLength":1.55,"baseLength":1.9,"baseWidth":2.3,"puckDiameter":0.9,"puckCount":8,"mass":4,"linearDamping":0.08,"angularDamping":0.22,"friction":0.75,"stiffness":70,"grip":6.6,"maxSpeed":40,"acceleration":49.5,"playerSpin":400,"centerOfMassY":-0.22,"fieldWidth":20,"fieldLength":33,"goalWidth":6.5,"goalResetDelay":1.4,"hockeyPuckDiameter":0.9,"hockeyPuckMass":0.043,"hockeyPuckBounce":0.25,"hockeyPuckSlide":0.1};for(const [key,value] of Object.entries(CONFIG_V6_DEFAULTS))if(SETTINGS_DEF[key])SETTINGS_DEF[key].value=value;
// Hockey Micro, règlement Robocore du 15/01/2024 : robot 454 g, <= 20 x 20 cm ; ring 2,93-3,66 x 1,46-1,83 m, buts 0,52 x 0,18 m,
// murs 0,18 m, coins de 0,24 à 0,30 m de diamètre, palet 31,7 x 12,7 mm. Tout est en mètres réels (SI). [valeur, min, max, pas]
const MICRO_DEF={baseWidth:[.18,.10,.20,.005],baseLength:[.13,.06,.15,.005],hookLength:[.07,.02,.10,.005],mass:[.454,.2,.454,.001],centerOfMassY:[-.008,-.02,.02,.001],
maxSpeed:[3,1,5,.1],acceleration:[6,2,9,.5],playerSpin:[.6,.1,1.5,.05],stiffness:[2000,500,5000,100],damping:[10,4,20,.5],grip:[1.1,.4,2,.05],friction:[.4,.15,1,.05],
fieldWidth:[1.65,1.46,1.83,.01],fieldLength:[3.3,2.93,3.66,.01],goalWidth:[.52,.3,.8,.01],hockeyPuckDiameter:[.0317,.02,.08,.0005],hockeyPuckMass:[.012,.005,.2,.001],
hockeyPuckBounce:[.4,.05,.8,.05],hockeyPuckSlide:[.25,.05,.6,.05],puckDiameter:[.09,.02,.16,.005]};
for(const [k,[value,min,max,step]] of Object.entries(MICRO_DEF))Object.assign(SETTINGS_DEF[k],{value,min,max,step});
Object.assign(SETTINGS_DEF,{centerOfMassZ:{label:'Centre de gravité avant/arrière (− arrière, + vers le nez)',unit:'m',min:-.05,max:.08,step:.005,value:0},
scoopRadius:{label:'Nez arrondi : rayon du creux',unit:'m',min:.016,max:.06,step:.0005,value:.0185},
scoopDepth:{label:'Nez arrondi : profondeur du creux (≤ ½ palet)',unit:'m',min:.002,max:.02,step:.0005,value:.0158},
cornerRadius:{label:'Coins du ring : rayon (règlement : 0,12 à 0,15 m)',unit:'m',min:0,max:.3,step:.005,value:.135},
cameraHeight:{label:'Caméra latérale : hauteur',unit:'m',min:.3,max:6,step:.1,value:2.2},
cameraOffset:{label:'Caméra latérale : éloignement du ring',unit:'m',min:.2,max:6,step:.1,value:1.6},
cameraRotation:{label:'Caméra latérale : angle (rotation horizontale)',unit:'°',min:-45,max:45,step:1,value:0},
goalCameraHeight:{label:'Caméra derrière le but : hauteur',unit:'m',min:.3,max:6,step:.1,value:1.9},
goalCameraOffset:{label:'Caméra derrière le but : éloignement',unit:'m',min:.2,max:6,step:.1,value:.9},
goalCameraRotation:{label:'Caméra derrière le but : angle (rotation horizontale)',unit:'°',min:-60,max:60,step:1,value:0},
followCameraHeight:{label:'Caméra de suivi : hauteur',unit:'m',min:.2,max:3,step:.05,value:.75},
followCameraDistance:{label:'Caméra de suivi : éloignement du robot',unit:'m',min:.3,max:4,step:.05,value:1.2},
followCameraAngle:{label:'Caméra de suivi : angle autour du robot (0 = côté crochets)',unit:'°',min:-180,max:180,step:5,value:0}});

let settings=Object.fromEntries(Object.entries(SETTINGS_DEF).map(([k,v])=>[k,v.value]));const launchParams=new URLSearchParams(location.search);for(const key of Object.keys(settings))if(launchParams.has(key))settings[key]=Number(launchParams.get(key));settings.teamSize=Math.max(1,Math.min(2,Math.round(settings.teamSize)||1));settings.humanPlayers=Math.max(0,Math.min(2*settings.teamSize,Math.round(settings.humanPlayers)||0));if(settings.solo){settings.teamSize=1;settings.humanPlayers=1}const devices=(launchParams.get('devices')||'').split(',').filter(Boolean);Object.assign(settings,{"hookThickness":0.016,"aiForce":2,"aiSpin":0.25,"maxTurnRate":9,"hockeyPuckHeight":0.0127,"puckHeight":0.0127,"puckRestitution":0.4,"puckFriction":0.25,"gravity":-9.81,"restitution":0.02,"timestep":120,"baseHeight":0.04,"centerOfMassX":0,"wheelHeight":0.031,"wheelRadius":0.025,"suspensionRest":0.012,"wallHeight":0.18,"wallThickness":0.02,"goalDepth":0.18,"unit":0.1,"fieldGrow":0,"wheelWidth":0.02});
// Robot importé (STEP, STL, OBJ, GLB…) : remplace le châssis et le nez paramétriques ; ses dimensions, son centre de gravité et sa masse écrasent les réglages.
const robotModel=await RIUI.loadStoredModel();if(robotModel){RI.applyToSettings(robotModel,settings);settings.mass=robotModel.mass}
settings.compression=settings.damping*.75;settings.relaxation=settings.damping;
let grid=document.querySelector('#optionGrid');if(!grid){grid=document.createElement('div');grid.id='optionGrid';const card=document.querySelector('#options .optionsCard');if(card)card.prepend(grid);else{const options=document.querySelector('#options');if(options)options.appendChild(grid)}}
const OPTION_GROUPS=[
 ['Match – Hockey',['teamSize','solo','humanPlayers','aiLevel','periodDuration','winningScore','puckReset','goalResetDelay']],
 ['Terrain – Hockey Micro (un seul ring, quel que soit le format)',['fieldWidth','fieldLength','goalWidth','cornerRadius']],
 ['Palet – Hockey',['hockeyPuckDiameter','hockeyPuckMass','hockeyPuckBounce','hockeyPuckSlide']],
 ['Robot Micro (454 g, 20 × 20 cm maximum)',['baseWidth','baseLength','hookLength','mass','centerOfMassY','centerOfMassZ']],
 ['Nez arrondi (règlement §2.8.5 et 2.8.6)',['scoopRadius','scoopDepth']],
 ['Caméra latérale – Hockey',['cameraHeight','cameraOffset','cameraRotation']],
 ['Caméra derrière le but – Hockey',['goalCameraHeight','goalCameraOffset','goalCameraRotation']],
 ['Caméra de suivi',['followCameraHeight','followCameraDistance','followCameraAngle']],
 ['Moteurs',['maxSpeed','acceleration','playerSpin']],
 ['Suspension et roues',['stiffness','damping','grip']],
 ['Physique',['friction','linearDamping','angularDamping']],
 ['Palets – laboratoire',['puckDiameter','puckCount']]
];
// Valeurs réelles mesurées en simulation (robot Micro 454 g, 2 roues motrices) : l'accélération annoncée n'est jamais atteinte (régulation en vitesse + traction).
const realMotion=s=>({accel:Math.min(.95*s.acceleration,1.55*s.maxSpeed),speed:.9*s.maxSpeed});
const motionNote=document.createElement('p');motionNote.id='motionCheck';motionNote.className='optionGroupTitle';
const updateMotionNote=()=>{const r=realMotion(settings);motionNote.textContent=`Valeurs réelles mesurées : accélération ≈ ${r.accel.toFixed(1)} m/s² (annoncée ${settings.acceleration}), vitesse ≈ ${r.speed.toFixed(1)} m/s (annoncée ${settings.maxSpeed})`};
const microNote=document.createElement('p');microNote.id='microCheck';microNote.className='optionGroupTitle';grid.before(microNote);const updateMicroCheck=()=>{const bad=H.microCheck(settings);microNote.textContent=bad.length?'Hors règlement Micro : '+bad.join(', '):'Conforme au règlement Hockey Micro (15/01/2024)'};
for(const [groupName,keys] of OPTION_GROUPS){const title=document.createElement('h3');title.className='optionGroupTitle';title.textContent=groupName;grid.appendChild(title);for(const key of keys){const def=SETTINGS_DEF[key];if(!def)continue;const row=document.createElement('div');row.className='option';row.innerHTML=`<label><span>${def.label}</span><output id="out-${key}">${settings[key]} ${def.unit}</output></label><input id="opt-${key}" type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${settings[key]}">`;grid.appendChild(row);const input=row.querySelector('input'),output=row.querySelector('output');input.addEventListener('input',()=>{settings[key]=Number(input.value);updateMicroCheck();updateMotionNote();output.textContent=`${key==='hockeyPuckMass'?Number(input.value).toFixed(3):input.value} ${def.unit}`})}if(groupName==='Moteurs'&&launchParams.get('mode')==='hockey'){updateMotionNote();grid.appendChild(motionNote)}}updateMicroCheck();RIUI.mountImportUI(document.querySelector('.optionsCard'),document.querySelector('#optionSearch'),robotModel);

function exportCurrentConfig(button){
 const payload={format:'Robot Push Lab configuration',version:6,exportedAt:new Date().toISOString(),settings:{...settings}};
 const json=JSON.stringify(payload,null,2);
 const panel=button.closest('.optionsCard');
 const area=panel.querySelector('.configExport');
 area.value=json;area.classList.remove('hidden');area.focus();area.select();
 let copied=false;
 try{if(navigator.clipboard?.writeText){navigator.clipboard.writeText(json).then(()=>{button.textContent='Config copiée';setTimeout(()=>button.textContent='Exporter la config',1800)}).catch(()=>{button.textContent='Copie manuelle';area.focus();area.select()})}else{document.execCommand('copy');button.textContent='Config copiée';setTimeout(()=>button.textContent='Exporter la config',1800)}}catch{button.textContent='Copie manuelle';area.focus();area.select()}
}
document.querySelectorAll('.exportConfig').forEach(button=>button.addEventListener('click',()=>exportCurrentConfig(button)));

function resetOptions(){for(const [key,def] of Object.entries(SETTINGS_DEF)){settings[key]=def.value;document.querySelector('#opt-'+key).value=def.value;document.querySelector('#out-'+key).textContent=def.value+' '+def.unit}}
document.querySelector('#optionsOpen').onclick=()=>document.querySelector('#options').classList.remove('hidden');document.querySelector('#optionsClose').onclick=()=>document.querySelector('#options').classList.add('hidden');document.querySelector('#defaults').onclick=resetOptions;


const scene=new THREE.Scene();scene.background=new THREE.Color(0x07101d);scene.fog=new THREE.Fog(0x07101d,30,68);const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.02,200);const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,phone?1.5:2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;document.body.appendChild(renderer.domElement);scene.add(new THREE.HemisphereLight(0xc7edff,0x142038,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.6);sun.position.set(10,18,8);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-2.5,right:2.5,top:2.5,bottom:-2.5,near:1,far:50});sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;scene.add(sun);
const world=new RAPIER.World({x:0,y:settings.gravity,z:0});world.integrationParameters.lengthUnit=settings.unit;world.timestep=1/settings.timestep;const objects=[],crates=[],keys={};
const DEFAULT_KEYS={forward:'z',back:'s',left:'q',right:'d',reset:'r',camera:'c',diag:'v'};let keyBindings={...DEFAULT_KEYS},waitingKey=null;
const DEFAULT_PAD={throttle:{axis:2,invert:-1},steering:{axis:0,invert:1},reset:0,camera:1,diag:2};let padBindings=JSON.parse(JSON.stringify(DEFAULT_PAD)),waitingPad=null,activePad=null,lastPadButtons=[],padAxisBaseline=null;let invertThrottle=false,invertSteering=false;
try{const saved=JSON.parse(localStorage.getItem('robotPushLabControls')||'null');if(saved){if(saved.keys)keyBindings={...keyBindings,...saved.keys};if(saved.pad)padBindings={...padBindings,...saved.pad};invertThrottle=!!saved.invertThrottle;invertSteering=!!saved.invertSteering}}catch{}let started=false,aiMode=false,cameraView=0,hockeyMode=launchParams.get('mode')==='hockey',match=null,hockeyPuckReset=null,mForward=0,mTurn=0,aiTurn=0,aiNext=0;
const material=c=>new THREE.MeshStandardMaterial({color:c,roughness:.72,metalness:.12});
function staticBox(size,pos,color,rot={x:0,y:0,z:0,w:1}){const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material(color));mesh.position.set(...pos);mesh.quaternion.set(rot.x,rot.y,rot.z,rot.w);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pos).setRotation(rot));world.createCollider(RAPIER.ColliderDesc.cuboid(size[0]/2,size[1]/2,size[2]/2).setFriction(1.2),body);return {mesh,body}}
function styleTransparentWall(mesh){
 const g=mesh.geometry.parameters,w=g.width,h=g.height,d=g.depth;
 mesh.material=new THREE.MeshStandardMaterial({color:0xb8c0c8,transparent:true,opacity:.22,roughness:.5,metalness:0,depthWrite:false});
 const edgeMat=new THREE.MeshStandardMaterial({color:0x08090b,roughness:.7});
 const t=.01;
 const addEdge=(size,pos)=>{const e=new THREE.Mesh(new THREE.BoxGeometry(...size),edgeMat);e.position.set(...pos);e.castShadow=true;mesh.add(e)};
 for(const y of [-h/2,h/2]){addEdge([w+t,t,t],[0,y,-d/2]);addEdge([w+t,t,t],[0,y,d/2]);addEdge([t,t,d+t],[-w/2,y,0]);addEdge([t,t,d+t],[w/2,y,0])}
 for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])addEdge([t,h+t,t],[x,0,z]);
}
function dynamicBox(size,pos,color,mass=4){const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material(color));mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...pos).setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(.25));world.createCollider(RAPIER.ColliderDesc.cuboid(size[0]/2,size[1]/2,size[2]/2).setMass(mass).setFriction(.9).setRestitution(.03),body);const o={mesh,body};objects.push(o);return o}
function dynamicPuck(diameter,height,pos,color=0xffcf42,mass=.012,friction=settings.puckFriction,restitution=settings.puckRestitution){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(diameter/2,diameter/2,height,28),material(color));mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...pos).setCcdEnabled(true).setLinearDamping(.05).setAngularDamping(.08));world.createCollider(RAPIER.ColliderDesc.cylinder(height/2,diameter/2).setMass(Math.max(.002,mass)).setFriction(friction).setRestitution(restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max),body);const o={mesh,body,puck:true};objects.push(o);return o}
const floorT=.02,floorColliderT=.3,HA=hockeyMode?H.arenaFor(settings.teamSize,settings):null,hs=hockeyMode?HA.scale:1,arenaW=hockeyMode?HA.width:3.4,arenaL=hockeyMode?HA.length:3.4,wallH=hockeyMode?settings.wallHeight:.2,wallT=hockeyMode?settings.wallThickness:.05;if(HA)HA.unit=settings.unit;if(hockeyMode){scene.background=new THREE.Color(0x303236);scene.fog=new THREE.Fog(0x303236,220,700);const exteriorGround=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000),new THREE.MeshStandardMaterial({color:0x303236,roughness:1,metalness:0}));exteriorGround.rotation.x=-Math.PI/2;exteriorGround.position.y=-floorT;exteriorGround.receiveShadow=true;scene.add(exteriorGround)}if(!hockeyMode)staticBox([arenaW,.5,arenaL],[0,-.25,0],0x19334a);if(hockeyMode){const markingMat=new THREE.MeshBasicMaterial({color:0x08090b});const midLine=new THREE.Mesh(new THREE.PlaneGeometry(arenaW-.05,.006),markingMat);midLine.rotation.x=-Math.PI/2;midLine.position.set(0,.001,0);scene.add(midLine);const centerRing=new THREE.Mesh(new THREE.RingGeometry(.295,.3,96),markingMat);centerRing.rotation.x=-Math.PI/2;centerRing.position.set(0,.0015,0);scene.add(centerRing)}const goalGap=hockeyMode?settings.goalWidth:0;if(hockeyMode){const cr=Math.min(settings.cornerRadius,(arenaW-goalGap)/2-.01,arenaL/2-.01);const rc=cr>0?cr+wallT/2:0;
// Sol : épaisseur visible fine floorT (dessus à y=0). Collider = un seul cuboïde continu sous le terrain ET les buts (sans arête à la ligne de but, sinon le palet y décolle),
// de forte épaisseur floorColliderT : le palet lâché de 0,45 m à la remise en jeu (~3 m/s) traversait un collider de 2 cm. Pas de convexHull (le palet le traverse aussi).
// Le sol de but ci-dessous n'est qu'un maillage.
// Maillage visible : rectangle à coins arrondis de rayon cr = face intérieure des murs (axe des murs à arenaW/2, donc face à arenaW/2-wallT/2).
// Les roues sont des rayons verticaux : ils ne doivent toucher que le sol. Un rayon parti de l'intérieur d'un mur (châssis enfoncé de quelques mm) renvoyait
// une réaction de plus de 250 N (suspension normale : ~2 N) qui catapultait le robot : retournements et « roues qui montent » au contact des murs et des buts.
world.hockeyFloorHandle=world.createCollider(RAPIER.ColliderDesc.cuboid(arenaW/2,floorColliderT/2,arenaL/2+settings.goalDepth).setTranslation(0,-floorColliderT/2,0).setFriction(1.2),world.createRigidBody(RAPIER.RigidBodyDesc.fixed())).handle;
const fw=arenaW/2-wallT/2,fl=arenaL/2-wallT/2,nf=cr>0?12:0,fp=[];for(const sx of [-1,1])for(const sz of [-1,1])for(let k=0;k<=nf;k++){const a=nf?k/nf*Math.PI/2:0;fp.push([sx*(fw-cr+cr*Math.cos(a)),sz*(fl-cr+cr*Math.sin(a))])}
fp.sort((p,q)=>Math.atan2(p[1],p[0])-Math.atan2(q[1],q[0]));
const floorGeo=new THREE.ExtrudeGeometry(new THREE.Shape(fp.map(([x,z])=>new THREE.Vector2(x,z))),{depth:floorT,bevelEnabled:false});floorGeo.rotateX(Math.PI/2);
const floorMesh=new THREE.Mesh(floorGeo,material(0xe7e9ec));floorMesh.receiveShadow=true;scene.add(floorMesh);
for(const z of [-arenaL/2,arenaL/2]){const side=(arenaW-goalGap)/2-rc;const wl=staticBox([side,wallH,wallT],[-(goalGap/2+side/2),wallH/2,z],0x274f68);const wr=staticBox([side,wallH,wallT],[(goalGap/2+side/2),wallH/2,z],0x274f68);styleTransparentWall(wl.mesh);styleTransparentWall(wr.mesh)}for(const x of [-arenaW/2,arenaW/2]){const wall=staticBox([wallT,wallH,arenaL-2*rc],[x,wallH/2,0],0x274f68);styleTransparentWall(wall.mesh)}
// Coins arrondis du ring : arc de cercle de rayon cr, approché par 6 murs droits par coin (le côté intérieur touche le cercle).
if(cr>0)for(const sx of [-1,1])for(const sz of [-1,1]){const n=6,cx=sx*(arenaW/2-rc),cz=sz*(arenaL/2-rc),rm=rc,len=2*rm*Math.tan(Math.PI/(4*n))+wallT;for(let k=0;k<n;k++){const a=(k+.5)/n*Math.PI/2,nx=sx*Math.cos(a),nz=sz*Math.sin(a),yaw=Math.atan2(-nz,nx);const w=staticBox([wallT,wallH,len],[cx+nx*rm,wallH/2,cz+nz*rm],0x274f68,{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)});styleTransparentWall(w.mesh)}}}else{for(const v of [[0,-1.7,3.4,.05],[0,1.7,3.4,.05],[-1.7,0,.05,3.4],[1.7,0,.05,3.4]])staticBox([v[2],.2,v[3]],[v[0],.1,v[1]],0x274f68)}if(!hockeyMode){const angle=-.10;staticBox([.7,.032,.5],[.7,.038,.2],0x557d92,{x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)})}
const chassisSize=[settings.baseWidth,settings.baseHeight,settings.baseLength];
const robots=[];
function createRobot(team,color,spawn){
const robotMesh=new THREE.Group(),base=robotModel?new THREE.Group():new THREE.Mesh(new THREE.BoxGeometry(...chassisSize),material(color));base.castShadow=true;robotMesh.add(base);
// Nez arrondi (règlement §2.8.5/2.8.6) : le contour sert à l'affichage, les mêmes polygones servent aux collisions.
const nose=H.scoopShape({baseWidth:settings.baseWidth,noseLength:settings.hookLength,puckDiameter:settings.hockeyPuckDiameter,radius:settings.scoopRadius,depth:settings.scoopDepth}),noseParts=H.noseParts(nose),noseY0=-settings.baseHeight/2-.0015,noseY1=noseY0+settings.hookThickness,noseZ0=settings.baseLength/2;
if(!robotModel){const geo=new THREE.ExtrudeGeometry(new THREE.Shape(H.noseOutline(nose).map(([x,z])=>new THREE.Vector2(x,z))),{depth:settings.hookThickness,bevelEnabled:false});geo.rotateX(Math.PI/2);const noseMesh=new THREE.Mesh(geo,material(0xffb34d));noseMesh.position.set(0,noseY1,noseZ0);noseMesh.castShadow=noseMesh.receiveShadow=true;robotMesh.add(noseMesh)}
scene.add(robotMesh);
const robot=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(spawn.x,.06,spawn.z).setRotation(spawn.q).setCcdEnabled(true).setLinearDamping(settings.linearDamping).setAngularDamping(settings.angularDamping));if(!robotModel)world.createCollider(RAPIER.ColliderDesc.cuboid(settings.baseWidth/2,settings.baseHeight/2,settings.baseLength/2).setMass(0).setFriction(settings.friction).setRestitution(settings.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),robot);
if(!robotModel)for(const poly of noseParts){const pts=[];for(const [x,z] of poly)for(const y of [noseY0,noseY1])pts.push(x,y,noseZ0+z);const d=RAPIER.ColliderDesc.convexHull(new Float32Array(pts));if(d)world.createCollider(d.setMass(0).setFriction(.2).setRestitution(settings.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),robot)}
const importedWheels=[];
if(robotModel){const team0=new THREE.Color(color);for(const [pi,p] of robotModel.parts.entries()){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p.positions.slice(),3));g.setIndex(new THREE.BufferAttribute(p.indices,1));const wi=p.role==='wheel'?robotModel.wheels.findIndex(w=>w.parts.includes(pi)):-1,c=p.color?new THREE.Color(...p.color):new THREE.Color(.5,.5,.55);if(p.role!=='wheel')c.lerp(team0,.45);
if(wi>=0){const w=robotModel.wheels[wi];g.translate(-w.center[0],-w.center[1],-w.center[2]);g.computeVertexNormals();const m=new THREE.Mesh(g,material(c.getHex()));m.castShadow=true;(importedWheels[wi]??=(()=>{const grp=new THREE.Group();grp.position.set(...w.center);robotMesh.add(grp);return grp})()).add(m)}else{g.computeVertexNormals();const m=new THREE.Mesh(g,material(c.getHex()));m.castShadow=m.receiveShadow=true;base.add(m)}}
for(const pts of robotModel.hulls){const d=RAPIER.ColliderDesc.convexHull(pts);if(d)world.createCollider(d.setMass(0).setFriction(settings.friction).setRestitution(settings.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),robot)}}
function applyRobotMassProperties(){const inertia={x:Math.max(1e-5,settings.mass*(settings.baseHeight**2+settings.baseLength**2)/12),y:Math.max(1e-5,settings.mass*(settings.baseWidth**2+settings.baseLength**2)/12),z:Math.max(1e-5,settings.mass*(settings.baseWidth**2+settings.baseHeight**2)/12)};robot.setAdditionalMassProperties(settings.mass,{x:settings.centerOfMassX,y:settings.centerOfMassY,z:settings.centerOfMassZ},inertia,{x:0,y:0,z:0,w:1},true)}applyRobotMassProperties();
const vehicle=world.createVehicleController(robot),wheelPos=robotModel&&robotModel.wheels.length?robotModel.wheels.map(w=>({x:w.center[0],y:w.center[1]+settings.suspensionRest*.85,z:w.center[2],drive:true,radius:w.radius})):[{x:-(settings.baseWidth/2),y:-(settings.baseHeight/2)+settings.wheelHeight,z:0,drive:true},{x:(settings.baseWidth/2),y:-(settings.baseHeight/2)+settings.wheelHeight,z:hockeyMode?0:-(settings.baseLength*.32),drive:true}];for(const p of wheelPos)vehicle.addWheel(p,{x:0,y:-1,z:0},{x:1,y:0,z:0},settings.suspensionRest,p.radius??settings.wheelRadius);for(let i=0;i<vehicle.numWheels();i++){vehicle.setWheelSuspensionStiffness(i,settings.stiffness);vehicle.setWheelSuspensionCompression(i,settings.compression);vehicle.setWheelSuspensionRelaxation(i,settings.relaxation);vehicle.setWheelFrictionSlip(i,wheelPos[i].drive?settings.grip:Math.min(.65,settings.grip));if(hockeyMode)vehicle.setWheelSideFrictionStiffness(i,HOCKEY_SIDE_GRIP)}
const wheelMeshes=importedWheels.length?importedWheels:wheelPos.map(p=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(settings.wheelRadius,settings.wheelRadius,settings.wheelWidth,18),material(0x17202a));m.rotation.z=Math.PI/2;m.position.set(p.x,p.y,p.z);robotMesh.add(m);return m});
const R={team,robotMesh,base,robot,vehicle,wheelPos,wheelMeshes,imported:!!(robotModel&&importedWheels.length),spawn,applyRobotMassProperties,index:robots.length,slot:0,cmd:{f:0,t:0}};robots.push(R);return R}
if(hockeyMode){const n=settings.teamSize;for(let k=0;k<n;k++)for(const team of [0,1]){if(settings.solo&&team===1)continue;const pose=H.startPose(team,k,n,HA),R=createRobot(team,team===0?0x1aa4dc:0xe8553d,{x:pose.x,z:pose.z,q:{x:0,y:Math.sin(pose.yaw/2),z:0,w:Math.cos(pose.yaw/2)}});R.slot=k}}else createRobot(0,0x1aa4dc,{x:0,z:1,q:{x:0,y:1,z:0,w:0}});
const {robotMesh,base,robot,vehicle,wheelPos,wheelMeshes}=robots[0];



if(!hockeyMode)for(let i=0;i<10;i++){const a=i/10*Math.PI*2,r=(5+(i%3)*2)*.1;crates.push(dynamicBox([.135,.135,.135],[Math.cos(a)*r,.1,Math.sin(a)*r-.2],i%2?0xf49b43:0xb675df,(3+i*.5)*.01))}
const pucks=[];if(!hockeyMode)for(let i=0;i<settings.puckCount;i++){const a=i/settings.puckCount*Math.PI*2,r=(4.5+(i%3)*1.7)*.1;pucks.push(dynamicPuck(settings.puckDiameter,settings.puckHeight,[Math.cos(a)*r,settings.puckHeight/2+.005,Math.sin(a)*r-.1],i%2?0xffcf42:0x54e5ff))}document.querySelector('#puckCount').textContent=pucks.length;let hockeyPuck=null;if(hockeyMode){hockeyPuck=dynamicPuck(settings.hockeyPuckDiameter,settings.hockeyPuckHeight,[0,settings.hockeyPuckHeight/2+.004,0],0xffcf42,settings.hockeyPuckMass,settings.hockeyPuckSlide,settings.hockeyPuckBounce);for(const z of [-arenaL/2-settings.goalDepth/2,arenaL/2+settings.goalDepth/2]){const gf=new THREE.Mesh(new THREE.BoxGeometry(settings.goalWidth,floorT,settings.goalDepth+wallT/2),material(0x08090b));gf.position.set(0,-floorT/2,z+(z>0?-1:1)*wallT/4);gf.receiveShadow=true;scene.add(gf);const stopZ=(z>0?1:-1)*(arenaL/2+settings.goalDepth);staticBox([settings.goalWidth,wallH,wallT],[0,wallH/2,stopZ],0x08090b);for(const gx of [-1,1])staticBox([wallT,wallH,settings.goalDepth],[gx*(settings.goalWidth/2+wallT/2),wallH/2,z],0x08090b)}document.body.classList.add('hockey');document.querySelector('#puckCount').textContent='1'}
// Diagnostic helpers: wheel rays/contacts, center of mass, driving force arrows.
let diagnostics=true;const diagnosticGroup=new THREE.Group();scene.add(diagnosticGroup);const comMarker=new THREE.Mesh(new THREE.SphereGeometry(.012,14,10),new THREE.MeshBasicMaterial({color:0xff3d6e}));diagnosticGroup.add(comMarker);const rayLines=[],contactMarkers=[];for(let i=0;i<robots[0].wheelPos.length;i++){const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,-1,0)]),line=new THREE.Line(g,new THREE.LineBasicMaterial({color:0xff3344}));rayLines.push(line);diagnosticGroup.add(line);const m=new THREE.Mesh(new THREE.SphereGeometry(.008,10,8),new THREE.MeshBasicMaterial({color:0x44ff77}));contactMarkers.push(m);diagnosticGroup.add(m)}const forceArrow=new THREE.ArrowHelper(new THREE.Vector3(0,0,-1),new THREE.Vector3(),.2,0x44aaff);diagnosticGroup.add(forceArrow);
function resetRobot(R){R.robot.setTranslation({x:R.spawn.x,y:.06,z:R.spawn.z},true);R.robot.setRotation(R.spawn.q,true);R.robot.setLinvel({x:0,y:0,z:0},true);R.robot.setAngvel({x:0,y:0,z:0},true)}function reset(){resetRobot(robots[0])}function tuneRobot(R){const {robot,vehicle,wheelPos,wheelMeshes,base,applyRobotMassProperties}=R;const wheelX=settings.baseWidth/2;if(!R.imported)for(let i=0;i<2;i++){wheelPos[i].x=i===0?-wheelX:wheelX;wheelPos[i].y=-(settings.baseHeight/2)+settings.wheelHeight;wheelPos[i].z=0;vehicle.setWheelChassisConnectionPointCs(i,wheelPos[i]);wheelMeshes[i].position.set(wheelPos[i].x,wheelPos[i].y,wheelPos[i].z)}applyRobotMassProperties();if(!robotModel)base.scale.set(settings.baseWidth/chassisSize[0],settings.baseHeight/chassisSize[1],settings.baseLength/chassisSize[2]);world.gravity={x:0,y:settings.gravity,z:0};world.timestep=1/settings.timestep;robot.setLinearDamping(settings.linearDamping);robot.setAngularDamping(settings.angularDamping);for(let i=0;i<vehicle.numWheels();i++){vehicle.setWheelSuspensionStiffness(i,settings.stiffness);vehicle.setWheelSuspensionCompression(i,settings.compression);vehicle.setWheelSuspensionRelaxation(i,settings.relaxation);vehicle.setWheelFrictionSlip(i,wheelPos[i].drive?settings.grip:Math.min(.65,settings.grip));if(hockeyMode)vehicle.setWheelSideFrictionStiffness(i,HOCKEY_SIDE_GRIP)}}function padsList(){return [...(navigator.getGamepads?.()||[])].filter(p=>p&&p.connected)}
function padAxes(p){const a=p.axes||[];let f=(a[padBindings.throttle.axis]||0)*padBindings.throttle.invert*(invertThrottle?-1:1),t=(a[padBindings.steering.axis]||0)*padBindings.steering.invert*(invertSteering?-1:1);if(Math.abs(f)<.12)f=0;if(Math.abs(t)<.12)t=0;return {f,t}}
function isAI(R,pads){return R.index>=settings.humanPlayers||(devOf(R.index)==='auto'&&R.index>=2&&!pads[R.index])}
const devOf=h=>devices[h]||'auto',taken=d=>{for(let i=0;i<settings.humanPlayers;i++)if(devOf(i)===d)return true;return false};
const kbdCmd=a=>a?{f:(keys[keyBindings.forward]?1:0)-(keys[keyBindings.back]?1:0),t:(keys[keyBindings.left]?1:0)-(keys[keyBindings.right]?1:0)}:{f:(keys.arrowup?1:0)-(keys.arrowdown?1:0),t:(keys.arrowleft?1:0)-(keys.arrowright?1:0)};
function humanInputs(h,pads){const d=devOf(h);if(d==='kbdA')return kbdCmd(true);if(d==='kbdB')return kbdCmd(false);if(d.startsWith('pad')){const p=pads[Number(d.slice(3))];return p?padAxes(p):{f:0,t:0}}
 if(h===0){const pd=readPadInputs(),k=kbdCmd(true),usePad=!taken('pad0'),useK=!taken('kbdA');return {f:phone?mForward:(usePad&&Math.abs(pd.f)>.04?pd.f:(useK?k.f:0)),t:phone?-mTurn:(usePad&&Math.abs(pd.t)>.04?pd.t:(useK?k.t:0))}}
 let f=0,t=0;const p=pads[h];if(p&&!taken('pad'+h)){const a=padAxes(p);f=a.f;t=a.t}if(h===1&&!taken('kbdB')){const k=kbdCmd(false);if(Math.abs(f)<.04)f=k.f;if(Math.abs(t)<.04)t=k.t}return {f,t}}
function hockeyCmd(R,pads){if(!match||H.isLocked(match))return {f:0,t:0};if(isAI(R,pads))return R.cmd;return humanInputs(R.index,pads)}
function holdPuck(){const b=hockeyPuck.body;b.setGravityScale(0,true);b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true);b.setRotation({x:0,y:0,z:0,w:1},true);b.setTranslation({x:0,y:H.RULES.holdHeight*settings.unit,z:0},true)}
function beginMatch(){match=H.createMatch({periodDuration:settings.periodDuration,winningScore:settings.winningScore,goalDelay:settings.goalResetDelay,resetPuck:!!settings.puckReset,arenaW,arenaL,goalWidth:settings.goalWidth,goalDepth:settings.goalDepth,wallH,unit:settings.unit,puckRadius:settings.hockeyPuckDiameter/2});holdPuck()}
function onMatchEvent(e){const b=hockeyPuck.body;if(e.type==='puckReturn'){const t=b.translation();hockeyPuckReset={from:{x:t.x,y:t.y,z:t.z}};b.setGravityScale(0,true);b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true)}else if(e.type==='faceoff'){hockeyPuckReset=null;for(const R of robots)resetRobot(R);holdPuck()}else if(e.type==='release'){if(hockeyPuckReset){hockeyPuckReset=null;b.setTranslation({x:0,y:H.RULES.holdHeight*settings.unit,z:0},true)}b.setGravityScale(1,true);b.wakeUp();b.setLinvel({x:0,y:0,z:0},true)}}
function thinkAI(dt){const pads=padsList(),pt=hockeyPuck.body.translation(),puck={x:pt.x,z:pt.z},n=settings.teamSize;for(const team of [0,1]){let best=null,bd=1e9;const ai=robots.filter(R=>R.team===team&&isAI(R,pads));for(const R of ai){const t=R.robot.translation(),d=Math.hypot(t.x-puck.x,t.z-puck.z);if(d<bd){bd=d;best=R}}for(const R of ai){if(R.backT>0){R.backT-=dt;R.cmd={f:.5,t:R.backDir};continue}const sv=R.robot.linvel();R.stuckT=Math.abs(R.cmd.f)>.2&&Math.hypot(sv.x,sv.z)<.5*settings.unit?(R.stuckT||0)+dt:0;if(R.stuckT>.8){R.stuckT=0;R.backT=.6;R.backDir=Math.random()<.5?-1:1;continue}R.aiT=(R.aiT||0)-dt;if(R.aiT>0)continue;const prof=H.aiProfile(R.level??settings.aiLevel);R.aiT=prof.delay;const t=R.robot.translation(),{fx,fz}=H.hookDir(R.robot.rotation());R.cmd=H.aiCommand({self:{x:t.x,z:t.z,fx,fz},team,slot:R.slot,n,role:R===best?'chase':'guard',puck,arena:HA,profile:prof,aimNoise:(Math.random()*2-1)*prof.noise})}}}
function hockeyTick(dt){if(!match)return;const b=hockeyPuck.body,t=b.translation(),v=b.linvel();for(const e of H.stepMatch(match,dt,{x:t.x,y:t.y,z:t.z,speed:Math.hypot(v.x,v.z)}))onMatchEvent(e);if((match.phase==='goal'||match.phase==='reset')&&hockeyPuckReset){const k=Math.min(1,1-match.t/match.cfg.goalDelay),e=k*k*(3-2*k),f=hockeyPuckReset.from;b.setTranslation({x:f.x*(1-e),y:f.y+(H.RULES.holdHeight*settings.unit-f.y)*e,z:f.z*(1-e)},true)}if(!H.isLocked(match)){for(const R of robots){R.flipT=H.upY(R.robot.rotation())<.35?(R.flipT||0)+dt:0;if(R.flipT>H.RULES.flipTime){resetRobot(R);R.flipT=0}}thinkAI(dt)}}
function updateHockeyHud(){const m=match,c=Math.ceil(m.clock),bd=document.getElementById('hockeyBoard'),set=(id,v,pop)=>{const e=document.getElementById(id),t=String(v);if(e.textContent!==t){const had=e.textContent!=='';e.textContent=t;if(pop&&had){e.classList.remove('pop');void e.offsetWidth;e.classList.add('pop')}}};let msg='';if(m.phase==='ended')msg=m.winner<0?'Match nul':'Victoire équipe '+(m.winner===0?'bleue':'rouge');else if(m.phase==='intermission')msg='Égalité : mort subite';else if(m.phase==='goal'||(m.flash>0&&m.phase==='play'))msg='But · équipe '+(m.lastScorer===0?'bleue':'rouge');else if(m.phase==='reset')msg='Remise en jeu';set('hbS0',m.score[0],true);set('hbS1',m.score[1],true);set('hbClock',(m.overtime?'+':'')+Math.floor(c/60)+':'+String(c%60).padStart(2,'0'));set('hbPeriod',m.overtime?'Mort subite':'');set('hbCountN',m.phase==='countdown'?Math.max(1,Math.ceil(m.t)):'');if(msg)set('hbBanner',msg);bd.dataset.phase=m.phase;bd.dataset.banner=msg?'1':'0';bd.dataset.team=m.lastScorer<0?0:m.lastScorer}function start(ai){for(const R of robots){resetRobot(R);tuneRobot(R)}if(hockeyMode)beginMatch();aiMode=ai;started=true;document.body.classList.add('started');document.body.classList.toggle('ai',ai);document.querySelector('#menu').classList.add('hidden');cameraView=0;document.querySelector('#camstate').textContent=hockeyMode?'Latérale':'Iso'}const launchQuery=m=>{const q=new URLSearchParams();for(const k of Object.keys(SETTINGS_DEF))q.set(k,settings[k]);q.set('devices',Array.from({length:6},(_,i)=>devices[i]||'auto').join(','));q.set('mode',m);return q.toString()};function launchWithSettings(ai){location.search=launchQuery(ai?'ai':'human')}document.querySelector('#human').onclick=()=>launchWithSettings(false);document.querySelector('#ai').onclick=()=>launchWithSettings(true);document.querySelector('#hockey').onclick=()=>{location.search=launchQuery('hockey')};if(launchParams.get('mode'))queueMicrotask(()=>start(launchParams.get('mode')==='ai'));document.querySelector('#reset').onclick=reset;document.querySelector('#restart').onclick=()=>location.reload();document.querySelector('#cam').onclick=()=>{cameraView=(cameraView+1)%(hockeyMode?3:2);document.querySelector('#camstate').textContent=hockeyMode?['Latérale','Derrière le but','Suivi'][cameraView]:['Iso','Suivi'][cameraView]};document.querySelector('#diag').onclick=()=>{diagnostics=!diagnostics;diagnosticGroup.visible=diagnostics;document.querySelector('#diagstate').textContent=diagnostics?'Oui':'Non'};
function saveControls(){try{localStorage.setItem('robotPushLabControls',JSON.stringify({keys:keyBindings,pad:padBindings,invertThrottle,invertSteering}))}catch{}}
function keyName(k){if(k===' ')return 'ESPACE';if(k.startsWith('Arrow'))return k.replace('Arrow','').toUpperCase();return k.length===1?k.toUpperCase():k}
function renderControls(){document.querySelectorAll('[data-keybind]').forEach(b=>b.textContent=keyName(keyBindings[b.dataset.keybind]));const legend=document.querySelector('#keyboardLegend');if(legend)legend.textContent=keyName(keyBindings.forward)+' avancer · '+keyName(keyBindings.back)+' reculer · '+keyName(keyBindings.left)+' gauche · '+keyName(keyBindings.right)+' droite';document.querySelectorAll('[data-axis]').forEach(b=>b.textContent='Axe '+(padBindings[b.dataset.axis].axis+1));document.querySelectorAll('[data-padbutton]').forEach(b=>b.textContent='Bouton '+(padBindings[b.dataset.padbutton]+1));document.querySelector('#invertThrottle').checked=invertThrottle;document.querySelector('#invertSteering').checked=invertSteering}
function scanPad(){const pads=navigator.getGamepads?.()||[];activePad=[...pads].find(p=>p&&p.connected)||null;if(activePad){let calibrated=false;if(padBindings.throttle.center===undefined){padBindings.throttle.center=activePad.axes[padBindings.throttle.axis]||0;calibrated=true}if(padBindings.steering.center===undefined){padBindings.steering.center=activePad.axes[padBindings.steering.axis]||0;calibrated=true}if(calibrated)saveControls()}const box=document.querySelector('#padStatus');if(!box)return;if(activePad){box.classList.add('connected');box.querySelector('b').textContent='Manette connectée';box.querySelector('small').textContent=activePad.id+' · '+activePad.axes.length+' axes · '+activePad.buttons.length+' boutons'}else{box.classList.remove('connected');box.querySelector('b').textContent='Aucune manette détectée';box.querySelector('small').textContent='Branche ta manette puis appuie sur un bouton.'}}
function openCommandPanel(){document.querySelector('#commandsPanel').classList.remove('hidden');scanPad();renderControls()}
document.querySelector('#gameCommands').onclick=openCommandPanel;
document.querySelector('#gameSettings').onclick=()=>document.querySelector('#options').classList.remove('hidden');
document.querySelector('#backToMenu').onclick=()=>{const q=new URLSearchParams();for(const [k,v] of Object.entries(settings))q.set(k,v);location.search=q.toString()};
document.querySelector('#commandsOpen').onclick=()=>{document.querySelector('#commandsPanel').classList.remove('hidden');scanPad();renderControls()};
document.querySelector('#commandsClose').onclick=()=>document.querySelector('#commandsPanel').classList.add('hidden');
document.querySelectorAll('[data-keybind]').forEach(b=>b.onclick=()=>{if(waitingKey)waitingKey.classList.remove('waiting');waitingKey=b;b.classList.add('waiting');b.textContent='Appuie…';document.querySelector('#assignHint').textContent='Appuie sur la nouvelle touche du clavier.'});
document.querySelectorAll('[data-axis],[data-padbutton]').forEach(b=>b.onclick=()=>{if(waitingPad)waitingPad.classList.remove('waiting');waitingPad=b;const current=[...(navigator.getGamepads?.()||[])].find(p=>p&&p.connected);padAxisBaseline=current?[...current.axes]:null;b.classList.add('waiting');b.textContent='En attente…';document.querySelector('#assignHint').textContent=b.dataset.axis?'Déplace l’axe dans le sens souhaité, sans toucher les autres sticks.':'Appuie sur le bouton de manette à affecter.'});
document.querySelector('#invertThrottle').onchange=e=>{invertThrottle=e.target.checked;saveControls()};
document.querySelector('#invertSteering').onchange=e=>{invertSteering=e.target.checked;saveControls()};
document.querySelector('#resetCommands').onclick=()=>{keyBindings={...DEFAULT_KEYS};padBindings=JSON.parse(JSON.stringify(DEFAULT_PAD));invertThrottle=false;invertSteering=false;waitingKey=waitingPad=null;renderControls();saveControls();document.querySelector('#assignHint').textContent='Commandes par défaut restaurées.'};
addEventListener('gamepadconnected',scanPad);addEventListener('gamepaddisconnected',scanPad);renderControls();
addEventListener('keydown',e=>{if(waitingKey){keyBindings[waitingKey.dataset.keybind]=e.key.toLowerCase();waitingKey.classList.remove('waiting');waitingKey=null;renderControls();saveControls();e.preventDefault();return}const k=e.key.toLowerCase();keys[k]=1;if(k===keyBindings.reset)reset();if(k===keyBindings.camera)document.querySelector('#cam').click();if(k===keyBindings.diag)document.querySelector('#diag').click()});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=0);
const joy=document.querySelector('#joystick'),stick=document.querySelector('#stick');function moveJoy(e){const r=joy.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.31,len=Math.hypot(dx,dy)||1,k=Math.min(1,max/len),x=dx*k,y=dy*k;stick.style.transform=`translate(${x}px,${y}px)`;mTurn=x/max;mForward=-y/max}function stopJoy(){mTurn=mForward=0;stick.style.transform='translate(0,0)'}joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);moveJoy(e)};joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))moveJoy(e)};joy.onpointerup=joy.onpointercancel=stopJoy;
function readPadInputs(){
 const pads=navigator.getGamepads?.()||[];
 const p=activePad&&pads[activePad.index]?.connected?pads[activePad.index]:[...pads].find(x=>x&&x.connected);
 const fm=document.querySelector('#throttleMeter'),tm=document.querySelector('#steeringMeter'),fv=document.querySelector('#throttleValue'),tv=document.querySelector('#steeringValue');
 if(!p){activePad=null;if(fm)fm.value=0;if(tm)tm.value=0;if(fv)fv.textContent='0 %';if(tv)tv.textContent='0 %';return {f:0,t:0}}
 activePad=p;
 const axes=p.axes||[],buttons=p.buttons||[];
 let captured=false;
 if(waitingPad){
  if(waitingPad.dataset.axis){
   let chosen=-1,peak=.35,delta=0;
   for(let i=0;i<axes.length;i++){const d=(axes[i]||0)-(padAxisBaseline?.[i]??0);if(Math.abs(d)>peak){peak=Math.abs(d);chosen=i;delta=d}}
   if(chosen>=0){const name=waitingPad.dataset.axis;padBindings[name]={axis:chosen,invert:Math.sign(delta)||1,center:padAxisBaseline?.[chosen]??0};waitingPad.classList.remove('waiting');waitingPad=null;padAxisBaseline=null;renderControls();saveControls();document.querySelector('#assignHint').textContent='Axe '+(chosen+1)+' affecté. La position de repos est calibrée.';captured=true}
  }else{
   const chosen=buttons.findIndex(x=>x&&x.pressed);
   if(chosen>=0){padBindings[waitingPad.dataset.padbutton]=chosen;waitingPad.classList.remove('waiting');waitingPad=null;padAxisBaseline=null;renderControls();saveControls();document.querySelector('#assignHint').textContent='Bouton '+(chosen+1)+' affecté et sauvegardé.';captured=true}
  }
 }
 // Les axes analogiques sont lus sur toute leur plage native : -1 = -100 %, 0 = neutre, +1 = +100 %.
 // Ne pas soustraire le point de repos mémorisé lors de l'affectation : cela écrasait une moitié de la plage.
 let rawF=axes[padBindings.throttle.axis]||0,rawT=axes[padBindings.steering.axis]||0;
 let f=rawF*padBindings.throttle.invert*(invertThrottle?-1:1);
 let t=rawT*padBindings.steering.invert*(invertSteering?-1:1);
 if(Math.abs(f)<.12)f=0;if(Math.abs(t)<.12)t=0;
 if(fm)fm.value=f;if(tm)tm.value=t;if(fv)fv.textContent=(f>0?'+':'')+Math.round(f*100)+' %';if(tv)tv.textContent=Math.round(t*100)+' %';
 if(!captured){
  for(const name of ['reset','camera','diag']){
   const idx=padBindings[name],pressed=!!buttons[idx]?.pressed;
   if(pressed&&!lastPadButtons[idx]){if(name==='reset')reset();else document.querySelector(name==='camera'?'#cam':'#diag').click()}
  }
 }
 lastPadButtons=buttons.map(x=>!!x?.pressed);
 return {f,t}
}
function inputs(){if(aiMode){const now=performance.now();if(now>aiNext){aiNext=now+700+Math.random()*1400;aiTurn=Math.random()*2-1}return {f:.30,t:aiTurn}}const pad=readPadInputs();const kf=(keys[keyBindings.forward]?1:0)-(keys[keyBindings.back]?1:0),kt=(keys[keyBindings.left]?1:0)-(keys[keyBindings.right]?1:0);return {f:phone?mForward:(Math.abs(pad.f)>.04?pad.f:kf),t:phone?-mTurn:(Math.abs(pad.t)>.04?pad.t:kt)}}
// Hockey : le frein de roue (setWheelBrake) n'a aucun effet mesurable et fait pivoter le robot ; on freine donc avec le moteur, comme pour accélérer.
const HOCKEY_BRAKE_GAIN=8;
// Hockey : robot plaqué contre un mur alors qu'on demande une rotation (throttle maintenu ou à peine relâché) : la poussée l'empêche de tourner (0° en 1,5 s mesuré).
// Si sa vitesse est quasi nulle et sa rotation < 35 % de la consigne depuis HOCKEY_UNSTICK_DELAY s, il recule HOCKEY_UNSTICK_TIME s (40 % de l'accélération)
// dans le sens opposé à sa poussée, en tournant ; le temps minimum évite que la poussée reprenne dès qu'il bouge.
const HOCKEY_UNSTICK_DELAY=.25,HOCKEY_UNSTICK_TIME=.3;
let lastDrive=0,lastTurn=0;function driveRobot(R,f,t){const {robot,vehicle}=R;if(Math.abs(f)>.04||Math.abs(t)>.02)robot.wakeUp();const q=robot.rotation(),forward=new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w)),velocity=robot.linvel(),forwardSpeed=velocity.x*forward.x+velocity.y*forward.y+velocity.z*forward.z,targetSpeed=f*settings.maxSpeed;let drive=0,brake=0;const hasThrottle=Math.abs(f)>.04,reversing=hasThrottle&&forwardSpeed*f<-.08;if(reversing&&!hockeyMode){brake=3}else if(hasThrottle){const desiredAccel=THREE.MathUtils.clamp((targetSpeed-forwardSpeed)*2,-settings.acceleration,settings.acceleration),totalForce=aiMode?THREE.MathUtils.clamp(desiredAccel*settings.mass,-settings.aiForce,settings.aiForce):desiredAccel*settings.mass;drive=totalForce/vehicle.numWheels()}else if(hockeyMode){const brakeForce=THREE.MathUtils.clamp(-forwardSpeed*HOCKEY_BRAKE_GAIN,-settings.acceleration,settings.acceleration)*settings.mass;drive=(aiMode?THREE.MathUtils.clamp(brakeForce,-settings.aiForce,settings.aiForce):brakeForce)/vehicle.numWheels()}else{brake=3}
if(hockeyMode){const spd=Math.hypot(velocity.x,velocity.z);if(Math.abs(f)>.3){R.pushDir=Math.sign(f);R.pushT=.8}else R.pushT=Math.max(0,(R.pushT||0)-world.timestep);
R.blockT=Math.abs(t)>.25&&spd<.15&&Math.abs(robot.angvel().y)<.35*Math.abs(t)*settings.maxTurnRate?(R.blockT||0)+world.timestep:0;
if(R.blockT>HOCKEY_UNSTICK_DELAY){const dir=Math.abs(f)>.3?Math.sign(f):R.pushT>0?R.pushDir:0;if(dir){R.unstickDir=dir;R.unstickT=HOCKEY_UNSTICK_TIME}}
if((R.unstickT||0)>0){R.unstickT-=world.timestep;const back=-R.unstickDir*settings.acceleration*.4*settings.mass;drive=(aiMode?THREE.MathUtils.clamp(back,-settings.aiForce,settings.aiForce):back)/vehicle.numWheels()}}
const spinMax=aiMode?settings.aiSpin:settings.playerSpin,yawTarget=-t*settings.maxTurnRate*(hockeyMode?Math.max(.15,1-Math.abs(forwardSpeed)/(settings.maxSpeed*HOCKEY_TURN_SPEED_LIMIT)):1),spin=THREE.MathUtils.clamp((yawTarget-robot.angvel().y)*spinMax/(.25*settings.maxTurnRate),-spinMax,spinMax);for(let i=0;i<vehicle.numWheels();i++){const left=R.wheelPos[i].x<0;vehicle.setWheelEngineForce(i,drive+(left?-spin:spin));vehicle.setWheelBrake(i,brake);vehicle.setWheelSteering(i,0)}if(Math.abs(t)>.02){const yawAssist=spin*settings.baseWidth*world.timestep*(hockeyMode?.045:.035);robot.applyTorqueImpulse({x:0,y:yawAssist,z:0},true)}vehicle.updateVehicle(world.timestep,RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,hockeyMode?c=>c.handle===world.hockeyFloorHandle:undefined)}function updateVehicle(){if(!started)return;const pads=hockeyMode?padsList():null;if(hockeyMode)readPadInputs();for(const R of robots){const c=hockeyMode?hockeyCmd(R,pads):inputs();if(R===robots[0]){lastDrive=c.f;lastTurn=c.t}driveRobot(R,c.f,c.t)}}

let controlPreviewFrame=0;function previewControls(){readPadInputs();if(document.querySelector('#commandsPanel')&&!document.querySelector('#commandsPanel').classList.contains('hidden'))scanPad();controlPreviewFrame=requestAnimationFrame(previewControls)}requestAnimationFrame(previewControls);
const clock=new THREE.Clock();let acc=0;function sync(){for(const R of robots){const p=R.robot.translation(),q=R.robot.rotation();R.robotMesh.position.set(p.x,p.y,p.z);R.robotMesh.quaternion.set(q.x,q.y,q.z,q.w);if(R.imported)R.wheelMeshes.forEach((m,i)=>{m.position.y=R.wheelPos[i].y-R.vehicle.wheelSuspensionLength(i);m.rotation.x=R.vehicle.wheelRotation(i)})}for(const o of objects){const p=o.body.translation(),q=o.body.rotation();o.mesh.position.set(p.x,p.y,p.z);o.mesh.quaternion.set(q.x,q.y,q.z,q.w)}}function loop(){requestAnimationFrame(loop);acc+=Math.min(clock.getDelta(),.05);while(acc>=world.timestep){updateVehicle();world.step();if(hockeyMode)hockeyTick(world.timestep);acc-=world.timestep}sync();const p=robotMesh.position,q=robotMesh.quaternion;if(hockeyMode&&cameraView===0){camera.position.set(arenaW/2+settings.cameraOffset*hs,settings.cameraHeight*hs,0);camera.lookAt(p.x,p.y+.6*settings.unit,p.z);camera.rotateY(THREE.MathUtils.degToRad(settings.cameraRotation))}else if(hockeyMode&&cameraView===1){camera.position.set(0,settings.goalCameraHeight*hs,arenaL/2+settings.goalDepth+settings.goalCameraOffset*hs);camera.lookAt(p.x,p.y+.6*settings.unit,p.z);camera.rotateY(THREE.MathUtils.degToRad(settings.goalCameraRotation))}else if(!hockeyMode&&cameraView===0){const isoTarget=new THREE.Vector3(p.x+2.4,p.y+3,p.z+2.4);camera.position.lerp(isoTarget,.055);camera.lookAt(p.x,p.y+.6*settings.unit,p.z)}else{const target=new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(settings.followCameraAngle))*settings.followCameraDistance,settings.followCameraHeight,Math.cos(THREE.MathUtils.degToRad(settings.followCameraAngle))*settings.followCameraDistance).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),new THREE.Euler().setFromQuaternion(q).y)).add(p);camera.position.lerp(target,.07);camera.lookAt(p.x,p.y+settings.unit,p.z)}let contacts=0;for(let i=0;i<vehicle.numWheels();i++)if(vehicle.wheelIsInContact(i))contacts++;const up=new THREE.Vector3(0,1,0).applyQuaternion(q).y;document.querySelector('#contacts').textContent=contacts+'/'+vehicle.numWheels();document.querySelector('#state').textContent=contacts===0?'Air':up<.35?'Renversé':'Sol';document.querySelector('#speed').textContent=Math.abs(vehicle.currentVehicleSpeed()).toFixed(1);if(hockeyMode&&match)updateHockeyHud();if(diagnostics){comMarker.position.copy(robotMesh.position).add(new THREE.Vector3(settings.centerOfMassX,settings.centerOfMassY,settings.centerOfMassZ).applyQuaternion(robotMesh.quaternion));const quat=robotMesh.quaternion;for(let i=0;i<wheelPos.length;i++){const wp=new THREE.Vector3(wheelPos[i].x,wheelPos[i].y,wheelPos[i].z).applyQuaternion(quat).add(robotMesh.position),end=wp.clone().add(new THREE.Vector3(0,-(settings.suspensionRest+settings.wheelRadius+.035),0));rayLines[i].geometry.setFromPoints([wp,end]);const contact=vehicle.wheelIsInContact(i);rayLines[i].material.color.setHex(contact?0x44ff77:0xff3344);contactMarkers[i].visible=contact;contactMarkers[i].position.copy(end)}const dir=new THREE.Vector3(0,0,-1).applyQuaternion(quat).setY(0).normalize();forceArrow.position.copy(robotMesh.position);forceArrow.setDirection(dir);forceArrow.setLength(.04+Math.abs(lastDrive)*.25,.028,.014);forceArrow.setColor(new THREE.Color(lastDrive>=0?0x44aaff:0xffaa44))}for(const R of robots)if(R.robot.translation().y<-.5)resetRobot(R);renderer.render(scene,camera)}addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});(function initMenuUi(){
const $=id=>document.getElementById(id),q=$('quickSetup'),search=$('optionSearch');
const set=(k,v)=>{const i=$('opt-'+k);if(!i)return;i.value=v;i.dispatchEvent(new Event('input'))};
const padsNow=()=>[...(navigator.getGamepads?.()||[])].filter(p=>p&&p.connected);
const padName=n=>{const p=padsNow()[n];return 'Manette '+(n+1)+(p?' · '+String(p.id||'').split(' (')[0].slice(0,24):' (non détectée)')};
let lastKey='';
function renderDevices(force){const box=$('qDevices');if(!box)return;const n=settings.solo?1:settings.humanPlayers,key=n+'|'+devices.slice(0,n).join()+'|'+padsNow().length;if(!force&&key===lastKey)return;lastKey=key;box.innerHTML='';
 const opts=[['auto','Automatique'],['kbdA','Clavier A · Z S Q D'],['kbdB','Clavier B · flèches'],...[0,1,2,3].map(k=>['pad'+k,padName(k)])];
 for(let i=0;i<n;i++){const row=document.createElement('div');row.className='line';row.innerHTML='<label for="qDev'+i+'">Joueur '+(i+1)+'</label>';const sel=document.createElement('select');sel.id='qDev'+i;sel.className='sel';sel.setAttribute('aria-label','Commande du joueur '+(i+1));
  for(const [v,l] of opts){const o=document.createElement('option');o.value=v;o.textContent=l;if(v!=='auto'&&devices.some((d,j)=>j!==i&&j<n&&d===v))o.disabled=true;if(v===(devices[i]||'auto'))o.selected=true;sel.appendChild(o)}
  sel.onchange=()=>{devices[i]=sel.value;renderDevices(true)};row.appendChild(sel);box.appendChild(row)}}
function sync(){if(!q)return;q.classList.toggle('solo',!!settings.solo);q.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.n==='solo'?!!settings.solo:(!settings.solo&&Number(b.dataset.n)===settings.teamSize))));$('qHumans').textContent=settings.humanPlayers;$('qAi').value=settings.aiLevel;$('qAiOut').textContent=settings.aiLevel;$('qReset').checked=!!settings.puckReset;renderDevices(false)}
if(q){q.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{const v=b.dataset.n;if(v==='solo'){set('solo',1);set('teamSize',1);set('humanPlayers',1)}else{set('solo',0);set('teamSize',Number(v));if(settings.humanPlayers>2*settings.teamSize)set('humanPlayers',2*settings.teamSize)}sync()});
$('qHumMinus').onclick=()=>{set('humanPlayers',Math.max(0,settings.humanPlayers-1));sync()};
$('qHumPlus').onclick=()=>{set('humanPlayers',Math.min(2*settings.teamSize,settings.humanPlayers+1));sync()};
$('qAi').oninput=e=>{set('aiLevel',Number(e.target.value));sync()};
$('qReset').onchange=e=>{set('puckReset',e.target.checked?1:0);sync()};
addEventListener('gamepadconnected',()=>renderDevices(true));addEventListener('gamepaddisconnected',()=>renderDevices(true));
grid.addEventListener('input',sync);sync()}
if(search)search.addEventListener('input',()=>{const t=search.value.trim().toLowerCase();let title=null,shown=0;const flush=()=>{if(title)title.classList.toggle('hidden',t!==''&&shown===0)};for(const el of grid.children){if(el.classList.contains('optionGroupTitle')){flush();title=el;shown=0}else{const ok=t===''||el.textContent.toLowerCase().includes(t)||(title&&title.textContent.toLowerCase().includes(t));el.classList.toggle('hidden',!ok);if(ok)shown++}}flush()})
})();
document.querySelector('#loading').remove();loop();