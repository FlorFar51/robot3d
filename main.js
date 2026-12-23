import * as THREE from "https://esm.sh/three@0.181.1";
import RAPIER from "https://esm.sh/@dimforge/rapier3d-compat@0.19.3";
import * as H from "./hockey.js?v=20261130-hockey-v8";
import * as RI from "./robotimport.js";
import * as RIUI from "./robotimport-ui.js?v=20261202-lib";
import * as RB from "./robots.js?v=20261202-lib";
import * as AIREC from "./ai/recorder-panel.js";
import * as AIMODEL from "./ai/model-panel.js";
import * as AIEVAL from "./ai/eval-panel.js";
import {createRecovery} from "./ai/recovery.js";
import * as AISCN from "./ai/scenarios.js";
import * as DART from "./ai/dart.js";
import * as COL from "./colors.js?v=20261215-col-v1";
let colorCfg;try{colorCfg=COL.load(localStorage)}catch(e){colorCfg=COL.makeConfig()}try{COL.applyTokens(document.documentElement,colorCfg)}catch(e){}/* couleurs d'équipe et couleur d'origine par robot (colors.js) */
let aiEvalSec=0;/* durée d'un match d'évaluation en s (0 = durée normale) : réglable depuis le panneau Évaluer */
/* DART (bruit d'enregistrement) : ?dart=0.2 dans l'URL ou localStorage rpl.dart ; 0 = désactivé */
const dartSigma=(()=>{try{const v=new URLSearchParams(location.search).get('dart')??localStorage.getItem('rpl.dart');return Math.max(0,Math.min(0.6,parseFloat(v)||0))}catch(e){return 0}})(),dart=DART.createDartNoise({sigma:dartSigma});
import * as AIF from "./ai/features.js";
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
fieldWidth:{label:'Largeur du terrain',unit:'m',min:19,max:41,step:1,value:30},fieldLength:{label:'Longueur du terrain',unit:'m',min:21,max:39,step:1,value:30},goalWidth:{label:'Largeur des buts',unit:'m',min:1,max:9,step:.25,value:5},teamSize:{label:'Format : robots par équipe (1 = 1v1, 2 = 2v2, 3 = 3v3)',unit:'',min:1,max:3,step:1,value:1},solo:{label:'Mode solo (1v0) : joueur 1 seul, sans adversaire (1 = oui)',unit:'',min:0,max:1,step:1,value:0},humanPlayers:{label:'Joueurs humains (clavier / manettes ; le reste = IA)',unit:'',min:0,max:4,step:1,value:1},aiLevel:{label:'Difficulté de l’IA (1 = débutant, 10 = expert)',unit:'',min:1,max:10,step:1,value:5},periodDuration:{label:'Durée du match (règlement : 5 min, sans périodes, temps effectif)',unit:'s',min:60,max:600,step:10,value:300},puckReset:{label:'Palet remis au centre après un but (1 = oui, 0 = non : il reste en place)',unit:'',min:0,max:1,step:1,value:1},puckAutoReturn:{label:'Remise automatique si le palet reste immobile 6 s',unit:'',min:0,max:1,step:1,value:1},winningScore:{label:'Score pour gagner (0 = aucun : le règlement ne fixe que la durée)',unit:'',min:0,max:9,step:1,value:0},goalResetDelay:{label:'Délai remise en jeu',unit:'s',min:0.4,max:2.4,step:.2,value:1.4},hockeyPuckDiameter:{label:'Diamètre du palet',unit:'m',min:0.2,max:1.6,step:.05,value:0.9},hockeyPuckMass:{label:'Masse du palet',unit:'kg',min:0,max:5,step:0.001,value:0.2},hockeyPuckBounce:{label:'Rebond du palet',unit:'',min:0.05,max:0.45,step:.05,value:0.25},hockeyPuckSlide:{label:'Friction/glissement du palet',unit:'',min:0.05,max:0.15,step:.05,value:0.1},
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
cameraHeight:{label:'Caméra latérale : hauteur',unit:'m',min:.3,max:6,step:.1,value:1.5},
cameraOffset:{label:'Caméra latérale : éloignement du ring',unit:'m',min:.2,max:6,step:.1,value:.2},
cameraRotation:{label:'Caméra latérale : angle (rotation horizontale)',unit:'°',min:-45,max:45,step:1,value:0},
goalCameraHeight:{label:'Caméra derrière le but : hauteur',unit:'m',min:.3,max:6,step:.1,value:1.5},
goalCameraOffset:{label:'Caméra derrière le but : éloignement',unit:'m',min:.2,max:6,step:.1,value:.2},
goalCameraRotation:{label:'Caméra derrière le but : angle (rotation horizontale)',unit:'°',min:-60,max:60,step:1,value:0},
followCameraHeight:{label:'Caméra de suivi : hauteur',unit:'m',min:.2,max:3,step:.05,value:.75},
followCameraDistance:{label:'Caméra de suivi : éloignement du robot',unit:'m',min:.3,max:4,step:.05,value:1.2},
followCameraAngle:{label:'Caméra de suivi : angle autour du robot (0 = côté crochets)',unit:'°',min:-180,max:180,step:5,value:0}});

