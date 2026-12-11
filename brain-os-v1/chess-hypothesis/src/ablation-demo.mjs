import { runAblation } from './ablation.mjs';
const r=runAblation();
console.log(JSON.stringify({...r,rows:r.rows.map(({variant,label,meanHeldOutReward,heldOutOptimalRate})=>({variant,label,meanHeldOutReward:+meanHeldOutReward.toFixed(3),heldOutOptimalRate:+heldOutOptimalRate.toFixed(3)}))},null,2));