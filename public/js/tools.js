let currentToolId = null;

async function loadTools() {
  try {
    const tools = await api.get('/api/tools');
    const headers = ['名称', '类型', '模型数', '插件数', '创建时间'];
    document.getElementById('toolsTable').innerHTML = renderTable(headers, tools, (t) => `
      <tr>
        <td><a href="#" onclick="viewTool(${t.id});return false">${t.name}</a></td>
        <td>${t.type || '-'}</td>
        <td>${t.model_count}</td>
        <td>${t.plugin_count}</td>
        <td>${formatDate(t.created_at)}</td>
        <td class="actions">
          <button class="btn-secondary btn-sm" onclick="openToolModal(${t.id})">编辑</button>
          <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除工具「${t.name}」？', () => deleteTool(${t.id}))">删除</button>
        </td>
      </tr>
    `);
  } catch (err) {
    showToast('加载工具失败: ' + err.message, 'error');
  }
}

async function scanTools() {
  showToast('正在扫描本机 AI 工具配置...', 'info');
  try {
    const results = await api.post('/api/scan', {});
    const totalAdded = results.reduce((sum, r) => {
      return sum + r.added.models.length + r.added.plugins.length + r.added.references.length + r.added.configs.length + r.added.projects.length + (r.added.tool ? 1 : 0);
    }, 0);
    if (totalAdded > 0) {
      showToast(`扫描完成，新增 ${totalAdded} 项内容`, 'success');
    } else {
      showToast('扫描完成，无新发现', 'info');
    }
    loadTools();
  } catch (err) {
    showToast('扫描失败: ' + err.message, 'error');
  }
}

async function openToolModal(editId) {
  let tool = null;
  if (editId) {
    const data = await api.get(`/api/tools/${editId}`);
    tool = data;
  }
  const formHtml = `
    <label>名称 <input name="name" required value="${tool ? tool.name : ''}"></label>
    <label>类型 <select name="type">
      <option value="">未分类</option>
      <option value="CLI" ${tool && tool.type === 'CLI' ? 'selected' : ''}>CLI</option>
      <option value="IDE Plugin" ${tool && tool.type === 'IDE Plugin' ? 'selected' : ''}>IDE 插件</option>
      <option value="Web App" ${tool && tool.type === 'Web App' ? 'selected' : ''}>Web 应用</option>
      <option value="Desktop App" ${tool && tool.type === 'Desktop App' ? 'selected' : ''}>桌面应用</option>
    </select></label>
    <label>描述 <textarea name="description">${tool ? tool.description || '' : ''}</textarea></label>
  `;
  await showModal(editId ? '编辑工具' : '新建工具', formHtml, async (data) => {
    if (editId) {
      await api.put(`/api/tools/${editId}`, data);
      showToast('工具已更新');
    } else {
      await api.post('/api/tools', data);
      showToast('工具已创建');
    }
    loadTools();
  });
}

async function deleteTool(id) {
  try {
    await api.del(`/api/tools/${id}`);
    showToast('工具已删除');
    loadTools();
  } catch (err) {
    showToast('删除失败: ' + err.message, 'error');
  }
}

async function viewTool(id) {
  try {
    currentToolId = id;
    const tool = await api.get(`/api/tools/${id}`);
    document.getElementById('toolDetailName').textContent = tool.name;
    document.getElementById('toolDetail').hidden = false;

    // Default to plugins/skills tab
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelector('[data-subtab="plugins"]').classList.add('active');
    document.querySelectorAll('.subtab-panel').forEach(s => s.hidden = true);
    document.getElementById('subtab-plugins').hidden = false;

    renderToolModels(tool.models);
    renderToolReferences(tool.references);
    renderToolPlugins(tool.plugins);
    renderToolConfigs(tool.configs);
  } catch (err) {
    showToast('加载工具详情失败: ' + err.message, 'error');
  }
}

function closeToolDetail() {
  currentToolId = null;
  document.getElementById('toolDetail').hidden = true;
}

// Tab switching
document.addEventListener('DOMContentLoaded', () => {
  const tabBar = document.querySelector('.tab-bar');
  if (tabBar) {
    tabBar.addEventListener('click', (e) => {
      if (e.target.dataset.subtab) {
        document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        document.querySelectorAll('.subtab-panel').forEach(s => s.hidden = true);
        document.getElementById(`subtab-${e.target.dataset.subtab}`).hidden = false;
      }
    });
  }
});

