async function loadDashboard() {
  try {
    const stats = await api.get('/api/stats');
    const { projectCount, toolCount, modelCount, pluginCount, historyCount, recentHistory, dashboardProjects, tools } = stats;

    document.getElementById('statsGrid').innerHTML = `
      <div class="stat-card"><div class="stat-value">${projectCount}</div><div class="stat-label">项目</div></div>
      <div class="stat-card"><div class="stat-value">${toolCount}</div><div class="stat-label">工具</div></div>
      <div class="stat-card"><div class="stat-value">${modelCount}</div><div class="stat-label">模型</div></div>
      <div class="stat-card"><div class="stat-value">${pluginCount}</div><div class="stat-label">插件/Skill</div></div>
      <div class="stat-card"><div class="stat-value">${historyCount}</div><div class="stat-label">使用记录</div></div>
    `;

    // Tool bar
    if (tools && tools.length > 0) {
      document.getElementById('toolBar').innerHTML = tools.map(t => {
        const cls = t.name.toLowerCase().replace(/[^a-z]/g, '');
        return `<div class="tool-badge ${cls}">
          <span>${t.name}</span>
          <span class="count">${t.projectCount}</span>
          <span style="font-size:0.7rem">个项目</span>
        </div>`;
      }).join('');
    }

    // Project cards
    if (dashboardProjects && dashboardProjects.length > 0) {
      document.getElementById('projectGrid').innerHTML = dashboardProjects.map(p => {
        const tags = (p.tools || []).map(t => {
          const cls = t.name.toLowerCase().replace(/[^a-z]/g, '');
          return `<span class="project-tool-tag ${cls}">${t.name}</span>`;
        }).join('');
        const stars = p.stars || 0;
        const starsHtml = Array.from({length: 5}, (_, i) =>
          `<span class="project-card-star ${i < stars ? 'active' : ''}" data-project-id="${p.id}" data-stars="${i + 1}">★</span>`
        ).join('');
        const activeTime = p.last_active || p.last_used;
        return `
          <div class="project-card" data-project-id="${p.id}">
            ${activeTime ? `<div class="project-card-time-badge" title="${formatDate(activeTime)}">${formatTimeAgo(activeTime)}</div>` : ''}
            <div class="project-card-name">${p.name}</div>
            <div class="project-card-desc">${p.description || '暂无描述'}</div>
            <div class="project-card-tags">${tags || '<span style="font-size:0.7rem;color:var(--text-muted)">未关联工具</span>'}</div>
            <div class="project-card-stars">${starsHtml}</div>
            <div class="project-card-meta">
              <span class="project-card-path" title="${p.path || ''}">${p.path || ''}</span>
            </div>
          </div>`;
      }).join('');
    } else {
      document.getElementById('projectGrid').innerHTML = '<p style="color:var(--text-muted);padding:1rem 0;text-align:center;grid-column:1/-1">暂无项目，点击上方"扫描工具"按钮自动发现项目</p>';
    }

    if (recentHistory && recentHistory.length > 0) {
      const headers = ['时间', '项目', '工具', '模型', '任务', '结果'];
      document.getElementById('recentActivity').innerHTML = renderTable(headers, recentHistory, (h) => `
        <tr>
          <td>${formatDate(h.created_at)}</td>
          <td><a href="#" onclick="navigateTo('projects');return false">${h.project_name || '-'}</a></td>
          <td>${h.tool_name || '-'}</td>
          <td>${h.model_name || '-'}</td>
          <td>${h.task}</td>
          <td>${outcomeBadge(h.outcome)}</td>
        </tr>
      `);
    } else {
      document.getElementById('recentActivity').innerHTML = '<p style="color:var(--text-muted);padding:1rem 0;text-align:center">暂无使用记录，点击右上角"快速记录"开始吧</p>';
    }

    // Auto-scan on first load
    if (toolCount === 0) {
      await runAutoScan();
    }
  } catch (err) {
    showToast('加载仪表盘失败: ' + err.message, 'error');
  }
}

