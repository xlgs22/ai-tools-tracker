let searchTimer;

async function doSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const q = document.getElementById('globalSearch').value.trim();
    if (!q) {
      document.getElementById('searchResults').innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:2rem">输入关键词开始搜索</p>';
      return;
    }

    try {
      const results = await api.get(`/api/search?q=${encodeURIComponent(q)}`);
      let html = '';
      let found = false;

      if (results.projects.length > 0) {
        found = true;
        html += '<div class="search-section"><h3>项目</h3>';
        results.projects.forEach(p => {
          html += `<div class="search-item" onclick="navigateTo('projects')"><strong>${p.name}</strong> — ${p.description || '无描述'}</div>`;
        });
        html += '</div>';
      }

      if (results.tools.length > 0) {
        found = true;
        html += '<div class="search-section"><h3>工具</h3>';
        results.tools.forEach(t => {
          html += `<div class="search-item" onclick="navigateTo('tools')"><strong>${t.name}</strong> — ${t.description || '无描述'}</div>`;
        });
        html += '</div>';
      }

      if (results.history.length > 0) {
        found = true;
        html += '<div class="search-section"><h3>使用历史</h3>';
        results.history.forEach(h => {
          html += `<div class="search-item" onclick="navigateTo('history')">[${h.project_name || '-'}] <strong>${h.task}</strong> (${h.tool_name || '-'})</div>`;
        });
        html += '</div>';
      }

      if (results.plugins.length > 0) {
        found = true;
        html += '<div class="search-section"><h3>插件</h3>';
        results.plugins.forEach(p => {
          html += `<div class="search-item" onclick="navigateTo('tools')">[${p.tool_name || '-'}] <strong>${p.name}</strong> — ${p.description || '无描述'}</div>`;
        });
        html += '</div>';
      }

      if (!found) html = '<p style="color:var(--text-muted);text-align:center;padding:2rem">未找到匹配结果</p>';
      document.getElementById('searchResults').innerHTML = html;
    } catch (err) {
      showToast('搜索失败: ' + err.message, 'error');
    }
  }, 300);
}
