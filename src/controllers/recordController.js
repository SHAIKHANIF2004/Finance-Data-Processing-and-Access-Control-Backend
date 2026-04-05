const FinancialRecord = require('../models/FinancialRecord');
const createAuditLog = require('../utils/auditLogger');
const csvParser = require('csv-parser');
const { Readable } = require('stream');

// @desc    Get all records (with pagination, search, filters)
// @route   GET /api/records
exports.getRecords = async (req, res, next) => {
  try {
    const { page = 1, limit = 12, search, type, category, sort = '-date' } = req.query;
    const query = {};

    if (type) query.type = type;
    if (category) query.category = category;
    if (search) {
      query.$or = [
        { description: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
      ];
    }

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const total = await FinancialRecord.countDocuments(query);
    const totalPages = Math.ceil(total / limitNum);

    const records = await FinancialRecord.find(query)
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      data: { records },
      meta: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
        hasNextPage: pageNum < totalPages,
        hasPrevPage: pageNum > 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single record by ID
// @route   GET /api/records/:id
exports.getRecord = async (req, res, next) => {
  try {
    const record = await FinancialRecord.findById(req.params.id);

    if (!record) {
      return res.status(404).json({ success: false, error: { message: 'Record not found' } });
    }

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// @desc    Create record
// @route   POST /api/records

exports.createRecord = async (req, res, next) => {
  try {
    const record = await FinancialRecord.create({
      ...req.body,
      user: req.user._id,
    });

    const io = req.app.get('io');

    // Audit log
    await createAuditLog({
      admin: req.user,
      actionType: 'RECORD_CREATED',
      entity: 'FinancialRecord',
      entityId: record._id,
      details: `Created ${record.type} record: $${record.amount} (${record.category})`,
      metadata: { amount: record.amount, type: record.type, category: record.category },
    }, io);

    // Emit real-time event
    if (io) {
      io.emit('record_created', {
        record,
        userName: req.user.name,
      });
    }

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// @desc    Update record
// @route   PUT /api/records/:id
exports.updateRecord = async (req, res, next) => {
  try {
    let record = await FinancialRecord.findById(req.params.id);

    if (!record) {
      return res.status(404).json({ success: false, error: { message: 'Record not found' } });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, error: { message: 'Not authorized' } });
    }

    record = await FinancialRecord.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    const io = req.app.get('io');
    await createAuditLog({
      admin: req.user,
      actionType: 'RECORD_UPDATED',
      entity: 'FinancialRecord',
      entityId: record._id,
      details: `Updated record to $${record.amount} (${record.category})`,
    }, io);

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete record
// @route   DELETE /api/records/:id
exports.deleteRecord = async (req, res, next) => {
  try {
    const record = await FinancialRecord.findById(req.params.id);

    if (!record) {
      return res.status(404).json({ success: false, error: { message: 'Record not found' } });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, error: { message: 'Not authorized' } });
    }

    await FinancialRecord.findByIdAndDelete(req.params.id);

    const io = req.app.get('io');

    await createAuditLog({
      admin: req.user,
      actionType: 'RECORD_DELETED',
      entity: 'FinancialRecord',
      entityId: record._id,
      details: `Deleted ${record.type} record: $${record.amount} (${record.category})`,
      metadata: { amount: record.amount, type: record.type },
    }, io);

    if (io) {
      io.emit('record_deleted', {
        recordId: record._id,
        userName: req.user.name,
      });
    }

    res.json({ success: true, data: {} });
  } catch (err) {
    next(err);
  }
};

// @desc    Export records as CSV
// @route   GET /api/records/export
exports.exportCsv = async (req, res, next) => {
  try {
    const records = await FinancialRecord.find({}).sort('-date');

    const csvHeader = 'date,type,category,amount,description\n';
    const csvRows = records.map((r) => {
      const date = new Date(r.date).toISOString().split('T')[0];
      const desc = (r.description || '').replace(/,/g, ';').replace(/"/g, "'");
      return `${date},${r.type},${r.category},${r.amount},"${desc}"`;
    }).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=financial_records.csv');
    res.send(csvHeader + csvRows);
  } catch (err) {
    next(err);
  }
};

// @desc    Import records from CSV
// @route   POST /api/records/import
exports.importCsv = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: { message: 'Please upload a CSV file' } });
    }

    const results = [];
    const errors = [];
    let lineNum = 1;

    const validTypes = ['income', 'expense'];
    const validCategories = require('../models/FinancialRecord').CATEGORIES;

    const stream = Readable.from(req.file.buffer.toString());

    await new Promise((resolve, reject) => {
      stream
        .pipe(csvParser())
        .on('data', (row) => {
          lineNum++;
          try {
            const amount = parseFloat(row.amount);
            if (isNaN(amount) || amount <= 0) {
              errors.push({ line: lineNum, reason: 'Invalid amount' });
              return;
            }
            if (!validTypes.includes(row.type)) {
              errors.push({ line: lineNum, reason: `Invalid type: ${row.type}` });
              return;
            }
            const category = validCategories.includes(row.category) ? row.category : 'other';
            results.push({
              user: req.user._id,
              amount,
              type: row.type,
              category,
              date: row.date ? new Date(row.date) : new Date(),
              description: row.description || '',
            });
          } catch (e) {
            errors.push({ line: lineNum, reason: e.message });
          }
        })
        .on('end', resolve)
        .on('error', reject);
    });

    let inserted = 0;
    if (results.length > 0) {
      const docs = await FinancialRecord.insertMany(results, { ordered: false });
      inserted = docs.length;
    }

    const io = req.app.get('io');
    await createAuditLog({
      admin: req.user,
      actionType: 'RECORD_IMPORTED',
      entity: 'FinancialRecord',
      details: `Imported ${inserted} records from CSV`,
      metadata: { total: results.length + errors.length, inserted, skipped: errors.length },
    }, io);

    res.json({
      success: true,
      data: {
        total: results.length + errors.length,
        inserted,
        skipped: errors.length,
        errors: errors.slice(0, 50),
      },
    });
  } catch (err) {
    next(err);
  }
};
