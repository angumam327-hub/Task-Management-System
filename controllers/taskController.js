const mongoose = require('mongoose');
const { Task, TASK_STATUSES, TASK_PRIORITIES } = require('../models/taskModel');
const { AppError, asyncHandler } = require('../middleware/errorMiddleware');

/**
 * Parse and validate a dueDate value.
 * Accepts ISO/date strings or null/empty (to clear).
 * Returns a Date, null, or throws an AppError.
 */
const parseDueDate = (value, { allowNull = true } = {}) => {
  if (value === undefined) return undefined;
  if (value === null || value === '') {
    if (allowNull) return null;
    throw new AppError('dueDate cannot be empty', 400);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError('Invalid dueDate. Use a valid date format (e.g. YYYY-MM-DD).', 400);
  }
  return date;
};

/**
 * Normalize and validate status against allowed values.
 */
const validateStatus = (status) => {
  if (status === undefined) return undefined;
  if (!TASK_STATUSES.includes(status)) {
    throw new AppError(
      `Invalid status. Allowed values: ${TASK_STATUSES.join(', ')}`,
      400,
      { field: 'status', allowed: TASK_STATUSES }
    );
  }
  return status;
};

/**
 * Normalize and validate priority against allowed values.
 */
const validatePriority = (priority) => {
  if (priority === undefined) return undefined;
  if (!TASK_PRIORITIES.includes(priority)) {
    throw new AppError(
      `Invalid priority. Allowed values: ${TASK_PRIORITIES.join(', ')}`,
      400,
      { field: 'priority', allowed: TASK_PRIORITIES }
    );
  }
  return priority;
};

/**
 * Ensure a value is a valid MongoDB ObjectId.
 */
const assertValidObjectId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid task ID format', 400, { field: 'id', value: id });
  }
};

/**
 * Build a Mongoose filter from query parameters.
 * Supports: status, priority, search (title, case-insensitive), and combined filters.
 */
const buildTaskFilter = (query) => {
  const filter = {};

  if (query.status !== undefined && query.status !== '') {
    filter.status = validateStatus(query.status);
  }

  if (query.priority !== undefined && query.priority !== '') {
    filter.priority = validatePriority(query.priority);
  }

  if (query.search !== undefined && query.search !== '') {
    const term = String(query.search).trim();
    if (term.length === 0) {
      throw new AppError('Search term cannot be empty', 400, { field: 'search' });
    }
    // Case-insensitive substring match on title
    filter.title = { $regex: term, $options: 'i' };
  }

  return filter;
};

/**
 * Build a Mongoose sort object from query parameters.
 * Supported values:
 * - latest (default): createdAt desc
 * - oldest: createdAt asc
 * - dueDate_asc | due_asc | dueDate: due date ascending (soonest first)
 * - dueDate_desc | due_desc: due date descending (latest due first)
 * - createdAt_asc / createdAt_desc also accepted
 */
const buildTaskSort = (query) => {
  const sort = query.sort || 'latest';

  const map = {
    latest: { createdAt: -1 },
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    createdAt_asc: { createdAt: 1 },
    createdAt_desc: { createdAt: -1 },
    dueDate: { dueDate: 1, createdAt: -1 },
    due_asc: { dueDate: 1, createdAt: -1 },
    dueDate_asc: { dueDate: 1, createdAt: -1 },
    due_desc: { dueDate: -1, createdAt: -1 },
    dueDate_desc: { dueDate: -1, createdAt: -1 },
  };

  const sortObj = map[sort];
  if (!sortObj) {
    throw new AppError(
      `Invalid sort value. Allowed: ${Object.keys(map).join(', ')}`,
      400,
      { field: 'sort', allowed: Object.keys(map) }
    );
  }

  return sortObj;
};

/**
 * POST /api/tasks
 * Create a new task.
 */