let settings=Object.fromEntries(Object.entries(SETTINGS_DEF).map(([k,v])=>[k,v.value]));const launchParams=new URLSearchParams(location.search);for(const key of Object.keys(settings))if(launchParams.has(key))settings[key]=Number(launchParams.get(key));const DEFAULT_HOCKEY_PUCK_COLOR='#ffcf42';const validPuckColor=v=>/^#[0-9a-f]{6}$/i.test(String(v||''))?String(v).toLowerCase():DEFAULT_HOCKEY_PUCK_COLOR;try{settings.hockeyPuckColor=validPuckColor(launchParams.get('hockeyPuckColor')||localStorage.getItem('combatHockeyPuckColor'))}catch{settings.hockeyPuckColor=validPuckColor(launchParams.get('hockeyPuckColor'))}settings.teamSize=Math.max(1,Math.min(3,Math.round(settings.teamSize)||1));settings.humanPlayers=Math.max(0,Math.min(Math.min(4,2*settings.teamSize),Math.round(settings.humanPlayers)||0));if(settings.solo){settings.teamSize=1;settings.humanPlayers=1}const devices=(launchParams.get('devices')||'').split(',').filter(Boolean),robotChoices=(launchParams.get('robots')||'').split(',').filter(Boolean);
const normalizePlayerTeams=(values,count,teamSize,solo)=>{const used=[0,0],out=[];for(let i=0;i<count;i++){let team=solo?0:(Number(values[i])===1?1:0);if(used[team]>=teamSize)team=solo?0:1-team;if(used[team]>=teamSize){team=1-team}if(used[team]>=teamSize){out.push(0);continue}used[team]++;out.push(team)}return out};
let playerTeams=normalizePlayerTeams((launchParams.get('playerTeams')||'').split(',').map(v=>Number(v)),settings.humanPlayers,settings.teamSize,!!settings.solo);
Object.assign(settings,{"hookThickness":0.016,"aiForce":2,"aiSpin":0.25,"maxTurnRate":9,"hockeyPuckHeight":0.0127,"puckHeight":0.0127,"puckRestitution":0.4,"puckFriction":0.25,"gravity":-9.81,"restitution":0.02,"timestep":120,"baseHeight":0.04,"centerOfMassX":0,"wheelHeight":0.031,"wheelRadius":0.025,"suspensionRest":0.012,"wallHeight":0.18,"wallThickness":0.02,"goalDepth":0.18,"unit":0.1,"fieldGrow":0,"wheelWidth":0.02});
// Robot importé (STEP, STL, OBJ, GLB…) : remplace le châssis et le nez paramétriques ; ses dimensions, son centre de gravité et sa masse écrasent les réglages.
// Robot choisi par joueur (paramètre d'URL `robots`, dans l'ordre des robots). Le robot 0 reste la référence des réglages globaux (caméra, diagnostic).
const storedModel=await RIUI.loadStoredModel(),hasCustom=!!storedModel,_rbReady=await RB.init(),baseSettings={...settings},nRobots=launchParams.get('mode')==='hockey'?(settings.solo?1:2*settings.teamSize):1,choiceOf=i=>{const c=RB.normalize(robotChoices[i]);return c==='custom'&&!hasCustom?RB.DEFAULT:c},models={};
for(const c of new Set(Array.from({length:nRobots},(_,i)=>choiceOf(i))))models[c]=await RB.loadRobot(c).catch(e=>{console.warn('Robot « '+c+' » indisponible, modèle paramétrique utilisé',e);return null});
const modelOf=i=>models[choiceOf(i)]||null,settingsFor=m=>{const S={...baseSettings};if(m){RI.applyToSettings(m,S);S.mass=m.mass}S.compression=S.damping*.75;S.relaxation=S.damping;return S},robotModel=modelOf(0);
if(robotModel){RI.applyToSettings(robotModel,settings);settings.mass=robotModel.mass}
settings.compression=settings.damping*.75;settings.relaxation=settings.damping;
let grid=document.querySelector('#optionGrid');if(!grid){grid=document.createElement('div');grid.id='optionGrid';const card=document.querySelector('#options .optionsCard');if(card)card.prepend(grid);else{const options=document.querySelector('#options');if(options)options.appendChild(grid)}}
const OPTION_GROUPS=[
 ['Match – Hockey',['teamSize','solo','humanPlayers','aiLevel','periodDuration','winningScore','puckReset','puckAutoReturn','goalResetDelay']],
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
for(const [groupName,keys] of OPTION_GROUPS){const title=document.createElement('h3');title.className='optionGroupTitle';title.textContent=groupName;grid.appendChild(title);for(const key of keys){const def=SETTINGS_DEF[key];if(!def)continue;
if(key==='puckAutoReturn'){const row=document.createElement('div');row.className='option optionToggle';row.innerHTML=`<label for="opt-${key}"><span>${def.label}</span></label><input id="opt-${key}" type="checkbox" class="switch" role="switch">`;grid.appendChild(row);const input=row.querySelector('input');input.checked=!!settings[key];input.addEventListener('change',()=>{settings[key]=input.checked?1:0});continue}
const row=document.createElement('div');row.className='option';row.innerHTML=`<label><span>${def.label}</span><output id="out-${key}">${settings[key]} ${def.unit}</output></label><input id="opt-${key}" type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${settings[key]}">`;grid.appendChild(row);const input=row.querySelector('input'),output=row.querySelector('output');input.addEventListener('input',()=>{settings[key]=Number(input.value);updateMicroCheck();updateMotionNote();output.textContent=`${key==='hockeyPuckMass'?Number(input.value).toFixed(3):input.value} ${def.unit}`})}if(groupName==='Palet – Hockey'){const row=document.createElement('div');row.className='option puckColorOption';row.innerHTML='<label for="hockeyPuckColor"><span>Couleur du palet</span></label><input id="hockeyPuckColor" type="color" aria-label="Couleur du palet">';grid.appendChild(row);const picker=row.querySelector('input');picker.value=settings.hockeyPuckColor;picker.addEventListener('input',()=>{settings.hockeyPuckColor=validPuckColor(picker.value);try{localStorage.setItem('combatHockeyPuckColor',settings.hockeyPuckColor)}catch{}})}if(groupName==='Moteurs'&&launchParams.get('mode')==='hockey'){updateMotionNote();grid.appendChild(motionNote)}}updateMicroCheck();RIUI.mountImportUI(document.querySelector('.optionsCard'),document.querySelector('#optionSearch'),storedModel,(imported,gone)=>{if(imported)robotChoices[0]=imported;else robotChoices.forEach((c,i)=>{if(c==='custom'||c===gone)robotChoices[i]=RB.DEFAULT});const q=new URLSearchParams(launchQuery('menu'));q.delete('mode');location.search=q.toString()});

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

function resetOptions(){for(const [key,def] of Object.entries(SETTINGS_DEF)){settings[key]=def.value;const input=document.querySelector('#opt-'+key),output=document.querySelector('#out-'+key);if(input){if(input.type==='checkbox')input.checked=!!def.value;else input.value=def.value}if(output)output.textContent=def.value+' '+def.unit}}
document.querySelector('#optionsOpen').onclick=()=>document.querySelector('#options').classList.remove('hidden');document.querySelector('#optionsClose').onclick=()=>document.querySelector('#options').classList.add('hidden');document.querySelector('#defaults').onclick=resetOptions;


const scene=new THREE.Scene();scene.background=new THREE.Color(0x07101d);scene.fog=new THREE.Fog(0x07101d,30,68);const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.02,200);const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,phone?1.5:2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;document.body.appendChild(renderer.domElement);scene.add(new THREE.HemisphereLight(0xc7edff,0x142038,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.6);sun.position.set(10,18,8);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-2.5,right:2.5,top:2.5,bottom:-2.5,near:1,far:50});sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;scene.add(sun);
const world=new RAPIER.World({x:0,y:settings.gravity,z:0});world.integrationParameters.lengthUnit=settings.unit;world.timestep=1/settings.timestep;const objects=[],crates=[],keys={};
const DEFAULT_KEYS={forward:'z',back:'s',left:'q',right:'d',reset:'r',camera:'c',diag:'v'};let keyBindings={...DEFAULT_KEYS},waitingKey=null;
const DEFAULT_PAD={throttle:{axis:2,invert:-1},steering:{axis:0,invert:1},reset:0,camera:1,diag:2};
const cloneDefaultPad=()=>JSON.parse(JSON.stringify(DEFAULT_PAD));
const normalizePadProfile=(source={},legacy={})=>{const p=cloneDefaultPad();for(const k of ['throttle','steering'])if(source[k]&&typeof source[k]==='object')p[k]={...p[k],...source[k]};for(const k of ['reset','camera','diag'])if(Number.isInteger(source[k]))p[k]=source[k];p.invertThrottle=!!(source.invertThrottle??legacy.invertThrottle);p.invertSteering=!!(source.invertSteering??legacy.invertSteering);return p};
let padProfiles=Array.from({length:4},()=>cloneDefaultPad()),padSlot=0,padBindings=padProfiles[0],waitingPad=null,activePad=null,padAxisBaseline=null,lastPadButtonsByIndex={};
try{const saved=JSON.parse(localStorage.getItem('robotPushLabControls')||'null');if(saved){if(saved.keys)keyBindings={...keyBindings,...saved.keys};if(Array.isArray(saved.pads))padProfiles=Array.from({length:4},(_,i)=>normalizePadProfile(saved.pads[i]));else{const legacy={...(saved.pad||{}),invertThrottle:saved.invertThrottle,invertSteering:saved.invertSteering};padProfiles=Array.from({length:4},()=>normalizePadProfile(legacy,legacy))}}}catch{}padBindings=padProfiles[0];let started=false,aiMode=false,cameraView=0,hockeyMode=launchParams.get('mode')==='hockey',match=null,hockeyPuckReset=null,mForward=0,mTurn=0,aiTurn=0,aiNext=0;
const material=c=>new THREE.MeshStandardMaterial({color:c,roughness:.72,metalness:.12});
function staticBox(size,pos,color,rot={x:0,y:0,z:0,w:1}){const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material(color));mesh.position.set(...pos);mesh.quaternion.set(rot.x,rot.y,rot.z,rot.w);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pos).setRotation(rot));// Hockey : le collider des murs descend sous le sol. Arrêté à y=0, le bas du robot passait sous son arête et restait pincé contre le sol.
const under=hockeyMode?.1:0;world.createCollider(RAPIER.ColliderDesc.cuboid(size[0]/2,(size[1]+under)/2,size[2]/2).setTranslation(0,-under/2,0).setFriction(1.2),body);return {mesh,body}}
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
function createRobot(team,color,spawn,robotModel,settings){const colIdx=robots.length;const chassisSize=[settings.baseWidth,settings.baseHeight,settings.baseLength];
const robotMesh=new THREE.Group(),base=robotModel?new THREE.Group():new THREE.Mesh(new THREE.BoxGeometry(...chassisSize),material(COL.isOriginal(colorCfg,colIdx)?COL.defaultInt(team):color));base.castShadow=true;robotMesh.add(base);
// Nez arrondi (règlement §2.8.5/2.8.6) : le contour sert à l'affichage, les mêmes polygones servent aux collisions.
const nose=H.scoopShape({baseWidth:settings.baseWidth,noseLength:settings.hookLength,puckDiameter:settings.hockeyPuckDiameter,radius:settings.scoopRadius,depth:settings.scoopDepth}),noseParts=H.noseParts(nose),noseY0=-settings.baseHeight/2-.0015,noseY1=noseY0+settings.hookThickness,noseZ0=settings.baseLength/2;
if(!robotModel){const geo=new THREE.ExtrudeGeometry(new THREE.Shape(H.noseOutline(nose).map(([x,z])=>new THREE.Vector2(x,z))),{depth:settings.hookThickness,bevelEnabled:false});geo.rotateX(Math.PI/2);const noseMesh=new THREE.Mesh(geo,material(0xffb34d));noseMesh.position.set(0,noseY1,noseZ0);noseMesh.castShadow=noseMesh.receiveShadow=true;robotMesh.add(noseMesh)}
scene.add(robotMesh);
const robot=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(spawn.x,.06,spawn.z).setRotation(spawn.q).setCcdEnabled(true).setLinearDamping(settings.linearDamping).setAngularDamping(settings.angularDamping));if(!robotModel)world.createCollider(RAPIER.ColliderDesc.cuboid(settings.baseWidth/2,settings.baseHeight/2,settings.baseLength/2).setMass(0).setFriction(settings.friction).setRestitution(settings.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),robot);
if(!robotModel)for(const poly of noseParts){const pts=[];for(const [x,z] of poly)for(const y of [noseY0,noseY1])pts.push(x,y,noseZ0+z);const d=RAPIER.ColliderDesc.convexHull(new Float32Array(pts));if(d)world.createCollider(d.setMass(0).setFriction(.2).setRestitution(settings.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),robot)}
const importedWheels=[];
if(robotModel){const team0=new THREE.Color(color);for(const [pi,p] of robotModel.parts.entries()){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p.positions.slice(),3));g.setIndex(new THREE.BufferAttribute(p.indices,1));const wi=p.role==='wheel'?robotModel.wheels.findIndex(w=>w.parts.includes(pi)):-1,c=p.color?new THREE.Color(...p.color):new THREE.Color(.5,.5,.55),c0=c.clone();if(p.role!=='wheel'&&!COL.isOriginal(colorCfg,colIdx))c.lerp(team0,.45);
if(wi>=0){const w=robotModel.wheels[wi];g.translate(-w.center[0],-w.center[1],-w.center[2]);g.computeVertexNormals();const m=new THREE.Mesh(g,material(c.getHex()));m.userData.orig=c0.getHex();m.userData.wheel=true;m.castShadow=true;(importedWheels[wi]??=(()=>{const grp=new THREE.Group();grp.position.set(...w.center);robotMesh.add(grp);return grp})()).add(m)}else{g.computeVertexNormals();const m=new THREE.Mesh(g,material(c.getHex()));m.userData.orig=c0.getHex();m.userData.wheel=false;m.castShadow=m.receiveShadow=true;base.add(m)}}
for(const pts of robotModel.hulls){const d=RAPIER.ColliderDesc.convexHull(pts);if(d)world.createCollider(d.setMass(0).setFriction(settings.friction).setRestitution(settings.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),robot)}}
function applyRobotMassProperties(){const inertia={x:Math.max(1e-5,settings.mass*(settings.baseHeight**2+settings.baseLength**2)/12),y:Math.max(1e-5,settings.mass*(settings.baseWidth**2+settings.baseLength**2)/12),z:Math.max(1e-5,settings.mass*(settings.baseWidth**2+settings.baseHeight**2)/12)};robot.setAdditionalMassProperties(settings.mass,{x:settings.centerOfMassX,y:settings.centerOfMassY,z:settings.centerOfMassZ},inertia,{x:0,y:0,z:0,w:1},true)}applyRobotMassProperties();
const vehicle=world.createVehicleController(robot),wheelPos=robotModel&&robotModel.wheels.length?robotModel.wheels.map(w=>({x:w.center[0],y:w.center[1]+settings.suspensionRest*.85,z:w.center[2],drive:true,radius:w.radius})):[{x:-(settings.baseWidth/2),y:-(settings.baseHeight/2)+settings.wheelHeight,z:0,drive:true},{x:(settings.baseWidth/2),y:-(settings.baseHeight/2)+settings.wheelHeight,z:hockeyMode?0:-(settings.baseLength*.32),drive:true}];for(const p of wheelPos)vehicle.addWheel(p,{x:0,y:-1,z:0},{x:1,y:0,z:0},settings.suspensionRest,p.radius??settings.wheelRadius);for(let i=0;i<vehicle.numWheels();i++){vehicle.setWheelSuspensionStiffness(i,settings.stiffness);vehicle.setWheelSuspensionCompression(i,settings.compression);vehicle.setWheelSuspensionRelaxation(i,settings.relaxation);vehicle.setWheelFrictionSlip(i,wheelPos[i].drive?settings.grip:Math.min(.65,settings.grip));if(hockeyMode)vehicle.setWheelSideFrictionStiffness(i,HOCKEY_SIDE_GRIP)}
const wheelMeshes=importedWheels.length?importedWheels:wheelPos.map(p=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(settings.wheelRadius,settings.wheelRadius,settings.wheelWidth,18),material(0x17202a));m.rotation.z=Math.PI/2;m.position.set(p.x,p.y,p.z);robotMesh.add(m);return m});
const R={team,S:settings,model:robotModel,chassisSize,robotMesh,base,robot,vehicle,wheelPos,wheelMeshes,imported:!!(robotModel&&importedWheels.length),spawn,applyRobotMassProperties,index:robots.length,slot:0,cmd:{f:0,t:0}};robots.push(R);return R}
if(hockeyMode){const n=settings.teamSize;for(let k=0;k<n;k++)for(const team of [0,1]){if(settings.solo&&team===1)continue;const pose=H.startPose(team,k,n,HA),R=createRobot(team,COL.teamInt(colorCfg,team),{x:pose.x,z:pose.z,q:{x:0,y:Math.sin(pose.yaw/2),z:0,w:Math.cos(pose.yaw/2)}},modelOf(robots.length),settingsFor(modelOf(robots.length)));R.slot=k}}else createRobot(0,COL.teamInt(colorCfg,0),{x:0,z:1,q:{x:0,y:1,z:0,w:0}},robotModel,settingsFor(robotModel));
const {robotMesh,base,robot,vehicle,wheelPos,wheelMeshes}=robots[0];



