// Soft pastel chart stroke/fill colors matching Splitly's palette.
// These are theme colors only — never chart data.

export const CATEGORY_CHART_COLORS = {
  food: '#ffb38a',
  groceries: '#9ee07c',
  travel: '#8ec5ff',
  rent: '#ff9c92',
  utilities: '#ffd86b',
  entertainment: '#c2a8ff',
  shopping: '#ffa3d0',
  health: '#7ddbd0',
  other: '#c8c2b8',
};

export const MEMBER_PASTEL_AVATARS = [
  '#e3f0ff',
  '#ffe3e6',
  '#e7f7dc',
  '#fff4cc',
  '#ffead6',
  '#efe8ff',
  '#e0f7f4',
];

export const RANK_BADGE_COLORS = [
  '#ffe07d',
  '#e3f0ff',
  '#ffead6',
  '#e7f7dc',
  '#efe8ff',
];

export const GROUP_BAR_FALLBACK_COLORS = [
  '#8ec5ff',
  '#ff9c92',
  '#b2ec83',
  '#ffe07d',
  '#ffc288',
  '#c2a8ff',
];

export const GROUP_COLOR_TO_CHART_FILL = {
  '#e7f7dc': '#9ee07c',
  '#ffe3e6': '#ff9c92',
  '#e3f0ff': '#8ec5ff',
  '#fff4cc': '#ffd86b',
  '#ffead6': '#ffb38a',
};

export const getCategoryChartColor = (categoryId) =>
  CATEGORY_CHART_COLORS[categoryId] || CATEGORY_CHART_COLORS.other;

export const getGroupChartColor = (groupColor, index = 0) =>
  GROUP_COLOR_TO_CHART_FILL[groupColor] ||
  GROUP_BAR_FALLBACK_COLORS[index % GROUP_BAR_FALLBACK_COLORS.length];

export const getMemberAvatarBg = (index = 0) =>
  MEMBER_PASTEL_AVATARS[index % MEMBER_PASTEL_AVATARS.length];

export const formatCompactRupees = (paise) => {
  const rupees = (typeof paise === 'number' ? paise : 0) / 100;
  if (Math.abs(rupees) >= 100000) {
    return `₹${(rupees / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  if (Math.abs(rupees) >= 1000) {
    return `₹${(rupees / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `₹${Math.round(rupees)}`;
};
