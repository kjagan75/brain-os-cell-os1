export const ACTIONS = Object.freeze(["up","right","down","left"]);
const DELTA = Object.freeze({up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]});
const keyOf=(x,y)=>x+","+y;
const mod=(n,m)=>((n%m)+m)%m;

// Mulberry32-style integer mixer: derive independent deterministic coordinates
// from the full seed instead of reducing every seed to seed % gridHeight.
const hash32=value=>{
  let t=(value+0x6D2B79F5)>>>0;
  t=Math.imul(t^(t>>>15),t|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return (t^(t>>>14))>>>0;
};
const rowFor=(seed,salt)=>hash32((seed+Math.imul(salt,0x9E3779B9))>>>0)%7;

export function createKeyLockWorld(seed=1) {
  const worldSeed=Math.trunc(seed),worldId="keylock-"+worldSeed,width=5,height=7;
  const startY=rowFor(worldSeed,0),keyY=rowFor(worldSeed,1),doorY=rowFor(worldSeed,2);
  const start=[0,startY],key=[2,keyY],door=[3,doorY],goal=[4,doorY];
  // The vertical barrier makes the door mandatory. Seven rows and independently
  // mixed coordinates provide a much larger layout family than seed modulo 5.
  const walls=new Set(Array.from({length:height},(_,y)=>[3,y])
    .filter(([,y])=>y!==doorY).map(([x,y])=>keyOf(x,y)));
  let position=[...start],hasKey=false,steps=0;
  const tileAt=(x,y)=>{
    if(x<0||y<0||x>=width||y>=height||walls.has(keyOf(x,y)))return "wall";
    if(x===key[0]&&y===key[1])return "key";
    if(x===door[0]&&y===door[1])return "door";
    if(x===goal[0]&&y===goal[1])return "goal";
    return "floor";
  };
  const observe=()=>{
    const visible=[];
    for(const [dx,dy] of [[0,0],[0,-1],[1,0],[0,1],[-1,0]]){
      const x=position[0]+dx,y=position[1]+dy;
      visible.push({x,y,type:tileAt(x,y)});
    }
    return {worldId,worldSeed,position:[...position],hasKey,goal:[...goal],visible};
  };
  return {
    seed:worldSeed,layout:{start:[...start],key:[...key],door:[...door],goal:[...goal]},
    observe,
    step(action){
      if(!ACTIONS.includes(action))throw new RangeError("unknown action");
      const [dx,dy]=DELTA[action],next=[position[0]+dx,position[1]+dy],tile=tileAt(...next);
      if(tile!=="wall"&&(tile!=="door"||hasKey))position=next;
      if(position[0]===key[0]&&position[1]===key[1])hasKey=true;
      steps++;
      return {observation:observe(),reward:position[0]===goal[0]&&position[1]===goal[1]&&hasKey?1:0,
        done:position[0]===goal[0]&&position[1]===goal[1]&&hasKey,steps};
    },
    get steps(){return steps;}
  };
}
