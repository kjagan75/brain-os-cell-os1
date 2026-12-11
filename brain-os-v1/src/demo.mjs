import { BrainOS } from './brain.mjs';

const dbPath = process.argv[2] || 'brain-os-v1.sqlite';
const brain = new BrainOS({ dbPath, noveltyThreshold: 1.0 });

try {
  const states = [
    [0.0, 0.0],
    [5.0, 0.0],
    [0.0, 5.0]
  ];

  for (let run = 0; run < 6; run += 1) {
    const sequenceId = 'sequence-' + run;
    for (let step = 0; step < 18; step += 1) {
      const state = states[step % states.length];
      const offset = (run * 0.001) + (step * 0.0001);
      brain.observe({
        sequenceId,
        step,
        features: [state[0] + offset, state[1] - offset]
      });
    }
  }

  console.log(JSON.stringify({
    database: dbPath,
    result: brain.summary()
  }, null, 2));
} finally {
  brain.close();
}
