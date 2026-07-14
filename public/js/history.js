let historyPage = 0;
const HISTORY_PAGE_SIZE = 20;

async function loadHistory(page = 0) {
  try {
    historyPage = page;
    const projectId = document.getElementById('filterProject')?.value || '';
    const toolId = document.getElementById('filterTool')?.value || '';
    const modelId = document.getElementById('filterModel')?.value || '';
    const q = document.getElementById('filterSearch')?.value || '';

    const params = new URLSearchParams({ limit: HISTORY_PAGE_SIZE, offset: page * HISTORY_PAGE_SIZE });
    if (projectId) params.append('projectId', projectId);
    if (toolId) params.append('toolId', toolId);
    if (modelId) params.append('modelId', modelId);
    if (q) params.append('q', q);

    const history = await api.get(`/api/history?${params.toString()}`);
    const headers = ['时间', '项目', '工具', '模型', '任务', '笔记', '结果'];
    let html = renderTable(headers, history, (h) => `
      <tr>
        <td>${formatDate(h.created_at)}</td>
        <td>${h.project_name || '-'}</td>
        <td>${h.tool_name || '-'}</td>
        <td>${h.model_name || '-'}</td>
        <td>${h.task}</td>
        <td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:0.8rem;color:var(--text-muted)">${h.notes || '-'}</td>
        <td>${outcomeBadge(h.outcome)}</td>
        <td class="actions">
          <button class="btn-secondary btn-sm" onclick="editHistory(${h.id})">编辑</button>
          <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除？', () => deleteHistory(${h.id}))">删除</button>
        </td>
      </tr>
    `);

    html += `<div class="pagination">
      <button class="btn-secondary btn-sm" ${page === 0 ? 'disabled' : ''} onclick="loadHistory(${page - 1})">上一页</button>
      <span>第 ${page + 1} 页</span>
      <button class="btn-secondary btn-sm" ${history.length < HISTORY_PAGE_SIZE ? 'disabled' : ''} onclick="loadHistory(${page + 1})">下一页</button>
    </div>`;

    document.getElementById('historyTable').innerHTML = html;
  } catch (err) {
    showToast('加载历史失败: ' + err.message, 'error');
  }
}

async function initHistoryFilters() {
  try {
    const projects = await api.get('/api/projects');
    const tools = await api.get('/api/tools');

    document.getElementById('filterProject').innerHTML = '<option value="">全部项目</option>' +
      projects.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
    document.getElementById('filterTool').innerHTML = '<option value="">全部工具</option>' +
      tools.map(t => `<option value="${t.id}">${t.name}</option>`).join('');

    document.getElementById('filterProject').addEventListener('change', () => loadHistory());
    document.getElementById('filterTool').addEventListener('change', async () => {
      const toolId = document.getElementById('filterTool').value;
      const modelSelect = document.getElementById('filterModel');
      if (toolId) {
        const models = await api.get(`/api/tools/${toolId}/models`);
        modelSelect.innerHTML = '<option value="">全部模型</option>' +
          models.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
        modelSelect.disabled = false;
      } else {
        modelSelect.innerHTML = '<option value="">全部模型</option>';
        modelSelect.disabled = true;
      }
      loadHistory();
    });
    document.getElementById('filterModel').addEventListener('change', () => loadHistory());
    let searchTimer;
    document.getElementById('filterSearch').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => loadHistory(), 400);
    });
  } catch (err) {
    showToast('初始化筛选失败: ' + err.message, 'error');
  }
}

async function editHistory(id) {
  const h = await api.get(`/api/history/${id}`);
  await openQuickRecord({
    id: h.id, project_id: h.project_id, tool_id: h.tool_id, model_id: h.model_id,
    task: h.task, notes: h.notes, outcome: h.outcome,
    started_at: h.started_at, ended_at: h.ended_at
  });
  loadHistory(historyPage);
}

async function deleteHistory(id) {
  try {
    await api.del(`/api/history/${id}`);
    showToast('记录已删除');
    loadHistory(historyPage);
  } catch (err) {
    showToast('删除失败: ' + err.message, 'error');
  }
}

const origNavigateTo = navigateTo;
navigateTo = function(target) {
  origNavigateTo(target);
  if (target === 'history') {
    initHistoryFilters().then(() => loadHistory());
  }
};
