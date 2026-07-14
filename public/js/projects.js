async function loadProjects() {
  try {
    const projects = await api.get('/api/projects');
    const headers = ['名称', '路径', '关联工具', '描述', '最近使用', '创建时间'];
    document.getElementById('projectsTable').innerHTML = renderTable(headers, projects, (p) => `
      <tr>
        <td><a href="#" onclick="viewProject(${p.id});return false">${p.name}</a></td>
        <td style="color:var(--text-muted);font-size:0.8rem;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${p.path || ''}">${p.path || '-'}</td>
        <td>${(p.tools || []).map(t => {
          const cls = t.name.toLowerCase().replace(/[^a-z]/g, '');
          return '<span class="project-tool-tag ' + cls + '">' + t.name + '</span>';
        }).join(' ') || '-'}</td>
        <td style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.description || '-'}</td>
        <td>${formatDate(p.last_used)}</td>
        <td>${formatDate(p.created_at)}</td>
        <td class="actions">
          <button class="btn-secondary btn-sm" onclick="openProjectModal(${p.id})">编辑</button>
          <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除项目「${p.name}」？', () => deleteProject(${p.id}))">删除</button>
        </td>
      </tr>
    `);
  } catch (err) {
    showToast('加载项目失败: ' + err.message, 'error');
  }
}

async function openProjectModal(editId) {
  let project = null;
  if (editId) {
    const data = await api.get(`/api/projects/${editId}`);
    project = data.history ? { ...data, history: undefined } : data;
  }
  const formHtml = `
    <label>名称 <input name="name" required value="${project ? project.name : ''}"></label>
    <label>路径 <input name="path" value="${project ? project.path || '' : ''}"></label>
    <label>描述 <textarea name="description">${project ? project.description || '' : ''}</textarea></label>
  `;
  await showModal(editId ? '编辑项目' : '新建项目', formHtml, async (data) => {
    if (editId) {
      await api.put(`/api/projects/${editId}`, data);
      showToast('项目已更新');
    } else {
      await api.post('/api/projects', data);
      showToast('项目已创建');
    }
    loadProjects();
  });
}

async function viewProject(id) {
  try {
    const project = await api.get(`/api/projects/${id}`);
    const history = project.history || [];
    const tools = project.tools || [];
    const toolTags = tools.map(t => {
      const cls = t.name.toLowerCase().replace(/[^a-z]/g, '');
      return `<span class="project-tool-tag ${cls}">${t.name}</span>`;
    }).join(' ');
    let html = `<div style="margin-bottom:1rem">
      <strong style="font-size:1.1rem">${project.name}</strong>
      <span style="color:var(--text-muted);margin-left:0.75rem;font-size:0.85rem">${project.path || '无路径'}</span>
      <div style="margin-top:0.3rem;display:flex;gap:0.5rem;align-items:center">
        ${toolTags || '<span style="font-size:0.8rem;color:var(--text-muted)">未关联工具</span>'}
      </div>
      <div style="margin-top:0.4rem;color:var(--text-muted);font-size:0.85rem">${project.description || ''}</div>
    </div>`;
    if (history.length > 0) {
      const headers = ['时间', '工具', '模型', '任务', '结果'];
      html += renderTable(headers, history, (h) => `
        <tr>
          <td>${formatDate(h.created_at)}</td>
          <td>${h.tool_name || '-'}</td>
          <td>${h.model_name || '-'}</td>
          <td>${h.task}</td>
          <td>${outcomeBadge(h.outcome)}</td>
        </tr>
      `);
    } else {
      html += '<p style="color:var(--text-muted)">该项目暂无使用记录</p>';
    }
    html += `<br><button class="btn-secondary btn-sm" onclick="loadProjects()">返回列表</button>`;
    document.getElementById('projectsTable').innerHTML = html;
  } catch (err) {
    showToast('加载项目详情失败: ' + err.message, 'error');
  }
}

async function deleteProject(id) {
  try {
    await api.del(`/api/projects/${id}`);
    showToast('项目已删除');
    loadProjects();
  } catch (err) {
    showToast('删除失败: ' + err.message, 'error');
  }
}
