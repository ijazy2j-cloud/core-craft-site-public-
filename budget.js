'use strict';

// ── Constants ──────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'ccraft_budget_v1';

const CATEGORIES = [
  { id: 'housing',       label: 'Housing / Rent',  icon: '🏠', type: 'essential' },
  { id: 'utilities',     label: 'Utilities',        icon: '⚡', type: 'essential' },
  { id: 'groceries',     label: 'Groceries',        icon: '🛒', type: 'essential' },
  { id: 'transport',     label: 'Transport',        icon: '🚗', type: 'essential' },
  { id: 'healthcare',    label: 'Healthcare',       icon: '🏥', type: 'essential' },
  { id: 'insurance',     label: 'Insurance',        icon: '🛡️', type: 'essential' },
  { id: 'education',     label: 'Education',        icon: '📚', type: 'essential' },
  { id: 'debt',          label: 'Debt Payments',    icon: '💳', type: 'essential' },
  { id: 'dining',        label: 'Dining Out',       icon: '🍽️', type: 'lifestyle' },
  { id: 'shopping',      label: 'Shopping',         icon: '🛍️', type: 'lifestyle' },
  { id: 'subscriptions', label: 'Subscriptions',    icon: '📱', type: 'lifestyle' },
  { id: 'personalcare',  label: 'Personal Care',    icon: '💆', type: 'lifestyle' },
  { id: 'entertainment', label: 'Entertainment',    icon: '🎮', type: 'fun' },
  { id: 'travel',        label: 'Travel',           icon: '✈️', type: 'fun' },
  { id: 'hobbies',       label: 'Hobbies',          icon: '🎯', type: 'fun' },
  { id: 'gifts',         label: 'Gifts',            icon: '🎁', type: 'fun' },
  { id: 'social',        label: 'Social / Drinks',  icon: '🍻', type: 'fun' },
  { id: 'misc',          label: 'Miscellaneous',    icon: '🎲', type: 'fun' },
];

const TYPE_CFG = {
  essential: { label: 'Essential', color: '#0ea5a6', bg: '#ecfeff' },
  lifestyle: { label: 'Lifestyle', color: '#8b5cf6', bg: '#f3f0ff' },
  fun:       { label: 'Fun',       color: '#f59e0b', bg: '#fffbeb' },
};

const DEFAULT_SETTINGS = {
  person1: 'You',
  person2: 'Partner',
  currency: '$',
  income: 0,
  funBudgetPct: 15,
};

// ── State ──────────────────────────────────────────────────────────────────────

