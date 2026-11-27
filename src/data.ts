export type DemoRequest = {
  id: string;
  category: string;
  title: string;
  alias: string;
  region: string;
  amount: number;
  excerpt: string;
  preferredContact?: string;
  status: 'Under review' | 'Published' | 'Draft';
};

// Synthetic illustrations only. These are not real applicants or fundraising records.
export const demoRequests: DemoRequest[] = [
  {
    id: 'demo-education',
    category: 'Education',
    title: 'A little help to stay in school',
    alias: 'A Student in Kenya',
    region: 'Nairobi County · broad region',
    amount: 28000,
    excerpt: 'Illustrative example of an education request. In a live service, this story would be reviewed privately before publication.',
    status: 'Published',
  },
  {
    id: 'demo-medical',
    category: 'Medical assistance',
    title: 'Support through a difficult recovery',
    alias: 'Anonymous Applicant',
    region: 'Central Kenya · broad region',
    amount: 45000,
    excerpt: 'Illustrative example of a medical request. No real person or medical record is represented here.',
    status: 'Published',
  },
  {
    id: 'demo-basics',
    category: 'Food and basic needs',
    title: 'A hand with everyday essentials',
    alias: 'A Parent Seeking Assistance',
    region: 'Coastal Kenya · broad region',
    amount: 12000,
    excerpt: 'Illustrative example of a basic-needs request. Real stories require private review and applicant consent.',
    status: 'Under review',
  },
];

export const categories = [
  'All categories',
  'Education',
  'Medical assistance',
  'Food and basic needs',
  'Rent and accommodation',
  'Family emergencies',
  'Disability support',
  'Business recovery',
  'Funeral assistance',
  'Other emergencies',
];
