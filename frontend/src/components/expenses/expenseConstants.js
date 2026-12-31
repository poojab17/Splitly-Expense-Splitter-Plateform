export const EXPENSE_CATEGORIES = [
  { id: 'food', label: 'Food & Dining', color: '#ffead6', emoji: '🍜' },
  { id: 'groceries', label: 'Groceries', color: '#e7f7dc', emoji: '🛒' },
  { id: 'travel', label: 'Travel', color: '#e3f0ff', emoji: '🚕' },
  { id: 'rent', label: 'Rent', color: '#ffe3e6', emoji: '🏠' },
  { id: 'utilities', label: 'Utilities', color: '#fff4cc', emoji: '💡' },
  { id: 'entertainment', label: 'Entertainment', color: '#efe8ff', emoji: '🎬' },
  { id: 'shopping', label: 'Shopping', color: '#ffe3f1', emoji: '🛍️' },
  { id: 'health', label: 'Health', color: '#e0f7f4', emoji: '💊' },
  { id: 'other', label: 'Other', color: '#f3f1eb', emoji: '🧾' },
];

export const SPLIT_METHODS = [
  { id: 'equal', label: 'Equal', description: 'Even split', available: true },
  { id: 'unequal', label: 'Exact amounts', description: 'Exact ₹ amounts', available: true },
  { id: 'percentage', label: 'Percentages', description: 'Must sum to 100%', available: true },
  { id: 'shares', label: 'Shares', description: 'Ratio weights (e.g. 2:1)', available: true },
];

export const getSplitLabel = (splitType) => {
  switch (splitType) {
    case 'equal':
      return 'Split equally';
    case 'unequal':
      return 'Split by exact amounts';
    case 'percentage':
      return 'Split by percentage';
    case 'shares':
      return 'Split by shares';
    case 'custom':
      return 'Custom split';
    default:
      return `Split (${splitType})`;
  }
};

export const getCategoryMeta = (categoryId) =>
  EXPENSE_CATEGORIES.find((cat) => cat.id === categoryId) ||
  EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
