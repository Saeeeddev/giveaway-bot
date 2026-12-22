export function joinUnlocked(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return true;
  return tasks.every((task) => task && task.met === true);
}

export function applyTaskResult(tasks, result) {
  if (!Array.isArray(tasks) || !result) return tasks || [];
  return tasks.map((task) => {
    if (task.taskKey === result.taskKey || task.key === result.taskKey) {
      return { ...task, met: result.met === true };
    }
    return task;
  });
}

export function edgeState(giveaway, { alreadyJoined, eligibilityReason } = {}) {
  if (!giveaway) return 'not-found';
  if (giveaway.status === 'cancelled') return 'cancelled';
  if (giveaway.status === 'finished' || giveaway.status === 'verifying') return 'finished';
  if (alreadyJoined) return 'already-joined';
  if (eligibilityReason) return 'not-eligible';
  if (giveaway.botNotAdmin) return 'bot-not-admin';
  return 'ok';
}
