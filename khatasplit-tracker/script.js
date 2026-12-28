(() => {
  const STORAGE_KEYS = {
    expenses: 'ks_expenses_v1',
    udhaar: 'ks_udhaar_v1',
    splits: 'ks_splits_v1',
    theme: 'ks_theme_v1'
  };

  let expenses = JSON.parse(localStorage.getItem(STORAGE_KEYS.expenses)) || [];
  let udhaarList = JSON.parse(localStorage.getItem(STORAGE_KEYS.udhaar)) || [];
  let splitHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.splits)) || [];

  let activeRange = 'all';
  let customStart = '';
  let customEnd = '';

  let participants = ['You', 'Rahul'];
  let categoryChart = null;
  let overviewChart = null;

  const todayISO = () => new Date().toISOString().split('T')[0];

  const formatINR = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    }).format(Number(amount) || 0);

  const formatPDFRupee = (amount) =>
    'Rs. ' +
    new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(Number(amount) || 0);

  const saveAll = () => {
    localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(expenses));
    localStorage.setItem(STORAGE_KEYS.udhaar, JSON.stringify(udhaarList));
    localStorage.setItem(STORAGE_KEYS.splits, JSON.stringify(splitHistory));
  };

  const isInDateRange = (dateStr) => {
    if (!dateStr || activeRange === 'all') return true;
    const itemDate = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (activeRange === 'daily') return itemDate.getTime() === today.getTime();
    if (activeRange === 'weekly') {
      const weekAgo = new Date(today);
      weekAgo.setDate(today.getDate() - 6);
      return itemDate >= weekAgo && itemDate <= today;
    }
    if (activeRange === 'monthly') {
      return itemDate.getMonth() === today.getMonth() && itemDate.getFullYear() === today.getFullYear();
    }
    if (activeRange === 'yearly') return itemDate.getFullYear() === today.getFullYear();
    if (activeRange === 'custom') {
      if (customStart && itemDate < new Date(customStart + 'T00:00:00')) return false;
      if (customEnd && itemDate > new Date(customEnd + 'T00:00:00')) return false;
      return true;
    }
    return true;
  };

  const applyTheme = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    document.getElementById('themeIcon').textContent = theme === 'dark' ? '☀️' : '🌙';
    document.getElementById('themeLabel').textContent = theme === 'dark' ? 'Light' : 'Dark';
    renderCharts();
  };

  const initTheme = () => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme) || 'light';
    applyTheme(saved);
  };

  document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeRange = btn.dataset.range;
      const customBox = document.getElementById('customDateInputs');
      if (activeRange === 'custom') {
        customBox.classList.remove('hidden');
      } else {
        customBox.classList.add('hidden');
        renderAll();
      }
    });
  });

  document.getElementById('applyCustomDate').addEventListener('click', () => {
    customStart = document.getElementById('startDate').value;
    customEnd = document.getElementById('endDate').value;
    renderAll();
  });

  const renderKPIs = () => {
    const filteredExp = expenses.filter((e) => isInDateRange(e.date));
    const filteredUdh = udhaarList.filter((u) => isInDateRange(u.date));

    const totalExp = filteredExp.reduce((sum, e) => sum + Number(e.amount), 0);
    const totalReceive = filteredUdh
      .filter((u) => u.type === 'receive' && !u.settled)
      .reduce((sum, u) => sum + Number(u.amount), 0);
    const totalPay = filteredUdh
      .filter((u) => u.type === 'pay' && !u.settled)
      .reduce((sum, u) => sum + Number(u.amount), 0);
    const netBalance = totalReceive - totalPay;

    document.getElementById('kpiExpense').textContent = formatINR(totalExp);
    document.getElementById('kpiExpenseCount').textContent = `${filteredExp.length} transactions`;
    document.getElementById('kpiReceive').textContent = formatINR(totalReceive);
    document.getElementById('kpiPay').textContent = formatINR(totalPay);

    const netEl = document.getElementById('kpiNet');
    netEl.textContent = formatINR(netBalance);
    netEl.className = 'kpi-value ' + (netBalance >= 0 ? 'text-success' : 'text-danger');
  };

  const renderCharts = () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#e2e8f0' : '#334155';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.15)' : 'rgba(15, 23, 42, 0.08)';

    const filteredExp = expenses.filter((e) => isInDateRange(e.date));
    const filteredUdh = udhaarList.filter((u) => isInDateRange(u.date));

    const catTotals = {};
    filteredExp.forEach((e) => {
      catTotals[e.category] = (catTotals[e.category] || 0) + Number(e.amount);
    });
    const catLabels = Object.keys(catTotals);
    const catData = Object.values(catTotals);

    if (categoryChart) categoryChart.destroy();
    const ctx1 = document.getElementById('categoryChart').getContext('2d');
    categoryChart = new Chart(ctx1, {
      type: 'doughnut',
      data: {
        labels: catLabels.length ? catLabels : ['No Expenses'],
        datasets: [{
          data: catData.length ? catData : [1],
          backgroundColor: catLabels.length
            ? ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#8b5cf6', '#64748b']
            : [isDark ? '#334155' : '#e2e8f0'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'right', labels: { color: textColor, boxWidth: 12 } } }
      }
    });

    const totalExp = filteredExp.reduce((s, e) => s + Number(e.amount), 0);
    const totalReceive = filteredUdh
      .filter((u) => u.type === 'receive' && !u.settled)
      .reduce((s, u) => s + Number(u.amount), 0);
    const totalPay = filteredUdh
      .filter((u) => u.type === 'pay' && !u.settled)
      .reduce((s, u) => s + Number(u.amount), 0);

    if (overviewChart) overviewChart.destroy();
    const ctx2 = document.getElementById('overviewChart').getContext('2d');
    overviewChart = new Chart(ctx2, {
      type: 'bar',
      data: {
        labels: ['Expenses', 'Udhaar Lena', 'Udhaar Dena'],
        datasets: [{
          label: 'Amount (₹)',
          data: [totalExp, totalReceive, totalPay],
          backgroundColor: ['#ef4444', '#10b981', '#f59e0b'],
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    });
  };

  document.getElementById('expenseForm').addEventListener('submit', (e) => {
    e.preventDefault();
    expenses.unshift({
      id: Date.now().toString(),
      title: document.getElementById('expTitle').value.trim(),
      amount: parseFloat(document.getElementById('expAmount').value),
      date: document.getElementById('expDate').value,
      category: document.getElementById('expCategory').value,
      note: document.getElementById('expNote').value.trim()
    });
    saveAll();
    e.target.reset();
    document.getElementById('expDate').value = todayISO();
    renderAll();
  });

  document.getElementById('expenseSearch').addEventListener('input', renderExpenses);

  function renderExpenses() {
    const query = document.getElementById('expenseSearch').value.toLowerCase();
    const tbody = document.getElementById('expenseTableBody');
    const filtered = expenses.filter(
      (e) =>
        isInDateRange(e.date) &&
        (e.title.toLowerCase().includes(query) ||
          e.category.toLowerCase().includes(query) ||
          (e.note && e.note.toLowerCase().includes(query)))
    );

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="muted">No expenses found for this period.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((e) => `
      <tr>
        <td>${e.date}</td>
        <td><strong>${e.title}</strong>${e.note ? `<div class="split-meta">${e.note}</div>` : ''}</td>
        <td>${e.category}</td>
        <td class="text-danger"><strong>${formatINR(e.amount)}</strong></td>
        <td><button class="icon-btn danger" onclick="deleteExpense('${e.id}')">Delete</button></td>
      </tr>`)
      .join('');
  }

  window.deleteExpense = (id) => {
    expenses = expenses.filter((e) => e.id !== id);
    saveAll();
    renderAll();
  };

  document.getElementById('udhaarForm').addEventListener('submit', (e) => {
    e.preventDefault();
    udhaarList.unshift({
      id: Date.now().toString(),
      person: document.getElementById('udhaarPerson').value.trim(),
      type: document.getElementById('udhaarType').value,
      amount: parseFloat(document.getElementById('udhaarAmount').value),
      date: document.getElementById('udhaarDate').value,
      note: document.getElementById('udhaarNote').value.trim(),
      settled: false
    });
    saveAll();
    e.target.reset();
    document.getElementById('udhaarDate').value = todayISO();
    renderAll();
  });

  document.getElementById('udhaarFilterStatus').addEventListener('change', renderUdhaar);

  function renderUdhaar() {
    const statusFilter = document.getElementById('udhaarFilterStatus').value;
    const tbody = document.getElementById('udhaarTableBody');
    const filtered = udhaarList.filter((u) => {
      if (!isInDateRange(u.date)) return false;
      if (statusFilter === 'pending') return !u.settled;
      if (statusFilter === 'settled') return u.settled;
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="muted">No Udhaar entries found.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((u) => `
      <tr>
        <td>${u.date}</td>
        <td><strong>${u.person}</strong>${u.note ? `<div class="split-meta">${u.note}</div>` : ''}</td>
        <td><span class="badge ${u.type === 'receive' ? 'badge-receive' : 'badge-pay'}">
          ${u.type === 'receive' ? 'Lena Hai' : 'Dena Hai'}
        </span></td>
        <td><strong>${formatINR(u.amount)}</strong></td>
        <td><span class="badge ${u.settled ? 'badge-settled' : 'badge-pending'}">
          ${u.settled ? 'Settled' : 'Pending'}
        </span></td>
        <td>
          <div class="action-btns">
            <button class="icon-btn success" onclick="toggleUdhaarSettled('${u.id}')">${u.settled ? 'Undo' : 'Settle'}</button>
            <button class="icon-btn" onclick="downloadUdhaarPDF('${u.id}')">PDF</button>
            <button class="icon-btn danger" onclick="deleteUdhaar('${u.id}')">Del</button>
          </div>
        </td>
      </tr>`)
      .join('');
  }

  window.toggleUdhaarSettled = (id) => {
    const item = udhaarList.find((u) => u.id === id);
    if (item) {
      item.settled = !item.settled;
      saveAll();
      renderAll();
    }
  };

  window.deleteUdhaar = (id) => {
    udhaarList = udhaarList.filter((u) => u.id !== id);
    saveAll();
    renderAll();
  };

  window.downloadUdhaarPDF = (id) => {
    const u = udhaarList.find((item) => item.id === id);
    if (!u || !window.jspdf) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text('KhataSplit - Udhaar Receipt', 20, 22);
    doc.setFontSize(11);
    doc.text(`Receipt ID: #${u.id.slice(-6)}`, 20, 34);
    doc.text(`Date: ${u.date}`, 20, 42);
    doc.line(20, 48, 190, 48);

    doc.setFontSize(12);
    doc.text(`Person: ${u.person}`, 20, 60);
    doc.text(`Type: ${u.type === 'receive' ? 'Lena Hai (Receivable)' : 'Dena Hai (Payable)'}`, 20, 70);
    doc.text(`Amount: ${formatPDFRupee(u.amount)}`, 20, 80);
    doc.text(`Status: ${u.settled ? 'Settled' : 'Pending'}`, 20, 90);
    doc.text(`Note: ${u.note || '-'}`, 20, 100);

    doc.line(20, 114, 190, 114);
    doc.setFontSize(9);
    doc.text('Generated via KhataSplit Expense, Udhaar & Bill Splitter', 20, 124);
    doc.save(`Udhaar_${u.person.replace(/\s+/g, '_')}.pdf`);
  };

  const renderParticipants = () => {
    const wrap = document.getElementById('participantsList');
    wrap.innerHTML = participants
      .map((name, idx) => `
      <span class="chip">
        ${name}
        ${name !== 'You' ? `<button type="button" onclick="removeParticipant(${idx})">&times;</button>` : ''}
      </span>`)
      .join('');

    const paidBySelect = document.getElementById('billPaidBy');
    const prevVal = paidBySelect.value;
    paidBySelect.innerHTML = participants.map((p) => `<option value="${p}">${p}</option>`).join('');
    if (participants.includes(prevVal)) paidBySelect.value = prevVal;

    renderCustomSplitInputs();
    updateSplitPreview();
  };

  window.removeParticipant = (index) => {
    participants.splice(index, 1);
    renderParticipants();
  };

  document.getElementById('addParticipantBtn').addEventListener('click', () => {
    const input = document.getElementById('participantNameInput');
    const name = input.value.trim();
    if (!name || participants.includes(name)) return;
    participants.push(name);
    input.value = '';
    renderParticipants();
  });

  const renderCustomSplitInputs = () => {
    const method = document.getElementById('splitMethod').value;
    const box = document.getElementById('customSplitContainer');
    if (method !== 'custom') {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    const total = parseFloat(document.getElementById('billTotal').value) || 0;
    const equalVal = participants.length ? (total / participants.length).toFixed(2) : '0.00';

    box.innerHTML = participants
      .map((p) => `
      <div class="custom-row">
        <span>${p}</span>
        <input type="number" class="custom-share-input" data-person="${p}" step="0.01" min="0" value="${equalVal}" />
      </div>`)
      .join('');

    box.querySelectorAll('.custom-share-input').forEach((inp) => {
      inp.addEventListener('input', updateSplitPreview);
    });
  };

  const getSplitCalculation = () => {
    const total = parseFloat(document.getElementById('billTotal').value) || 0;
    const paidBy = document.getElementById('billPaidBy').value || 'You';
    const method = document.getElementById('splitMethod').value;

    let shares = [];
    if (method === 'equal') {
      const each = participants.length ? total / participants.length : 0;
      shares = participants.map((name) => ({ name, amount: each }));
    } else {
      const inputs = document.querySelectorAll('.custom-share-input');
      shares = Array.from(inputs).map((inp) => ({
        name: inp.dataset.person,
        amount: parseFloat(inp.value) || 0
      }));
    }

    const allocated = shares.reduce((s, item) => s + item.amount, 0);
    return { total, paidBy, method, shares, diff: total - allocated };
  };

  const updateSplitPreview = () => {
    const preview = document.getElementById('splitPreview');
    const { total, paidBy, shares, diff } = getSplitCalculation();

    if (total <= 0 || participants.length < 2) {
      preview.innerHTML = `<p class="muted">Enter total bill (> ₹0) and at least 2 participants.</p>`;
      return;
    }

    const lines = shares
      .map((s) => {
        if (s.name === paidBy) {
          return `<li><strong>${s.name}</strong> (Paid Bill) — Own share: ${formatINR(s.amount)}</li>`;
        }
        return `<li><strong>${s.name}</strong> owes <strong>${paidBy}</strong>: <span class="text-success"><strong>${formatINR(s.amount)}</strong></span></li>`;
      })
      .join('');

    const warning =
      Math.abs(diff) > 0.05
        ? `<p class="text-danger" style="margin-top:6px;">Unallocated difference: ${formatINR(diff)}</p>`
        : '';

    preview.innerHTML = `<strong>Split Breakdown:</strong><ul>${lines}</ul>${warning}`;
  };

  ['billTotal', 'billPaidBy', 'splitMethod'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      if (id === 'splitMethod' || id === 'billTotal') renderCustomSplitInputs();
      updateSplitPreview();
    });
  });

  document.getElementById('saveSplitBtn').addEventListener('click', () => {
    const title = document.getElementById('billTitle').value.trim() || 'Group Bill Split';
    const date = document.getElementById('billDate').value || todayISO();
    const { total, paidBy, method, shares, diff } = getSplitCalculation();

    if (total <= 0 || participants.length < 2) {
      alert('Please enter a valid bill amount and at least 2 participants.');
      return;
    }
    if (method === 'custom' && Math.abs(diff) > 0.05) {
      alert(`Custom amounts must add up to ${formatINR(total)}. Difference: ${formatINR(diff)}`);
      return;
    }

    splitHistory.unshift({ id: Date.now().toString(), title, date, total, paidBy, method, shares });

    if (document.getElementById('syncToUdhaar').checked) {
      shares.forEach((s) => {
        if (s.amount <= 0) return;
        if (paidBy === 'You' && s.name !== 'You') {
          udhaarList.unshift({
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            person: s.name,
            type: 'receive',
            amount: Number(s.amount.toFixed(2)),
            date,
            note: `Bill Split: ${title}`,
            settled: false
          });
        } else if (paidBy !== 'You' && s.name === 'You') {
          udhaarList.unshift({
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            person: paidBy,
            type: 'pay',
            amount: Number(s.amount.toFixed(2)),
            date,
            note: `Bill Split: ${title}`,
            settled: false
          });
        }
      });
    }

    if (document.getElementById('syncMyExpense').checked) {
      const myShare = shares.find((s) => s.name === 'You');
      if (myShare && myShare.amount > 0) {
        expenses.unshift({
          id: `${Date.now()}_exp`,
          title: `${title} (My Split Share)`,
          amount: Number(myShare.amount.toFixed(2)),
          date,
          category: 'Food & Dining',
          note: `Paid by ${paidBy}`
        });
      }
    }

    saveAll();
    document.getElementById('billTitle').value = '';
    document.getElementById('billTotal').value = '';
    updateSplitPreview();
    renderAll();
  });

  const generateSplitPDF = (record) => {
    if (!window.jspdf) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text('KhataSplit - Bill Split Summary', 20, 22);
    doc.setFontSize(11);
    doc.text(`Bill: ${record.title}`, 20, 34);
    doc.text(`Date: ${record.date}`, 20, 42);
    doc.text(`Total Amount: ${formatPDFRupee(record.total)}`, 20, 50);
    doc.text(`Paid By: ${record.paidBy}`, 20, 58);
    doc.line(20, 64, 190, 64);

    let y = 76;
    doc.setFontSize(12);
    doc.text('Settlement Breakdown:', 20, y);
    y += 10;

    doc.setFontSize(11);
    record.shares.forEach((s) => {
      const line =
        s.name === record.paidBy
          ? `${s.name} (Paid Bill) - Own share: ${formatPDFRupee(s.amount)}`
          : `${s.name} owes ${record.paidBy}: ${formatPDFRupee(s.amount)}`;
      doc.text(line, 24, y);
      y += 9;
    });

    doc.line(20, y + 6, 190, y + 6);
    doc.setFontSize(9);
    doc.text('Generated via KhataSplit', 20, y + 15);
    doc.save(`Split_${record.title.replace(/\s+/g, '_')}.pdf`);
  };

  document.getElementById('downloadSplitPdfBtn').addEventListener('click', () => {
    const title = document.getElementById('billTitle').value.trim() || 'Bill_Split';
    const date = document.getElementById('billDate').value || todayISO();
    const { total, paidBy, method, shares } = getSplitCalculation();
    if (total <= 0) return alert('Enter a bill total first.');
    generateSplitPDF({ title, date, total, paidBy, method, shares });
  });

  window.downloadSavedSplitPDF = (id) => {
    const rec = splitHistory.find((s) => s.id === id);
    if (rec) generateSplitPDF(rec);
  };

  window.deleteSplit = (id) => {
    splitHistory = splitHistory.filter((s) => s.id !== id);
    saveAll();
    renderSplitHistory();
  };

  function renderSplitHistory() {
    const list = document.getElementById('splitHistoryList');
    if (!splitHistory.length) {
      list.innerHTML = `<p class="muted">No saved bill splits yet.</p>`;
      return;
    }
    list.innerHTML = splitHistory
      .map((s) => `
      <div class="split-item">
        <div class="split-item-top">
          <div>
            <strong>${s.title}</strong>
            <div class="split-meta">${s.date} • Paid by <strong>${s.paidBy}</strong> • ${s.shares.length} people</div>
          </div>
          <div class="action-btns">
            <strong>${formatINR(s.total)}</strong>
            <button class="icon-btn" onclick="downloadSavedSplitPDF('${s.id}')">PDF</button>
            <button class="icon-btn danger" onclick="deleteSplit('${s.id}')">Del</button>
          </div>
        </div>
        <div class="split-meta">
          ${s.shares.map((sh) => `${sh.name}: ${formatINR(sh.amount)}`).join(' | ')}
        </div>
      </div>`)
      .join('');
  }

  const renderAll = () => {
    renderKPIs();
    renderExpenses();
    renderUdhaar();
    renderSplitHistory();
    renderCharts();
  };

  document.getElementById('expDate').value = todayISO();
  document.getElementById('udhaarDate').value = todayISO();
  document.getElementById('billDate').value = todayISO();

  renderParticipants();
  initTheme();
  renderAll();
})();
