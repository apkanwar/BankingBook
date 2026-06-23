-- System default categories (user_id = null). Mirrors @bankingbook/core DEFAULT_CATEGORIES.
insert into categories (user_id, name, kind, color, sort_order) values
  (null, 'Bills',            'expense', '#4F86C6',  0),
  (null, 'Business',         'expense', '#9B59B6',  1),
  (null, 'Entertainment',    'expense', '#2ECC71',  2),
  (null, 'Family',           'expense', '#F1C40F',  3),
  (null, 'Fitness & Health', 'expense', '#E74C3C',  4),
  (null, 'Food',             'expense', '#E67E22',  5),
  (null, 'Miscellaneous',    'expense', '#7F8C8D',  6),
  (null, 'Services',         'expense', '#1ABC9C',  7),
  (null, 'Shopping',         'expense', '#16A085',  8),
  (null, 'Social',           'expense', '#F39C12',  9),
  (null, 'Subscription',     'expense', '#8E44AD', 10),
  (null, 'Transportation',   'expense', '#3498DB', 11),
  (null, 'Travel',           'expense', '#E84393', 12),
  (null, 'Paycheque',        'income',  '#2ECC71',  0),
  (null, 'Other Income',     'income',  '#27AE60',  1);
