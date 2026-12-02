import * as T from 'three';
import {CENTER,SIZE,elevation,terrain} from './simulation.js';

const box=new T.BoxGeometry();
const sphere=new T.IcosahedronGeometry(1,0);
const cylinder=new T.CylinderGeometry(1,1,1,8);
const materials=new Map();
function mesh(parent,geometry,color,x,y,z,w,h,d,glow=false) {
  const key=color+':'+glow;
  if (!materials.has(key)) materials.set(key,new T.MeshStandardMaterial({color,roughness:.84,
    emissive:glow?color:0,emissiveIntensity:glow?.65:0}));
  const m=new T.Mesh(geometry,materials.get(key));
  m.position.set(x,y,z);
  m.scale.set(w,h,d);
  parent.add(m);
  return m;
}
const block=(p,c,x,y,z,w,h,d,g)=>mesh(p,box,c,x,y,z,w,h,d,g);
const rock=(p,c,x,y,z,w,h,d,g)=>mesh(p,sphere,c,x,y,z,w,h,d,g);
const pillar=(p,c,x,y,z,w,h,d,g)=>mesh(p,cylinder,c,x,y,z,w,h,d,g);
const colors={plain:0x705745,hill:0xa9784e,brush:0x455540,swamp:0x315b59};

export function makeScene(container) {
  const scene=new T.Scene();
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.outputColorSpace=T.SRGBColorSpace;
  container.append(renderer.domElement);
  const camera=new T.OrthographicCamera();
  const ambient=new T.HemisphereLight(0xffe7c9,0x524035,2.05);
  const sun=new T.DirectionalLight(0xffd8aa,2.4);
  sun.position.set(-7,12,4);
  scene.add(ambient,sun);
  const ground=new T.Group(), props=new T.Group(), actors=new T.Group(), beams=new T.Group();
  scene.add(ground,props,actors,beams);
  const objects=new Map();
  const ray=new T.Raycaster();
  const cursor=block(scene,0x97ffc6,0,0,0,.93,.04,.93,true);
  cursor.visible=false;
  let mode=0, chapter=0;

  function resize() {
    const {clientWidth:w,clientHeight:h}=container;
    renderer.setSize(w,h,false);
    const aspect=w/h;
    const halfHeight=Math.max(11.1,9.6/aspect);
    camera.left=-halfHeight*aspect;
    camera.right=halfHeight*aspect;
    camera.top=halfHeight;
    camera.bottom=-halfHeight;
    camera.near=.1;
    camera.far=150;
    camera.updateProjectionMatrix();
  }
  function aim() {
    const offsets=[[13,16,15],[0,24,.001],[-14,10,14]];
    const [x,y,z]=offsets[mode];
    camera.position.set(8+x,y,8+z);
    camera.lookAt(8,0,8);
    camera.updateMatrixWorld();
  }
  window.addEventListener('resize',resize);
  resize();
  aim();

  function base() {
    pillar(props,0x242e30,8,.04,8,1.57,.12,1.57);
    pillar(props,0x69766f,8,.14,8,1.37,.18,1.37);
    block(props,0x333f42,8,.66,8,1.86,1,1.6);
    block(props,0x879388,8,1.2,8,1.75,.2,1.46);
    block(props,0x253137,8,.46,8.84,.82,.58,.14);
    block(props,0x8cf6bb,8,.81,8.93,.61,.08,.05,true);
    for (const dx of [-.82,.82]) {
      block(props,0x98a499,8+dx,.47,8,.46,.68,1.62);
      block(props,0xe6a75a,8+dx,.84,8.57,.38,.05,.2);
      block(props,0x8cf6bb,8+dx,.22,8.83,.2,.07,.07,true);
    }
    pillar(props,0x343b3f,8.29,1.57,7.7,.08,.69,.08);
    rock(props,0x8cf6bb,8.29,1.94,7.7,.12,.12,.12,true);
    pillar(props,0x444b49,7.66,1.35,8.17,.36,.09,.36);
    const dish=block(props,0x9ca99d,7.66,1.52,8.17,.6,.09,.37);
    dish.rotation.z=-.45;
    for (const [x,z] of [[6,7],[7,10],[10,9],[9,6]]) {
      block(props,0x3f4541,x,.15,z,.54,.28,.39);
      block(props,0xeeb278,x,.32,z,.1,.11,.11,true);
    }
  }
  function reset(s) {
    chapter=s.chapter;
    ground.clear();
    props.clear();
    actors.clear();
    objects.clear();
    for (let z=0;z<SIZE;z++) for (let x=0;x<SIZE;x++) {
      const type=terrain(chapter,x,z);
      const y=elevation(chapter,{x,z});
      const hash=(x*29+z*43+x*z*7)%17;
      const shade=new T.Color(colors[type]).multiplyScalar(.82+hash*.022).getHex();
      block(ground,shade,x,(y-.42)/2,z,.988,y+.42,.988);
      if (type==='brush') {
        for (let i=0;i<4;i++) {
          rock(props,i%2?0x63854e:0x486340,x+Math.sin(i*3)*.35,.16+i*.045,z+Math.cos(i*3)*.33,.23,.35,.24);
        }
      } else if (type==='hill' && hash%3===0) {
        rock(props,0x836047,x+.27,y+.09,z-.28,.21,.16,.17);
      } else if (type==='swamp') {
        block(props,0x54827a,x+.13,.016,z-.21,.33,.012,.04);
      } else if (hash%5===0 && Math.hypot(x-8,z-8)>2) {
        rock(props,0x927360,x+.27,.06,z-.2,.17,.12,.13);
      }
    }
    block(props,0x292d28,8,-.51,8,18,.24,18);
    for (let i=0;i<44;i++) {
      const angle=i*2.39996;
      const r=14+(i%7)*1.8;
      const cliff=rock(props,0x4c4439,8+Math.cos(angle)*r,-.8,8+Math.sin(angle)*r,1.8,1+(i%4)*.35,1.5);
      cliff.rotation.y=i;
    }
    for (const [x,z] of [[2,7],[4,14],[14,3]]) {
      for (let i=0;i<5;i++) {
        const gem=rock(props,i%2?0x81f6c4:0x42a882,x+(i%3)*.23,.19+(i%2)*.12,z+i*.11,.16,.31,.15,true);
        gem.rotation.z=i*.27-.5;
      }
    }
    base();
    cursor.visible=false;
  }
  function entity(kind,data) {
    const g=new T.Group();
    if (kind==='tower') {
      const color=data.type==='gun'?0x8cf6bb:0x9abaff;
      pillar(g,0x374340,0,.08,0,.42,.16,.42);
      pillar(g,0x9aa59a,0,.23,0,.29,.24,.29);
      block(g,0x38454b,0,.47,0,.52,.32,.53);
      block(g,color,0,.63,0,.32,.04,.3,true);
      block(g,0x252e30,0,.49,.34,.16,.15,.55);
    } else if (kind==='enemy') {
      const size=data.kind==='boss'?1.75:data.kind==='armored'?1.18:.82;
      g.scale.setScalar(size);
      rock(g,data.color,0,.33,-.14,.36,.28,.5);
      rock(g,0x35252e,0,.24,.29,.23,.22,.28);
      for (const side of [-1,1]) {
        rock(g,data.color,side*.1,.3,.46,.064,.055,.05,true);
        for (let i=0;i<3;i++) {
          const leg=block(g,0x422c29,side*.35,.14,i*.26-.24,.53,.08,.11);
          leg.rotation.y=side*(.55-i*.48);
          leg.rotation.z=side*-.45;
        }
      }
    } else if (kind==='rover') {
      block(g,0x324449,0,.16,0,.63,.26,.75);
      block(g,0xb6aa79,0,.34,0,.42,.24,.55);
      block(g,0x8cf6bb,0,.4,.3,.27,.08,.06,true);
      for (const x of [-.33,.33]) for (const z of [-.25,.25]) block(g,0x232b2c,x,.12,z,.15,.2,.21);
    } else {
      pillar(g,0xc19af5,0,.05,0,.37,.1,.37,true);
      rock(g,0xd9b5ff,0,.5,0,.21,.28,.21,true);
    }
    actors.add(g);
    return g;
  }
  const lineMaterial=new Map();
  const dayColor=new T.Color(0x302829),nightColor=new T.Color(0x071320);
  let lighting=0;

  function render(s,dt) {
    lighting=T.MathUtils.lerp(lighting,s.phase==='night'?1:0,Math.min(1,dt*2.3));
    scene.background=dayColor.clone().lerp(nightColor,lighting);
    scene.fog=new T.Fog(scene.background,26,s.chapter===1?44:53);
    ambient.color.set(0xffe7c9).lerp(new T.Color(0x779cde),lighting);
    ambient.intensity=2.05-lighting*.63;
    sun.intensity=2.4-lighting*1.9;
    const active=new Set();
    function update(id,kind,p) {
      active.add(id);
      if (!objects.has(id)) objects.set(id,entity(kind,p));
      const g=objects.get(id);
      g.position.set(p.x,elevation(s.chapter,p),p.z);
      if (kind==='enemy' || (kind==='rover'&&p.target)) {
        const target=kind==='enemy'?CENTER:p.target;
        g.rotation.y=Math.atan2(target.x-p.x,target.z-p.z);
      }
      if (kind==='enemy') {
        g.scale.y=(p.kind==='boss'?1.75:p.kind==='armored'?1.18:.82)*(1+.11*Math.sin(performance.now()*.018+p.id));
      }
    }
    for (const p of s.towers) update(p.id,'tower',p);
    for (const p of s.enemies) update(p.id,'enemy',p);
    if (s.samples.length && s.rover.hp) update('rover','rover',s.rover);
    s.samples.forEach((p,i)=>{if(!p.collected) update('sample'+i,'sample',p);});
    for (const [id,g] of objects) if (!active.has(id)) {
      actors.remove(g);
      objects.delete(id);
    }
    for (const line of [...beams.children]) {
      beams.remove(line);
      line.geometry.dispose();
    }
    for (const shot of s.shots) {
      const a=new T.Vector3(shot.from.x,elevation(s.chapter,shot.from)+.52,shot.from.z);
      const b=new T.Vector3(shot.to.x+(shot.hit?0:.5),elevation(s.chapter,shot.to)+.33,shot.to.z);
      if(!lineMaterial.has(shot.color)) lineMaterial.set(shot.color,new T.LineBasicMaterial({color:shot.color}));
      beams.add(new T.Line(new T.BufferGeometry().setFromPoints([a,b]),lineMaterial.get(shot.color)));
    }
    renderer.render(scene,camera);
  }
  function pick(event) {
    const r=renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((event.clientX-r.left)/r.width*2-1,1-(event.clientY-r.top)/r.height*2),camera);
    const impact=ray.intersectObjects(ground.children,false)[0];
    if (!impact) return null;
    return {x:impact.object.position.x,z:impact.object.position.z};
  }
  return {reset,render,pick,element:renderer.domElement,
    camera(){mode=(mode+1)%3;aim();return ['사선','탑다운','측면'][mode];},
    hover(p) {
      cursor.visible=!!p;
      if (p) cursor.position.set(p.x,elevation(chapter,p)+.033,p.z);
    },
  };
}
