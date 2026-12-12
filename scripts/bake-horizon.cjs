// Generate the horizon for the homepage. Run with Node.js and cwebp.
const {bake, fbm, noise, clamp, random} = require('./bake-sky.cjs');
const {abs, exp, hypot, pow} = Math;
const sq = x => x*x;
const gauss = x => exp(-x*x);
const R = 2440, cx = 1060, cy = R+90;

// Compress the clouds toward the horizon in spherical coordinates.
function surface(x, y, distance, light) {
  const depth = Math.acos(1 - distance/R);
  const u = Math.atan2(x-cx,cy-y)*27, v = depth*24;
  const jet = fbm(.57*u, .46*v+30, 5);
  const swirl = fbm(.6*u+jet, .6*v-jet, 6);
  const s = u+swirl*.88, t = v+.58*jet;
  const body = fbm(s*1.45, t*1.7, 8, .63);
  const wind = fbm(s*4.5+body, t*6+jet, 7, .63);
  const cloud = clamp(.29 + body*.84 + swirl*.56 + wind*.44 +
    .38*fbm(s*23+body*3, t*28+wind*2, 5, .61));
  const shadow = clamp(.75+wind-body*.28);
  const thick = cloud*cloud*(.55+shadow);
  const water = clamp(.5+1.9*fbm(.48*u,.5*v,8,.58));
  const sun = exp(-distance*.022)*light;
  const glint = water * pow(light,5)*exp(-distance*.026)*(1-cloud);
  const sky = exp(-distance*.013);
  const albedo = (.5+thick*1.7+water*.13) * sky;
  // Tiny concentrations of light along the night-side coasts.
  const towns = fbm(s*2+8,t*2,6,.65)+.51*fbm(16*u,17*v,5);
  const cities = clamp((towns-.29)*5)*clamp(distance/44)*
    (1-cloud)*(1-water)*pow(random(),4)*(1-sun);
  const gold = 100*sun*(thick*2+water*.18) + 190*glint;
  return [
    11*albedo+gold+300*cities,
    54*albedo+.72*gold+159*cities,
    105*albedo+.52*gold+62*cities
  ];
}

function horizon(u,v) {
  const x=u*1600, y=v*460;
  const d=R-hypot(x-cx,y-cy);
  const dx=x-1160;
  const light=gauss(dx/254);
  const dawn=.48*gauss(dx/490)+.52*u;
  const fog=clamp((y-138)/325);
  let r=16+42*dawn, g=35+54*dawn, b=63+72*dawn;
  if(d>0) {
    const [a,c,e]=surface(x,y,d,light);
    r+=a*.6; g+=c*.64; b+=e*.65;
  } else {
    const layer=fbm(x/189,y/178,7,.62);
    const dust=fbm(x/100+1.2*layer,y/92+layer,8,.64);
    const clouds=gauss((y-213+.81*x+80*layer)/134)*sq(clamp(.45+dust+layer));
    const stars=pow(random(),32)*(11+clouds*90) + pow(random(),1350)*104;
    r+=47*clouds+stars;g+=65*clouds+stars;b+=85*clouds+stars;
  }
  // The sun is still below the horizon. Only the upper atmosphere catches
  // the amber light, leaving the surface and its clouds in blue shadow.
  const air=abs(d);
  const blue=(exp(-air/6)*.78+exp(-air/23)*.45)*(1-.93*light);
  const glow=gauss(dx/350)*exp(-air/(d>0?5:44));
  const band=light*exp(-air/(d>0?3:10));
  const rim=exp(-air/1.9);
  const grain=(random()-.5)*3;
  // A smooth shoulder compresses highlights instead of clipping to white.
  function develop(value) {
    return (value<165 ? value : 165 + 81*(1-exp((165-value)/81))) + grain;
  }
  return [
    develop(r+50*blue+114*glow+118*band+112*rim+fog*40),
    develop(g+110*blue+52*glow+66*band+89*rim+fog*46),
    develop(b+143*blue+5*glow+12*band+62*rim+fog*50)
  ];
}
bake('orbital-dawn',3200,920,horizon,88);
