import {resolve} from 'node:path';
import {runEndToEnd,BrainAgent} from './agent-runtime.mjs';
const databasePath=resolve(process.env.BRAIN_OS_DB||'./brain-os.sqlite');
const first=runEndToEnd({databasePath});
const restarted=new BrainAgent(databasePath);
const restart={restoredUpdates:restarted.model.updates,restoredExperiences:restarted.memory.experienceCount,predictionAfterRestart:restarted.model.predict(first.finalState,1)};
restarted.close();
console.log(JSON.stringify({experiment:'BRAIN-OS local observe-learn-remember-predict-act-evaluate-persist loop',databasePath,result:first,restart},null,2));
