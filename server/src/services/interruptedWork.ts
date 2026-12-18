import { Types } from 'mongoose';
import { recoverInterruptedRequests } from './aiAgent/agentRunner';
import { recoverInterruptedIngests } from './aiAgent/knowledgeBank';
import { onLeadership, onlyLeader } from './leases';
import { queueAllTopicAssignments, queueTopicAssignment, recoverTopicAssignments } from './topicAssignment';
import { recoverInterruptedWeeklies } from './weekly/weeklyRunner';

const RECOVERY_EVERY_MS = 60_000;

export async function recoverInterruptedWork(now = new Date()): Promise<void> {
  const requests = await recoverInterruptedRequests(now);
  const banks = await recoverInterruptedIngests(now);
  const weeks = await recoverInterruptedWeeklies(now);
  const organizations = await recoverTopicAssignments(now);
  const blocked = banks.filter((bankKey) => Types.ObjectId.isValid(bankKey) && !organizations.includes(bankKey));
  for (const bankKey of blocked) void queueTopicAssignment(bankKey);
  if (requests + banks.length + weeks + organizations.length > 0) {
    console.log(`[recovery] after a stopped instance: ${requests} agent requests failed, files failed in ${banks.length} banks, ${weeks} weekly builds retried, topics reassigned in ${organizations.length + blocked.length} companies`);
  }
}

export function startRecoveryClock(): void {
  const recover = () => recoverInterruptedWork().catch((err) => console.error('[recovery] recovering interrupted work failed', err));
  setInterval(onlyLeader(recover), RECOVERY_EVERY_MS).unref();
  onLeadership(() => recover().then(() => queueAllTopicAssignments()).catch((err) => console.error('[topics] queueing topic assignment failed', err)));
}
