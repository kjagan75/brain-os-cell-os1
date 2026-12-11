import { makeRandom } from './world.mjs';

export const SENSOR_COUNT=16;
export const LATENT_COUNT=3;
const clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v));
function gaussian(rng){const a=Math.max(rng(),1e-12),b=rng();return Math.sqrt(-2*Math.log(a))*Math.cos(2*Math.PI*b)}
function makeMixing(seed=991){
  const r=makeRandom(seed),m=Array.from({length:SENSOR_COUNT},()=>Array.from({length:LATENT_COUNT},()=>r()*2-1));
  for(let j=0;j<LATENT_COUNT;j++){let norm=Math.sqrt(m.reduce((s,row)=>s+row[j]**2,0));for(let i=0;i<SENSOR_COUNT;i++)m[i][j]/=norm}
  return m;
}
export const SENSOR_MIXING=makeMixing();
export function observe(z,rng,noise=.006){return SENSOR_MIXING.map(row=>row.reduce((s,v,j)=>s+v*z[j],0)+noise*gaussian(rng))}
function step(z,u,rng,noise=.003){
  return [
    clamp(.72*z[0]+.18*u[0]+.08*z[1]*z[2]+noise*gaussian(rng)),
    clamp(.60*z[1]-.12*u[1]+.06*z[0]*z[0]+noise*gaussian(rng)),
    clamp(.68*z[2]+.10*u[2]-.07*z[0]*z[1]+noise*gaussian(rng))
  ];
}
export function generateRepresentationWorld({seed=1,steps=600,noise=.006}={}){
  const rng=makeRandom(seed),rows=[];let z=[rng()-.5,rng()-.5,rng()-.5];
  for(let t=0;t<steps;t++){
    const u=[rng()*2-1,rng()*2-1,rng()*2-1],x=observe(z,rng,noise),next=step(z,u,rng);
    const y=observe(next,rng,noise);
    rows.push({x,u,y,zNext:next});
    z=next;
  }
  return rows;
}