const createTask = asyncHandler(async (req, res) => {
  const { title, description, status, priority, dueDate } = req.body || {};

  // Explicit title validation for clear 400 responses
  if (title === undefined || title === null || String(title).trim() === '') {
    throw new AppError('Task title is required and cannot be empty', 400, { field: 'title' });
  }

  const taskData = {
    title: String(title).trim(),
  };

  if (description !== undefined) {
    taskData.description = String(description).trim();
  }

  const validatedStatus = validateStatus(status);
  if (validatedStatus !== undefined) taskData.status = validatedStatus;

  const validatedPriority = validatePriority(priority);
  if (validatedPriority !== undefined) taskData.priority = validatedPriority;

  const parsedDueDate = parseDueDate(dueDate);
  if (parsedDueDate !== undefined) taskData.dueDate = parsedDueDate;

  const task = await Task.create(taskData);

  res.status(201).json({
    success: true,
    message: 'Task created successfully',
    data: task,
  });
});

/**
 * GET /api/tasks
 * Retrieve all tasks with optional filters, search, and sorting.
 * Query params: status, priority, search, sort
 */
const getTasks = asyncHandler(async (req, res) => {
  const filter = buildTaskFilter(req.query);
  const sort = buildTaskSort(req.query);

  const tasks = await Task.find(filter).sort(sort);

  res.status(200).json({
    success: true,
    count: tasks.length,
    filters: {
      status: req.query.status || null,
      priority: req.query.priority || null,
      search: req.query.search || null,
      sort: req.query.sort || 'latest',
    },
    data: tasks,
  });
});

/**
 * GET /api/tasks/:id
 * Retrieve a single task by ID.
 */
const getTaskById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id);

  const task = await Task.findById(id);
  if (!task) {
    throw new AppError('Task not found', 404, { field: 'id', value: id });
  }

  res.status(200).json({
    success: true,
    data: task,
  });
});

/**
 * PATCH /api/tasks/:id
 * Update task details (partial update).
 */
const updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id);

  const { title, description, status, priority, dueDate } = req.body || {};

  // Reject empty body
  if (
    title === undefined &&
    description === undefined &&
    status === undefined &&
    priority === undefined &&
    dueDate === undefined
  ) {
    throw new AppError(
      'No valid fields provided for update. Allowed: title, description, status, priority, dueDate',
      400
    );
  }

  const updates = {};

  if (title !== undefined) {
    if (title === null || String(title).trim() === '') {
      throw new AppError('Task title cannot be empty', 400, { field: 'title' });
    }
    updates.title = String(title).trim();
  }

  if (description !== undefined) {
    updates.description = description === null ? '' : String(description).trim();
  }

  const validatedStatus = validateStatus(status);
  if (validatedStatus !== undefined) updates.status = validatedStatus;

  const validatedPriority = validatePriority(priority);
  if (validatedPriority !== undefined) updates.priority = validatedPriority;

  const parsedDueDate = parseDueDate(dueDate);
  if (parsedDueDate !== undefined) updates.dueDate = parsedDueDate;

  const task = await Task.findByIdAndUpdate(id, updates, {
    returnDocument: 'after', // return the updated document
    runValidators: true, // enforce schema validation on update
  });

  if (!task) {
    throw new AppError('Task not found', 404, { field: 'id', value: id });
  }

  res.status(200).json({
    success: true,
    message: 'Task updated successfully',
    data: task,
  });
});

/**
 * DELETE /api/tasks/:id
 * Delete a task.
 */
const deleteTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id);

  const task = await Task.findByIdAndDelete(id);
  if (!task) {
    throw new AppError('Task not found', 404, { field: 'id', value: id });
  }

  res.status(200).json({
    success: true,
    message: 'Task deleted successfully',
    data: task,
  });
});

/**
 * GET /api/tasks/stats
 * Task summary: total, pending, in-progress, completed.
 * Also returns counts by priority for a richer dashboard.
 */
const getTaskStats = asyncHandler(async (req, res) => {
  const [summary] = await Task.aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
        inProgress: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        highPriority: { $sum: { $cond: [{ $eq: ['$priority', 'High'] }, 1, 0] } },
        mediumPriority: { $sum: { $cond: [{ $eq: ['$priority', 'Medium'] }, 1, 0] } },
        lowPriority: { $sum: { $cond: [{ $eq: ['$priority', 'Low'] }, 1, 0] } },
      },
    },
    { $project: { _id: 0 } },
  ]);

  const data = summary || {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    highPriority: 0,
    mediumPriority: 0,
    lowPriority: 0,
  };

  res.status(200).json({
    success: true,
    data,
  });
});

module.exports = {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
  getTaskStats,
};
