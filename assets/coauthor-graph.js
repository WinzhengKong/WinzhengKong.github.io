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
    orbits.push({ first, size: Math.min(slots, people.length-first), radius: .26 + i*.174,
      phase: [.45, 1.21, .61, .08, .65][i], tilt: [.09, .004, -.028, -.01, .01][i] });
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
    return { id, count, orbit, ring, phase: orbit.phase+tau*i/orbit.size + Math.sin(137.82*id)*.045, color: colors[Math.min(count,3)-1] };
  }));

  const shade = createPlanetMaterials();
  // A faint debris belt occupies the gap between the third and fourth tracks.
  const debris=Array.from({length: 960}, (_,i) => ({
    angle:i*2.399963,
    orbit:{radius:.71+.022*Math.cos(i*1.245)+.012*Math.cos(i*.76),tilt:.014*Math.sin(i*.98)},
    size:.4+.73*Math.sin(i*12.7)**6
  }));
  const dust = new Image();
  const core = new Image();
  dust.onload = () => { if (w) {makeSky(); invalidate();} };
  core.onload = invalidate;

  // Keep the large textures off the homepage and the paper reading view.
  function makeSky() {
    if (!dust.src) {
      dust.src = 'images/stellar-dust.webp';
      core.src = 'images/stellar-core.webp';
    }
    sky.width = canvas.width;
    sky.height = canvas.height;
    const bg = sky.getContext('2d');
    bg.scale(pixelRatio, pixelRatio);
    bg.fillStyle = '#030915';
    bg.fillRect(0,0,w,h);
    if (dust.naturalWidth) {
      const span=Math.max(2*h,w);
      bg.drawImage(dust,(w-span)/2,(h-span/2)/2,span,span/2);
    }
    let seed=39;
    const rand=()=>(seed=Math.imul(seed,16807)>>>0)/4294967296;
    bg.globalCompositeOperation='lighter';
    for(let i=0;i<w*h/115;i++) {
      const x=rand()*w, y=rand()*h, intensity=rand()**7;
      bg.globalAlpha=.15+.8*rand();
      bg.fillStyle=rand()>.8?'#ffe2bf':'#b9ddff';
      bg.beginPath();bg.arc(x,y,.21+.65*intensity,0,tau);bg.fill();
      if (intensity>.968) {
        const r=3+rand()*6;
        const light=bg.createRadialGradient(x,y,0,x,y,r);
        light.addColorStop(0,'#caeaffd9');
        light.addColorStop(.23,'#7aa9ff4a');
        light.addColorStop(1,'#409fff00');
        bg.fillStyle=light; bg.fillRect(x-r,y-r,r*2,r*2);
        if (i%3===0) {
          bg.fillStyle='#cce6ff61';bg.fillRect(x-r,y,r*2,.55);bg.fillRect(x,y-r,.55,r*2);
        }
      }
    }
    bg.globalAlpha=1;
    bg.globalCompositeOperation='source-over';
    const fade=bg.createLinearGradient(0,0,0,h);
    fade.addColorStop(0,'#040c1d'); fade.addColorStop(.19,'#040c1d00');
    fade.addColorStop(.82,'#040c1d00'); fade.addColorStop(1,'#040c1d');
    bg.fillStyle=fade;
    bg.fillRect(0,0,w,h);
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
    ctx.imageSmoothingQuality='high';
    makeSky();
    invalidate();
  }

  function project(orbit, angle, planet = false) {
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
    const vertical=y*Math.cos(pitch)+forward*Math.sin(pitch);
    // Direction from the planet to the star in camera space.
    const light=planet ? [-side/r, -vertical/r, -depth/r] : null;
    return {
      light,
      x:w/2+scale*side*perspective,
      y:h*.455+scale*vertical*perspective,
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
    ctx.translate(x,y);
    glow(0,0,r*6,'#ff6c091f');
    glow(0,0,r*2.6,'#ff740c46');
    ctx.save();
    ctx.scale(1,.028);
    glow(0,0,r*8,'#ffad4855');
    ctx.restore();
    ctx.rotate(clock*.018);
    if (core.naturalWidth) {
      ctx.globalCompositeOperation='screen';
      ctx.drawImage(core,-r*2.8,-r*2.8,r*5.6,r*5.6);
    } else {
      circle(0,0,r,'#ffca56');
    }
    ctx.restore();
  }

  // Draw the far arc under the sphere and the near arc over it.
  function rings(p, near) {
    const {x,y,r,id}=p;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(id===0 ? -.34 : .41);
    const angle=.24+.27*Math.sin(pitch);
    const a=near ? 0 : Math.PI;
    for (const [radius,width,opacity] of [[1.31,.11,.22],[1.48,.21,.72],[1.64,.06,.55],[1.79,.12,.42],[1.94,.025,.65]]) {
      ctx.beginPath();
      ctx.ellipse(0,0,r*radius,r*radius*angle,0,a,a+Math.PI);
      ctx.lineWidth=Math.max(.48,r*width*.5);
      ctx.strokeStyle='rgba(211,225,237,'+opacity*(near ? .78 : .49)+')';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlanet(p,focus,related) {
    const {x,y,r,color,id}=p;
    const lit=id===focus;
    const ringed=id===0 || id===4 || id===11;
    ctx.save();
    if (matches && !matches.has(id) && !lit) ctx.globalAlpha=.24;
    else if (focus>=0 && !lit && !related.has(people[id])) ctx.globalAlpha=.49;
    if (ringed) rings(p,false);
    if (lit) glow(x,y,r*2.6,color+'64');
    ctx.drawImage(shade(p),x-r,y-r,r*2,r*2);
    ctx.lineWidth=.75;
    ctx.strokeStyle=color+'5e';
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.stroke();
    if (ringed) rings(p,true);
    if (lit || id===selected) {
      ctx.strokeStyle='#adf0ff';ctx.lineWidth=1.2;
      for(let i=0;i<4;i++) {
        const start=(i+.32)*tau/4;
        ctx.beginPath();ctx.arc(x,y,r+6,start,start+.56);ctx.stroke();
      }
    } else if (related.has(people[id])) {
      ctx.strokeStyle=color+'82';
      ctx.beginPath();ctx.arc(x,y,r+2.8,0,tau);ctx.stroke();
    }
    ctx.restore();
  }

  function drawLabels(focus) {
    const compact=w<640;
    const bounds=projected.map(p=>{
      const rx=(p.id===0 || p.id===4 || p.id===11 ? 1.8 : 1)*p.r;
      return [p.x-rx-2,p.y-p.r-2,p.x+rx+2,p.y+p.r+2];
    });
    bounds.push([star.x-star.r-4,star.y-star.r-4,star.x+star.r+4,star.y+star.r+4]);
    function label(p,name,important,isSun=false) {
      const font=compact?11:13;
      ctx.font=(important?'650 ':'500 ')+font+'px "Segoe UI",Arial,sans-serif';
      const width=ctx.measureText(name).width;
      const offset=p.r+font+5;
      const direction=p.y<star.y ? -1 : 1;
      const spots=[[p.x,p.y+direction*offset],[p.x,p.y-direction*offset],
        [p.x+width/2+offset,p.y],[p.x-width/2-offset,p.y]];
      for (let i=0;i<spots.length;i++) {
        const x=clamp(spots[i][0],width/2+10,w-width/2-10);
        const y=clamp(spots[i][1],15,h-15);
        const box=[x-width/2-7,y-font*.7,x+width/2+7,y+font*.7];
        if (bounds.some(b=>box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1]) && (!important || i<3)) continue;
        bounds.push(box);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
        ctx.lineWidth=3;ctx.strokeStyle='#030817a6';ctx.strokeText(name,x,y);
        ctx.fillStyle=isSun?'#fff0ca':important?'#ffffff':'#c9e2ff';ctx.fillText(name,x,y);
        break;
      }
    }
    if (focus>=0) label(projected[focus],people[focus],true);
    label(star,ownerName,true,true);
    projected.forEach(p=>{
      if (p.id===focus || (matches && !matches.has(p.id))) return;
      if (matches || p.id<(compact?4:6) || p.id===selected)
        label(p,people[p.id],false);
    });
  }

  function paint() {
    const focus = hovered>=0 ? hovered : selected;
    const related = new Set(focus<0?[]:papersByName.get(people[focus]).flatMap(p=>p.people));
    scale = Math.min(w*.44,h*.395/Math.max(.35, Math.sin(pitch)))*zoom;
    const unit = clamp(w/960,.54,1)*Math.sqrt(zoom);
    star = {x:w*.5,y:h*.455,r:unit*(w<640?22:32)};
    ctx.drawImage(sky,0,0,w,h);
    if (w>=640) {
      ctx.fillStyle='#bdd6fa59';
      for (const rock of debris) {
        const pos=project(rock.orbit,rock.angle+clock*.014);
        const d=rock.size*pos.perspective*unit;
        ctx.fillRect(pos.x,pos.y,d,d);
      }
    }
    for (const orbit of orbits) {
      const lit = nodes[focus]?.orbit === orbit;
      ctx.beginPath();
      for (let i=0;i<=160;i++) {
        const p = project(orbit,i*tau/160);
        if (i===0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
      }
      ctx.lineWidth=lit?1.2:.85;
      ctx.strokeStyle=lit?'#88d9ff9a':'#9dc3ef36';ctx.stroke();
    }
    projected=nodes.map(node=>{
      const speed=.064*(orbits[0].radius/node.orbit.radius)**1.5;
      const pos=project(node.orbit,node.phase+clock*speed,true);
      const radius=3.1+6.1*Math.sqrt(node.count);
      const emphasis=node.id===selected ? 1.45 : 1;
      return {...node,...pos,r:radius*unit*pos.perspective*emphasis};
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
