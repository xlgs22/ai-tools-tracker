document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-item[data-target]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(e.currentTarget.dataset.target);
    });
  });
  loadDashboard();
});

function navigateTo(target) {
  document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));
  document.querySelector(`.nav-item[data-target="${target}"]`)?.classList.add('active');
  document.querySelectorAll('section.view').forEach(v => v.hidden = true);
  document.querySelector(`section[data-view="${target}"]`).hidden = false;

  switch (target) {
    case 'dashboard': loadDashboard(); break;
    case 'projects': loadProjects(); break;
    case 'tools': loadTools(); break;
    case 'history': initHistoryFilters().then(() => loadHistory()); break;
    case 'search': break;
  }
}

async function resetData() {
  if (!confirm('确定要清除所有数据吗？此操作不可恢复。')) return;
  try {
    await api.post('/api/reset', {});
    showToast('数据已清除，正在重新扫描...', 'info');
    await scanTools();
    loadDashboard();
    showToast('重置完成', 'success');
  } catch (err) {
    showToast('重置失败: ' + err.message, 'error');
  }
}

window.openQuickRecord = openQuickRecord;
window.openProjectModal = () => openProjectModal();
window.openToolModal = () => openToolModal();
window.navigateTo = navigateTo;
window.scanTools = scanTools;
window.resetData = resetData;
