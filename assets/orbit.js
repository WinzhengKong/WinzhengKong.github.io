// A faint constellation with one signal travelling towards the dawn.
// Match the coordinates of scripts/bake-horizon.cjs across viewport crops.
(() => {
  const canvas = document.querySelector('.starlight');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const width = 1600, height = 276;
  let seed = 732;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const stars = Array.from({length: 480}, () => {
    const x = random() * width;
    const edge = 2530 - Math.sqrt(2440**2 - (x - 1060)**2);
    return { x, y: random()*(edge-8), size: .56+random()**6*1.27,
      phase: random()*2*Math.PI, rate: .35+random()*.92 };
  });

  const nodes = [[116,139],[202,104],[313,126],[405,64],[540,96],[636,48],
    [761,72],[868,36],[966,57],[1118,82],[269,44],[425,153],[552,34],[714,22]];
  const route = new Path2D();
  function connect(path, indices) {
    path.moveTo(...nodes[indices[0]]);
    for (const i of indices.slice(1)) path.lineTo(...nodes[i]);
  }
  connect(route, [0,1,2,3,4,5,6,7,8,9]);
  const links = new Path2D();
  connect(links, [1,10,2,11,4,12,5,13,6]);
  connect(links, [10,3,12]);

  function paint(seconds) {
    ctx.clearRect(0,0,width,height);
    ctx.fillStyle = '#dcefff';
    for (const {x,y,size,phase,rate} of stars) {
      ctx.globalAlpha = (.64+.28*Math.sin(phase+seconds*rate))*Math.min(1, size*.61);
      ctx.fillRect(x,y,size,size);
    }
    ctx.globalAlpha = .16;
    ctx.strokeStyle = '#b0dbff';
    ctx.lineWidth = 1;
    ctx.stroke(links);
    ctx.globalAlpha = .28;
    ctx.stroke(route);
    ctx.globalAlpha = .8;
    for (const [x,y] of nodes) {
      ctx.beginPath();
      ctx.arc(x,y,1.65,0,2*Math.PI);
      ctx.fill();
    }
    if (reduce.matches) return;
    const t = (seconds%16)/12;
    if (t >= 1) return;
    ctx.save();
    ctx.globalAlpha = Math.min(t*9,1,(1-t)*7);
    ctx.setLineDash([16,1260]);
    ctx.lineDashOffset = -t*1100;
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#e9f8ff';
    ctx.shadowBlur = 5;
    ctx.shadowColor = '#92deff';
    ctx.stroke(route);
    ctx.restore();
  }

  let frame, last = 0, time = 0, visible = true;
  function animate(now) {
    if (!last || now-last >= 1000/24) {
      if (last) time += Math.min(now-last,100)/1000;
      last = now;
      paint(time);
    }
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (!visible || document.hidden) return;
    if (reduce.matches) paint(0);
    else frame = requestAnimationFrame(animate);
  }
  function resize() {
    canvas.width = Math.min(3200, Math.round(canvas.clientWidth*devicePixelRatio));
    canvas.height = Math.round(canvas.width*height/width);
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    paint(time);
  }
  resize();
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',sync);
  reduce.addEventListener('change',sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(canvas);
  }
  sync();
})();
