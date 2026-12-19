import type { Profile } from '../packages/contracts';
import { practice } from './profile';

export const contexts: {
  id: string;
  profile: Profile;
  cases: [string, string, string, string?][];
}[] = [
  { id: 'F02', profile: practice, cases: [
    ['Education', 'Class X percentage', 'ready', '88.00'],
    ['Education', 'Class XII percentage', 'missing'],
    ['Education', 'Current CGPA', 'review', '8.91'],
    ['Education', 'CGPA through semester 4', 'ready', '8.68'],
    ['Education', 'CGPA through semester 3', 'missing'],
    ['Education', 'Semester 4 SGPA', 'missing'],
    ['Education', 'Degree percentage', 'missing'],
    ['Education', 'USN', 'review', 'TEST0042'],
    ['Education', 'Graduation year', 'ready', '2028'],
    ['Education', 'Registration ID', 'review'],
  ] },
  { id: 'F03', profile: practice, cases: [
    ['Current address', 'City', 'ready', 'Bengaluru'],
    ['Permanent address', 'City', 'ready', 'Patna'],
    ['', 'City', 'review'],
  ] },
  { id: 'F03 second', profile: { id: 'second', title: 'Other', fullName: 'Test applicant', results: [] }, cases: [
    ['Current address', 'City', 'missing'], ['Permanent address', 'City', 'missing'],
  ] },
  { id: 'F04', profile: { id: 'staff', title: 'Teaching', results: [],
    details: { workEmail: 'teacher@lab.example' },
    modules: { Teaching: 'Physics', Research: 'Example Institute' } }, cases: [
    ['Teaching', 'Department', 'ready', 'Physics'],
    ['Research', 'Research affiliation', 'ready', 'Example Institute'],
    ['Work', 'Work email', 'ready', 'teacher@lab.example'],
    ['Teaching', 'Subject of interest', 'review'],
    ['Research', 'Applicant ORCID', 'missing'],
  ] },
  { id: 'F05', profile: practice, cases: [
    ['Volunteer registration', 'Full name', 'ready', 'Practice Applicant'],
    ['Volunteer registration', 'Email', 'review'],
    ['Volunteer registration', 'Current city', 'ready', 'Bengaluru'],
    ['Volunteer registration', 'Preferred city', 'missing'],
    ['Volunteer registration', 'Tell us why you want to volunteer', 'review'],
    ['Volunteer registration', 'I agree to the terms', 'skip'],
  ] },
];