if(!hockeyMode)for(let i=0;i<10;i++){const a=i/10*Math.PI*2,r=(5+(i%3)*2)*.1;crates.push(dynamicBox([.135,.135,.135],[Math.cos(a)*r,.1,Math.sin(a)*r-.2],i%2?0xf49b43:0xb675df,(3+i*.5)*.01))}
const pucks=[];if(!hockeyMode)for(let i=0;i<settings.puckCount;i++){const a=i/settings.puckCount*Math.PI*2,r=(4.5+(i%3)*1.7)*.1;pucks.push(dynamicPuck(settings.puckDiameter,settings.puckHeight,[Math.cos(a)*r,settings.puckHeight/2+.005,Math.sin(a)*r-.1],i%2?0xffcf42:0x54e5ff))}document.querySelector('#puckCount').textContent=pucks.length;let hockeyPuck=null;if(hockeyMode){hockeyPuck=dynamicPuck(settings.hockeyPuckDiameter,settings.hockeyPuckHeight,[0,settings.hockeyPuckHeight/2+.004,0],new THREE.Color(settings.hockeyPuckColor).getHex(),settings.hockeyPuckMass,settings.hockeyPuckSlide,settings.hockeyPuckBounce);for(const z of [-arenaL/2-settings.goalDepth/2,arenaL/2+settings.goalDepth/2]){const gf=new THREE.Mesh(new THREE.BoxGeometry(settings.goalWidth,floorT,settings.goalDepth+wallT/2),material(0x08090b));gf.position.set(0,-floorT/2,z+(z>0?-1:1)*wallT/4);gf.receiveShadow=true;scene.add(gf);const stopZ=(z>0?1:-1)*(arenaL/2+settings.goalDepth);staticBox([settings.goalWidth,wallH,wallT],[0,wallH/2,stopZ],0x08090b);for(const gx of [-1,1])staticBox([wallT,wallH,settings.goalDepth],[gx*(settings.goalWidth/2+wallT/2),wallH/2,z],0x08090b)}document.body.classList.add('hockey');document.querySelector('#puckCount').textContent='1'}
// Diagnostic helpers: wheel rays/contacts, center of mass, driving force arrows.
let diagnostics=true;const diagnosticGroup=new THREE.Group();scene.add(diagnosticGroup);const comMarker=new THREE.Mesh(new THREE.SphereGeometry(.012,14,10),new THREE.MeshBasicMaterial({color:0xff3d6e}));diagnosticGroup.add(comMarker);const rayLines=[],contactMarkers=[];for(let i=0;i<robots[0].wheelPos.length;i++){const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,-1,0)]),line=new THREE.Line(g,new THREE.LineBasicMaterial({color:0xff3344}));rayLines.push(line);diagnosticGroup.add(line);const m=new THREE.Mesh(new THREE.SphereGeometry(.008,10,8),new THREE.MeshBasicMaterial({color:0x44ff77}));contactMarkers.push(m);diagnosticGroup.add(m)}const forceArrow=new THREE.ArrowHelper(new THREE.Vector3(0,0,-1),new THREE.Vector3(),.2,0x44aaff);diagnosticGroup.add(forceArrow);
function resetRobot(R){R.jamT=0;R.prevSpd=0;R.robot.setTranslation({x:R.spawn.x,y:.06,z:R.spawn.z},true);R.robot.setRotation(R.spawn.q,true);R.robot.setLinvel({x:0,y:0,z:0},true);R.robot.setAngvel({x:0,y:0,z:0},true)}function reset(){resetRobot(robots[0])}function tuneRobot(R){const {robot,vehicle,wheelPos,wheelMeshes,base,applyRobotMassProperties}=R,settings=R.S,robotModel=R.model,chassisSize=R.chassisSize;const wheelX=settings.baseWidth/2;if(!R.imported)for(let i=0;i<2;i++){wheelPos[i].x=i===0?-wheelX:wheelX;wheelPos[i].y=-(settings.baseHeight/2)+settings.wheelHeight;wheelPos[i].z=0;vehicle.setWheelChassisConnectionPointCs(i,wheelPos[i]);wheelMeshes[i].position.set(wheelPos[i].x,wheelPos[i].y,wheelPos[i].z)}applyRobotMassProperties();if(!robotModel)base.scale.set(settings.baseWidth/chassisSize[0],settings.baseHeight/chassisSize[1],settings.baseLength/chassisSize[2]);world.gravity={x:0,y:settings.gravity,z:0};world.timestep=1/settings.timestep;robot.setLinearDamping(settings.linearDamping);robot.setAngularDamping(settings.angularDamping);for(let i=0;i<vehicle.numWheels();i++){vehicle.setWheelSuspensionStiffness(i,settings.stiffness);vehicle.setWheelSuspensionCompression(i,settings.compression);vehicle.setWheelSuspensionRelaxation(i,settings.relaxation);vehicle.setWheelFrictionSlip(i,wheelPos[i].drive?settings.grip:Math.min(.65,settings.grip));if(hockeyMode)vehicle.setWheelSideFrictionStiffness(i,HOCKEY_SIDE_GRIP)}}function padsList(){return [...(navigator.getGamepads?.()||[])];}
function padAt(index){const p=navigator.getGamepads?.()[index];return p&&p.connected?p:null}
function padAxes(p){const a=p?.axes||[],i=Number.isInteger(p?.index)&&p.index>=0&&p.index<4?p.index:0,profile=padProfiles[i];let f=(a[profile.throttle.axis]||0)*profile.throttle.invert*(profile.invertThrottle?-1:1),t=(a[profile.steering.axis]||0)*profile.steering.invert*(profile.invertSteering?-1:1);if(Math.abs(f)<.12)f=0;if(Math.abs(t)<.12)t=0;return {f,t}}
const humanRobotByPlayer=H.assignPlayersToTeams(playerTeams,settings.teamSize,{solo:!!settings.solo}).slice(0,settings.humanPlayers);
const humanPlayerByRobot=new Map(humanRobotByPlayer.map((robotIndex,playerIndex)=>[robotIndex,playerIndex]));
function isAI(R,pads){const h=humanPlayerByRobot.get(R.index);return h===undefined||(devOf(h)==='auto'&&h>=2&&!pads[h])}
const devOf=h=>devices[h]||'auto',taken=d=>{for(let i=0;i<settings.humanPlayers;i++)if(devOf(i)===d)return true;return false};
const kbdCmd=a=>a?{f:(keys[keyBindings.forward]?1:0)-(keys[keyBindings.back]?1:0),t:(keys[keyBindings.left]?1:0)-(keys[keyBindings.right]?1:0)}:{f:(keys.arrowup?1:0)-(keys.arrowdown?1:0),t:(keys.arrowleft?1:0)-(keys.arrowright?1:0)};
function humanInputs(h,pads){const d=devOf(h);if(d==='kbdA')return kbdCmd(true);if(d==='kbdB')return kbdCmd(false);if(d.startsWith('pad')){const p=pads[Number(d.slice(3))];return p?padAxes(p):{f:0,t:0}}
 if(h===0){const pd=readPadInputs(0),k=kbdCmd(true),usePad=!taken('pad0'),useK=!taken('kbdA');return {f:phone?mForward:(usePad&&Math.abs(pd.f)>.04?pd.f:(useK?k.f:0)),t:phone?-mTurn:(usePad&&Math.abs(pd.t)>.04?pd.t:(useK?k.t:0))}}
 let f=0,t=0;const p=pads[h];if(p&&!taken('pad'+h)){const a=padAxes(p);f=a.f;t=a.t}if(h===1&&!taken('kbdB')){const k=kbdCmd(false);if(Math.abs(f)<.04)f=k.f;if(Math.abs(t)<.04)t=k.t}return {f,t}}
