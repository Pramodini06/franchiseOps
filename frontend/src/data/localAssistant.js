import { api } from '../api';

const money = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0
}).format(value);

async function load(path) {
  try {
    const rows = await api(path);
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

const prompts = [
  'How was food?', 'How are sales doing?', 'Which inventory items are low?',
  'How is attendance looking?'
];

export async function localAnswer(question) {
  const q = question.toLowerCase();
  const suggestions = prompts.filter(p => p.toLowerCase() !== q).slice(0, 3);
  let answer;
  if (/food|quality|feedback|review|rating|taste/.test(q)) {
    const rows = await load('/feedback');
    if (!rows) answer = 'Customer feedback is unavailable for this account right now.';
    else if (!rows.length) answer = 'There are no saved customer feedback records for your outlets yet. Record feedback to assess food quality.';
    else {
      const average = rows.reduce((sum, row) => sum + Number(row.rating || 0), 0) / rows.length;
      const low = rows.filter(row => Number(row.rating) <= 2);
      answer = `Saved feedback averages ${average.toFixed(1)}/5 across ${rows.length} review(s). ${low.length} review(s) rated 2/5 or below.\n` +
        rows.slice(0, 3).map(row => `• ${row.rating}/5 — ${row.comment || 'No comment'}`).join('\n') +
        '\nReview the comments to distinguish food quality from service or delivery issues.';
    }
  } else if (/inventory|stock|ingredient|suppl/.test(q)) {
    const rows = await load('/inventory');
    if (!rows) answer = 'Inventory records are unavailable for this account right now.';
    else {
      const low = rows.filter(row => Number(row.quantity) <= Number(row.minimum));
      answer = rows.length ? `${low.length} of ${rows.length} inventory items are at or below their minimum.\n` +
        low.slice(0, 8).map(row => `• ${row.name}: ${row.quantity} ${row.unit} (minimum ${row.minimum})`).join('\n')
        : 'No inventory records are available yet.';
    }
  } else if (/attendance|staff|leave|employee/.test(q)) {
    const end = new Date();
    const start = new Date(end); start.setDate(start.getDate() - 29);
    const date = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    const rows = await load(`/attendance?startDate=${date(start)}&endDate=${date(end)}`);
    answer = !rows ? 'Attendance records are unavailable for this account right now.' :
      !rows.length ? 'No attendance records were found in the last 30 days.' :
      'Attendance records over the last 30 days.\n' + ['Present', 'Late', 'Half-day', 'Absent', 'On Leave', 'On leave']
        .map(status => [status, rows.filter(row => row.status === status).length])
        .filter(([, count]) => count).map(([status, count]) => `• ${status}: ${count}`).join('\n');
  } else if (/sales|revenue|order|profit|expense|payment/.test(q)) {
    const rows = await load('/orders');
    if (!rows) answer = 'Order records are unavailable right now.';
    else {
      const completed = rows.filter(row => row.isSample === false && row.status === 'Completed');
      answer = completed.length
        ? `${completed.length} non-sample completed orders total ${money(completed.reduce((sum, row) => sum + Number(row.total || 0), 0))}. This is order value, without deducting expenses or refunds.`
        : 'No completed orders explicitly marked as non-sample are available. Check Order Management before calculating sales.';
    }
  } else {
    answer = 'Local summaries currently cover food feedback, inventory, attendance and completed orders. Ask about one of these topics.';
  }
  return { answer, suggestedQuestions: suggestions, source: 'Local FoodOps records' };
}

export async function localRecommendations() {
  const [feedback, inventory] = await Promise.all([load('/feedback'), load('/inventory')]);
  const recommendations = [];
  if (feedback?.length) {
    const low = feedback.filter(row => Number(row.rating) <= 2).length;
    recommendations.push({
      category: 'Customer feedback', priority: low ? 'high' : 'low', title: 'Review customer feedback',
      insight: `${feedback.length} saved review(s), including ${low} rated 2/5 or below.`,
      action: 'Review comments for food and service issues.', followUpPrompt: 'How was food?'
    });
  }
  if (inventory?.length) {
    const low = inventory.filter(row => Number(row.quantity) <= Number(row.minimum)).length;
    recommendations.push({
      category: 'Inventory', priority: low ? 'medium' : 'low', title: 'Check stock levels',
      insight: `${low} of ${inventory.length} items are at or below minimum stock.`,
      action: 'Review low-stock items before ordering.', followUpPrompt: 'Which inventory items are low?'
    });
  }
  return { recommendations, starterQuestions: prompts, model: 'Local records', asOf: new Date().toISOString() };
}
