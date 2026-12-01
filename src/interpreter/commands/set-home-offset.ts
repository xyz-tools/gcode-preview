import { toMillimeters } from '../../units';
import type { CommandHandler } from '../../interpreter';

/**
 * Executes an M206 set home offsets command.
 * @param command - GCodeCommand containing optional X, Y, Z offset parameters
 * @param job - Job instance to update
 * @remarks
 * M206 applies a persistent offset that shifts the coordinate origin:
 * `positionShift` is set to `-offset` for each specified axis so that
 * subsequent moves (`physical = logical + positionShift`) are shifted
 * accordingly. Axes not specified in the command are left untouched.
 */
export const setHomeOffset: CommandHandler = (command, job) => {
  const { state } = job;
  const { units, positionShift } = state;
  const x = toMillimeters(command.params.x, units);
  const y = toMillimeters(command.params.y, units);
  const z = toMillimeters(command.params.z, units);

  if (x !== undefined) {
    positionShift.x = -x;
  }
  if (y !== undefined) {
    positionShift.y = -y;
  }
  if (z !== undefined) {
    positionShift.z = -z;
  }
};
