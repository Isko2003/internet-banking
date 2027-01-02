export interface PaymentCategoryConfig {
  key: string;
  label: string;
  icon: string;
}

export const PAYMENT_CATEGORIES: PaymentCategoryConfig[] = [
  { key: 'mobile', label: 'Mobile', icon: '📱' },
  { key: 'internet', label: 'Internet', icon: '🌐' },
  { key: 'utilities', label: 'Utilities', icon: '💡' },
  { key: 'fines', label: 'Fines', icon: '🚔' },
  { key: 'education', label: 'Education', icon: '🎓' },
];
