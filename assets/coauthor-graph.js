'use strict';

// A perspective camera looking at tilted circular orbits. One sphere per coauthor.
function createCoauthorGraph(canvas, people, papersByName, onSelect) {
  const ctx = canvas.getContext('2d');
  const sky = document.createElement('canvas');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const play = document.getElementById('rotate');
  const tau = Math.PI * 2;
  const colors = ['#8daaff', '#4bd8cc', '#50baff'];
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const pointers = new Map();
  let w, h, pixelRatio, scale, pitch, yaw, zoom, clock, last, frame;
  let visible = false, running = !motion.matches, selected = -1, hovered = -1;
  let ownerName, drag, matches, projected = [], star, hovering = false;

  // Put frequent coauthors in the inner orbits. Extra names get additional orbits.
  const orbits = [];
  let first = 0;
  for (const [i, slots] of [2, 4, 7, 11, 14].entries()) {
    if (first >= people.length) break;
    orbits.push({ first, size: Math.min(slots, people.length-first), radius: .237 + i*.18,
      phase: [.45, 1.18, .4, .08, .56][i], tilt: [.08, -.05, .04, -.055, .028][i] });
    first += slots;
  }
  while (first < people.length) {
    const size = Math.min(16, people.length - first);
    orbits.push({ first, size, radius: orbits.at(-1).radius+.16, phase: first, tilt: .04 });
    first += size;
  }
  const outer = orbits.at(-1).radius;
  const nodes = orbits.flatMap((orbit, ring) => Array.from({ length: orbit.size }, (_, i) => {
    const id = orbit.first+i;
    const count = papersByName.get(people[id]).length;
    return { id, count, orbit, ring, phase: orbit.phase+tau*i/orbit.size, color: colors[Math.min(count,3)-1] };
  }));

  function makeSky() {
    sky.width = canvas.width;
    sky.height = canvas.height;
    const bg = sky.getContext('2d');
    bg.scale(pixelRatio, pixelRatio);
    bg.fillStyle = '#040d21';
    bg.fillRect(0,0,w,h);
    let seed = 71;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const haze = (x,y,r,color) => {
      const gradient = bg.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,color);
      gradient.addColorStop(1,'transparent');
      bg.fillStyle = gradient;
      bg.fillRect(x-r,y-r,2*r,2*r);
    };
    bg.globalCompositeOperation = 'lighter';
    haze(w*.38,h*.46,w*.57,'#0a2149');
    haze(w*.82,h*.26,w*.35,'#092747');
    for (let i=0;i<125;i++) {
      const x=random()*w;
      const y=h*(.82-.7*x/w+(random()+random()-1)*.46);
      haze(x,y,h*(.04+.32*random()),i%2 ? '#294ca11a' : '#3154a216');
    }
    for (let i=0;i<w*h/330;i++) {
      const x=random()*w, y=random()*h, size=.22+.82*random()**4;
      bg.fillStyle = 'rgba(205,231,255,'+(.12+.72*random()**2)+')';
      bg.beginPath(); bg.arc(x,y,size,0,tau); bg.fill();
      if (size>.98) haze(x,y,4,'#739fff66');
    }
  }

  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    if (w && (w < 640) !== (canvas.clientWidth < 640)) {
      pitch = canvas.clientWidth < 640 ? 1.02 : .41;
    }
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    pixelRatio = Math.min(2, devicePixelRatio);
    canvas.width = w*pixelRatio;
    canvas.height = h*pixelRatio;
    ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    makeSky();
    invalidate();
  }

  function project(orbit, angle) {
    const r = orbit.radius/outer;
    const x = r*Math.cos(angle);
    const radial = r*Math.sin(angle);
    // Inclination varies by orbit. Rotate about the world Y axis, then the camera X axis.
    const y = radial*Math.sin(orbit.tilt);
    const z = radial*Math.cos(orbit.tilt);
    const side = x*Math.cos(yaw) - z*Math.sin(yaw);
    const forward = x*Math.sin(yaw) + z*Math.cos(yaw);
    const depth = forward*Math.cos(pitch) - y*Math.sin(pitch);
    const perspective = 4.6/(4.6-depth);
    return {
      x:w/2+scale*side*perspective,
      y:h*.455+scale*(y*Math.cos(pitch)+forward*Math.sin(pitch))*perspective,
      depth, perspective
    };
  }

  function glow(x,y,r,color) {
    const g = ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);
    g.addColorStop(1,color.slice(0,7)+'00');
    ctx.fillStyle=g;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function circle(x,y,r,fill) {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(x,y,r,0,tau); ctx.fill();
  }
  function drawSun() {
    const {x,y,r} = star;
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    glow(x,y,r*5.6,'#ff7b1239');
    glow(x,y,r*2.6,'#ff871898');
    glow(x,y,r*1.42,'#ffbd42ff');
    ctx.translate(x,y);
    ctx.rotate(clock*.024);
    for (let i=0;i<110;i++) {
      const length = r*(1.14+.24*Math.sin(i*71)**8+.1*Math.cos(i*17+clock));
      ctx.rotate(tau/110);
      ctx.strokeStyle='#ffb84e47';ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(0,r*.88);ctx.lineTo(0,length);ctx.stroke();
    }
    ctx.restore();
    const g=ctx.createRadialGradient(x-r*.2,y-r*.2,r*.2,x,y,r);
    g.addColorStop(0,'#ffffee');g.addColorStop(.7,'#ffe496');g.addColorStop(1,'#ffa32f');
    circle(x,y,r,g);
  }

  function drawPlanet(p, focus, related) {
    const {x,y,r,color,id}=p;
    const angle=Math.atan2(star.y-y,star.x-x);
    const dx=Math.cos(angle), dy=Math.sin(angle);
    const lit=id===focus;
    ctx.save();
    if (matches && !matches.has(id) && !lit) ctx.globalAlpha=.22;
    else if (focus>=0 && !lit && !related.has(people[id])) ctx.globalAlpha=.46;
    glow(x,y,r*(lit?3.5:2.15),color+(lit?'b0':'63'));
    const shade=ctx.createRadialGradient(x+dx*r*.58,y+dy*r*.58,.1,x,y,r*1.1);
    shade.addColorStop(0,'#f2fbff');shade.addColorStop(.32,color);
    shade.addColorStop(.76,p.count===2?'#0e757e':p.count===1?'#3d56ad':'#176bca');
    shade.addColorStop(1,'#09183c');
    circle(x,y,r,shade);
    ctx.strokeStyle=color+'be';ctx.lineWidth=.8;ctx.stroke();
    if (lit || id===selected) {
      ctx.strokeStyle='#b4f6ff';ctx.lineWidth=1.4;
      for (let i=0;i<4;i++) {
        const start=i*tau/4+clock*.24;
        ctx.beginPath();ctx.arc(x,y,r+5,start,start+1.12);ctx.stroke();
      }
    } else if (related.has(people[id])) {
      ctx.strokeStyle=color+'a0';
      ctx.beginPath();ctx.arc(x,y,r+2.8,0,tau);ctx.stroke();
    }
    ctx.restore();
  }

  function drawLabels(focus) {
    const compact=w<640;
    const bounds=projected.map(p=>[p.x-p.r-2,p.y-p.r-2,p.x+p.r+2,p.y+p.r+2]);
    bounds.push([star.x-star.r-4,star.y-star.r-4,star.x+star.r+4,star.y+star.r+4]);
    function label(p,name,important,isSun=false) {
      const font=compact?12:14;
      ctx.font=(important?'650 ':'500 ')+font+'px "Segoe UI",Arial,sans-serif';
      const width=ctx.measureText(name).width;
      const offset=p.r+font+2;
      const spots=[[p.x,p.y+offset],[p.x,p.y-offset],[p.x+width/2+offset,p.y],[p.x-width/2-offset,p.y]];
      for (let i=0;i<spots.length;i++) {
        const x=clamp(spots[i][0],width/2+10,w-width/2-10);
        const y=clamp(spots[i][1],15,h-15);
        const box=[x-width/2-4,y-font*.66,x+width/2+4,y+font*.66];
        if (bounds.some(b=>box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1]) && (!important || i<3)) continue;
        bounds.push(box);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
        ctx.lineWidth=4;ctx.strokeStyle='#05122abf';ctx.strokeText(name,x,y);
        ctx.fillStyle=isSun?'#fff0ca':important?'#ffffff':'#c9e2ff';ctx.fillText(name,x,y);
        break;
      }
    }
    if (focus>=0) label(projected[focus],people[focus],true);
    label(star,ownerName,true,true);
    projected.forEach(p=>{
      if (p.id===focus || (matches && !matches.has(p.id))) return;
      if (matches || p.id<(compact?4:7) || p.id===selected)
        label(p,people[p.id],false);
    });
  }

  function paint() {
    const focus = hovered>=0 ? hovered : selected;
    const related = new Set(focus<0?[]:papersByName.get(people[focus]).flatMap(p=>p.people));
    scale = Math.min(w*.44,h*.395/Math.max(.35, Math.sin(pitch)))*zoom;
    const unit = clamp(w/960,.76,1)*Math.sqrt(zoom);
    star = {x:w*.5,y:h*.455,r:unit*24};
    ctx.drawImage(sky,0,0,w,h);
    for (const orbit of orbits) {
      const lit = nodes[focus]?.orbit === orbit;
      ctx.beginPath();
      for (let i=0;i<=160;i++) {
        const p = project(orbit,i*tau/160);
        if (i===0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
      }
      ctx.lineWidth=lit?1.45:1;
      ctx.strokeStyle=lit?'#68cfff94':'#88bfff4d';ctx.stroke();
    }
    projected=nodes.map(node=>{
      const pos=project(node.orbit,node.phase+clock*.055/(1+.36*node.ring));
      return {...node,...pos,r:(3+3.35*Math.sqrt(node.count))*unit*pos.perspective};
    });
    if (focus>=0) {
      const p=projected[focus];
      ctx.save();ctx.strokeStyle='#9ddcff9c';ctx.lineWidth=1.1;ctx.setLineDash([3,5]);
      ctx.beginPath();ctx.moveTo(star.x,star.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.restore();
    }
    const ordered=[...projected].sort((a,b)=>a.depth-b.depth);
    for (const p of ordered) if (p.depth<0) drawPlanet(p,focus,related);
    drawSun();
    for (const p of ordered) if (p.depth>=0) drawPlanet(p,focus,related);
    drawLabels(focus);
  }

  function invalidate() {
    if (!frame && visible && !document.hidden) frame=requestAnimationFrame(tick);
  }
  function tick(time) {
    frame=0;
    if (!visible || !w || !canvas.clientWidth) return;
    const moving=running && !pointers.size && !hovering && selected<0 && !matches;
    if (moving && last && time-last<31) { invalidate(); return; }
    if (moving) clock+=Math.min(.06,(time-last)/1000);
    last=time;
    paint();
    if (moving) invalidate();
  }
  function setRunning(value) {
    running=value;
    play.setAttribute('aria-pressed',running);
    if (running && (selected>=0 || matches)) onSelect(-1);
    invalidate();
  }
  function home() {
    yaw=0; pitch=canvas.clientWidth<640 ? 1.02 : .41; zoom=1; clock=0; last=0;
    hovered=-1;
    invalidate();
  }
  function changeZoom(ratio) {
    zoom=clamp(zoom*ratio,.7,2.3);
    invalidate();
  }
  function rotate(dx,dy) {
    yaw+=dx*.008;
    pitch=clamp(pitch+dy*.006,.18,1.52);
    invalidate();
  }
  function hit(event) {
    const rect=canvas.getBoundingClientRect();
    const x=event.clientX-rect.left, y=event.clientY-rect.top;
    let best=-1, distance=Infinity;
    projected.forEach(p=>{
      const d=Math.hypot(x-p.x,y-p.y);
      if (d<Math.max(p.r+5,event.pointerType==='touch'?19:11) && d<distance) {
        best=p.id;distance=d;
      }
    });
    return best;
  }
  function separation() {
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  }
  canvas.onpointerdown=e=>{
    if (e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    drag={ x:e.clientX,y:e.clientY,moved:pointers.size>1 };
    hovered=-1; canvas.style.cursor='grabbing';
  };
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId);
    if (prev) {
      const dist=pointers.size===2 ? separation() : 0;
      pointers.set(e.pointerId,e);
      if (dist) changeZoom(separation()/dist);
      else if (drag.moved || Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4) {
        drag.moved=true;
        rotate(e.clientX-prev.clientX,e.clientY-prev.clientY);
      }
    } else if (e.pointerType==='mouse') {
      hovered=hit(e);
      hovering=hovered>=0;
      canvas.style.cursor=hovering?'pointer':'grab';
      invalidate();
    }
  };
  canvas.onpointerup=e=>{
    if (!pointers.delete(e.pointerId)) return;
    if (!drag.moved && !pointers.size) {
      const i=hit(e);
      onSelect(selected===i?-1:i);
    }
    hovering=false;
    canvas.style.cursor='grab';invalidate();
  };
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);hovering=false;invalidate()};
  canvas.onpointerleave=()=>{hovered=-1;hovering=false;invalidate()};
  canvas.addEventListener('wheel',event=>{
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();changeZoom(Math.exp(-event.deltaY*.005));
  },{passive:false});
  canvas.onkeydown=e=>{
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      const step=e.key==='ArrowRight'?1:-1;
      onSelect((selected<0?(step>0?0:people.length-1):selected+step+people.length)%people.length);
    } else if (e.key==='ArrowUp') rotate(0,-18);
    else if (e.key==='ArrowDown') rotate(0,18);
    else if (e.key===' ') setRunning(!running);
    else if (e.key==='Escape') onSelect(-1);
    else return;
    e.preventDefault();
  };
  play.onclick=()=>setRunning(!running);
  document.getElementById('out').onclick=()=>changeZoom(.85);
  document.getElementById('in').onclick=()=>changeZoom(1/.85);
  document.getElementById('home-view').onclick=()=>{home();onSelect(-1);setRunning(!motion.matches)};
  motion.addEventListener('change',()=>{if(motion.matches)setRunning(false)});
  document.addEventListener('visibilitychange',invalidate);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;invalidate()}).observe(canvas);
  setRunning(running);
  return function update(name, index, results) {
    ownerName=name;
    if (!w) { home(); resize(); }
    selected=index;
    matches=results;
    if (index>=0 || matches) setRunning(false);
    if (index>=0) zoom=Math.min(zoom,1);
    invalidate();
  };
}
