import {resolve} from 'node:path';
import {runM14PlannerExperiment} from './m14-planner-experiment.mjs';

const root=resolve(process.env.BRAIN_OS_M14_DIR??'.');
const report=runM14PlannerExperiment({
  controlDatabasePath:resolve(root,'brain-os-m14-control.sqlite'),
  treatmentDatabasePath:resolve(root,'brain-os-m14-goal-directed.sqlite')
});
console.log(JSON.stringify(report,null,2));
