const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

const validateQuote = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('amount').optional().isFloat({ min: 0 }),
  body('status').optional().isIn(['draft', 'sent', 'accepted', 'rejected']),
  body('project_id').optional().isInt(),
  body('data').optional().isObject(),
];

// GET /api/quotes
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT q.*, p.name as project_name
       FROM quotes q
       LEFT JOIN projects p ON q.project_id = p.id
       WHERE q.user_id = $1
       ORDER BY q.created_at DESC`,
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch quotes' });
  }
});

// GET /api/quotes/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM quotes WHERE id=$1 AND user_id=$2',
      [req.params.id, req.userId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Quote not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch quote' });
  }
});

// POST /api/quotes
router.post('/', validateQuote, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { title, amount, status = 'draft', project_id, data = {} } = req.body;
  try {
    // Verify project belongs to user if provided
    if (project_id) {
      const proj = await db.query('SELECT id FROM projects WHERE id=$1 AND user_id=$2', [project_id, req.userId]);
      if (!proj.rows[0]) return res.status(403).json({ error: 'Project not found or access denied' });
    }

    const result = await db.query(
      'INSERT INTO quotes (user_id, project_id, title, amount, status, data) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [req.userId, project_id || null, title, amount || null, status, JSON.stringify(data)]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Create quote error:', err);
    res.status(500).json({ error: 'Failed to create quote' });
  }
});

// PUT /api/quotes/:id
router.put('/:id', validateQuote, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { title, amount, status, project_id, data } = req.body;
  try {
    const result = await db.query(
      `UPDATE quotes
       SET title=$1, amount=$2, status=$3, project_id=$4, data=$5, updated_at=NOW()
       WHERE id=$6 AND user_id=$7
       RETURNING *`,
      [title, amount || null, status, project_id || null, JSON.stringify(data || {}), req.params.id, req.userId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Quote not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update quote' });
  }
});

// DELETE /api/quotes/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await db.query(
      'DELETE FROM quotes WHERE id=$1 AND user_id=$2 RETURNING id',
      [req.params.id, req.userId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Quote not found' });
    res.json({ message: 'Quote deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete quote' });
  }
});

module.exports = router;
