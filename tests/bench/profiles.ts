import type { Profile } from '../../packages/contracts';

// Fictional people for the form benchmark only. Birth days and months are both
// 12 or less, so a swapped day and month order shows up as a wrong value.
// Phone numbers use the +1 NXX-555-01xx range reserved for fiction.
export const benchProfiles: Record<string, Profile> = {
  us: {
    id: '6f1c3a52-8d7e-4b1a-9c3e-2a4b5c6d7e8f',
    title: 'Bench · Maya Torres',
    fullName: 'Maya Torres',
    phone: '+1 202-555-0147',
    personalEmail: 'maya.torres@mail.bench.example',
    details: {
      givenName: 'Maya', familyName: 'Torres', middleInitial: 'J', birthDate: '1998-03-07',
      street: '42 Willow Lane', street2: 'Apt 5B', state: 'Illinois', country: 'United States', postalCode: '62704',
      workTitle: 'Data Analyst', gradYear: '2020',
    },
    modules: {
      Address: 'Springfield', Employment: 'Northwind Analytics', Education: 'Lakeside College',
      Social: 'https://maya.bench.example',
    },
    results: [],
  },
  in: {
    id: '0b7e9d14-3c2a-4f6e-8a1b-5d4c3b2a1f0e',
    title: 'Bench · Arjun Rao',
    fullName: 'Arjun Rao',
    phone: '+1 202-555-0188',
    personalEmail: 'arjun.rao@mail.bench.example',
    collegeEmail: 'arjun.rao@college.bench.example',
    details: {
      givenName: 'Arjun', familyName: 'Rao', birthDate: '2001-11-05',
      street: '12 MG Road', street2: 'Indiranagar', state: 'Karnataka', country: 'India', postalCode: '560038',
      gradYear: '2023',
    },
    modules: { Address: 'Bengaluru', Education: 'Lakeside College' },
    results: [],
  },
};
