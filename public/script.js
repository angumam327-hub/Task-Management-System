/**
 * Task Management System - Frontend Dashboard
 * Connects the UI to the Express REST API using fetch().
 * All task data is persisted in MongoDB via the backend.
 */

(() => {
  'use strict';

  // -----------------------------
  // Configuration & State
  // -----------------------------
  const API_BASE =
    window.location.origin && window.location.origin !== 'null'
      ? `${window.location.origin}/api/tasks`
      : '/api/tasks';

  const state = {
    tasks: [],
    filters: {
      search: '',
      status: '',
      priority: '',
      sort: 'latest',
    },
    loading: false,
    editingTaskId: null,
    viewingTaskId: null,
    pendingDeleteId: null,
    pendingDeleteTitle: '',
    searchTimer: null,
  };

  // -----------------------------
  // DOM helpers
  // -----------------------------
  const $ = (id) => document.getElementById(id);

  const els = {
    // Topbar / nav
    topbarDate: $('topbarDate'),
    mobileMenuBtn: $('mobileMenuBtn'),
    sidebarOverlay: $('sidebarOverlay'),
    sidebar: document.querySelector('.sidebar'),

    // Stats
    statTotal: $('statTotal'),
    statPending: $('statPending'),
    statInProgress: $('statInProgress'),
    statCompleted: $('statCompleted'),

    // Toolbar
    addTaskBtn: $('addTaskBtn'),
    emptyAddBtn: $('emptyAddBtn'),
    refreshBtn: $('refreshBtn'),
    searchInput: $('searchInput'),
    clearSearchBtn: $('clearSearchBtn'),
    statusFilter: $('statusFilter'),
    priorityFilter: $('priorityFilter'),
    sortFilter: $('sortFilter'),
    clearFiltersBtn: $('clearFiltersBtn'),
    taskCountLabel: $('taskCountLabel'),

    // List / states
    taskList: $('taskList'),
    loadingState: $('loadingState'),
    emptyState: $('emptyState'),
    emptyStateText: $('emptyStateText'),
    errorState: $('errorState'),
    errorStateText: $('errorStateText'),
    retryBtn: $('retryBtn'),

    // Task modal (create/edit)
    taskModal: $('taskModal'),
    taskModalEyebrow: $('taskModalEyebrow'),
    taskModalTitle: $('taskModalTitle'),
    taskModalSubtitle: $('taskModalSubtitle'),
    closeTaskModalBtn: $('closeTaskModalBtn'),
    cancelTaskBtn: $('cancelTaskBtn'),
    taskForm: $('taskForm'),
    taskId: $('taskId'),
    taskTitle: $('taskTitle'),
    taskDescription: $('taskDescription'),
    taskStatus: $('taskStatus'),
    taskPriority: $('taskPriority'),
    taskDueDate: $('taskDueDate'),
    titleError: $('titleError'),
    descriptionError: $('descriptionError'),
    dueDateError: $('dueDateError'),
    descCharCount: $('descCharCount'),
    formFeedback: $('formFeedback'),
    saveTaskBtn: $('saveTaskBtn'),
    saveBtnSpinner: $('saveBtnSpinner'),
    saveTaskBtnText: $('saveTaskBtnText'),

    // View modal
    viewModal: $('viewModal'),
    closeViewModalBtn: $('closeViewModalBtn'),
    viewCloseBtn: $('viewCloseBtn'),
    viewEditBtn: $('viewEditBtn'),
    viewModalTitle: $('viewModalTitle'),
    viewStatusBadge: $('viewStatusBadge'),
    viewPriorityBadge: $('viewPriorityBadge'),
    viewDescription: $('viewDescription'),
    viewDueDate: $('viewDueDate'),
    viewCreatedAt: $('viewCreatedAt'),
    viewUpdatedAt: $('viewUpdatedAt'),
    viewId: $('viewId'),

    // Delete modal
    deleteModal: $('deleteModal'),
    cancelDeleteBtn: $('cancelDeleteBtn'),
    confirmDeleteBtn: $('confirmDeleteBtn'),
    deleteBtnSpinner: $('deleteBtnSpinner'),
    confirmDeleteBtnText: $('confirmDeleteBtnText'),
    deleteTaskName: $('deleteTaskName'),

    // Toasts
    toastContainer: $('toastContainer'),
  };

  // -----------------------------
  // Utilities
  // -----------------------------
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function formatDateTime(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  function toDateInputValue(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    // Use local date parts to avoid timezone shifts in the input
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function isOverdue(dueDate, status) {
    if (!dueDate || status === 'Completed') return false;
    const due = new Date(dueDate);
    if (Number.isNaN(due.getTime())) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    return dueDay < today;
  }

  function relativeDueLabel(dueDate, status) {
    if (!dueDate || status === 'Completed') return '';
    const due = new Date(dueDate);
    if (Number.isNaN(due.getTime())) return '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const diffDays = Math.round((dueDay - today) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Due today';
    if (diffDays === 1) return 'Due tomorrow';
    if (diffDays === -1) return '1 day overdue';
    if (diffDays < 0) return `${Math.abs(diffDays)} days overdue`;
    if (diffDays <= 7) return `Due in ${diffDays} days`;
    return '';
  }

  function priorityBadgeClass(priority) {
    const map = {
      High: 'badge-priority-high',
      Medium: 'badge-priority-medium',
      Low: 'badge-priority-low',
    };
    return map[priority] || 'badge-priority-low';
  }

  function statusBadgeClass(status) {
    const map = {
      'Pending': 'badge-status-pending',
      'In Progress': 'badge-status-progress',
      'Completed': 'badge-status-completed',
    };
    return map[status] || 'badge-status-pending';
  }

  function statusDotClass(status) {
    const map = {
      'Pending': 'dot-pending',
      'In Progress': 'dot-progress',
      'Completed': 'dot-completed',
    };
    return map[status] || 'dot-pending';
  }

  function setTopbarDate() {
    const now = new Date();
    els.topbarDate.textContent = now.toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  // -----------------------------
  // Toast notifications
  // -----------------------------
  function showToast({ title, message = '', type = 'info', duration = 4000 }) {
    const icons = {
      success: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
      error: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
      warning: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 16H3l9-16z"/><path d="M12 9v4"/><path d="M12 16h.01"/></svg>',
      info: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7h.01M11 11h1v4h1"/></svg>',
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      ${icons[type] || icons.info}
      <div class="toast-content">
        <p class="toast-title">${escapeHtml(title)}</p>
        ${message ? `<p class="toast-message">${escapeHtml(message)}</p>` : ''}
      </div>
      <button class="toast-close" aria-label="Dismiss notification">&times;</button>
      <span class="toast-bar" style="animation-duration: ${duration}ms"></span>
    `;

    const close = () => {
      if (toast.classList.contains('hide')) return;
      toast.classList.add('hide');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
    };

    toast.querySelector('.toast-close').addEventListener('click', close);
    els.toastContainer.appendChild(toast);

    if (duration > 0) {
      setTimeout(close, duration);
    }
  }

  // -----------------------------
  // API helper
  // -----------------------------
  async function apiRequest(path, options = {}) {
    const config = {
      headers: { 'Accept': 'application/json', ...(options.headers || {}) },
      ...options,
    };

    // Attach JSON content-type only when sending a body
    if (config.body && !(config.body instanceof FormData)) {
      config.headers['Content-Type'] = 'application/json';
    }

    let response;
    try {
      response = await fetch(path, config);
    } catch (networkErr) {
      const err = new Error('Unable to connect to the server. Please make sure the backend is running.');
      err.isNetwork = true;
      throw err;
    }

    // Parse JSON safely (some error responses might not be JSON)
    let payload = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    } else {
      const text = await response.text();
      payload = { success: response.ok, message: text || response.statusText };
    }

    if (!response.ok) {
      const err = new Error(payload?.message || `Request failed with status ${response.status}`);
      err.status = response.status;
      err.payload = payload;
      throw err;
    }

    return payload;
  }

  // -----------------------------
  // Data fetching
  // -----------------------------
  function buildTasksQuery() {
    const params = new URLSearchParams();
    if (state.filters.status) params.set('status', state.filters.status);
    if (state.filters.priority) params.set('priority', state.filters.priority);
    if (state.filters.search) params.set('search', state.filters.search);
    if (state.filters.sort) params.set('sort', state.filters.sort);
    const qs = params.toString();
    return qs ? `${API_BASE}?${qs}` : API_BASE;
  }

  function setLoading(isLoading) {
    state.loading = isLoading;
    els.loadingState.hidden = !isLoading;
    els.refreshBtn.disabled = isLoading;
    // Hide other states while loading
    if (isLoading) {
      els.errorState.hidden = true;
      // Keep list visible if we already have tasks (smoother refresh)
      if (state.tasks.length === 0) {
        els.emptyState.hidden = true;
      }
    }
  }

  async function loadTasks({ showLoadingState = true } = {}) {
    if (showLoadingState) setLoading(true);
    try {
      const data = await apiRequest(buildTasksQuery());
      state.tasks = Array.isArray(data.data) ? data.data : [];
      renderTasks();
      els.errorState.hidden = true;
    } catch (err) {
      console.error('Failed to load tasks:', err);
      renderError(err.message || 'Failed to load tasks.');
      // Only toast on explicit/initial failures to avoid noise
      if (showLoadingState) {
        showToast({ type: 'error', title: 'Could not load tasks', message: err.message });
      }
    } finally {
      if (showLoadingState) setLoading(false);
    }
  }

  async function loadStats() {
    try {
      const data = await apiRequest(`${API_BASE}/stats`);
      const stats = data.data || {};
      els.statTotal.textContent = stats.total ?? 0;
      els.statPending.textContent = stats.pending ?? 0;
      els.statInProgress.textContent = stats.inProgress ?? 0;
      els.statCompleted.textContent = stats.completed ?? 0;
    } catch (err) {
      // Non-fatal: stats will refresh on next successful load
      console.warn('Failed to load stats:', err.message);
    }
  }

  async function refreshAll({ showLoadingState = true } = {}) {
    await Promise.all([
      loadTasks({ showLoadingState }),
      loadStats(),
    ]);
  }
  // -----------------------------
  // Rendering
  // -----------------------------
  function renderTasks() {
    const list = els.taskList;
    list.innerHTML = '';

    const count = state.tasks.length;
    const hasFilters = !!(state.filters.search || state.filters.status || state.filters.priority);
    els.taskCountLabel.textContent = count === 1
      ? '1 task found'
      : `${count} tasks found`;

    if (count === 0) {
      els.emptyState.hidden = false;
      els.emptyStateText.textContent = hasFilters
        ? 'No tasks match your current search or filters. Try adjusting or clearing them.'
        : "You don't have any tasks yet. Create your first task to get started.";
      // Hide "Create a task" button in empty state only when it's a filter-empty? keep it visible (still useful)
      return;
    }

    els.emptyState.hidden = true;

    const fragment = document.createDocumentFragment();

    state.tasks.forEach((task) => {
      const row = document.createElement('article');
      row.className = 'task-row';
      row.dataset.id = task._id;

      const desc = (task.description || '').trim();
      const due = task.dueDate ? formatDate(task.dueDate) : '';
      const overdue = isOverdue(task.dueDate, task.status);
      const rel = relativeDueLabel(task.dueDate, task.status);
      const dueHtml = task.dueDate
        ? `<span class="task-due ${overdue ? 'overdue' : ''}">${escapeHtml(due)}${rel ? `<small>${escapeHtml(rel)}</small>` : ''}</span>`
        : '<span class="task-due no-date">No due date</span>';

      row.innerHTML = `
        <div class="task-col task-col-title" data-label="Task">
          <div class="task-title-wrap">
            <span class="task-status-dot ${statusDotClass(task.status)}" aria-hidden="true"></span>
            <div class="task-title-content">
              <p class="task-title ${task.status === 'Completed' ? 'is-completed' : ''}">${escapeHtml(task.title)}</p>
              <p class="task-desc ${desc ? '' : 'empty'}">${desc ? escapeHtml(desc) : 'No description'}</p>
            </div>
          </div>
        </div>
        <div class="task-col task-col-priority" data-label="Priority">
          <span class="badge ${priorityBadgeClass(task.priority)}">${escapeHtml(task.priority)}</span>
        </div>
        <div class="task-col task-col-status" data-label="Status">
          <span class="badge ${statusBadgeClass(task.status)}">${escapeHtml(task.status)}</span>
        </div>
        <div class="task-col task-col-due" data-label="Due date">
          ${dueHtml}
        </div>
        <div class="task-col task-col-actions" data-label="Actions">
          <div class="task-actions">
            <button class="icon-btn" data-action="view" data-id="${escapeHtml(task._id)}" aria-label="View task" title="View">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button class="icon-btn" data-action="edit" data-id="${escapeHtml(task._id)}" aria-label="Edit task" title="Edit">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 113 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
            </button>
            <button class="icon-btn danger" data-action="delete" data-id="${escapeHtml(task._id)}" aria-label="Delete task" title="Delete">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/><path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
            </button>
          </div>
        </div>
      `;

      fragment.appendChild(row);
    });

    list.appendChild(fragment);
  }

  function renderError(message) {
    els.taskList.innerHTML = '';
    els.emptyState.hidden = true;
    els.errorState.hidden = false;
    els.errorStateText.textContent = message || 'Something went wrong while loading tasks.';
    els.taskCountLabel.textContent = 'Unable to load tasks';
  }

  // -----------------------------
  // Modal helpers
  // -----------------------------
  function openModal(modalEl) {
    modalEl.classList.add('show');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalEl) {
    modalEl.classList.remove('show');
    modalEl.setAttribute('aria-hidden', 'true');
    // Only unlock scroll if no other modals are open
    if (!document.querySelector('.modal-overlay.show')) {
      document.body.style.overflow = '';
    }
  }

  function closeAllModals() {
    [els.taskModal, els.viewModal, els.deleteModal].forEach((m) => {
      m.classList.remove('show');
      m.setAttribute('aria-hidden', 'true');
    });
    document.body.style.overflow = '';
  }

  // -----------------------------
  // Task form (create / edit)
  // -----------------------------
  function resetTaskForm() {
    els.taskForm.reset();
    els.taskId.value = '';
    els.taskStatus.value = 'Pending';
    els.taskPriority.value = 'Medium';
    els.taskDueDate.value = '';
    els.titleError.textContent = '';
    els.descriptionError.textContent = '';
    els.dueDateError.textContent = '';
    els.formFeedback.textContent = '';
    els.formFeedback.classList.remove('show');
    els.taskTitle.classList.remove('input-error');
    els.taskDueDate.classList.remove('input-error');
    els.taskDescription.classList.remove('input-error');
    updateDescCharCount();
  }

  function updateDescCharCount() {
    const len = (els.taskDescription.value || '').length;
    els.descCharCount.textContent = `${len} / 1000`;
  }

  function openCreateModal() {
    state.editingTaskId = null;
    resetTaskForm();
    els.taskModalEyebrow.textContent = 'New task';
    els.taskModalTitle.textContent = 'Create a new task';
    els.taskModalSubtitle.textContent = 'Fill in the details below to add a task to your list.';
    els.saveTaskBtnText.textContent = 'Create task';
    openModal(els.taskModal);
    setTimeout(() => els.taskTitle.focus(), 50);
  }

  function openEditModal(task) {
    state.editingTaskId = task._id;
    resetTaskForm();
    els.taskModalEyebrow.textContent = 'Edit task';
    els.taskModalTitle.textContent = 'Edit task';
    els.taskModalSubtitle.textContent = 'Update the details of this task and save your changes.';
    els.saveTaskBtnText.textContent = 'Save changes';

    els.taskId.value = task._id;
    els.taskTitle.value = task.title || '';
    els.taskDescription.value = task.description || '';
    els.taskStatus.value = task.status || 'Pending';
    els.taskPriority.value = task.priority || 'Medium';
    els.taskDueDate.value = toDateInputValue(task.dueDate);
    updateDescCharCount();

    openModal(els.taskModal);
    setTimeout(() => els.taskTitle.focus(), 50);
  }

  function closeTaskModal() {
    closeModal(els.taskModal);
    state.editingTaskId = null;
    resetTaskForm();
  }

  function showFormError(message) {
    els.formFeedback.textContent = message;
    els.formFeedback.classList.toggle('show', !!message);
  }

  function validateTaskForm() {
    let ok = true;
    const title = els.taskTitle.value.trim();
    const description = els.taskDescription.value;
    const dueDate = els.taskDueDate.value;

    els.titleError.textContent = '';
    els.descriptionError.textContent = '';
    els.dueDateError.textContent = '';
    els.taskTitle.classList.remove('input-error');
    els.taskDescription.classList.remove('input-error');
    els.taskDueDate.classList.remove('input-error');
    showFormError('');

    if (!title) {
      els.titleError.textContent = 'Title is required.';
      els.taskTitle.classList.add('input-error');
      ok = false;
    } else if (title.length > 120) {
      els.titleError.textContent = 'Title cannot exceed 120 characters.';
      els.taskTitle.classList.add('input-error');
      ok = false;
    }

    if (description && description.length > 1000) {
      els.descriptionError.textContent = 'Description cannot exceed 1000 characters.';
      els.taskDescription.classList.add('input-error');
      ok = false;
    }

    if (dueDate) {
      const d = new Date(dueDate);
      if (Number.isNaN(d.getTime())) {
        els.dueDateError.textContent = 'Please enter a valid due date.';
        els.taskDueDate.classList.add('input-error');
        ok = false;
      }
    }

    return ok;
  }

  function getTaskFormPayload() {
    const payload = {
      title: els.taskTitle.value.trim(),
      description: els.taskDescription.value.trim(),
      status: els.taskStatus.value,
      priority: els.taskPriority.value,
    };

    // Send dueDate as ISO date string (or null to clear)
    const dueDate = els.taskDueDate.value;
    payload.dueDate = dueDate ? dueDate : null;

    return payload;
  }

  function setSaveLoading(isLoading) {
    els.saveTaskBtn.disabled = isLoading;
    els.cancelTaskBtn.disabled = isLoading;
    els.closeTaskModalBtn.disabled = isLoading;
    els.saveTaskBtn.classList.toggle('is-loading', isLoading);
  }

  async function handleTaskFormSubmit(event) {
    event.preventDefault();
    if (!validateTaskForm()) return;

    const payload = getTaskFormPayload();
    const isEdit = !!state.editingTaskId;

    setSaveLoading(true);
    try {
      if (isEdit) {
        await apiRequest(`${API_BASE}/${encodeURIComponent(state.editingTaskId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast({ type: 'success', title: 'Task updated', message: 'Your changes have been saved.' });
      } else {
        await apiRequest(API_BASE, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ type: 'success', title: 'Task created', message: 'Your new task was added successfully.' });
      }

      closeTaskModal();
      await refreshAll({ showLoadingState: false });
    } catch (err) {
      console.error('Save task failed:', err);
      const detailMsg = extractApiErrorMessage(err);
      showFormError(detailMsg);
      showToast({ type: 'error', title: isEdit ? 'Update failed' : 'Create failed', message: detailMsg });
    } finally {
      setSaveLoading(false);
    }
  }

  function extractApiErrorMessage(err) {
    if (err?.payload?.details && Array.isArray(err.payload.details)) {
      const details = err.payload.details.map((d) => d.message).filter(Boolean).join(' ');
      if (details) return details;
    }
    if (err?.payload?.details && typeof err.payload.details === 'object' && err.payload.details.message) {
      return err.payload.details.message;
    }
    return err?.message || 'Something went wrong. Please try again.';
  }
  // -----------------------------
  // View modal
  // -----------------------------
  function openViewModal(task) {
    state.viewingTaskId = task._id;
    els.viewModalTitle.textContent = task.title || 'Untitled task';
    els.viewDescription.textContent = (task.description || '').trim() || 'No description provided.';

    els.viewStatusBadge.textContent = task.status || 'Pending';
    els.viewStatusBadge.className = `badge ${statusBadgeClass(task.status)}`;

    els.viewPriorityBadge.textContent = task.priority || 'Medium';
    els.viewPriorityBadge.className = `badge ${priorityBadgeClass(task.priority)}`;

    const due = task.dueDate ? formatDate(task.dueDate) : 'No due date';
    const rel = relativeDueLabel(task.dueDate, task.status);
    els.viewDueDate.textContent = rel ? `${due} (${rel})` : due;

    els.viewCreatedAt.textContent = formatDateTime(task.createdAt);
    els.viewUpdatedAt.textContent = formatDateTime(task.updatedAt);
    els.viewId.textContent = task._id || '—';

    openModal(els.viewModal);
  }

  function closeViewModal() {
    closeModal(els.viewModal);
    state.viewingTaskId = null;
  }

  // -----------------------------
  // Delete modal
  // -----------------------------
  function openDeleteModal(task) {
    state.pendingDeleteId = task._id;
    state.pendingDeleteTitle = task.title || 'this task';
    els.deleteTaskName.textContent = task.title || 'Untitled task';
    openModal(els.deleteModal);
  }

  function closeDeleteModal() {
    closeModal(els.deleteModal);
    state.pendingDeleteId = null;
    state.pendingDeleteTitle = '';
  }

  function setDeleteLoading(isLoading) {
    els.confirmDeleteBtn.disabled = isLoading;
    els.cancelDeleteBtn.disabled = isLoading;
    els.confirmDeleteBtn.classList.toggle('is-loading', isLoading);
  }

  async function handleConfirmDelete() {
    if (!state.pendingDeleteId) return;

    const id = state.pendingDeleteId;
    setDeleteLoading(true);
    try {
      await apiRequest(`${API_BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showToast({ type: 'success', title: 'Task deleted', message: 'The task was removed successfully.' });
      closeDeleteModal();
      await refreshAll({ showLoadingState: false });
    } catch (err) {
      console.error('Delete failed:', err);
      showToast({ type: 'error', title: 'Delete failed', message: extractApiErrorMessage(err) });
    } finally {
      setDeleteLoading(false);
    }
  }

  // -----------------------------
  // Actions (event delegation)
  // -----------------------------
  function getTaskById(id) {
    return state.tasks.find((t) => t._id === id) || null;
  }

  async function handleTaskAction(action, id) {
    if (!id) return;

    // Prefer local copy; fall back to fetching from API
    let task = getTaskById(id);

    if (!task) {
      try {
        const res = await apiRequest(`${API_BASE}/${encodeURIComponent(id)}`);
        task = res.data;
      } catch (err) {
        showToast({ type: 'error', title: 'Task not found', message: extractApiErrorMessage(err) });
        return;
      }
    }

    switch (action) {
      case 'view':
        openViewModal(task);
        break;
      case 'edit':
        openEditModal(task);
        break;
      case 'delete':
        openDeleteModal(task);
        break;
      default:
        break;
    }
  }

  // -----------------------------
  // Filters & search
  // -----------------------------
  function applyFiltersAndReload() {
    refreshAll({ showLoadingState: true });
  }

  function handleSearchInput() {
    // Debounce search to avoid spamming the API
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => {
      state.filters.search = els.searchInput.value.trim();
      toggleClearSearchButton();
      applyFiltersAndReload();
    }, 350);
  }

  function toggleClearSearchButton() {
    const hasValue = els.searchInput.value.trim().length > 0;
    els.clearSearchBtn.classList.toggle('visible', hasValue);
  }

  function clearSearch() {
    els.searchInput.value = '';
    state.filters.search = '';
    toggleClearSearchButton();
    applyFiltersAndReload();
  }

  function clearFilters() {
    els.searchInput.value = '';
    els.statusFilter.value = '';
    els.priorityFilter.value = '';
    els.sortFilter.value = 'latest';
    state.filters.search = '';
    state.filters.status = '';
    state.filters.priority = '';
    state.filters.sort = 'latest';
    toggleClearSearchButton();
    applyFiltersAndReload();
  }

  // -----------------------------
  // Mobile sidebar
  // -----------------------------
  function openSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarOverlay.classList.add('show');
    els.mobileMenuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarOverlay.classList.remove('show');
    els.mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleSidebar() {
    if (els.sidebar.classList.contains('open')) closeSidebar();
    else openSidebar();
  }

  // -----------------------------
  // Event wiring
  // -----------------------------
  function bindEvents() {
    // Mobile menu
    els.mobileMenuBtn.addEventListener('click', toggleSidebar);
    els.sidebarOverlay.addEventListener('click', closeSidebar);
    // Close sidebar when a nav link is clicked (mobile)
    els.sidebar.querySelectorAll('.nav-item').forEach((link) => {
      link.addEventListener('click', () => {
        if (window.innerWidth <= 860) closeSidebar();
      });
    });

    // Topbar actions
    els.addTaskBtn.addEventListener('click', openCreateModal);
    els.emptyAddBtn.addEventListener('click', openCreateModal);
    els.refreshBtn.addEventListener('click', () => refreshAll({ showLoadingState: true }));
    els.retryBtn.addEventListener('click', () => refreshAll({ showLoadingState: true }));

    // Search & filters
    els.searchInput.addEventListener('input', handleSearchInput);
    els.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        clearSearch();
        els.searchInput.blur();
      }
    });
    els.clearSearchBtn.addEventListener('click', clearSearch);

    els.statusFilter.addEventListener('change', (e) => {
      state.filters.status = e.target.value;
      applyFiltersAndReload();
    });
    els.priorityFilter.addEventListener('change', (e) => {
      state.filters.priority = e.target.value;
      applyFiltersAndReload();
    });
    els.sortFilter.addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      applyFiltersAndReload();
    });
    els.clearFiltersBtn.addEventListener('click', clearFilters);

    // Task list action delegation
    els.taskList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      handleTaskAction(action, id);
    });

    // Task modal
    els.closeTaskModalBtn.addEventListener('click', closeTaskModal);
    els.cancelTaskBtn.addEventListener('click', closeTaskModal);
    els.taskForm.addEventListener('submit', handleTaskFormSubmit);
    els.taskDescription.addEventListener('input', updateDescCharCount);
    // Live-clear title error
    els.taskTitle.addEventListener('input', () => {
      if (els.taskTitle.value.trim()) {
        els.titleError.textContent = '';
        els.taskTitle.classList.remove('input-error');
      }
    });

    // View modal
    els.closeViewModalBtn.addEventListener('click', closeViewModal);
    els.viewCloseBtn.addEventListener('click', closeViewModal);
    els.viewEditBtn.addEventListener('click', () => {
      const id = state.viewingTaskId;
      const task = getTaskById(id);
      closeViewModal();
      if (task) openEditModal(task);
    });

    // Delete modal
    els.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    els.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);

    // Close modals when clicking the overlay backdrop
    [els.taskModal, els.viewModal, els.deleteModal].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          if (modal === els.taskModal) closeTaskModal();
          else if (modal === els.viewModal) closeViewModal();
          else if (modal === els.deleteModal) closeDeleteModal();
        }
      });
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        // Close top-most open modal first
        if (els.deleteModal.classList.contains('show')) { closeDeleteModal(); return; }
        if (els.viewModal.classList.contains('show')) { closeViewModal(); return; }
        if (els.taskModal.classList.contains('show')) { closeTaskModal(); return; }
        if (els.sidebar.classList.contains('open')) { closeSidebar(); return; }
      }
    });
  }

  // -----------------------------
  // Init
  // -----------------------------
  async function init() {
    setTopbarDate();
    bindEvents();
    updateDescCharCount();
    toggleClearSearchButton();

    // Initial load
    await refreshAll({ showLoadingState: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
