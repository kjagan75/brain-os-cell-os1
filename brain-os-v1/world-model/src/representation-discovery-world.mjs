const SENSOR_COUNT=8;
function rng(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}
export function createEnvironment(mapSeed,gamma=.85,streamSeed=mapSeed){
 const mapRandom=rng(mapSeed),random=rng(streamSeed);
 const mixing=Array.from({length:SENSOR_COUNT},()=>[.45+mapRandom()*1.1,(mapRandom()-.5)*2.2]);
 return {
  sample(actionMode='joint'){
   const p=random()*2-1,q=random()*2-1;
   let a0=0,a1=0;
   if(actionMode==='isolated'){
    const channel=random()<.5?0:1,amp=(random()*2-1)*.8;
    if(channel===0)a0=amp;else a1=amp;
   } else if(actionMode==='joint'){a0=(random()*2-1)*.8;a1=(random()*2-1)*.8;}
   const x=mixing.map(([m0,m1])=>m0*p+m1*q+(random()-.5)*.018);
   const y=.15+.35*p-.22*q+.12*a0+.18*a1+gamma*(p+a0)*(q+a1)+(random()-.5)*.012;
   return {x,action:[a0,a1],y};
  }
 };
}
export function generateRows({seed,count,gamma=.85,actionMode='joint',mapSeed=seed}){
 const env=createEnvironment(mapSeed,gamma,seed),rows=[];
 for(let i=0;i<count;i++)rows.push(env.sample(actionMode));
 return rows;
}
export {SENSOR_COUNT};
