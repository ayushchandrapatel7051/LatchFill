import type { Profile } from '../packages/contracts';

export const practice: Profile = {
  id: 'p01', title: 'Practice profile',
  fullName: "Practice Applicant", details: { usn: "TEST0042", gradYear: "2028", school10: "88.00", permanentCity: "Patna" },
  modules: { Address: "Bengaluru" },
  collegeEmail: 'mira@campus.example', personalEmail: 'mira@home.example',
  results: [
    { semester: 4, metric: 'CGPA', scale: 10, value: '8.68' },
    { semester: 5, metric: 'CGPA', scale: 10, value: '8.91' },
  ],
};
