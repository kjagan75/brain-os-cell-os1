/**
 * Exact IEEE-754 binary64 successor primitive for non-negative finite values.
 * This module is deliberately isolated from detector/runtime and trajectory code.
 */
const bitsBuffer = new ArrayBuffer(8);
const bitsView = new DataView(bitsBuffer);

export function binary64Bits(value) {
  bitsView.setFloat64(0, value, false);
  return bitsView.getBigUint64(0, false);
}

export function binary64FromBits(bits) {
  bitsView.setBigUint64(0, bits, false);
  return bitsView.getFloat64(0, false);
}

export function nextUpNonNegativeBinary64(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
      Object.is(value, -0)) {
    throw new RangeError('nextUp input must be finite, non-negative binary64 and not negative zero');
  }
  if (value === 0) return binary64FromBits(1n);
  return binary64FromBits(binary64Bits(value) + 1n);
}

/**
 * Validates segment sums and resolves the required finite no-crossing successor.
 * No detector, generator, calibration partition, or seed data is accessed.
 */
export function resolveFiniteGridSuccessor(segmentSums) {
  if (!Array.isArray(segmentSums)) {
    return { status: 'INVALID_CALIBRATION_INPUT' };
  }
  for (const value of segmentSums) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { status: 'INVALID_CALIBRATION_INPUT' };
    }
  }

  let maximum = 0; // positive zero for an empty positive-value set
  for (const value of segmentSums) {
    if (value > maximum) maximum = value;
  }

  const successor = nextUpNonNegativeBinary64(maximum);
  if (!Number.isFinite(successor) || !(successor > maximum) || !(successor > 0)) {
    return { status: 'GRID_SUCCESSOR_NONFINITE' };
  }
  return { status: 'OK', maximum, upperCandidate: successor };
}
