const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.sqrt(dot(a,a));
function identity(n){return Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0))}
function jacobiEigen(matrix){
  const a=matrix.map(r=>r.slice()),v=identity(a.length),n=a.length;
  for(let iter=0;iter<100*n*n;iter++){
    let p=0,q=1,max=0;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(a[i][j])>max){max=Math.abs(a[i][j]);p=i;q=j}
    if(max<1e-11)break;
    const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(angle),s=Math.sin(angle);
    const app=c*c*a[p][p]-2*s*c*a[p][q]+s*s*a[q][q],aqq=s*s*a[p][p]+2*s*c*a[p][q]+c*c*a[q][q];
    for(let k=0;k<n;k++)if(k!==p&&k!==q){const akp=a[k][p],akq=a[k][q];a[k][p]=a[p][k]=c*akp-s*akq;a[k][q]=a[q][k]=s*akp+c*akq}
    a[p][p]=app;a[q][q]=aqq;a[p][q]=a[q][p]=0;
    for(let k=0;k<n;k++){const vkp=v[k][p],vkq=v[k][q];v[k][p]=c*vkp-s*vkq;v[k][q]=s*vkp+c*vkq}
  }
  return a.map((r,i)=>({value:r[i],vector:v.map(row=>row[i])})).sort((a,b)=>b.value-a.value);
}
export function fitUnsupervisedPca(rows,{energy=.97,maxComponents=8}={}){
  if(!rows.length)throw new Error('PCA requires experience rows');
  const n=rows[0].x.length,mean=Array(n).fill(0);
  for(const row of rows)for(let i=0;i<n;i++)mean[i]+=row.x[i]/rows.length;
  const cov=Array.from({length:n},()=>Array(n).fill(0));
  for(const row of rows){const d=row.x.map((v,i)=>v-mean[i]);for(let i=0;i<n;i++)for(let j=0;j<n;j++)cov[i][j]+=d[i]*d[j]/rows.length}
  const eig=jacobiEigen(cov),total=eig.reduce((s,e)=>s+Math.max(0,e.value),0);
  let k=0,explained=0;while(k<Math.min(maxComponents,n)&&explained<energy){explained+=Math.max(0,eig[k].value)/total;k++}
  const components=eig.slice(0,k).map(e=>e.vector);
  return {mean,components,eigenvalues:eig.map(e=>e.value),explainedVariance:explained,transform(x){const d=x.map((v,i)=>v-mean[i]);return components.map(c=>dot(c,d))},reconstruct(x){const scores=this.transform(x),out=mean.slice();for(let j=0;j<components.length;j++)for(let i=0;i<n;i++)out[i]+=components[j][i]*scores[j];return out},componentCount:k};
}
export function makeRandomProjection(inputSize,outputSize,seed=123,mean=Array(inputSize).fill(0)){
  let state=seed>>>0;const rand=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296};
  const cols=[];
  while(cols.length<outputSize){let v=Array.from({length:inputSize},()=>rand()*2-1);for(const c of cols){const d=dot(v,c);v=v.map((x,i)=>x-d*c[i])}const n=norm(v);if(n>1e-8)cols.push(v.map(x=>x/n))}
  return {transform(x){const centered=x.map((v,i)=>v-mean[i]);return cols.map(c=>dot(c,centered))},reconstruct(scores){const out=mean.slice();for(let j=0;j<cols.length;j++)for(let i=0;i<inputSize;i++)out[i]+=cols[j][i]*scores[j];return out},componentCount:cols.length};
}
export class MultiOutputLinear{
  constructor(inputSize,outputSize,rate=.035){this.inputSize=inputSize+1;this.outputSize=outputSize;this.rate=rate;this.weights=Array.from({length:outputSize},()=>Array(this.inputSize).fill(0))}
  predict(x){const f=[...x,1];return this.weights.map(w=>dot(w,f))}
  fit(rows,featureFn,epochs=80){for(let epoch=0;epoch<epochs;epoch++)for(const row of rows){const action=Array.isArray(row.u)?row.u:[row.u],f=[...featureFn(row.x,row.u),...action,1],p=this.weights.map(w=>dot(w,f));for(let o=0;o<this.outputSize;o++){const e=row.y[o]-p[o],scale=this.rate*e/(1+dot(f,f));for(let j=0;j<f.length;j++)this.weights[o][j]+=scale*f[j]}}return this}
  predictRow(x,u,featureFn){return this.predict([...featureFn(x),...(Array.isArray(u)?u:[u])])}
  get parameterCount(){return this.outputSize*this.inputSize}
}
export function reconstructionMse(model,rows){let sum=0,count=0;for(const r of rows){const p=model.reconstruct(r.x);for(let i=0;i<p.length;i++){sum+=(p[i]-r.x[i])**2;count++}}return sum/count}
export function evaluateRepresentationPredictor(model,featureFn,rows){let absolute=0,squared=0,count=0;for(const r of rows){const p=model.predictRow(r.x,r.u,featureFn);for(let i=0;i<p.length;i++){const e=p[i]-r.y[i];absolute+=Math.abs(e);squared+=e*e;count++}}return {mae:absolute/count,rmse:Math.sqrt(squared/count),values:count}}
