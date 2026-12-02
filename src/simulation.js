export const SIZE = 17;
export const CENTER = {x: 8, z: 8};
export const missions = [
  {name:'잔광 전초기지', type:'건물 보호', weather:'맑음', days:2, briefing:'이틀 밤 동안 커맨드 센터를 지켜 탈출선을 기다리세요.'},
  {name:'침수된 광맥', type:'광물 채취', weather:'산성 안개', goal:420, briefing:'일꾼을 생산하고 광물 420을 비축하세요. 늪지에서는 이동 속도가 감소합니다.'},
  {name:'검은 첨탑', type:'샘플 채취', weather:'먼지 폭풍', samples:[{x:3,z:4},{x:13,z:5},{x:12,z:13}], briefing:'탐사 로버로 샘플 3개를 채취한 뒤 커맨드 센터로 복귀하세요.'},
];
export const towers = {
  gun:{name:'연사 포탑', cost:45, range:4.6, damage:13, interval:.55},
  pulse:{name:'충격 포탑', cost:85, range:5.2, damage:33, interval:1.25},
};
const breeds = {
  drone:{hp:32,speed:1.55,damage:7,color:0xed704f},
  runner:{hp:23,speed:2.65,damage:6,color:0xffbc45},
  spitter:{hp:48,speed:1.18,damage:10,range:3.2,color:0xac8bff},
  armored:{hp:95,speed:.95,damage:13,color:0x5de478},
  boss:{hp:415,speed:.75,damage:28,range:2.2,color:0xff4a9a},
};
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export function terrain(chapter,x,z) {
  if (distance({x,z},CENTER)<2.3) return 'plain';
  if (chapter>0 && ((x-5)**2+(z-10)**2<8 || (x-12)**2+(z-7)**2<5)) return 'swamp';
  if ((x-4)**2+(z-4)**2 < (chapter===2?12:4) || (x-12)**2+(z-12)**2 < (chapter===2?15:5)) return 'hill';
  if ((x-5)**2+(z-12)**2<5 || (x-11)**2+(z-3)**2<5 || (x-14)**2+(z-10)**2<3) return 'brush';
  return 'plain';
}
export const elevation = (chapter,p) => terrain(chapter,Math.round(p.x),Math.round(p.z))==='hill' ? .85 : 0;
export const hitChance = (chapter,from,to) => elevation(chapter,from)<elevation(chapter,to) ? .8 : 1;
export function createGame(chapter) {
  return {chapter, mission:missions[chapter], hp:500, minerals:145, workers:2, day:1, phase:'day',
    remaining:45, queue:0, spawnClock:0, incomeClock:0, enemies:[], towers:[], shots:[], kills:0,
    samples:(missions[chapter].samples??[]).map(p=>({...p,collected:false})),
    rover:{x:8,z:9,hp:100,target:null}, result:null, nextId:1};
}
export function startNight(s) {
  if (s.phase!=='day'||s.result) return;
  s.phase='night';
  s.remaining=0;
  s.queue=8+s.day*3+s.chapter*4;
  s.spawnClock=0;
}
export function build(s,type,x,z) {
  const spec=towers[type];
  if (!spec||s.result||s.phase!=='day'||!Number.isInteger(x)||!Number.isInteger(z)||Math.min(x,z)<1||Math.max(x,z)>15 ||
      distance({x,z},CENTER)<1.8||s.samples.some(p=>p.x===x&&p.z===z)||s.towers.some(p=>p.x===x&&p.z===z)||
      terrain(s.chapter,x,z)==='swamp'||s.minerals<spec.cost) return false;
  s.minerals-=spec.cost;
  s.towers.push({id:s.nextId++,type,x,z,cooldown:0});
  return true;
}
export function recruit(s) {
  if (s.result||s.phase!=='day'||s.minerals<35||s.workers>=8) return false;
  s.minerals-=35;
  s.workers++;
  return true;
}
export function drive(s,x,z) {
  if (!s.samples.length||s.result||!s.rover.hp||Math.min(x,z)<0||Math.max(x,z)>=SIZE) return false;
  s.rover.target={x,z};
  return true;
}
function spawn(s) {
  const index=s.queue--;
  let kind='drone';
  if (index===1 && (s.day>=2||s.chapter===2)) kind='boss';
  else if (s.chapter && index%5===0) kind='armored';
  else if (s.chapter && index%3===0) kind='spitter';
  else if (index%2===0) kind='runner';
  const edge=(index+s.day)%4;
  const offset=2+Math.random()*12;
  const points=[{x:offset,z:0},{x:16,z:offset},{x:offset,z:16},{x:0,z:offset}];
  const spec=breeds[kind];
  s.enemies.push({...points[edge],...spec,kind,id:s.nextId++,cooldown:0,hp:spec.hp*(1+s.chapter*.13)});
}
function move(s,unit,target,speed,dt) {
  const d=distance(unit,target);
  if (!d) return;
  const swamp=terrain(s.chapter,Math.round(unit.x),Math.round(unit.z))==='swamp';
  const ratio=Math.min(1,speed*dt*(swamp?.52:1)/d);
  unit.x+=(target.x-unit.x)*ratio;
  unit.z+=(target.z-unit.z)*ratio;
}
function concealed(s,p) {
  return terrain(s.chapter,Math.round(p.x),Math.round(p.z))==='brush';
}
function attack(s,from,to,color) {
  const hit=Math.random()<hitChance(s.chapter,from,to);
  s.shots.push({from:{x:from.x,z:from.z},to:{x:to.x,z:to.z},color,hit,life:.17});
  return hit;
}
export function tick(s,dt) {
  if (s.result) return;
  s.shots=s.shots.filter(shot=>(shot.life-=dt)>0);
  s.incomeClock+=dt;
  if (s.incomeClock>=3) {
    s.incomeClock-=3;
    s.minerals+=s.workers*(s.phase==='day'?4:2);
  }
  const rover=s.rover;
  if (rover.target && rover.hp) {
    move(s,rover,rover.target,2.6,dt);
    if (distance(rover,rover.target)<.05) rover.target=null;
    for (const p of s.samples) if (distance(p,rover)<.62) p.collected=true;
  }
  if (s.phase==='day') {
    s.remaining-=dt;
    if (s.remaining<=0) startNight(s);
  } else {
    s.spawnClock-=dt;
    if (s.queue && s.spawnClock<=0) {
      spawn(s);
      s.spawnClock=Math.max(.52,1.3-s.chapter*.19-s.day*.05);
    }
    for (const tower of s.towers) {
      tower.cooldown-=dt;
      if (tower.cooldown>0) continue;
      const spec=towers[tower.type];
      let target;
      let nearest=spec.range;
      for (const enemy of s.enemies) {
        const d=distance(enemy,tower);
        if (enemy.hp>0 && d<nearest && (!concealed(s,enemy)||d<1.65)) {
          target=enemy;
          nearest=d;
        }
      }
      if (!target) continue;
      tower.cooldown=spec.interval;
      if (attack(s,tower,target,tower.type==='gun'?0x66ffcd:0x91baff)) {
        target.hp-=spec.damage*(target.kind==='armored'&&tower.type==='gun'?.6:1);
        if (tower.type==='pulse') {
          for (const enemy of s.enemies) {
            if (enemy!==target && distance(enemy,target)<1.1 && enemy.hp>0 && (!concealed(s,enemy)||distance(enemy,tower)<1.65) &&
                attack(s,tower,enemy,0x91baff)) enemy.hp-=12;
          }
        }
      }
    }
    for (const enemy of s.enemies) {
      if (enemy.hp<=0) continue;
      const roverDistance=distance(enemy,rover);
      const targetRover=s.samples.length && rover.hp && roverDistance<3.8 && (!concealed(s,rover)||roverDistance<1.15);
      const target=targetRover?rover:CENTER;
      const range=enemy.range??(targetRover?.6:1.45);
      enemy.cooldown-=dt;
      if (distance(enemy,target)>range) move(s,enemy,target,enemy.speed,dt);
      else if (enemy.cooldown<=0) {
        enemy.cooldown=.85;
        if (attack(s,enemy,target,enemy.color)) {
          if (targetRover) rover.hp=Math.max(0,rover.hp-enemy.damage);
          else s.hp=Math.max(0,s.hp-enemy.damage);
        }
      }
    }
    s.enemies=s.enemies.filter(enemy=>{
      if (enemy.hp>0) return true;
      s.kills++;
      s.minerals+=enemy.kind==='boss'?35:4;
      return false;
    });
    if (!s.queue&&!s.enemies.length) {
      if (s.day===s.mission.days) s.result='win';
      else {
        s.day++;
        s.phase='day';
        s.remaining=45;
        s.minerals+=35;
      }
    }
  }
  if (s.mission.goal && s.minerals>=s.mission.goal) s.result='win';
  if (s.samples.length && s.samples.every(p=>p.collected) && distance(rover,CENTER)<.8) s.result='win';
  if (!s.hp || (s.samples.length&&!rover.hp)) s.result='loss';
}