const state = {
  settings: { ...DEFAULT_SETTINGS },
  month: todayMonthKey(),
  person: 'all',
  tab: 'dashboard',
  data: {},
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function todayMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function fmtMonthKey(key) {
  const [y, m] = key.split('-');
  return new Date(+y, +m - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function fmt(n) {
  const sym = state.settings.currency;
  return `${sym}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function catById(id) {
  return CATEGORIES.find(c => c.id === id);
}

function personName(p) {
  return p === 'p1' ? state.settings.person1 : state.settings.person2;
}

// ── Storage ────────────────────────────────────────────────────────────────────

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings: state.settings, data: state.data }));
}

function hydrate() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    state.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
    state.data = parsed.data || {};
    return true;
  } catch {
    return false;
  }
}

// ── Data CRUD ──────────────────────────────────────────────────────────────────

function monthData(key) {
  if (!state.data[key]) state.data[key] = { expenses: [], budgets: {} };
  return state.data[key];
}

function getExpenses(month, person) {
  const { expenses } = monthData(month);
  return person === 'all' ? [...expenses] : expenses.filter(e => e.person === person);
}

function addExpense(exp) {
  const md = monthData(state.month);
  md.expenses.push(exp);
  md.expenses.sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);
  persist();
}

function removeExpense(id) {
  const md = monthData(state.month);
  md.expenses = md.expenses.filter(e => e.id !== id);
  persist();
}

function saveBudgets(budgets) {
  monthData(state.month).budgets = budgets;
  persist();
}

function getBudgets() {
  return monthData(state.month).budgets;
}

// ── Calculations ───────────────────────────────────────────────────────────────

function calcStats(expenses, income) {
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byType = { essential: 0, lifestyle: 0, fun: 0 };
  const byCategory = {};
  const byPerson = { p1: 0, p2: 0 };

  for (const e of expenses) {
    byType[e.type] = (byType[e.type] || 0) + e.amount;
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
    byPerson[e.person] = (byPerson[e.person] || 0) + e.amount;
  }

  return {
    total,
    remaining: income - total,
    savingsRate: income > 0 ? ((income - total) / income) * 100 : 0,
    spentPct:   income > 0 ? (total / income) * 100 : 0,
    byType, byCategory, byPerson,
    funPct:          total  > 0 ? ((byType.fun || 0) / total) * 100 : 0,
    funOfIncomePct:  income > 0 ? ((byType.fun || 0) / income) * 100 : 0,
  };
}

// ── Render: Stats Bar ──────────────────────────────────────────────────────────

function renderStats() {
  const { income, funBudgetPct } = state.settings;
  const expenses = getExpenses(state.month, state.person);
  const s = calcStats(expenses, income);

  el('statIncome').textContent    = fmt(income);
  el('statSpent').textContent     = fmt(s.total);
  el('statRemaining').textContent = (s.remaining < 0 ? '-' : '') + fmt(s.remaining);
  el('statFun').textContent       = fmt(s.byType.fun || 0);

  el('statRemaining').className = 'stat-value ' + (s.remaining < 0 ? 'negative' : 'positive');

  const funLimit = income * funBudgetPct / 100;
  el('statFun').className = 'stat-value ' + ((s.byType.fun || 0) > funLimit ? 'negative' : 'fun');

  const pct = Math.min(s.spentPct, 100);
  const fill = el('spendingProgress');
  fill.style.width = pct + '%';
  fill.className   = 'progress-fill' + (pct >= 90 ? ' critical' : pct >= 75 ? ' warning' : '');

  el('progressLabel').textContent = `${s.spentPct.toFixed(0)}% of income spent this month`;

  const alertEl = el('progressAlert');
  if (s.remaining < 0) {
    alertEl.textContent = `⚠️ Over by ${fmt(Math.abs(s.remaining))}`;
    alertEl.classList.remove('hidden');
  } else {
    alertEl.classList.add('hidden');
  }
}

// ── Render: Dashboard ──────────────────────────────────────────────────────────

function renderDashboard() {
  const { income } = state.settings;
  const allExp  = getExpenses(state.month, 'all');
  const filtExp = getExpenses(state.month, state.person);
  const allStats  = calcStats(allExp,  income);
  const filtStats = calcStats(filtExp, income);

  // Person cards (always show combined data)
  const p1Total = allStats.byPerson.p1 || 0;
  const p2Total = allStats.byPerson.p2 || 0;
  const total   = allStats.total;

  el('p1CardAmount').textContent = fmt(p1Total);
  el('p2CardAmount').textContent = fmt(p2Total);
  el('p1CardPct').textContent    = total > 0 ? `${((p1Total / total) * 100).toFixed(0)}% of total` : '0% of total';
  el('p2CardPct').textContent    = total > 0 ? `${((p2Total / total) * 100).toFixed(0)}% of total` : '0% of total';
  el('p1BarFill').style.width   = total > 0 ? `${(p1Total / total) * 100}%` : '0%';
  el('p2BarFill').style.width   = total > 0 ? `${(p2Total / total) * 100}%` : '0%';

  renderTypeSplit(filtStats);
  renderCategoryChart(filtStats);
  renderExpenseList(filtExp.slice(0, 5), 'recentExpenses', true);
}

function renderTypeSplit(stats) {
  const container = el('typeSplit');
  if (stats.total === 0) {
    container.innerHTML = '<div class="empty-state">No expenses yet this month.</div>';
    return;
  }
  container.innerHTML = ['essential', 'lifestyle', 'fun'].map(type => {
    const amount = stats.byType[type] || 0;
    const pct    = (amount / stats.total) * 100;
    const cfg    = TYPE_CFG[type];
    return `<div class="type-row">
      <div class="type-info">
        <span class="type-dot" style="background:${cfg.color}"></span>
        <span class="type-label">${cfg.label}</span>
        <span class="type-amount">${fmt(amount)}</span>
      </div>
      <div class="type-bar-wrap">
        <div class="type-bar-fill" style="width:${pct}%;background:${cfg.color}"></div>
      </div>
      <div class="type-pct">${pct.toFixed(0)}%</div>
    </div>`;
  }).join('');
}

function renderCategoryChart(stats) {
  const container = el('categoryChart');
  if (stats.total === 0) {
    container.innerHTML = '<div class="empty-state">Add expenses to see category breakdown.</div>';
    return;
  }
  const sorted = Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 8);
  container.innerHTML = sorted.map(([catId, amount]) => {
    const cat = catById(catId);
    if (!cat) return '';
    const pct = (amount / stats.total) * 100;
    const cfg = TYPE_CFG[cat.type];
    return `<div class="cat-bar-row">
      <div class="cat-bar-label"><span>${cat.icon}</span><span>${cat.label}</span></div>
      <div class="cat-bar-track">
        <div class="cat-bar-fill" style="width:${pct}%;background:${cfg.color}"></div>
      </div>
      <div class="cat-bar-meta">
        <span class="cat-bar-amount">${fmt(amount)}</span>
        <span class="cat-bar-pct">${pct.toFixed(0)}%</span>
      </div>
    </div>`;
  }).join('');
}

// ── Render: Expense List ───────────────────────────────────────────────────────

function renderExpenseList(expenses, containerId, compact = false) {
  const container = el(containerId);
  if (!expenses.length) {
    container.innerHTML = '<div class="empty-state">No expenses to show.</div>';
    return;
  }
  container.innerHTML = expenses.map(e => {
    const cat = catById(e.category);
    const cfg = TYPE_CFG[e.type] || TYPE_CFG.misc;
    const dateStr = new Date(e.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `<div class="expense-item">
      <div class="expense-icon" style="background:${cfg.bg}">${cat ? cat.icon : '💰'}</div>
      <div class="expense-info">
        <div class="expense-top">
          <span class="expense-cat">${cat ? cat.label : e.category}</span>
          <span class="expense-amount">${fmt(e.amount)}</span>
        </div>
        <div class="expense-bottom">
          <span class="expense-person ${e.person}">${personName(e.person)}</span>
          <span class="expense-date">${dateStr}</span>
          ${e.description ? `<span class="expense-desc">${escHtml(e.description)}</span>` : ''}
          <span class="expense-type-badge" style="background:${cfg.bg};color:${cfg.color}">${cfg.label}</span>
        </div>
      </div>
      ${!compact ? `<button class="delete-btn" data-id="${e.id}" aria-label="Delete expense">✕</button>` : ''}
    </div>`;
  }).join('');

  if (!compact) {
    container.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (confirm('Delete this expense?')) {
          removeExpense(btn.dataset.id);
          renderAll();
        }
      });
    });
  }
}

function escHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Render: Budgets ────────────────────────────────────────────────────────────

function renderBudgets() {
  const budgets   = getBudgets();
  const allExp    = getExpenses(state.month, 'all');
  const { byCategory } = calcStats(allExp, state.settings.income);
  const sym       = state.settings.currency;

  el('budgetsList').innerHTML = CATEGORIES.map(cat => {
    const limit = budgets[cat.id] || 0;
    const spent = byCategory[cat.id] || 0;
    const pct   = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
    const cfg   = TYPE_CFG[cat.type];
    const over  = limit > 0 && spent > limit;
    const near  = limit > 0 && pct >= 80 && !over;

    return `<div class="budget-item">
      <div class="budget-header">
        <div class="budget-label">
          <span class="budget-icon">${cat.icon}</span>
          <span>${cat.label}</span>
          <span class="budget-type-tag" style="background:${cfg.bg};color:${cfg.color}">${cfg.label}</span>
        </div>
        <div class="budget-amounts">
          <span class="budget-spent ${over ? 'over' : ''}">${fmt(spent)}</span>
          <span class="budget-sep">/</span>
          <div class="budget-input-wrap">
            <span class="budget-currency">${sym}</span>
            <input type="number" class="budget-input" data-cat="${cat.id}"
                   value="${limit > 0 ? limit : ''}" placeholder="No limit" min="0" step="1" />
          </div>
        </div>
      </div>
      ${limit > 0 ? `<div class="budget-progress">
        <div class="budget-bar-track">
          <div class="budget-bar-fill ${over ? 'over' : near ? 'near' : ''}"
               style="width:${pct}%;background:${over ? '#ef4444' : near ? '#f59e0b' : cfg.color}"></div>
        </div>
        <span class="budget-bar-pct ${over ? 'over' : ''}">${over ? '⚠️ OVER!' : pct.toFixed(0) + '%'}</span>
      </div>` : ''}
    </div>`;
  }).join('');
}

// ── Render: History ────────────────────────────────────────────────────────────

function renderHistory() {
  const personF   = el('historyPersonFilter').value;
  const catF      = el('historyCategoryFilter').value;
  const typeF     = el('historyTypeFilter').value;

  let expenses = getExpenses(state.month, 'all');
  if (personF !== 'all') expenses = expenses.filter(e => e.person === personF);
  if (catF    !== 'all') expenses = expenses.filter(e => e.category === catF);
  if (typeF   !== 'all') expenses = expenses.filter(e => e.type === typeF);

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  el('historySummary').innerHTML =
    `<span>${expenses.length} transaction${expenses.length !== 1 ? 's' : ''}</span>
     <span class="history-total">Total: ${fmt(total)}</span>`;

  renderExpenseList(expenses, 'historyList', false);
}

function populateCategoryFilter() {
  const sel = el('historyCategoryFilter');
  sel.innerHTML = '<option value="all">All Categories</option>' +
    CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${c.label}</option>`).join('');
}

// ── Render: Insights ───────────────────────────────────────────────────────────

function renderInsights() {
  const { income, funBudgetPct, person1, person2 } = state.settings;
  const allExp = getExpenses(state.month, 'all');
  const s      = calcStats(allExp, income);
  const budgets = getBudgets();
  const funLimit = income * funBudgetPct / 100;
  const funSpent = s.byType.fun || 0;

  const cards = [];

  // 1. Financial health
  const sr = s.savingsRate;
  const [healthLabel, healthColor, healthIcon] =
    sr >= 20 ? ['Excellent — great job! 🌟', '#10b981', '🌟'] :
    sr >= 10  ? ['Good — on track ✅',        '#0ea5a6', '✅'] :
    sr >= 0   ? ['Tight — watch spending ⚠️', '#f59e0b', '⚠️'] :
                ['Over Budget 🚨',             '#ef4444', '🚨'];

  cards.push({ title: 'Financial Health', icon: healthIcon, color: healthColor, body: `
    <div class="insight-health">
      <div class="health-status" style="color:${healthColor}">${healthLabel}</div>
      <div class="health-metrics">
        <div class="hm-item"><span>Spent</span><strong>${fmt(s.total)}</strong></div>
        <div class="hm-item"><span>Remaining</span><strong style="color:${s.remaining < 0 ? '#ef4444' : '#10b981'}">${(s.remaining < 0 ? '-' : '') + fmt(s.remaining)}</strong></div>
        <div class="hm-item"><span>Savings Rate</span><strong>${sr.toFixed(1)}%</strong></div>
      </div>
    </div>` });

  // 2. Fun spending tracker
  const funOver = funSpent > funLimit;
  const funPctUsed = funLimit > 0 ? Math.min((funSpent / funLimit) * 100, 200) : 0;
  const topFunCatLabel = topFunCat(s.byCategory);
  const funReco = funOver
    ? `You've exceeded your fun budget by ${fmt(funSpent - funLimit)}. Consider cutting back on ${topFunCatLabel}.`
    : funPctUsed >= 80
      ? `You're at ${funPctUsed.toFixed(0)}% of your fun budget — slow down on ${topFunCatLabel}.`
      : `Fun spending is well-controlled at ${s.funOfIncomePct.toFixed(0)}% of income. Keep it up!`;

  cards.push({ title: 'Fun Spending Tracker', icon: '🎉', color: funOver ? '#ef4444' : '#f59e0b', body: `
    <div>
      <div class="fun-numbers">
        <div class="fun-num"><span>Spent on Fun</span><strong style="color:${funOver ? '#ef4444' : '#f59e0b'}">${fmt(funSpent)}</strong></div>
        <div class="fun-num"><span>Fun Budget</span><strong>${fmt(funLimit)}</strong></div>
        <div class="fun-num"><span>Status</span><strong style="color:${funOver ? '#ef4444' : '#10b981'}">${funOver ? '⚠️ Over' : '✅ OK'}</strong></div>
      </div>
      <div class="fun-bar-wrap">
        <div class="fun-bar-track">
          <div class="fun-bar-fill" style="width:${Math.min(funPctUsed, 100)}%;background:${funOver ? '#ef4444' : '#f59e0b'}"></div>
        </div>
        <span>${funPctUsed.toFixed(0)}% of fun budget used</span>
      </div>
      <div class="insight-reco">${funReco}</div>
    </div>` });

  // 3. Budget alerts
  const overBudget = CATEGORIES.map(cat => ({
    cat,
    spent: s.byCategory[cat.id] || 0,
    limit: budgets[cat.id] || 0,
  })).filter(x => x.limit > 0 && x.spent > x.limit);

  if (overBudget.length) {
    cards.push({ title: 'Budget Alerts', icon: '🚨', color: '#ef4444', body: `
      <div class="insight-alerts">
        ${overBudget.map(x => `
          <div class="alert-item">
            <span class="alert-cat">${x.cat.icon} ${x.cat.label}</span>
            <span class="alert-over">+${fmt(x.spent - x.limit)} over limit</span>
          </div>`).join('')}
      </div>` });
  }

  // 4. Who spent more?
  const p1s = s.byPerson.p1 || 0;
  const p2s = s.byPerson.p2 || 0;
  if (p1s > 0 || p2s > 0) {
    const diff = Math.abs(p1s - p2s);
    const bigger = p1s > p2s ? person1 : person2;
    cards.push({ title: 'Who Spent More?', icon: '👥', color: '#8b5cf6', body: `
      <div class="insight-persons">
        <div class="person-insight-row">
          <span class="pi-name">${person1}</span>
          <div class="pi-bar-wrap"><div class="pi-bar" style="width:${s.total > 0 ? (p1s / s.total) * 100 : 50}%;background:#0ea5a6"></div></div>
          <span class="pi-amount">${fmt(p1s)}</span>
        </div>
        <div class="person-insight-row">
          <span class="pi-name">${person2}</span>
          <div class="pi-bar-wrap"><div class="pi-bar" style="width:${s.total > 0 ? (p2s / s.total) * 100 : 50}%;background:#8b5cf6"></div></div>
          <span class="pi-amount">${fmt(p2s)}</span>
        </div>
        ${diff > 0.01 ? `<div class="insight-reco">${bigger} spent ${fmt(diff)} more this month.</div>` : ''}
      </div>` });
  }

  // 5. Top spending categories
  const topCats = Object.entries(s.byCategory)
    .sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id, amt]) => ({ cat: catById(id), amt })).filter(x => x.cat);

  if (topCats.length) {
    cards.push({ title: 'Top Spending Categories', icon: '📊', color: '#0ea5a6', body: `
      <div class="insight-topcats">
        ${topCats.map((x, i) => `
          <div class="topcat-row">
            <span class="topcat-rank">#${i + 1}</span>
            <span class="topcat-icon">${x.cat.icon}</span>
            <span class="topcat-name">${x.cat.label}</span>
            <span class="topcat-amount">${fmt(x.amt)}</span>
          </div>`).join('')}
      </div>` });
  }

  // 6. 50/30/20 Rule
  if (income > 0) {
    const rows = [
      { label: 'Essential needs', target: 50,             actual: ((s.byType.essential || 0) / income) * 100 },
      { label: 'Lifestyle',       target: 30,             actual: ((s.byType.lifestyle || 0) / income) * 100 },
      { label: 'Fun',             target: funBudgetPct,   actual: s.funOfIncomePct },
      { label: 'Savings',         target: 20,             actual: sr < 0 ? 0 : sr },
    ];
    cards.push({ title: '50/30/20 Budget Rule', icon: '📐', color: '#10b981', body: `
      <div class="insight-rule">
        <p class="insight-sub">Your actual spending vs recommended allocation:</p>
        ${rows.map(r => {
          const cls = r.actual > r.target + 5 ? 'over' : r.actual < r.target - 5 ? 'under' : 'good';
          return `<div class="rule-row">
            <div class="rule-label"><span>${r.label}</span><span class="rule-target">Target ${r.target}%</span></div>
            <div class="rule-bar-track" style="position:relative">
              <div class="rule-bar-target" style="width:${r.target}%"></div>
              <div class="rule-bar-actual ${cls}" style="width:${Math.min(r.actual, 100)}%"></div>
            </div>
            <span class="rule-actual ${cls === 'over' ? 'over' : ''}">${r.actual.toFixed(0)}%</span>
          </div>`;
        }).join('')}
      </div>` });
  }

  el('insightsGrid').innerHTML = cards.map(c => `
    <div class="insight-card">
      <div class="insight-card-header">
        <span class="insight-card-icon">${c.icon}</span>
        <h3 class="insight-card-title" style="color:${c.color}">${c.title}</h3>
      </div>
      <div class="insight-card-body">${c.body}</div>
    </div>`).join('') || '<div class="empty-state">Add expenses to see insights.</div>';
}

