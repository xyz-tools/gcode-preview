import { describe, expect, test } from 'vitest';
import { Job } from '../../../job';
import { Parser } from '../../../parser/gcode-parser';
import { Interpreter } from '../../../interpreter';

function run(gcode: string): Job {
  const job = new Job();
  const { commands } = new Parser().parseGCode(gcode);
  new Interpreter().execute(commands, job);
  return job;
}

describe('setHomeOffset (M206)', () => {
  test('shifts subsequent moves by the negated X, Y, Z offsets', () => {
    const job = run(['G28', 'M206 X10 Y-5 Z0.5', 'G1 X20 Y10 Z1'].join('\n'));
    expect(job.state.positionShift).toEqual({ x: -10, y: 5, z: -0.5 });
    expect(job.resolvePosition()).toEqual({ x: 10, y: 15, z: 0.5 });
  });

  test('leaves omitted axes untouched', () => {
    const job = run(['G28', 'M206 X5 Y10', 'M206 Z-1'].join('\n'));
    expect(job.state.positionShift).toEqual({ x: -5, y: -10, z: 1 });
  });

  test('converts inch offsets when G20 is active', () => {
    const job = run(['G20', 'M206 X1'].join('\n'));
    expect(job.state.positionShift.x).toBeCloseTo(-25.4);
  });
});
