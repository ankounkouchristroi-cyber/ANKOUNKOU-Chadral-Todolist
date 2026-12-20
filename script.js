'use strict';

const STORAGE_KEY = 'tasks_v2';
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
const CATEGORY_LABELS = {
  perso: 'Perso',
  travail: 'Travail',
  etudes: 'Études',
  sante: 'Santé',
};
const PRIORITY_LABELS = {
  high: 'Haute',
  medium: 'Moyenne',
  low: 'Basse',
};

let tasks = [];
let currentFilter = 'all';
let currentSort = 'date';
let currentSearch = '';
let editingId = null;

const $ = (id) => document.getElementById(id);

const form = $('taskForm');
const titleInput = $('title');
const descInput = $('description');
const priorityInput = $('priority');
const categoryInput = $('category');
const dueDateInput = $('dueDate');
const titleError = $('titleError');
const taskList = $('taskList');
const emptyState = $('emptyState');
const counter = $('counter');
const searchInput = $('searchInput');
const sortSelect = $('sortSelect');
const filterBtns = document.querySelectorAll('.filter-btn');

function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatDate(isoDate) {
  const d = new Date(isoDate + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function isOverdue(task) {
  if (!task.dueDate || task.done) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(task.dueDate + 'T00:00:00') < today;
}

function debounce(fn, delay = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(t =>
      t && typeof t.id === 'string' && typeof t.title === 'string'
    );
  } catch (e) {
    console.warn('Erreur lecture localStorage :', e);
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (e) {
    console.warn('Erreur écriture localStorage :', e);
  }
}

function showTitleError(message) {
  titleError.textContent = message;
  titleInput.classList.add('invalid');
}

function clearTitleError() {
  titleError.textContent = '';
  titleInput.classList.remove('invalid');
}

function validateTitle(silent = false) {
  const value = titleInput.value.trim();

  if (value.length === 0) {
    if (!silent) showTitleError('Le titre est obligatoire.');
    return false;
  }
  if (value.length < 3) {
    if (!silent) showTitleError('Le titre doit contenir au moins 3 caractères.');
    return false;
  }
  if (value.length > 80) {
    if (!silent) showTitleError('Le titre ne doit pas dépasser 80 caractères.');
    return false;
  }

  const duplicate = tasks.some(t =>
    t.id !== editingId &&
    t.title.toLowerCase() === value.toLowerCase()
  );
  if (duplicate) {
    if (!silent) showTitleError('Cette tâche existe déjà.');
    return false;
  }

  clearTitleError();
  return true;
}

function validateDescription() {
  if (descInput.value.length > 200) {
    descInput.value = descInput.value.slice(0, 200);
  }
}

function validateDueDate() {
  if (!dueDateInput.value) return true;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const selected = new Date(dueDateInput.value + 'T00:00:00');
  if (selected < today) {
    dueDateInput.setCustomValidity('La date ne peut pas être dans le passé.');
    return false;
  }
  dueDateInput.setCustomValidity('');
  return true;
}

function resetForm() {
  form.reset();
  priorityInput.value = 'medium';
  categoryInput.value = 'perso';
  clearTitleError();
}

function addTask() {
  if (!validateTitle()) {
    titleInput.focus();
    return;
  }
  validateDescription();

  const newTask = {
    id: generateId(),
    title: titleInput.value.trim(),
    description: descInput.value.trim(),
    priority: priorityInput.value,
    category: categoryInput.value,
    dueDate: dueDateInput.value || null,
    done: false,
    createdAt: Date.now(),
  };

  tasks.push(newTask);
  saveTasks();
  renderTasks();
  resetForm();
  titleInput.focus();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.done = !task.done;
  saveTasks();
  renderTasks();
}

function startEdit(id) {
  editingId = id;
  renderTasks();
  const input = taskList.querySelector(`[data-edit-id="${id}"]`);
  if (input) {
    input.focus();
    input.select();
  }
}

function saveEdit(id, newTitle) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const trimmed = newTitle.trim();
  if (trimmed.length < 3) {
    alert('Le titre doit contenir au moins 3 caractères.');
    return;
  }
  if (trimmed.length > 80) {
    alert('Le titre ne doit pas dépasser 80 caractères.');
    return;
  }

  const duplicate = tasks.some(t =>
    t.id !== id && t.title.toLowerCase() === trimmed.toLowerCase()
  );
  if (duplicate) {
    alert('Cette tâche existe déjà.');
    return;
  }

  task.title = trimmed;
  editingId = null;
  saveTasks();
  renderTasks();
}

function cancelEdit() {
  editingId = null;
  renderTasks();
}

function getVisibleTasks() {
  let visible = tasks.filter(t => {
    if (currentFilter === 'active') return !t.done;
    if (currentFilter === 'done') return t.done;
    return true;
  });

  if (currentSearch) {
    const q = currentSearch;
    visible = visible.filter(t =>
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  }

  visible.sort((a, b) => {
    if (currentSort === 'priority') {
      const diff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (diff !== 0) return diff;
      return a.createdAt - b.createdAt;
    }
    if (currentSort === 'dueDate') {
      if (!a.dueDate && !b.dueDate) return a.createdAt - b.createdAt;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    }
    return a.createdAt - b.createdAt;
  });

  return visible;
}

function buildTaskElement(task) {
  const li = document.createElement('li');
  li.className = `task-item priority-${task.priority}`;
  if (task.done) li.classList.add('done');

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-check';
  checkbox.checked = task.done;
  checkbox.setAttribute('aria-label', `Marquer "${task.title}" comme terminée`);
  checkbox.addEventListener('change', () => toggleTask(task.id));
  li.appendChild(checkbox);

  const content = document.createElement('div');
  content.className = 'task-content';

  if (editingId === task.id) {
    const editInput = document.createElement('input');
    editInput.type = 'text';
    editInput.className = 'task-edit-input';
    editInput.value = task.title;
    editInput.maxLength = 80;
    editInput.dataset.editId = task.id;

    editInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveEdit(task.id, editInput.value);
      if (e.key === 'Escape') cancelEdit();
    });
    editInput.addEventListener('blur', () => saveEdit(task.id, editInput.value));

    content.appendChild(editInput);
  } else {
    const titleEl = document.createElement('div');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title;
    content.appendChild(titleEl);
  }

  if (task.description) {
    const descEl = document.createElement('div');
    descEl.className = 'task-desc';
    descEl.textContent = task.description;
    content.appendChild(descEl);
  }

  const meta = document.createElement('div');
  meta.className = 'task-meta';

  const priorityBadge = document.createElement('span');
  priorityBadge.className = `badge priority-${task.priority}`;
  priorityBadge.textContent = PRIORITY_LABELS[task.priority];
  meta.appendChild(priorityBadge);

  const catBadge = document.createElement('span');
  catBadge.className = 'badge category';
  catBadge.textContent = CATEGORY_LABELS[task.category] || task.category;
  meta.appendChild(catBadge);

  if (task.dueDate) {
    const dateBadge = document.createElement('span');
    dateBadge.className = 'badge date' + (isOverdue(task) ? ' overdue' : '');
    dateBadge.textContent = formatDate(task.dueDate);
    meta.appendChild(dateBadge);
  }

  content.appendChild(meta);
  li.appendChild(content);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'icon-btn';
  editBtn.textContent = 'Modifier';
  editBtn.setAttribute('aria-label', `Modifier "${task.title}"`);
  editBtn.addEventListener('click', () => startEdit(task.id));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'icon-btn';
  deleteBtn.textContent = 'Supprimer';
  deleteBtn.setAttribute('aria-label', `Supprimer "${task.title}"`);
  deleteBtn.addEventListener('click', () => deleteTask(task.id));

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);
  li.appendChild(actions);

  return li;
}

