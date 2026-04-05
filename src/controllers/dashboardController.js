const FinancialRecord = require('../models/FinancialRecord');

// @desc    Get dashboard summary (aggregated stats)
// @route   GET /api/dashboard/summary
exports.getSummary = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { period = '6months' } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
      case '7days':   startDate = new Date(now - 7 * 24 * 60 * 60 * 1000); break;
      case '30days':  startDate = new Date(now - 30 * 24 * 60 * 60 * 1000); break;
      case '3months': startDate = new Date(now.getFullYear(), now.getMonth() - 3, 1); break;
      case '6months': startDate = new Date(now.getFullYear(), now.getMonth() - 6, 1); break;
      case '1year':   startDate = new Date(now.getFullYear() - 1, now.getMonth(), 1); break;
      default:        startDate = new Date(now.getFullYear(), now.getMonth() - 6, 1);
    }

    // Aggregated totals
    const totals = await FinancialRecord.aggregate([
      { $match: { date: { $gte: startDate } } },
      {
        $group: {
          _id: '$type',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]);

    const income = totals.find((t) => t._id === 'income') || { total: 0, count: 0 };
    const expense = totals.find((t) => t._id === 'expense') || { total: 0, count: 0 };

    // Monthly trends
    const monthlyTrends = await FinancialRecord.aggregate([
      { $match: { date: { $gte: startDate } } },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
            type: '$type',
          },
          total: { $sum: '$amount' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    // Organize monthly data
    const monthlyMap = {};
    monthlyTrends.forEach((item) => {
      const key = `${item._id.year}-${String(item._id.month).padStart(2, '0')}`;
      if (!monthlyMap[key]) {
        monthlyMap[key] = { month: key, income: 0, expense: 0 };
      }
      monthlyMap[key][item._id.type] = item.total;
    });
    const monthlyData = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month));

    // Category breakdown
    const categoryBreakdown = await FinancialRecord.aggregate([
      { $match: { date: { $gte: startDate }, type: 'expense' } },
      {
        $group: {
          _id: '$category',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]);

    // Recent transactions
    const recentTransactions = await FinancialRecord.find({})
      .sort('-date')
      .limit(10);

    // Previous period for growth calc
    const prevStart = new Date(startDate - (now - startDate));
    const prevTotals = await FinancialRecord.aggregate([
      { $match: { date: { $gte: prevStart, $lt: startDate } } },
      {
        $group: {
          _id: '$type',
          total: { $sum: '$amount' },
        },
      },
    ]);
    const prevIncome = prevTotals.find((t) => t._id === 'income')?.total || 0;
    const prevExpense = prevTotals.find((t) => t._id === 'expense')?.total || 0;

    const calcGrowth = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 100);
    };

    res.json({
      success: true,
      data: {
        totalIncome: income.total,
        totalExpense: expense.total,
        netBalance: income.total - expense.total,
        recordCount: income.count + expense.count,
        incomeGrowth: calcGrowth(income.total, prevIncome),
        expenseGrowth: calcGrowth(expense.total, prevExpense),
        monthlyTrends: monthlyData,
        categoryBreakdown: categoryBreakdown.map((c) => ({
          name: c._id,
          value: c.total,
          count: c.count,
        })),
        recentTransactions,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get AI forecast (linear regression)
// @route   GET /api/dashboard/forecast
exports.getForecast = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // Get last 12 months of data
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 12);

    const monthly = await FinancialRecord.aggregate([
      { $match: { date: { $gte: startDate } } },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
            type: '$type',
          },
          total: { $sum: '$amount' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    // Organize into time series
    const monthlyMap = {};
    monthly.forEach((item) => {
      const key = `${item._id.year}-${String(item._id.month).padStart(2, '0')}`;
      if (!monthlyMap[key]) monthlyMap[key] = { month: key, income: 0, expense: 0 };
      monthlyMap[key][item._id.type] = item.total;
    });

    const history = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month));

    if (history.length < 2) {
      return res.json({
        success: true,
        data: {
          history,
          forecast: [],
          model: { message: 'Not enough data for forecasting (need at least 2 months)' },
        },
      });
    }

    // Linear regression helper
    const linearRegression = (values) => {
      const n = values.length;
      const xs = values.map((_, i) => i);
      const sumX = xs.reduce((a, b) => a + b, 0);
      const sumY = values.reduce((a, b) => a + b, 0);
      const sumXY = xs.reduce((a, x, i) => a + x * values[i], 0);
      const sumX2 = xs.reduce((a, x) => a + x * x, 0);

      const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
      const intercept = (sumY - slope * sumX) / n;

      // R² calculation
      const meanY = sumY / n;
      const ssTotal = values.reduce((a, y) => a + Math.pow(y - meanY, 2), 0);
      const ssResidual = values.reduce((a, y, i) => a + Math.pow(y - (slope * i + intercept), 2), 0);
      const r2 = ssTotal === 0 ? 0 : 1 - ssResidual / ssTotal;

      return { slope, intercept, r2 };
    };

    const incomeValues = history.map((h) => h.income);
    const expenseValues = history.map((h) => h.expense);

    const incomeModel = linearRegression(incomeValues);
    const expenseModel = linearRegression(expenseValues);

    // Project 3 months forward
    const forecast = [];
    const n = history.length;
    for (let i = 0; i < 3; i++) {
      const futureDate = new Date();
      futureDate.setMonth(futureDate.getMonth() + i + 1);
      const monthLabel = `${futureDate.getFullYear()}-${String(futureDate.getMonth() + 1).padStart(2, '0')}`;

      forecast.push({
        month: monthLabel,
        income: Math.max(0, Math.round(incomeModel.slope * (n + i) + incomeModel.intercept)),
        expense: Math.max(0, Math.round(expenseModel.slope * (n + i) + expenseModel.intercept)),
      });
    }

    res.json({
      success: true,
      data: {
        history,
        forecast,
        model: {
          incomeR2: Math.round(incomeModel.r2 * 100) / 100,
          expenseR2: Math.round(expenseModel.r2 * 100) / 100,
          incomeTrend: incomeModel.slope > 0 ? 'increasing' : 'decreasing',
          expenseTrend: expenseModel.slope > 0 ? 'increasing' : 'decreasing',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get totals grouped by category
// @route   GET /api/dashboard/by-category
exports.getByCategory = async (req, res, next) => {
  try {
    const { type = 'expense' } = req.query;

    const breakdown = await FinancialRecord.aggregate([
      { $match: { type } },
      {
        $group: {
          _id: '$category',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
          avgAmount: { $avg: '$amount' },
        },
      },
      { $sort: { total: -1 } },
    ]);

    res.json({
      success: true,
      data: breakdown.map((item) => ({
        category: item._id,
        total: item.total,
        count: item.count,
        avgAmount: Math.round(item.avgAmount * 100) / 100,
      })),
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get 12-month aggregated trends
// @route   GET /api/dashboard/trends
exports.getTrends = async (req, res, next) => {
  try {
    const { year } = req.query;

    const targetYear = year ? parseInt(year, 10) : new Date().getFullYear();
    const rangeStart = new Date(targetYear, 0, 1);
    const rangeEnd = new Date(targetYear, 11, 31, 23, 59, 59);

    const pipeline = await FinancialRecord.aggregate([
      { $match: { date: { $gte: rangeStart, $lte: rangeEnd } } },
      {
        $group: {
          _id: {
            month: { $month: '$date' },
            type: '$type',
          },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.month': 1 } },
    ]);

    // Build a full 12-month scaffold
    const months = {};
    for (let m = 1; m <= 12; m++) {
      months[m] = { month: m, income: 0, expense: 0, incomeCount: 0, expenseCount: 0 };
    }

    pipeline.forEach((entry) => {
      const slot = months[entry._id.month];
      slot[entry._id.type] = entry.total;
      slot[`${entry._id.type}Count`] = entry.count;
    });

    res.json({
      success: true,
      data: {
        year: targetYear,
        trends: Object.values(months),
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Fetch recent transactions
// @route   GET /api/dashboard/recent
exports.getRecent = async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);

    const transactions = await FinancialRecord.find({})
      .sort('-date')
      .limit(limit)
      .populate('user', 'name email');

    res.json({
      success: true,
      data: transactions,
    });
  } catch (err) {
    next(err);
  }
};
