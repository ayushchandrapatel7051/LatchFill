import type { Profile } from '../../packages/contracts';

// Twelve invented people for the synthetic evaluation. None of them exists and
// none took part in a study. Addresses use eval.example. Phone numbers use the
// ranges reserved for fiction in the US, UK and Australia. The ORCID is
// ORCID's own documented sample record.
const person = (n: number, title: string, rest: Omit<Profile, 'id' | 'title' | 'results'> & { results?: Profile['results'] }): Profile =>
  ({ id: `e0a1c000-0000-4000-8000-${String(n).padStart(12, '0')}`, title, results: [], ...rest });

export const benchProfiles: Record<string, Profile> = {
  ishaan: person(1, 'Engineering student', {
    fullName: 'Ishaan Kulkarni', phone: '+1 202-555-0161',
    personalEmail: 'ishaan.k@mail.eval.example', collegeEmail: 'ishaan.kulkarni@campus.eval.example',
    details: { givenName: 'Ishaan', familyName: 'Kulkarni', birthDate: '2004-09-06', street: '27 Tilak Road', state: 'Maharashtra',
      country: 'India', postalCode: '411030', permanentCity: 'Nashik', mailingCity: 'Pune', school10: '91.20', school12: '86.40',
      usn: 'EVAL22CS118', gradYear: '2026', branch: 'Computer Science' },
    modules: { Address: 'Pune', Education: 'Deccan Technical Institute', Skills: 'Java, SQL, Linux', Projects: 'Hostel Mess Planner', Preferences: 'Hyderabad' },
    results: [{ semester: 4, metric: 'CGPA', scale: 10, value: '8.31' }, { semester: 5, metric: 'CGPA', scale: 10, value: '8.44' },
      { semester: 4, metric: 'SGPA', scale: 10, value: '8.70' }],
  }),
  grace: person(2, 'Undergraduate', {
    fullName: 'Grace Whitfield', phone: '+1 206-555-0114',
    personalEmail: 'grace.whitfield@mail.eval.example', collegeEmail: 'gwhitfield@college.eval.example',
    details: { givenName: 'Grace', familyName: 'Whitfield', middleInitial: 'L', birthDate: '2005-02-11', street: '318 Birch Street', street2: 'Room 12',
      state: 'Washington', country: 'United States', postalCode: '98105', gradYear: '2027', branch: 'Biology' },
    modules: { Address: 'Seattle', Education: 'Cascade College', Skills: 'Lab work, R' },
  }),
  tomas: person(3, 'Job seeker', {
    fullName: 'Tomás Herrera', phone: '+1 512-555-0139', personalEmail: 'tomas.herrera@mail.eval.example',
    details: { givenName: 'Tomás', familyName: 'Herrera', birthDate: '1996-07-03', street: '905 Mesa Drive', street2: 'Unit 4', state: 'Texas',
      country: 'United States', postalCode: '78704', workTitle: 'Support Engineer', experienceMonths: '52', gradYear: '2018', availableDate: '2027-02-01' },
    modules: { Address: 'Austin', Employment: 'Lonestar Hosting', Education: 'Hill Country University', Skills: 'Python, Bash, Networking',
      Preferences: 'Denver', Social: 'https://tomas.eval.example' },
  }),
  fatima: person(4, 'Working professional', {
    fullName: 'Fatima Siddiqui', phone: '+44 7700 900142', personalEmail: 'fatima.s@mail.eval.example',
    details: { givenName: 'Fatima', familyName: 'Siddiqui', birthDate: '1989-12-01', street: '8 Kestrel Close', state: 'Greater Manchester',
      country: 'United Kingdom', postalCode: 'M14 5RT', workEmail: 'f.siddiqui@ledgerworks.eval.example', workPhone: '+44 161 496 0151',
      workTitle: 'Finance Manager', experienceMonths: '140' },
    modules: { Address: 'Manchester', Employment: 'Ledgerworks Ltd' },
  }),
  kwame: person(5, 'Teacher', {
    fullName: 'Kwame Boateng', phone: '+44 7700 900187', personalEmail: 'kwame.boateng@mail.eval.example', collegeEmail: '',
    details: { givenName: 'Kwame', familyName: 'Boateng', birthDate: '1982-05-19', street: '61 Orchard Way', state: 'West Midlands',
      country: 'United Kingdom', postalCode: 'B29 6QX', workEmail: 'k.boateng@ashgrove.eval.example', workTitle: 'Physics Teacher' },
    modules: { Address: 'Birmingham', Teaching: 'Physics', Employment: 'Ashgrove School', Education: 'Severn University' },
  }),
  linnea: person(6, 'Researcher', {
    fullName: 'Linnea Sørensen', phone: '+44 7700 900165', personalEmail: 'linnea@mail.eval.example',
    details: { givenName: 'Linnea', familyName: 'Sørensen', birthDate: '1990-10-08', street: 'Havnegade 14', country: 'Denmark', postalCode: '8000',
      workEmail: 'linnea.sorensen@fjordlab.eval.example', orcid: '0000-0002-1825-0097', workTitle: 'Research Associate' },
    modules: { Address: 'Aarhus', Research: 'Fjord Climate Lab', Employment: 'Fjord Climate Lab', Education: 'Aros University', Projects: 'Coastal sediment archive' },
  }),
  noa: person(7, 'Freelancer', {
    fullName: 'Noa Ben-David', phone: '+1 415-555-0172', personalEmail: 'noa@studio.eval.example',
    details: { givenName: 'Noa', familyName: 'Ben-David', street: '77 Harbor Street', street2: 'Suite 210', state: 'California',
      country: 'United States', postalCode: '94107', workTitle: 'Illustrator' },
    modules: { Address: 'San Francisco', Business: 'Ben-David Studio', Skills: 'Illustration, Lettering', Projects: 'City birds poster series',
      Social: 'https://noa.eval.example' },
  }),
  harold: person(8, 'Retired', {
    fullName: 'Harold Jennings', phone: '0491 570 156', personalEmail: 'harold.jennings@mail.eval.example',
    details: { givenName: 'Harold', familyName: 'Jennings', birthDate: '1951-04-12', homePhone: '(02) 5550 1234', street: '3 Banksia Court',
      state: 'New South Wales', country: 'Australia', postalCode: '2612' },
    modules: { Address: 'Newcastle' },
  }),
  mei: person(9, 'Shop owner', {
    fullName: 'Mei-Ling Tan', phone: '+1 646-555-0128', personalEmail: 'meiling.tan@mail.eval.example',
    details: { givenName: 'Mei-Ling', familyName: 'Tan', street: '240 Canal Street', street2: 'Floor 2', state: 'New York', country: 'United States',
      postalCode: '10013', workEmail: 'hello@papercrane.eval.example', workPhone: '+1 646-555-0129', workTitle: 'Owner' },
    modules: { Address: 'New York', Employment: 'Paper Crane Stationery', Business: 'Paper Crane Stationery', Social: 'https://papercrane.eval.example' },
  }),
  sofia: person(10, 'Parent and volunteer', {
    fullName: 'Sofia Marchetti', phone: '+1 312-555-0156', personalEmail: 'sofia.marchetti@mail.eval.example',
    details: { givenName: 'Sofia', familyName: 'Marchetti', birthDate: '1987-01-09', street: '1540 Lincoln Avenue', street2: 'Apt 3R', state: 'Illinois',
      country: 'United States', postalCode: '60614' },
    modules: { Address: 'Chicago', Preferences: 'Chicago' },
  }),
  ade: person(11, 'Name and phone only', { fullName: 'Ade Olumide', phone: '+1 404-555-0193' }),
  jamal: person(12, 'Nurse', {
    fullName: 'Jamal Carter', phone: '+1 215-555-0177', personalEmail: 'jamal.carter@mail.eval.example',
    details: { givenName: 'Jamal', familyName: 'Carter', middleInitial: 'T', birthDate: '1993-08-02', street: '412 Spruce Street', state: 'Pennsylvania',
      country: 'United States', postalCode: '19106', workTitle: 'Registered Nurse', experienceMonths: '88', gradYear: '2015' },
    modules: { Address: 'Philadelphia', Employment: 'Riverside Hospital', Education: 'Keystone University' },
  }),
};
