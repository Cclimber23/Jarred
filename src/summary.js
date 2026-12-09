export function calculateMonthSummary(entries, { cap, monthlyFee }) {
  const activeEntries = entries.filter((entry) => entry.status !== 'rejected');
  const loggedHours = activeEntries.reduce((sum, entry) => sum + Number(entry.hours || 0), 0);
  const approvedHours = activeEntries
    .filter((entry) => entry.status === 'approved')
    .reduce((sum, entry) => sum + Number(entry.hours || 0), 0);
  const pendingHours = activeEntries
    .filter((entry) => entry.status === 'pending')
    .reduce((sum, entry) => sum + Number(entry.hours || 0), 0);
  const remainingHours = Math.max(0, cap - loggedHours);
  const overCapHours = Math.max(0, loggedHours - cap);
  const billableApprovedHours = Math.min(approvedHours, cap);
  const estimatedFee = cap > 0
    ? Math.round((billableApprovedHours / cap) * monthlyFee)
    : 0;

  return {
    loggedHours,
    approvedHours,
    pendingHours,
    remainingHours,
    overCapHours,
    estimatedFee,
  };
}
