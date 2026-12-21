import type { CommandHandler } from '../../interpreter';
import { toMillimeters } from '../../units';

/**
 * Executes a babystep command (M290)
 * @param command - GCodeCommand containing the Z (or S) amount
 * @param job - Job instance to update
 * @remarks
 * Moves the nozzle, not the coordinates used by moves or G92. As in Marlin, Z
 * wins over S and each step is limited to +/-2 mm, but not their sum. R0 is
 * RepRapFirmware's absolute form: it sets the offset, so `M290 R0 S0` clears it.
 * @see https://github.com/MarlinFirmware/Marlin/blob/47d0617f9cc6e20e146c2579b858403465450aed/Marlin/src/gcode/motion/M290.cpp#L81-L83
 * @see https://docs.duet3d.com/User_manual/Reference/Gcodes
 */
export const babystep: CommandHandler = ({ params }, { state }) => {
  const amount = toMillimeters(params.z ?? params.s, state.units);
  if (amount === undefined) return;
  state.babystepZ = params.r === 0 ? amount : state.babystepZ + Math.max(-2, Math.min(2, amount));
};
