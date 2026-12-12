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

describe('setHomeOffsetsHere (M428)', () => {
  test('sets the current physical position as the new origin', () => {
    const job = run(['G28', 'G1 X10 Y20 Z5', 'M428', 'G1 X5 Y5 Z1'].join('\n'));
    expect(job.state.positionShift).toEqual({ x: 10, y: 20, z: 5 });
    expect(job.resolvePosition()).toEqual({ x: 15, y: 25, z: 6 });
  });

  test('does not alter extruder position E', () => {
    const job = run(['G28', 'M82', 'G1 X10 E5', 'M428'].join('\n'));
    expect(job.state.e).toBe(5);
    expect(job.state.positionShift).toEqual({ x: 10, y: 0, z: 0 });
  });
});