async function runAutoScan() {
  try {
    const results = await api.post('/api/scan', {});
    const totalAdded = results.reduce((sum, r) => {
      return sum + r.added.models.length + r.added.plugins.length + r.added.references.length + r.added.configs.length + r.added.projects.length + (r.added.tool ? 1 : 0);
    }, 0);

    if (totalAdded > 0) {
      const el = document.getElementById('scanResult');
      el.hidden = false;
      let msg = `<p>自动扫描完成，新增 <strong>${totalAdded}</strong> 项：</p><ul style="margin:0.3rem 0 0 1.2rem;color:var(--text-secondary)">`;
      for (const r of results) {
        const parts = [];
        if (r.added.tool) parts.push(`工具「${r.added.tool}」`);
        if (r.added.models.length) parts.push(`${r.added.models.length} 个模型`);
        if (r.added.plugins.length) parts.push(`${r.added.plugins.length} 个插件`);
        if (r.added.references.length) parts.push(`${r.added.references.length} 个命令`);
        if (r.added.configs.length) parts.push(`${r.added.configs.length} 个配置`);
        if (r.added.projects.length) parts.push(`${r.added.projects.length} 个项目`);
        if (parts.length) msg += `<li>${r.toolName}: ${parts.join('，')}</li>`;
      }
      msg += '</ul>';
      el.innerHTML = msg;
      el.className = 'scan-result';
      showToast(`自动扫描发现 ${totalAdded} 项新内容`, 'info');

      // Reload dashboard
      setTimeout(() => {
        loadDashboard();
        const el2 = document.getElementById('scanResult');
        if (el2) el2.hidden = true;
      }, 3000);
    }
  } catch (err) {
    console.error('扫描失败:', err);
  }
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return minutes + ' 分钟前';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' 小时前';
  const days = Math.floor(hours / 24);
  if (days < 30) return days + ' 天前';
  return formatDate(dateStr).substring(0, 10);
}

