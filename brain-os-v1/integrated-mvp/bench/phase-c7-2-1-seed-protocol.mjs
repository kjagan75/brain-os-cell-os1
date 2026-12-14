export const FOLD_COUNT = 24;
export const FAMILIES = ["delayed-memory", "threshold-switch", "mixed-dynamics"];
export const PARTITION_SIZES = Object.freeze({train:4, validation:2, calibration:2, test:4});
export function seedPartition(familyIndex, foldIndex) {
  if (!Number.isInteger(familyIndex) || familyIndex < 0 || familyIndex >= FAMILIES.length) throw new RangeError("invalid family index");
  if (!Number.isInteger(foldIndex) || foldIndex < 0 || foldIndex >= FOLD_COUNT) throw new RangeError("invalid fold index");
  const start = 1000000 + familyIndex * 1000000 + foldIndex * 12;
  return {train:Array.from({length:4},(_,i)=>start+i),validation:Array.from({length:2},(_,i)=>start+4+i),calibration:Array.from({length:2},(_,i)=>start+6+i),test:Array.from({length:4},(_,i)=>start+8+i)};
}
export function partitionIsDisjoint(partition) {
  const groups = Object.values(partition);
  const all = groups.flat();
  return all.length === new Set(all).size && groups.every(group => group.every(Number.isSafeInteger));
}
