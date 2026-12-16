import test from 'node:test';
import assert from 'node:assert/strict';
import {
  binary64Bits,
  nextUpNonNegativeBinary64,
  resolveFiniteGridSuccessor
} from '../src/m15-3-6g1e2-5-19-binary64-grid-successor.mjs';

test('positive zero advances to the smallest positive subnormal exactly', () => {
  const successor = nextUpNonNegativeBinary64(0);
  assert.equal(binary64Bits(successor), 0x0000000000000001n);
  assert.equal(Number.isFinite(successor), true);
  assert.ok(successor > 0);
});

test('ordinary finite input advances by exactly one binary64 encoding', () => {
  const input = 1.0;
  const successor = nextUpNonNegativeBinary64(input);
  assert.equal(binary64Bits(input), 0x3ff0000000000000n);
  assert.equal(binary64Bits(successor), 0x3ff0000000000001n);
  assert.equal(Number.isFinite(successor), true);
  assert.ok(successor > input);
});

test('largest finite binary64 successor fails closed without exposing a grid or threshold', () => {
  const maximumFinite = Number.MAX_VALUE;
  assert.equal(binary64Bits(maximumFinite), 0x7fefffffffffffffn);
  const successor = nextUpNonNegativeBinary64(maximumFinite);
  assert.equal(binary64Bits(successor), 0x7ff0000000000000n);
  const result = resolveFiniteGridSuccessor([maximumFinite]);
  assert.deepEqual(result, { status: 'GRID_SUCCESSOR_NONFINITE' });
  assert.equal('candidateGrid' in result, false);
  assert.equal('threshold' in result, false);
  assert.equal('upperCandidate' in result, false);
});

test('non-finite segment sums are rejected before successor resolution', () => {
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.deepEqual(resolveFiniteGridSuccessor([1, value, 2]), {
      status: 'INVALID_CALIBRATION_INPUT'
    });
  }
});

test('negative values and negative zero are rejected by the successor primitive', () => {
  assert.throws(() => nextUpNonNegativeBinary64(-1), /finite, non-negative/);
  assert.throws(() => nextUpNonNegativeBinary64(-0), /finite, non-negative/);
});

test('empty positive-value set uses positive zero and exact minimum subnormal', () => {
  const result = resolveFiniteGridSuccessor([]);
  assert.equal(result.status, 'OK');
  assert.equal(binary64Bits(result.maximum), 0x0000000000000000n);
  assert.equal(binary64Bits(result.upperCandidate), 0x0000000000000001n);
});

test('negative zero in the empty-set input does not become a negative maximum', () => {
  const result = resolveFiniteGridSuccessor([-0]);
  assert.equal(result.status, 'OK');
  assert.equal(binary64Bits(result.maximum), 0x0000000000000000n);
  assert.equal(binary64Bits(result.upperCandidate), 0x0000000000000001n);
});
