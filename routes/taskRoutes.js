const express = require('express');
const {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
  getTaskStats,
} = require('../controllers/taskController');

const router = express.Router();

// IMPORTANT: /stats must be registered BEFORE /:id so "stats" is not treated as an ID.
router.get('/stats', getTaskStats);

// Collection routes
router.route('/').get(getTasks).post(createTask);

// Single-task routes
router.route('/:id').get(getTaskById).put(updateTask).patch(updateTask).delete(deleteTask);

module.exports = router;