function hockeyCmd(R,pads){if(!match||(H.isLocked(match)&&!(match.phase==='countdown'&&!aiEvalRun&&aiRec&&aiRec.recording)))return {f:0,t:0};if(isAI(R,pads))return R.cmd;return humanInputs(humanPlayerByRobot.get(R.index),pads)}
function holdPuck(){const b=hockeyPuck.body;b.setGravityScale(0,true);b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true);b.setRotation({x:0,y:0,z:0,w:1},true);b.setTranslation({x:0,y:H.RULES.holdHeight*settings.unit,z:0},true)}
function beginMatch(){match=H.createMatch({periodDuration:settings.periodDuration,winningScore:settings.winningScore,goalDelay:settings.goalResetDelay,resetPuck:!!settings.puckReset,autoReturnPuck:!!settings.puckAutoReturn,arenaW,arenaL,goalWidth:settings.goalWidth,goalDepth:settings.goalDepth,wallH,unit:settings.unit,puckRadius:settings.hockeyPuckDiameter/2});holdPuck()}
function onMatchEvent(e){const b=hockeyPuck.body;if(e.type==='puckReturn'){const t=b.translation();hockeyPuckReset={from:{x:t.x,y:t.y,z:t.z}};b.setGravityScale(0,true);b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true)}else if(e.type==='faceoff'){hockeyPuckReset=null;for(const R of robots)resetRobot(R);holdPuck()}else if(e.type==='release'){if(hockeyPuckReset){hockeyPuckReset=null;b.setTranslation({x:0,y:H.RULES.holdHeight*settings.unit,z:0},true)}b.setGravityScale(1,true);b.wakeUp();b.setLinvel({x:0,y:0,z:0},true)}}
function thinkAI(dt){const pads=padsList(),pt=hockeyPuck.body.translation(),puck={x:pt.x,z:pt.z},n=settings.teamSize;for(const team of [0,1]){let best=null,bd=1e9;const ai=robots.filter(R=>R.team===team&&isAI(R,pads));for(const R of ai){const t=R.robot.translation(),d=Math.hypot(t.x-puck.x,t.z-puck.z);if(d<bd){bd=d;best=R}}for(const R of ai){if(aiModel&&aiModel.recovery){const sv=R.robot.linvel(),p=R.robot.translation(),h=H.hookDir(R.robot.rotation()),c=aiRecov.step(R.index,dt,{x:p.x,z:p.z,fx:h.fx,fz:h.fz,speed:Math.hypot(sv.x,sv.z),w:R.robot.angvel().y,cmd:R.cmd,unit:settings.unit});R.backT=c?1:0;if(c){R.cmd=c;continue}}else{if(R.backT>0){R.backT-=dt;R.cmd={f:.5,t:R.backDir};continue}const sv=R.robot.linvel();const wantsMove=Math.abs(R.cmd.f)>.2||(Math.abs(R.cmd.t)>.5&&Math.abs(R.robot.angvel().y)<.3);R.stuckT=wantsMove&&Math.hypot(sv.x,sv.z)<.5*settings.unit?(R.stuckT||0)+dt:0;if(R.stuckT>.8){R.stuckT=0;R.backT=.6;R.backDir=Math.random()<.5?-1:1;continue}}const md=!!(aiModel&&aiModel.drives(R));R.modelDriven=md;if(md){R.cmd=aiModel.cmd(R,dt,()=>aiInputs(R,pads));continue}R.aiT=(R.aiT||0)-dt;if(R.aiT>0)continue;const prof=H.aiProfile(R.level??settings.aiLevel);R.aiT=prof.delay;const t=R.robot.translation(),{fx,fz}=H.hookDir(R.robot.rotation());R.cmd=H.aiCommand({self:{x:t.x,z:t.z,fx,fz},team,slot:R.slot,n,role:R===best?'chase':'guard',puck,arena:HA,profile:prof,aimNoise:(Math.random()*2-1)*prof.noise})}}}
function hockeyTick(dt){if(!match)return;const b=hockeyPuck.body,t=b.translation(),v=b.linvel();for(const e of H.stepMatch(match,dt,{x:t.x,y:t.y,z:t.z,speed:Math.hypot(v.x,v.z)}))onMatchEvent(e);if((match.phase==='goal'||match.phase==='reset')&&hockeyPuckReset){const k=Math.min(1,1-match.t/match.cfg.goalDelay),e=k*k*(3-2*k),f=hockeyPuckReset.from;b.setTranslation({x:f.x*(1-e),y:f.y+(H.RULES.holdHeight*settings.unit-f.y)*e,z:f.z*(1-e)},true)}if(!H.isLocked(match)){for(const R of robots){R.flipT=H.upY(R.robot.rotation())<.35?(R.flipT||0)+dt:0;if(R.flipT>H.RULES.flipTime){resetRobot(R);R.flipT=0}}thinkAI(dt)}}
function updateHockeyHud(){const m=match,c=Math.ceil(m.clock),bd=document.getElementById('hockeyBoard'),set=(id,v,pop)=>{const e=document.getElementById(id),t=String(v);if(e.textContent!==t){const had=e.textContent!=='';e.textContent=t;if(pop&&had){e.classList.remove('pop');void e.offsetWidth;e.classList.add('pop')}}};let msg='';if(m.phase==='ended')msg=m.winner<0?'Match nul':'Victoire équipe '+(m.winner===0?'bleue':'rouge');else if(m.phase==='intermission')msg='Égalité : mort subite';else if(m.phase==='goal'||(m.flash>0&&m.phase==='play'))msg='But · équipe '+(m.lastScorer===0?'bleue':'rouge');else if(m.phase==='reset')msg='Remise en jeu';set('hbS0',m.score[0],true);set('hbS1',m.score[1],true);set('hbClock',(m.overtime?'+':'')+Math.floor(c/60)+':'+String(c%60).padStart(2,'0'));set('hbPeriod',m.overtime?'Mort subite':'');set('hbCountN',m.phase==='countdown'?Math.max(1,Math.ceil(m.t)):'');if(msg)set('hbBanner',msg);bd.dataset.phase=m.phase;bd.dataset.banner=msg?'1':'0';bd.dataset.team=m.lastScorer<0?0:m.lastScorer}function start(ai){for(const R of robots){resetRobot(R);tuneRobot(R)}if(hockeyMode)beginMatch();aiMode=ai;started=true;document.body.classList.add('started');document.body.classList.toggle('ai',ai);document.querySelector('#menu').classList.add('hidden');cameraView=0;document.querySelector('#camstate').textContent=hockeyMode?'Latérale':'Iso'}const launchQuery=m=>{const q=new URLSearchParams();for(const k of Object.keys(SETTINGS_DEF))q.set(k,settings[k]);q.set('hockeyPuckColor',validPuckColor(settings.hockeyPuckColor));q.set('devices',Array.from({length:6},(_,i)=>devices[i]||'auto').join(','));q.set('robots',Array.from({length:4},(_,i)=>RB.normalize(robotChoices[i])).join(','));q.set('playerTeams',Array.from({length:4},(_,i)=>playerTeams[i]??(i%2)).join(','));q.set('mode',m);return q.toString()};function launchWithSettings(ai){location.search=launchQuery(ai?'ai':'human')}document.querySelector('#human').onclick=()=>launchWithSettings(false);document.querySelector('#ai').onclick=()=>launchWithSettings(true);document.querySelector('#hockey').onclick=()=>{location.search=launchQuery('hockey')};if(launchParams.get('mode'))queueMicrotask(()=>start(launchParams.get('mode')==='ai'));document.querySelector('#reset').onclick=reset;document.querySelector('#restart').onclick=()=>location.reload();document.querySelector('#cam').onclick=()=>{cameraView=(cameraView+1)%(hockeyMode?4:2);document.querySelector('#camstate').textContent=hockeyMode?['Latérale','Derrière le but','Suivi','Tous les robots'][cameraView]:['Iso','Suivi'][cameraView]};document.querySelector('#diag').onclick=()=>{diagnostics=!diagnostics;diagnosticGroup.visible=diagnostics;document.querySelector('#diagstate').textContent=diagnostics?'Oui':'Non'};
function saveControls(){try{localStorage.setItem('robotPushLabControls',JSON.stringify({keys:keyBindings,pads:padProfiles}))}catch{}}
function keyName(k){if(k===' ')return 'ESPACE';if(k.startsWith('Arrow'))return k.replace('Arrow','').toUpperCase();return k.length===1?k.toUpperCase():k}
function renderControls(){document.querySelectorAll('[data-keybind]').forEach(b=>b.textContent=keyName(keyBindings[b.dataset.keybind]));const legend=document.querySelector('#keyboardLegend');if(legend)legend.textContent=keyName(keyBindings.forward)+' avancer · '+keyName(keyBindings.back)+' reculer · '+keyName(keyBindings.left)+' gauche · '+keyName(keyBindings.right)+' droite';document.querySelectorAll('[data-axis]').forEach(b=>b.textContent='Axe '+(padBindings[b.dataset.axis].axis+1));document.querySelectorAll('[data-padbutton]').forEach(b=>b.textContent='Bouton '+(padBindings[b.dataset.padbutton]+1));document.querySelector('#invertThrottle').checked=!!padBindings.invertThrottle;document.querySelector('#invertSteering').checked=!!padBindings.invertSteering;document.querySelectorAll('#padTabs button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.pad)===padSlot)))}
function scanPad(){activePad=padAt(padSlot);const box=document.querySelector('#padStatus');if(!box)return;if(activePad){box.classList.add('connected');box.querySelector('b').textContent='Manette '+(padSlot+1)+' connectée';box.querySelector('small').textContent=activePad.id+' · '+activePad.axes.length+' axes · '+activePad.buttons.length+' boutons'}else{box.classList.remove('connected');box.querySelector('b').textContent='Manette '+(padSlot+1)+' non détectée';box.querySelector('small').textContent='Branche la manette correspondant à cet emplacement.'}}
function openCommandPanel(){document.querySelector('#commandsPanel').classList.remove('hidden');scanPad();renderControls()}
document.querySelector('#gameCommands').onclick=openCommandPanel;
document.querySelector('#gameSettings').onclick=()=>document.querySelector('#options').classList.remove('hidden');
document.querySelector('#backToMenu').onclick=()=>{const q=new URLSearchParams(launchQuery('menu'));q.delete('mode');location.search=q.toString()};
document.querySelector('#commandsOpen').onclick=()=>{document.querySelector('#commandsPanel').classList.remove('hidden');scanPad();renderControls()};
function selectPad(i){padSlot=Math.max(0,Math.min(3,Number(i)||0));padBindings=padProfiles[padSlot];if(waitingPad)waitingPad.classList.remove('waiting');waitingPad=null;padAxisBaseline=null;scanPad();renderControls()}
document.querySelectorAll('#padTabs button').forEach(b=>b.onclick=()=>selectPad(Number(b.dataset.pad)));
document.querySelector('#commandsClose').onclick=()=>{selectPad(0);document.querySelector('#commandsPanel').classList.add('hidden')};
document.querySelectorAll('[data-keybind]').forEach(b=>b.onclick=()=>{if(waitingKey)waitingKey.classList.remove('waiting');waitingKey=b;b.classList.add('waiting');b.textContent='Appuie…';document.querySelector('#assignHint').textContent='Appuie sur la nouvelle touche du clavier.'});
document.querySelectorAll('[data-axis],[data-padbutton]').forEach(b=>b.onclick=()=>{if(waitingPad)waitingPad.classList.remove('waiting');waitingPad=b;const current=padAt(padSlot);padAxisBaseline=current?[...current.axes]:null;b.classList.add('waiting');b.textContent='En attente…';document.querySelector('#assignHint').textContent=b.dataset.axis?'Déplace l’axe dans le sens souhaité, sans toucher les autres sticks.':'Appuie sur le bouton de manette à affecter.'});
document.querySelector('#invertThrottle').onchange=e=>{padBindings.invertThrottle=e.target.checked;saveControls()};
document.querySelector('#invertSteering').onchange=e=>{padBindings.invertSteering=e.target.checked;saveControls()};
document.querySelector('#resetCommands').onclick=()=>{keyBindings={...DEFAULT_KEYS};padProfiles=Array.from({length:4},()=>cloneDefaultPad());padBindings=padProfiles[padSlot];waitingKey=null;if(waitingPad)waitingPad.classList.remove('waiting');waitingPad=null;padAxisBaseline=null;renderControls();saveControls();document.querySelector('#assignHint').textContent='Commandes par défaut restaurées.'};
addEventListener('gamepadconnected',scanPad);addEventListener('gamepaddisconnected',scanPad);renderControls();
addEventListener('keydown',e=>{if(waitingKey){keyBindings[waitingKey.dataset.keybind]=e.key.toLowerCase();waitingKey.classList.remove('waiting');waitingKey=null;renderControls();saveControls();e.preventDefault();return}const k=e.key.toLowerCase();keys[k]=1;if(k===keyBindings.reset)reset();if(k===keyBindings.camera)document.querySelector('#cam').click();if(k===keyBindings.diag)document.querySelector('#diag').click()});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=0);
const joy=document.querySelector('#joystick'),stick=document.querySelector('#stick');function moveJoy(e){const r=joy.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.31,len=Math.hypot(dx,dy)||1,k=Math.min(1,max/len),x=dx*k,y=dy*k;stick.style.transform=`translate(${x}px,${y}px)`;mTurn=x/max;mForward=-y/max}function stopJoy(){mTurn=mForward=0;stick.style.transform='translate(0,0)'}joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);moveJoy(e)};joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))moveJoy(e)};joy.onpointerup=joy.onpointercancel=stopJoy;
function readPadInputs(padIndex=padSlot){
 const p=padAt(padIndex),fm=document.querySelector('#throttleMeter'),tm=document.querySelector('#steeringMeter'),fv=document.querySelector('#throttleValue'),tv=document.querySelector('#steeringValue');
 if(!p){if(padIndex===padSlot){activePad=null;if(fm)fm.value=0;if(tm)tm.value=0;if(fv)fv.textContent='0 %';if(tv)tv.textContent='0 %'}return {f:0,t:0}}
 activePad=p;const axes=p.axes||[];
 if(waitingPad&&padIndex===padSlot){
  if(waitingPad.dataset.axis){let chosen=-1,peak=.35,delta=0;for(let i=0;i<axes.length;i++){const d=(axes[i]||0)-(padAxisBaseline?.[i]??0);if(Math.abs(d)>peak){peak=Math.abs(d);chosen=i;delta=d}}if(chosen>=0){const name=waitingPad.dataset.axis;padBindings[name]={axis:chosen,invert:Math.sign(delta)||1};waitingPad.classList.remove('waiting');waitingPad=null;padAxisBaseline=null;renderControls();saveControls();document.querySelector('#assignHint').textContent='Axe '+(chosen+1)+' affecté et sauvegardé.'}}
  else{const buttons=p.buttons||[],chosen=buttons.findIndex(x=>x&&x.pressed);if(chosen>=0){padBindings[waitingPad.dataset.padbutton]=chosen;waitingPad.classList.remove('waiting');waitingPad=null;padAxisBaseline=null;renderControls();saveControls();document.querySelector('#assignHint').textContent='Bouton '+(chosen+1)+' affecté et sauvegardé.'}}
 }
 const profile=padProfiles[padIndex],f0=(axes[profile.throttle.axis]||0)*profile.throttle.invert*(profile.invertThrottle?-1:1),t0=(axes[profile.steering.axis]||0)*profile.steering.invert*(profile.invertSteering?-1:1),f=Math.abs(f0)<.12?0:f0,t=Math.abs(t0)<.12?0:t0;
 if(padIndex===padSlot){if(fm)fm.value=f;if(tm)tm.value=t;if(fv)fv.textContent=(f>0?'+':'')+Math.round(f*100)+' %';if(tv)tv.textContent=(t>0?'+':'')+Math.round(t*100)+' %'}
 return {f,t}
}
function pollPadActions(){for(let i=0;i<4;i++){const p=padAt(i);if(!p){lastPadButtonsByIndex[i]=[];continue}const profile=padProfiles[i],buttons=p.buttons||[],previous=lastPadButtonsByIndex[i]||[];for(const name of ['reset','camera','diag']){const index=profile[name],pressed=!!buttons[index]?.pressed;if(pressed&&!previous[index]){if(name==='reset')reset();else document.querySelector(name==='camera'?'#cam':'#diag').click()}}lastPadButtonsByIndex[i]=buttons.map(b=>!!b?.pressed)}}
function inputs(){if(aiMode){const now=performance.now();if(now>aiNext){aiNext=now+700+Math.random()*1400;aiTurn=Math.random()*2-1}return {f:.30,t:aiTurn}}const pad=readPadInputs(0);const kf=(keys[keyBindings.forward]?1:0)-(keys[keyBindings.back]?1:0),kt=(keys[keyBindings.left]?1:0)-(keys[keyBindings.right]?1:0);return {f:phone?mForward:(Math.abs(pad.f)>.04?pad.f:kf),t:phone?-mTurn:(Math.abs(pad.t)>.04?pad.t:kt)}}
// Hockey : le frein de roue (setWheelBrake) n'a aucun effet mesurable et fait pivoter le robot ; on freine donc avec le moteur, comme pour accélérer.
const HOCKEY_BRAKE_GAIN=8;
// Hockey : robot plaqué contre un mur alors qu'on demande une rotation (throttle maintenu ou à peine relâché) : la poussée l'empêche de tourner (0° en 1,5 s mesuré).
// Si sa vitesse est quasi nulle et sa rotation < 35 % de la consigne depuis HOCKEY_UNSTICK_DELAY s, il recule HOCKEY_UNSTICK_TIME s (40 % de l'accélération)
// dans le sens opposé à sa poussée, en tournant ; le temps minimum évite que la poussée reprenne dès qu'il bouge.
const HOCKEY_UNSTICK_DELAY=.25,HOCKEY_UNSTICK_TIME=.3;
// Coincement : chance = probabilité par choc violent (0 = jamais), impact = vitesse perdue d'un coup (m/s), time = secondes de gaz pour se dégager.
const JAM={chance:.02,impact:.8,time:1.2};
let lastDrive=0,lastTurn=0;function driveRobot(R,f,t){const {robot,vehicle}=R,settings=R.S;if(Math.abs(f)>.04||Math.abs(t)>.02)robot.wakeUp();const q=robot.rotation(),forward=new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w)),velocity=robot.linvel(),forwardSpeed=velocity.x*forward.x+velocity.y*forward.y+velocity.z*forward.z,targetSpeed=f*settings.maxSpeed;let drive=0,brake=0;const hasThrottle=Math.abs(f)>.04,reversing=hasThrottle&&forwardSpeed*f<-.08;if(reversing&&!hockeyMode){brake=3}else if(hasThrottle){const desiredAccel=THREE.MathUtils.clamp((targetSpeed-forwardSpeed)*2,-settings.acceleration,settings.acceleration),totalForce=aiMode?THREE.MathUtils.clamp(desiredAccel*settings.mass,-settings.aiForce,settings.aiForce):desiredAccel*settings.mass;drive=totalForce/vehicle.numWheels()}else if(hockeyMode){const brakeForce=THREE.MathUtils.clamp(-forwardSpeed*HOCKEY_BRAKE_GAIN,-settings.acceleration,settings.acceleration)*settings.mass;drive=(aiMode?THREE.MathUtils.clamp(brakeForce,-settings.aiForce,settings.aiForce):brakeForce)/vehicle.numWheels()}else{brake=3}
if(hockeyMode){const spd=Math.hypot(velocity.x,velocity.z);if(Math.abs(f)>.3){R.pushDir=Math.sign(f);R.pushT=.8}else R.pushT=Math.max(0,(R.pushT||0)-world.timestep);
R.blockT=Math.abs(t)>.25&&spd<.15&&Math.abs(robot.angvel().y)<.35*Math.abs(t)*settings.maxTurnRate?(R.blockT||0)+world.timestep:0;
if(R.blockT>HOCKEY_UNSTICK_DELAY){const dir=Math.abs(f)>.3?Math.sign(f):R.pushT>0?R.pushDir:0;if(dir){R.unstickDir=dir;R.unstickT=HOCKEY_UNSTICK_TIME}}
if((R.unstickT||0)>0){R.unstickT-=world.timestep;const back=-R.unstickDir*settings.acceleration*.4*settings.mass;drive=(aiMode?THREE.MathUtils.clamp(back,-settings.aiForce,settings.aiForce):back)/vehicle.numWheels()}}
if(hockeyMode){const p=robot.translation(),spd=Math.hypot(velocity.x,velocity.z);/* coincement réaliste et rare : choc violent contre un mur ou un but */if((R.prevSpd||0)-spd>JAM.impact&&(Math.abs(p.x)>arenaW/2-.15||Math.abs(p.z)>arenaL/2-.15)&&!(R.jamT>0)&&Math.random()<JAM.chance)R.jamT=JAM.time;R.prevSpd=spd;if(R.jamT>0){drive=0;if(hasThrottle)R.jamT-=world.timestep}}
const spinMax=aiMode?settings.aiSpin:settings.playerSpin,yawTarget=-t*settings.maxTurnRate*(hockeyMode?Math.max(.15,1-Math.abs(forwardSpeed)/(settings.maxSpeed*HOCKEY_TURN_SPEED_LIMIT)):1),spin=THREE.MathUtils.clamp((yawTarget-robot.angvel().y)*spinMax/(.25*settings.maxTurnRate),-spinMax,spinMax);for(let i=0;i<vehicle.numWheels();i++){const left=R.wheelPos[i].x<0;vehicle.setWheelEngineForce(i,drive+(left?-spin:spin));vehicle.setWheelBrake(i,brake);vehicle.setWheelSteering(i,0)}if(Math.abs(t)>.02){const yawAssist=spin*settings.baseWidth*world.timestep*(hockeyMode?.045:.035);robot.applyTorqueImpulse({x:0,y:yawAssist,z:0},true)}vehicle.updateVehicle(world.timestep,RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,hockeyMode?c=>c.handle===world.hockeyFloorHandle:undefined)}// Laboratoire IA (?airec=1) : recorder, pilotes (humain / IA de base / modèle), DAgger, exercices, évaluation. Désactivé par défaut ; hockey 1v1 uniquement.
let aiRec,aiModel=null,aiEvalRun=false,aiRandom=null;const aiRecov=createRecovery(),aiPuck=()=>{const t=hockeyPuck.body.translation(),v=hockeyPuck.body.linvel();return{x:t.x,z:t.z,vx:v.x,vz:v.z}};
function aiBlock(R,pads){const p=R.robot.translation(),l=R.robot.linvel(),{fx,fz}=H.hookDir(R.robot.rotation());return{x:p.x,z:p.z,fx,fz,vx:l.x,vz:l.z,w:R.robot.angvel().y,f:R.lastCmd?.f||0,t:R.lastCmd?.t||0,ctl:isAI(R,pads)?(R.modelDriven?2:1):(R.daggerModel?2:(R.daggerQuiet?3:0))}}
function aiInputs(R,pads){const op=robots.find(O=>O.team!==R.team);return op?{self:aiBlock(R,pads),opp:aiBlock(op,pads),puck:aiPuck(),team:R.team,arena:HA}:null}
function aiFrame(){const pads=padsList(),me=robots.find(R=>!isAI(R,pads));if(!me)return null;if(settings.teamSize===2){const ally=robots.find(R=>R!==me&&R.team===me.team),opps=robots.filter(R=>R.team!==me.team).sort((a,b)=>a.slot-b.slot);if(!ally||opps.length<2)return null;return{team:me.team,puck:aiPuck(),blocks:[me,ally,...opps.slice(0,2)].map(R=>aiBlock(R,pads)),extra:[match.score[me.team],match.score[1-me.team],match.overtime?0:match.clock]}}const op=robots.find(R=>R!==me);if(!op&&settings.solo){const sp=H.startPose(1-me.team,0,1,HA);/* solo : adversaire fictif immobile à son départ (les exercices n'ont pas d'adversaire) */return{team:me.team,puck:aiPuck(),blocks:[aiBlock(me,pads),{x:sp.x,z:sp.z,fx:0,fz:me.team===0?-1:1,vx:0,vz:0,w:0,f:0,t:0,ctl:1}]}}if(!op)return null;return{team:me.team,puck:aiPuck(),blocks:[aiBlock(me,pads),aiBlock(op,pads)]}}
const aiMeta=()=>({teamSize:settings.teamSize,dart:dartSigma||undefined,solo:!!settings.solo||undefined,dagger:aiModel&&aiModel.seatModel?{model:aiModel.seatModel.id}:undefined,opponent:{kind:aiModel&&aiModel.oppModel?'model':'base',id:aiModel&&aiModel.oppModel?aiModel.oppModel.id:undefined,level:settings.aiLevel},recovery:!!(aiModel&&aiModel.recovery)});
function aiPlace(kind){if(!hockeyMode||!hockeyPuck||!match)return'Exercice indisponible ici.';if(match.phase!=='play')return`Attends la phase de jeu (en cours : ${match.phase}), puis relance l’exercice.`;try{if(aiRec&&aiRec.recording)aiRec.pause(false);/* coupe le segment : le placement téléporte robot et palet */const pads=padsList(),me=robots.find(R=>!isAI(R,pads))||robots[0],cs=me.chassisSize,rr=Math.hypot(cs[0]/2,cs[2]/2+(me.S?.hookLength??settings.hookLength??0)),pr=settings.hockeyPuckDiameter/2,others=robots.filter(R=>R!==me).map(R=>R.robot.translation());let sc;for(let i=0;i<30;i++){sc=AISCN.makeScenario(kind,{width:HA.width,length:HA.length,team:me.team,robotR:rr,puckR:pr,goalWidth:settings.goalWidth});if(others.every(o=>Math.hypot(o.x-sc.robot.x,o.z-sc.robot.z)>=2*rr&&Math.hypot(o.x-sc.puck.x,o.z-sc.puck.z)>=rr+pr))break}/* essaie 30 tirages : ni robot ni palet sur un autre robot */const b=me.robot,t=b.translation(),th=AISCN.yawToward(H.hookDir(b.rotation()),sc.robot),Z={x:0,y:0,z:0};b.setTranslation({x:sc.robot.x,y:t.y,z:sc.robot.z},true);b.setRotation(AISCN.yawQuat(b.rotation(),th),true);b.setLinvel(Z,true);b.setAngvel(Z,true);const pb=hockeyPuck.body,pt=pb.translation();pb.setTranslation({x:sc.puck.x,y:pt.y,z:sc.puck.z},true);pb.setLinvel(Z,true);pb.setAngvel(Z,true);pb.wakeUp();match.stall=-1e9;/* règle « palet immobile 6 s -> remise au centre » suspendue jusqu'à ce que le palet bouge */me.cmd={f:0,t:0};me.backT=0;me.stuckT=0;me.flipT=0;aiRecov.reset();aiModel&&aiModel.reset();return`Exercice « ${AISCN.SCENARIOS[kind]} » placé : robot (${sc.robot.x.toFixed(1)} ; ${sc.robot.z.toFixed(1)}), palet (${sc.puck.x.toFixed(1)} ; ${sc.puck.z.toFixed(1)}).`}catch(err){console.error(err);return'Exercice impossible : '+err.message}}
const aiEvalEnv={get dt(){return world.timestep},
check(){const pads=padsList();return !hockeyMode||settings.teamSize!==1||settings.solo?'Évaluation : hockey 1v1 uniquement.':robots.some(R=>!isAI(R,pads))?'Lance la partie avec 0 joueur humain (réglage « Joueurs humains »).':null},
begin(){aiEvalRun=true},end(){aiEvalRun=false;acc=0;if(aiRandom){Math.random=aiRandom;aiRandom=null}},
seed(n){aiRandom??=Math.random;let a=n>>>0;Math.random=()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}},
setDuration(s){aiEvalSec=s>0?s:0},reset(focus,level){aiModel.setEvalTeam(focus);aiRecov.reset();for(const R of robots){R.level=aiModel.kind(R.team)==='base'?level:undefined;R.cmd={f:0,t:0};R.lastCmd={f:0,t:0};R.backT=0;R.stuckT=0;R.aiT=0;R.flipT=0;R.modelDriven=false;R.daggerModel=false;R.daggerQuiet=false}beginMatch();if(aiEvalSec>0)match.clock=Math.min(match.clock,aiEvalSec);for(const R of robots)resetRobot(R);hockeyPuckReset=null},
step(){updateVehicle();noseFlex(world.timestep);world.step();if(match.phase==='countdown'||match.phase==='intermission')match.t=0;/* phases verrouillées, ignorées par les métriques : on les saute */hockeyTick(world.timestep)},settle:()=>aiModel?aiModel.settle():Promise.resolve(),
state(){const pads=padsList();return{phase:match.phase,score:[...match.score],puck:aiPuck(),robots:robots.map(R=>({team:R.team,...aiBlock(R,pads),stuck:R.backT>0}))}}};
function aiRecTick(){if(!hockeyMode)return;if(aiRec===undefined){const en=AIREC.isEnabled(location.search,localStorage)&&(settings.solo||settings.teamSize===1||settings.teamSize===2),on=en&&(settings.solo||settings.teamSize===1);aiRec=en?AIREC.mount(settings.teamSize===2?{settings,arena:HA,getFrame:aiFrame,getMeta:aiMeta,blocks:AIF.BLOCKS_2V2,extra:AIF.EXTRA_2V2}:{settings,arena:HA,getFrame:aiFrame,getMeta:aiMeta}):null;if(en&&!on)for(const k of['s1','s3','s4'])aiRec.sections[k].textContent='1v1 uniquement : en 2v2 seul l’enregistrement est disponible (② ).';if(on){aiModel=AIMODEL.mount({arena:HA,parent:aiRec.sections.s1,listParent:aiRec.sections.s4,ui:aiRec,getLevel:()=>settings.aiLevel,onChange:()=>aiRec.refresh(),onPlace:aiPlace,isPlaying:()=>!!match&&!H.isLocked(match)});AIEVAL.mount({parent:aiRec.sections.s3,env:aiEvalEnv,model:aiModel,level:settings.aiLevel,arena:HA,unit:settings.unit});if(globalThis.__RPL_HEADLESS)globalThis.__rpl={env:aiEvalEnv,game:{robots,world,start,keys,jam:JAM,width:arenaW,length:arenaL,goalWidth:settings.goalWidth},model:aiModel,arena:HA,unit:settings.unit,level:settings.aiLevel,isPlaying:()=>!!match&&!H.isLocked(match)}/* banc headless (headless/) : accès à l'environnement d'évaluation */}}if(!aiRec||!aiRec.recording)return;const ph=match?.phase;if(!match||!(ph==='play'||ph==='goal'||ph==='reset'||(ph==='countdown'&&!aiEvalRun))){aiRec.pause(ph==='ended');return}aiRec.tick(world.timestep,aiFrame)}
function updateVehicle(){if(!started)return;const pads=padsList();pollPadActions();if(hockeyMode)readPadInputs(padSlot);for(const R of robots){const hc=hockeyMode?hockeyCmd(R,pads):inputs();let c=hc;R.daggerModel=false;R.daggerQuiet=false;if(hockeyMode&&aiModel&&R.team===0&&!isAI(R,pads)){const sc=aiModel.seatCmd(R,world.timestep,hc,()=>aiInputs(R,pads));if(sc){c=sc.cmd;R.daggerModel=!sc.human;R.daggerQuiet=!!sc.quiet}}if(R===robots[0]){lastDrive=c.f;lastTurn=c.t}R.lastCmd=c;let cd=c;/* DART : pendant un enregistrement, le robot reçoit la commande perturbée mais le fichier garde la commande voulue (R.lastCmd) */if(dartSigma>0&&aiRec&&aiRec.recording&&!aiEvalRun&&hockeyMode&&!isAI(R,pads)&&!R.daggerModel)cd=dart.apply(R.index,world.timestep,c);driveRobot(R,cd.f,cd.t)}aiRecTick()}

