import { calculateMonthSummary } from './summary.js';
import { buildChartSeries } from './analytics.js';

const ENTRY_KEY = 'workledger.entries.v1';
const SETTINGS_KEY = 'workledger.settings.v1';
const DEFAULT_SETTINGS = { vendor: 'Primary vendor', cap: 16, monthlyFee: 6_000_000 };
const $ = (selector) => document.querySelector(selector);
const monthPicker = $('#month-picker');
const entryDialog = $('#entry-dialog');
const settingsDialog = $('#settings-dialog');
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });

function readStored(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

let entries = readStored(ENTRY_KEY, []);
let settings = { ...DEFAULT_SETTINGS, ...readStored(SETTINGS_KEY, {}) };
if (!Array.isArray(entries)) entries = [];

function persist() {
  localStorage.setItem(ENTRY_KEY, JSON.stringify(entries));
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function localMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

monthPicker.value = localMonth();
let chartMode = 'monthly';
let analyticsYear = monthPicker.value.slice(0, 4);
const chartMetric = $('#chart-metric');
const yearPicker = $('#chart-year');

function hoursText(value) {
  return `${number.format(value)} ${value === 1 ? 'hour' : 'hours'}`;
}

function selectedEntries() {
  return entries.filter((entry) => entry.date?.slice(0, 7) === monthPicker.value);
}

function selectedMonthLabel() {
  if (!monthPicker.value) return 'Selected month';
  const [year, month] = monthPicker.value.split('-').map(Number);
  return new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

function makeCell(text, className = '') {
  const cell = document.createElement('td');
  if (className) cell.className = className;
  cell.textContent = text;
  return cell;
}

function createAction(label, className, action, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `row-action ${className}`;
  button.textContent = label;
  button.setAttribute('aria-label', `${label} entry`);
  button.addEventListener('click', () => action(id));
  return button;
}

function renderEntry(entry) {
  const row = document.createElement('tr');
  const dateCell = document.createElement('td');
  dateCell.className = 'date-cell';
  const date = document.createElement('span');
  date.textContent = dateFormatter.format(new Date(`${entry.date}T12:00:00+07:00`));
  dateCell.append(date);
  row.append(dateCell);

  const description = document.createElement('td');
  description.className = 'description-cell';
  const title = document.createElement('span');
  title.textContent = entry.description;
  description.append(title);
  row.append(description);

  row.append(makeCell(number.format(Number(entry.hours)), 'hours-cell'));
  const statusCell = document.createElement('td');
  const badge = document.createElement('span');
  badge.className = `status-badge status-${entry.status}`;
  badge.textContent = entry.status === 'approved' ? 'Approved' : entry.status === 'rejected' ? 'Rejected' : 'Pending';
  statusCell.append(badge);
  row.append(statusCell);

  const actions = document.createElement('td');
  actions.className = 'actions-cell';
  const group = document.createElement('div');
  group.className = 'row-actions';
  if (entry.status === 'pending') {
    group.append(createAction('Approve', 'approve-action', approveEntry, entry.id));
    group.append(createAction('Reject', 'reject-action', rejectEntry, entry.id));
  }
  group.append(createAction('Delete', 'delete-action', deleteEntry, entry.id));
  actions.append(group);
  row.append(actions);
  return row;
}

function updateYearOptions() {
  const currentYear = new Date().getFullYear();
  const years = new Set([Number(analyticsYear)]);
  for (let offset = -5; offset <= 1; offset += 1) years.add(currentYear + offset);
  for (const entry of entries) {
    const year = Number(entry.date?.slice(0, 4));
    if (Number.isInteger(year) && year > 0) years.add(year);
  }
  yearPicker.replaceChildren(...[...years].sort((a, b) => b - a).map((year) => {
    const option = document.createElement('option');
    option.value = String(year);
    option.textContent = String(year);
    return option;
  }));
  yearPicker.value = analyticsYear;
}

function metricText(value, metric, compact = false) {
  if (metric === 'fee') {
    if (!compact) return currency.format(value);
    if (value >= 1_000_000) return `Rp${number.format(value / 1_000_000)} jt`;
    if (value >= 1_000) return `Rp${number.format(value / 1_000)} rb`;
    return `Rp${number.format(value)}`;
  }
  return compact ? `${number.format(value)}h` : `${number.format(value)} h`;
}

function svgElement(tag, attributes = {}, text = '') {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text) element.textContent = text;
  return element;
}

function renderChart(series, metric, mode) {
  const svg = $('#usage-chart');
  const width = 760;
  const height = 230;
  const padding = { top: 17, right: 16, bottom: 38, left: 58 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const values = series.map((point) => Number(point[metric] || 0));
  const maximum = Math.max(1, ...values) * 1.12;
  const slotWidth = plotWidth / Math.max(series.length, 1);
  const barWidth = Math.min(mode === 'annual' ? 34 : 58, slotWidth * 0.54);
  const baseline = padding.top + plotHeight;
  const fragments = [];

  for (let tick = 0; tick <= 4; tick += 1) {
    const fraction = tick / 4;
    const y = baseline - plotHeight * fraction;
    const value = maximum * fraction;
    fragments.push(svgElement('line', {
      x1: padding.left, x2: width - padding.right, y1: y, y2: y,
      class: tick === 0 ? 'chart-axis-line' : 'chart-grid-line',
    }));
    fragments.push(svgElement('text', {
      x: padding.left - 9, y: y + 3.5, 'text-anchor': 'end', class: 'chart-axis-label',
    }, metricText(value, metric, true)));
  }

  series.forEach((point, index) => {
    const value = Number(point[metric] || 0);
    const barHeight = value > 0 ? Math.max(2, (value / maximum) * plotHeight) : 0;
    const x = padding.left + (index * slotWidth) + ((slotWidth - barWidth) / 2);
    const y = baseline - barHeight;
    const title = metricText(value, metric);
    const bar = svgElement('rect', {
      x, y, width: barWidth, height: barHeight, rx: 4,
      class: value > 0 ? 'chart-bar' : 'chart-bar chart-bar-empty',
      tabindex: value > 0 ? '0' : '-1',
      role: 'graphics-symbol',
      'aria-label': `${point.label}: ${title}`,
    });
    bar.append(svgElement('title', {}, `${point.label}: ${title}`));
    fragments.push(bar);
    fragments.push(svgElement('text', {
      x: x + barWidth / 2, y: baseline + 22, 'text-anchor': 'middle', class: 'chart-x-label',
    }, point.label));
  });

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', `${mode === 'annual' ? 'Annual monthly' : 'Monthly weekly'} ${metric === 'fee' ? 'estimated fee' : 'logged hours'} chart`);
  svg.replaceChildren(...fragments);
}

function renderAnalytics() {
  updateYearOptions();
  const metric = chartMetric.value || 'hours';
  const selectedYear = chartMode === 'annual' ? analyticsYear : monthPicker.value.slice(0, 4);
  const series = buildChartSeries(entries, {
    mode: chartMode,
    month: monthPicker.value,
    year: selectedYear,
    cap: Number(settings.cap),
    monthlyFee: Number(settings.monthlyFee),
  });
  const values = series.map((point) => Number(point[metric] || 0));
  const total = values.reduce((sum, value) => sum + value, 0);
  const active = series.filter((point) => Number(point[metric] || 0) > 0);
  const average = active.length ? total / active.length : 0;
  const peak = active.reduce((best, point) => Number(point[metric]) > Number(best?.[metric] || 0) ? point : best, null);
  const period = chartMode === 'annual' ? String(selectedYear) : selectedMonthLabel();
  const unit = chartMode === 'annual' ? 'month' : 'week';

  document.querySelectorAll('[data-chart-mode]').forEach((button) => {
    const selected = button.dataset.chartMode === chartMode;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  $('#chart-year-wrap').hidden = chartMode !== 'annual';
  $('#analytics-period').textContent = `${chartMode === 'annual' ? 'Monthly breakdown' : 'Weekly breakdown'} · ${period}`;
  $('#chart-total-label').textContent = chartMode === 'annual' ? 'Year total' : 'Month total';
  $('#chart-average-label').textContent = `Average per active ${unit}`;
  $('#chart-peak-label').textContent = `Peak ${unit}`;
  $('#chart-period-total').textContent = metricText(total, metric);
  $('#chart-average').textContent = metricText(average, metric);
  $('#chart-peak').textContent = peak
    ? `${peak.label} · ${metricText(Number(peak[metric]), metric)}`
    : '—';
  $('#chart-footnote').textContent = metric === 'fee'
    ? 'Estimated fees include approved hours only and are capped at the contract fee for each month. Over-cap time is not automatically billed.'
    : 'Logged hours include pending and approved entries. Rejected entries are excluded from usage.';
  renderChart(series, metric, chartMode);
}

function render() {
  const monthEntries = selectedEntries();
  const summary = calculateMonthSummary(monthEntries, settings);
  const cap = Number(settings.cap);
  const percent = cap > 0 ? Math.round((summary.loggedHours / cap) * 100) : 0;
  const monthLabel = selectedMonthLabel();

  $('#vendor-name').textContent = settings.vendor;
  $('#vendor-avatar').textContent = (settings.vendor.trim()[0] || 'V').toLocaleUpperCase('id-ID');
  $('#contract-cap').textContent = `${number.format(cap)} hours`;
  $('#contract-fee').textContent = currency.format(settings.monthlyFee);
  $('#logged-hours').textContent = number.format(summary.loggedHours);
  $('#hours-used-note').textContent = `of ${number.format(cap)} hours in ${monthLabel}`;
  $('#remaining-hours').textContent = number.format(summary.remainingHours);
  $('#pending-hours').textContent = number.format(summary.pendingHours);
  $('#estimated-fee').textContent = currency.format(summary.estimatedFee);
  $('#usage-percent').textContent = `${percent}%`;
  $('#progress-used').textContent = `${number.format(summary.loggedHours)} of ${number.format(cap)} hours used`;
  $('#progress-remaining').textContent = summary.overCapHours > 0
    ? `${hoursText(summary.overCapHours)} over cap`
    : `${number.format(summary.remainingHours)} hours left`;
  $('#usage-progress').setAttribute('aria-valuemax', String(cap));
  $('#usage-progress').setAttribute('aria-valuenow', String(summary.loggedHours));
  $('#usage-progress-fill').style.width = `${Math.min(100, percent)}%`;
  $('#usage-progress-fill').classList.toggle('is-over', summary.overCapHours > 0);
  $('#entry-count').textContent = String(monthEntries.length);

  const overCapAlert = $('#over-cap-alert');
  overCapAlert.hidden = summary.overCapHours <= 0;
  if (summary.overCapHours > 0) {
    $('#over-cap-message').textContent = `${hoursText(summary.overCapHours)} beyond the ${number.format(cap)}-hour cap. Included in the log; review any extra billing manually.`;
  }

  const body = $('#entries-body');
  body.replaceChildren(...monthEntries
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map(renderEntry));
  $('#empty-state').hidden = monthEntries.length > 0;
  $('#table-wrap').hidden = monthEntries.length === 0;
  renderAnalytics();
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('toast-visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('toast-visible'), 2800);
}

function openEntryDialog() {
  $('#entry-form').reset();
  $('#entry-date').value = `${monthPicker.value}-01`;
  $('#entry-hours').value = '1';
  entryDialog.showModal();
}

function approveEntry(id) {
  entries = entries.map((entry) => entry.id === id ? { ...entry, status: 'approved' } : entry);
  persist();
  render();
  showToast('Time entry approved.');
}

function rejectEntry(id) {
  entries = entries.map((entry) => entry.id === id ? { ...entry, status: 'rejected' } : entry);
  persist();
  render();
  showToast('Time entry rejected. Rejected hours do not count toward the cap.');
}

function deleteEntry(id) {
  if (!window.confirm('Delete this time entry? This cannot be undone.')) return;
  entries = entries.filter((entry) => entry.id !== id);
  persist();
  render();
  showToast('Time entry deleted.');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function exportCsv() {
  const rows = [
    ['Vendor', 'Date', 'Description', 'Hours', 'Status'],
    ...selectedEntries().map((entry) => [settings.vendor, entry.date, entry.description, entry.hours, entry.status]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `vendor-hours-${monthPicker.value}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${selectedEntries().length} entries.`);
}

$('#add-entry-button').addEventListener('click', openEntryDialog);
$('#empty-add-button').addEventListener('click', openEntryDialog);
$('#export-button').addEventListener('click', exportCsv);
monthPicker.addEventListener('change', () => {
  analyticsYear = monthPicker.value.slice(0, 4);
  render();
});
chartMetric.addEventListener('change', renderAnalytics);
yearPicker.addEventListener('change', () => {
  if (!yearPicker.value) return;
  analyticsYear = yearPicker.value;
  renderAnalytics();
});
document.querySelectorAll('[data-chart-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    chartMode = button.dataset.chartMode;
    renderAnalytics();
  });
});
$('#settings-button').addEventListener('click', () => {
  $('#settings-vendor').value = settings.vendor;
  $('#settings-cap').value = settings.cap;
  $('#settings-fee').value = settings.monthlyFee;
  settingsDialog.showModal();
});

document.querySelectorAll('[data-close]').forEach((button) => {
  button.addEventListener('click', () => document.getElementById(button.dataset.close).close());
});

$('#entry-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const hours = Number(form.get('hours'));
  const description = String(form.get('description')).trim();
  const date = String(form.get('date'));
  if (!date || !description || !Number.isFinite(hours) || hours <= 0 || hours > 24) return;
  entries.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    date,
    description,
    hours,
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
  persist();
  entryDialog.close();
  render();
  showToast('Time entry saved and awaiting approval.');
});

$('#settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const vendor = String(form.get('vendor')).trim();
  const cap = Number(form.get('cap'));
  const monthlyFee = Number(form.get('fee'));
  if (!vendor || !Number.isFinite(cap) || cap <= 0 || !Number.isFinite(monthlyFee) || monthlyFee < 0) return;
  settings = { vendor, cap, monthlyFee };
  persist();
  settingsDialog.close();
  render();
  showToast('Contract settings updated.');
});

render();