// Models
function renderToolModels(models) {
  let html = `<button class="btn-secondary btn-sm" onclick="openModelModal()">+ 添加模型</button><br><br>`;
  if (models && models.length > 0) {
    const headers = ['名称', '创建时间'];
    html += renderTable(headers, models, (m) => `
      <tr>
        <td>${m.name}</td>
        <td>${formatDate(m.created_at)}</td>
        <td class="actions">
          <button class="btn-secondary btn-sm" onclick="openModelModal(${m.id})">编辑</button>
          <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除？', () => deleteModel(${m.id}))">删除</button>
        </td>
      </tr>
    `);
  } else {
    html += '<p style="color:var(--text-muted)">暂无模型</p>';
  }
  document.getElementById('subtab-models').innerHTML = html;
}

async function openModelModal(editId) {
  let modelName = '';
  if (editId) {
    const res = await fetch(`/api/models/${editId}`);
    const json = await res.json();
    if (json.data) modelName = json.data.name;
  }
  const formHtml = `<label>名称 <input name="name" required value="${modelName}"></label>`;
  await showModal(editId ? '编辑模型' : '添加模型', formHtml, async (data) => {
    if (editId) {
      await api.put(`/api/models/${editId}`, data);
    } else {
      await api.post(`/api/tools/${currentToolId}/models`, data);
    }
    showToast('模型已保存');
    const tool = await api.get(`/api/tools/${currentToolId}`);
    renderToolModels(tool.models);
  });
}

async function deleteModel(id) {
  await api.del(`/api/models/${id}`);
  showToast('模型已删除');
  const tool = await api.get(`/api/tools/${currentToolId}`);
  renderToolModels(tool.models);
}

// References
function renderToolReferences(refs) {
  let html = `<button class="btn-secondary btn-sm" onclick="openRefModal()">+ 添加命令</button><br><br>`;
  if (refs && refs.length > 0) {
    const headers = ['分类', '命令', '说明'];
    html += renderTable(headers, refs, (r) => `
      <tr>
        <td>${r.category}</td>
        <td><code>${r.command}</code></td>
        <td>${r.description || '-'}</td>
        <td class="actions">
          <button class="btn-secondary btn-sm" onclick="openRefModal(${r.id})">编辑</button>
          <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除？', () => deleteRef(${r.id}))">删除</button>
        </td>
      </tr>
    `);
  } else {
    html += '<p style="color:var(--text-muted)">暂无命令/快捷键</p>';
  }
  document.getElementById('subtab-references').innerHTML = html;
}

async function openRefModal(editId) {
  let ref = {};
  if (editId) {
    const res = await fetch(`/api/references/${editId}`);
    const json = await res.json();
    if (json.data) ref = json.data;
  }
  const formHtml = `
    <label>分类 <select name="category">
      <option value="CLI" ${ref.category === 'CLI' ? 'selected' : ''}>CLI 命令</option>
      <option value="快捷键" ${ref.category === '快捷键' ? 'selected' : ''}>快捷键</option>
      <option value="配置" ${ref.category === '配置' ? 'selected' : ''}>配置</option>
      <option value="命令" ${ref.category === '命令' ? 'selected' : ''}>内置命令</option>
      <option value="权限" ${ref.category === '权限' ? 'selected' : ''}>权限</option>
      <option value="其他" ${ref.category === '其他' ? 'selected' : ''}>其他</option>
    </select></label>
    <label>命令 <input name="command" required value="${ref.command || ''}"></label>
    <label>说明 <input name="description" value="${ref.description || ''}"></label>
    <label>排序 <input name="sortOrder" type="number" value="${ref.sort_order || 0}"></label>
  `;
  await showModal(editId ? '编辑命令' : '添加命令', formHtml, async (data) => {
    if (editId) {
      await api.put(`/api/references/${editId}`, data);
    } else {
      await api.post(`/api/tools/${currentToolId}/references`, data);
    }
    showToast('命令已保存');
    const tool = await api.get(`/api/tools/${currentToolId}`);
    renderToolReferences(tool.references);
  });
}

async function deleteRef(id) {
  await api.del(`/api/references/${id}`);
  showToast('命令已删除');
  const tool = await api.get(`/api/tools/${currentToolId}`);
  renderToolReferences(tool.references);
}