let controlPreviewFrame=0;function previewControls(){readPadInputs(padSlot);if(document.querySelector('#commandsPanel')&&!document.querySelector('#commandsPanel').classList.contains('hidden'))scanPad();controlPreviewFrame=requestAnimationFrame(previewControls)}requestAnimationFrame(previewControls);
// Caméra collective : centre les robots ET le palet, avec un suivi amorti et un cadrage volontairement large.
const groupTarget=new THREE.Vector3(),groupBox=new THREE.Box3(),groupPoint=new THREE.Vector3();
const groupView=new THREE.Vector3();
let groupTargetReady=false;
function groupCamera(dt){
  groupBox.makeEmpty();
  for(const R of robots)groupBox.expandByPoint(R.robotMesh.position);
  const puckPosition=hockeyPuck?.body?.translation();
  if(puckPosition)groupBox.expandByPoint(groupPoint.set(puckPosition.x,puckPosition.y,puckPosition.z));
  if(groupBox.isEmpty())return;

  const center=groupBox.getCenter(groupPoint);
  if(!groupTargetReady){groupTarget.copy(center);groupTargetReady=true}
  else if(groupTarget.distanceTo(center)>.18){
    const followAlpha=1-Math.exp(-dt/.9);
    groupTarget.lerp(center,followAlpha);
  }

  camera.position.set(arenaW/2+settings.cameraOffset*hs,settings.cameraHeight*hs,0);
  camera.lookAt(groupTarget);
  camera.updateMatrixWorld(true);

  const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  let need=1e-3;
  const includeInFrame=(position,radius)=>{
    const view=groupView.copy(position).applyMatrix4(camera.matrixWorldInverse);
    const distance=Math.max(.01,-view.z);
    need=Math.max(need,
      (Math.abs(view.x)+radius)/distance/(tangent*camera.aspect),
      (Math.abs(view.y)+radius)/distance/tangent
    );
  };
  for(const R of robots){
    const radius=.5*Math.hypot(R.S.baseWidth||settings.baseWidth,R.S.baseLength||settings.baseLength);
    includeInFrame(R.robotMesh.position,radius);
  }
  if(puckPosition){
    groupView.set(puckPosition.x,puckPosition.y,puckPosition.z);
    includeInFrame(groupView,settings.hockeyPuckDiameter/2);
  }

  // Zoom discret : limite le rapprochement et amortit davantage les variations.
  const desired=THREE.MathUtils.clamp(.56/need,.4,1.15);
  const zoomAlpha=1-Math.exp(-dt/2.5);
  camera.zoom+=(desired-camera.zoom)*zoomAlpha;
  camera.updateProjectionMatrix();
}
// Souplesse des nez : un robot qui pousse sous l'autre peut le soulever progressivement.
// L'effet est une impulsion physique vibrante, pas une déformation du châssis.
const FLEX={force:.5,vibration:.3,hz:18,maxTilt:.99};let flexT=0;
function noseTip(R){
 if(R.tip)return R.tip;
 const points=[];
 for(let i=0;i<R.robot.numColliders();i++){
  const vertices=R.robot.collider(i).vertices?.()||[];
  for(let k=0;k<vertices.length;k+=3)points.push([vertices[k+1],vertices[k+2]]);
 }
 // Le nez est orienté vers +Z dans le repère local (voir H.hookDir).
 const z=points.length?Math.max(...points.map(p=>p[1])):R.S.baseLength/2;
 const lower=points.filter(p=>p[1]>z-.003).map(p=>p[0]);
 return R.tip=points.length?{z,y:Math.min(...lower)}:{z,y:-R.S.baseHeight/2};
}
function noseFlex(dt){
 flexT+=dt;
 for(const A of robots)for(const B of robots){
  if(A===B||Math.abs(A.vehicle.wheelEngineForce(0)||0)<.01)continue;
  const a=noseTip(A),b=noseTip(B);
  const worldTip=(R,t)=>{
   const q=R.robot.rotation();
   return new THREE.Vector3(0,t.y,t.z)
    .applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w))
    .add(R.robot.translation());
  };
  const tip=worldTip(A,a),otherTip=worldTip(B,b),d=tip.y-otherTip.y;
  if(d<-.012||d>.0003||
     (d>-.0003&&Math.hypot(A.robot.linvel().x,A.robot.linvel().z)<=Math.hypot(B.robot.linvel().x,B.robot.linvel().z)))continue;
  const qb=B.robot.rotation();
  const inv=new THREE.Quaternion(qb.x,qb.y,qb.z,qb.w);
  const local=tip.clone().sub(B.robot.translation()).applyQuaternion(inv.clone().invert());
  if(Math.abs(local.x)>B.S.baseWidth/2+.008||
     Math.abs(local.z)>b.z+.008||
     Math.abs(local.y)>B.S.baseHeight||
     1-2*(qb.x*qb.x+qb.z*qb.z)<FLEX.maxTilt)continue;
  const impulse=B.robot.mass()*9.81*FLEX.force*
    (1+FLEX.vibration*Math.sin(2*Math.PI*FLEX.hz*flexT))*dt;
  B.robot.applyImpulseAtPoint({x:0,y:impulse,z:0},tip,true);
 }
}

