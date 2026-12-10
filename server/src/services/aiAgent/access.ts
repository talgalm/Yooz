import type { Request } from 'express';
import { customerOrganizationIds } from '../../middleware/customerScope';
import { GENERAL_BANK } from '../../models';

export { customerOrganizationIds };

export function bankAllowed(bank: string, allowed: string[] | null): boolean {
  if (allowed === null) return true;
  return bank !== GENERAL_BANK && allowed.includes(bank);
}

export async function canUseBank(req: Request, bank: string): Promise<boolean> {
  return bankAllowed(bank, await customerOrganizationIds(req));
}
