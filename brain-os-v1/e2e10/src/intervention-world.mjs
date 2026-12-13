import { normal } from "./rng.mjs";

// One explicitly assigned dose intervention. Hidden variables remain simulator-internal.
// E2E-10's +/-1 actions remain unchanged; E2E-10.3 adds the neutral dose 0 as a candidate.
export function observeInterventionAtX(rng, world, x, condition) {
  if (x !== -1 && x !== 0 && x !== 1) throw new RangeError("Intervention x must be -1, 0, or +1");
  const u=normal(rng), ey=normal(rng)*0.35;
  let y;
  if(world==="DIRECT") y=1.2*x+ey;
  else if(world==="LATENT_CONFOUNDING") y=1.2*u+ey;
  else if(world==="HIDDEN_MEDIATION") {
    const h=0.8*x+normal(rng)*0.2;
    y=1.2*h+ey;
  } else throw new RangeError("Unknown world");
  const missingY=condition.missingness==="mcar"
    ? rng()<condition.rate
    : rng()<condition.rate*(Math.abs(y)>1.0?1:0.25);
  return {x,y:missingY?null:y,requestedX:x,intervention:true};
}
