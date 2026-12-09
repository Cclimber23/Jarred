function isCounted(entry) {
  return entry.status !== 'rejected' && Number.isFinite(Number(entry.hours));
}

function monthlyFeeFor(entries, cap, monthlyFee) {
  if (cap <= 0) return 0;
  const approvedHours = entries
    .filter((entry) => entry.status === 'approved')
    .reduce((sum, entry) => sum + Number(entry.hours || 0), 0);
  return Math.round((Math.min(approvedHours, cap) / cap) * monthlyFee);
}

function monthlySeries(entries, { month, cap, monthlyFee }) {
  const [year, monthNumber] = String(month || '').split('-').map(Number);
  const groups = Array.from({ length: 5 }, (_, index) => ({
    label: `${index * 7 + 1}–${index === 4 ? 31 : (index + 1) * 7}`,
    hours: 0,
    fee: 0,
    approvedHours: 0,
  }));
  if (!year || !monthNumber || monthNumber > 12) return groups.map(({ label, hours, fee }) => ({ label, hours, fee }));

  const monthEntries = entries.filter((entry) => {
    if (!isCounted(entry) || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date || '')) return false;
    const date = new Date(`${entry.date}T00:00:00Z`);
    return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === monthNumber;
  });
  for (const entry of monthEntries) {
    const weekIndex = Math.min(4, Math.floor((Number(entry.date.slice(-2)) - 1) / 7));
    const hours = Number(entry.hours);
    groups[weekIndex].hours += hours;
    if (entry.status === 'approved') groups[weekIndex].approvedHours += hours;
  }

  let billableRemaining = Math.min(
    groups.reduce((sum, group) => sum + group.approvedHours, 0),
    Number(cap),
  );
  const rate = Number(cap) > 0 ? Number(monthlyFee) / Number(cap) : 0;
  for (const group of groups) {
    const billableHours = Math.min(group.approvedHours, billableRemaining);
    group.fee = Math.round(billableHours * rate);
    billableRemaining -= billableHours;
  }
  return groups.map(({ label, hours, fee }) => ({ label, hours, fee }));
}

function annualSeries(entries, { year, cap, monthlyFee }) {
  const targetYear = Number(year);
  const labels = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2024, index, 1))));
  return labels.map((label, index) => {
    const monthEntries = entries.filter((entry) => {
      if (!isCounted(entry) || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date || '')) return false;
      const date = new Date(`${entry.date}T00:00:00Z`);
      return date.getUTCFullYear() === targetYear && date.getUTCMonth() === index;
    });
    const hours = monthEntries.reduce((sum, entry) => sum + Number(entry.hours), 0);
    return { label, hours, fee: monthlyFeeFor(monthEntries, Number(cap), Number(monthlyFee)) };
  });
}

export function buildChartSeries(entries, options) {
  return options.mode === 'annual'
    ? annualSeries(entries, options)
    : monthlySeries(entries, options);
}
