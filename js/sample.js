// Made-up example data for demo mode and for a new sheet when "start with example data" is ticked.
// None of this is real.
import { DEFAULT_SETTINGS, newId } from './store.js';

export function sampleData() {
  const soon = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);
  const r = (o) => ({ id: newId(), ...o });
  return {
    settings: { ...DEFAULT_SETTINGS, incomeStefan: 4000, incomeImogen: 2000, payDayStefan: 28, payDayImogen: 20, sharedSpace: 300, calcAmount: 500 },
    bills: [
      r({ name: 'Rent', supplier: 'Letting Co', owner: 'Joint', amount: 1200, frequency: 'monthly', dueDay: 1, split: 'income', space: 'No', notes: '' }),
      r({ name: 'Gas and electric', supplier: 'Energy Co', owner: 'Joint', amount: 112, frequency: 'monthly', dueDay: 7, split: 'equal', space: 'Yes', notes: 'Paid using Bills virtual card' }),
      r({ name: 'Council tax', supplier: 'Town Council', owner: 'Stefan', amount: 160, frequency: 'monthly', dueDay: 15, split: 'income', space: 'Yes', notes: '' }),
      r({ name: 'Broadband', supplier: 'Net Co', owner: 'Imogen', amount: 33, frequency: 'monthly', dueDay: 22, split: 'fixed', imogenFixed: 20, space: 'Yes', notes: '', endDate: soon }),
      r({ name: 'TV licence', supplier: 'TV Licensing', owner: 'Joint', amount: 169.5, frequency: 'annual', dueDay: 1, dueMonth: 4, split: 'equal', space: 'Yes', notes: '' }),
      r({ name: 'Water', supplier: 'Water Co', owner: 'Joint', amount: 120, frequency: 'quarterly', dueDay: 10, split: 'equal', space: 'Yes', notes: '' }),
    ],
    outgoings: [
      r({ person: 'Stefan', name: 'Car insurance', amount: 45, notes: '' }),
      r({ person: 'Stefan', name: 'ISA', amount: 400, notes: '' }),
      r({ person: 'Stefan', name: 'Mobile', amount: 12, notes: '' }),
      r({ person: 'Imogen', name: 'Charity', amount: 10, notes: '' }),
      r({ person: 'Imogen', name: 'Savings', amount: 150, notes: '' }),
    ],
    spaces: [
      r({ person: 'Stefan', name: 'Eating out', cost: '2*8*3', topUp: 'Yes', notes: 'Once with friends, once with work' }),
      r({ person: 'Stefan', name: 'Petrol', cost: '120', topUp: 'No', notes: '' }),
      r({ person: 'Stefan', name: 'Other (non-space)', cost: '100', topUp: 'No', notes: 'Buffer' }),
      r({ person: 'Imogen', name: 'Clothes', cost: '60', topUp: 'Yes', notes: '' }),
      r({ person: 'Imogen', name: 'Other (non-space)', cost: '80', topUp: 'No', notes: 'Buffer' }),
    ],
    addresses: [
      r({ people: 'Both', dateIn: '2023-10-10', dateOut: '', street: '1 Test Street', town: 'Townville', county: 'Countyshire', postcode: 'AB1 2CD', notes: '' }),
      r({ people: 'Stefan', dateIn: '2020-03-01', dateOut: '2023-10-10', street: '22 Sample Road', town: 'Exampleton', county: 'Demoshire', postcode: 'XY9 8ZZ', notes: '' }),
    ],
    checklist: [
      r({ people: 'Both', company: 'Bank', changed: false, notes: '' }),
      r({ people: 'Both', company: 'Council tax', changed: true, notes: '' }),
      r({ people: 'Stefan', company: 'Car insurance', changed: false, notes: '' }),
      r({ people: 'Stefan', company: 'Vehicle log book (V5C)', changed: false, notes: '' }),
    ],
    numbers: [
      r({ person: 'Stefan', label: 'NI number', value: 'AB 12 34 56 C', notes: 'Example only' }),
      r({ person: 'Imogen', label: 'NHS number', value: '000 000 0000', notes: 'Example only' }),
    ],
  };
}