async function openQuickRecord(editData) {
  const projects = await api.get('/api/projects');
  const tools = await api.get('/api/tools');

  const projectOpts = projects.map(p => `<option value="${p.id}" ${editData && editData.project_id == p.id ? 'selected' : ''}>${p.name}</option>`).join('');
  const toolOpts = tools.map(t => `<option value="${t.id}" ${editData && editData.tool_id == t.id ? 'selected' : ''}>${t.name}</option>`).join('');

  let modelOpts = '';
  const selectedToolId = editData ? editData.tool_id : (tools[0] ? tools[0].id : '');
  if (selectedToolId) {
    const models = await api.get(`/api/tools/${selectedToolId}/models`);
    modelOpts = models.map(m => `<option value="${m.id}" ${editData && editData.model_id == m.id ? 'selected' : ''}>${m.name}</option>`).join('');
  }

  const isEdit = !!editData;
  const formHtml = `
    ${isEdit ? '' : `
    <details>
      <summary>+ 快速创建项目</summary>
      <label>项目名称 <input name="newProjectName"></label>
      <label>项目路径 <input name="newProjectPath"></label>
    </details>
    `}
    <label>项目 <select name="projectId" id="qcProject">${isEdit ? '' : '<option value="">不关联项目</option>'}${projectOpts}</select></label>
    <label>工具 <select name="toolId" id="qcTool">${isEdit ? '' : '<option value="">不关联工具</option>'}${toolOpts}</select></label>
    <label>模型 <select name="modelId" id="qcModel">${isEdit ? '' : '<option value="">不关联模型</option>'}${modelOpts}</select></label>
    <label>任务 <input name="task" required value="${editData ? editData.task : ''}"></label>
    <label>笔记 <textarea name="notes">${editData ? editData.notes || '' : ''}</textarea></label>
    <label>结果 <select name="outcome">
      <option value="">未设置</option>
      <option value="success" ${editData && editData.outcome === 'success' ? 'selected' : ''}>成功</option>
      <option value="partial" ${editData && editData.outcome === 'partial' ? 'selected' : ''}>部分成功</option>
      <option value="failed" ${editData && editData.outcome === 'failed' ? 'selected' : ''}>失败</option>
    </select></label>
    <label>开始时间 <input type="datetime-local" name="startedAt" value="${editData && editData.started_at ? editData.started_at.substring(0,16) : ''}"></label>
    <label>结束时间 <input type="datetime-local" name="endedAt" value="${editData && editData.ended_at ? editData.ended_at.substring(0,16) : ''}"></label>
  `;

  await showModal(isEdit ? '编辑记录' : '记录使用会话', formHtml, async (data) => {
    let projectId = data.projectId;
    if (!isEdit && data.newProjectName) {
      const project = await api.post('/api/projects', { name: data.newProjectName, path: data.newProjectPath || '' });
      projectId = project.id;
    }

    const payload = {
      projectId: projectId || null,
      toolId: data.toolId || null,
      modelId: data.modelId || null,
      task: data.task,
      notes: data.notes || '',
      outcome: data.outcome || '',
      startedAt: data.startedAt || null,
      endedAt: data.endedAt || null
    };

    if (isEdit) {
      await api.put(`/api/history/${editData.id}`, payload);
      showToast('记录已更新');
    } else {
      await api.post('/api/history', payload);
      showToast('记录已保存');
    }

    const visibleView = document.querySelector('section.view:not([hidden])');
    if (visibleView) {
      const viewName = visibleView.dataset.view;
      if (viewName === 'dashboard') loadDashboard();
      else if (viewName === 'history') loadHistory();
    }
  });

  // Bind tool change
  const toolSelect = document.getElementById('qcTool');
  const modelSelect = document.getElementById('qcModel');
  if (toolSelect && modelSelect) {
    toolSelect.addEventListener('change', async () => {
      const toolId = toolSelect.value;
      if (toolId) {
        const models = await api.get(`/api/tools/${toolId}/models`);
        modelSelect.innerHTML = '<option value="">不关联模型</option>' +
          models.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
        modelSelect.disabled = false;
      } else {
        modelSelect.innerHTML = '<option value="">不关联模型</option>';
        modelSelect.disabled = true;
      }
    });
  }
}

// Card + star click delegation
document.getElementById('projectGrid').addEventListener('click', async (e) => {
  // Star click — optimistic UI + background save
  const star = e.target.closest('.project-card-star');
  if (star) {
    e.stopPropagation();
    const projectId = parseInt(star.dataset.projectId);
    const newStars = parseInt(star.dataset.stars);
    const starsContainer = star.parentElement;
    const currentStars = starsContainer.querySelectorAll('.active').length;
    const targetStars = (newStars === currentStars) ? newStars - 1 : newStars;

    // Optimistic UI: update stars immediately
    const allStars = starsContainer.querySelectorAll('.project-card-star');
    allStars.forEach((s, i) => {
      s.classList.toggle('active', i < targetStars);
    });

    // Save in background
    try {
      const project = await api.get('/api/projects/' + projectId);
      await api.put('/api/projects/' + projectId, {
        name: project.name, path: project.path, description: project.description, stars: targetStars
      });
      // Re-sort the grid
      loadDashboard();
    } catch (err) {
      showToast('更新失败: ' + err.message, 'error');
      // Revert on failure
      allStars.forEach((s, i) => {
        s.classList.toggle('active', i < currentStars);
      });
    }
    return;
  }

  // Card click — navigate
  const card = e.target.closest('.project-card');
  if (card) {
    const pid = card.dataset.projectId;
    if (pid) {
      navigateTo('projects');
      viewProject(parseInt(pid));
    }
  }
});
