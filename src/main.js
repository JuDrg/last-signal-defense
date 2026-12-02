import './style.css';
import {build,createGame,drive,missions,recruit,startNight,terrain,tick,towers} from './simulation.js';
import {makeScene} from './scene.js';
import {makeSoftwareScene} from './software-scene.js';

const $=id=>document.getElementById(id);
const dialog=$('overlay');
const radar=$('radar').getContext('2d');
let view;
try {
  view=makeScene($('field'));
} catch {
  view=makeSoftwareScene($('field'));
}
let state, selection, message='', messageUntil=0, paused=false, lastTime=performance.now();
const bindings={Digit1:'gun',Digit2:'pulse',Digit3:'worker',Digit4:'rover',KeyV:'camera'};
const defaultHint='포탑을 선택한 뒤 전장의 타일을 클릭하세요.';
const groundColors={plain:'#59473d',hill:'#a27551',brush:'#547253',swamp:'#3c7271'};

function load(chapter) {
  state=createGame(chapter);
  paused=false;
  selection=null;
  message='';
  if (dialog.open) dialog.close();
  view.reset(state);
  $('missionName').textContent=state.mission.name;
  $('missionType').textContent=state.mission.type;
  $('briefing').textContent=state.mission.briefing;
  $('stage').textContent='CH. 0'+(chapter+1);
  $('weather').textContent=state.mission.weather;
  $('rover').hidden=!state.samples.length;
  update();
}
function notice(text) {
  message=text;
  messageUntil=performance.now()+2600;
  update();
}
function update() {
  $('hp').textContent=state.hp+' / 500';
  $('health').style.width=(state.hp/5)+'%';
  $('minerals').textContent=state.minerals;
  $('workers').textContent=state.workers+' / 8';
  $('day').textContent=state.day+'일차';
  $('phase').textContent=state.phase==='day'?'아침 · '+Math.ceil(state.remaining)+'초':'밤 · 적 '+(state.enemies.length+state.queue);
  $('roverHp').textContent='체력 '+state.rover.hp;
  if (state.mission.days) $('progress').textContent='탈출까지 '+(state.mission.days-state.day+1)+'일';
  if (state.mission.goal) $('progress').textContent=state.minerals+' / '+state.mission.goal+' 광물';
  if (state.samples.length) {
    const found=state.samples.filter(p=>p.collected).length;
    $('progress').textContent=found===state.samples.length?'커맨드 센터로 복귀':'샘플 '+found+' / '+state.samples.length;
  }
  const canBuild=state.phase==='day'&&!state.result;
  for (const [id,spec] of Object.entries(towers)) $(id).disabled=!canBuild||state.minerals<spec.cost;
  $('worker').disabled=!canBuild||state.minerals<35||state.workers>=8;
  $('night').disabled=!canBuild;
  $('night').firstElementChild.textContent=canBuild?'밤 시작':'방어 중';
  $('rover').disabled=!!state.result||!state.rover.hp;
  if (selection && $(selection).disabled) {
    selection=null;
    view.hover(null);
  }
  for (const id of ['gun','pulse','rover']) $(id).setAttribute('aria-pressed',String(selection===id));
  const hint=selection==='rover'?'이동할 타일을 클릭하세요. 보라색 표식이 샘플입니다.':
    selection?towers[selection].name+' 건설 위치를 클릭하세요.':state.phase==='night'?'외계 벌레가 사방에서 접근 중입니다.':defaultHint;
  $('hint').textContent=message && performance.now()<messageUntil ? message : hint;
}
function map() {
  for(let z=0;z<17;z++) for(let x=0;x<17;x++) {
    radar.fillStyle=groundColors[terrain(state.chapter,x,z)];
    radar.fillRect(x*8,z*8,7,7);
  }
  function dot(p,c,size) {
    radar.fillStyle=c;
    radar.fillRect((p.x+.5)*8-size/2,(p.z+.5)*8-size/2,size,size);
  }
  dot({x:8,z:8},'#e9f3ed',9);
  for (const p of state.towers) dot(p,'#8cf6bb',5);
  for (const p of state.enemies) dot(p,p.kind==='boss'?'#ff69ae':'#ff755b',p.kind==='boss'?7:3);
  for (const p of state.samples) if (!p.collected) dot(p,'#d1a3ff',5);
  if (state.samples.length&&state.rover.hp) dot(state.rover,'#f0d97b',5);
}
function button(text,action,primary=false) {
  const el=document.createElement('button');
  el.textContent=text;
  el.classList.toggle('primary',primary);
  el.onclick=action;
  return el;
}
function showDialog(title,text,buttons) {
  $('dialogTitle').textContent=title;
  $('dialogText').textContent=text;
  $('dialogActions').replaceChildren(...buttons);
  dialog.showModal();
}
function resume() { paused=false; dialog.close(); }
$('pause').onclick=()=>{
  if (state.result) return;
  paused=true;
  showDialog('일시 정지','고지에서 저지대로 쏘면 100%, 저지대에서 고지로 쏘면 80% 적중합니다. 수풀은 멀리 있는 적의 탐지를 막습니다.',[
    button('계속하기',resume,true),button('임무 다시 시작',()=>load(state.chapter)),
  ]);
};
dialog.addEventListener('cancel',event=>{
  event.preventDefault();
  if (paused) resume();
});
function finish() {
  const win=state.result==='win';
  const next=win&&state.chapter+1<missions.length;
  showDialog(next?'임무 완료':win?'캠페인 완료':'임무 실패',
    '격퇴한 적 '+state.kills+'기 · 잔여 광물 '+state.minerals,[
      ...(next?[button('다음 챕터',()=>load(state.chapter+1),true)]:[]),
      button(win&&!next?'처음부터':'임무 다시 시작',()=>load(win&&!next?0:state.chapter),!next),
  ]);
}
for (const id of ['gun','pulse','rover']) $(id).onclick=()=>{
  selection=selection===id?null:id;
  view.hover(null);
  message='';
  update();
};
$('worker').onclick=()=>{
  if(recruit(state)) notice('일꾼이 광물 채취에 합류했습니다.');
};
$('camera').onclick=()=>{$('cameraMode').textContent=view.camera();view.hover(null);};
$('night').onclick=()=>{startNight(state);notice('야간 방어를 시작합니다.');};
view.element.addEventListener('pointermove',event=>view.hover(selection?view.pick(event):null));
view.element.addEventListener('pointerleave',()=>view.hover(null));
view.element.addEventListener('click',event=>{
  if (!selection || dialog.open) return;
  const pos=view.pick(event);
  if (!pos) return;
  if (selection==='rover') {
    if (drive(state,pos.x,pos.z)) notice('로버 이동 명령을 전송했습니다.');
  } else if (build(state,selection,pos.x,pos.z)) {
    notice(towers[selection].name+' 건설 완료');
  } else {
    notice('이 타일에는 포탑을 건설할 수 없습니다.');
  }
});
window.addEventListener('keydown',event=>{
  if (dialog.open||event.repeat) return;
  if (event.code==='Escape') {
    selection=null;
    view.hover(null);
    update();
  }
  if (bindings[event.code]) $(bindings[event.code]).click();
});
let nextHud=0;
function frame(now) {
  const dt=Math.max(0,Math.min(.05,(now-lastTime)/1000));
  lastTime=now;
  if (!paused&&!state.result) {
    tick(state,dt);
    if (state.result) finish();
  }
  view.render(state,dt);
  if (now>=nextHud) {
    update();
    map();
    nextHud=now+120;
  }
  requestAnimationFrame(frame);
}
load(0);
requestAnimationFrame(frame);
