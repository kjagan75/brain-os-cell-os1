import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runEndToEnd,BrainAgent} from './agent-runtime.mjs';
const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e-')),databasePath=join(dir,'brain-os.sqlite');
try{const first=runEndToEnd({databasePath});const restarted=new BrainAgent(databasePath);const restart={restoredUpdates:restarted.model.updates,restoredExperiences:restarted.memory.experienceCount,predictionAfterRestart:restarted.model.predict(first.finalState,1)};restarted.close();console.log(JSON.stringify({experiment:'BRAIN-OS local observe-learn-remember-predict-act-evaluate-persist loop',result:first,restart},null,2));}
finally{rmSync(dir,{recursive:true,force:true});}
