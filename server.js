const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_GRADE = 320;

// Open database (read-only)
const db = new Database(path.join(__dirname, 'results.db'), { readonly: true });

// Serve static files from /public
app.use(express.static(path.join(__dirname, 'public')));

/**
 * GET /api/search?q=<name_or_seating_no>
 * Returns up to 50 matching students with percentage calculated out of 320.
 */
app.get('/api/search', (req, res) => {
  const q = (req.query.q || '').trim();

  if (!q) {
    return res.json({ results: [], query: '' });
  }

  // Determine if the query looks like a seating number (all digits)
  const isNumber = /^\d+$/.test(q);

  let rows;
  if (isNumber) {
    // Exact or prefix match on seating_no
    const stmt = db.prepare(
      `SELECT seating_no, arabic_name, total_degree, student_case_desc
       FROM students
       WHERE CAST(seating_no AS TEXT) LIKE ?
       ORDER BY seating_no
       LIMIT 50`
    );
    rows = stmt.all(`${q}%`);
  } else {
    // Arabic name search (contains)
    const stmt = db.prepare(
      `SELECT seating_no, arabic_name, total_degree, student_case_desc
       FROM students
       WHERE arabic_name LIKE ?
       ORDER BY total_degree DESC
       LIMIT 50`
    );
    rows = stmt.all(`%${q}%`);
  }

  // Enrich with percentage and pass/fail classification
  const results = rows.map((row) => {
    const degree = row.total_degree ?? null;
    const percentage =
      degree !== null ? ((degree / MAX_GRADE) * 100).toFixed(2) : null;

    let caseClass = 'fail';
    let caseLabel = 'راسب';
    if (row.student_case_desc) {
      if (row.student_case_desc.includes('ناجح')) {
        caseClass = 'pass';
        caseLabel = 'ناجح';
      } else if (row.student_case_desc.includes('دور ثان')) {
        caseClass = 'second';
        caseLabel = 'دور ثانٍ';
      } else if (row.student_case_desc.includes('غياب')) {
        caseClass = 'absent';
        caseLabel = 'غياب';
      }
    }

    return {
      seating_no: row.seating_no,
      arabic_name: row.arabic_name,
      total_degree: degree,
      percentage,
      student_case_desc: row.student_case_desc,
      case_class: caseClass,
      case_label: caseLabel,
    };
  });

  res.json({ results, query: q, max_grade: MAX_GRADE });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