function topFunCat(byCategory) {
  const funIds = CATEGORIES.filter(c => c.type === 'fun').map(c => c.id);
  const top = Object.entries(byCategory).filter(([id]) => funIds.includes(id)).sort((a, b) => b[1] - a[1])[0];
  if (!top) return 'fun spending';
  const cat = catById(top[0]);
  return cat ? cat.label : 'fun spending';
}

// ── Render: Category Grid ──────────────────────────────────────────────────────

function renderCategoryGrid() {
  const grid = el('categoryGrid');
  grid.innerHTML = ['essential', 'lifestyle', 'fun'].map(type => {
    const cats = CATEGORIES.filter(c => c.type === type);
    const cfg  = TYPE_CFG[type];
    return `<div class="cat-group">
      <div class="cat-group-label" style="color:${cfg.color}">${cfg.label}</div>
      <div class="cat-chips">
        ${cats.map(cat => `
          <button type="button" class="cat-chip" data-cat="${cat.id}" data-type="${cat.type}">
            <span>${cat.icon}</span>
            <span>${cat.label.split('/')[0].trim()}</span>
          </button>`).join('')}
      </div>
    </div>`;
  }).join('');

  grid.querySelectorAll('.cat-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      grid.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      el('expCategory').value = chip.dataset.cat;
      el('catHint').style.display = 'none';
    });
  });
}