const clock=new THREE.Clock();let acc=0;function sync(){for(const R of robots){const p=R.robot.translation(),q=R.robot.rotation();R.robotMesh.position.set(p.x,p.y,p.z);R.robotMesh.quaternion.set(q.x,q.y,q.z,q.w);if(R.imported)R.wheelMeshes.forEach((m,i)=>{m.position.y=R.wheelPos[i].y-R.vehicle.wheelSuspensionLength(i);m.rotation.x=R.vehicle.wheelRotation(i)})}for(const o of objects){const p=o.body.translation(),q=o.body.rotation();o.mesh.position.set(p.x,p.y,p.z);o.mesh.quaternion.set(q.x,q.y,q.z,q.w)}}function loop(){requestAnimationFrame(loop);const frameDt=Math.min(clock.getDelta(),.05);acc+=frameDt;if(aiEvalRun){acc=0;return}while(acc>=world.timestep){updateVehicle();if(hockeyMode)noseFlex(world.timestep);world.step();if(hockeyMode)hockeyTick(world.timestep);acc-=world.timestep}sync();const p=robotMesh.position,q=robotMesh.quaternion;if(hockeyMode&&cameraView===3)groupCamera(frameDt);else if(camera.zoom!==1){camera.zoom=1;camera.updateProjectionMatrix()}if(hockeyMode&&cameraView===3){}else if(hockeyMode&&cameraView===0){camera.position.set(arenaW/2+settings.cameraOffset*hs,settings.cameraHeight*hs,0);camera.lookAt(p.x,p.y+.6*settings.unit,p.z);camera.rotateY(THREE.MathUtils.degToRad(settings.cameraRotation))}else if(hockeyMode&&cameraView===1){camera.position.set(0,settings.goalCameraHeight*hs,arenaL/2+settings.goalDepth+settings.goalCameraOffset*hs);camera.lookAt(p.x,p.y+.6*settings.unit,p.z);camera.rotateY(THREE.MathUtils.degToRad(settings.goalCameraRotation))}else if(!hockeyMode&&cameraView===0){const isoTarget=new THREE.Vector3(p.x+2.4,p.y+3,p.z+2.4);camera.position.lerp(isoTarget,.055);camera.lookAt(p.x,p.y+.6*settings.unit,p.z)}else{const target=new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(settings.followCameraAngle))*settings.followCameraDistance,settings.followCameraHeight,Math.cos(THREE.MathUtils.degToRad(settings.followCameraAngle))*settings.followCameraDistance).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),new THREE.Euler().setFromQuaternion(q).y)).add(p);camera.position.lerp(target,.07);camera.lookAt(p.x,p.y+settings.unit,p.z)}let contacts=0;for(let i=0;i<vehicle.numWheels();i++)if(vehicle.wheelIsInContact(i))contacts++;const up=new THREE.Vector3(0,1,0).applyQuaternion(q).y;document.querySelector('#contacts').textContent=contacts+'/'+vehicle.numWheels();document.querySelector('#state').textContent=contacts===0?'Air':up<.35?'Renversé':'Sol';document.querySelector('#speed').textContent=Math.abs(vehicle.currentVehicleSpeed()).toFixed(1);if(hockeyMode&&match)updateHockeyHud();if(diagnostics){comMarker.position.copy(robotMesh.position).add(new THREE.Vector3(settings.centerOfMassX,settings.centerOfMassY,settings.centerOfMassZ).applyQuaternion(robotMesh.quaternion));const quat=robotMesh.quaternion;for(let i=0;i<wheelPos.length;i++){const wp=new THREE.Vector3(wheelPos[i].x,wheelPos[i].y,wheelPos[i].z).applyQuaternion(quat).add(robotMesh.position),end=wp.clone().add(new THREE.Vector3(0,-(settings.suspensionRest+settings.wheelRadius+.035),0));rayLines[i].geometry.setFromPoints([wp,end]);const contact=vehicle.wheelIsInContact(i);rayLines[i].material.color.setHex(contact?0x44ff77:0xff3344);contactMarkers[i].visible=contact;contactMarkers[i].position.copy(end)}const dir=new THREE.Vector3(0,0,-1).applyQuaternion(quat).setY(0).normalize();forceArrow.position.copy(robotMesh.position);forceArrow.setDirection(dir);forceArrow.setLength(.04+Math.abs(lastDrive)*.25,.028,.014);forceArrow.setColor(new THREE.Color(lastDrive>=0?0x44aaff:0xffaa44))}for(const R of robots)if(R.robot.translation().y<-.5)resetRobot(R);renderer.render(scene,camera)}addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});(function initMenuUi(){
const $=id=>document.getElementById(id),q=$('quickSetup'),search=$('optionSearch');
const set=(k,v)=>{const i=$('opt-'+k);if(!i)return;i.value=v;i.dispatchEvent(new Event('input'))};
const padsNow=()=>[...(navigator.getGamepads?.()||[])].filter(p=>p&&p.connected);
const padName=n=>{const p=padsNow()[n];return 'Manette '+(n+1)+(p?' · '+String(p.id||'').split(' (')[0].slice(0,24):' (non détectée)')};
let lastKey='';
function renderDevices(force){const box=$('qDevices');if(!box)return;const n=settings.solo?1:settings.humanPlayers,key=n+'|'+settings.teamSize+'|'+!!settings.solo+'|'+devices.slice(0,n).join()+'|'+playerTeams.slice(0,n).join()+'|'+padsNow().length;if(!force&&key===lastKey)return;lastKey=key;box.innerHTML='';
 const opts=[['auto','Automatique'],['kbdA','Clavier A · Z S Q D'],['kbdB','Clavier B · flèches'],...[0,1,2,3].map(k=>['pad'+k,padName(k)])];
 for(let i=0;i<n;i++){
  const row=document.createElement('div');row.className='line playerLine';
  const label=document.createElement('label');label.textContent='Joueur '+(i+1);
  const controls=document.createElement('div');controls.className='playerControls';
  const sel=document.createElement('select');sel.id='qDev'+i;sel.className='sel deviceSel';sel.setAttribute('aria-label','Commande du joueur '+(i+1));
  for(const [v,l] of opts){const o=document.createElement('option');o.value=v;o.textContent=l;if(v!=='auto'&&devices.some((d,j)=>j!==i&&j<n&&d===v))o.disabled=true;if(v===(devices[i]||'auto'))o.selected=true;sel.appendChild(o)}
  sel.onchange=()=>{devices[i]=sel.value;renderDevices(true)};
  controls.appendChild(sel);
  if(!settings.solo){
   const teamSel=document.createElement('select');teamSel.id='qTeamPlayer'+i;teamSel.className='sel teamSel';teamSel.setAttribute('aria-label','Équipe du joueur '+(i+1));
   for(const team of [0,1]){const o=document.createElement('option');o.value=String(team);o.textContent=COL.teamColorName(colorCfg,team);const otherCount=playerTeams.slice(0,n).filter((t,j)=>j!==i&&t===team).length;o.disabled=otherCount>=settings.teamSize;if(Number(playerTeams[i])===team)o.selected=true;teamSel.appendChild(o)}
   teamSel.onchange=()=>{playerTeams[i]=Number(teamSel.value);playerTeams=normalizePlayerTeams(playerTeams,n,settings.teamSize,false);renderDevices(true)};
   controls.appendChild(teamSel);
  }
  row.append(label,controls);box.appendChild(row);
 }
}
let lastRobots='';
function recolorRobots(){robots.forEach((R,i)=>{const orig=COL.isOriginal(colorCfg,i),tc=new THREE.Color(COL.teamInt(colorCfg,R.team));if(R.model){R.robotMesh.traverse(o=>{if(o.isMesh&&o.userData.orig!==undefined){const c=new THREE.Color(o.userData.orig);if(!o.userData.wheel&&!orig)c.lerp(tc,.45);o.material.color.copy(c)}})}else if(R.base&&R.base.material&&R.base.material.color)R.base.material.color.setHex(orig?COL.defaultInt(R.team):COL.teamInt(colorCfg,R.team))})}
function updateTeamLabels(){for(const t of [0,1]){const label=COL.teamLabel(colorCfg,t),hud=$('hbTeam'+t);if(hud)hud.textContent=COL.teamColorName(colorCfg,t);const colorLabel=$('qColors')?.querySelectorAll('.colorRow > span')[t];if(colorLabel)colorLabel.textContent=label}document.querySelectorAll('#qRobots label[data-team]').forEach(el=>{const team=Number(el.dataset.team),dot=el.querySelector('.teamDot');el.textContent=COL.teamColorName(colorCfg,team)+' · Robot '+(Math.floor(Number(el.htmlFor.slice(6))/2)+1);if(dot)el.prepend(dot)})}
function onColors(){COL.save(localStorage,colorCfg);COL.applyTokens(document.documentElement,colorCfg);recolorRobots();updateTeamLabels()}
function pickColor(t,hx,keep){colorCfg['team'+t]=COL.normalizeHex(hx,COL.DEFAULT_COLORS['team'+t]);onColors();if(!keep)renderColors()}
function renderColors(){const box=$('qColors');if(!box)return;box.replaceChildren();for(const t of [0,1]){const row=document.createElement('div'),lab=document.createElement('span'),dd=document.createElement('details'),well=document.createElement('summary'),sw=document.createElement('div');row.className='line colorRow';lab.textContent=COL.teamLabel(colorCfg,t);dd.className='colorMenu';dd.name='teamColor';well.className='sw';well.style.background=COL.teamColor(colorCfg,t);well.setAttribute('aria-label',t?'Couleur de l’équipe rouge':'Couleur de l’équipe bleue');sw.className='swatches';
 for(const hx of COL.PALETTE){const b=document.createElement('button');b.type='button';b.className='sw';b.style.background=hx;b.setAttribute('aria-label',(t?'Rouge ':'Bleu ')+hx);b.setAttribute('aria-pressed',String(COL.teamColor(colorCfg,t)===hx));b.onclick=()=>pickColor(t,hx);sw.appendChild(b)}
 const inp=document.createElement('input');inp.type='color';inp.className='swPick';inp.value=COL.teamColor(colorCfg,t);inp.title='Couleur personnalisée';inp.oninput=()=>{well.style.background=inp.value;pickColor(t,inp.value,true)};inp.onchange=()=>renderColors();sw.appendChild(inp);
 const rs=document.createElement('button');rs.type='button';rs.className='tinted swReset';rs.textContent='Couleur d’origine';rs.onclick=()=>pickColor(t,COL.DEFAULT_COLORS['team'+t]);sw.appendChild(rs);dd.append(well,sw);row.append(lab,dd);box.appendChild(row)}}
addEventListener('pointerdown',e=>{for(const d of document.querySelectorAll('.colorMenu[open]'))if(!d.contains(e.target))d.open=false});
function renderRobots(){const box=$('qRobots');if(!box)return;const n=settings.solo?1:2*settings.teamSize,key=n+'|'+robotChoices.slice(0,n).join();if(key===lastRobots)return;lastRobots=key;box.replaceChildren();
 for(let i=0;i<n;i++){const row=document.createElement('div'),lab=document.createElement('label'),sel=document.createElement('select');row.className='line';sel.className='sel';sel.id='qRobot'+i;lab.htmlFor=sel.id;lab.dataset.team=String(i%2);lab.textContent=COL.teamColorName(colorCfg,i%2)+' · Robot '+(Math.floor(i/2)+1);
  for(const id of RB.IDS){if(id==='custom'&&!hasCustom)continue;const o=document.createElement('option');o.value=id;o.textContent=RB.LABELS[id];o.selected=id===choiceOf(i);sel.appendChild(o)}
  sel.onchange=()=>{robotChoices[i]=sel.value};
  const dot=document.createElement('i');dot.className='teamDot t'+(i%2);lab.prepend(dot);
  const ob=document.createElement('button');ob.type='button';ob.className='tinted origBtn';ob.textContent='Origine';ob.title='Garder les couleurs du fichier du robot (ex. Formula Hockey : noir, roues bleues) au lieu de la couleur d’équipe';ob.setAttribute('aria-pressed',String(COL.isOriginal(colorCfg,i)));ob.onclick=()=>{COL.setOriginal(colorCfg,i,!COL.isOriginal(colorCfg,i));ob.setAttribute('aria-pressed',String(COL.isOriginal(colorCfg,i)));onColors()};
  row.append(lab,sel,ob);box.appendChild(row)}}
renderColors();updateTeamLabels();
function sync(){if(!q)return;playerTeams=normalizePlayerTeams(playerTeams,settings.solo?1:settings.humanPlayers,settings.teamSize,!!settings.solo);q.classList.toggle('solo',!!settings.solo);q.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.n==='solo'?!!settings.solo:(!settings.solo&&Number(b.dataset.n)===settings.teamSize))));$('qHumans').textContent=settings.humanPlayers;$('qAi').value=settings.aiLevel;$('qAiOut').textContent=settings.aiLevel;$('qReset').checked=!!settings.puckReset;renderDevices(false);renderRobots()}
if(q){q.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{const v=b.dataset.n;if(v==='solo'){set('solo',1);set('teamSize',1);set('humanPlayers',1)}else{set('solo',0);set('teamSize',Number(v));if(settings.humanPlayers>2*settings.teamSize)set('humanPlayers',2*settings.teamSize)}sync()});
$('qHumMinus').onclick=()=>{set('humanPlayers',Math.max(0,settings.humanPlayers-1));sync()};
$('qHumPlus').onclick=()=>{set('humanPlayers',Math.min(Math.min(4,2*settings.teamSize),settings.humanPlayers+1));sync()};
$('qAi').oninput=e=>{set('aiLevel',Number(e.target.value));sync()};
$('qReset').onchange=e=>{set('puckReset',e.target.checked?1:0);sync()};
addEventListener('gamepadconnected',()=>renderDevices(true));addEventListener('gamepaddisconnected',()=>renderDevices(true));
grid.addEventListener('input',sync);sync()}
if(search)search.addEventListener('input',()=>{const t=search.value.trim().toLowerCase();let title=null,shown=0;const flush=()=>{if(title)title.classList.toggle('hidden',t!==''&&shown===0)};for(const el of grid.children){if(el.classList.contains('optionGroupTitle')){flush();title=el;shown=0}else{const ok=t===''||el.textContent.toLowerCase().includes(t)||(title&&title.textContent.toLowerCase().includes(t));el.classList.toggle('hidden',!ok);if(ok)shown++}}flush()})
})();
document.querySelector('#loading').remove();loop();