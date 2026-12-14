import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';

const root=resolve(process.env.BRAIN_OS_M15_DIR??'.');
mkdirSync(root,{recursive:true});
const report=runM15PlannerExperiment({
  controlDatabasePath:resolve(root,'brain-os-m15-control.sqlite'),
  treatmentDatabasePath:resolve(root,'brain-os-m15-treatment.sqlite')
});
console.log(JSON.stringify(report,null,2));
