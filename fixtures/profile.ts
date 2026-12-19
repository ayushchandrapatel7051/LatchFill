import type { Profile } from '../packages/contracts';

export const practice: Profile = {
  id: 'p01', title: 'Practice profile',
  collegeEmail: 'mira@campus.example', personalEmail: 'mira@home.example',
  results: [
    { semester: 4, metric: 'CGPA', scale: 10, value: '8.68' },
    { semester: 5, metric: 'CGPA', scale: 10, value: '8.91' },
  ],
};