// ── Render All ─────────────────────────────────────────────────────────────────

function renderAll() {
  syncLabels();
  renderStats();
  renderDashboard();
  renderBudgets();
  renderHistory();
  renderInsights();
}

function syncLabels() {
  const { person1, person2, currency } = state.settings;
  el('filterP1').textContent      = person1;
  el('filterP2').textContent      = person2;
  el('p1CardName').textContent    = person1;
  el('p2CardName').textContent    = person2;
  el('radioPerson1').textContent  = person1;
  el('radioPerson2').textContent  = person2;
  el('monthDisplay').textContent  = fmtMonthKey(state.month);
  el('currencyPrefix').textContent = currency;
  el('historyPersonFilter').options[1].text = person1;
  el('historyPersonFilter').options[2].text = person2;
}

// ── DOM helper ─────────────────────────────────────────────────────────────────

function el(id) { return document.getElementById(id); }

// ── Events ─────────────────────────────────────────────────────────────────────

function bindEvents() {

  // Setup form
  el('setupForm').addEventListener('submit', e => {
    e.preventDefault();
    state.settings.person1      = el('person1Name').value.trim() || 'You';
    state.settings.person2      = el('person2Name').value.trim() || 'Partner';
    state.settings.currency     = el('setupCurrency').value;
    state.settings.income       = parseFloat(el('setupIncome').value) || 0;
    state.settings.funBudgetPct = parseFloat(el('funBudgetPct').value) || 15;
    persist();
    el('setupOverlay').classList.add('hidden');
    el('app').classList.remove('hidden');
    renderAll();
  });

  // Settings modal open/close
  el('openSettings').addEventListener('click', () => {
    const s = state.settings;
    el('sPersonName1').value  = s.person1;
    el('sPersonName2').value  = s.person2;
    el('sCurrency').value     = s.currency;
    el('sIncome').value       = s.income;
    el('sFunBudgetPct').value = s.funBudgetPct;
    el('settingsOverlay').classList.remove('hidden');
  });
  el('closeSettings').addEventListener('click',  () => el('settingsOverlay').classList.add('hidden'));
  el('cancelSettings').addEventListener('click', () => el('settingsOverlay').classList.add('hidden'));

  el('settingsForm').addEventListener('submit', e => {
    e.preventDefault();
    state.settings.person1      = el('sPersonName1').value.trim() || 'You';
    state.settings.person2      = el('sPersonName2').value.trim() || 'Partner';
    state.settings.currency     = el('sCurrency').value;
    state.settings.income       = parseFloat(el('sIncome').value) || 0;
    state.settings.funBudgetPct = parseFloat(el('sFunBudgetPct').value) || 15;
    persist();
    el('settingsOverlay').classList.add('hidden');
    renderAll();
  });

  el('clearAllData').addEventListener('click', () => {
    if (confirm('This will permanently delete all budget data. Continue?')) {
      localStorage.removeItem(STORAGE_KEY);
      location.reload();
    }
  });

  // Month navigation
  el('prevMonth').addEventListener('click', () => {
    const [y, m] = state.month.split('-').map(Number);
    const d = new Date(y, m - 2);
    state.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    renderAll();
  });
  el('nextMonth').addEventListener('click', () => {
    const [y, m] = state.month.split('-').map(Number);
    const d = new Date(y, m);
    state.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    renderAll();
  });

  // Person toggle
  document.querySelectorAll('.person-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.person-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.person = btn.dataset.person;
      renderStats();
      renderDashboard();
    });
  });

  // Tab navigation
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      state.tab = btn.dataset.tab;
      el(`panel-${state.tab}`).classList.add('active');
    });
  });

  // "View all" link buttons that switch tabs
  document.querySelectorAll('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.querySelector(`.tab-btn[data-tab="${btn.dataset.goto}"]`);
      if (target) target.click();
    });
  });

  // Expense form
  el('expDate').value = todayStr();
  el('expenseForm').addEventListener('submit', e => {
    e.preventDefault();
    const catId = el('expCategory').value;
    if (!catId) {
      el('catHint').style.display = 'block';
      return;
    }
    const cat = catById(catId);
    const expense = {
      id:          uid(),
      person:      document.querySelector('input[name="person"]:checked').value,
      category:    catId,
      type:        cat.type,
      amount:      parseFloat(el('expAmount').value),
      date:        el('expDate').value,
      description: el('expDesc').value.trim(),
      timestamp:   Date.now(),
    };
    addExpense(expense);

    // Reset
    el('expAmount').value = '';
    el('expDesc').value   = '';
    el('expDate').value   = todayStr();
    el('expCategory').value = '';
    document.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));

    const toast = el('successToast');
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);

    renderAll();
  });

  // Save budgets
  el('saveBudgets').addEventListener('click', () => {
    const budgets = {};
    document.querySelectorAll('.budget-input').forEach(input => {
      const val = parseFloat(input.value);
      if (!isNaN(val) && val > 0) budgets[input.dataset.cat] = val;
    });
    saveBudgets(budgets);
    renderBudgets();
    renderInsights();
    const btn = el('saveBudgets');
    btn.textContent = '✅ Saved!';
    setTimeout(() => { btn.textContent = 'Save Limits'; }, 2000);
  });

  // History filters
  ['historyPersonFilter', 'historyCategoryFilter', 'historyTypeFilter'].forEach(id => {
    el(id).addEventListener('change', renderHistory);
  });
}

// ── Init ───────────────────────────────────────────────────────────────────────

function init() {
  const hasData = hydrate();
  state.month = todayMonthKey();

  renderCategoryGrid();
  populateCategoryFilter();
  bindEvents();

  if (hasData && state.settings.income > 0) {
    el('setupOverlay').classList.add('hidden');
    el('app').classList.remove('hidden');
    renderAll();
  }
}

document.addEventListener('DOMContentLoaded', init);
