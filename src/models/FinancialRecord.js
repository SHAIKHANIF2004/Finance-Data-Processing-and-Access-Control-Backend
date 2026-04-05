const mongoose = require('mongoose');

const CATEGORIES = [
  'salary', 'freelance', 'investments', 'business',
  'rental', 'food', 'transportation', 'utilities',
  'entertainment', 'healthcare', 'education', 'shopping',
  'travel', 'insurance', 'savings', 'other',
];

const financialRecordSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be at least 0.01'],
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: [true, 'Type is required'],
    },
    category: {
      type: String,
      enum: CATEGORIES,
      default: 'other',
    },
    date: {
      type: Date,
      default: Date.now,
    },
    description: {
      type: String,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      trim: true,
    },
  },
  { timestamps: true }
);

// Compound index for efficient queries
financialRecordSchema.index({ user: 1, date: -1 });
financialRecordSchema.index({ user: 1, type: 1 });
financialRecordSchema.index({ user: 1, category: 1 });

module.exports = mongoose.model('FinancialRecord', financialRecordSchema);
module.exports.CATEGORIES = CATEGORIES;
