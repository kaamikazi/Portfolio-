/* Who lives here, what they sell and what they ask. */
export const GOODS = { loaf: ['Loaf of bread', 4], apple: ['Apple for the goat', 2], lantern: ['Road lantern', 9], cloak: ['Warm cloak', 10], ribbon: ['Blue ribbon', 3], cheese: ['Wedge of cheese', 3], pear: ['Pear', 1], fish: ['Smoked fish', 3] };
export const NEED = ['loaf', 'apple', 'lantern', 'cloak'];
export const FOLK = [
  { id: 'baker', name: 'Bram, the baker', at: [-9.1, -4.8], face: 0, look: { top: 'e9dfcc', low: '6b5548', apron: 'f2ece0', hat: 'chef', beard: '6a4030', hair: '6a4030', scale: 1.08 }, sells: ['loaf'] },
  { id: 'fruit', name: 'Mara, fruit and greens', at: [-2.8, -5.8], face: .3, look: { top: '6f8a4e', skirt: '7a4a3c', apron: 'e6d9b8', hat: 'kerchief', hatC: 'c4513a', hair: '3a2420', skin: 'b97f58', long: 1 }, sells: ['apple', 'pear'], line: 'Picked this morning, up on the terraces. Goats can smell them from the lake.' },
  { id: 'lamps', name: 'Odo, lamp maker', at: [5.3, .1], face: -.2, look: { top: '4f4a78', low: '3f364a', hat: 'cap', hatC: '3a3450', beard: 'cfc8c0', hair: 'cfc8c0', belt: '8a5a3e', scale: 1.02 }, sells: ['lantern'], line: 'Nobody walks the east road without a light. Not twice, anyway.' },
  { id: 'weaver', name: 'Sela, the weaver', at: [-12.3, .1], face: 1.5, look: { top: 'a85a7a', skirt: '5a4a86', hair: '8a4a2c', bun: 1, skin: 'c99470', scarf: 'e6bc3e' }, sells: ['cloak', 'ribbon'], line: 'It is warm down here by the fountain. It will not be warm on the pass.' },
  { id: 'cheese', name: 'Tobin, cheese and honey', at: [-3.3, 13.6], face: .5, look: { top: 'd9a441', low: '5a4a3a', apron: 'dcd0ba', hair: 'c98a3c', hat: 'felt', hatC: '5f7a4c', scale: 1.1 }, sells: ['cheese'], line: 'Your goat is staring at my cheese. I think it knows.' },
  { id: 'fisher', name: 'Nell, at the landing', at: [-4.8, 34.6], face: .9, look: { top: '3d6d86', low: '4a4a5c', hat: 'cap', hatC: 'c4513a', hair: 'a8542c', long: 1, scarf: 'ece4d4' }, sells: ['fish'] },
  { id: 'miller', name: 'Aldo, the miller', at: [6.9, -5.7], face: .1, look: { top: 'd8cfc0', low: '8a7a6a', hair: 'e0dad0', beard: 'e0dad0', apron: 'c9b48c', hat: 'cap', hatC: 'b8aa98', scale: 1.08 } },
  { id: 'hens', name: 'Pip', at: [-28.6, 6.2], face: .9, look: { top: 'c4513a', low: '5a4a6a', hair: 'd9a441', scale: .8 } },
  { id: 'tower', name: 'Ysolde, tower keeper', at: [-8.3, -33.5], face: .3, look: { top: '5a5078', skirt: '453c62', hat: 'hood', hatC: '6a5a94', skin: '8f5f42', stick: 1, scale: 1.05 } },
  { id: 'gate', name: 'Harl, at the east gate', at: [39.4, 6.1], face: -1.3, look: { top: '7a3a3a', low: '4a4458', hat: 'helm', beard: '4a2c22', stick: 1, scale: 1.12 } },
];
// people with nowhere to be: they walk from place to place
export const WALKERS = [
  { look: { top: '7f97ab', low: '4a3a34', pack: '6b4a34', hair: '2a1c20', skin: '9c6a48' }, path: [[-6, -2.6], [2.6, 3.6], [13, 4], [23, 4.4], [26, 8.8], [15, 4.4], [1, -2.6]] },
  { look: { top: 'e6d9c0', skirt: '3f7a6a', hair: '4a2c22', bun: 1, apron: 'e9a94a' }, path: [[-18.4, .8], [-8, 2.4], [-7.6, 11], [-16.8, 15.4], [-8.4, 9]] },
  { look: { top: '5f8a52', low: '6b4a34', cape: '3f5d40', hat: 'hood', hatC: '4c6a48' }, path: [[1.6, -10], [1.8, -24.6], [-7, -28.6], [1.8, -24.4], [1.6, -9], [-1, -3.2]] },
  { look: { top: 'c98d4c', low: '4a4a6a', hair: '6a3a24', scale: .74, scarf: '3d7f93' }, path: [[-6, 4.6], [.6, 4], [1, -1.4], [-5, -1.8]], run: 1 }, { look: { top: '8d74c4', skirt: 'd9cdb4', hair: 'c98a3c', long: 1, scale: .7 }, path: [[-5.2, 4.8], [.8, 3], [.4, -1.8], [-5.6, -1.2]], run: 1 },
  { look: { top: '8a4a3c', low: '3f364a', hat: 'felt', hatC: '7a5a3c', beard: '9a9088', stick: 1 }, path: [[33, 5], [24, 4.4], [27.6, 13.4], [30.6, 19], [27, 11]] },
];
export const HENS = [[-24.4, 10.8], [3.6, 11.2], [11, -4.4], [-13.6, 24.4], [24.4, 6.4]];
export const COINS = [[-3, 4.4], [-29.4, -4.6], [9.6, 6.6], [-1.2, 41.6], [2.4, -25.2], [-19.4, -30.6], [33.6, 9.4], [-23, -14.4], [29.4, 25.4]];
