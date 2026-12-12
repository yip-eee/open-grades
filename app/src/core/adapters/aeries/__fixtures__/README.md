Save real portal responses here (HTML and JSON), one folder per district.
Replace names, student IDs and teacher names with fake ones before committing.

- class-summary.json: GetClassSummary from a real portal, anonymized (teachers, links, codes, district).
- class-summary.real.json: the original capture. Git ignores *.real.*; never commit it.
- gradebook-points.html / gradebook-weighted.html / gradebook-extras.html: trimmed, anonymized
  GradebookDetails.aspx pages that keep the real structure (category totals table + GradebookDetailsTable,
  with the hidden phone-card rows). They cover points-based and weighted classes, ungraded rows,
  extra credit ("2 / 0"), excused ("NA / 0") and empty categories.
  The parser was checked against 7 real gradebook pages on Dec 12 2026: our class percent matched
  the portal's total for all 7.
