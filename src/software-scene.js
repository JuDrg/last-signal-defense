import {CENTER, SIZE, elevation, terrain} from './simulation.js';

const palette={plain:'#80644f',hill:'#bf8b5d',brush:'#5d7c4c',swamp:'#417573'};
const views=[{angle:-.65,tilt:.62},{angle:0,tilt:1},{angle:.65,tilt:.48}];

export function makeSoftwareScene(container) {
  const element=document.createElement('canvas');
  element.setAttribute('aria-label','3D 전장');
  container.append(element);
  const ctx=element.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const background=document.createElement('canvas');
  const bg=background.getContext('2d');
  let mode=0, chapter=0, hovered=null, cells=[], width=0, height=0, cachedKey='';
  let project;
  const corners=[[-.49,-.49],[.49,-.49],[.49,.49],[-.49,.49]];

  function face(c,points,fill) {
    c.beginPath();
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.closePath();
    c.fillStyle=fill;
    c.fill();
  }
  function prism(c,x,z,base,w,d,h,top,left,right) {
    const footprint=corners.map(([dx,dz])=>[x+dx*w,z+dz*d]);
    const low=footprint.map(([px,pz])=>project(px,base,pz));
    const high=footprint.map(([px,pz])=>project(px,base+h,pz));
    const sides=mode===2?[1,2]:[2,3];
    sides.forEach((i,j)=>{
      const k=(i+1)%4;
      face(c,[low[i],low[k],high[k],high[i]],j?left:right);
    });
    face(c,high,top);
    return high;
  }
  function prepare(night) {
    width=element.clientWidth;
    height=element.clientHeight;
    const key=[width,height,mode,chapter,night].join('/');
    if (key===cachedKey) return;
    cachedKey=key;
    const dpr=Math.min(devicePixelRatio,1.5);
    element.width=background.width=Math.round(width*dpr);
    element.height=background.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    bg.setTransform(dpr,0,0,dpr,0,0);
    const {angle,tilt}=views[mode];
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const scale=Math.min(width/(mode===1?18.5:24),height/(mode===1?23:15.7));
    project=(x,y,z)=>[
      width*.5+((x-8)*cos-(z-8)*sin)*scale,
      height*.52+(((x-8)*sin+(z-8)*cos)*tilt-y*Math.sqrt(1-tilt*tilt))*scale,
    ];
    const backdrop=bg.createRadialGradient(width*.49,height*.5,scale*3,width*.5,height*.5,Math.max(width,height)*.65);
    backdrop.addColorStop(0,night?'#1b2a38':'#49382e');
    backdrop.addColorStop(1,night?'#09121c':'#211d1c');
    bg.fillStyle=backdrop;
    bg.fillRect(0,0,width,height);
    cells=[];
    for(let z=0;z<SIZE;z++) for(let x=0;x<SIZE;x++) cells.push({x,z,depth:project(x,0,z)[1]});
    cells.sort((a,b)=>a.depth-b.depth);
    for (const p of cells) {
      const {x,z}=p, type=terrain(chapter,x,z), y=elevation(chapter,p);
      const hash=(x*29+z*43+x*z*7)%17;
      p.points=prism(bg,x,z,-.42,.99,.99,y+.42,palette[type],'#674b3c','#573d33');
      bg.globalAlpha=hash*.009;
      face(bg,p.points,'#141312');
      bg.globalAlpha=1;
      if (type==='brush') {
        for(let i=0;i<4;i++) {
          const [px,py]=project(x+Math.sin(i*3)*.26,.15+i*.08,z+Math.cos(i*3)*.27);
          face(bg,[[px-3,py+3],[px+1,py-5],[px+6,py+2],[px+1,py+6]],i%2?'#779b58':'#3d5b38');
        }
      }
    }
    for (const [x,z] of [[2,7],[4,14],[14,3]]) {
      for(let i=0;i<4;i++) prism(bg,x+i*.16-.25,z+i*.11,.02,.14,.16,.18+i*.08,'#92efad','#458a6a','#58c194');
    }
    if(night) {
      bg.fillStyle='#0a275660';
      bg.fillRect(0,0,width,height);
    }
  }
  function render(s) {
    prepare(s.phase==='night');
    ctx.drawImage(background,0,0,width,height);
    if(hovered) {
      const tile=cells.find(p=>p.x===hovered.x&&p.z===hovered.z);
      if (tile) face(ctx,tile.points,'#9bffc37a');
    }
    const actors=[{...CENTER,kind:'base'},...s.towers.map(p=>({...p,kind:'tower'})),...s.enemies,
      ...s.samples.filter(p=>!p.collected).map(p=>({...p,kind:'sample'}))];
    if(s.samples.length&&s.rover.hp) actors.push({...s.rover,kind:'rover'});
    actors.sort((a,b)=>project(a.x,0,a.z)[1]-project(b.x,0,b.z)[1]);
    for (const p of actors) {
      const {x,z}=p,y=elevation(s.chapter,p);
      if(p.kind==='base') {
        prism(ctx,x,z,y,2.6,2.45,.14,'#657e77','#2a3b3a','#374947');
        prism(ctx,x,z,y+.14,1.7,1.65,1.1,'#a0b6a4','#556661','#36494d');
        prism(ctx,x,z+.82,y+.48,.61,.14,.21,'#8cf6bb','#4e9a72','#558e77');
        prism(ctx,x+.38,z-.27,y+1.22,.13,.13,.52,'#9cdda7','#536a61','#576d68');
      } else if(p.kind==='tower') {
        prism(ctx,x,z,y,.73,.73,.17,'#70887d','#33423f','#45534a');
        prism(ctx,x,z,y+.17,.43,.46,.43,p.type==='gun'?'#8cf6bb':'#97b5ff','#435451','#526469');
        prism(ctx,x,z+.25,y+.39,.11,.45,.13,'#6a8076','#252d2b','#30413f');
      } else if(p.kind==='sample'||p.kind==='rover') {
        prism(ctx,x,z,y,.45,.46,.49,p.kind==='sample'?'#d3acff':'#dab86b','#635b64','#755b88');
      } else {
        const size=p.kind==='boss'?1.5:.74;
        const [cx,cy]=project(x,y+.16,z);
        const step=Math.sin(performance.now()*.024+p.id)*2;
        ctx.strokeStyle='#392822';
        ctx.lineWidth=2.4;
        for(const side of [-1,1]) for(let leg=-1;leg<=1;leg++) {
          ctx.beginPath();ctx.moveTo(cx,cy+leg*4);ctx.lineTo(cx+side*(8*size),cy+leg*5+step*side);ctx.stroke();
        }
        prism(ctx,x,z,y+.09,.55*size,.66*size,.37*size,'#'+p.color.toString(16).padStart(6,'0'),'#772d35','#47282e');
      }
    }
    for (const shot of s.shots) {
      const a=project(shot.from.x,elevation(chapter,shot.from)+.45,shot.from.z);
      const b=project(shot.to.x+(shot.hit?0:.5),elevation(chapter,shot.to)+.28,shot.to.z);
      ctx.strokeStyle='#'+shot.color.toString(16).padStart(6,'0');
      ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    }
  }
  return {element,render,
    reset(s){chapter=s.chapter;hovered=null;cachedKey='';},
    hover(p){hovered=p;},
    camera(){mode=(mode+1)%3;return ['사선','탑다운','측면'][mode];},
    pick(event){
      const rect=element.getBoundingClientRect();
      const x=event.clientX-rect.left,z=event.clientY-rect.top;
      for(let i=cells.length-1;i>=0;i--) {
        const cell=cells[i];
        const inside=cell.points.every(([a,b],j)=>{
          const [c,d]=cell.points[(j+1)%4];
          return (c-a)*(z-b)-(d-b)*(x-a)>=0;
        });
        if(inside) return {x:cell.x,z:cell.z};
      }
      return null;
    },
  };
}