// Plugins
function renderToolPlugins(plugins) {
  let html = `<button class="btn-secondary btn-sm" onclick="openPluginModal()">+ 添加插件</button><br><br>`;
  if (plugins && plugins.length > 0) {
    html += '<div class="plugin-list">';
    for (const p of plugins) {
      const name = p.name;
      const desc = p.description || '暂无描述';
      const usage = p.usage_notes || '';
      html += `
        <div class="plugin-card">
          <div class="plugin-card-header">
            <span class="plugin-card-name">${name}</span>
            <span class="plugin-card-actions">
              <button class="btn-secondary btn-sm" onclick="openPluginModal(${p.id})">编辑</button>
              <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除？', () => deletePlugin(${p.id}))">删除</button>
            </span>
          </div>
          <div class="plugin-card-desc">${desc}</div>
          ${usage ? `<div class="plugin-card-usage"><code>${usage}</code></div>` : ''}
        </div>`;
    }
    html += '</div>';
  } else {
    html += '<p style="color:var(--text-muted)">暂无插件</p>';
  }
  document.getElementById('subtab-plugins').innerHTML = html;
}

async function openPluginModal(editId) {
  let plugin = {};
  if (editId) {
    const res = await fetch(`/api/plugins/${editId}`);
    const json = await res.json();
    if (json.data) plugin = json.data;
  }
  const formHtml = `
    <label>名称 <input name="name" required value="${plugin.name || ''}"></label>
    <label>描述 <textarea name="description">${plugin.description || ''}</textarea></label>
    <label>安装命令 <input name="installCmd" value="${plugin.install_cmd || ''}"></label>
    <label>使用方法 <textarea name="usageNotes">${plugin.usage_notes || ''}</textarea></label>
  `;
  await showModal(editId ? '编辑插件' : '添加插件', formHtml, async (data) => {
    if (editId) {
      await api.put(`/api/plugins/${editId}`, data);
    } else {
      await api.post(`/api/tools/${currentToolId}/plugins`, data);
    }
    showToast('插件已保存');
    const tool = await api.get(`/api/tools/${currentToolId}`);
    renderToolPlugins(tool.plugins);
  });
}

async function deletePlugin(id) {
  await api.del(`/api/plugins/${id}`);
  showToast('插件已删除');
  const tool = await api.get(`/api/tools/${currentToolId}`);
  renderToolPlugins(tool.plugins);
}

// Configs
function renderToolConfigs(configs) {
  let html = `<button class="btn-secondary btn-sm" onclick="openConfigModal()">+ 添加配置</button><br><br>`;
  if (configs && configs.length > 0) {
    const headers = ['配置项', '值', '说明'];
    html += renderTable(headers, configs, (c) => `
      <tr>
        <td><code>${c.config_key}</code></td>
        <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${c.config_value || ''}">${c.config_value || '-'}</td>
        <td>${c.description || '-'}</td>
        <td class="actions">
          <button class="btn-secondary btn-sm" onclick="openConfigModal(${c.id})">编辑</button>
          <button class="btn-secondary btn-sm" onclick="confirmDelete('确定删除？', () => deleteConfig(${c.id}))">删除</button>
        </td>
      </tr>
    `);
  } else {
    html += '<p style="color:var(--text-muted)">暂无配置</p>';
  }
  document.getElementById('subtab-configs').innerHTML = html;
}

async function openConfigModal(editId) {
  let config = {};
  if (editId) {
    const res = await fetch(`/api/configs/${editId}`);
    const json = await res.json();
    if (json.data) config = json.data;
  }
  const formHtml = `
    <label>配置项 <input name="configKey" required value="${config.config_key || ''}"></label>
    <label>值 <input name="configValue" value="${config.config_value || ''}"></label>
    <label>说明 <input name="description" value="${config.description || ''}"></label>
  `;
  await showModal(editId ? '编辑配置' : '添加配置', formHtml, async (data) => {
    if (editId) {
      await api.put(`/api/configs/${editId}`, data);
    } else {
      await api.post(`/api/tools/${currentToolId}/configs`, data);
    }
    showToast('配置已保存');
    const tool = await api.get(`/api/tools/${currentToolId}`);
    renderToolConfigs(tool.configs);
  });
}

async function deleteConfig(id) {
  await api.del(`/api/configs/${id}`);
  showToast('配置已删除');
  const tool = await api.get(`/api/tools/${currentToolId}`);
  renderToolConfigs(tool.configs);
}
