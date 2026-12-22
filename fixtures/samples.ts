import type { Degree, Job, LongAnswer, Profile, Project } from '../packages/contracts';

// Nine fictional people, one per role preset, for local testing only. Only
// development and `samples` builds import this file. Every email address and
// link uses sample.example, which the production package check rejects. Phone
// numbers use ranges reserved for fiction (+1 NXX-555-01xx, +44 7700 900xxx).
type Plain<T> = Omit<T, 'id'>;
type Sample = Omit<Profile, 'id' | 'custom' | 'degrees' | 'jobs' | 'projects' | 'answers'> & {
  custom?: readonly (readonly [string, string])[];
  degrees?: Plain<Degree>[]; jobs?: Plain<Job>[]; projects?: Plain<Project>[]; answers?: Plain<LongAnswer>[];
};
type Result = Profile['results'][number];

function semesters(metric: Result['metric'], scale: number, values: string[]): Result[] {
  return values.map((value, i) => ({ semester: i + 1, metric, scale, value }));
}

const samples: readonly Sample[] = [
  {
    title: 'Student · Aanya Iyer',
    fullName: 'Aanya Iyer', phone: '+1 202-555-0101',
    personalEmail: 'aanya.iyer@mail.sample.example', collegeEmail: 'aanya.iyer@northfield.sample.example',
    details: {
      givenName: 'Aanya', familyName: 'Iyer', middleInitial: 'R', birthDate: '2005-08-14', homePhone: '+1 202-555-0102',
      street: '14 Lakeview Residency, 3rd Cross', street2: 'Koramangala 5th Block', state: 'Karnataka',
      country: 'India', postalCode: '560095', permanentCity: 'Patna', mailingCity: 'Bengaluru',
      school10: '92.40', school12: '89.60', usn: 'SAMPLE1CS042', gradYear: '2027', branch: 'Computer Science and Engineering',
    },
    modules: {
      Address: 'Bengaluru', Education: 'Northfield Institute of Technology', Skills: 'Python, Java, SQL, React, Git',
      Projects: 'Campus Bus Tracker', Social: 'https://aanya.sample.example',
    },
    results: [
      ...semesters('SGPA', 10, ['8.40', '8.72', '8.55', '8.90', '9.05']),
      ...semesters('CGPA', 10, ['8.40', '8.56', '8.56', '8.64', '8.72']),
    ],
    custom: [
      ['GitHub profile', 'https://code.sample.example/aanya-iyer'],
      ['LinkedIn profile', 'https://social.sample.example/in/aanya-iyer'],
      ['Languages spoken', 'English, Hindi, Tamil'],
    ],
  },
  {
    title: 'Job seeker · Rohan Mehta',
    fullName: 'Rohan Mehta', phone: '+1 202-555-0111',
    personalEmail: 'rohan.mehta@mail.sample.example', collegeEmail: 'rohan.mehta@westbrook.sample.example',
    details: {
      givenName: 'Rohan', familyName: 'Mehta', middleInitial: 'K', birthDate: '2003-11-02', homePhone: '+1 202-555-0112',
      street: '7B Sunrise Apartments, Baner Road', street2: 'Near Balewadi Phata', state: 'Maharashtra',
      country: 'India', postalCode: '411045', permanentCity: 'Indore', mailingCity: 'Pune',
      school10: '85.00', school12: '81.20', usn: 'SAMPLE4EC017', gradYear: '2026',
      branch: 'Electronics and Communication Engineering',
      workEmail: 'rohan.intern@brightpath.sample.example', workTitle: 'Embedded Systems Intern', experienceMonths: '6',
      availableDate: '2027-01-15',
    },
    modules: {
      Address: 'Pune', Education: 'Westbrook University', Employment: 'Brightpath Labs',
      Skills: 'C, C++, Embedded C, MATLAB, PCB design', Projects: 'Smart Irrigation Controller',
      Preferences: 'Hyderabad', Social: 'https://rohan.sample.example',
    },
    jobs: [{ employer: 'Campus Robotics Club', title: 'Firmware Lead' }],
    projects: [{ title: 'Line Follower Kit', link: 'https://code.sample.example/line-follower',
      summary: 'A teaching kit with printed parts and lessons for school clubs.' }],
    answers: [
      { question: 'Tell us about yourself', text: 'I am an electronics graduate who enjoys building small, reliable devices.\nMy last project waters a garden from soil readings.' },
      { question: 'Why do you want to work here?', text: 'I want to work with a team that ships hardware people use every day.' },
    ],
    results: semesters('CGPA', 10, ['7.80', '7.95', '8.02', '8.10', '8.15', '8.21', '8.26', '8.30']),
    custom: [
      ['Expected salary', 'INR 6,00,000 per year'],
      ['Notice period', 'Immediate'],
      ['Willing to relocate', 'Yes'],
      ['LinkedIn profile', 'https://social.sample.example/in/rohan-mehta'],
    ],
  },
  {
    title: 'Working professional · Priya Nair',
    fullName: 'Priya Nair', phone: '+1 202-555-0121', personalEmail: 'priya.nair@mail.sample.example',
    details: {
      givenName: 'Priya', familyName: 'Nair', middleInitial: 'S', birthDate: '1994-03-22',
      homePhone: '+1 202-555-0122', workPhone: '+1 202-555-0123',
      street: 'Flat 402, Palm Grove Towers', street2: 'Sector 54, Golf Course Road', state: 'Haryana',
      country: 'India', postalCode: '122011', permanentCity: 'Kochi', mailingCity: 'Gurugram',
      school10: '90.20', school12: '87.00', gradYear: '2016', branch: 'Statistics',
      workEmail: 'priya.nair@northwind.sample.example', workTitle: 'Senior Data Analyst', experienceMonths: '74',
    },
    modules: {
      Address: 'Gurugram', Employment: 'Northwind Analytics', Education: 'Lakeside College of Science',
      Skills: 'SQL, Python, Power BI, A/B testing, Stakeholder management', Projects: 'Customer churn dashboard',
      Preferences: 'Bengaluru', Social: 'https://priya.sample.example',
    },
    results: [],
    custom: [
      ['Notice period', '60 days'],
      ['Current CTC', 'INR 18,00,000 per year'],
      ['Expected CTC', 'INR 24,00,000 per year'],
      ['LinkedIn profile', 'https://social.sample.example/in/priya-nair'],
    ],
  },
  {
    title: 'Teacher or professor · Daniel Okafor',
    fullName: 'Daniel Okafor', phone: '+44 7700 900101', personalEmail: 'daniel.okafor@mail.sample.example',
    details: {
      givenName: 'Daniel', familyName: 'Okafor', middleInitial: 'A', birthDate: '1985-06-09',
      homePhone: '+44 7700 900102', workPhone: '+44 7700 900103',
      street: '22 Elmwood Road', street2: 'Flat 3', state: 'West Yorkshire', country: 'United Kingdom',
      postalCode: 'LS6 2AB', permanentCity: 'Bradford', mailingCity: 'Leeds', gradYear: '2008', branch: 'Mathematics',
      workEmail: 'd.okafor@greenfield.sample.example', workTitle: 'Head of Mathematics', experienceMonths: '156',
    },
    modules: {
      Address: 'Leeds', Teaching: 'Department of Mathematics', Education: 'Riverside University',
      Employment: 'Greenfield Academy', Skills: 'Curriculum design, GCSE and A-level Mathematics, Mentoring',
      Social: 'https://daniel.sample.example',
    },
    results: [],
    custom: [
      ['Subjects taught', 'Mathematics, Further Mathematics, Statistics'],
      ['Highest qualification', 'MSc Mathematics, PGCE'],
      ['Year groups taught', 'Years 10 to 13'],
    ],
  },
  {
    title: 'Researcher · Mei Lin Chen',
    fullName: 'Mei Lin Chen', phone: '+1 206-555-0131',
    personalEmail: 'meilin.chen@mail.sample.example', collegeEmail: 'mlchen@harborview.sample.example',
    details: {
      givenName: 'Mei Lin', familyName: 'Chen', birthDate: '1991-01-30', workPhone: '+1 206-555-0132',
      street: '1200 Harbor Crest Lane', street2: 'Apartment 5C', state: 'Washington', country: 'United States',
      postalCode: '98105', permanentCity: 'San Jose', mailingCity: 'Seattle', gradYear: '2022', branch: 'Marine Biology',
      workEmail: 'mei.chen@coastal-lab.sample.example', workTitle: 'Postdoctoral Research Fellow', experienceMonths: '40',
      // ORCID's own documented test record, not a real researcher.
      orcid: '0000-0002-1825-0097',
    },
    modules: {
      Address: 'Seattle', Research: 'Institute for Coastal Ecology, Harborview University',
      Education: 'Harborview University', Employment: 'Harborview University', Projects: 'Seagrass Carbon Mapping',
      Skills: 'R, Python, GIS, Field sampling, Scientific writing', Social: 'https://meilin.sample.example',
    },
    // A 4-point scale, so semester questions out of 10 must stay blank.
    results: semesters('CGPA', 4, ['3.72', '3.78', '3.81', '3.85']),
    custom: [
      ['Research interests', 'Blue carbon, seagrass ecology, remote sensing'],
      ['Google Scholar profile', 'https://scholar.sample.example/meilin-chen'],
      ['Recent publication', 'Mapping seagrass carbon stocks with drone imagery (2026)'],
    ],
  },
  {
    title: 'Business owner · Sofia Martins',
    fullName: 'Sofia Martins', phone: '+1 512-555-0141', personalEmail: 'sofia.martins@mail.sample.example',
    details: {
      givenName: 'Sofia', familyName: 'Martins', middleInitial: 'L', birthDate: '1988-09-17',
      homePhone: '+1 512-555-0142', workPhone: '+1 512-555-0143',
      street: '860 Maple Market Street', street2: 'Suite 12', state: 'Texas', country: 'United States',
      postalCode: '78704', mailingCity: 'Austin', gradYear: '2010', branch: 'Business Administration',
      workEmail: 'sofia@martinsbakery.sample.example', workTitle: 'Founder and Owner', experienceMonths: '98',
    },
    modules: {
      Address: 'Austin', Business: 'Martins Bakery and Café', Employment: 'Martins Bakery and Café',
      Education: 'Hill Country College', Skills: 'Operations, Bookkeeping, Hiring, Pastry',
      Social: 'https://martinsbakery.sample.example',
    },
    results: [],
    custom: [
      ['Business website', 'https://martinsbakery.sample.example'],
      ['Year founded', '2018'],
      ['Number of employees', '12'],
      ['Industry', 'Food and beverage'],
    ],
  },
  {
    title: 'Freelancer · Lucas Ferreira',
    fullName: 'Lucas Ferreira', phone: '+44 7700 900111', personalEmail: 'lucas.ferreira@mail.sample.example',
    details: {
      givenName: 'Lucas', familyName: 'Ferreira', birthDate: '1996-04-05', workPhone: '+44 7700 900112',
      street: '5 Canal Wharf', street2: 'Studio 9', state: 'Greater London', country: 'United Kingdom',
      postalCode: 'E8 4QJ', workEmail: 'hello@ferreirastudio.sample.example',
      workTitle: 'Freelance Product Designer', experienceMonths: '62', availableDate: '2027-01-05',
    },
    modules: {
      Address: 'London', Business: 'Ferreira Studio', Employment: 'Self-employed',
      Projects: 'Brand refresh for Harbor Coffee', Skills: 'UI design, Figma, Webflow, Illustration, Design systems',
      Preferences: 'Remote', Social: 'https://lucas.sample.example',
    },
    results: [],
    custom: [
      ['Hourly rate', 'GBP 55 per hour'],
      ['Weekly availability', '20 hours'],
      ['Time zone', 'Europe/London'],
      ['Dribbble profile', 'https://design.sample.example/lucasf'],
    ],
  },
  {
    title: 'General user · Emma Walsh',
    fullName: 'Emma Walsh', phone: '+44 7700 900121', personalEmail: 'emma.walsh@mail.sample.example',
    // One email and no permanent or mailing city, so plain "Email" and "City" questions can match.
    details: {
      givenName: 'Emma', familyName: 'Walsh', middleInitial: 'J', birthDate: '1979-12-03', homePhone: '+44 7700 900122',
      street: '18 Orchard Close', street2: 'Rosehill', state: 'Greater Manchester', country: 'United Kingdom',
      postalCode: 'M20 6RT',
    },
    modules: { Address: 'Manchester', Social: 'https://emma.sample.example' },
    results: [],
    custom: [
      ['Preferred name', 'Em'],
      ['T-shirt size', 'M'],
      ['Dietary preference', 'Vegetarian'],
      ['How did you hear about us', 'From a friend'],
      ['Emergency contact name', 'Liam Walsh'],
      ['Emergency contact phone', '+44 7700 900123'],
    ],
  },
  {
    title: 'Custom profile · Hiro Tanaka',
    fullName: 'Hiro Tanaka', phone: '+1 415-555-0151', personalEmail: 'hiro.tanaka@mail.sample.example',
    details: {
      givenName: 'Hiro', familyName: 'Tanaka', birthDate: '2000-02-29',
      street: '310 Cypress Hill Road', state: 'California', country: 'United States', postalCode: '94110',
      permanentCity: 'Sacramento', mailingCity: 'San Francisco', availableDate: '2027-02-01',
    },
    modules: {
      Address: 'San Francisco', Preferences: 'Oakland', Skills: 'Event setup, Photography, Japanese translation',
      Social: 'https://hiro.sample.example',
    },
    results: [],
    custom: [
      ['Volunteer interests', 'Tree planting, beach clean-ups, food bank shifts'],
      ['Languages spoken', 'Japanese, English'],
      ['Weekend availability', 'Saturdays 9:00 to 14:00'],
      ['Pronouns', 'he/him'],
      ['Vehicle available', 'Yes'],
    ],
  },
];

const maxProfiles = 20;
const nickname = (title: string) => title.trim().normalize('NFKC').toLowerCase();

/** Fresh copies with new opaque IDs, ready for vault validation. */
export function sampleProfiles(): Profile[] {
  const own = <T extends object>(items: T[]) => items.map(item => ({ id: crypto.randomUUID(), ...item }));
  return samples.map(({ custom, degrees, jobs, projects, answers, ...sample }) => ({
    ...sample,
    id: crypto.randomUUID(),
    ...(degrees && { degrees: own(degrees) }), ...(jobs && { jobs: own(jobs) }),
    ...(projects && { projects: own(projects) }), ...(answers && { answers: own(answers) }),
    custom: (custom ?? []).map(([label, value]) => ({ id: crypto.randomUUID(), label, value })),
  }));
}

/**
 * Appends the samples whose nickname is free, up to the vault limit. Existing
 * profiles are never replaced or changed, even when a nickname collides.
 */
export function addSamples(existing: readonly Profile[]): Profile[] {
  const taken = new Set(existing.map(p => nickname(p.title)));
  const missing = sampleProfiles().filter(p => !taken.has(nickname(p.title)));
  return [...existing, ...missing.slice(0, Math.max(0, maxProfiles - existing.length))];
}