function updateCounter() {
  const total = tasks.length;
  const done = tasks.filter(t => t.done).length;
  const remaining = total - done;
  counter.textContent = `${remaining} tâche(s) restante(s) sur ${total}`;
}

function renderTasks() {
  const visible = getVisibleTasks();

  taskList.innerHTML = '';

  if (visible.length === 0) {
    emptyState.hidden = false;
    emptyState.textContent = currentSearch
      ? `Aucun résultat pour "${searchInput.value.trim()}"`
      : 'Aucune tâche pour le moment';
  } else {
    emptyState.hidden = true;
  }

  const fragment = document.createDocumentFragment();

  visible.forEach(task => {
    fragment.appendChild(buildTaskElement(task));
  });

  taskList.appendChild(fragment);
  updateCounter();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  addTask();
});

titleInput.addEventListener('input', () => validateTitle(true));
titleInput.addEventListener('blur', () => validateTitle());
descInput.addEventListener('input', validateDescription);

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTasks();
  });
});

sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  renderTasks();
});

searchInput.addEventListener('input', debounce(() => {
  currentSearch = searchInput.value.trim().toLowerCase();
  renderTasks();
}, 150));

document.addEventListener('keydown', (e) => {
  if (e.key === '/' &&
      document.activeElement !== searchInput &&
      document.activeElement.tagName !== 'INPUT' &&
      document.activeElement.tagName !== 'TEXTAREA') {
    e.preventDefault();
    searchInput.focus();
  }
});

function init() {
  tasks = loadTasks();
  renderTasks();
  titleInput.focus();
}

init();