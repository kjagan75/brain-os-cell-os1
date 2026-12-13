export const ACTIONS = Object.freeze(["up", "right", "down", "left"]);
const DELTA = Object.freeze({ up:[0,-1], right:[1,0], down:[0,1], left:[-1,0] });
const keyOf = (x,y) => x + "," + y;

export function createKeyLockWorld(seed = 1) {
  const variant = Math.abs(seed) % 2;
  const width = 5, height = 5;
  const start = variant ? [0,0] : [0,2];
  const key = variant ? [2,4] : [2,0];
  const door = variant ? [3,4] : [3,2];
  const goal = variant ? [4,4] : [4,2];
  const walls = new Set((variant
    ? [[1,0],[1,2],[1,4],[3,1]]
    : [[1,1],[1,3],[3,1],[3,3]]
  ).map(([x,y])=>keyOf(x,y)));
  let position = [...start], hasKey = false, steps = 0;
  const tileAt = (x,y) => {
    if (x<0 || y<0 || x>=width || y>=height || walls.has(keyOf(x,y))) return "wall";
    if (x===key[0] && y===key[1]) return hasKey ? "floor" : "key";
    if (x===door[0] && y===door[1]) return "door";
    if (x===goal[0] && y===goal[1]) return "goal";
    return "floor";
  };
  const observe = () => {
    const visible=[];
    for (const [dx,dy] of [[0,0],[0,-1],[1,0],[0,1],[-1,0]]) {
      const x=position[0]+dx,y=position[1]+dy;
      if(x>=0&&y>=0&&x<width&&y<height) visible.push({x,y,type:tileAt(x,y)});
    }
    return { position:[...position], hasKey, goal:[...goal], visible };
  };
  return {
    observe,
    step(action) {
      if (!ACTIONS.includes(action)) throw new RangeError("unknown action");
      const [dx,dy]=DELTA[action], next=[position[0]+dx,position[1]+dy];
      const tile=tileAt(next[0],next[1]);
      if(tile!=="wall" && (tile!=="door" || hasKey)) position=next;
      if(position[0]===key[0]&&position[1]===key[1]) hasKey=true;
      steps++;
      return { observation:observe(), reward:position[0]===goal[0]&&position[1]===goal[1]&&hasKey?1:0,
        done:position[0]===goal[0]&&position[1]===goal[1]&&hasKey, steps };
    },
    get steps(){return steps;}
  };
}
