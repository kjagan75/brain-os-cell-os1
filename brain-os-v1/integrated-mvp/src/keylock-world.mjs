export const ACTIONS = Object.freeze(["up","right","down","left"]);
const DELTA = Object.freeze({up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]});
const keyOf=(x,y)=>x+","+y;
const mod=(n,m)=>((n%m)+m)%m;

export function createKeyLockWorld(seed=1) {
  const worldSeed=Math.trunc(seed),worldId="keylock-"+worldSeed,width=5,height=5;
  const doorY=mod(worldSeed,5),startY=mod(worldSeed*2+1,5),keyY=mod(worldSeed*3+2,5);
  const start=[0,startY],key=[2,keyY],door=[3,doorY],goal=[4,doorY];
  // The full barrier makes the locked door mandatory. Its row and the key/start
  // rows vary by seed, giving held-out combinations rather than two fixed layouts.
  const walls=new Set(Array.from({length:height},(_,y)=>[3,y]).filter(([x,y])=>y!==doorY).map(([x,y])=>keyOf(x,y)));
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
