import type { CommandHandler } from '../../interpreter';

/**
 * Executes an M428 home offsets here command.
 * @param _command - GCodeCommand (M428 takes no parameters)
 * @param job - Job instance to update
 * @remarks
 * M428 sets home offsets so that the current physical position becomes the
 * coordinate origin (`(0, 0, 0)`), without moving the printhead or modifying
 * extruder position `E`.
 */
export const setHomeOffsetsHere: CommandHandler = (_command, job) => {
  const { positionShift } = job.state;
  const physical = job.resolvePosition();

  positionShift.x = physical.x;
  positionShift.y = physical.y;
  positionShift.z = physical.z;
};
