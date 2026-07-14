function showModal(title, bodyHtml, onSave) {
  const modal = document.getElementById('modal');
  modal.innerHTML = `
    <article>
      <div class="modal-header">
        <h3>${title}</h3>
        <button type="button" class="btn-ghost" id="modalCancel" style="font-size:1.2rem;padding:0.2rem 0.4rem">&times;</button>
      </div>
      <form id="modalForm" method="dialog">
        <div class="modal-body">${bodyHtml}</div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" id="modalCancel2">取消</button>
          <button type="submit" class="btn-primary" id="modalSave">保存</button>
        </div>
      </form>
    </article>
  `;
  modal.showModal();

  const closeModal = () => modal.close();
  document.getElementById('modalCancel').addEventListener('click', closeModal);
  document.getElementById('modalCancel2').addEventListener('click', closeModal);

  document.getElementById('modalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    const saveBtn = document.getElementById('modalSave');
    saveBtn.disabled = true;
    saveBtn.textContent = '保存中...';
    try {
      await onSave(data);
      modal.close();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = '保存';
    }
  });

  return new Promise((resolve) => {
    modal.addEventListener('close', () => { modal.innerHTML = ''; resolve(null); }, { once: true });
  });
}

function showToast(message, type = 'success') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-wrap';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function renderTable(headers, rows, rowRenderer) {
  if (!rows || rows.length === 0) return '<p style="color:var(--text-muted);padding:1rem 0;text-align:center">暂无数据</p>';
  let html = '<div style="overflow-x:auto"><table><thead><tr>';
  headers.forEach(h => { html += `<th>${h}</th>`; });
  html += '<th style="width:120px">操作</th></tr></thead><tbody>';
  rows.forEach(row => { html += rowRenderer(row); });
  html += '</tbody></table></div>';
  return html;
}

function confirmDelete(message, callback) {
  if (confirm(message)) callback();
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr + (dateStr.includes('T') ? '' : 'T00:00:00'));
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('zh-CN');
}

function outcomeBadge(outcome) {
  if (!outcome) return '-';
  const map = {
    'success': '<span class="badge-success">成功</span>',
    'partial': '<span class="badge-partial">部分成功</span>',
    'failed': '<span class="badge-failed">失败</span>'
  };
  return map[outcome] || outcome;
}
