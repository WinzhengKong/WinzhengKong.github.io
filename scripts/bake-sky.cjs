// Bake the sky and plasma textures with Node.js and cwebp. No network assets.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const tmp = require('node:os').tmpdir();
let seed = 183359;
const random = () => (seed = Math.imul(seed,1664525)+1013904223>>>0) / 4294967296;
const table = Float32Array.from({length:65536}, () => random()*2-1);
const mix = (a,b,t) => a+(b-a)*t;
const clamp = n => Math.min(1,Math.max(0,n));
function noise(x,y) {
  const i=Math.floor(x), j=Math.floor(y);
  const a=(i&255)|((j&255)<<8), b=((i+1)&255)|((j&255)<<8);
  x-=i; y-=j;
  return mix(mix(table[a],table[b],x*x*(3-2*x)),
    mix(table[(a+256)&65535],table[(b+256)&65535],x*x*(3-2*x)),y*y*(3-2*y));
}
function fbm(x,y,n=7,fall=.55) {
  let v=0, a=.54;
  for(let i=0;i<n;i++){
    v+=a*noise(x,y);
    const u=x;
    x=1.66*x+1.19*y+22.6; y=1.66*y-1.19*u+39.2;
    a*=fall;
  }
  return v;
}
const {deflateSync,crc32} = require('node:zlib');
function chunk(type,data) {
  const out=Buffer.alloc(12+data.length);
  out.writeUInt32BE(data.length);
  out.write(type,4);
  data.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
function bake(name,w,h,shader,quality=93) {
  const head=Buffer.alloc(13);
  head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=2;
  const pixels=new Uint8ClampedArray((w*3+1)*h);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const value=shader((i+.5)/w,(j+.5)/h);
    pixels.set(value,3*(j*w+i)+j+1);
  }
  const dir=fs.mkdtempSync(path.join(tmp,'galaxy-'));
  const file=path.join(dir,name+'.png');
  fs.writeFileSync(file, Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]));
  execFileSync('cwebp',['-quiet','-sharp_yuv','-q',String(quality),file,'-o',path.join(__dirname,'../images',name+'.webp')]);
  fs.unlinkSync(file);
  fs.rmdirSync(dir);
}
function nebula(u,v) {
  const x=u*8.8+32, y=v*4.3+18;
  const warp=fbm(x*.7,y*.7,6);
  const haze=fbm(x+warp,y+warp,8,.64);
  const grain=fbm(x*4.2+3*haze,y*4.2+3*warp,7,.65);
  const dy=v-.97+u*.93+warp*.23+haze*.085;
  const density=Math.exp(-dy*dy*17);
  const core=Math.exp(-dy*dy*75);
  const smoke=clamp(.42+1.05*haze+grain*.59);
  const dust=clamp(.45+fbm(x*1.5+grain*.58,y*2.8+haze*.85,9,.63)+grain*.21);
  const clear=1-.91*clamp(2.9*(dust-.35))*core;
  const edge=.5+.5*Math.abs(u*2-1);
  const a=density*edge*(.04+smoke*smoke)*clear;
  const b=core*edge*clamp(.77+grain*.7)*clear;
  const gold=core*edge*clamp(1-u*1.5)*(.58+.64*grain)*clear;
  const points=random()**18*(.4+2.9*b)*18;
  const g=(random()-.5)*4+points;
  return [3+g+15*a+37*b+87*gold,8+g+38*a+58*b+32*gold,19+g+73*a+76*b+6*gold];
}
function plasma(u,v) {
  const x=(u-.5)*5.6, y=(v-.5)*5.6;
  const r=Math.hypot(x,y), a=Math.atan2(y,x);
  const f=fbm(x*5+1,y*5,7,.63);
  const h=fbm(x*13+f*2,y*13+f*3,6,.68);
  if(r<1) {
    const cells=fbm(x*31+h*2,y*31+h*2,5,.63);
    const heat=clamp(.67+f*.52+h*.45+cells*.47+random()*.17-r*r*.27);
    const filaments=Math.exp(-Math.abs(h+.36*f)*13);
    return [252+heat*3,104+145*heat+55*filaments,21+139*heat*heat+75*filaments];
  }
  const d=r-1;
  const jets=fbm(30*Math.cos(a)+d*3,30*Math.sin(a),5);
  const stream=.66+jets*.8+f*.32+h*.55;
  const corona=Math.exp(-d*12)*Math.max(.12,stream)*1.7+Math.exp(-d*3.8)*.37;
  let arc=0;
  for(const [ax,ay,s] of [[-.74,-.62,.22],[.98,-.05,.115],[.52,.83,.21],[-.29,.91,.16],[.34,-.89,.13]]) {
    const rr=Math.abs(Math.hypot(x-ax,y-ay)+.045*f+.024*h-s);
    arc+=Math.exp(-rr*27)*(.8+1.5*h);
  }
  return [240*corona+178*arc,90*corona+91*arc,18*corona+32*arc];
}
if (require.main === module) {
  bake('stellar-dust',2048,1024,nebula);
  bake('stellar-core',768,768,plasma);
}
module.exports = {bake, noise, fbm, clamp, random};
