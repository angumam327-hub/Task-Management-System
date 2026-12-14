const mongoose = require('mongoose');

const TASK_STATUSES = ['Pending', 'In Progress', 'Completed'];
const TASK_PRIORITIES = ['Low', 'Medium', 'High'];

/**
 * Task Schema
 * - title: required, trimmed
 * - description: optional
 * - status: Pending | In Progress | Completed (default: Pending)
 * - priority: Low | Medium | High (default: Medium)
 * - dueDate: optional Date
 * - timestamps: adds createdAt and updatedAt automatically
 */
const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [1, 'Task title cannot be empty'],
      maxlength: [120, 'Task title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUSES,
        message: 'Status must be one of: Pending, In Progress, Completed',
      },
      default: 'Pending',
    },
    priority: {
      type: String,
      enum: {
        values: TASK_PRIORITIES,
        message: 'Priority must be one of: Low, Medium, High',
      },
      default: 'Medium',
    },
    dueDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true, // automatically manages createdAt and updatedAt
    versionKey: false,
  }
);

// Helpful index for common queries (status/priority filters and sorting by dates)
taskSchema.index({ status: 1, priority: 1, createdAt: -1 });

const Task = mongoose.model('Task', taskSchema);

module.exports = { Task, TASK_STATUSES, TASK_PRIORITIES };
