import { evaluateE6Suite } from "./evaluator.mjs";

const report = evaluateE6Suite({ seeds: [13, 29, 47, 61, 83, 107, 131, 157] });
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
