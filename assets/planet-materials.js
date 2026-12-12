// Projected sphere materials. Texture and normals are cached; only lighting changes in orbit.
function createPlanetMaterials() {
  let seed = 223;
  const values = Float32Array.from({length: 16384}, () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  });
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = x => x*x*(3-2*x);
  const clamp = n => Math.max(0,Math.min(1,n));
  function noise(x,y) {
    const i=Math.floor(x), j=Math.floor(y);
    const a=(i&127)|((j&127)<<7), b=((i+1)&127)|((j&127)<<7);
    const u=smooth(x-i);
    return mix(mix(values[a],values[b],u),mix(values[(a+128)&16383],values[(b+128)&16383],u),smooth(y-j));
  }
  function field(x,y) {
    return .47*noise(x,y)+.27*noise(2.2*y,2.1*x)+.16*noise(x*5,y*5)+.1*noise(x*14,y*14);
  }
  function material(id,count) {
    const size = count>2 ? 104 : count===2 ? 68 : 46;
    const disc = document.createElement('canvas');
    disc.width=disc.height=size;
    const brush=disc.getContext('2d');
    const pixels=brush.createImageData(size,size);
    const normals=new Float32Array(size*size*4);
    const albedo=new Float32Array(normals.length);
    const icy = count===2;
    const gas = count>2 && id%2===0;
    const tilt = id===0 ? -.34 : Math.sin(id*86.4)*.63;
    const rim = icy ? [85,232,219] : count===1 ? [137,161,248] : [68,172,255];
    for (let i=0;i<size*size;i++) {
      const x=(i%size+.5)*2/size-1, y=(Math.floor(i/size)+.5)*2/size-1;
      const z2=1-x*x-y*y;
      if (z2<=0) continue;
      const z=Math.sqrt(z2), k=i*4;
      const u=x*Math.cos(tilt)+y*Math.sin(tilt);
      const v=y*Math.cos(tilt)-x*Math.sin(tilt);
      const s=Math.atan2(u,z)*3+id*17, t=Math.asin(v)*3+id*3;
      const n=field(s,t);
      const detail=field(s*4+2*n,t*4);
      let r,g,b;
      if (gas) {
        const band=t+.24*z+.1*n+.06*detail;
        const stripes=noise(band*7,id)+.46*Math.sin(band*8)+.2*noise(band*26,0);
        const haze=clamp(.12+stripes*.48+.36*n);
        r=28+158*haze; g=85+143*haze; b=152+91*haze;
      } else if (count>1) {
        const cloud=clamp((field(s*1.5+n,t*2+detail*2)-.48)*3.7);
        const land=clamp((n+.2*detail-.61)*24);
        const ice=clamp((Math.abs(v)+n*.24-.93)*12);
        const white=clamp(cloud*.96+ice);
        r=mix((icy?37:22)+land*95,226,white);
        g=mix((icy?122:78)+detail*35+land*27,237,white);
        b=mix((icy?135:152)+n*35-land*68,245,white);
      } else {
        const stone=clamp(.05+.84*n+detail*.44+.2*noise(s*18,t*18));
        const mineral=values[id]*42;
        r=(139+mineral)*stone; g=(162+mineral*.4)*stone; b=(207-mineral*.3)*stone;
      }
      normals.set([x,y,z,(1-z)**3],k);
      albedo.set([r,g,b],k);
      pixels.data[k+3]=255*clamp(z2*size*.35);
    }
    return {disc,brush,pixels,normals,albedo,rim};
  }

  const cache = new Map();
  return function shade(p) {
    if (!cache.has(p.id)) cache.set(p.id,material(p.id,p.count));
    const m=cache.get(p.id);
    const {disc,brush,pixels,normals,albedo,rim}=m;
    const [lx,ly,lz]=p.light;
    if (m.light && Math.abs(m.light[0]-lx)+Math.abs(m.light[1]-ly)+Math.abs(m.light[2]-lz)<.025)
      return disc;
    m.light=p.light;
    const data=pixels.data;
    for (let k=0;k<data.length;k+=4) {
      if (!data[k+3]) continue;
      const cosine=normals[k]*lx+normals[k+1]*ly+normals[k+2]*lz;
      const diffuse=Math.sqrt(Math.max(0,cosine+.095));
      const edge=normals[k+3]*(.31+1.15*diffuse);
      data[k]=albedo[k]*(.115+1.05*diffuse)+rim[0]*edge+3;
      data[k+1]=albedo[k+1]*(.17+.96*diffuse)+rim[1]*edge+5;
      data[k+2]=albedo[k+2]*(.24+.88*diffuse)+rim[2]*edge+10;
    }
    brush.putImageData(pixels,0,0);
    return disc;
  };
}
